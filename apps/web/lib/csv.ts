import {
  LABEL,
  type Municipio,
  type Reservatorio,
  type Snapshot,
  fmtDate,
  munPct,
  munStatus,
  passFilter,
} from "./modelo";

function dec(v: number | null | undefined) {
  return v == null ? "" : String(Math.round(v * 100) / 100).replace(".", ",");
}

function downloadCSV(nome: string, linhas: (string | number | null | undefined)[][]) {
  const csv = "\uFEFF" + linhas.map((l) => l.map((v) => {
    const s = v == null ? "" : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function baixarMunicipios(dados: Snapshot, uf: string, q: string, month: number, resBy: Map<number, Reservatorio>) {
  const rows: (string | number | null | undefined)[][] = [["cod_ibge", "municipio", "uf", "populacao_2022", "situacao", "volume_manancial_mais_baixo_pct", "manancial_mais_baixo", "mananciais_monitorados", "transposicao_ano_beneficio", "decreto", "carro_pipa"]];
  dados.municipios.filter((m) => passFilter(m, uf, q)).forEach((m: Municipio) => rows.push([
    m.cod, m.nome, m.uf, m.pop, LABEL[munStatus(m, month, resBy)], dec(munPct(m, month, resBy)),
    (m.manancial_critico != null ? resBy.get(m.manancial_critico)?.nome : "") || "",
    m.mananciais.map((c) => resBy.get(c)?.nome).filter(Boolean).join(" | "),
    m.pisf ?? "", m.decreto ? "sim" : "", m.carro_pipa ? "sim" : "",
  ]));
  downloadCSV(`municipios_${uf || "NE"}_${dados.gerado_em.slice(0, 10)}.csv`, rows);
}

export function baixarAcudes(dados: Snapshot, uf: string, q: string) {
  const rows: (string | number | null | undefined)[][] = [["codigo_sar", "acude", "uf", "municipio", "capacidade_hm3", "volume_pct", "volume_hm3", "data_medicao", "situacao", "variacao_30d_pp", "volume_1_ano_atras_pct", "tendencia_pp_mes", "previsao_30d_pct", "previsao_90d_pct", "autonomia_dias_ate_5pct", "chuva_30d_mm", "chuva_prevista_15d_mm", "municipios_abastecidos", "latitude", "longitude"]];
  dados.reservatorios.filter((r) => passFilter(r, uf, q)).forEach((r) => {
    const i = r.ind;
    rows.push([
      r.codigo, r.nome, r.uf, r.municipio || "", dec(r.cap), dec(i?.pct), dec(i?.vol), fmtDate(i?.data), LABEL[r.status],
      dec(i?.pct != null && i.ha_30_dias != null ? i.pct - i.ha_30_dias : null),
      dec(i?.ano_anterior), dec(i?.tendencia_pp_dia != null ? i.tendencia_pp_dia * 30 : null),
      dec(i?.previsao?.["30"]), dec(i?.previsao?.["90"]), i?.autonomia_dias ?? "",
      dec(r.chuva_30d), dec(r.chuva_prev_15d), r.municipios.length, r.lat ?? "", r.lng ?? "",
    ]);
  });
  downloadCSV(`acudes_${uf || "NE"}_${dados.gerado_em.slice(0, 10)}.csv`, rows);
}
