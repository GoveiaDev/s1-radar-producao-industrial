import { useEffect, useId, useRef, useState } from 'react'
import type { Janela, PontoSerie } from '../data/types'
import { fmtPct } from '../data/metrics'
import { Icon } from './Icon'

interface Props {
  serie: PontoSerie[]
  ref2019: number | null
  janela: Janela
  titulo: string
  desde: number
  onDesde: (ano: number) => void
}

const M = { top: 14, right: 64, bottom: 24, left: 40 }

export function ProductionChart({ serie, ref2019, janela, titulo, desde, onDesde }: Props) {
  const [hover, setHover] = useState<number | null>(null)
  // O desenho usa o tamanho real da área, para não sobrar faixa vazia dos lados.
  const caixa = useRef<HTMLDivElement>(null)
  const [tam, setTam] = useState({ w: 760, h: 248 })
  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); if (r.width > 50 && r.height > 50) setTam({ w: Math.round(r.width), h: Math.round(r.height) }) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const W = tam.w, H = Math.max(150, tam.h)
  const raw = useId().replace(/[^a-zA-Z0-9]/g, '')
  const pw = W - M.left - M.right, ph = H - M.top - M.bottom
  const n = serie.length
  const vals = serie.flatMap((p) => [p.indice, p.media12]).filter((v): v is number => v != null).concat(ref2019 != null ? [ref2019] : [])
  let lo = Math.min(...vals), hi = Math.max(...vals)
  const pad = (hi - lo) * 0.08 || 5
  const passo = (() => { const r = (hi - lo + 2 * pad) / 4, e = Math.pow(10, Math.floor(Math.log10(r || 1))), q = r / e; return (q <= 1 ? 1 : q <= 2 ? 2 : q <= 2.5 ? 2.5 : q <= 5 ? 5 : 10) * e })()
  lo = Math.max(0, Math.floor((lo - pad) / passo) * passo); hi = Math.ceil((hi + pad) / passo) * passo
  const marcas: number[] = []; for (let v = lo; v <= hi + passo / 2; v += passo) marcas.push(v)
  const x = (i: number) => M.left + (n <= 1 ? 0 : (i / (n - 1)) * pw)
  const y = (v: number) => M.top + ph - ((v - lo) / (hi - lo || 1)) * ph
  const caminho = (k: 'indice' | 'media12') => {
    let d = '', pen = false
    serie.forEach((p, i) => { const v = p[k]; if (v == null) { pen = false; return } d += `${pen ? 'L' : 'M'} ${x(i).toFixed(1)} ${y(v).toFixed(1)} `; pen = true })
    return d
  }
  const linha12 = caminho('media12')
  const area = linha12 ? `${linha12} L ${x(n - 1)} ${M.top + ph} L ${x(0)} ${M.top + ph} Z` : ''
  const i0 = serie.findIndex((p) => p.mes >= janela.m0), i1 = serie.findIndex((p) => p.mes === janela.m1)
  const ult = [...serie].reverse().find((p) => p.media12 != null)
  const anosRot = serie.map((p, i) => ({ p, i })).filter(({ p }) => p.mes % 12 === 6 && (n < 160 || (Math.floor(p.mes / 12) % 2 === 0)))
  const hp = hover != null ? serie[hover] : null
  const esq = hover != null ? Math.min(88, Math.max(12, (x(hover) / W) * 100)) : 50

  return (
    <section className="panel chart-panel" aria-label="Produção mês a mês">
      <header className="panel-head">
        <div className="panel-heading">
          <h2 className="panel-title"><Icon name="trend" size={15} />{titulo}</h2>
          <p className="panel-sub">índice de volume (2022 = 100) · linha clara = mês · linha forte = média de 12 meses</p>
        </div>
        <div className="chart-head-right">
          <div className="segmented segmented--mini" role="group" aria-label="Início do gráfico">
            {[2015, 2002].map((a) => (
              <button key={a} type="button" className={desde === a ? 'is-active' : ''} aria-pressed={desde === a} onClick={() => onDesde(a)}>desde {a}</button>
            ))}
          </div>
          <div className="chart-legend" aria-hidden="true">
            <span><i className="legend-line legend-line--cobre" /> 12 meses</span>
            <span><i className="legend-line legend-line--ref" /> 2019</span>
          </div>
        </div>
      </header>
      <div className="chart-wrap" ref={caixa}>
        <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', inset: 0 }} role="img" aria-label={`Índice mensal de ${titulo}`} onPointerLeave={() => setHover(null)}>
          <defs>
            <linearGradient id={`a${raw}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff8a3d" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#ff8a3d" stopOpacity="0" />
            </linearGradient>
            <filter id={`g${raw}`} x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="2.4" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          </defs>
          {i0 >= 0 && <rect x={x(i0)} y={M.top} width={Math.max(2, x(i1 >= 0 ? i1 : n - 1) - x(i0))} height={ph} fill="rgba(255,138,61,0.07)" stroke="rgba(255,138,61,0.25)" strokeDasharray="3 4" />}
          {marcas.map((v) => {
            const yy = y(v)
            return (
              <g key={v}>
                <line x1={M.left} x2={W - M.right} y1={yy} y2={yy} stroke="rgba(235,196,168,0.075)" />
                <text x={M.left - 8} y={yy + 3} textAnchor="end" className="chart-axis-label">{Math.round(v)}</text>
              </g>
            )
          })}
          {ref2019 != null && (
            <g>
              <line x1={M.left} x2={W - M.right} y1={y(ref2019)} y2={y(ref2019)} stroke="#46c2ff" strokeWidth="1.2" strokeDasharray="5 5" opacity="0.8" />
              <text x={W - M.right + 6} y={y(ref2019) + 3} className="chart-axis-label" fill="#46c2ff">2019: {Math.round(ref2019)}</text>
            </g>
          )}
          <path d={caminho('indice')} fill="none" stroke="rgba(255,190,150,0.35)" strokeWidth="1.1" />
          {area && <path d={area} fill={`url(#a${raw})`} />}
          <path d={linha12} fill="none" stroke="#ff8a3d" strokeWidth="2.4" strokeLinejoin="round" filter={`url(#g${raw})`} className="chart-line" />
          {ult && (
            <g>
              <circle cx={x(n - 1)} cy={y(ult.media12 as number)} r="4" fill="#ff8a3d" stroke="#120c0a" strokeWidth="1.5" />
              <text x={x(n - 1) + 7} y={y(ult.media12 as number) + (ref2019 != null && Math.abs(y(ult.media12 as number) - y(ref2019)) < 12 ? -6 : 4)} className="chart-axis-label chart-end">{(ult.media12 as number).toFixed(1).replace('.', ',')}</text>
            </g>
          )}
          {hover != null && hp && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={M.top + ph} stroke="rgba(255,220,200,0.3)" strokeDasharray="3 4" />
              {hp.media12 != null && <circle cx={x(hover)} cy={y(hp.media12)} r="4.2" fill="#120c0a" stroke="#ff8a3d" strokeWidth="2" />}
            </g>
          )}
          {anosRot.map(({ p, i }) => <text key={p.mes} x={x(i)} y={H - 8} textAnchor="middle" className="chart-axis-label chart-axis-label--x">{p.rot.split('/')[1]}</text>)}
          {serie.map((p, i) => (
            <rect key={p.mes} x={x(i) - pw / Math.max(1, n) / 2} y={M.top} width={pw / Math.max(1, n)} height={ph} fill="transparent" onPointerEnter={() => setHover(i)} onPointerMove={() => setHover(i)} />
          ))}
        </svg>
        {hp && (
          <div className="chart-tooltip" style={{ left: `${esq}%` }}>
            <span className="chart-tooltip-date">{hp.rot}</span>
            <span className="chart-tooltip-row"><i className="legend-line legend-line--cobre" /> média 12 meses<b>{hp.media12 == null ? '—' : hp.media12.toFixed(1).replace('.', ',')}</b></span>
            <span className="chart-tooltip-row"><i className="legend-bar" /> índice do mês<b>{hp.indice == null ? '—' : hp.indice.toFixed(1).replace('.', ',')}</b></span>
            <span className="chart-tooltip-sub">contra um ano antes: {fmtPct(hp.yoy)}</span>
          </div>
        )}
      </div>
    </section>
  )
}
