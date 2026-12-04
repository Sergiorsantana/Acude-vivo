export const UF_NAMES: Record<string, string> = {
  AL: "Alagoas",
  BA: "Bahia",
  CE: "Ceará",
  MA: "Maranhão",
  PB: "Paraíba",
  PE: "Pernambuco",
  PI: "Piauí",
  RN: "Rio Grande do Norte",
  SE: "Sergipe",
};

export const COLOR = {
  crit: "#ef4444",
  alert: "#f59e0b",
  ok: "#22c55e",
  nd: "#7b8a8c",
  sm: "#3b4a4d",
} as const;

export const LABEL: Record<Status, string> = {
  crit: "Crítico",
  alert: "Alerta",
  ok: "Normal",
  nd: "Sem medição",
  sm: "Sem açude monitorado",
};

export const MES_ABR = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export const SECA_COR: Record<string, string> = {
  S0: "#ffff00",
  S1: "#fcd37f",
  S2: "#ffaa00",
  S3: "#e60000",
  S4: "#730000",
};

export const CHUVA_FAIXAS: [number, string, string][] = [
  [0, "#8c510a", "menos de 1 mm"],
  [1, "#d8b365", "1–5 mm"],
  [5, "#f6e8c3", "5–15 mm"],
  [15, "#c7eae5", "15–30 mm"],
  [30, "#5ab4ac", "30–60 mm"],
  [60, "#01665e", "60–120 mm"],
  [120, "#003c30", "mais de 120 mm"],
];

export type Status = "crit" | "alert" | "ok" | "nd" | "sm";
export type Modo = "sit" | "obs" | "prev" | "prev7";
export type Tab = "mun" | "res" | "uf" | "alr" | "ask";
export type ShowKey = "crit" | "alert" | "ok" | "sm";

export interface Indicadores {
  pct: number | null;
  vol: number | null;
  cota: number | null;
  data: string | null;
  tendencia_pp_dia: number | null;
  previsao: Record<string, number | null>;
  autonomia_dias: number | null;
  ano_anterior: number | null;
  ha_30_dias: number | null;
  mensal: (number | null)[];
  atrasado: boolean;
}

export interface Reservatorio {
  codigo: number;
  nome: string;
  uf: string;
  municipio: string | null;
  sistema: string;
  lat: number | null;
  lng: number | null;
  fonte_local: string | null;
  cap: number | null;
  status: Status;
  ind: Indicadores | null;
  chuva_30d: number | null;
  chuva_prev_15d: number | null;
  municipios: string[];
}

export interface Chuva {
  obs_30d: number | null;
  obs_7d: number | null;
  prev_7d: number | null;
  prev_15d: number | null;
  prev_dias: [string, number, number | null][];
  dias_com_chuva_prev: number;
}

export interface Municipio {
  cod: string;
  nome: string;
  uf: string;
  pop: number | null;
  centro: [number, number] | null;
  mananciais: number[];
  pct: number | null;
  manancial_critico: number | null;
  status: Status;
  pisf: number | null;
  decreto: Record<string, string> | null;
  carro_pipa: Record<string, string> | null;
  chuva: Chuva | null;
}

export interface Seca {
  mapa: string;
  imagem: string;
  pct: Record<string, number>;
}

export interface Estado {
  equivalente_pct: number | null;
  cap_hm3: number | null;
  vol_hm3: number | null;
  reservatorios: Record<string, number>;
  municipios: Record<string, number>;
  pop_critica: number;
  pop_alerta: number;
  seca: Seca | null;
  chuva: { prev_15d: number | null; prev_7d: number | null; obs_30d: number | null } | null;
}

export interface Alerta {
  tipo: string;
  codigo: number;
  nivel: string;
  texto: string;
}

export interface Snapshot {
  gerado_em: string;
  meses: string[];
  fontes: Record<string, string | null>;
  reservatorios: Reservatorio[];
  municipios: Municipio[];
  estados: Record<string, Estado>;
  alertas: Alerta[];
}

export type Basemap = "sat-lbl" | "sat" | "topo";

export interface View {
  month: number;
  uf: string;
  q: string;
  show: Record<ShowKey, boolean>;
  modo: Modo;
  basemap: Basemap;
  lyMun: boolean;
  lyRes: boolean;
  lyPisf: boolean;
  lyDec: boolean;
}

export const MODO_TXT: Record<Exclude<Modo, "sit">, string> = {
  obs: "Chuva nos últimos 30 dias",
  prev: "Previsão de chuva · 15 dias",
  prev7: "Previsão de chuva · 7 dias",
};

export function apiBase() {
  return (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
}

export function norm(s: string | null | undefined) {
  return (s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function esc(s: unknown) {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] || c);
}

export function fmt(n: number | null | undefined, d = 1) {
  return n == null || Number.isNaN(n) ? "—" : n.toLocaleString("pt-BR", { maximumFractionDigits: d });
}

export function fmtInt(n: number | null | undefined) {
  return n == null ? "—" : Math.round(n).toLocaleString("pt-BR");
}

export function fmtDate(s: string | null | undefined) {
  return s ? s.slice(0, 10).split("-").reverse().join("/") : "—";
}

export function statusOf(p: number | null | undefined): Status {
  return p == null ? "nd" : p <= 20 ? "crit" : p <= 40 ? "alert" : "ok";
}

export function showKey(s: Status): ShowKey {
  return s === "nd" ? "sm" : s;
}

export function rotulosMeses(meses: string[]) {
  return meses.map((m) => {
    const [y, mo] = m.split("-");
    return `${MES_ABR[+mo - 1]}/${y.slice(2)}`;
  });
}

export function resPct(r: Reservatorio, month: number) {
  if (!r.ind) return null;
  return month === 11 ? r.ind.pct : r.ind.mensal[month];
}

export function munPct(m: Municipio, month: number, resBy: Map<number, Reservatorio>) {
  if (!m.mananciais.length) return null;
  let best: number | null = null;
  for (const c of m.mananciais) {
    const r = resBy.get(c);
    const p = r ? resPct(r, month) : null;
    if (p != null && (best == null || p < best)) best = p;
  }
  return best;
}

export function munStatus(m: Municipio, month: number, resBy: Map<number, Reservatorio>): Status {
  if (!m.mananciais.length) return "sm";
  return statusOf(munPct(m, month, resBy));
}

export function passFilter(o: { uf: string; nome: string; municipio?: string | null }, uf: string, q: string) {
  if (uf && o.uf !== uf) return false;
  if (q) {
    const nq = norm(q);
    if (!norm(`${o.nome} ${o.municipio || ""}`).includes(nq)) return false;
  }
  return true;
}

export function chuvaCor(mm: number) {
  let c = CHUVA_FAIXAS[0][1];
  for (const [lim, cor] of CHUVA_FAIXAS) if (mm >= lim) c = cor;
  return c;
}

export function chuvaValor(m: Municipio, modo: Modo) {
  const c = m.chuva;
  if (!c) return null;
  if (modo === "obs") return c.obs_30d;
  if (modo === "prev") return c.prev_15d;
  if (modo === "prev7") return c.prev_7d;
  return null;
}

export function resRadius(r: Reservatorio) {
  return Math.max(4, Math.min(16, 2.5 + Math.log10((r.cap || 1) + 1) * 3.2));
}

export interface PathStyle {
  fillColor?: string;
  fillOpacity?: number;
  color?: string;
  weight?: number;
  dashArray?: string;
  opacity?: number;
}

export function munPath(
  m: Municipio | undefined,
  view: View,
  resBy: Map<number, Reservatorio>,
): PathStyle {
  if (!m) return { opacity: 0, fillOpacity: 0 };
  const st = munStatus(m, view.month, resBy);
  const vis = passFilter(m, view.uf, view.q) && view.show[showKey(st)];
  const flag = view.lyDec && Boolean(m.decreto || m.carro_pipa);
  if (view.modo !== "sit") {
    const v = chuvaValor(m, view.modo);
    const ok = passFilter(m, view.uf, view.q);
    return {
      fillColor: v == null ? "#3b4a4d" : chuvaCor(v),
      fillOpacity: ok ? (v == null ? 0.1 : 0.7) : 0,
      color: flag ? "#c084fc" : "#0d1416",
      weight: flag ? 2.2 : 0.4,
      dashArray: flag ? "4 3" : undefined,
      opacity: ok ? 0.8 : 0.15,
    };
  }
  return {
    fillColor: COLOR[st],
    fillOpacity: !vis ? 0 : st === "sm" ? 0.06 : 0.48,
    color: flag ? "#c084fc" : "#0d1416",
    weight: flag ? 2.2 : 0.5,
    dashArray: flag ? "4 3" : undefined,
    opacity: vis ? 0.9 : 0.15,
  };
}
