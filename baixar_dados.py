"""Baixa do SIDRA (IBGE) a Produção Física Industrial (PIM-PF), mensal desde 2002.

Uso: python baixar_dados.py dados/
Gera:
  dados/atividades.csv  tabela 8888: atividade × local (Brasil e estados) × mês, índice 2022=100, com e sem ajuste sazonal
  dados/classes.csv     tabela 8885: grupos e classes industriais × mês (só Brasil), índice 2022=100
O último mês vem dos metadados da própria tabela (nada de data fixa).
"""
import csv, json, sys, time, urllib.request

API = "https://servicodados.ibge.gov.br/api/v3/agregados"


def pegar(url, tentativas=5):
    for t in range(tentativas):
        try:
            return json.load(urllib.request.urlopen(url, timeout=180))
        except Exception as e:
            print("  erro", e, "· nova tentativa"); time.sleep(8 * (t + 1))
    raise RuntimeError("falhou: " + url)


def ultimo(tabela):
    m = pegar(f"{API}/{tabela}/metadados")["periodicidade"]
    return int(m["inicio"]), int(m["fim"])


def blocos(ini, fim, anos=6):
    a0, a1 = ini // 100, fim // 100
    for a in range(a0, a1 + 1, anos):
        b = min(a + anos - 1, a1)
        yield f"{a}01" if a > a0 else str(ini), f"{b}12" if b < a1 else str(fim)


def baixar(tabela, variaveis, classif, local, saida):
    ini, fim = ultimo(tabela)
    linhas = []
    for de, ate in blocos(ini, fim):
        url = (f"{API}/{tabela}/periodos/{de}-{ate}/variaveis/{'|'.join(variaveis)}"
               f"?localidades={local}&classificacao={classif}[all]")
        for v in pegar(url):
            for r in v["resultados"]:
                cid, cnome = list(r["classificacoes"][0]["categoria"].items())[0]
                for s in r["series"]:
                    for per, val in s["serie"].items():
                        linhas.append([v["id"], cid, cnome, s["localidade"]["id"], s["localidade"]["nome"], per, val])
        print(f"  {tabela} {de}–{ate}: {len(linhas):,} valores")
        time.sleep(1)
    with open(saida, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(["var", "cat_id", "categoria", "local_id", "local", "periodo", "valor"]); w.writerows(linhas)
    return fim


if __name__ == "__main__":
    pasta = sys.argv[1] if len(sys.argv) > 1 else "dados"
    fim = baixar(8888, ["12606", "12607"], "544", "N1[all]|N3[all]", f"{pasta}/atividades.csv")
    baixar(8885, ["12606"], "542", "N1[all]", f"{pasta}/classes.csv")
    # variações que o próprio IBGE publica no último mês, para conferir a conta do painel
    url = (f"{API}/8888/periodos/{fim}/variaveis/11603%7C11604%7C11602"
           f"?localidades=N1%5Ball%5D&classificacao=544%5Ball%5D")
    json.dump(pegar(url), open(f"{pasta}/ibge_variacoes.json", "w", encoding="utf-8"), ensure_ascii=False)
    print("PIM-PF com dados até", str(fim)[:4] + "-" + str(fim)[4:])
