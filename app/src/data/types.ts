/** Formato de public/dados.json, gerado por exportar.py a partir da PIM-PF do IBGE. */
export interface Atividade {
  cod: string
  curto: string
  nome: string
  classe?: boolean
}

export interface Local {
  nome: string
  sigla: string
}

export interface Dados {
  fonte: string
  base: string
  ano0: number
  gerado?: string
  ultimo: { brasil: { ano: number; mes: number }; estados: { ano: number; mes: number } }
  atividades: Atividade[]
  classes: Atividade[]
  locais: Local[]
  /** chave `${cod}|${sigla}` → índice mensal desde jan/ano0 (null = não publicado) */
  series: Record<string, Array<number | null>>
}

/** 'corrente' = ano até o último mês; 'u12' = últimos 12 meses; ou um ano fechado. */
export type Periodo = 'corrente' | 'u12' | number

export interface Filtros {
  atv: string
  loc: string // sigla; 'BR' = Brasil
  per: Periodo
}

export interface Janela {
  m0: number
  m1: number
  rot: string
  contra: string
  em: string
}

export type Status = 'alta' | 'estavel' | 'queda' | 'nd'

export interface Kpi {
  id: string
  label: string
  valor: number | null
  texto: string
  nota: string
  tom: 'bom' | 'ruim' | 'neutro'
  selo?: string
  spark: number[]
}

export interface Torre {
  id: string
  cod: string
  nome: string
  sigla: string
  estado: string
  forma: 'torre' | 'chamine' | 'mina'
  x: number
  z: number
  /** altura do topo da peça do estado, onde a torre se apoia */
  base: number
  largura: number
  altura: number
  indice: number | null
  variacao: number | null
  status: Status
  cor: string
  destaque: boolean
}

export interface Polo {
  sigla: string
  nome: string
  x: number
  z: number
  base: number
  alturaRotulo: number
  variacao: number | null
  status: Status
  cor: string
}

export interface Mapa3D {
  polos: Polo[]
  torres: Torre[]
}

export interface PontoSerie {
  mes: number
  rot: string
  indice: number | null
  media12: number | null
  yoy: number | null
}

export interface LinhaAtividade {
  cod: string
  nome: string
  variacao: number | null
  vs2019: number | null
  ultimoMes: number | null
  indice: number | null
  status: Status
  spark: number[]
}

export interface LinhaEstado {
  sigla: string
  nome: string
  variacao: number
  status: Status
}

export interface Painel {
  janela: Janela
  janelaEstados: Janela
  kpis: Kpi[]
  leitura: string
  composicao: Array<{ id: 'alta' | 'estavel' | 'queda'; label: string; value: number; n: number; color: string }>
  estados: LinhaEstado[]
  serie: PontoSerie[]
  ref2019: number | null
  tabela: LinhaAtividade[]
  mapa: Mapa3D
}
