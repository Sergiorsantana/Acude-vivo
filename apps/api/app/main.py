"""API de leitura do Açude Vivo.

Entrega o snapshot gerado por apps/coleta/atualizar_dados.py. Não coleta dado
e não calcula indicador: isso continua no script diário.
"""
from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

app = FastAPI(title="Açude Vivo", version="1.1.0")

_ORIGENS_PADRAO = "http://localhost:3000,http://127.0.0.1:3000"
origens = [o.strip() for o in os.environ.get("CORS_ORIGINS", _ORIGENS_PADRAO).split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origens,
    allow_methods=["GET"],
    allow_headers=["*"],
)


SNAPSHOT = Path(__file__).resolve().parents[1] / "data" / "dados.json"

# O snapshot muda uma vez por dia, e cada envio à main gera um deploy novo na Vercel, que
# começa com o cache da CDN vazio. Por isso a CDN pode guardar a resposta por bastante tempo
# (s-maxage) sem servir dado velho depois de um deploy; o navegador guarda só 5 minutos.
CACHE_DADOS = "public, max-age=300, s-maxage=86400, stale-while-revalidate=86400"
HORAS_DESATUALIZADO = 36  # a coleta roda todo dia; passou disso, a tarefa diária falhou
# Snapshots antigos gravam gerado_em sem fuso, no horário do computador da coleta (Brasília).
BRASILIA = timezone(timedelta(hours=-3))

_gerado_em: dict[str, object] = {"mtime": None, "valor": None}


def localizar_snapshot() -> Path | None:
    """Snapshot gravado por apps/coleta/atualizar_dados.py."""
    return SNAPSHOT if SNAPSHOT.is_file() else None


def gerado_em(caminho: Path) -> str | None:
    """Campo gerado_em do snapshot, relido só quando o arquivo muda."""
    mtime = caminho.stat().st_mtime
    if _gerado_em["mtime"] != mtime:
        try:
            valor = json.loads(caminho.read_text(encoding="utf-8")).get("gerado_em")
        except (OSError, ValueError, AttributeError):
            valor = None
        _gerado_em.update(mtime=mtime, valor=valor)
    return _gerado_em["valor"]  # type: ignore[return-value]


@app.api_route("/health", methods=["GET", "HEAD"])
def health():
    """ok = o snapshot existe. gerado_em e idade_horas dizem se a coleta diária está em dia."""
    caminho = localizar_snapshot()
    if caminho is None:
        return JSONResponse({"ok": False}, status_code=503, headers={"Cache-Control": "no-store"})
    quando = gerado_em(caminho)
    idade = None
    if quando:
        try:
            g = datetime.fromisoformat(quando)
            if g.tzinfo is None:
                g = g.replace(tzinfo=BRASILIA)
            idade = round((datetime.now(timezone.utc) - g).total_seconds() / 3600, 1)
        except ValueError:
            pass
    corpo = {"ok": True, "gerado_em": quando, "idade_horas": idade,
             "desatualizado": idade is None or idade > HORAS_DESATUALIZADO}
    return JSONResponse(corpo, headers={"Cache-Control": "no-store"})


@app.api_route("/v1/dados", methods=["GET", "HEAD"])  # HEAD: monitores de disponibilidade
def dados():
    caminho = localizar_snapshot()
    if caminho is None:
        return JSONResponse(
            {"erro": "Snapshot ausente. Rode python apps/coleta/atualizar_dados.py."},
            status_code=503,
            headers={"Cache-Control": "no-store"},
        )
    return FileResponse(
        caminho,
        media_type="application/json",
        headers={"Cache-Control": CACHE_DADOS},
    )
