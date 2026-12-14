"""Confere se o snapshot gerado pela coleta está no formato que o site espera e se não
perdeu dado em relação ao último snapshot enviado.

Uso:  uv run validar_snapshot.py                 (compara com o dados.json do último commit)
      uv run validar_snapshot.py --anterior ARQ  (compara com outro arquivo)
      uv run validar_snapshot.py --sem-comparar  (só o formato; ex.: depois de --rapido)

Lê apps/api/data/dados.json e os GeoJSON de apps/web/public/geo.
Sai com código 1 e lista os problemas se algo estiver errado.

Formato: chaves, status e ligações entre açudes, municípios e alertas.
Comparação: uma fonte fora do ar não derruba a coleta, mas esvazia parte do snapshot
(ex.: sem o Atlas Águas, nenhum município fica ligado a açude e o site mostra
"0 pessoas em risco"). Quedas bruscas em relação ao snapshot anterior reprovam o envio.

Só usa a biblioteca padrão (Python 3.9+).
"""
import json
import subprocess
import sys
from datetime import datetime, timedelta
from pathlib import Path

APPS = Path(__file__).resolve().parent.parent
RAIZ = APPS.parent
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
             "pop_critica", "pop_alerta", "decretos", "carro_pipa", "seca", "chuva"}
CHAVES_ALERTA = {"tipo", "codigo", "nivel", "texto"}

# Quanto cada contagem pode cair em relação ao snapshot anterior (fração que precisa sobrar).
# Folga para a variação normal do dia a dia; abaixo disso, é uma fonte que falhou.
LIMITES = {
    "municípios ligados a açude": 0.8,
    "açudes com medição": 0.9,
    "açudes no mapa": 0.9,
    "municípios com população": 0.99,
    "municípios com chuva": 0.8,
    "estados com Monitor de Secas": 1.0,
    "municípios beneficiados pela transposição": 0.8,
}

erros = []
atencao = []  # problemas que não impedem o envio, mas aparecem na saída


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
        erro(f"{caminho.relative_to(RAIZ)} não existe")
    except json.JSONDecodeError as e:
        erro(f"{caminho.relative_to(RAIZ)} não é JSON válido: {e}")
    return None


def validar_dados(d):
    if faltando(d, {"gerado_em", "meses", "fontes", "reservatorios", "municipios", "estados", "alertas"}, "dados.json"):
        return

    try:
        gerado = datetime.fromisoformat(d["gerado_em"])
        if gerado > datetime.now(gerado.tzinfo) + timedelta(days=1):
            erro(f"gerado_em está no futuro: {d['gerado_em']}")
    except (TypeError, ValueError):
        erro(f"gerado_em inválido: {d['gerado_em']!r}")

    if not isinstance(d["meses"], list) or len(d["meses"]) != 12:
        erro("meses: esperava uma lista com 12 meses")
    if not isinstance(d["fontes"], dict):
        erro("fontes: não é um objeto")
    if "avisos" in d and not isinstance(d["avisos"], list):
        erro("avisos: não é uma lista")

    res = d["reservatorios"]
    if not isinstance(res, list) or not res:
        erro("reservatorios: lista vazia ou ausente")
        res = []
    codigos = set()
    for i, r in enumerate(res):
        onde = f"reservatorios[{i}]"
        if faltando(r, CHAVES_RES, onde):
            continue
        if r["codigo"] in codigos:  # a coleta já descarta repetidos; snapshots antigos podem ter
            atencao.append(f"{onde} ({r['nome']}): código {r['codigo']} repetido")
        codigos.add(r["codigo"])
        if r["status"] not in STATUS_RES:
            erro(f"{onde} ({r['nome']}): status desconhecido {r['status']!r}")
        if r["uf"] not in UFS:
            erro(f"{onde} ({r['nome']}): UF fora do Nordeste {r['uf']!r}")
        ind = r["ind"]
        if ind is not None and isinstance(ind, dict):
            if len(ind.get("mensal") or []) != 12:
                erro(f"{onde} ({r['nome']}): ind.mensal deveria ter 12 meses")
            pct = ind.get("pct")
            if not isinstance(pct, (int, float)) or not -1 <= pct <= 150:
                erro(f"{onde} ({r['nome']}): ind.pct fora do esperado {pct!r}")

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


def contagens(d):
    """Contagens que caem quando uma fonte falha. Tolera snapshot fora do formato."""
    def lista(chave):
        v = d.get(chave) if isinstance(d, dict) else None
        return [x for x in v if isinstance(x, dict)] if isinstance(v, list) else []

    res, mun = lista("reservatorios"), lista("municipios")
    est = d.get("estados") if isinstance(d, dict) and isinstance(d.get("estados"), dict) else {}
    return {
        "municípios ligados a açude": sum(1 for m in mun if m.get("mananciais")),
        "açudes com medição": sum(1 for r in res if r.get("ind")),
        "açudes no mapa": sum(1 for r in res if r.get("lat") is not None),
        "municípios com população": sum(1 for m in mun if m.get("pop")),
        "municípios com chuva": sum(1 for m in mun if m.get("chuva")),
        "estados com Monitor de Secas": sum(1 for e in est.values() if isinstance(e, dict) and e.get("seca")),
        "municípios beneficiados pela transposição": sum(1 for m in mun if m.get("pisf")),
    }


def comparar(atual, anterior):
    """Lista as contagens que caíram além do limite. Devolve mensagens de erro."""
    problemas = []
    a, b = contagens(atual), contagens(anterior)
    for nome, fracao in LIMITES.items():
        if b[nome] and a[nome] < b[nome] * fracao:
            problemas.append(f"{nome}: {a[nome]} agora, {b[nome]} no snapshot anterior "
                             f"(o mínimo aceito é {fracao:.0%} do anterior). Alguma fonte falhou?")
    return problemas


def snapshot_anterior(argv):
    """dados.json do último commit, ou o arquivo de --anterior. None se não houver."""
    if "--anterior" in argv:
        i = argv.index("--anterior")
        if i + 1 >= len(argv):
            erro("--anterior precisa do caminho de um arquivo")
            return None
        return ler_json(Path(argv[i + 1]))
    try:
        p = subprocess.run(["git", "show", f"HEAD:{DADOS.relative_to(RAIZ).as_posix()}"], cwd=RAIZ,
                           capture_output=True, timeout=60)
    except (OSError, subprocess.TimeoutExpired):
        return None
    if p.returncode != 0:
        return None
    try:
        return json.loads(p.stdout.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None


def validar_geo(nome):
    g = ler_json(GEO / nome)
    if g is None:
        return 0
    if not isinstance(g, dict) or g.get("type") != "FeatureCollection" or not g.get("features"):
        erro(f"{nome}: esperava um FeatureCollection com features")
        return 0
    return len(g["features"])


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    d = ler_json(DADOS)
    contagem = validar_dados(d) if d is not None else None
    n_mun_geo = validar_geo("municipios.geojson")
    n_pisf = validar_geo("transposicao.geojson")

    comparado = False
    if d is not None and "--sem-comparar" not in argv:
        anterior = snapshot_anterior(argv)
        if anterior is not None:
            comparado = True
            for p in comparar(d, anterior):
                erro(p)

    if erros:
        print(f"Snapshot com {len(erros)} problema(s):")
        for e in erros[:50]:
            print(f"  - {e}")
        if len(erros) > 50:
            print(f"  … e mais {len(erros) - 50}")
        return 1

    n_res, n_mun, n_alr = contagem
    print(f"Snapshot ok ({d['gerado_em']}): {n_res} açudes, {n_mun} municípios, {n_alr} alertas, "
          f"{n_mun_geo} polígonos municipais, {n_pisf} trechos da transposição"
          + ("; nenhuma queda em relação ao anterior." if comparado else "; sem comparação com o anterior."))
    for a in atencao:
        print(f"  atenção: {a}")
    for a in d.get("avisos") or []:
        print(f"  aviso da coleta: {a}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
