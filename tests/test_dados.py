"""Confere o painel/dados.json gerado: estrutura, último mês e a conta da variação contra o que o IBGE publica.

Roda depois de baixar_dados.py e exportar.py:  python -m unittest discover -s tests -v
"""
import json, unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]


def carregar():
    return json.loads((RAIZ / 'painel/dados.json').read_text(encoding='utf-8'))


def variacao(s, m0, m1, d=12):
    a, b = s[m0:m1 + 1], s[m0 - d:m1 - d + 1]
    if None in a or None in b:
        return None
    return sum(a) / sum(b) - 1


class TestDados(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.D = carregar()
        u = cls.D['ultimo']['brasil']
        cls.NM = (u['ano'] - cls.D['ano0']) * 12 + u['mes']

    def test_series_no_tamanho_certo(self):
        for k, s in self.D['series'].items():
            self.assertEqual(len(s), self.NM, k)

    def test_ultimo_mes_do_brasil_tem_dado(self):
        s = self.D['series']['1|BR']
        self.assertIsNotNone(s[-1])
        e = self.D['ultimo']['estados']
        self.assertLessEqual((e['ano'], e['mes']), (self.D['ultimo']['brasil']['ano'], self.D['ultimo']['brasil']['mes']))

    def test_conta_igual_a_do_ibge(self):
        arq = RAIZ / 'dados/ibge_variacoes.json'
        if not arq.exists():
            self.skipTest('sem dados/ibge_variacoes.json (rode baixar_dados.py)')
        ib = {}
        for v in json.loads(arq.read_text(encoding='utf-8')):
            for r in v['resultados']:
                cod = list(r['classificacoes'][0]['categoria'].values())[0].split(' ')[0]
                ib.setdefault(cod, {})[v['id']] = float(list(r['series'][0]['serie'].values())[0])
        u = self.D['ultimo']['brasil']; m1 = self.NM - 1; m0 = m1 - (u['mes'] - 1)
        conferidas = 0
        for cod, x in ib.items():
            s = self.D['series'].get(f'{cod}|BR')
            if not s:
                continue
            self.assertAlmostEqual(variacao(s, m0, m1) * 100, x['11603'], delta=0.06, msg=f'{cod} no ano')
            self.assertAlmostEqual(variacao(s, m1 - 11, m1) * 100, x['11604'], delta=0.06, msg=f'{cod} em 12 meses')
            conferidas += 1
        self.assertGreaterEqual(conferidas, 25)


if __name__ == '__main__':
    unittest.main()
