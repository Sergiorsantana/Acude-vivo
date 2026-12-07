"""Atualiza os dados do Açude Vivo e envia ao GitHub (o push na main republica o site).

Roda todo dia pelo Agendador de Tarefas do Windows ("Acude Vivo - atualizar dados") com
pythonw.exe, sem janela de console: uma janela oculta do PowerShell pode ser fechada pelo
Windows no meio da coleta (código 0xC000013A). Registro em logs/atualizacao_AAAA-MM.log.

Passos: git pull → coleta (apps/coleta) → validação do snapshot → gráficos do README → commit e push.
Se a validação falhar, os arquivos voltam à última versão enviada e nada é enviado.

Para rodar na mão:  python atualizar_e_enviar.py
"""
import os
import shutil
import subprocess
import sys
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
COLETA = RAIZ / "apps" / "coleta"
LOGS = RAIZ / "logs"
LOGS.mkdir(exist_ok=True)
LOG = LOGS / f"atualizacao_{datetime.now():%Y-%m}.log"
SEM_JANELA = 0x08000000 if sys.platform == "win32" else 0  # CREATE_NO_WINDOW
SNAPSHOT = ["apps/api/data/dados.json", "apps/web/public/geo/municipios.geojson",
            "apps/web/public/geo/transposicao.geojson"]
ENVIAR = SNAPSHOT + ["docs/graficos"]


def registrar(msg):
    with LOG.open("a", encoding="utf-8") as f:
        f.write(f"[{datetime.now():%d/%m/%Y %H:%M}] {msg}\n")


def rodar(cmd, pasta=RAIZ):
    """roda um comando, copia a saída para o registro e devolve o código de saída"""
    p = subprocess.run(cmd, cwd=pasta, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                       env={**os.environ, "PYTHONIOENCODING": "utf-8"}, creationflags=SEM_JANELA)
    with LOG.open("a", encoding="utf-8") as f:
        for linha in p.stdout.decode("utf-8", errors="replace").splitlines():
            f.write(f"  {linha}\n")
    return p.returncode


def comando_python():
    """uv run --frozen (versão do Python fixada em apps/coleta); sem uv, o Python atual"""
    uv = shutil.which("uv") or str(Path.home() / ".local" / "bin" / "uv.exe")
    if Path(uv).exists():
        return [uv, "run", "--frozen"]
    registrar("AVISO: uv não encontrado; usando o Python atual (os scripts só usam a biblioteca padrão).")
    python = Path(sys.executable)
    if python.name.lower() == "pythonw.exe":  # pythonw não tem saída para o registro
        python = python.with_name("python.exe")
    return [str(python)]


def main():
    registrar("Início")
    rodar(["git", "pull", "--rebase", "--autostash"])
    py = comando_python()

    if rodar(py + ["atualizar_dados.py"], COLETA) != 0:
        registrar("ERRO: a coleta falhou. Nada foi enviado.")
        return 1

    if rodar(py + ["validar_snapshot.py"], COLETA) != 0:
        rodar(["git", "checkout", "--", *SNAPSHOT])
        registrar("ERRO: o snapshot está fora do formato (detalhes acima). Nada foi enviado; "
                  "os arquivos voltaram à última versão enviada.")
        return 1

    rodar(py + ["gerar_graficos.py"], COLETA)
    rodar(["git", "add", *ENVIAR])
    if subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=RAIZ, creationflags=SEM_JANELA).returncode == 0:
        registrar("Sem mudanças nos dados.")
        return 0
    rodar(["git", "commit", "-m", f"Atualiza dados {datetime.now():%Y-%m-%d}"])
    if rodar(["git", "push"]) != 0:
        registrar("ERRO: não consegui enviar ao GitHub. Rode 'git push' na pasta para ver o motivo.")
        return 1
    registrar("Concluído: dados enviados ao GitHub.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:  # pythonw não mostra erros; registra
        registrar(f"ERRO inesperado: {e!r}")
        sys.exit(1)
