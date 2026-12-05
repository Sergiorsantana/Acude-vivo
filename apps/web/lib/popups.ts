import {
  COLOR,
  LABEL,
  MODO_TXT,
  SECA_COR,
  UF_NAMES,
  type Municipio,
  type Reservatorio,
  type Snapshot,
  type View,
  esc,
  fmt,
  fmtDate,
  fmtInt,
  munPct,
  munStatus,
  resPct,
  statusOf,
} from "./modelo";

export interface Indice {
  resBy: Map<number, Reservatorio>;
  munBy: Map<string, Municipio>;
  months: string[];
}

function autTxt(i: Reservatorio["ind"]) {
  const a = i?.autonomia_dias;
  return a == null ? "estável ou subindo" : a === 0 ? "já abaixo de 5%" : a >= 1000 ? "> 1000 dias" : `~${fmtInt(a)} dias`;
}

function delta(a: number | null | undefined, b: number | null | undefined) {
  if (a == null || b == null) return "—";
  const d = a - b;
  return `<span style="color:${d < 0 ? "#ef4444" : "#22c55e"}">${d >= 0 ? "+" : ""}${fmt(d)} p.p.</span>`;
}

function spark(vals: (number | null)[] | undefined, label: string, months: string[], month: number) {
  if (!vals || vals.every((v) => v == null)) return "";
  const w = 248, h = 60, pad = 4, max = 100;
  const X = (i: number) => pad + (i * (w - 2 * pad)) / (vals.length - 1);
  const Y = (v: number | null) => h - 14 - ((v ?? 0) / max) * (h - 20);
  const line = vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
    <line x1="${pad}" x2="${w - pad}" y1="${Y(20)}" y2="${Y(20)}" stroke="#ef4444" stroke-dasharray="2 3" opacity=".6"/>
    <line x1="${pad}" x2="${w - pad}" y1="${Y(40)}" y2="${Y(40)}" stroke="#f59e0b" stroke-dasharray="2 3" opacity=".6"/>
    <polygon points="${pad},${h - 14} ${line} ${w - pad},${h - 14}" fill="#4fc3d9" opacity=".18"/>
    <polyline points="${line}" fill="none" stroke="#4fc3d9" stroke-width="1.8"/>
    <circle cx="${X(month)}" cy="${Y(vals[month])}" r="3.5" fill="#fff"/>
    <text x="${pad}" y="${h - 2}">${months[0]}</text><text x="${w - pad}" y="${h - 2}" text-anchor="end">${months[11]}</text></svg>`;
}

function chuvaBloco(c: NonNullable<Municipio["chuva"]>) {
  const dias = c.prev_dias || [];
  const w = 248, h = 78, pad = 2, bw = (w - 2 * pad) / Math.max(1, dias.length);
  const mx = Math.max(10, ...dias.map((d) => d[1]));
  const bars = dias.map(([t, v, p], i) => {
    const bh = (v / mx) * (h - 28);
    const x = pad + i * bw;
    return `<rect x="${(x + 1).toFixed(1)}" y="${(h - 16 - bh).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${Math.max(bh, v > 0 ? 1 : 0).toFixed(1)}" rx="1.5" fill="${v >= 1 ? "#4fc3d9" : "#2c4a50"}"><title>${fmtDate(t)}: ${fmt(v)} mm${p != null ? " · " + p + "% de chance" : ""}</title></rect>`;
  }).join("");
  const lbl = dias.length
    ? `<text x="${pad}" y="${h - 3}">${fmtDate(dias[0][0]).slice(0, 5)}</text><text x="${w - pad}" y="${h - 3}" text-anchor="end">${fmtDate(dias[dias.length - 1][0]).slice(0, 5)}</text><text x="${w - pad}" y="10" text-anchor="end">máx. ${fmt(Math.max(...dias.map((d) => d[1])))} mm/dia</text>`
    : "";
  return `<div class="pp-h">Chuva (Open-Meteo)</div><dl class="kv">
    <dt>Últimos 7 / 30 dias</dt><dd>${fmt(c.obs_7d)} / ${fmt(c.obs_30d)} mm</dd>
    <dt>Previsão 7 / 15 dias</dt><dd style="color:var(--accent)">${fmt(c.prev_7d)} / ${fmt(c.prev_15d)} mm</dd>
    <dt>Dias com chuva previstos</dt><dd>${c.dias_com_chuva_prev} de ${dias.length}</dd></dl>
    <svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Previsão de chuva diária">${bars}${lbl}</svg>`;
}

function secaBar(s: NonNullable<Snapshot["estados"][string]["seca"]>) {
  return `<div class="seca-bar">${["S0", "S1", "S2", "S3", "S4"].map((k) => (s.pct[k] ? `<i style="width:${s.pct[k]}%;background:${SECA_COR[k]}" title="${k}: ${s.pct[k]}%"></i>` : "")).join("")}</div>`;
}

function secaTxt(s: NonNullable<Snapshot["estados"][string]["seca"]>) {
  const tot = Object.values(s.pct).reduce((a, b) => a + b, 0);
  return `${fmt(tot)}% do estado em seca · ${["S0", "S1", "S2", "S3", "S4"].filter((k) => s.pct[k]).map((k) => `${k} ${fmt(s.pct[k])}%`).join(" · ")}`;
}

export function resPopup(r: Reservatorio, view: View, ix: Indice, dados: Snapshot) {
  const i = r.ind;
  const p = resPct(r, view.month);
  const st = statusOf(p);
  const util = r.sistema === "sin";
  const muns = r.municipios.map((c) => ix.munBy.get(c)).filter((m): m is Municipio => Boolean(m)).sort((a, b) => (b.pop || 0) - (a.pop || 0));
  const popServ = muns.reduce((s, m) => s + (m.pop || 0), 0);
  let h = `<div class="pp-title">${esc(r.nome)}</div>
   <div class="pp-sub">${esc(r.municipio || "")}${r.municipio ? " · " : ""}${UF_NAMES[r.uf]} · SAR ${r.codigo}</div>
   <span class="pill" style="background:${COLOR[st]}">${LABEL[st]}</span>${util ? `<span class="pill out" style="color:var(--muted)">% do volume útil</span>` : ""}
   <div class="bar"><i style="width:${p ?? 0}%;background:${COLOR[st]}"></i></div>`;
  if (!i) return h + `<div class="warn">O SAR/ANA não tem medições deste reservatório no último ano.</div>`;
  h += `<dl class="kv">
    <dt>Volume (${ix.months[view.month]})</dt><dd>${fmt(p, 2)}%</dd>
    ${view.month === 11 && i.vol != null ? `<dt>Armazenado</dt><dd>${fmt(i.vol)} hm³</dd>` : ""}
    <dt>Capacidade</dt><dd>${fmt(r.cap)} hm³</dd>
    ${i.cota != null ? `<dt>Cota</dt><dd>${fmt(i.cota, 2)} m</dd>` : ""}
    <dt>Última medição</dt><dd>${fmtDate(i.data)}</dd>
    <dt>Em 30 dias</dt><dd>${delta(i.pct, i.ha_30_dias)}</dd>
    <dt>vs. 1 ano atrás</dt><dd>${delta(i.pct, i.ano_anterior)}${i.ano_anterior != null ? ` <span style="color:var(--muted)">(${fmt(i.ano_anterior)}%)</span>` : ""}</dd>
  </dl>${i.atrasado ? `<div class="warn">⚠ Última medição tem mais de 45 dias.</div>` : ""}
  <div class="pp-h">Tendência e previsão</div>
  <dl class="kv">
    <dt>Ritmo (últimos 60 dias)</dt><dd>${i.tendencia_pp_dia == null ? "—" : (i.tendencia_pp_dia >= 0 ? "+" : "") + fmt(i.tendencia_pp_dia * 30, 2) + " p.p./mês"}</dd>
    <dt>Previsão 30 / 60 / 90 dias</dt><dd>${["30", "60", "90"].map((k) => fmt(i.previsao[k], 0) + "%").join(" · ")}</dd>
    <dt>Autonomia até 5%</dt><dd>${autTxt(i)}</dd>
    <dt>Chuva últimos 30 dias</dt><dd>${r.chuva_30d == null ? "—" : fmt(r.chuva_30d) + " mm"}</dd>
    <dt>Chuva prevista 15 dias</dt><dd>${r.chuva_prev_15d == null ? "—" : fmt(r.chuva_prev_15d) + " mm"}</dd>
  </dl>${spark(i.mensal, "Volume nos últimos 12 meses", ix.months, view.month)}`;
  if (muns.length) {
    h += `<div class="pp-h">Abastece ${muns.length} município(s) · ${fmtInt(popServ)} hab.</div>
    <ul class="pp-list">${muns.map((m) => `<li><span>${esc(m.nome)}/${m.uf}</span><span>${fmtInt(m.pop)}</span></li>`).join("")}</ul>`;
  }
  h += `<div class="pp-actions"><button class="btn" data-cmp="${r.codigo}">🛰 Comparar imagens de satélite</button></div>`;
  if (r.fonte_local && r.fonte_local !== "SNISB" && r.fonte_local !== "fixa") {
    h += `<div class="warn" style="color:var(--muted)">Posição aproximada (${esc(r.fonte_local)}).</div>`;
  }
  void dados;
  return h;
}

export function munPopup(m: Municipio, view: View, ix: Indice, dados: Snapshot) {
  const p = munPct(m, view.month, ix.resBy);
  const st = munStatus(m, view.month, ix.resBy);
  const seca = dados.estados[m.uf]?.seca;
  const ano = new Date().getFullYear();
  let h = `<div class="pp-title">${esc(m.nome)}</div><div class="pp-sub">${UF_NAMES[m.uf]} · ${fmtInt(m.pop)} hab. (Censo 2022) · IBGE ${m.cod}</div>
   <span class="pill" style="background:${COLOR[st]}">${LABEL[st]}</span>
   ${m.pisf ? `<span class="pill" style="background:var(--pisf)">${m.pisf <= ano ? "Transposição" : "Transposição prevista " + m.pisf}</span>` : ""}
   ${m.decreto ? `<span class="pill" style="background:var(--dec)">Decreto</span>` : ""}
   ${m.carro_pipa ? `<span class="pill" style="background:var(--dec)">Carro-pipa</span>` : ""}`;
  if (m.mananciais.length) {
    h += `<div class="pp-h">Açudes que abastecem (Atlas Águas)</div><ul class="pp-list">${m.mananciais.map((c) => {
      const r = ix.resBy.get(c);
      if (!r) return "";
      const v = resPct(r, view.month);
      return `<li><span>${esc(r.nome)}</span><span class="c-${statusOf(v)}">${v == null ? "s/d" : fmt(v) + "%"}</span></li>`;
    }).join("")}</ul>`;
    const pior = m.manancial_critico != null ? ix.resBy.get(m.manancial_critico) : undefined;
    if (pior?.ind?.autonomia_dias != null) {
      h += `<div class="warn">${pior.ind.autonomia_dias === 0 ? "O manancial mais baixo já está abaixo de 5% e segue caindo." : `Manancial mais baixo chega a 5% em ~${fmtInt(pior.ind.autonomia_dias)} dias no ritmo atual.`}</div>`;
    }
  } else {
    h += `<div class="warn" style="color:var(--muted)">Nenhuma captação em açude monitorado pelo SAR. O abastecimento pode vir de poços, rios ou açudes menores.</div>`;
  }
  if (m.decreto) h += `<div class="pp-h">Decreto de emergência</div><dl class="kv">${Object.entries(m.decreto).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`;
  if (m.carro_pipa) h += `<div class="pp-h">Operação Carro-Pipa</div><dl class="kv">${Object.entries(m.carro_pipa).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`;
  if (m.chuva) h += chuvaBloco(m.chuva);
  if (seca) h += `<div class="pp-h">Monitor de Secas · ${esc(seca.mapa)} · ${m.uf}</div>${secaBar(seca)}<div style="font-size:11px;color:var(--muted);margin-top:4px">${secaTxt(seca)}</div>`;
  if (m.mananciais.length) h += spark(ix.months.map((_, i) => munPct(m, i, ix.resBy)), "Volume do manancial mais baixo", ix.months, view.month);
  return h;
}

export function tooltipMun(m: Municipio, view: View, resBy: Map<number, Reservatorio>) {
  const chuva = view.modo === "sit" ? null : m.chuva ? (view.modo === "obs" ? m.chuva.obs_30d : view.modo === "prev" ? m.chuva.prev_15d : m.chuva.prev_7d) : null;
  const txt = view.modo === "sit"
    ? LABEL[munStatus(m, view.month, resBy)]
    : `${MODO_TXT[view.modo]}: ${chuva == null ? "s/d" : fmt(chuva) + " mm"}`;
  return `${esc(m.nome)}/${m.uf} · ${txt}`;
}

export function tooltipRes(r: Reservatorio, month: number) {
  const p = resPct(r, month);
  return `${esc(r.nome)} · ${p == null ? "s/d" : fmt(p) + "%"}`;
}

export function legendaHtml(modo: View["modo"]) {
  if (modo !== "sit") {
    return `<div style="font-weight:600;margin-bottom:2px">${MODO_TXT[modo]}</div>` +
      CHUVA_FAIXAS_HTML() +
      `<div class="row" style="color:var(--muted);font-size:11px">Open-Meteo (ECMWF, GFS e outros)</div>`;
  }
  return `<div class="row"><span class="sq" style="background:${COLOR.crit}"></span>Crítico ≤ 20%</div>
  <div class="row"><span class="sq" style="background:${COLOR.alert}"></span>Alerta 20–40%</div>
  <div class="row"><span class="sq" style="background:${COLOR.ok}"></span>Normal &gt; 40%</div>
  <div class="row"><span class="sq" style="background:${COLOR.nd}"></span>Sem medição recente</div>
  <div class="row"><span class="sq" style="background:none;border:1px solid #7b8a8c"></span>Sem açude monitorado</div>
  <div class="row"><span class="sq" style="background:var(--pisf);height:3px"></span>Transposição (PISF)</div>
  <div class="row" style="color:var(--muted);font-size:11px">Círculos = açudes · áreas = municípios</div>`;
}

function CHUVA_FAIXAS_HTML() {
  const faixas: [number, string, string][] = [
    [0, "#8c510a", "menos de 1 mm"],
    [1, "#d8b365", "1–5 mm"],
    [5, "#f6e8c3", "5–15 mm"],
    [15, "#c7eae5", "15–30 mm"],
    [30, "#5ab4ac", "30–60 mm"],
    [60, "#01665e", "60–120 mm"],
    [120, "#003c30", "mais de 120 mm"],
  ];
  return faixas.map(([, c, l]) => `<div class="row"><span class="sq" style="background:${c}"></span>${l}</div>`).join("");
}
