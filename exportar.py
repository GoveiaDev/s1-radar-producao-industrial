"""Gera painel/dados.json e app/public/dados.json a partir de dados/atividades.csv e dados/classes.csv (saída de baixar_dados.py).

Uso: python exportar.py
Só regrava o arquivo se os dados mudaram; nesse caso registra a data da atualização.
Cada série é o número-índice da PIM-PF (2022 = 100), mês a mês desde jan/2002, com null onde o IBGE não publica.
"""
import json, os, datetime
from pathlib import Path
import pandas as pd

SAIDAS = ['painel/dados.json', 'app/public/dados.json']  # o painel publicado lê o primeiro; a compilação copia o segundo
CURTO = {'1': 'Indústria geral', '2': 'Indústrias extrativas', '3': 'Indústrias de transformação', '3.10': 'Alimentos',
         '3.11': 'Bebidas', '3.12': 'Fumo', '3.13': 'Têxteis', '3.14': 'Vestuário', '3.15': 'Couro e calçados',
         '3.16': 'Madeira', '3.17': 'Celulose e papel', '3.18': 'Impressão', '3.19': 'Derivados de petróleo e biocombustíveis',
         '3.20': 'Químicos', '3.21': 'Farmacêuticos', '3.22': 'Borracha e plástico', '3.23': 'Minerais não metálicos',
         '3.24': 'Metalurgia', '3.25': 'Produtos de metal', '3.26': 'Eletrônicos e informática', '3.27': 'Materiais elétricos',
         '3.28': 'Máquinas e equipamentos', '3.29': 'Veículos', '3.30': 'Outros equipamentos de transporte',
         '3.31': 'Móveis', '3.32': 'Produtos diversos', '3.33': 'Manutenção e instalação de máquinas'}
# Classes da tabela 8885 ligadas à indústria pesada (só existem para o Brasil)
CLASSES = {'24.1': 'Ferro-gusa e ferroligas', '24.2': 'Siderurgia', '24.3': 'Tubos de aço com costura',
           '24.4': 'Metais não ferrosos', '25.3': 'Forjaria e estamparia', '25.92': 'Trefilados de metal',
           '23.2': 'Cimento', '23.3': 'Artefatos de concreto e fibrocimento', '17.1': 'Celulose',
           '17.2': 'Papel e papel-cartão', '17.3': 'Embalagens de papel e papelão', '28.5': 'Máquinas para mineração e construção'}
SIGLA = {'Brasil': 'BR', 'Amazonas': 'AM', 'Pará': 'PA', 'Maranhão': 'MA', 'Ceará': 'CE', 'Rio Grande do Norte': 'RN',
         'Pernambuco': 'PE', 'Bahia': 'BA', 'Minas Gerais': 'MG', 'Espírito Santo': 'ES', 'Rio de Janeiro': 'RJ',
         'São Paulo': 'SP', 'Paraná': 'PR', 'Santa Catarina': 'SC', 'Rio Grande do Sul': 'RS', 'Mato Grosso do Sul': 'MS',
         'Mato Grosso': 'MT', 'Goiás': 'GO'}


def ler(caminho):
    d = pd.read_csv(caminho, dtype={'valor': str, 'periodo': str})
    d = d[d['var'] == 12606].copy()
    d['v'] = pd.to_numeric(d.valor, errors='coerce')  # '-' e '...' = não publicado
    d['cod'] = d.categoria.str.split(' ').str[0]
    d['ano'] = d.periodo.str[:4].astype(int)
    d['mes'] = d.periodo.str[4:].astype(int)
    return d


def montar(ativ, clas):
    ano0 = int(ativ.ano.min())
    ok = ativ[ativ.v.notna()]
    ult = lambda d: d.loc[d.periodo.idxmax()]
    ub, ue = ult(ok[ok.local == 'Brasil']), ult(ok[ok.local != 'Brasil'])
    nm = (int(ub.ano) - ano0) * 12 + int(ub.mes)
    locais = ['Brasil'] + sorted(set(ativ.local) - {'Brasil'})
    series = {}

    def guardar(d, cod, chave):
        s = [None] * nm
        for x in d.itertuples():
            k = (x.ano - ano0) * 12 + x.mes - 1
            if k < nm and pd.notna(x.v):
                s[k] = round(float(x.v), 5)
        if any(v is not None for v in s):
            series[chave] = s

    for (cod, local), d in ativ.groupby(['cod', 'local']):
        if cod in CURTO:
            guardar(d, cod, f'{cod}|{SIGLA[local]}')
    clas = clas[clas.cod.isin(CLASSES)]
    for cod, d in clas.groupby('cod'):
        guardar(d, cod, f'c{cod}|BR')
    atividades = [{'cod': c, 'curto': n, 'nome': ativ[ativ.cod == c].categoria.iloc[0].split(' ', 1)[1]} for c, n in CURTO.items()]
    classes = [{'cod': 'c' + c, 'curto': n, 'nome': clas[clas.cod == c].categoria.iloc[0].split(' ', 1)[1]}
               for c, n in CLASSES.items() if (clas.cod == c).any()]
    return {'fonte': 'IBGE · PIM-PF (SIDRA 8888 e 8885)', 'base': '2022 = 100', 'ano0': ano0,
            'ultimo': {'brasil': {'ano': int(ub.ano), 'mes': int(ub.mes)}, 'estados': {'ano': int(ue.ano), 'mes': int(ue.mes)}},
            'atividades': atividades, 'classes': classes,
            'locais': [{'nome': l, 'sigla': SIGLA[l]} for l in locais], 'series': series}


def exportar(pasta='.'):
    novo = montar(ler(os.path.join(pasta, 'dados/atividades.csv')), ler(os.path.join(pasta, 'dados/classes.csv')))
    caminhos = [Path(pasta) / s for s in SAIDAS]
    atual = next((c for c in caminhos if c.exists()), None)
    if atual is not None and all(c.exists() for c in caminhos):
        antigo = json.loads(atual.read_text(encoding='utf-8'))
        if {k: v for k, v in antigo.items() if k != 'gerado'} == novo:
            print('dados.json sem mudança · Brasil até', f"{novo['ultimo']['brasil']['mes']:02d}/{novo['ultimo']['brasil']['ano']}")
            return False
    novo['gerado'] = datetime.date.today().isoformat()
    s = json.dumps(novo, ensure_ascii=False, separators=(',', ':'))
    for c in caminhos:
        c.parent.mkdir(parents=True, exist_ok=True)
        c.write_text(s, encoding='utf-8')
    u = novo['ultimo']
    print(f"dados.json gravado · Brasil até {u['brasil']['mes']:02d}/{u['brasil']['ano']} · estados até "
          f"{u['estados']['mes']:02d}/{u['estados']['ano']} · {len(novo['series'])} séries · {round(len(s.encode()) / 1024)} KB")
    return True


if __name__ == '__main__':
    exportar()
