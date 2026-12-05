from __future__ import annotations

"""API de leitura do Açude Vivo.

Entrega o snapshot gerado por apps/coleta/atualizar_dados.py. Não coleta dado
e não calcula indicador: isso continua no script diário.
"""
import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

app = FastAPI(title="Açude Vivo", version="1.0.0")

_ORIGENS_PADRAO = "http://localhost:3000,http://127.0.0.1:3000"
origens = [o.strip() for o in os.environ.get("CORS_ORIGINS", _ORIGENS_PADRAO).split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origens,
    allow_methods=["GET"],
    allow_headers=["*"],
)


SNAPSHOT = Path(__file__).resolve().parents[1] / "data" / "dados.json"


def localizar_snapshot() -> Path | None:
    """Snapshot gravado por apps/coleta/atualizar_dados.py."""
    return SNAPSHOT if SNAPSHOT.is_file() else None


@app.get("/health")
def health():
    if localizar_snapshot() is None:
        return JSONResponse({"ok": False}, status_code=503)
    return {"ok": True}


@app.get("/v1/dados")
def dados():
    caminho = localizar_snapshot()
    if caminho is None:
        return JSONResponse(
            {"erro": "Snapshot ausente. Rode python apps/coleta/atualizar_dados.py."},
            status_code=503,
        )
    return FileResponse(
        caminho,
        media_type="application/json",
        headers={"Cache-Control": "no-store"},
    )
