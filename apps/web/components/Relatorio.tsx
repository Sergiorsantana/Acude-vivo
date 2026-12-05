"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  UF_NAMES,
  apiBase,
  fmt,
  fmtDate,
  fmtInt,
  statusOf,
  type Snapshot,
} from "@/lib/modelo";

export default function Relatorio() {
  const params = useSearchParams();
  const [dados, setDados] = useState<Snapshot | null>(null);
  const [erro, setErro] = useState("");
  const [uf, setUf] = useState(params.get("uf") || "");

  useEffect(() => {
    fetch(`${apiBase()}/v1/dados`, { cache: "no-store" })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((d: Snapshot) => setDados(d))
      .catch(() => setErro("Não encontrei os dados. A API precisa estar no ar."));
  }, []);

  useEffect(() => {
    const url = uf ? `?uf=${uf}` : window.location.pathname;
    window.history.replaceState(null, "", url);
  }, [uf]);

  const modelo = useMemo(() => {
    if (!dados) return null;
    const nome = uf ? UF_NAMES[uf] : "Região Nordeste";
    const porCodigo = new Map(dados.reservatorios.map((r) => [r.codigo, r]));
    const ms = dados.municipios.filter((m) => !uf || m.uf === uf);
    const rs = dados.reservatorios.filter((r) => (!uf || r.uf === uf) && r.ind);
    const crit = ms.filter((m) => m.status === "crit").sort((a, b) => (b.pop || 0) - (a.pop || 0));
    const alerta = ms.filter((m) => m.status === "alert");
    const popCrit = crit.reduce((s, m) => s + (m.pop || 0), 0);
    const popAlert = alerta.reduce((s, m) => s + (m.pop || 0), 0);
    let cap = 0, vol = 0;
    rs.forEach((r) => { if (r.sistema === "ne" && r.cap && r.ind?.vol != null) { cap += r.cap; vol += r.ind.vol; } });
    const eq = cap ? (100 * vol) / cap : null;
    const abaixo10 = rs.filter((r) => (r.ind?.pct || 0) < 10 && r.ind);
    const autonomia = rs.filter((r) => r.ind?.autonomia_dias != null && r.ind.autonomia_dias <= 180 && r.municipios.length).sort((a, b) => (a.ind!.autonomia_dias || 0) - (b.ind!.autonomia_dias || 0));
    const piores = [...rs].filter((r) => r.ind && !r.ind.atrasado).sort((a, b) => (a.ind!.pct || 0) - (b.ind!.pct || 0)).slice(0, 25);
    const maiores = [...rs].filter((r) => r.cap).sort((a, b) => (b.cap || 0) - (a.cap || 0)).slice(0, 15);
    const al = dados.alertas.filter((a) => !uf || porCodigo.get(a.codigo)?.uf === uf);
    const yoy = rs.filter((r) => r.sistema === "ne" && r.cap && r.ind?.ano_anterior != null);
    let capY = 0, volY = 0;
    yoy.forEach((r) => { capY += r.cap || 0; volY += ((r.cap || 0) * (r.ind!.ano_anterior || 0)) / 100; });
    const eqY = capY ? (100 * volY) / capY : null;
    const estados = Object.entries(dados.estados).filter(([u]) => !uf || u === uf);
    const ano = new Date().getFullYear();
    return { nome, porCodigo, crit, alerta, popCrit, popAlert, rs, cap, vol, eq, abaixo10, autonomia, piores, maiores, al, eqY, estados, ano, g: new Date(dados.gerado_em), fontes: dados.fontes, municipios: dados.municipios };
  }, [dados, uf]);

  return (
    <div className="relatorio">
      <div className="toolbar">
        <label>Abrangência{" "}
          <select value={uf} aria-label="Abrangência" onChange={(e) => setUf(e.target.value)}>
            <option value="">Todo o Nordeste</option>
            {Object.entries(UF_NAMES).map(([u, n]) => <option key={u} value={u}>{n}</option>)}
          </select>
        </label>
        <button className="primary" type="button" onClick={() => window.print()}>Imprimir / salvar em PDF</button>
      </div>
      <main className="page">
        {erro && <p className="empty">{erro}</p>}
        {!erro && !modelo && <p className="empty">Carregando dados…</p>}
        {modelo && (
          <>
            <div className="head">
              <div><div className="eyebrow">Relatório de situação hídrica</div><h1>{modelo.nome}</h1></div>
              <div className="meta">Dados de {modelo.g.toLocaleDateString("pt-BR")}<br />Gerado em {new Date().toLocaleDateString("pt-BR")}<br />Açude Vivo</div>
            </div>
            <div className="kpis">
              <div className="kpi hl"><div className="n crit">{fmtInt(modelo.popCrit)}</div><div className="t">pessoas em municípios com manancial crítico</div></div>
              <div className="kpi"><div className="n">{fmtInt(modelo.crit.length)}</div><div className="t">municípios com manancial ≤ 20%</div></div>
              <div className="kpi"><div className="n">{fmtInt(modelo.abaixo10.length)}</div><div className="t">açudes abaixo de 10%</div></div>
              <div className="kpi"><div className="n">{fmt(modelo.eq)}%</div><div className="t">reservatório equivalente{modelo.eqY != null ? ` (há 1 ano: ${fmt(modelo.eqY)}%)` : ""}</div></div>
            </div>
            <p className="lead">
              {modelo.nome} tem {fmtInt(modelo.rs.length)} açudes com medição no SAR/ANA, somando {fmt(modelo.vol, 0)} hm³ armazenados de {fmt(modelo.cap, 0)} hm³ de capacidade.{" "}
              {fmtInt(modelo.crit.length)} municípios ({fmtInt(modelo.popCrit)} habitantes) dependem de pelo menos um açude monitorado em situação crítica e outros {fmtInt(modelo.alerta.length)} ({fmtInt(modelo.popAlert)} hab.) estão em alerta.
              {modelo.autonomia.length ? ` ${modelo.autonomia.length} açude(s) que abastecem cidades podem chegar a 5% em até 180 dias se o ritmo atual de queda continuar.` : ""}
            </p>
            {(modelo.estados.length > 1 || modelo.estados[0]?.[1].seca) && (
              <>
                <h2>Situação por estado</h2>
                <div className="tablewrap"><table><thead><tr><th>Estado</th><th>Equivalente</th><th>Açudes ≤ 20%</th><th>Municípios críticos</th><th>Pop. crítica</th><th>Área em seca</th><th>Monitor de Secas</th></tr></thead>
                  <tbody>
                    {modelo.estados.map(([u, e]) => {
                      const tot = e.seca ? Object.values(e.seca.pct).reduce((a, b) => a + b, 0) : null;
                      return <tr key={u}><td>{UF_NAMES[u]}</td><td className={`num ${statusOf(e.equivalente_pct)}`}>{fmt(e.equivalente_pct)}%</td><td className="num">{e.reservatorios.crit}</td><td className="num">{e.municipios.crit}</td><td className="num">{fmtInt(e.pop_critica)}</td><td className="num">{tot == null ? "—" : `${fmt(tot)}%`}</td><td>{e.seca ? e.seca.mapa : "—"}</td></tr>;
                    })}
                  </tbody></table></div>
              </>
            )}
            <h2>Municípios com manancial crítico ({modelo.crit.length})</h2>
            {modelo.crit.length ? (
              <>
                <div className="tablewrap"><table><thead><tr><th>Município</th>{!uf && <th>UF</th>}<th>População</th><th className="l">Manancial mais baixo</th><th>Volume</th><th>Autonomia</th><th className="l">Outros</th></tr></thead>
                  <tbody>
                    {modelo.crit.slice(0, 80).map((m) => {
                      const r = m.manancial_critico != null ? modelo.porCodigo.get(m.manancial_critico) : undefined;
                      const outros = [m.pisf ? (m.pisf <= modelo.ano ? "Transposição" : `Transposição em ${m.pisf}`) : "", m.decreto ? "Decreto" : "", m.carro_pipa ? "Carro-pipa" : ""].filter(Boolean).join(", ");
                      return <tr key={m.cod}><td>{m.nome}</td>{!uf && <td>{m.uf}</td>}<td className="num">{fmtInt(m.pop)}</td><td className="l">{r?.nome}</td><td className="num crit">{fmt(m.pct)}%</td><td className="num">{r?.ind?.autonomia_dias == null ? "—" : r.ind.autonomia_dias === 0 ? "< 5%" : `~${fmtInt(r.ind.autonomia_dias)} d`}</td><td className="l">{outros}</td></tr>;
                    })}
                  </tbody></table></div>
                {modelo.crit.length > 80 && <p className="empty">Lista limitada aos 80 mais populosos. A lista completa está no CSV do app.</p>}
              </>
            ) : <p className="empty">Nenhum município com manancial monitorado em situação crítica.</p>}
            {modelo.autonomia.length > 0 && (
              <>
                <h2>Açudes que podem chegar a 5% em até 180 dias</h2>
                <div className="tablewrap"><table><thead><tr><th>Açude</th><th>UF</th><th>Volume</th><th>Ritmo</th><th>Dias até 5%</th><th>Municípios</th><th>População abastecida</th></tr></thead>
                  <tbody>
                    {modelo.autonomia.map((r) => {
                      const pop = r.municipios.reduce((s, c) => s + (modelo.municipios.find((m) => m.cod === c)?.pop || 0), 0);
                      return <tr key={r.codigo}><td>{r.nome}</td><td>{r.uf}</td><td className={`num ${statusOf(r.ind?.pct)}`}>{fmt(r.ind?.pct)}%</td><td className="num">{fmt((r.ind?.tendencia_pp_dia || 0) * 30, 2)} p.p./mês</td><td className="num">{r.ind?.autonomia_dias === 0 ? "já < 5%" : `~${fmtInt(r.ind?.autonomia_dias)}`}</td><td className="num">{r.municipios.length}</td><td className="num">{fmtInt(pop)}</td></tr>;
                    })}
                  </tbody></table></div>
              </>
            )}
            <h2>Açudes mais baixos</h2>
            <div className="tablewrap"><table><thead><tr><th>Açude</th><th>UF</th><th>Capacidade (hm³)</th><th>Volume</th><th>Há 1 ano</th><th>Previsão 90 d</th><th>Chuva 30 d</th><th>Medição</th></tr></thead>
              <tbody>
                {modelo.piores.map((r) => <tr key={r.codigo}><td>{r.nome}</td><td>{r.uf}</td><td className="num">{fmt(r.cap)}</td><td className={`num ${statusOf(r.ind?.pct)}`}>{fmt(r.ind?.pct)}%</td><td className="num">{fmt(r.ind?.ano_anterior)}%</td><td className="num">{fmt(r.ind?.previsao?.["90"], 0)}%</td><td className="num">{r.chuva_30d == null ? "—" : `${fmt(r.chuva_30d, 0)} mm`}</td><td className="num">{fmtDate(r.ind?.data)}</td></tr>)}
              </tbody></table></div>
            <h2>Maiores reservatórios</h2>
            <div className="tablewrap"><table><thead><tr><th>Açude</th><th>UF</th><th>Capacidade (hm³)</th><th>Volume</th><th>Em 30 dias</th><th>Há 1 ano</th><th>Medição</th></tr></thead>
              <tbody>
                {modelo.maiores.map((r) => {
                  const d = r.ind?.ha_30_dias != null && r.ind.pct != null ? r.ind.pct - r.ind.ha_30_dias : null;
                  return <tr key={r.codigo}><td>{r.nome}{r.sistema === "sin" ? " *" : ""}</td><td>{r.uf}</td><td className="num">{fmt(r.cap, 0)}</td><td className={`num ${statusOf(r.ind?.pct)}`}>{fmt(r.ind?.pct)}%</td><td className="num">{d == null ? "—" : `${d >= 0 ? "+" : ""}${fmt(d)} p.p.`}</td><td className="num">{fmt(r.ind?.ano_anterior)}%</td><td className="num">{fmtDate(r.ind?.data)}</td></tr>;
                })}
              </tbody></table></div>
            <p className="empty" style={{ fontSize: "10.5px" }}>* Reservatórios do setor elétrico: percentual do volume útil.</p>
            {modelo.al.length > 0 && <><h2>Alertas</h2><ul>{modelo.al.map((a) => <li key={`${a.tipo}-${a.codigo}`}>{a.texto}</li>)}</ul></>}
            <div className="foot">
              <b>Fontes:</b> {Object.values(modelo.fontes).filter(Boolean).join("; ")}.<br />
              <b>Método:</b> situação do município = açude monitorado mais baixo entre os que o abastecem segundo o Atlas Águas (ANA). Crítico ≤ 20%, alerta 20–40%, normal &gt; 40%. Previsão e autonomia são extrapolações lineares do ritmo dos últimos 60 dias e não consideram chuvas futuras nem mudanças de operação. Municípios abastecidos só por poços, rios ou açudes fora do SAR aparecem como &quot;sem açude monitorado&quot;.
            </div>
          </>
        )}
      </main>
    </div>
  );
}
