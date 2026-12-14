"""Atualiza os dados do Açude Vivo e envia ao GitHub (o push na main republica o site).

Roda todo dia pelo Agendador de Tarefas do Windows ("Acude Vivo - atualizar dados") com
pythonw.exe, sem janela de console: uma janela oculta do PowerShell pode ser fechada pelo
Windows no meio da coleta (código 0xC000013A). Registro em logs/atualizacao_AAAA-MM.log.

Passos: confere a branch → git pull → coleta (apps/coleta) → validação do snapshot →
gráficos do README → commit e push (com nova tentativa se a main andou no meio).
Se a coleta ou a validação falhar, os arquivos voltam à última versão enviada e nada é enviado.
Só envia a partir da branch main (ou da que estiver em ACUDE_VIVO_BRANCH), e uma trava em
logs/ impede duas execuções ao mesmo tempo.

Para rodar na mão:  python atualizar_e_enviar.py
"""
import os
import shutil
import subprocess
import sys
import time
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
BRANCH = os.environ.get("ACUDE_VIVO_BRANCH", "main")  # só esta branch publica os dados
TRAVA = LOGS / "atualizacao.trava"
TRAVA_HORAS = 3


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


def saida_git(*args):
    """texto da saída de um comando git (vazio se falhar)"""
    p = subprocess.run(["git", *args], cwd=RAIZ, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                       creationflags=SEM_JANELA)
    return p.stdout.decode("utf-8", errors="replace").strip() if p.returncode == 0 else ""


def restaurar_snapshot():
    """devolve os arquivos do snapshot à última versão enviada"""
    rodar(["git", "checkout", "--", *SNAPSHOT])


def pegar_trava():
    """Impede duas execuções ao mesmo tempo (a tarefa agendada e uma manual, por exemplo).
    Uma trava com mais de TRAVA_HORAS é de uma execução que morreu e é ignorada."""
    if TRAVA.exists() and time.time() - TRAVA.stat().st_mtime < TRAVA_HORAS * 3600:
        return False
    TRAVA.write_text(str(os.getpid()), encoding="utf-8")
    return True


def enviar():
    """git push; se o GitHub recusar porque a main andou, traz as novidades e tenta de novo"""
    for tentativa in range(1, 4):
        if rodar(["git", "push", "origin", f"HEAD:{BRANCH}"]) == 0:
            return True
        registrar(f"AVISO: o envio falhou (tentativa {tentativa} de 3).")
        if rodar(["git", "pull", "--rebase", "origin", BRANCH]) != 0:
            rodar(["git", "rebase", "--abort"])
            return False
        time.sleep(15 * tentativa)
    return False


def main():
    registrar("Início")
    if not pegar_trava():
        registrar("Outra atualização ainda está rodando. Esta execução foi ignorada.")
        return 0
    try:
        return atualizar()
    finally:
        TRAVA.unlink(missing_ok=True)


def atualizar():
    branch = saida_git("rev-parse", "--abbrev-ref", "HEAD")
    if branch != BRANCH:
        registrar(f"ERRO: a pasta está na branch '{branch or '?'}', e os dados só são enviados pela "
                  f"'{BRANCH}'. Rode 'git switch {BRANCH}' na pasta. Nada foi feito.")
        return 1

    if rodar(["git", "pull", "--rebase", "--autostash"]) != 0:
        rodar(["git", "rebase", "--abort"])
        registrar("ERRO: não consegui trazer as novidades do GitHub (git pull). Nada foi feito. "
                  "Rode 'git status' e 'git pull' na pasta para ver o motivo.")
        return 1
    py = comando_python()

    if rodar(py + ["atualizar_dados.py"], COLETA) != 0:
        restaurar_snapshot()
        registrar("ERRO: a coleta falhou (detalhes acima). Nada foi enviado; "
                  "os arquivos voltaram à última versão enviada.")
        return 1

    # ACUDE_VIVO_SEM_COMPARAR=1 aceita uma queda grande de propósito (ex.: a ANA tirou açudes do SAR)
    validar = ["validar_snapshot.py"] + (["--sem-comparar"] if os.environ.get("ACUDE_VIVO_SEM_COMPARAR") else [])
    if rodar(py + validar, COLETA) != 0:
        restaurar_snapshot()
        registrar("ERRO: o snapshot não passou na validação (detalhes acima). Nada foi enviado; "
                  "os arquivos voltaram à última versão enviada.")
        return 1

    if rodar(py + ["gerar_graficos.py"], COLETA) != 0:
        rodar(["git", "checkout", "--", "docs/graficos"])
        registrar("AVISO: os gráficos do README não foram redesenhados (detalhes acima); "
                  "os dados seguem normalmente.")

    rodar(["git", "add", *ENVIAR])
    if subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=RAIZ, creationflags=SEM_JANELA).returncode == 0:
        registrar("Sem mudanças nos dados.")
        return 0
    if rodar(["git", "commit", "-m", f"Atualiza dados {datetime.now():%Y-%m-%d}"]) != 0:
        registrar("ERRO: não consegui criar o commit (detalhes acima).")
        return 1
    if not enviar():
        registrar("ERRO: não consegui enviar ao GitHub. O commit ficou só neste computador e vai "
                  "junto no próximo envio. Rode 'git push' na pasta para ver o motivo.")
        return 1
    registrar("Concluído: dados enviados ao GitHub.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:  # pythonw não mostra erros; registra
        registrar(f"ERRO inesperado: {e!r}")
        sys.exit(1)
