"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer } from "react-leaflet";
import type { LatLngBounds } from "leaflet";
import type { FeatureCollection } from "geojson";
import "leaflet/dist/leaflet.css";
import CamadasMapa, { type AcoesMapa } from "./CamadasMapa";
import Comparar from "./Comparar";
import { EXEMPLOS, criarContexto, responder } from "@/lib/assistente";
import { baixarAcudes, baixarMunicipios } from "@/lib/csv";
import {
  SECA_COR,
  UF_NAMES,
  apiBase,
  fmt,
  fmtInt,
  munPct,
  munStatus,
  passFilter,
  resPct,
  rotulosMeses,
  showKey,
  statusOf,
  type Reservatorio,
  type ShowKey,
  type Snapshot,
  type Tab,
  type View,
} from "@/lib/modelo";

const SHOW_INICIAL: Record<ShowKey, boolean> = { crit: true, alert: true, ok: true, sm: true };

function tabInicial(): Tab {
  try {
    const t = localStorage.getItem("acude-tab");
    if (t === "mun" || t === "res" || t === "uf" || t === "alr" || t === "ask") return t;
  } catch { /* navegador sem storage */ }
  return "mun";
}

export default function MapaApp() {
  const [dados, setDados] = useState<Snapshot | null>(null);
  const [geoMun, setGeoMun] = useState<FeatureCollection | null>(null);
  const [geoPisf, setGeoPisf] = useState<FeatureCollection | null>(null);
  const [erro, setErro] = useState("");
  const [msg, setMsg] = useState("Lendo a API");
  const [month, setMonth] = useState(11);
  const [uf, setUf] = useState("");
  const [q, setQ] = useState("");
  const [qInput, setQInput] = useState("");
  const [show, setShow] = useState(SHOW_INICIAL);
  const [modo, setModo] = useState<View["modo"]>("sit");
  const [basemap, setBasemap] = useState<View["basemap"]>("sat-lbl");
  const [lyMun, setLyMun] = useState(true);
  const [lyRes, setLyRes] = useState(true);
  const [lyPisf, setLyPisf] = useState(true);
  const [lyDec, setLyDec] = useState(false);
  const [tab, setTab] = useState<Tab>("mun");
  const [bounds, setBounds] = useState<LatLngBounds | null>(null);
  const [playing, setPlaying] = useState(false);
  const [compare, setCompare] = useState<Reservatorio | null>(null);
  const [askLog, setAskLog] = useState<{ q: string; html: string }[]>([]);
  const acoes = useRef<AcoesMapa>({ flyRes: () => {}, flyMun: () => {} });
  const tabsRef = useRef<HTMLDivElement>(null);
  const askCtx = useRef<ReturnType<typeof criarContexto> | null>(null);

  useEffect(() => { setTab(tabInicial()); }, []);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const res = await fetch(`${apiBase()}/v1/dados`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const json = await res.json() as Snapshot;
        if (!vivo) return;
        setDados(json);
        setMsg("Carregando malha municipal…");
        const [mun, pisf] = await Promise.all([
          fetch("/geo/municipios.geojson").then((r) => r.json()) as Promise<FeatureCollection>,
          fetch("/geo/transposicao.geojson").then((r) => r.json()) as Promise<FeatureCollection>,
        ]);
        if (!vivo) return;
        setGeoMun(mun);
        setGeoPisf(pisf);
      } catch {
        if (vivo) setErro("Não encontrei os dados. Suba a API (uvicorn) e confira NEXT_PUBLIC_API_URL.");
      }
    })();
    return () => { vivo = false; };
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qInput.trim()), 200);
    return () => window.clearTimeout(t);
  }, [qInput]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setMonth((m) => {
        if (m >= 11) { setPlaying(false); return 11; }
        return m + 1;
      });
    }, 800);
    return () => window.clearInterval(id);
  }, [playing]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      const el = (e.target as HTMLElement | null)?.closest?.("[data-cmp]") as HTMLElement | null;
      if (!el || !dados) return;
      const r = dados.reservatorios.find((x) => String(x.codigo) === el.dataset.cmp);
      if (r) setCompare(r);
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [dados]);

  const ix = useMemo(() => {
    const resBy = new Map<number, Reservatorio>();
    const munBy = new Map<string, (Snapshot["municipios"][number])>();
    if (dados) {
      for (const r of dados.reservatorios) resBy.set(r.codigo, r);
      for (const m of dados.municipios) munBy.set(m.cod, m);
    }
    return { resBy, munBy, months: dados ? rotulosMeses(dados.meses) : [] };
  }, [dados]);

  // Memorizado: mover o mapa muda só `bounds`, e não deve redesenhar as camadas (fechava os popups).
  const view: View = useMemo(
    () => ({ month, uf, q, show, modo, basemap, lyMun, lyRes, lyPisf, lyDec }),
    [month, uf, q, show, modo, basemap, lyMun, lyRes, lyPisf, lyDec],
  );

  if (!dados || !geoMun || !geoPisf) {
    return (
      <div className="map-app">
        <div className="loading"><div><b>{erro ? "Dados não encontrados" : "Carregando dados…"}</b><span>{erro || msg}</span></div></div>
      </div>
    );
  }

  const months = ix.months;
  const g = new Date(dados.gerado_em);
  const velho = (Date.now() - g.getTime()) / 36e5 > 36;
  const src = `ANA/SAR · IBGE · atualizado ${g.toLocaleDateString("pt-BR")} ${g.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}${velho ? " ⚠ desatualizado" : ""}`;
  const ms = dados.municipios.filter((m) => !uf || m.uf === uf);
  const rs = dados.reservatorios.filter((r) => !uf || r.uf === uf);
  const crit = ms.filter((m) => munStatus(m, month, ix.resBy) === "crit");
  let cap = 0, vol = 0;
  for (const r of rs) {
    const p = resPct(r, month);
    if (r.sistema === "ne" && r.cap && p != null) { cap += r.cap; vol += (r.cap * p) / 100; }
  }
  const vis = bounds ? dados.municipios.filter((m) => m.centro && passFilter(m, uf, q) && bounds.contains(m.centro)) : [];
  const cnt = { crit: 0, alert: 0, ok: 0, sm: 0 };
  vis.forEach((m) => { cnt[showKey(munStatus(m, month, ix.resBy))] += 1; });

  function escolherTab(t: Tab) {
    setTab(t);
    try { localStorage.setItem("acude-tab", t); } catch { /* ignora */ }
  }

  function perguntar(texto: string) {
    const pergunta = texto.trim();
    if (!pergunta) return;
    if (!askCtx.current || askCtx.current.month !== month) askCtx.current = criarContexto(dados!, month, ix.resBy, ix.munBy);
    else askCtx.current.month = month;
    let html: string;
    try { html = responder(pergunta, askCtx.current); }
    catch { html = "<p>Não consegui responder essa. Tente reformular citando um município, açude ou estado.</p>"; }
    setAskLog((log) => [...log, { q: pergunta, html }]);
  }

  const ufs = [...new Set(dados.municipios.map((m) => m.uf))].sort();
  const comMed = dados.reservatorios.filter((r) => r.ind).length;
  const noMapa = dados.reservatorios.filter((r) => r.lat != null).length;

  let lista: { key: string; st: string; title: string; meta: string; p: number | null; sub: string; go: () => void }[] = [];
  if (tab === "mun") {
    lista = vis.filter((m) => show[showKey(munStatus(m, month, ix.resBy))]).map((m) => ({
      key: m.cod,
      st: munStatus(m, month, ix.resBy),
      title: m.nome,
      meta: `${m.uf} · ${fmtInt(m.pop)} hab.${m.manancial_critico != null && ix.resBy.get(m.manancial_critico) ? " · " + ix.resBy.get(m.manancial_critico)!.nome : ""}`,
      p: munPct(m, month, ix.resBy),
      sub: m.pop ? `${fmtInt(m.pop / 1000)} mil` : "",
      go: () => acoes.current.flyMun(m.cod),
    }));
  } else if (tab === "res") {
    lista = dados.reservatorios.filter((r) => passFilter(r, uf, q) && r.lat != null && r.lng != null && bounds?.contains([r.lat, r.lng]) && show[showKey(statusOf(resPct(r, month)))]).map((r) => ({
      key: String(r.codigo),
      st: statusOf(resPct(r, month)),
      title: r.nome,
      meta: `${r.municipio || ""}/${r.uf} · ${fmt(r.cap)} hm³`,
      p: resPct(r, month),
      sub: r.ind?.autonomia_dias != null && r.ind.autonomia_dias < 365 ? (r.ind.autonomia_dias === 0 ? "< 5%" : `~${r.ind.autonomia_dias} dias`) : "",
      go: () => acoes.current.flyRes(r),
    }));
  }
  lista.sort((a, b) => (a.p ?? 999) - (b.p ?? 999));

  const alertas = dados.alertas.filter((a) => !uf || ix.resBy.get(a.codigo)?.uf === uf);
  const estados = Object.entries(dados.estados).sort((a, b) => (a[1].equivalente_pct ?? 999) - (b[1].equivalente_pct ?? 999));

  return (
    <div className="map-app">
      <aside>
        <header>
          <svg width="30" height="30" viewBox="0 0 28 28" aria-hidden="true" style={{ flex: "none", marginTop: 2 }}><circle cx="14" cy="14" r="13" fill="none" stroke="#4fc3d9" strokeWidth="2" /><path d="M4 16c3-2 5-2 8 0s5 2 8 0 4-2 4-2v6a10 10 0 0 1-20 0z" fill="#4fc3d9" opacity=".85" /></svg>
          <div className="grow">
            <h1>Açude Vivo</h1>
            <div className="sub">Segurança hídrica do Nordeste</div>
            <div className="src"><span className="dot-live" /><span>{src}</span></div>
          </div>
          <button className="iconbtn" aria-label="Ver alertas" title="Alertas" onClick={() => { escolherTab("alr"); tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></svg>
            {dados.alertas.length > 0 && <span className="badge">{dados.alertas.length}</span>}
          </button>
        </header>
        <div className="scroll">
          <div className="section">
            <div className="label"><span>Resumo <span>· {uf ? UF_NAMES[uf] : "Nordeste"}</span></span><b>{months[month]}</b></div>
            <div className="kpis">
              <div className="kpi hl"><div className="n c-crit">{fmtInt(crit.reduce((s, m) => s + (m.pop || 0), 0))}</div><div className="t">pessoas em municípios com manancial crítico</div></div>
              <div className="kpi"><div className="n">{fmtInt(crit.length)}</div><div className="t">municípios com manancial crítico (≤ 20%)</div></div>
              <div className="kpi"><div className="n">{fmtInt(rs.filter((r) => { const p = resPct(r, month); return p != null && p < 10; }).length)}</div><div className="t">açudes abaixo de 10% do volume</div></div>
              <div className="kpi"><div className="n">{cap ? `${fmt((100 * vol) / cap)}%` : "—"}</div><div className="t">reservatório equivalente (volume total ÷ capacidade)</div></div>
            </div>
          </div>
          <div className="section">
            <div className="label">Municípios na área visível <b>{vis.length}</b></div>
            <div className="stats">
              {([["crit", "Crítico", cnt.crit], ["alert", "Alerta", cnt.alert], ["ok", "Normal", cnt.ok], ["sm", "Sem dado", cnt.sm]] as const).map(([k, nome, n]) => (
                <button key={k} className="stat" aria-pressed={show[k]} onClick={() => setShow((s) => ({ ...s, [k]: !s[k] }))}>
                  <div className={`n c-${k === "sm" ? "nd" : k}`}>{n}</div>
                  <div className="t"><span className={`sw bg-${k === "sm" ? "nd" : k}`} />{nome}</div>
                </button>
              ))}
            </div>
          </div>
          <div className="section">
            <div className="controls">
              <select aria-label="Filtrar por estado" value={uf} onChange={(e) => setUf(e.target.value)}>
                <option value="">Todo o Nordeste</option>
                {ufs.map((u) => <option key={u} value={u}>{UF_NAMES[u]}</option>)}
              </select>
              <select aria-label="Mapa base" value={basemap} onChange={(e) => setBasemap(e.target.value as View["basemap"])}>
                <option value="sat-lbl">Satélite + rótulos</option>
                <option value="sat">Satélite</option>
                <option value="topo">Topográfico</option>
              </select>
              <select aria-label="Colorir municípios por" value={modo} style={{ gridColumn: "1 / -1" }} onChange={(e) => {
                const m = e.target.value as View["modo"];
                setModo(m);
                if (m !== "sit") setLyMun(true);
              }}>
                <option value="sit">Colorir municípios por: situação do açude</option>
                <option value="obs">Colorir municípios por: chuva nos últimos 30 dias</option>
                <option value="prev">Colorir municípios por: previsão de chuva (15 dias)</option>
                <option value="prev7">Colorir municípios por: previsão de chuva (7 dias)</option>
              </select>
              <input type="search" placeholder="Buscar município ou açude…" aria-label="Buscar" value={qInput} onChange={(e) => setQInput(e.target.value)} />
            </div>
            <div className="layers">
              <label className="chip"><input type="checkbox" checked={lyMun} onChange={(e) => setLyMun(e.target.checked)} />Municípios</label>
              <label className="chip"><input type="checkbox" checked={lyRes} onChange={(e) => setLyRes(e.target.checked)} />Açudes</label>
              <label className="chip"><input type="checkbox" checked={lyPisf} onChange={(e) => setLyPisf(e.target.checked)} /><span className="sw" style={{ background: "var(--pisf)", borderRadius: 2, height: 3, width: 12 }} />Transposição</label>
              <label className="chip"><input type="checkbox" checked={lyDec} onChange={(e) => setLyDec(e.target.checked)} /><span className="sw" style={{ border: "2px dashed var(--dec)", background: "none" }} />Decretos / carro-pipa</label>
            </div>
          </div>
          <div className="section">
            <div className="label">Linha do tempo <b>{month === 11 ? "última medição" : "fim do mês"}</b></div>
            <div className="slider-row">
              <button className="btn play" aria-label="Animar meses" onClick={() => {
                if (playing) { setPlaying(false); return; }
                if (month === 11) setMonth(0);
                setPlaying(true);
              }}>{playing ? "❚❚" : "▶"}</button>
              <input type="range" min={0} max={11} value={month} aria-label="Mês" onChange={(e) => { setPlaying(false); setMonth(+e.target.value); }} />
              <span className="month">{months[month]}</span>
            </div>
          </div>
          <div className="tabs" role="tablist" ref={tabsRef}>
            {([["mun", "Municípios"], ["res", "Açudes"], ["uf", "Estados"], ["alr", "Alertas"], ["ask", "Perguntar"]] as const).map(([id, nome]) => (
              <button key={id} className="tab" role="tab" aria-selected={tab === id} onClick={() => escolherTab(id)}>{nome}</button>
            ))}
          </div>
          {tab === "mun" || tab === "res" ? (
            <ul className="list">
              {lista.length === 0 && <li className="more">Nada na área visível com esses filtros. Afaste o zoom ou limpe a busca.</li>}
              {lista.slice(0, 250).map((it) => (
                <li key={it.key} className="row" tabIndex={0} onClick={it.go} onKeyDown={(e) => { if (e.key === "Enter") it.go(); }}>
                  <span className={`sw bg-${it.st}`} />
                  <div style={{ minWidth: 0 }}><div className="li-name">{it.title}</div><div className="li-meta">{it.meta}</div></div>
                  <span className={`li-val c-${it.st}`}>{it.p == null ? "s/d" : `${fmt(it.p, 0)}%`}<small>{it.sub}</small></span>
                </li>
              ))}
              {lista.length > 250 && <li className="more">Mostrando os 250 mais críticos de {lista.length}. Aproxime o mapa ou filtre por estado.</li>}
            </ul>
          ) : null}
          {tab === "uf" && (
            <div className="uf-wrap">
              <table className="uf">
                <thead><tr><th>UF</th><th title="Reservatório equivalente">Equiv.</th><th title="Açudes críticos">Açudes ≤20%</th><th title="Municípios com manancial crítico">Mun. crít.</th><th>Pop. crítica</th><th title="Chuva média prevista nos próximos 15 dias">Chuva 15d</th><th>Seca</th></tr></thead>
                <tbody>
                  {estados.map(([u, e]) => (
                    <tr key={u} onClick={() => setUf(u)}>
                      <td><b>{u}</b></td>
                      <td className={`c-${statusOf(e.equivalente_pct)}`}>{fmt(e.equivalente_pct)}%</td>
                      <td>{e.reservatorios.crit}</td>
                      <td>{e.municipios.crit}</td>
                      <td>{fmtInt(e.pop_critica)}</td>
                      <td style={{ color: "var(--accent)" }}>{e.chuva ? `${fmt(e.chuva.prev_15d, 0)} mm` : "—"}</td>
                      <td>{e.seca ? <span className="seca-bar">{["S0", "S1", "S2", "S3", "S4"].map((k) => e.seca!.pct[k] ? <i key={k} style={{ width: `${e.seca!.pct[k]}%`, background: SECA_COR[k] }} /> : null)}</span> : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="note" style={{ padding: "8px 4px" }}>
                Equivalente: soma dos volumes ÷ soma das capacidades dos açudes do SAR no estado (sem os reservatórios do setor elétrico). Seca: área do estado por categoria no último Monitor de Secas (S0 amarelo → S4 vinho).
                {uf && dados.estados[uf]?.seca && <> <a href={dados.estados[uf].seca!.imagem} target="_blank" rel="noopener">Ver mapa do Monitor de Secas ({dados.estados[uf].seca!.mapa})</a></>}
              </p>
            </div>
          )}
          {tab === "alr" && (
            alertas.length ? alertas.map((a) => (
              <div key={`${a.tipo}-${a.codigo}-${a.texto}`} className="alert-item" tabIndex={0} onClick={() => { const r = ix.resBy.get(a.codigo); if (r) acoes.current.flyRes(r); }} onKeyDown={(e) => { if (e.key === "Enter") { const r = ix.resBy.get(a.codigo); if (r) acoes.current.flyRes(r); } }}>
                <span className={`sw bg-${a.nivel}`} /><div>{a.texto}</div>
              </div>
            )) : <p className="more" style={{ padding: "16px 18px" }}>Nenhum alerta{uf ? ` em ${UF_NAMES[uf]}` : ""}. Os alertas aparecem quando um açude cai abaixo de 20% ou 10% nos últimos 30 dias, ou quando um açude que abastece cidades chega a 5% em até 120 dias no ritmo atual.</p>
          )}
          {tab === "ask" && (
            <div className="ask" onClick={(e) => {
              const el = (e.target as HTMLElement).closest("[data-ask-q],[data-ask-mun],[data-ask-res]") as HTMLElement | null;
              if (!el) return;
              e.preventDefault();
              if (el.dataset.askQ) perguntar(el.dataset.askQ);
              else if (el.dataset.askMun) acoes.current.flyMun(el.dataset.askMun);
              else if (el.dataset.askRes) { const r = ix.resBy.get(Number(el.dataset.askRes)); if (r) acoes.current.flyRes(r); }
            }}>
              <p className="ask-intro">Pergunte em português. As respostas vêm só dos dados do app (ANA, IBGE, Monitor de Secas e previsão de chuva), sempre com a fonte. Se a informação não estiver nos dados, o assistente avisa em vez de inventar.</p>
              <div className="ask-chips">{EXEMPLOS.map((ex) => <button key={ex} className="chip" type="button" data-ask-q={ex}>{ex}</button>)}</div>
              <div aria-live="polite">
                {askLog.map((h, i) => (
                  <div key={i}>
                    <div className="ask-q">{h.q}</div>
                    <div className="ask-a" dangerouslySetInnerHTML={{ __html: h.html }} />
                  </div>
                ))}
              </div>
              <form className="ask-form" onSubmit={(e) => { e.preventDefault(); const input = e.currentTarget.elements.namedItem("q") as HTMLInputElement; perguntar(input.value); input.value = ""; }}>
                <input name="q" type="search" placeholder="Ex.: Como está o açude Castanhão?" aria-label="Sua pergunta" autoComplete="off" />
                <button className="btn primary" type="submit">Perguntar</button>
              </form>
            </div>
          )}
          <div className="note">
            {fmtInt(dados.reservatorios.length)} açudes do SAR/ANA ({comMed} com medição, {noMapa} no mapa) e {fmtInt(dados.municipios.length)} municípios. Situação do município = açude monitorado mais baixo entre os que o abastecem (Atlas Águas/ANA). Crítico ≤ 20% · Alerta 20–40% · Normal &gt; 40%. <a href="/sobre">Metodologia e limitações</a>.
          </div>
        </div>
        <footer>
          <button className="btn" type="button" onClick={() => baixarMunicipios(dados, uf, q, month, ix.resBy)}>⬇ Municípios (CSV)</button>
          <button className="btn" type="button" onClick={() => baixarAcudes(dados, uf, q)}>⬇ Açudes (CSV)</button>
          <a className="btn primary" href={uf ? `/relatorio?uf=${uf}` : "/relatorio"} target="_blank" rel="noopener">Relatório</a>
          <a className="btn" href="/sobre" target="_blank" rel="noopener">Sobre os dados</a>
        </footer>
      </aside>
      <div className="mapa">
        <MapContainer preferCanvas center={[-8.4, -40.5]} zoom={6} zoomControl style={{ height: "100%", width: "100%", background: "#0a0f10" }}>
          <CamadasMapa dados={dados} ix={ix} geoMun={geoMun} geoPisf={geoPisf} view={view} acoes={acoes} onBounds={setBounds} />
        </MapContainer>
      </div>
      <Comparar r={compare} onClose={() => setCompare(null)} />
    </div>
  );
}
