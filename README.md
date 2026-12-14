<div align="center">

# 💧 Açude Vivo

### O mapa da água do Nordeste, atualizado todo dia com dados oficiais

**548 açudes · 1.794 municípios · 9 estados · 100% dados públicos**

[![Último dado](https://img.shields.io/github/last-commit/Sergiorsantana/Acude-vivo?path=apps%2Fapi%2Fdata%2Fdados.json&label=dados%20atualizados&color=0e7490)](https://github.com/Sergiorsantana/Acude-vivo/commits/main/apps/api/data/dados.json)
[![Site](https://img.shields.io/badge/site-no%20ar-0e7490?logo=githubpages&logoColor=white)](https://sergiorsantana.github.io/Acude-vivo/)
[![Python](https://img.shields.io/badge/python-3.9%2B%20coleta%20%C2%B7%203.12%20API-3776ab?logo=python&logoColor=white)](https://www.python.org/)
[![Licença](https://img.shields.io/github/license/Sergiorsantana/Acude-vivo?color=8c959f)](LICENSE)
[![Estrelas](https://img.shields.io/github/stars/Sergiorsantana/Acude-vivo?style=social)](https://github.com/Sergiorsantana/Acude-vivo/stargazers)

### [👉 Abrir o mapa](https://sergiorsantana.github.io/Acude-vivo/)

<a href="https://sergiorsantana.github.io/Acude-vivo/"><img src="docs/app.png" alt="Mapa do Açude Vivo com açudes e municípios do Nordeste coloridos por situação" width="100%"></a>

</div>

## Por que existe

No semiárido, saber quanto de água sobra em cada açude decide quando mandar carro-pipa, quando decretar emergência e onde investir. Esses dados existem, mas estão espalhados em sistemas diferentes da ANA, do IBGE e da FUNCEME. O Açude Vivo junta tudo em um mapa só e responde a pergunta que importa: **quantas pessoas dependem de um açude que está secando?**

## O Nordeste agora

<img src="docs/graficos/painel.svg" alt="Painel com a população em municípios críticos, municípios críticos, açudes abaixo de 10% e volume total" width="100%">

<img src="docs/graficos/evolucao.svg" alt="Gráfico de linha do volume armazenado nos açudes do Nordeste nos últimos 12 meses" width="100%">

<img src="docs/graficos/chuva.svg" alt="Barras da chuva média diária no Nordeste nos últimos 30 dias e previsão dos próximos 15 dias, com previsão por estado" width="100%">

<img src="docs/graficos/populacao.svg" alt="Barras com a população em municípios com açude crítico ou em alerta, por estado" width="100%">

<details>
<summary><b>Ver mais gráficos: açudes por estado e área em seca</b></summary>
<br>

<img src="docs/graficos/acudes.svg" alt="Barras empilhadas com a quantidade de açudes em cada faixa de volume por estado" width="100%">

<img src="docs/graficos/seca.svg" alt="Barras com o percentual da área de cada estado em seca, por categoria do Monitor de Secas" width="100%">

</details>

<sub>Estes gráficos são gerados automaticamente todo dia a partir dos dados mais recentes.</sub>

## O que o app faz

| | |
|---|---|
| 🗺️ **Mapa de satélite** | Açudes e municípios coloridos por situação: crítico (≤ 20%), alerta (20–40%), normal (> 40%) |
| 👥 **Gente, não só água** | Liga cada município ao açude que o abastece (Atlas Águas/ANA) e soma a população afetada |
| 📉 **Previsão** | Volume em 30, 60 e 90 dias e quantos dias faltam para o açude chegar a 5% no ritmo atual |
| 🔔 **Alertas** | Açudes que caíram abaixo de 20% ou 10% no último mês e cidades com poucos dias de água |
| 🛰️ **Antes e depois** | Compara imagens de satélite de 2014 até hoje para qualquer açude |
| 🌧️ **Chuva e previsão** | Chuva dos últimos 30 dias e previsão dia a dia para os próximos 15 dias em cada um dos 1.794 municípios; o mapa pode ser colorido pela chuva |
| 🏜️ **Monitor de Secas** | Área de cada estado em seca, de "anormalmente seco" (S0) a excepcional (S4) |
| 🚰 **Transposição** | Canais do São Francisco e municípios já beneficiados ou previstos |
| 💬 **Pergunte aos dados** | Assistente que responde em português ("Vai chover em Patos?", "Quantas pessoas estão em risco na Paraíba?") buscando só nos dados oficiais, sempre com a fonte. Não usa IA generativa, então não inventa nada e não custa nada |
| 📄 **Relatório em PDF** | Relatório por estado pronto para anexar em ofício |
| 📊 **Planilhas** | Exporta municípios e açudes em CSV, abrindo direto no Excel |
| ⏳ **Linha do tempo** | Anima os últimos 12 meses para ver a chuva encher e a seca esvaziar |

## Como funciona

```mermaid
flowchart LR
    A[ANA · SAR<br/>volume diário] --> P
    B[ANA · SNISB<br/>localização] --> P
    C[ANA · Atlas Águas<br/>quem abastece quem] --> P
    E[IBGE<br/>população e malha] --> P
    F[Monitor de Secas<br/>ANA/FUNCEME] --> P
    G[Open-Meteo<br/>chuva] --> P
    P(["apps/coleta<br/>todo dia às 7h"]) --> J[dados.json]
    J --> API[apps/api · FastAPI]
    API --> M[🗺️ apps/web · mapa e relatório]
    J --> S[📊 Gráficos do README]
```

Uma tarefa agendada roda o script todo dia às 7h, salva os dados novos, redesenha os gráficos acima e envia ao GitHub. O push na `main` republica dois projetos na Vercel: o site em Next.js (`apps/web`) e a API em FastAPI (`apps/api`), que só entrega o `dados.json`. Não há banco de dados. A coleta continua no computador no Brasil, porque a ANA não responde a servidores fora do país.

## Fontes

Todos os dados são públicos e gratuitos:

- **ANA**: SAR (volumes), SNISB (barragens) e Atlas Águas (abastecimento e transposição)
- **Monitor de Secas**: ANA, FUNCEME e parceiros estaduais
- **IBGE**: Censo 2022 e malha municipal
- **Open-Meteo**: chuva observada e prevista
- **Esri World Imagery e Wayback**: imagens de satélite

Metodologia, cálculos e limitações estão na rota `/sobre` do app.

## Rodar no seu computador

Dois processos, na raiz do repositório. O Python é gerenciado pelo [uv](https://docs.astral.sh/uv/), que baixa a versão certa do Python e instala as dependências do `uv.lock` sozinho.

```bash
cd apps/api
uv run uvicorn app.main:app --port 8000
```

```bash
cd apps/web
npm install
npm run dev
```

O mapa abre em http://localhost:3000. A API fica em http://localhost:8000 (`GET /health` e `GET /v1/dados`). `NEXT_PUBLIC_API_URL` aponta para a API; o padrão é `http://localhost:8000` (veja `apps/web/.env.example`).

Para baixar dados novos: `cd apps/coleta && uv run atualizar_dados.py` (só biblioteca padrão, Python 3.9+). Mais detalhes em [`apps/coleta/README.md`](apps/coleta/README.md).

## Publicar na Vercel

Três pastas em `apps/`: `coleta` (roda só no computador no Brasil), `api` e `web` (publicados na Vercel). A URL pública é a que a Vercel mostra no projeto `web` depois do primeiro deploy.

| Projeto | Root Directory | Framework |
|---|---|---|
| `web` | `apps/web` | Next.js |
| `api` | `apps/api` | FastAPI |

No projeto `api`, defina `CORS_ORIGINS` com a URL do `web` (e `http://localhost:3000` se for testar local contra a API publicada). No projeto `web`, defina `NEXT_PUBLIC_API_URL` com a URL do `api`, sem barra no fim.

O snapshot que a API lê está em `apps/api/data/dados.json`. A malha e a transposição estão em `apps/web/public/geo/`. A coleta grava direto nesses caminhos.

## Atualização automática

O site da ANA não responde a servidores fora do Brasil, então a coleta roda num computador no Brasil: o script [`atualizar_e_enviar.py`](atualizar_e_enviar.py) é executado todo dia pelo Agendador de Tarefas do Windows (com `pythonw`, sem janela), roda `apps/coleta`, que grava o snapshot direto em `apps/api` e `apps/web`, redesenha os gráficos e envia ao GitHub. O push republica os dois projetos na Vercel.

Para rodar na hora: `python atualizar_e_enviar.py`. Rode `git pull` antes de enviar alterações feitas à mão.

## Contribua

Ideias e correções são bem-vindas. Abra uma [issue](https://github.com/Sergiorsantana/Acude-vivo/issues) se encontrar um açude no lugar errado, um município ligado ao açude errado ou uma fonte de dados que deveria estar aqui.

<div align="center">

**Se este projeto for útil para você, deixe uma ⭐. Isso ajuda mais gente a encontrá-lo.**

</div>
