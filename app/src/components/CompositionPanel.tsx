import { useState } from 'react'
import type { Painel } from '../data/types'
import { Donut } from './Donut'
import { Icon } from './Icon'

interface Props {
  composicao: Painel['composicao']
  localNome: string
  janela: string
}

export function CompositionPanel({ composicao, localNome, janela }: Props) {
  const [ativo, setAtivo] = useState<string | null>(null)
  const total = composicao.reduce((s, x) => s + x.n, 0)
  const sel = composicao.find((x) => x.id === ativo)
  const alta = composicao.find((x) => x.id === 'alta')
  return (
    <section className="panel comp-panel" aria-label="Atividades em alta e em queda">
      <header className="panel-head">
        <div className="panel-heading">
          <h2 className="panel-title"><Icon name="layers" size={15} />Termômetro do local</h2>
          <p className="panel-sub">{localNome} · atividades por situação em {janela}</p>
        </div>
        <span className="chip chip--muted">{total} atividades</span>
      </header>
      <div className="comp-body">
        <Donut
          slices={composicao}
          activeId={ativo}
          onActive={setAtivo}
          centerValue={`${sel ? sel.n : alta?.n ?? 0}`}
          centerLabel={sel ? sel.label.toLowerCase() : 'em alta'}
        />
        <div className="comp-legend">
          {composicao.map((s) => (
            <div key={s.id} className={`comp-row${ativo === s.id ? ' is-active' : ''}`} onMouseEnter={() => setAtivo(s.id)} onMouseLeave={() => setAtivo(null)}>
              <i className="comp-dot" style={{ background: s.color }} />
              <span className="comp-label">{s.label}</span>
              <span className="comp-value">{s.n}</span>
            </div>
          ))}
          <div className={`comp-foot${(alta?.value ?? 0) >= 0.5 ? ' is-good' : ' is-warn'}`}>
            <Icon name="target" size={12} />
            <span>{Math.round((alta?.value ?? 0) * 100)}% das atividades crescendo</span>
          </div>
        </div>
      </div>
    </section>
  )
}
