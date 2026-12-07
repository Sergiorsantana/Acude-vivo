# Coleta do Açude Vivo

Baixa os dados públicos (ANA, IBGE, Monitor de Secas, Open-Meteo) e gera o snapshot que o site usa. Roda só no computador no Brasil, porque a ANA não responde a servidores fora do país. Não é publicada na Vercel.

## Como rodar

Dentro desta pasta:

```
uv run atualizar_dados.py
```

A primeira execução baixa um ano de medições de todos os açudes e leva alguns minutos. As seguintes baixam só o que é novo. Com `--rapido`, pula a chuva e reaproveita as camadas fixas já baixadas.

O script grava direto nos apps publicados:

| Arquivo | Quem usa |
|---|---|
| `../api/data/dados.json` | API (`GET /v1/dados`) |
| `../web/public/geo/municipios.geojson` | Mapa (malha municipal) |
| `../web/public/geo/transposicao.geojson` | Mapa (canais da transposição) |

Para redesenhar os gráficos do README da raiz (`docs/graficos/`):

```
uv run gerar_graficos.py
```

## Atualização diária automática

A tarefa "Acude Vivo - atualizar dados" do Agendador de Tarefas do Windows roda `..\..\atualizar_e_enviar.py` com `pythonw` (sem janela de console) todo dia às 7h, ou assim que o PC ligar se estiver desligado nesse horário. Antes de enviar, confere o snapshot com `validar_snapshot.py`. Ela baixa os dados, redesenha os gráficos e envia ao GitHub. O push na `main` republica a API e o site na Vercel. O registro fica em `logs\` na raiz.

Se a ANA estiver fora do ar, o script usa o último histórico salvo dos açudes e atualiza o resto (chuva, IBGE, Monitor de Secas).

## Arquivos

| Arquivo | O que é |
|---|---|
| `atualizar_dados.py` | Baixa os dados públicos e gera o snapshot |
| `gerar_graficos.py` | Gera os gráficos SVG do README em `docs/graficos` |
| `cache/` | Histórico salvo dos açudes (fora do git; pode apagar, será baixado de novo) |
| `dados_externos/` | Suas planilhas de decretos e carro-pipa (fora do git, exceto os modelos) |

## Decretos de emergência e Carro-Pipa

Esses dados não têm download automático. Para incluir:

1. Copie `dados_externos/decretos.modelo.csv` para `dados_externos/decretos.csv` (ou `carro_pipa.modelo.csv` para `carro_pipa.csv`).
2. Preencha uma linha por município. A coluna `cod_ibge` é obrigatória; as outras aparecem no mapa como estiverem.
3. Rode `uv run atualizar_dados.py`.

No mapa, ative a camada "Decretos / carro-pipa" para destacar esses municípios.

## Requisitos

[uv](https://docs.astral.sh/uv/getting-started/installation/). Ele baixa o Python da versão em `.python-version` na primeira execução. Os scripts só usam a biblioteca padrão e rodam em Python 3.9 ou mais novo.

No Windows, a tarefa diária procura o `uv` no PATH e em `%USERPROFILE%\.local\bin\uv.exe` (onde o instalador oficial o coloca). Se não achar, ela usa o `python` do PATH e registra um aviso no log; a coleta funciona igual. Para instalar o uv lá:

```
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```
