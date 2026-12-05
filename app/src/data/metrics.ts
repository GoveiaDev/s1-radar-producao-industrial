import type {
  Dados, Filtros, Janela, Kpi, LinhaAtividade, LinhaEstado, Mapa3D, Painel, Periodo, PontoSerie, Polo, Status, Torre,
} from './types'

export const MN = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export const STATUS_COLORS: Record<Status, string> = {
  alta: '#118dff',
  estavel: '#d9b300',
  queda: '#e66c37',
  nd: '#8a8886',
}
export const STATUS_LABEL: Record<Status, string> = { alta: 'em alta', estavel: 'estável', queda: 'em queda', nd: 'sem dado' }

/** Faixa de estabilidade: entre −1% e +1% a atividade conta como estável. */
export function statusDe(v: number | null): Status {
  if (v == null || !Number.isFinite(v)) return 'nd'
  return v > 0.01 ? 'alta' : v < -0.01 ? 'queda' : 'estavel'
}

const AGREGADOS = ['1', '3']
const CHAMINES = ['3.24', '3.23', '3.17', '3.19', '3.20', 'c24.1', 'c24.2', 'c24.4', 'c23.2', 'c17.1']
const PREP: Record<string, string> = { BR: 'no', AM: 'no', PA: 'no', MA: 'no', CE: 'no', RN: 'no', ES: 'no', RJ: 'no', PR: 'no', RS: 'no', MT: 'no', MS: 'no', BA: 'na' }

// Centro aproximado de cada estado (longitude, latitude), para posicionar os polos no mapa 3D.
const CENTRO: Record<string, [number, number]> = {
  AM: [-64.6, -4.2], PA: [-52.3, -4.4], MA: [-45.3, -5.2], CE: [-39.6, -4.6], RN: [-36.0, -5.4], PE: [-37.6, -8.6],
  BA: [-41.7, -12.6], MG: [-44.8, -18.4], ES: [-40.3, -19.8], RJ: [-42.8, -22.6], SP: [-48.8, -22.3], PR: [-51.8, -24.8],
  SC: [-50.2, -27.4], RS: [-53.4, -30.0], MS: [-54.8, -20.6], MT: [-55.9, -12.9], GO: [-49.6, -15.9],
}
const ESCALA = 0.58
export const posicao = (sigla: string) => {
  const [lon, lat] = CENTRO[sigla] ?? [-48, -15]
  return { x: (lon + 49.8) * ESCALA, z: (-lat - 16.2) * ESCALA }
}

export function criarModelo(D: Dados) {
  const A0 = D.ano0
  const nmB = (D.ultimo.brasil.ano - A0) * 12 + D.ultimo.brasil.mes
  const nmE = (D.ultimo.estados.ano - A0) * 12 + D.ultimo.estados.mes
  const todas = [...D.atividades, ...D.classes.map((c) => ({ ...c, classe: true }))]
  const atividade = (cod: string) => todas.find((a) => a.cod === cod)
  const local = (sigla: string) => D.locais.find((l) => l.sigla === sigla) ?? D.locais[0]
  const serie = (cod: string, sigla: string) => D.series[`${cod}|${sigla}`] ?? null
  const nmDe = (sigla: string) => (sigla === 'BR' ? nmB : nmE)
  const anoDe = (i: number) => A0 + Math.floor(i / 12)
  const rotMes = (i: number) => `${MN[((i % 12) + 12) % 12]}/${anoDe(i)}`
  const noLocal = (sigla: string) => `${PREP[sigla] ?? 'em'} ${local(sigla).nome}`

  // A mesma conta do IBGE: soma dos índices do período ÷ soma do mesmo intervalo deslocado − 1
  const soma = (s: Array<number | null> | null, m0: number, m1: number) => {
    if (!s || m0 < 0 || m1 >= s.length) return null
    let t = 0
    for (let i = m0; i <= m1; i += 1) {
      const v = s[i]
      if (v == null) return null
      t += v
    }
    return t
  }
  const variacao = (s: Array<number | null> | null, m0: number, m1: number, d = 12) => {
    const a = soma(s, m0, m1), b = soma(s, m0 - d, m1 - d)
    return a != null && b ? a / b - 1 : null
  }
  const media = (s: Array<number | null> | null, m0: number, m1: number) => {
    const a = soma(s, m0, m1)
    return a == null ? null : a / (m1 - m0 + 1)
  }

  function janela(per: Periodo, nm: number): Janela {
    const u = nm - 1, ua = anoDe(u), um = u % 12
    if (per === 'corrente')
      return { m0: (ua - A0) * 12, m1: u, rot: `jan–${MN[um]} ${ua}`, contra: `jan–${MN[um]} ${ua - 1}`, em: um === 0 ? `Em janeiro de ${ua}` : `De janeiro a ${MES[um]} de ${ua}` }
    if (per === 'u12') return { m0: u - 11, m1: u, rot: `12 meses até ${rotMes(u)}`, contra: 'os 12 meses anteriores', em: `Nos 12 meses até ${rotMes(u)}` }
    const m0 = (per - A0) * 12, m1 = Math.min(m0 + 11, u), cheio = m1 - m0 === 11
    return { m0, m1, rot: cheio ? String(per) : `jan–${MN[m1 % 12]} ${per}`, contra: cheio ? String(per - 1) : `jan–${MN[m1 % 12]} ${per - 1}`, em: cheio ? `Em ${per}` : `De janeiro a ${MES[m1 % 12]} de ${per}` }
  }
  const vs2019 = (s: Array<number | null> | null, J: Janela) => {
    const d = (anoDe(J.m1) - 2019) * 12
    return d > 12 ? variacao(s, J.m0, J.m1, d) : null // em 2020 seria igual à variação do período
  }
  // Uma coluna por ano, sempre com a mesma janela do período escolhido (jan–out com jan–out…)
  const porAno = (J: Janela, f: (m0: number, m1: number) => number | null) => {
    const out: number[] = []
    for (let y = A0 + 1; y <= anoDe(J.m1); y += 1) {
      const k = (y - anoDe(J.m1)) * 12
      const v = f(J.m0 + k, J.m1 + k)
      if (v != null && Number.isFinite(v)) out.push(v)
    }
    return out
  }
  const divisoes = (sigla: string) => D.atividades.filter((a) => !AGREGADOS.includes(a.cod) && serie(a.cod, sigla))

  const anos = (() => {
    const o: number[] = []
    for (let y = D.ultimo.brasil.ano - 1; y >= A0 + 1; y -= 1) o.push(y)
    return o
  })()

  function painel(F: Filtros, desde: number): Painel {
    const a = atividade(F.atv) ?? D.atividades[0]
    const L = local(F.loc)
    const s = serie(a.cod, L.sigla)
    const J = janela(F.per, nmDe(L.sigla))
    const JE = janela(F.per, nmE)
    const pc = (v: number | null) => (v == null ? '—' : `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(1).replace('.', ',')}%`)

    // ---- KPIs
    const v = variacao(s, J.m0, J.m1)
    const v19 = vs2019(s, J)
    const u = J.m1
    const yoy = s && s[u] != null && s[u - 12] ? (s[u] as number) / (s[u - 12] as number) - 1 : null
    let pico = -Infinity, ip = -1
    for (let i = 11; i <= u; i += 1) {
      const m = media(s, i - 11, i)
      if (m != null && m > pico) { pico = m; ip = i }
    }
    const mAt = media(s, u - 11, u)
    const dPico = mAt != null && ip >= 0 ? mAt / pico - 1 : null
    const divs = divisoes(L.sigla)
      .map((d) => ({ d, v: variacao(serie(d.cod, L.sigla), J.m0, J.m1) }))
      .filter((x): x is { d: typeof x.d; v: number } => x.v != null)
      .sort((p, q) => q.v - p.v)
    const altas = divs.filter((x) => x.v > 0).length
    const ind = media(s, J.m0, J.m1)
    const tomDe = (x: number | null): Kpi['tom'] => (x == null || Math.abs(x) < 0.0005 ? 'neutro' : x > 0 ? 'bom' : 'ruim')

    const kpis: Kpi[] = [
      { id: 'var', label: 'Produção no período', valor: v, texto: pc(v), nota: `${J.rot} contra ${J.contra}`, tom: tomDe(v), spark: porAno(J, (m0, m1) => variacao(s, m0, m1)) },
      { id: 'v19', label: 'Contra 2019', valor: v19, texto: pc(v19), nota: v19 == null ? 'sem comparação para este período' : 'mesmos meses de 2019, antes da pandemia', tom: tomDe(v19), spark: porAno(J, (m0, m1) => media(s, m0, m1)) },
      { id: 'mes', label: `Último mês · ${rotMes(u)}`, valor: yoy, texto: pc(yoy), nota: `contra ${rotMes(u - 12)}`, tom: tomDe(yoy), spark: porAno(J, (_m0, m1) => (s && s[m1] != null && s[m1 - 12] ? (s[m1] as number) / (s[m1 - 12] as number) - 1 : null)) },
      { id: 'pico', label: 'Distância do pico', valor: dPico, texto: dPico == null ? '—' : dPico > -0.0005 ? 'no pico' : pc(dPico), nota: ip >= 0 ? `pico de 12 meses: ${rotMes(ip - 11)}–${rotMes(ip)}` : '—', tom: dPico != null && dPico > -0.02 ? 'bom' : 'ruim', spark: porAno(J, (_m0, m1) => media(s, m1 - 11, m1)) },
      { id: 'indice', label: 'Índice médio (2022 = 100)', valor: ind, texto: ind == null ? '—' : ind.toFixed(1).replace('.', ','), nota: `média de ${J.rot}`, tom: 'neutro', spark: porAno(J, (m0, m1) => media(s, m0, m1)) },
      { id: 'alta', label: `Atividades em alta ${noLocal(L.sigla)}`, valor: divs.length ? altas / divs.length : null, texto: divs.length ? `${altas} de ${divs.length}` : '—', nota: `com produção maior que em ${J.contra}`, tom: divs.length && altas / divs.length >= 0.5 ? 'bom' : 'ruim', spark: porAno(J, (m0, m1) => { const vs = divisoes(L.sigla).map((d) => variacao(serie(d.cod, L.sigla), m0, m1)).filter((x): x is number => x != null); return vs.length ? vs.filter((x) => x > 0).length : null }) },
    ]

    // ---- leitura
    let leitura = `${J.em}, a produção de ${a.curto.toLowerCase()} ${noLocal(L.sigla)} ${v == null ? 'não tem comparação' : `${v >= 0 ? 'cresceu' : 'caiu'} ${Math.abs(v * 100).toFixed(1).replace('.', ',')}%`} contra ${J.contra}.`
    if (v19 != null) leitura += ` Contra os mesmos meses de 2019, está ${Math.abs(v19 * 100).toFixed(1).replace('.', ',')}% ${v19 >= 0 ? 'acima' : 'abaixo'}.`
    if (divs.length) leitura += ` ${altas} de ${divs.length} atividades cresceram ${noLocal(L.sigla)}.`

    // ---- composição do local: alta, estável, queda
    const cont = { alta: 0, estavel: 0, queda: 0 }
    divs.forEach((x) => { const st = statusDe(x.v); if (st !== 'nd') cont[st] += 1 })
    const tot = Math.max(1, divs.length)
    const composicao = (['alta', 'estavel', 'queda'] as const).map((id) => ({
      id, label: id === 'alta' ? 'Em alta' : id === 'estavel' ? 'Estáveis (±1%)' : 'Em queda', value: cont[id] / tot, n: cont[id], color: STATUS_COLORS[id],
    }))

    // ---- estados (janela comum aos estados)
    const estados: LinhaEstado[] = a.classe ? [] : D.locais
      .map((l) => ({ sigla: l.sigla, nome: l.nome, variacao: variacao(serie(a.cod, l.sigla), JE.m0, JE.m1) }))
      .filter((x): x is { sigla: string; nome: string; variacao: number } => x.variacao != null)
      .map((x) => ({ ...x, status: statusDe(x.variacao) }))
      .sort((p, q) => q.variacao - p.variacao)

    // ---- série mensal
    const i0 = Math.max(11, (desde - A0) * 12)
    const nm = nmDe(L.sigla)
    const pontos: PontoSerie[] = []
    for (let i = i0; i < nm; i += 1) {
      const x = s ? s[i] : null
      pontos.push({ mes: i, rot: rotMes(i), indice: x ?? null, media12: media(s, i - 11, i), yoy: s && x != null && s[i - 12] ? x / (s[i - 12] as number) - 1 : null })
    }
    const ref2019 = media(s, (2019 - A0) * 12, (2019 - A0) * 12 + 11)

    // ---- tabela de atividades do local
    const fontes = L.sigla === 'BR' ? [...D.atividades.filter((x) => !AGREGADOS.includes(x.cod)), ...D.classes] : divisoes(L.sigla)
    const tabela: LinhaAtividade[] = fontes
      .map((x) => {
        const sx = serie(x.cod, L.sigla)
        if (!sx) return null
        const vx = variacao(sx, J.m0, J.m1)
        return {
          cod: x.cod, nome: x.curto + (x.cod.startsWith('c') ? ' ·' : ''), variacao: vx, vs2019: vs2019(sx, J),
          ultimoMes: sx[u] != null && sx[u - 12] ? (sx[u] as number) / (sx[u - 12] as number) - 1 : null,
          indice: media(sx, J.m0, J.m1), status: statusDe(vx),
          spark: (() => { const o: number[] = []; for (let i = Math.max(11, u - 59); i <= u; i += 1) { const m = media(sx, i - 11, i); if (m != null) o.push(m) } return o })(),
        }
      })
      .filter((x): x is LinhaAtividade => x != null)

    // ---- mapa 3D: polos = estados, construções = atividades
    const torres: Torre[] = []
    const polos: Polo[] = []
    const codPolo = !a.classe && serie(a.cod, 'BR') ? a.cod : '1'
    D.locais.filter((l) => l.sigla !== 'BR').forEach((l) => {
      const { x: cx, z: cz } = posicao(l.sigla)
      const lista = divisoes(l.sigla)
      const cols = Math.ceil(Math.sqrt(lista.length))
      const passo = 0.3
      let maxH = 0
      lista.forEach((d, k) => {
        const sx = serie(d.cod, l.sigla)
        const vx = variacao(sx, JE.m0, JE.m1)
        const ix = media(sx, JE.m0, JE.m1)
        const forma: Torre['forma'] = d.cod === '2' ? 'mina' : CHAMINES.includes(d.cod) ? 'chamine' : 'torre'
        const altura = Math.min(2.6, 0.22 + ((ix ?? 60) / 100) * (forma === 'mina' ? 0.55 : 0.95))
        maxH = Math.max(maxH, altura)
        const col = k % cols, lin = Math.floor(k / cols)
        torres.push({
          id: `${d.cod}|${l.sigla}`, cod: d.cod, nome: d.curto, sigla: l.sigla, estado: l.nome, forma,
          x: cx + (col - (cols - 1) / 2) * passo, z: cz + (lin - (Math.ceil(lista.length / cols) - 1) / 2) * passo,
          largura: forma === 'mina' ? 0.3 : forma === 'chamine' ? 0.13 : 0.19, altura, indice: ix, variacao: vx,
          status: statusDe(vx), cor: STATUS_COLORS[statusDe(vx)], destaque: d.cod === F.atv,
        })
      })
      const vp = variacao(serie(codPolo, l.sigla), JE.m0, JE.m1)
      polos.push({ sigla: l.sigla, nome: l.nome, x: cx, z: cz, alturaRotulo: maxH + 0.5, variacao: vp, status: statusDe(vp), cor: STATUS_COLORS[statusDe(vp)] })
    })
    const mapa: Mapa3D = { polos, torres }

    return { janela: J, janelaEstados: JE, kpis, leitura, composicao, estados, serie: pontos, ref2019, tabela, mapa }
  }

  return { D, todas, atividade, local, anos, painel, nmB, nmE, rotMes, codPoloDe: (cod: string) => (atividade(cod)?.classe ? '1' : cod) }
}

export type Modelo = ReturnType<typeof criarModelo>

export const fmtPct = (v: number | null, d = 1) => (v == null || !Number.isFinite(v) ? '—' : `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(d).replace('.', ',')}%`)
