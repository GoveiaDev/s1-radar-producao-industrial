import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivitiesTable } from './components/ActivitiesTable'
import { CompositionPanel } from './components/CompositionPanel'
import { Icon, type IconName } from './components/Icon'
import { KpiCard } from './components/KpiCard'
import { ProductionChart } from './components/ProductionChart'
import { StatesPanel } from './components/StatesPanel'
import { TopBar } from './components/TopBar'
import { criarModelo, type Modelo } from './data/metrics'
import type { Dados, Filtros, Periodo } from './data/types'

// A cena 3D (three.js) é o maior peso: carrega depois, para cartões e gráficos ficarem prontos antes.
const IndustryPanel = lazy(() => import('./components/IndustryPanel').then((m) => ({ default: m.IndustryPanel })))

const PADRAO: Filtros = { atv: '3.24', loc: 'BR', per: 'corrente' }
const ICONES: Record<string, { icon: IconName; cor: string }> = {
  var: { icon: 'trend', cor: '#12239e' },
  v19: { icon: 'clock', cor: '#118dff' },
  mes: { icon: 'target', cor: '#e66c37' },
  pico: { icon: 'arrowUp', cor: '#744ec2' },
  indice: { icon: 'box', cor: '#197278' },
  alta: { icon: 'layers', cor: '#f2c80f' },
}

function lerFiltros(m: Modelo): Filtros {
  const p = new URLSearchParams(window.location.search)
  const atv = p.get('atividade'), loc = p.get('local'), per = p.get('periodo')
  const perOk: Periodo = per === 'u12' ? 'u12' : per && m.anos.includes(Number(per)) ? Number(per) : 'corrente'
  const f: Filtros = {
    atv: atv && m.atividade(atv) ? atv : PADRAO.atv,
    loc: loc && m.D.locais.some((l) => l.sigla === loc) ? loc : 'BR',
    per: perOk,
  }
  if (m.atividade(f.atv)?.classe) f.loc = 'BR'
  return f
}

export default function App() {
  const [modelo, setModelo] = useState<Modelo | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    fetch('./dados.json', { cache: 'no-cache' })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() as Promise<Dados> })
      .then((d) => setModelo(criarModelo(d)))
      .catch((e) => setErro(String(e)))
  }, [])
  if (erro) return <div className="app"><p className="carregando">Não foi possível carregar os dados ({erro}).</p></div>
  if (!modelo) return <div className="app"><div className="ambient" aria-hidden="true" /><p className="carregando">carregando a produção industrial…</p></div>
  return <Radar modelo={modelo} />
}

function Radar({ modelo }: { modelo: Modelo }) {
  const [filtros, setFiltros] = useState<Filtros>(() => lerFiltros(modelo))
  const [desde, setDesde] = useState(2015)
  // Tema claro (paleta do C5) ou escuro; segue o sistema e lembra a escolha do visitante.
  const [escuro, setEscuro] = useState(() => {
    try { const s = localStorage.getItem('s1-tema'); if (s) return s === 'escuro' } catch { /* sem armazenamento */ }
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  })
  useEffect(() => {
    document.documentElement.dataset.theme = escuro ? 'dark' : 'light'
    try { localStorage.setItem('s1-tema', escuro ? 'escuro' : 'claro') } catch { /* sem armazenamento */ }
  }, [escuro])
  const sobre = useRef<HTMLDialogElement>(null)
  const painel = useMemo(() => modelo.painel(filtros, desde), [modelo, filtros, desde])
  const atv = modelo.atividade(filtros.atv)!
  const loc = modelo.local(filtros.loc)

  const mudar = useCallback((p: Partial<Filtros>) => {
    setFiltros((f) => {
      const n = { ...f, ...p }
      if (p.atv && modelo.atividade(p.atv)?.classe) n.loc = 'BR'
      if (p.loc && p.loc !== 'BR' && modelo.atividade(n.atv)?.classe) n.atv = '3.24'
      return n
    })
  }, [modelo])
  const limpar = useCallback(() => setFiltros(PADRAO), [])
  const escolherEstado = useCallback((sigla: string) => mudar({ loc: filtros.loc === sigla ? 'BR' : sigla }), [filtros.loc, mudar])

  useEffect(() => {
    const p = new URLSearchParams()
    if (filtros.atv !== PADRAO.atv) p.set('atividade', filtros.atv)
    if (filtros.loc !== 'BR') p.set('local', filtros.loc)
    if (filtros.per !== 'corrente') p.set('periodo', String(filtros.per))
    const q = p.toString()
    window.history.replaceState(null, '', `${window.location.pathname}${q ? `?${q}` : ''}`)
  }, [filtros])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && !sobre.current?.open) limpar() }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [limpar])

  return (
    <div className="app">
      <div className="ambient" aria-hidden="true" />
      <div className="noise" aria-hidden="true" />
      <TopBar modelo={modelo} filtros={filtros} onChange={mudar} onClear={limpar} onSobre={() => sobre.current?.showModal()} escuro={escuro} onTema={() => setEscuro((v) => !v)} />

      <main className="dashboard">
        <p className="leitura" aria-live="polite"><span className="leitura-tag">LEITURA</span>{painel.leitura}</p>

        <section className="kpi-grid" aria-label="Indicadores principais">
          {painel.kpis.map((k, i) => (
            <KpiCard key={k.id} kpi={k} icon={ICONES[k.id].icon} color={ICONES[k.id].cor} index={i} navy={k.id === 'alta'} />
          ))}
        </section>

        <div className="main-grid">
          <Suspense fallback={<div className="panel city-panel city-skeleton" role="status"><span className="city-skeleton-label">montando o mapa 3D…</span></div>}>
            <IndustryPanel mapa={painel.mapa} local={filtros.loc} localNome={loc.nome} atividade={atv.curto} janela={painel.janelaEstados.rot} onSelect={escolherEstado} />
          </Suspense>

          <aside className="side-stack">
            <CompositionPanel composicao={painel.composicao} localNome={loc.nome} janela={painel.janela.rot} />
            <StatesPanel estados={painel.estados} atividade={atv.curto} janela={painel.janelaEstados.rot} ativo={filtros.loc} classe={!!atv.classe} onSelect={escolherEstado} />
          </aside>

          <div className="bottom-grid">
            <ProductionChart serie={painel.serie} ref2019={painel.ref2019} janela={painel.janela} titulo={`${atv.curto} · ${loc.nome}`} desde={desde} onDesde={setDesde} />
            <ActivitiesTable linhas={painel.tabela} ativa={filtros.atv} localNome={loc.nome} janela={`${painel.janela.rot} contra ${painel.janela.contra}`} onSelect={(cod) => mudar({ atv: cod })} />
          </div>
        </div>

        <footer className="page-foot">
          <span className="page-foot-brand"><span className="page-foot-mark" aria-hidden="true"><Icon name="sparkle" size={13} /></span>Ramon Goveia · S1 · radar da produção industrial</span>
          <span className="page-foot-meta">IBGE · PIM-PF · React · TypeScript · Three.js · atualização automática semanal</span>
          <span className="page-foot-keys"><a href="https://github.com/GoveiaDev/s1-radar-producao-industrial">código e notebook</a> <span>·</span> <kbd>Esc</kbd> limpar filtros</span>
        </footer>
      </main>

      <dialog ref={sobre} className="sobre" aria-labelledby="sobreTit">
        <h2 id="sobreTit">Como funciona, e o que este painel não permite afirmar</h2>
        <ul>
          <li><b>Fonte:</b> IBGE, Pesquisa Industrial Mensal – Produção Física (PIM-PF), pela API do SIDRA. Tabela 8888: 27 atividades para o Brasil e os 17 estados pesquisados. Tabela 8885: classes da indústria pesada, só para o Brasil. Mensal desde janeiro de 2002.</li>
          <li><b>O número:</b> índice de volume produzido (2022 = 100), não valor em reais. Variação de um período = soma dos índices ÷ soma do mesmo período do ano anterior, a mesma conta do IBGE, conferida a cada atualização com as variações oficiais.</li>
          <li><b>Período corrente:</b> o ano até o último mês publicado do local. A pesquisa regional sai cerca de uma semana depois da nacional; o mapa 3D e a lista de estados usam o último mês comum aos estados.</li>
          <li><b>Mapa 3D:</b> o mapa real do Brasil, com o contorno oficial dos estados (malha do IBGE). Cada estado sobe ou afunda e muda de cor conforme a variação da atividade escolhida (estável entre −1% e +1%); em cima, uma torre por atividade, com altura pelo índice médio do período. Estados em cinza ficam fora da pesquisa regional do IBGE.</li>
          <li><b>Cobertura:</b> o IBGE só publica as atividades com peso em cada estado. Sem dado, sem construção e sem estimativa.</li>
          <li><b>Limites:</b> volume não é faturamento nem margem; "extrativas" junta minério e petróleo; o dado mostra o quê, não o porquê.</li>
        </ul>
        <form method="dialog"><button type="submit">Fechar</button></form>
      </dialog>
    </div>
  )
}
