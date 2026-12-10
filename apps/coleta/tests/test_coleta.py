"""Testes da coleta e do validador do snapshot. Só biblioteca padrão.

Uso (dentro de apps/coleta):  uv run python -m unittest discover -s tests
"""
import copy
import json
import sys
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path
from unittest import mock

PASTA = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PASTA))

import atualizar_dados as ad  # noqa: E402
import validar_snapshot as vs  # noqa: E402


def serie_linear(dias, inicio, passo):
    """{data_iso: [pct, vol, cota]} com `dias` pontos terminando em HOJE"""
    return {(ad.HOJE - timedelta(days=dias - 1 - i)).isoformat(): [inicio + passo * i, None, None]
            for i in range(dias)}


class Tendencia(unittest.TestCase):
    def test_reta_exata(self):
        s = serie_linear(60, 50.0, -0.1)
        self.assertAlmostEqual(ad.tendencia(s), -0.1, places=6)

    def test_poucos_pontos(self):
        self.assertIsNone(ad.tendencia(serie_linear(3, 50.0, -0.1)))
        self.assertIsNone(ad.tendencia({}))

    def test_ritmo_segue_os_30_dias_quando_o_acude_vira(self):
        # caiu 38 dias e depois voltou a subir (como o Itaparica em nov/dez de 2026):
        # a reta de 60 dias ainda aponta queda, mas o açude está enchendo
        s, v = {}, 60.0
        for i in range(60):
            s[(ad.HOJE - timedelta(days=59 - i)).isoformat()] = [v, None, None]
            v += -0.5 if i < 38 else 0.8
        self.assertLess(ad.tendencia(s, 60), 0)
        valor, janela = ad.ritmo(s)
        self.assertGreater(valor, 0)
        self.assertEqual(janela, 30)
        self.assertIsNone(ad.indicadores(s)["autonomia_dias"])

    def test_ritmo_igual_a_60_dias_sem_virada(self):
        s = serie_linear(60, 50.0, -0.2)
        self.assertEqual(ad.ritmo(s), (ad.tendencia(s, 60), 60))


class Indicadores(unittest.TestCase):
    def test_previsao_e_autonomia(self):
        s = serie_linear(60, 30.0, -0.1)  # termina em 24,1%
        i = ad.indicadores(s)
        self.assertAlmostEqual(i["pct"], 24.1, places=6)
        self.assertAlmostEqual(i["previsao"]["30"], 21.1, places=1)
        self.assertAlmostEqual(i["autonomia_dias"], (24.1 - 5) / 0.1, delta=1)  # 191 dias
        self.assertEqual(len(i["mensal"]), 12)
        self.assertFalse(i["atrasado"])

    def test_subindo_nao_tem_autonomia(self):
        i = ad.indicadores(serie_linear(60, 20.0, 0.2))
        self.assertIsNone(i["autonomia_dias"])

    def test_previsao_limitada_a_0_e_100(self):
        i = ad.indicadores(serie_linear(60, 8.0, -0.1))
        self.assertEqual(i["previsao"]["90"], 0)
        i = ad.indicadores(serie_linear(60, 95.0, 0.1))
        self.assertEqual(i["previsao"]["90"], 100)

    def test_vazia(self):
        self.assertIsNone(ad.indicadores({}))


class Nomes(unittest.TestCase):
    def test_nome_bonito(self):
        self.assertEqual(ad.nome_bonito("JATOBÁ II (DO CAIS)"), "Jatobá II (do Cais)")
        self.assertEqual(ad.nome_bonito("SANTO ANTÔNIO DO OURO"), "Santo Antônio do Ouro")
        self.assertEqual(ad.nome_bonito("SERRINHA DOS PINTOS"), "Serrinha dos Pintos")
        self.assertEqual(ad.nome_bonito("MILHÃ (E. GONÇALVES)"), "Milhã (E. Gonçalves)")

    def test_semelhanca(self):
        self.assertEqual(ad.semelhanca("AÇUDE EPITÁCIO PESSOA", "Epitacio Pessoa"), 1.0)
        self.assertEqual(ad.semelhanca("MIRORÓS (MANOEL NOVAIS)", "Manoel Novais"), 1.0)
        self.assertLess(ad.semelhanca("Castanhão", "Orós"), 0.66)

    def test_status(self):
        self.assertEqual([ad.status(p) for p in (None, 5, 20, 20.1, 40, 41)],
                         ["nd", "crit", "crit", "alert", "alert", "ok"])


class LigarCaptacoes(unittest.TestCase):
    def setUp(self):
        self.res = [
            {"codigo": 1, "nome": "EPITÁCIO PESSOA", "uf": "PB", "sistema": "ne",
             "lat": -7.48, "lng": -36.13, "fonte_local": "SNISB"},
            {"codigo": 2, "nome": "PITUAÇU", "uf": "BA", "sistema": "ne",
             "lat": None, "lng": None},
        ]

    def test_pelo_nome_e_represa_ignorada(self):
        capts = [{"massa": "Açude Epitácio Pessoa", "municipios": ["2504009"], "ponto": None},
                 {"massa": "Represa do Pituaçu", "municipios": ["2927408"], "ponto": [-38.41, -12.96]}]
        lig = ad.ligar_captacoes(capts, self.res)
        self.assertEqual(lig, {"2504009": {1}, "2927408": {2}})
        self.assertEqual(self.res[1]["fonte_local"], "Atlas Águas (captação)")

    def test_sem_nome_pela_distancia(self):
        perto = {"massa": "", "municipios": ["2500106"], "ponto": [-36.14, -7.48]}   # ~1 km
        longe = {"massa": "", "municipios": ["2500205"], "ponto": [-36.30, -7.48]}   # ~19 km
        lig = ad.ligar_captacoes([perto, longe], self.res)
        self.assertEqual(lig, {"2500106": {1}})

    def test_distancia(self):
        self.assertAlmostEqual(ad.distancia_km(-7.0, -36.0, -7.0, -36.01), 1.1, delta=0.05)


class Chuva(unittest.TestCase):
    def test_resumo_separa_observado_e_previsto(self):
        dias = [(ad.HOJE + timedelta(days=d)).isoformat() for d in range(-3, 3)]
        r = ad.resumo_chuva({"dias": dias, "mm": [1, 2, 3, 4, 5, 6], "prob": [0, 0, 0, 90, 50, 10]})
        self.assertEqual(r["obs_30d"], 6)
        self.assertEqual(r["prev_15d"], 15)
        self.assertEqual(r["dias_com_chuva_prev"], 3)
        self.assertIsNone(ad.resumo_chuva(None))


class CopiaDasFontes(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.cache = mock.patch.object(ad, "CACHE", Path(self.tmp.name))
        self.cache.start()
        ad.AVISOS.clear()

    def tearDown(self):
        self.cache.stop()
        self.tmp.cleanup()
        ad.AVISOS.clear()

    def test_salva_e_usa_a_copia_quando_falha(self):
        self.assertEqual(ad.com_copia("teste", lambda: {"a": 1}), {"a": 1})
        self.assertEqual(ad.AVISOS, [])

        def falha():
            raise TimeoutError("fora do ar")
        self.assertEqual(ad.com_copia("teste", falha), {"a": 1})
        self.assertEqual(len(ad.AVISOS), 1)
        self.assertIn("fora do ar", ad.AVISOS[0])

    def test_resposta_vazia_conta_como_falha(self):
        ad.com_copia("teste", lambda: [1, 2])
        self.assertEqual(ad.com_copia("teste", lambda: []), [1, 2])
        self.assertEqual(len(ad.AVISOS), 1)

    def test_sem_copia_o_erro_sobe(self):
        with self.assertRaises(TimeoutError):
            ad.com_copia("nunca_salvo", lambda: (_ for _ in ()).throw(TimeoutError("x")))

    def test_gravar_substitui_inteiro(self):
        arq = Path(self.tmp.name) / "x.json"
        ad.gravar(arq, "um")
        ad.gravar(arq, "dois")
        self.assertEqual(arq.read_text(encoding="utf-8"), "dois")
        self.assertFalse((Path(self.tmp.name) / "x.json.tmp").exists())

    def test_lista_sar_descarta_repetidos(self):
        pagina = ('<option value="12541">CRISTALÂNDIA (BA)</option>'
                  '<option value="12541">CRISTALÂNDIA (BA)</option>'
                  '<option value="12172">EPITÁCIO PESSOA (PB)</option>'
                  '<option value="99">FORA (SP)</option>')
        with mock.patch.object(ad, "get", return_value=pagina):
            res = ad.lista_sar()
        codigos = [r["codigo"] for r in res]
        self.assertEqual(codigos.count(12541), 1)
        self.assertIn(12172, codigos)
        self.assertNotIn(99, codigos)
        self.assertEqual(len(codigos), len(set(codigos)))


class Validador(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dados = json.loads(vs.DADOS.read_text(encoding="utf-8"))

    def test_snapshot_atual_no_formato(self):
        vs.erros.clear()
        vs.validar_dados(self.dados)
        self.assertEqual(vs.erros, [])

    def test_igual_ao_anterior_passa(self):
        self.assertEqual(vs.comparar(self.dados, self.dados), [])

    def test_atlas_fora_do_ar_reprova(self):
        d = copy.deepcopy(self.dados)
        for m in d["municipios"]:
            m["mananciais"] = []
        problemas = vs.comparar(d, self.dados)
        self.assertEqual(len(problemas), 1)
        self.assertIn("municípios ligados a açude", problemas[0])

    def test_monitor_de_secas_faltando_um_estado_reprova(self):
        d = copy.deepcopy(self.dados)
        d["estados"]["PB"]["seca"] = None
        self.assertTrue(any("Monitor de Secas" in p for p in vs.comparar(d, self.dados)))

    def test_queda_pequena_passa(self):
        d = copy.deepcopy(self.dados)
        ligados = [m for m in d["municipios"] if m["mananciais"]]
        for m in ligados[: len(ligados) // 10]:  # 10% a menos: variação aceitável
            m["mananciais"] = []
        self.assertEqual(vs.comparar(d, self.dados), [])

    def test_anterior_fora_do_formato_nao_quebra(self):
        self.assertEqual(vs.comparar(self.dados, {"reservatorios": "x"}), [])


if __name__ == "__main__":
    unittest.main()
