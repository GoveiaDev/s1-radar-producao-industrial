"""Gera capa.png (1080x1350) a partir de painel/dados.js. Uso: python capa.py"""
import json, matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
from pathlib import Path

D = json.loads(Path('painel/dados.json').read_text(encoding='utf-8'))
u = D['ultimo']['brasil']; nm = (u['ano'] - D['ano0']) * 12 + u['mes']; m1 = nm - 1; m0 = m1 - (u['mes'] - 1)
MN = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
var = lambda s: sum(s[m0:m1 + 1]) / sum(s[m0 - 12:m1 - 11]) - 1
geral = var(D['series']['1|BR'])
itens = sorted(((a['curto'], var(D['series'][f"{a['cod']}|BR"])) for a in D['atividades'] if a['cod'] not in ('1', '3')), key=lambda x: x[1])
caiu = sum(v < 0 for _, v in itens)
print(f'geral {geral:+.2%} · {caiu} de {len(itens)} caíram')

for f in ['C:/Windows/Fonts/segoeui.ttf', 'C:/Windows/Fonts/segoeuib.ttf']:
    try: fm.fontManager.addfont(f)
    except Exception: pass
plt.rcParams['font.family'] = ['Segoe UI', 'DejaVu Sans']
NAV, AMA, AZUL, LAR, BG = '#1b2a47', '#f2c80f', '#118dff', '#e66c37', '#f3f2f1'
br = lambda v, k=1: f'{v:.{k}f}'.replace('.', ',')
fig = plt.figure(figsize=(10.8, 13.5), dpi=100, facecolor=BG)
top = fig.add_axes([0, .755, 1, .245]); top.axis('off'); top.set_xlim(0, 1); top.set_ylim(0, 1)
top.add_patch(plt.Rectangle((0, 0), 1, 1, color=NAV))
top.text(.06, .84, f'PRODUÇÃO INDUSTRIAL · IBGE · JAN–{MN[u["mes"] - 1].upper()} {u["ano"]}', color='#c9d3e6', fontsize=13, weight='bold')
top.text(.06, .52, f'{caiu} de {len(itens)}', color=AMA, fontsize=80, weight='bold')
top.text(.06, .30, f'atividades da indústria produziram menos que em {u["ano"] - 1}', color='white', fontsize=22)
top.text(.06, .14, f'e a indústria geral variou {"+" if geral >= 0 else "−"}{br(abs(geral) * 100)}%: o crescimento veio de poucas', color='#c9d3e6', fontsize=18)
ax = fig.add_axes([.36, .07, .58, .645]); ax.set_facecolor('white')
y = range(len(itens))
ax.barh(list(y), [v * 100 for _, v in itens], color=[AZUL if v >= 0 else LAR for _, v in itens], height=.68)
ax.axvline(0, color='#8a8886', lw=1)
ax.set_yticks(list(y)); ax.set_yticklabels([n for n, _ in itens], fontsize=12.5, color='#252423')
for i, (_, v) in enumerate(itens):
    ax.text(v * 100 + (.25 if v >= 0 else -.25), i, f'{"+" if v >= 0 else "−"}{br(abs(v) * 100)}%', va='center', ha='left' if v >= 0 else 'right', fontsize=10.5, color='#252423')
lim = max(abs(v) for _, v in itens) * 100 * 1.25; ax.set_xlim(-lim, lim)
ax.tick_params(axis='x', labelsize=11, colors='#605e5c'); ax.tick_params(length=0)
ax.xaxis.set_major_formatter(matplotlib.ticker.FuncFormatter(lambda x, _: f'{x:+.0f}%'.replace('-', '−')))
for s in ax.spines.values(): s.set_visible(False)
ax.grid(axis='x', color='#edebe9'); ax.set_axisbelow(True)
fig.text(.06, .73, f'Produção física de jan–{MN[u["mes"] - 1]} {u["ano"]} contra o mesmo período de {u["ano"] - 1}, Brasil', fontsize=14, color='#605e5c')
fig.text(.06, .025, 'Fonte: IBGE, Pesquisa Industrial Mensal – Produção Física (SIDRA 8888). Ramon Goveia · projeto S1', fontsize=11.5, color='#8a8886')
fig.savefig('capa.png', facecolor=BG)
