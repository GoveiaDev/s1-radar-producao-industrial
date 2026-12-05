# A indústria andou de lado em 2026, e 17 de 25 atividades produziram menos

**De janeiro a outubro de 2026, a produção da indústria brasileira variou +0,1% contra o
mesmo período de 2025. Por dentro, a extrativa cresceu 5,4% e está 11,8% acima de 2019;
a transformação caiu 0,9%. Das 25 atividades da indústria, 17 produziram menos que no ano
anterior.**

**[→ Abrir o Radar da Produção Industrial](https://goveiadev.github.io/s1-radar-producao-industrial/painel/)**.
Um mapa 3D do Brasil com o contorno real dos estados (malha do IBGE): cada estado sobe ou
afunda e muda de cor conforme a variação da atividade escolhida, e em cima dele fica uma
torre por atividade, com a altura pelo nível de produção. Abre no período corrente; escolha atividade, estado e período (inclusive os
últimos 12 meses) e clique no mapa, na lista de estados ou na tabela para mudar a visão.

![Capa do projeto](capa.png)

## A pergunta

**O mercado dos meus clientes está aquecendo ou esfriando, e onde?** Quem vende para a
indústria pesada precisa dessa leitura todo mês: se a siderurgia, a mineração ou a indústria
de máquinas de um estado está produzindo mais ou menos, isso chega no pedido de compra
semanas depois. O IBGE publica a resposta todo mês, de graça, na Produção Física Industrial.
Este painel transforma essa pesquisa num radar.

## Os dados

- **[Pesquisa Industrial Mensal – Produção Física (PIM-PF), IBGE](https://sidra.ibge.gov.br/pesquisa/pim-pf-brasil/tabelas)**,
  pela [API do SIDRA](https://servicodados.ibge.gov.br/api/docs/agregados?versao=3):
  - **tabela 8888:** 27 atividades (indústria geral, extrativa, transformação e 24 divisões),
    para o Brasil e para os 17 estados pesquisados, de janeiro de 2002 até o último mês
    publicado;
  - **tabela 8885:** classes industriais do Brasil. Uso as 12 ligadas à indústria pesada:
    siderurgia, ferro-gusa e ferroligas, tubos de aço, metais não ferrosos, forjaria,
    trefilados, cimento, artefatos de concreto, celulose, papel, embalagens de papel e
    máquinas para mineração e construção.
- O número é um **índice de volume produzido** (base 2022 = 100), mês a mês.
- O IBGE só publica as atividades com peso em cada estado. São Paulo tem 20; Mato Grosso do
  Sul e Rio Grande do Norte, 6.

## O que eu fiz

1. **Variação de um período** = soma dos índices do período ÷ soma do mesmo período do ano
   anterior − 1. É a mesma conta do IBGE.
2. **Conferi contra o IBGE:** para o último mês, o acumulado no ano e o de 12 meses das 27
   atividades batem com o que o IBGE publica, com diferença máxima de 0,05 ponto, o
   arredondamento dele. Um teste automático repete essa conferência a cada atualização.
3. **Contra 2019:** os mesmos meses de 2019, o último ano antes da pandemia.
4. **Distância do pico:** a média de 12 meses atual contra a maior média de 12 meses da série.
5. O painel refaz todas as contas no navegador, a partir dos índices exportados pelo notebook.
6. **O painel:** React 19, TypeScript e Three.js (pasta `app/`), compilado com Vite para
   `painel/`. Cena 3D com os estados em relevo (contorno oficial do IBGE, convertido por
   `mapa_ufs.py`), torres por atividade, rótulos que se afastam para não se sobrepor e câmera que enquadra o Brasil inteiro conforme
   o tamanho da tela. Tela única no computador, sem rolagem.

**Brasil, janeiro a outubro de 2026, contra o mesmo período de 2025:**

| | 2026 | 12 meses | Contra 2019 |
|---|---|---|---|
| Indústria geral | +0,1% | −0,1% | +2,4% |
| Indústrias extrativas | +5,4% | +5,5% | +11,8% |
| Indústrias de transformação | −0,9% | −1,1% | +0,6% |
| Veículos | +6,0% | +3,8% | −1,5% |
| Metalurgia | +0,4% | +0,1% | +2,8% |
| Máquinas e equipamentos | −8,2% | −7,1% | +6,3% |

**Indústria pesada em detalhe (classes, só Brasil):**

| | 2026 | Contra 2019 |
|---|---|---|
| Máquinas para mineração e construção | +6,7% | +31,5% |
| Ferro-gusa e ferroligas | +6,6% | −3,1% |
| Metais não ferrosos | +5,5% | +3,6% |
| Cimento | +1,0% | +35,4% |
| Siderurgia | −2,4% | −1,6% |
| Tubos de aço com costura | −10,5% | +8,2% |

**Metalurgia por estado, janeiro a setembro de 2026** (último mês dos estados): de Goiás
(+9,8%) e Minas Gerais (+5,3%) ao Rio de Janeiro (−20,1%).

## O que isso significa

**A média esconde a divisão.** Uma indústria parada no agregado (+0,1%) é, por dentro, uma
extrativa crescendo e 17 das 24 atividades da transformação produzindo menos.
Quem vende para um setor específico precisa olhar o setor, e o estado, não o índice geral.

**A indústria pesada não anda junta.** No mesmo ano, a siderurgia caiu 2,4% e o ferro-gusa
subiu 6,6%; as máquinas para mineração e construção estão 31,5% acima de 2019, enquanto
a siderurgia ainda está abaixo. Cada cliente vive um ano diferente.

**O estado importa tanto quanto o setor.** A mesma metalurgia cresceu quase 10% em Goiás e
caiu 20% no Rio de Janeiro. Um número nacional não serve para planejar visita, estoque ou
meta regional.

## Limitações

- **Volume, não valor.** A PIM-PF mede quantidade produzida; preço, faturamento e margem não
  estão nesta base.
- **Cobertura regional parcial.** São 17 estados, cada um com as atividades que o IBGE
  publica. Célula sem dado fica vazia, sem estimativa.
- **Brasil e estados em meses diferentes.** A pesquisa regional sai cerca de uma semana depois
  da nacional; o painel usa o último mês de cada local e, no mapa de calor e no gráfico de
  estados, o último mês comum aos estados.
- **Agregado mistura produtos.** "Indústrias extrativas" junta minério de ferro e petróleo; uma
  alta pode vir de um só produto.
- **Classes só para o Brasil.** Siderurgia, cimento e as demais classes não têm recorte estadual.
- **Revisões.** O IBGE revisa meses recentes e, às vezes, a série inteira (a base atual é
  2022 = 100). A atualização automática baixa tudo de novo a cada rodada.
- **O dado mostra o quê, não o porquê.** Juros, câmbio, demanda externa e paradas de
  manutenção mexem ao mesmo tempo.

## Atualização

O painel se atualiza sozinho. Toda segunda-feira, um GitHub Actions
(`.github/workflows/atualizar.yml`):

1. pergunta ao IBGE qual é o último mês publicado;
2. baixa a série toda de novo (`baixar_dados.py`), porque o IBGE revisa meses recentes;
3. gera `painel/dados.json` (`exportar.py`), que o painel lê ao abrir, sem recompilar;
4. confere a conta contra as variações oficiais do IBGE (`tests/`);
5. publica só se algo mudou e a conferência passou.

## Como rodar

```bash
python -m venv .venv
.venv/Scripts/pip install -r ../requirements.txt
.venv/Scripts/python baixar_dados.py dados
.venv/Scripts/jupyter nbconvert --to notebook --execute --inplace analise.ipynb
.venv/Scripts/python exportar.py          # só o painel, sem o notebook
.venv/Scripts/python -m unittest discover -s tests -v
.venv/Scripts/python capa.py
cd app && npm install && npm run build   # recompila o painel em ../painel
```

O painel compilado é estático: rode `python -m http.server` na pasta e abra `painel/`. Para
mexer no código, `cd app && npm run dev`.

---
Ramon Goveia · [linkedin.com/in/ramon-goveia-92266443](https://www.linkedin.com/in/ramon-goveia-92266443) · projeto S1 · dados aplicados ao mercado da indústria pesada
