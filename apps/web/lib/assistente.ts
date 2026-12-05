import {
  LABEL,
  UF_NAMES,
  type Municipio,
  type Reservatorio,
  type Snapshot,
  type Status,
  esc,
  fmt,
  fmtDate,
  fmtInt,
  munPct,
  munStatus,
  norm,
  resPct,
  statusOf,
} from "./modelo";

const PREP: Record<string, string> = { AL: "em", BA: "na", CE: "no", MA: "no", PB: "na", PE: "em", PI: "no", RN: "no", SE: "em" };
const CORES: Record<Status, string> = { crit: "#ef4444", alert: "#f59e0b", ok: "#22c55e", nd: "#7b8a8c", sm: "#3b4a4d" };

export const EXEMPLOS = [
  "Como está Campina Grande?",
  "Quais municípios estão críticos na Paraíba?",
  "Quantas pessoas estão em risco em Pernambuco?",
  "Vai chover em Patos nos próximos dias?",
  "Quando o açude Jucazinho chega a 5%?",
  "Açudes abaixo de 10% no Ceará",
  "Quais os maiores açudes da Bahia?",
  "Resumo do Nordeste",
];

interface Item { tipo: "mun" | "res"; n: string; o: Municipio | Reservatorio }

interface Ctx {
  dados: Snapshot;
  month: number;
  resBy: Map<number, Reservatorio>;
  munBy: Map<string, Municipio>;
  indice: Item[] | null;
  ufPorNome: Record<string, string>;
}

function prep(ctx: Ctx) {
  if (ctx.indice) return;
  for (const [s, n] of Object.entries(UF_NAMES)) ctx.ufPorNome[norm(n)] = s;
  const indice: Item[] = [];
  for (const m of ctx.dados.municipios) indice.push({ tipo: "mun", n: norm(m.nome), o: m });
  for (const r of ctx.dados.reservatorios) {
    indice.push({ tipo: "res", n: norm(r.nome), o: r });
    for (const p of r.nome.split(/[()/]/).map((s) => norm(s).trim()).filter((s) => s.length > 3)) {
      if (p !== norm(r.nome)) indice.push({ tipo: "res", n: p, o: r });
    }
  }
  indice.sort((a, b) => b.n.length - a.n.length);
  ctx.indice = indice;
}

function achaUF(ctx: Ctx, qOrig: string, q: string) {
  for (const [n, s] of Object.entries(ctx.ufPorNome)) {
    if (new RegExp(`\\b${n}\\b`).test(q)) return s;
  }
  const m = qOrig.match(/\b(AL|BA|CE|MA|PB|PE|PI|RN|SE)\b/);
  return m ? m[1] : null;
}

function achaEntidades(ctx: Ctx, q: string, uf: string | null) {
  const achados: Item[] = [];
  const qq = ` ${q.replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ")} `;
  for (const it of ctx.indice || []) {
    if (it.n.length < 3) continue;
    if (!qq.includes(` ${it.n} `)) continue;
    if (achados.some((a) => a.n.includes(it.n) && a.n !== it.n)) continue;
    if (ctx.ufPorNome[it.n]) continue;
    achados.push(it);
  }
  if (uf) achados.sort((a, b) => Number(b.o.uf === uf) - Number(a.o.uf === uf));
  return achados;
}

function intencao(q: string) {
  const tem = (...p: string[]) => p.some((x) => q.includes(x));
  if (tem("chuva", "chover", "choveu", "previsao do tempo", "precipita")) return "chuva";
  if (tem("monitor de secas", "area em seca", "areas em seca", "seca no estado", "estiagem", "categoria de seca")) return "seca";
  if (tem("quando", "quanto tempo", "autonomia", "secar", "vai secar", "acabar", "dias ate", "chega a 5", "esvaziar")) return "autonomia";
  if (tem("quantas pessoas", "populacao", "habitantes", "pessoas em risco", "gente")) return "populacao";
  if (tem("abaixo de", "menos de", "inferior a")) return "abaixo";
  if (tem("maiores", "maior acude", "maior reservatorio", "maiores reservatorios")) return "maiores";
  if (tem("alerta")) return "alertas";
  if (tem("transposicao", "sao francisco", "pisf")) return "transposicao";
  if (tem("critico", "criticos", "critica", "piores", "pior", "mais baixo", "mais baixos", "mais vazios", "risco")) return "criticos";
  if (tem("resumo", "situacao geral", "panorama", "como esta o nordeste", "nordeste")) return "resumo";
  if (tem("como esta", "situacao", "volume", "nivel", "quanto tem", "abastece", "abastecido")) return "situacao";
  return null;
}

const dataRef = (d: Snapshot) => fmtDate(d.gerado_em);
const fonte = (d: Snapshot, ...f: string[]) => `<div class="ask-src">Fonte: ${f.filter(Boolean).join(" · ")} · dados de ${dataRef(d)}</div>`;
const linkMun = (m: Municipio) => `<a href="#" data-ask-mun="${m.cod}">${esc(m.nome)}/${m.uf}</a>`;
const linkRes = (r: Reservatorio) => `<a href="#" data-ask-res="${r.codigo}">${esc(r.nome)}</a>`;
const pctTxt = (p: number | null) => (p == null ? "sem medição" : `${fmt(p)}%`);
const pill = (st: Status) => `<span class="pill" style="background:${CORES[st]}">${LABEL[st]}</span>`;
const autTxt = (i: Reservatorio["ind"]) => !i || i.autonomia_dias == null ? null : i.autonomia_dias === 0 ? "já está abaixo de 5% e segue caindo" : `chega a 5% em cerca de ${fmtInt(i.autonomia_dias)} dias se o ritmo atual continuar`;

function isMun(o: Municipio | Reservatorio): o is Municipio {
  return "mananciais" in o;
}

function situacaoMun(ctx: Ctx, m: Municipio) {
  const st = munStatus(m, ctx.month, ctx.resBy);
  let h = `<p><b>${linkMun(m)}</b> ${pill(st)} · ${fmtInt(m.pop)} habitantes (Censo 2022).</p>`;
  if (m.mananciais.length) {
    h += `<p>É abastecido por ${m.mananciais.length} açude(s) monitorado(s) pela ANA:</p><ul>` +
      m.mananciais.map((c) => ctx.resBy.get(c)).filter((r): r is Reservatorio => Boolean(r)).map((r) => `<li>${linkRes(r)}: <b>${pctTxt(resPct(r, ctx.month))}</b>${r.ind ? ` (medição de ${fmtDate(r.ind.data)})` : ""}</li>`).join("") + "</ul>";
    const pior = m.manancial_critico != null ? ctx.resBy.get(m.manancial_critico) : undefined;
    const a = autTxt(pior?.ind ?? null);
    if (a && pior) h += `<p>O mais baixo, ${linkRes(pior)}, ${a}.</p>`;
  } else {
    h += `<p>Não há captação deste município em açude monitorado pelo SAR/ANA. O abastecimento pode vir de poços, rios ou açudes menores, e por isso não há dado de volume para avaliar.</p>`;
  }
  if (m.chuva) h += `<p>Chuva: ${fmt(m.chuva.obs_30d)} mm nos últimos 30 dias; previsão de ${fmt(m.chuva.prev_15d)} mm nos próximos 15 dias.</p>`;
  if (m.pisf) h += `<p>${m.pisf <= new Date().getFullYear() ? "É beneficiado pela Transposição do São Francisco." : "Está previsto para receber água da Transposição em " + m.pisf + "."}</p>`;
  return h + fonte(ctx.dados, "ANA/SAR", "Atlas Águas", "IBGE", m.chuva ? "Open-Meteo" : "");
}

function situacaoRes(ctx: Ctx, r: Reservatorio) {
  const i = r.ind;
  const p = resPct(r, ctx.month);
  if (!i) return `<p>${linkRes(r)} (${r.uf}) está cadastrado no SAR/ANA, mas não tem medições no último ano. Não tenho como dizer o volume atual.</p>` + fonte(ctx.dados, "ANA/SAR");
  let h = `<p><b>${linkRes(r)}</b> (${esc(r.municipio || "")}/${r.uf}) ${pill(statusOf(p))}</p>
  <p>Está com <b>${fmt(i.pct, 1)}%</b>${i.vol != null ? ` (${fmt(i.vol)} hm³ de ${fmt(r.cap)} hm³)` : ""} na medição de ${fmtDate(i.data)}.`;
  if (i.ha_30_dias != null && i.pct != null) h += ` Em 30 dias variou ${(i.pct - i.ha_30_dias >= 0 ? "+" : "") + fmt(i.pct - i.ha_30_dias)} pontos.`;
  if (i.ano_anterior != null) h += ` Há um ano estava em ${fmt(i.ano_anterior)}%.`;
  h += "</p>";
  const a = autTxt(i);
  if (a) h += `<p>No ritmo dos últimos 60 dias, ${a}.</p>`;
  else if (i.tendencia_pp_dia != null) h += `<p>O volume está estável ou subindo nos últimos 60 dias.</p>`;
  if (r.municipios.length) {
    const ms = r.municipios.map((c) => ctx.munBy.get(c)).filter((m): m is Municipio => Boolean(m));
    h += `<p>Abastece ${ms.length} município(s), com ${fmtInt(ms.reduce((s, m) => s + (m.pop || 0), 0))} habitantes: ${ms.slice(0, 8).map(linkMun).join(", ")}${ms.length > 8 ? "…" : ""}.</p>`;
  }
  if (r.sistema === "sin") h += `<p class="ask-src">Reservatório do setor elétrico: o percentual é do volume útil.</p>`;
  return h + fonte(ctx.dados, "ANA/SAR", "Atlas Águas", "IBGE");
}

function chuvaMun(ctx: Ctx, m: Municipio) {
  const c = m.chuva;
  if (!c) return `<p>Não tenho dados de chuva para ${linkMun(m)} nesta atualização.</p>`;
  const dias = c.prev_dias.filter((d) => d[1] >= 1);
  let h = `<p><b>${linkMun(m)}</b>: previsão de <b>${fmt(c.prev_7d)} mm</b> nos próximos 7 dias e <b>${fmt(c.prev_15d)} mm</b> em 15 dias. Nos últimos 30 dias choveu ${fmt(c.obs_30d)} mm.</p>`;
  h += dias.length
    ? `<p>Dias com chuva prevista (≥ 1 mm): ${dias.slice(0, 8).map((d) => `${fmtDate(d[0]).slice(0, 5)} (${fmt(d[1])} mm${d[2] != null ? ", " + d[2] + "%" : ""})`).join(", ")}.</p>`
    : `<p>Nenhum dia com chuva de 1 mm ou mais está previsto nos próximos 15 dias.</p>`;
  return h + fonte(ctx.dados, "Open-Meteo (modelos ECMWF, GFS e outros)") + `<div class="ask-src">Previsão de modelo numérico: pode mudar de um dia para o outro.</div>`;
}

function chuvaUF(ctx: Ctx, uf: string) {
  const ms = ctx.dados.municipios.filter((m) => m.uf === uf && m.chuva);
  if (!ms.length) return `<p>Sem dados de chuva para ${UF_NAMES[uf]}.</p>`;
  const top = [...ms].sort((a, b) => (b.chuva?.prev_15d || 0) - (a.chuva?.prev_15d || 0)).slice(0, 6);
  const e = ctx.dados.estados[uf].chuva;
  const prep = PREP[uf][0].toUpperCase() + PREP[uf].slice(1);
  return `<p>${prep} <b>${UF_NAMES[uf]}</b>, a média prevista é de <b>${fmt(e?.prev_15d)} mm</b> nos próximos 15 dias (${fmt(e?.prev_7d)} mm em 7 dias). Nos últimos 30 dias a média foi ${fmt(e?.obs_30d)} mm.</p>
   <p>Onde mais deve chover:</p><ul>${top.map((m) => `<li>${linkMun(m)}: ${fmt(m.chuva?.prev_15d)} mm</li>`).join("")}</ul>` + fonte(ctx.dados, "Open-Meteo");
}

const onde = (uf: string | null) => (uf ? `${PREP[uf]} ${UF_NAMES[uf]}` : "no Nordeste");
const filtroUF = <T extends { uf: string }>(arr: T[], uf: string | null) => (uf ? arr.filter((o) => o.uf === uf) : arr);

function autonomiaLista(ctx: Ctx, uf: string | null) {
  const rs = filtroUF(ctx.dados.reservatorios, uf).filter((r) => r.ind && r.ind.autonomia_dias != null && !r.ind.atrasado && r.municipios.length)
    .sort((a, b) => (a.ind?.autonomia_dias || 0) - (b.ind?.autonomia_dias || 0)).slice(0, 12);
  if (!rs.length) return `<p>Nenhum açude que abastece cidades ${onde(uf)} está em queda que leve a 5% no ritmo atual.</p>` + fonte(ctx.dados, "ANA/SAR", "Atlas Águas");
  return `<p>Açudes que abastecem cidades ${onde(uf)} e estão mais perto de 5%, no ritmo dos últimos 60 dias:</p><ul>${rs.map((r) => `<li>${linkRes(r)} (${r.uf}): ${fmt(r.ind?.pct)}%, ${r.ind?.autonomia_dias === 0 ? "já abaixo de 5%" : "~" + fmtInt(r.ind?.autonomia_dias) + " dias"} · ${r.municipios.length} município(s)</li>`).join("")}</ul>` + fonte(ctx.dados, "ANA/SAR", "Atlas Águas");
}

function criticos(ctx: Ctx, uf: string | null) {
  const ms = filtroUF(ctx.dados.municipios, uf).filter((m) => munStatus(m, ctx.month, ctx.resBy) === "crit").sort((a, b) => (b.pop || 0) - (a.pop || 0));
  if (!ms.length) return `<p>Nenhum município ${onde(uf)} depende de açude monitorado em situação crítica (≤ 20%).</p>` + fonte(ctx.dados, "ANA/SAR", "Atlas Águas");
  return `<p><b>${ms.length} municípios</b> ${onde(uf)} dependem de açude com até 20% (${fmtInt(ms.reduce((s, m) => s + (m.pop || 0), 0))} habitantes). Os mais populosos:</p>
   <ul>${ms.slice(0, 12).map((m) => {
     const r = m.manancial_critico != null ? ctx.resBy.get(m.manancial_critico) : undefined;
     return `<li>${linkMun(m)}: ${fmtInt(m.pop)} hab. · ${r ? linkRes(r) : "—"} com ${fmt(munPct(m, ctx.month, ctx.resBy))}%</li>`;
   }).join("")}</ul>${ms.length > 12 ? `<p>…e mais ${ms.length - 12}. A lista completa está no botão "Municípios (CSV)".</p>` : ""}` + fonte(ctx.dados, "ANA/SAR", "Atlas Águas", "IBGE");
}

function populacao(ctx: Ctx, uf: string | null) {
  const ms = filtroUF(ctx.dados.municipios, uf);
  const c = ms.filter((m) => munStatus(m, ctx.month, ctx.resBy) === "crit");
  const a = ms.filter((m) => munStatus(m, ctx.month, ctx.resBy) === "alert");
  const sp = (x: Municipio[]) => fmtInt(x.reduce((s, m) => s + (m.pop || 0), 0));
  const titulo = uf ? PREP[uf][0].toUpperCase() + PREP[uf].slice(1) + " " + UF_NAMES[uf] : "No Nordeste";
  return `<p>${titulo}, <b>${sp(c)} pessoas</b> vivem em ${c.length} municípios cujo açude de abastecimento está crítico (≤ 20%), e mais ${sp(a)} em ${a.length} municípios em alerta (20–40%).</p>
   <p>Isso conta só municípios abastecidos por açudes monitorados pela ANA; quem depende de poços ou açudes pequenos não entra na conta.</p>` + fonte(ctx.dados, "ANA/SAR", "Atlas Águas", "IBGE Censo 2022");
}

function abaixo(ctx: Ctx, uf: string | null, lim: number) {
  const rs = filtroUF(ctx.dados.reservatorios, uf).filter((r) => {
    const p = resPct(r, ctx.month);
    return p != null && p < lim;
  }).sort((a, b) => (resPct(a, ctx.month) || 0) - (resPct(b, ctx.month) || 0));
  if (!rs.length) return `<p>Nenhum açude ${onde(uf)} está abaixo de ${lim}%.</p>` + fonte(ctx.dados, "ANA/SAR");
  return `<p><b>${rs.length} açudes</b> ${onde(uf)} estão abaixo de ${lim}%:</p><ul>${rs.slice(0, 15).map((r) => `<li>${linkRes(r)} (${r.uf}): ${fmt(resPct(r, ctx.month))}%${r.municipios.length ? ` · abastece ${r.municipios.length} município(s)` : ""}</li>`).join("")}</ul>${rs.length > 15 ? `<p>…e mais ${rs.length - 15}.</p>` : ""}` + fonte(ctx.dados, "ANA/SAR");
}

function maiores(ctx: Ctx, uf: string | null) {
  const rs = filtroUF(ctx.dados.reservatorios, uf).filter((r) => r.cap).sort((a, b) => (b.cap || 0) - (a.cap || 0)).slice(0, 10);
  return `<p>Maiores açudes ${onde(uf)} por capacidade:</p><ul>${rs.map((r) => `<li>${linkRes(r)} (${r.uf}): ${fmt(r.cap, 0)} hm³ · hoje ${pctTxt(resPct(r, ctx.month))}</li>`).join("")}</ul>` + fonte(ctx.dados, "ANA/SAR");
}

function alertas(ctx: Ctx, uf: string | null) {
  const al = ctx.dados.alertas.filter((a) => !uf || ctx.resBy.get(a.codigo)?.uf === uf);
  if (!al.length) return `<p>Nenhum alerta ${onde(uf)} nesta atualização.</p>` + fonte(ctx.dados, "ANA/SAR");
  return `<p>${al.length} alerta(s) ${onde(uf)}:</p><ul>${al.slice(0, 12).map((a) => {
    const r = ctx.resBy.get(a.codigo);
    return `<li>${esc(a.texto)} ${r ? "· " + linkRes(r) : ""}</li>`;
  }).join("")}</ul>` + fonte(ctx.dados, "ANA/SAR");
}

function transposicao(ctx: Ctx, uf: string | null) {
  const ano = new Date().getFullYear();
  const ms = filtroUF(ctx.dados.municipios, uf).filter((m) => m.pisf);
  const ja = ms.filter((m) => (m.pisf || 0) <= ano);
  const fut = ms.filter((m) => (m.pisf || 0) > ano);
  const titulo = uf ? PREP[uf][0].toUpperCase() + PREP[uf].slice(1) + " " + UF_NAMES[uf] : "No Nordeste";
  return `<p>${titulo}, <b>${ja.length} municípios</b> já são beneficiados pela Transposição do São Francisco (${fmtInt(ja.reduce((s, m) => s + (m.pop || 0), 0))} hab.) e ${fut.length} estão previstos para os próximos anos.</p>
   ${ja.length ? `<p>Alguns dos maiores: ${ja.sort((a, b) => (b.pop || 0) - (a.pop || 0)).slice(0, 8).map(linkMun).join(", ")}.</p>` : ""}` + fonte(ctx.dados, "ANA Atlas Águas (PISF)");
}

function seca(ctx: Ctx, uf: string | null) {
  const lista = uf ? [[uf, ctx.dados.estados[uf]] as const] : Object.entries(ctx.dados.estados);
  const linhas = lista.filter(([, e]) => e.seca).map(([u, e]) => {
    const s = e.seca!;
    const t = Object.values(s.pct).reduce((a, b) => a + b, 0);
    return `<li>${UF_NAMES[u]}: ${fmt(t)}% da área em seca (${["S0", "S1", "S2", "S3", "S4"].filter((k) => s.pct[k]).map((k) => k + " " + fmt(s.pct[k]) + "%").join(", ")})</li>`;
  });
  if (!linhas.length) return `<p>Sem dados do Monitor de Secas.</p>`;
  const mapa = lista.find(([, e]) => e.seca)?.[1].seca?.mapa;
  return `<p>Monitor de Secas, ${esc(mapa)}:</p><ul>${linhas.join("")}</ul><p class="ask-src">S0 = anormalmente seco, S1 moderada, S2 grave, S3 extrema, S4 excepcional.</p>` + fonte(ctx.dados, "Monitor de Secas (ANA/FUNCEME)");
}

function resumo(ctx: Ctx, uf: string | null) {
  const ms = filtroUF(ctx.dados.municipios, uf);
  const rs = filtroUF(ctx.dados.reservatorios, uf);
  const c = ms.filter((m) => munStatus(m, ctx.month, ctx.resBy) === "crit");
  let cap = 0, vol = 0;
  rs.forEach((r) => {
    const p = resPct(r, ctx.month);
    if (r.sistema === "ne" && r.cap && p != null) { cap += r.cap; vol += (r.cap * p) / 100; }
  });
  const b10 = rs.filter((r) => { const p = resPct(r, ctx.month); return p != null && p < 10; }).length;
  const ch = uf ? ctx.dados.estados[uf].chuva : null;
  if (!cap) {
    return `<p><b>${UF_NAMES[uf || ""]}</b> não tem açudes com medição recente no SAR/ANA (só reservatórios do setor elétrico ou açudes sem dados), então não há volume para resumir.</p>
   ${ch ? `<p>Chuva prevista para os próximos 15 dias: média de ${fmt(ch.prev_15d)} mm.</p>` : ""}` + fonte(ctx.dados, "ANA/SAR", ch ? "Open-Meteo" : "");
  }
  return `<p><b>${uf ? UF_NAMES[uf] : "Nordeste"}</b>: os açudes monitorados estão com <b>${fmt((100 * vol) / cap)}%</b> do volume total. ${b10} açudes estão abaixo de 10%.</p>
   <p>${c.length} municípios (${fmtInt(c.reduce((s, m) => s + (m.pop || 0), 0))} habitantes) dependem de açude em situação crítica.</p>
   ${ch ? `<p>Chuva prevista para os próximos 15 dias: média de ${fmt(ch.prev_15d)} mm.</p>` : ""}` + fonte(ctx.dados, "ANA/SAR", "Atlas Águas", "IBGE", ch ? "Open-Meteo" : "");
}

export function criarContexto(dados: Snapshot, month: number, resBy: Map<number, Reservatorio>, munBy: Map<string, Municipio>): Ctx {
  return { dados, month, resBy, munBy, indice: null, ufPorNome: {} };
}

export function responder(qOrig: string, ctx: Ctx) {
  prep(ctx);
  const q = norm(qOrig).replace(/[?!.,;]/g, " ");
  const uf = achaUF(ctx, qOrig, q);
  const ents = achaEntidades(ctx, q, uf);
  let it = intencao(q);
  const querAcude = /\b(acude|barragem|reservatorio|represa)\b/.test(q);
  let ent: Item | undefined = ents.find((e) => (querAcude ? e.tipo === "res" : e.tipo === "mun")) || ents[0];
  const num = +((q.match(/(\d{1,2})\s*%?/) || [])[1] || "") || null;
  if (ent && ent.tipo === "res" && !querAcude && !it && !/\b(agua|volume|nivel|cheio|vazio)\b/.test(q)) ent = undefined;

  if (ent) {
    const o = ent.o;
    if (it === "chuva") {
      if (isMun(o)) return chuvaMun(ctx, o);
      const r = o as Reservatorio;
      const m = ctx.dados.municipios.find((x) => x.cod === r.municipios[0]) || ctx.dados.municipios.find((x) => norm(x.nome) === norm(r.municipio || "") && x.uf === r.uf);
      return m ? `<p>Chuva na região do açude ${linkRes(r)}, município de referência ${linkMun(m)}:</p>` + chuvaMun(ctx, m) : `<p>Não tenho o município de referência do açude ${linkRes(r)}.</p>`;
    }
    if (it === "autonomia" && isMun(o)) {
      const r = o.manancial_critico != null ? ctx.resBy.get(o.manancial_critico) : undefined;
      return r ? situacaoRes(ctx, r) : situacaoMun(ctx, o);
    }
    const outro = ents.find((e) => e.tipo !== ent.tipo && e.n === ent.n);
    const corpo = isMun(o) ? situacaoMun(ctx, o) : situacaoRes(ctx, o as Reservatorio);
    return corpo + (outro ? `<p class="ask-src">Também existe ${outro.tipo === "res" ? "o açude " + linkRes(outro.o as Reservatorio) : "o município " + linkMun(outro.o as Municipio)} com esse nome.</p>` : "");
  }
  switch (it) {
    case "chuva": return uf ? chuvaUF(ctx, uf) : `<p>Diga o município ou o estado. Exemplo: "Vai chover em Patos?" ou "Previsão de chuva no Ceará".</p>`;
    case "criticos": return criticos(ctx, uf);
    case "populacao": return populacao(ctx, uf);
    case "abaixo": return abaixo(ctx, uf, num || 10);
    case "maiores": return maiores(ctx, uf);
    case "alertas": return alertas(ctx, uf);
    case "transposicao": return transposicao(ctx, uf);
    case "seca": return seca(ctx, uf);
    case "autonomia": return autonomiaLista(ctx, uf);
    case "resumo":
    case "situacao": return resumo(ctx, uf);
  }
  if (uf && q.split(" ").filter(Boolean).length <= 3) return resumo(ctx, uf);
  return `<p>Não encontrei isso nos dados. Eu respondo só com o que está nas bases da ANA, do IBGE e da previsão de chuva, então prefiro não chutar.</p>
   <p>Tente citar um município, um açude ou um estado, por exemplo: ${EXEMPLOS.slice(0, 3).map((e) => `<a href="#" data-ask-q="${esc(e)}">${esc(e)}</a>`).join(" · ")}</p>`;
}
