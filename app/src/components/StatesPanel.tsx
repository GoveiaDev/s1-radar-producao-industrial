import type { LinhaEstado } from '../data/types'
import { STATUS_COLORS, fmtPct } from '../data/metrics'
import { Icon } from './Icon'

interface Props {
  estados: LinhaEstado[]
  atividade: string
  janela: string
  ativo: string
  classe: boolean
  onSelect: (sigla: string) => void
}

export function StatesPanel({ estados, atividade, janela, ativo, classe, onSelect }: Props) {
  const max = Math.max(0.05, ...estados.map((e) => Math.abs(e.variacao)))
  return (
    <section className="panel late-panel" aria-label="Variação por estado">
      <header className="panel-head">
        <div className="panel-heading">
          <h2 className="panel-title"><Icon name="pin" size={15} />{atividade} por estado</h2>
          <p className="panel-sub">{janela} · último mês comum aos estados</p>
        </div>
        <span className="chip chip--muted">{estados.length} locais</span>
      </header>
      <div className="late-list states-list">
        {classe && <p className="states-empty">O IBGE publica esta classe só para o Brasil. Escolha uma atividade para comparar estados.</p>}
        {estados.map((e) => {
          const w = (Math.abs(e.variacao) / max) * 50
          return (
            <button key={e.sigla} type="button" className={`late-row states-row${ativo === e.sigla ? ' is-active' : ''}`} onClick={() => onSelect(e.sigla)} aria-pressed={ativo === e.sigla} title={e.nome}>
              <span className="late-name"><i className="late-dot" style={{ background: STATUS_COLORS[e.status] }} />{e.sigla === 'BR' ? 'Brasil' : e.nome}</span>
              <span className="late-track states-track">
                <i className="states-zero" />
                <span className="late-fill" style={{ width: `${w}%`, left: e.variacao >= 0 ? '50%' : `${50 - w}%`, background: STATUS_COLORS[e.status] }} />
              </span>
              <span className="late-value">{fmtPct(e.variacao)}</span>
            </button>
          )
        })}
      </div>
      <footer className="late-foot">
        <span className="late-foot-line" />linha do meio = zero<span className="late-foot-hint">clique para filtrar</span>
      </footer>
    </section>
  )
}
