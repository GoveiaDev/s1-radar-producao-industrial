import { useState } from 'react'
import type { LinhaAtividade } from '../data/types'
import { STATUS_COLORS, fmtPct } from '../data/metrics'
import { Icon } from './Icon'
import { Sparkline } from './Sparkline'

type Chave = 'nome' | 'variacao' | 'vs2019' | 'ultimoMes' | 'indice'

interface Props {
  linhas: LinhaAtividade[]
  ativa: string
  localNome: string
  janela: string
  onSelect: (cod: string) => void
}

const COLUNAS: Array<{ k: Chave; rot: string; num: boolean }> = [
  { k: 'nome', rot: 'Atividade', num: false },
  { k: 'variacao', rot: 'Período', num: true },
  { k: 'vs2019', rot: 'vs 2019', num: true },
  { k: 'ultimoMes', rot: 'Último mês', num: true },
  { k: 'indice', rot: 'Índice', num: true },
]

export function ActivitiesTable({ linhas, ativa, localNome, janela, onSelect }: Props) {
  const [ord, setOrd] = useState<{ k: Chave; dir: 'asc' | 'desc' }>({ k: 'variacao', dir: 'desc' })
  const val = (l: LinhaAtividade, k: Chave) => (k === 'nome' ? 0 : (l[k] as number | null) ?? -Infinity)
  const ordenadas = [...linhas].sort((a, b) => {
    const f = ord.dir === 'asc' ? 1 : -1
    return ord.k === 'nome' ? a.nome.localeCompare(b.nome, 'pt-BR') * f : (val(a, ord.k) - val(b, ord.k)) * f
  })
  const trocar = (k: Chave) => setOrd((o) => (o.k === k ? { k, dir: o.dir === 'asc' ? 'desc' : 'asc' } : { k, dir: k === 'nome' ? 'asc' : 'desc' }))
  const max = Math.max(0.05, ...linhas.map((l) => Math.abs(l.variacao ?? 0)))
  const cel = (v: number | null) => <span className={v == null ? 'muted' : v >= 0 ? 'pos' : 'neg'}>{fmtPct(v)}</span>

  return (
    <section className="panel table-panel" aria-label="Atividades do local">
      <header className="panel-head">
        <div className="panel-heading">
          <h2 className="panel-title"><Icon name="layers" size={15} />Atividades · {localNome}</h2>
          <p className="panel-sub">{janela} · clique numa linha para ver a atividade · · = classe da indústria pesada</p>
        </div>
        <span className="chip chip--muted">{linhas.length} linhas</span>
      </header>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {COLUNAS.map((c) => (
                <th key={c.k} className={c.num ? 'is-numeric' : undefined} aria-sort={ord.k === c.k ? (ord.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  <button type="button" className={ord.k === c.k ? 'is-sorted' : ''} onClick={() => trocar(c.k)}>
                    {c.rot}<span className="sort-indicator" aria-hidden="true">{ord.k === c.k ? (ord.dir === 'asc' ? '↑' : '↓') : '↕'}</span>
                  </button>
                </th>
              ))}
              <th className="is-numeric th-trend"><span>5 anos</span></th>
            </tr>
          </thead>
          <tbody>
            {ordenadas.map((l) => (
              <tr key={l.cod} className={`is-clickable${ativa === l.cod ? ' is-active' : ''}`} tabIndex={0} onClick={() => onSelect(l.cod)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(l.cod) } }} aria-label={`Ver ${l.nome}`}>
                <td><span className="table-name"><i className="table-dot" style={{ background: STATUS_COLORS[l.status] }} />{l.nome}</span></td>
                <td>
                  <span className="sla-cell">
                    <span className="sla-track var-track"><i className="var-zero" />
                      {l.variacao != null && <span className="sla-fill" style={{ width: `${(Math.abs(l.variacao) / max) * 50}%`, left: l.variacao >= 0 ? '50%' : `${50 - (Math.abs(l.variacao) / max) * 50}%`, background: STATUS_COLORS[l.status] }} />}
                    </span>
                    <span className="sla-text">{cel(l.variacao)}</span>
                  </span>
                </td>
                <td className="is-numeric">{cel(l.vs2019)}</td>
                <td className="is-numeric">{cel(l.ultimoMes)}</td>
                <td className="is-numeric">{l.indice == null ? '—' : l.indice.toFixed(1).replace('.', ',')}</td>
                <td className="td-trend"><span className="row-spark"><Sparkline values={l.spark} color={STATUS_COLORS[l.status]} width={62} height={22} /></span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <footer className="table-foot">
        <span><i className="table-foot-dot" /> IBGE · PIM-PF · conta conferida com as variações oficiais</span>
        <span className="table-foot-hint">clique no título para ordenar</span>
      </footer>
    </section>
  )
}
