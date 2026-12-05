import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Mapa3D, Polo, Torre } from '../data/types'
import { UFS_GEO, alturaEstado, fmtPct } from '../data/metrics'

// Cena do Radar: o Brasil visto de cima, cada estado é um polo industrial numa plataforma
// hexagonal, cada atividade é uma construção (torre, chaminé ou mina). Adaptada da
// CityScene do projeto Malha (mesmo shader de janelas, rótulos e órbita).

interface Opcoes {
  container: HTMLElement
  labelHost: HTMLElement
  onHover: (torre: Torre | null, x: number, y: number) => void
  onSelect: (sigla: string) => void
  reducedMotion: boolean
}

// Enquadramento: o Brasil cabe num raio de ~9,5 unidades em volta do alvo; a câmera olha de cima, a ~52°.
const ALVO_PADRAO = new THREE.Vector3(-1.0, 0, 0.2)
const DIRECAO = new THREE.Vector3(0, 0.62, 1).normalize() // ~29° acima do horizonte, como uma maquete
const RAIO_MAPA = 10.2

const VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aDim;
  varying vec3 vColor;
  varying float vDim;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vUv;
  void main() {
    vColor = aColor;
    vDim = aDim;
    vUv = uv;
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uWindows;
  varying vec3 vColor;
  varying float vDim;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vUv;
  void main() {
    float h = clamp(vUv.y, 0.0, 1.0);
    vec3 base = vec3(0.05, 0.075, 0.14);
    vec3 col = mix(base, vColor, 0.1 + h * 0.5);
    float wx = fract(vUv.x * 6.0);
    float wy = fract(vWorld.y * 4.2);
    float windows = step(0.26, wx) * step(wx, 0.74) * step(0.36, wy) * step(wy, 0.76) * uWindows;
    float roof = step(0.5, vNormalW.y);
    windows *= (1.0 - roof);
    float facing = 0.55 + 0.45 * max(dot(normalize(vNormalW), normalize(vec3(0.45, 0.8, 0.35))), 0.0);
    vec3 lit = col * facing;
    float flicker = 0.84 + 0.16 * sin(uTime * 2.1 + vWorld.x * 5.0 + vWorld.z * 3.0);
    lit += vColor * windows * (0.25 + h * 0.4) * flicker;
    lit += vColor * smoothstep(0.955, 1.0, h) * 1.05;
    lit += vColor * roof * 0.32;
    lit = mix(lit * 0.25 + vec3(0.06, 0.09, 0.16), lit, vDim);
    float fog = smoothstep(uFogNear, uFogFar, distance(cameraPosition, vWorld));
    lit = mix(lit, uFogColor, fog * 0.8);
    gl_FragColor = vec4(lit, 1.0);
    #include <colorspace_fragment>
  }
`

function aleatorio(seed: number) {
  let v = seed >>> 0
  return () => { v = (v * 1664525 + 1013904223) >>> 0; return v / 4294967296 }
}

function texturaBrilho(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128
  const g = c.getContext('2d')
  if (g) {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    r.addColorStop(0, 'rgba(255,255,255,0.95)'); r.addColorStop(0.35, 'rgba(255,255,255,0.25)'); r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}

function descartar(raiz: THREE.Object3D) {
  raiz.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.geometry) m.geometry.dispose()
    const mat = m.material as THREE.Material | THREE.Material[] | undefined
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose()
  })
}

type Forma = Torre['forma']
const GEOMETRIAS: Record<Forma, () => THREE.BufferGeometry> = {
  torre: () => new THREE.BoxGeometry(1, 1, 1),
  chamine: () => new THREE.CylinderGeometry(0.42, 0.5, 1, 14, 1, false),
  mina: () => new THREE.ConeGeometry(0.62, 1, 4, 1, false, Math.PI / 4),
}

export class IndustryScene {
  private container: HTMLElement
  private labelHost: HTMLElement
  private onHover: Opcoes['onHover']
  private onSelect: Opcoes['onSelect']
  private reduced: boolean

  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private controls: OrbitControls
  private ray = new THREE.Raycaster()
  private ponteiro = new THREE.Vector2()
  private ponteiroTela = { x: 0, y: 0 }
  private ativo = false
  private apertado = false
  private arrastando = false
  private inicio = { x: 0, y: 0 }

  private dinamico = new THREE.Group()
  private malhas: Array<{ forma: Forma; mesh: THREE.InstancedMesh; torres: Torre[] }> = []
  private materiais: THREE.ShaderMaterial[] = []
  private pecas: Array<{ sigla: string; mesh: THREE.Mesh; borda: THREE.LineLoop[]; pesquisado: boolean }> = []
  private brilhos: Array<{ polo: Polo; sprite: THREE.Sprite }> = []
  private rotulos = new Map<string, HTMLButtonElement>()
  private ancoras = new Map<string, THREE.Vector3>()
  private torres: Torre[] = []
  private faiscas: THREE.Points | null = null
  private faiscaVel = new Float32Array(0)
  private faiscaOrigem: number[] = []

  private destaque: THREE.Mesh
  private brilhoTex = texturaBrilho()
  private poeira: THREE.Points
  private poeiraVel: Float32Array

  private selecionado = 'BR'
  private hoverId: string | null = null
  private ultimoHover = 0
  private girando = true
  private tempo = 0
  private ultimoQuadro = performance.now()
  private quadro = 0
  private resizeObs: ResizeObserver
  private descartado = false

  constructor(o: Opcoes) {
    this.container = o.container; this.labelHost = o.labelHost; this.onHover = o.onHover; this.onSelect = o.onSelect; this.reduced = o.reducedMotion
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.domElement.className = 'city-webgl'
    this.renderer.domElement.setAttribute('aria-hidden', 'true')
    this.renderer.domElement.style.cursor = 'grab'
    this.container.appendChild(this.renderer.domElement)

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120)
    this.camera.position.copy(ALVO_PADRAO).add(DIRECAO.clone().multiplyScalar(26))
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.target.copy(ALVO_PADRAO)
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.075; this.controls.enablePan = false
    this.controls.minDistance = 6; this.controls.maxDistance = 60
    this.controls.minPolarAngle = 0.45; this.controls.maxPolarAngle = 1.32
    this.controls.rotateSpeed = 0.55; this.controls.zoomSpeed = 0.7
    this.controls.autoRotate = !this.reduced; this.controls.autoRotateSpeed = 0.25
    this.controls.update()

    this.scene.add(this.chao(), this.grade())
    this.scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x1b2a47, 1.6))
    const sol = new THREE.DirectionalLight(0xffffff, 1.6); sol.position.set(-6, 12, 8); this.scene.add(sol)
    this.destaque = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.22, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
    this.destaque.rotation.x = -Math.PI / 2; this.destaque.position.y = 0.08; this.destaque.visible = false
    this.scene.add(this.destaque)
    const { pontos, vel } = this.criarPoeira(); this.poeira = pontos; this.poeiraVel = vel
    this.scene.add(this.poeira, this.dinamico)

    this.redimensionar()
    this.resizeObs = new ResizeObserver(() => this.redimensionar()); this.resizeObs.observe(this.container)
    const el = this.renderer.domElement
    el.addEventListener('pointermove', this.mover); el.addEventListener('pointerleave', this.sair)
    el.addEventListener('pointerdown', this.apertar); el.addEventListener('pointerup', this.soltar)
    window.addEventListener('pointerup', this.soltarJanela)
    this.quadro = requestAnimationFrame(this.animar)
  }

  private chao() {
    const m = new THREE.Mesh(new THREE.CircleGeometry(15, 96), new THREE.MeshBasicMaterial({ color: 0x16243f, transparent: true, opacity: 0.0 }))
    m.rotation.x = -Math.PI / 2; m.position.y = -0.01
    return m
  }

  private grade() {
    // Malha de latitude e longitude estilizada, como um mapa técnico.
    const p: number[] = [], y = 0.003
    for (let x = -14; x <= 14; x += 1.16) p.push(x, y, -14, x, y, 14)
    for (let z = -14; z <= 14; z += 1.16) p.push(-14, y, z, 14, y, z)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x5f86c4, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }))
    const mascara = new THREE.Mesh(new THREE.RingGeometry(14.2, 30, 64), new THREE.MeshBasicMaterial({ color: 0x1b2a47, transparent: true, opacity: 0 }))
    mascara.rotation.x = -Math.PI / 2; mascara.position.y = 0.006
    const grupo = new THREE.Group(); grupo.add(l, mascara)
    return grupo
  }

  private criarPoeira() {
    const r = aleatorio(2026), n = 160, pos = new Float32Array(n * 3), vel = new Float32Array(n)
    for (let i = 0; i < n; i += 1) {
      const a = r() * Math.PI * 2, d = 1 + r() * 12
      pos[i * 3] = Math.cos(a) * d; pos[i * 3 + 1] = 0.2 + r() * 5; pos[i * 3 + 2] = Math.sin(a) * d
      vel[i] = 0.05 + r() * 0.12
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return { pontos: new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9fd0ff, size: 0.03, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })), vel }
  }

  setData(mapa: Mapa3D, selecionado: string) {
    this.selecionado = selecionado; this.hoverId = null; this.destaque.visible = false; this.torres = mapa.torres
    descartar(this.dinamico); this.dinamico.clear(); this.labelHost.replaceChildren()
    this.rotulos.clear(); this.ancoras.clear(); this.malhas = []; this.materiais = []; this.pecas = []; this.brilhos = []; this.faiscas = null
    this.construirEstados(mapa.polos)
    this.construirRotulos(mapa.polos)
    this.construirTorres(mapa.torres)
  }

  private dimDe(t: Torre) {
    const outroEstado = this.selecionado !== 'BR' && this.selecionado !== t.sigla
    return outroEstado ? 0.1 : t.destaque ? 1 : 0.55
  }

  private construirTorres(torres: Torre[]) {
    (['torre', 'chamine', 'mina'] as Forma[]).forEach((forma) => {
      const lista = torres.filter((t) => t.forma === forma)
      if (!lista.length) return
      const geo = GEOMETRIAS[forma]()
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uFogColor: { value: new THREE.Color(0x16243f) }, uFogNear: { value: 16 }, uFogFar: { value: 38 }, uWindows: { value: forma === 'torre' ? 1 : forma === 'chamine' ? 0.35 : 0 } },
        vertexShader: VERTEX, fragmentShader: FRAGMENT,
      })
      const mesh = new THREE.InstancedMesh(geo, mat, lista.length)
      const cores = new Float32Array(lista.length * 3), dims = new Float32Array(lista.length)
      const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), esc = new THREE.Vector3(), q = new THREE.Quaternion(), c = new THREE.Color()
      lista.forEach((t, i) => {
        pos.set(t.x, t.base + t.altura / 2, t.z)
        esc.set(t.largura, t.altura, forma === 'torre' ? t.largura : t.largura)
        m4.compose(pos, q, esc); mesh.setMatrixAt(i, m4)
        c.set(t.cor); c.toArray(cores, i * 3); dims[i] = this.dimDe(t)
      })
      geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(cores, 3))
      geo.setAttribute('aDim', new THREE.InstancedBufferAttribute(dims, 1))
      mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); mesh.frustumCulled = false
      this.malhas.push({ forma, mesh, torres: lista }); this.materiais.push(mat); this.dinamico.add(mesh)
    })
  }

  /** Cada estado é uma peça do mapa real, em relevo: altura e cor pela variação da atividade escolhida. */
  private construirEstados(polos: Polo[]) {
    const porSigla = new Map(polos.map((p) => [p.sigla, p]))
    UFS_GEO.forEach((uf) => {
      const p = porSigla.get(uf.sigla)
      const altura = p ? p.base : alturaEstado(null)
      const cor = new THREE.Color(p ? p.cor : '#5d6f8f')
      const tampa = p ? cor.clone().lerp(new THREE.Color(0x1b2a47), 0.35) : new THREE.Color(0x2a3b5e)
      const lado = tampa.clone().multiplyScalar(0.55)
      const formas = uf.aneis.map((anel) => new THREE.Shape(anel.map(([x, z]) => new THREE.Vector2(x, -z))))
      const geo = new THREE.ExtrudeGeometry(formas, { depth: altura, bevelEnabled: false, curveSegments: 1 })
      geo.rotateX(-Math.PI / 2)
      const mats = [new THREE.MeshLambertMaterial({ color: tampa, transparent: true, opacity: 0.97 }), new THREE.MeshLambertMaterial({ color: lado, transparent: true, opacity: 0.97 })]
      const mesh = new THREE.Mesh(geo, mats)
      mesh.userData.sigla = p ? uf.sigla : null
      this.dinamico.add(mesh)
      const borda = uf.aneis.map((anel) => {
        const g = new THREE.BufferGeometry().setFromPoints(anel.map(([x, z]) => new THREE.Vector3(x, altura + 0.004, z)))
        const l = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: p ? 0xdfe9ff : 0x8fa3c4, transparent: true, opacity: p ? 0.55 : 0.25 }))
        this.dinamico.add(l)
        return l
      })
      this.pecas.push({ sigla: uf.sigla, mesh, borda, pesquisado: !!p })
      if (p) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.brilhoTex, color: new THREE.Color(p.cor), transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }))
        sp.position.set(p.x, altura + 0.6, p.z); sp.scale.set(2.2, 1.6, 1); this.dinamico.add(sp); this.brilhos.push({ polo: p, sprite: sp })
      }
    })
    this.aplicarSelecaoMapa()
  }

  /** Clareia o estado escolhido e apaga os demais. */
  private aplicarSelecaoMapa() {
    this.pecas.forEach(({ sigla, mesh, borda, pesquisado }) => {
      const ativo = this.selecionado === 'BR' || this.selecionado === sigla
      ;(mesh.material as THREE.MeshLambertMaterial[]).forEach((m) => { m.opacity = ativo ? 0.97 : 0.35; m.emissive.setHex(this.selecionado === sigla ? 0x0d3d7a : 0x000000) })
      borda.forEach((l) => { (l.material as THREE.LineBasicMaterial).opacity = this.selecionado === sigla ? 1 : ativo ? (pesquisado ? 0.55 : 0.25) : 0.12 })
    })
  }

  private construirRotulos(polos: Polo[]) {
    // Só os estados com a atividade escolhida ganham rótulo; os outros continuam clicáveis no próprio mapa.
    polos.filter((p) => p.variacao != null).forEach((p) => {
      const b = document.createElement('button')
      b.type = 'button'; b.className = 'city-label'; b.style.setProperty('--label-color', p.cor)
      const dot = document.createElement('span'); dot.className = 'city-label-dot'; dot.style.background = p.cor
      const nome = document.createElement('span'); nome.className = 'city-label-name'; nome.textContent = p.sigla
      const val = document.createElement('span'); val.className = 'city-label-sla'; val.textContent = fmtPct(p.variacao)
      b.append(dot, nome, val)
      b.setAttribute('aria-label', `${p.nome}: ${fmtPct(p.variacao)}. Filtrar estado.`)
      b.addEventListener('click', () => this.onSelect(p.sigla))
      this.labelHost.appendChild(b)
      this.rotulos.set(p.sigla, b); this.ancoras.set(p.sigla, new THREE.Vector3(p.x, p.alturaRotulo, p.z))
      this.estadoRotulo(p.sigla)
    })
  }

  private estadoRotulo(sigla: string) {
    const r = this.rotulos.get(sigla)
    if (!r) return
    r.classList.toggle('is-selected', this.selecionado === sigla)
    r.classList.toggle('is-dimmed', this.selecionado !== 'BR' && this.selecionado !== sigla)
  }

  setSelected(sigla: string) {
    if (this.selecionado === sigla) return
    this.selecionado = sigla
    this.malhas.forEach(({ mesh, torres }) => {
      const at = mesh.geometry.getAttribute('aDim') as THREE.InstancedBufferAttribute
      torres.forEach((t, i) => at.setX(i, this.dimDe(t))); at.needsUpdate = true
    })
    this.rotulos.forEach((_, s) => this.estadoRotulo(s))
    this.aplicarSelecaoMapa()
  }

  setPlaying(v: boolean) { this.girando = v }
  private zoom = 45
  /** Distância em que o mapa inteiro cabe no quadro, conforme o formato da área (larga e baixa ou alta). */
  private distanciaQueCabe() {
    const v = THREE.MathUtils.degToRad(this.camera.fov)
    const h = 2 * Math.atan(Math.tan(v / 2) * this.camera.aspect)
    const elev = Math.asin(DIRECAO.y)
    const porLargura = (RAIO_MAPA * 0.92) / Math.tan(h / 2)
    const porAltura = (RAIO_MAPA * Math.sin(elev) + 1.9) / Math.tan(v / 2) // profundidade encurtada + altura das torres
    return Math.max(porLargura, porAltura)
  }
  setZoom(p: number) {
    this.zoom = Math.max(0, Math.min(100, p))
    const d = this.distanciaQueCabe() * (0.5 + (this.zoom / 100) * 1.1)
    const dir = this.camera.position.clone().sub(this.controls.target).normalize()
    this.camera.position.copy(this.controls.target).add(dir.multiplyScalar(d)); this.controls.update()
  }
  resetView() {
    this.controls.target.copy(ALVO_PADRAO)
    this.camera.position.copy(ALVO_PADRAO).add(DIRECAO.clone().multiplyScalar(this.distanciaQueCabe() * (0.5 + (this.zoom / 100) * 1.1)))
    this.controls.update()
  }

  private mover = (e: PointerEvent) => {
    const r = this.container.getBoundingClientRect()
    if (!r.width || !r.height) return
    this.ponteiroTela = { x: e.clientX - r.left, y: e.clientY - r.top }
    this.ponteiro.x = (this.ponteiroTela.x / r.width) * 2 - 1; this.ponteiro.y = -(this.ponteiroTela.y / r.height) * 2 + 1
    this.ativo = true
    if (this.apertado && Math.hypot(e.clientX - this.inicio.x, e.clientY - this.inicio.y) > 4) this.arrastando = true
  }
  private sair = () => { this.ativo = false; this.limparHover() }
  private apertar = (e: PointerEvent) => { this.apertado = true; this.arrastando = false; this.inicio = { x: e.clientX, y: e.clientY } }
  private soltar = () => {
    if (this.apertado && !this.arrastando && this.hoverId) {
      const t = this.torres.find((x) => x.id === this.hoverId)
      if (t) this.onSelect(t.sigla)
    } else if (this.apertado && !this.arrastando) {
      // clique na peça do estado (fora das torres)
      this.ray.setFromCamera(this.ponteiro, this.camera)
      const h = this.ray.intersectObjects(this.pecas.filter((x) => x.pesquisado).map((x) => x.mesh), false)[0]
      const sigla = h?.object.userData.sigla as string | undefined
      if (sigla) this.onSelect(sigla)
    }
    this.apertado = false; this.arrastando = false
  }
  private soltarJanela = () => { this.apertado = false; this.arrastando = false }

  private limparHover() {
    if (!this.hoverId) return
    this.hoverId = null; this.destaque.visible = false; this.renderer.domElement.style.cursor = 'grab'; this.onHover(null, 0, 0)
  }

  private atualizarHover() {
    if (!this.malhas.length || !this.ativo || this.arrastando) { if (!this.ativo) this.limparHover(); return }
    this.ray.setFromCamera(this.ponteiro, this.camera)
    let melhor: { d: number; t: Torre } | null = null
    for (const { mesh, torres } of this.malhas) {
      const h = this.ray.intersectObject(mesh, false)[0]
      if (h && h.instanceId !== undefined && (!melhor || h.distance < melhor.d)) melhor = { d: h.distance, t: torres[h.instanceId] }
    }
    if (!melhor) { this.limparHover(); return }
    const t = melhor.t, novo = this.hoverId !== t.id
    this.hoverId = t.id
    this.destaque.visible = true; this.destaque.position.set(t.x, 0.08, t.z); this.destaque.scale.setScalar(Math.max(0.18, t.largura * 1.2))
    ;(this.destaque.material as THREE.MeshBasicMaterial).color.set(t.cor)
    this.renderer.domElement.style.cursor = 'pointer'
    const agora = performance.now()
    if (novo || agora - this.ultimoHover > 90) { this.ultimoHover = agora; this.onHover(t, this.ponteiroTela.x, this.ponteiroTela.y) }
  }

  private redimensionar = () => {
    const w = this.container.clientWidth, h = this.container.clientHeight
    if (!w || !h) return
    const asp = w / h
    this.camera.aspect = asp; this.camera.fov = asp < 1.2 ? 52 : 40; this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75)); this.renderer.setSize(w, h)
    this.setZoom(this.zoom)
  }

  private atualizarRotulos() {
    const w = this.container.clientWidth, h = this.container.clientHeight, v = new THREE.Vector3()
    const itens = Array.from(this.ancoras.entries()).map(([s, p]) => { v.copy(p).project(this.camera); return { s, x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, z: v.z } }).sort((a, b) => a.z - b.z)
    const usados: Array<{ x1: number; y1: number; x2: number; y2: number }> = []
    itens.forEach((it) => {
      const r = this.rotulos.get(it.s); if (!r) return
      const lw = r.offsetWidth || 70, lh = r.offsetHeight || 22
      const x = Math.min(w - lw / 2 - 6, Math.max(lw / 2 + 6, it.x)), passo = lh + 4
      const offs = [0]; for (let k = 1; k <= 3; k += 1) offs.push(-k * passo, k * passo)
      let y = it.y
      for (const o of offs) {
        const c = Math.min(h - 6, Math.max(lh + 8, it.y + o))
        const caixa = { x1: x - lw / 2 - 3, y1: c - lh - 3, x2: x + lw / 2 + 3, y2: c + 2 }
        y = c
        if (!usados.some((u) => caixa.x1 < u.x2 && caixa.x2 > u.x1 && caixa.y1 < u.y2 && caixa.y2 > u.y1)) break
      }
      usados.push({ x1: x - lw / 2 - 3, y1: y - lh - 3, x2: x + lw / 2 + 3, y2: y + 2 })
      const visivel = it.z < 1 && it.x > -100 && it.x < w + 100
      const abaixo = y > it.y + 2
      r.classList.toggle('is-below', abaixo)
      r.style.opacity = visivel ? '1' : '0'; r.style.pointerEvents = visivel ? 'auto' : 'none'
      r.style.left = `${x}px`; r.style.top = `${y}px`
      r.style.setProperty('--leader', `${Math.max(6, abaixo ? y - lh - it.y + 6 : it.y - y + 6)}px`)
    })
  }

  private animar = (agora: number) => {
    if (this.descartado) return
    this.quadro = requestAnimationFrame(this.animar)
    const dt = Math.min(0.05, (agora - this.ultimoQuadro) / 1000); this.ultimoQuadro = agora
    if (!this.reduced) {
      this.tempo += dt
      const pp = this.poeira.geometry.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < this.poeiraVel.length; i += 1) { const y = pp.getY(i) + this.poeiraVel[i] * dt; pp.setY(i, y > 5.2 ? 0.2 : y) }
      pp.needsUpdate = true
      if (this.faiscas) {
        const fp = this.faiscas.geometry.getAttribute('position') as THREE.BufferAttribute
        for (let i = 0; i < this.faiscaVel.length; i += 1) {
          const oy = this.faiscaOrigem[i * 3 + 1]
          let y = fp.getY(i) + this.faiscaVel[i] * dt
          if (y > oy + 1.4) { y = oy; fp.setX(i, this.faiscaOrigem[i * 3] + (Math.random() - 0.5) * 0.08); fp.setZ(i, this.faiscaOrigem[i * 3 + 2] + (Math.random() - 0.5) * 0.08) }
          fp.setY(i, y); fp.setX(i, fp.getX(i) + Math.sin(this.tempo * 2 + i) * 0.0015)
        }
        fp.needsUpdate = true
      }
    }
    this.controls.autoRotate = this.girando && !this.hoverId
    this.controls.update()
    const pulso = this.reduced ? 0 : Math.sin(this.tempo * 1.2)
    this.brilhos.forEach(({ polo, sprite }) => {
      const ativo = this.selecionado === 'BR' || this.selecionado === polo.sigla
      ;(sprite.material as THREE.SpriteMaterial).opacity = (ativo ? 0.16 : 0.03) + pulso * 0.02
    })
    this.materiais.forEach((m) => { m.uniforms.uTime.value = this.tempo })
    this.atualizarRotulos(); this.atualizarHover()
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.descartado = true; cancelAnimationFrame(this.quadro); this.resizeObs.disconnect()
    const el = this.renderer.domElement
    el.removeEventListener('pointermove', this.mover); el.removeEventListener('pointerleave', this.sair)
    el.removeEventListener('pointerdown', this.apertar); el.removeEventListener('pointerup', this.soltar)
    window.removeEventListener('pointerup', this.soltarJanela)
    this.controls.dispose(); descartar(this.scene); this.brilhoTex.dispose(); this.labelHost.replaceChildren()
    this.renderer.dispose(); el.remove()
  }
}
