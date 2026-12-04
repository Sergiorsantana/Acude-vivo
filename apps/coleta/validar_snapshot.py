"""Confere se o snapshot gerado pela coleta tem o formato que o site espera.

Uso:  uv run validar_snapshot.py

Lê apps/api/data/dados.json e os GeoJSON de apps/web/public/geo.
Sai com código 1 e lista os problemas se algo estiver fora do formato.
Só usa a biblioteca padrão (Python 3.9+).
"""
import json
import sys
from datetime import datetime
from pathlib import Path

APPS = Path(__file__).resolve().parent.parent
DADOS = APPS / "api" / "data" / "dados.json"
GEO = APPS / "web" / "public" / "geo"

UFS = {"AL", "BA", "CE", "MA", "PB", "PE", "PI", "RN", "SE"}
STATUS_RES = {"crit", "alert", "ok", "nd"}
STATUS_MUN = STATUS_RES | {"sm"}
CHAVES_RES = {"codigo", "nome", "uf", "municipio", "sistema", "lat", "lng", "fonte_local",
              "cap", "status", "ind", "chuva_30d", "chuva_prev_15d", "municipios"}
CHAVES_MUN = {"cod", "nome", "uf", "pop", "centro", "mananciais", "pct", "manancial_critico",
              "status", "pisf", "decreto", "carro_pipa", "chuva"}
CHAVES_UF = {"equivalente_pct", "cap_hm3", "vol_hm3", "reservatorios", "municipios",
             "pop_critica", "pop_alerta", "seca", "chuva"}
CHAVES_ALERTA = {"tipo", "codigo", "nivel", "texto"}

erros = []


def erro(msg):
    erros.append(msg)


def faltando(obj, chaves, onde):
    if not isinstance(obj, dict):
        erro(f"{onde}: não é um objeto")
        return True
    falta = chaves - obj.keys()
    if falta:
        erro(f"{onde}: faltam as chaves {sorted(falta)}")
        return True
    return False


def ler_json(caminho):
    try:
        return json.loads(caminho.read_text(encoding="utf-8"))
    except FileNotFoundError:
        erro(f"{caminho.relative_to(APPS.parent)} não existe")
    except json.JSONDecodeError as e:
        erro(f"{caminho.relative_to(APPS.parent)} não é JSON válido: {e}")
    return None


def validar_dados(d):
    if faltando(d, {"gerado_em", "meses", "fontes", "reservatorios", "municipios", "estados", "alertas"}, "dados.json"):
        return

    try:
        datetime.fromisoformat(d["gerado_em"])
    except (TypeError, ValueError):
        erro(f"gerado_em inválido: {d['gerado_em']!r}")

    if not isinstance(d["meses"], list) or len(d["meses"]) != 12:
        erro("meses: esperava uma lista com 12 meses")
    if not isinstance(d["fontes"], dict):
        erro("fontes: não é um objeto")

    res = d["reservatorios"]
    if not isinstance(res, list) or not res:
        erro("reservatorios: lista vazia ou ausente")
        res = []
    codigos = set()
    for i, r in enumerate(res):
        onde = f"reservatorios[{i}]"
        if faltando(r, CHAVES_RES, onde):
            continue
        codigos.add(r["codigo"])
        if r["status"] not in STATUS_RES:
            erro(f"{onde} ({r['nome']}): status desconhecido {r['status']!r}")
        if r["uf"] not in UFS:
            erro(f"{onde} ({r['nome']}): UF fora do Nordeste {r['uf']!r}")
        ind = r["ind"]
        if ind is not None and isinstance(ind, dict) and len(ind.get("mensal") or []) != 12:
            erro(f"{onde} ({r['nome']}): ind.mensal deveria ter 12 meses")

    mun = d["municipios"]
    if not isinstance(mun, list) or not mun:
        erro("municipios: lista vazia ou ausente")
        mun = []
    for i, m in enumerate(mun):
        onde = f"municipios[{i}]"
        if faltando(m, CHAVES_MUN, onde):
            continue
        if m["status"] not in STATUS_MUN:
            erro(f"{onde} ({m['nome']}): status desconhecido {m['status']!r}")
        orfaos = [c for c in m["mananciais"] if c not in codigos]
        if orfaos:
            erro(f"{onde} ({m['nome']}): mananciais sem açude correspondente {orfaos}")

    est = d["estados"]
    if not isinstance(est, dict):
        erro("estados: não é um objeto")
    else:
        if set(est) != UFS:
            erro(f"estados: esperava as 9 UFs do Nordeste, veio {sorted(est)}")
        for uf, e in est.items():
            faltando(e, CHAVES_UF, f"estados.{uf}")

    alertas = d["alertas"]
    if not isinstance(alertas, list):
        erro("alertas: não é uma lista")
    else:
        for i, a in enumerate(alertas):
            if not faltando(a, CHAVES_ALERTA, f"alertas[{i}]") and a["codigo"] not in codigos:
                erro(f"alertas[{i}]: açude {a['codigo']} não está em reservatorios")

    return len(res), len(mun), len(alertas) if isinstance(alertas, list) else 0


def validar_geo(nome):
    g = ler_json(GEO / nome)
    if g is None:
        return 0
    if not isinstance(g, dict) or g.get("type") != "FeatureCollection" or not g.get("features"):
        erro(f"{nome}: esperava um FeatureCollection com features")
        return 0
    return len(g["features"])


def main():
    d = ler_json(DADOS)
    contagem = validar_dados(d) if d is not None else None
    n_mun_geo = validar_geo("municipios.geojson")
    n_pisf = validar_geo("transposicao.geojson")

    if erros:
        print(f"Snapshot com {len(erros)} problema(s):")
        for e in erros[:50]:
            print(f"  - {e}")
        if len(erros) > 50:
            print(f"  … e mais {len(erros) - 50}")
        return 1

    n_res, n_mun, n_alr = contagem
    print(f"Snapshot ok ({d['gerado_em']}): {n_res} açudes, {n_mun} municípios, {n_alr} alertas, "
          f"{n_mun_geo} polígonos municipais, {n_pisf} trechos da transposição.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
