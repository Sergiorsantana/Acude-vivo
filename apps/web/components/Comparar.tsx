"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import type { Reservatorio } from "@/lib/modelo";
import { fmtDate } from "@/lib/modelo";

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/";

interface Release { id: string; date: string }

export default function Comparar({ r, onClose }: { r: Reservatorio | null; onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const aRef = useRef<HTMLDivElement>(null);
  const bRef = useRef<HTMLDivElement>(null);
  const maps = useRef<{ a: L.Map; b: L.Map; wayback?: L.TileLayer } | null>(null);
  const [releases, setReleases] = useState<Release[]>([]);
  const [sel, setSel] = useState("");

  useEffect(() => {
    const el = dlg.current;
    if (!el) return;
    if (r) {
      if (!el.open) el.showModal();
    } else if (el.open) el.close();
  }, [r]);

  useEffect(() => {
    if (!r || !aRef.current || !bRef.current) return;
    let cancel = false;
    (async () => {
      if (!releases.length) {
        try {
          const cfg = await (await fetch("https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json")).json() as Record<string, { itemTitle?: string }>;
          const list = Object.entries(cfg)
            .map(([id, v]) => ({ id, date: (v.itemTitle?.match(/\d{4}-\d{2}-\d{2}/) || [""])[0] }))
            .filter((x) => x.date)
            .sort((a, b) => a.date.localeCompare(b.date));
          if (!cancel) {
            const porAno: Record<string, Release> = {};
            list.forEach((item) => { const y = item.date.slice(0, 4); if (!porAno[y]) porAno[y] = item; });
            const anos = Object.values(porAno);
            setReleases(anos);
            setSel(anos[0]?.id || "");
          }
        } catch {
          if (!cancel) setReleases([]);
        }
      }
    })();

    if (!maps.current) {
      const a = L.map(aRef.current, { zoomControl: false, attributionControl: false });
      const b = L.map(bRef.current, { attributionControl: false });
      L.tileLayer(ESRI + "World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18 }).addTo(b);
      let lock = false;
      const sync = (src: L.Map, dst: L.Map) => src.on("move", () => {
        if (lock) return;
        lock = true;
        dst.setView(src.getCenter(), src.getZoom(), { animate: false });
        lock = false;
      });
      sync(a, b);
      sync(b, a);
      maps.current = { a, b };
    }
    const z = (r.cap || 0) > 1000 ? 11 : (r.cap || 0) > 100 ? 12 : 13;
    if (r.lat != null && r.lng != null) {
      maps.current.a.setView([r.lat, r.lng], z);
      maps.current.b.setView([r.lat, r.lng], z);
    }
    const t = window.setTimeout(() => {
      maps.current?.a.invalidateSize();
      maps.current?.b.invalidateSize();
    }, 50);
    return () => {
      cancel = true;
      window.clearTimeout(t);
    };
  }, [r, releases.length]);

  useEffect(() => {
    const pack = maps.current;
    if (!pack || !sel) return;
    if (pack.wayback) pack.a.removeLayer(pack.wayback);
    pack.wayback = L.tileLayer(`https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${sel}/{z}/{y}/{x}`, { maxZoom: 18 }).addTo(pack.a);
  }, [sel, r]);

  useEffect(() => () => { maps.current?.a.remove(); maps.current?.b.remove(); maps.current = null; }, []);

  const atual = releases[releases.length - 1];
  const escolhido = releases.find((x) => x.id === sel);

  return (
    <dialog ref={dlg} onClose={onClose}>
      <div className="dlg-head">
        <h2>Comparar imagens · {r?.nome || ""}</h2>
        <label style={{ fontSize: 12, color: "var(--muted)" }}>
          Imagem antiga
          <select value={sel} onChange={(e) => setSel(e.target.value)} style={{ width: "auto", marginLeft: 6 }} aria-label="Imagem antiga">
            {releases.map((item) => <option key={item.id} value={item.id}>{fmtDate(item.date)}</option>)}
          </select>
        </label>
        <button className="btn" type="button" onClick={onClose}>Fechar</button>
      </div>
      <div className="cmp">
        <div><div className="m" ref={aRef} /><span className="tag">{escolhido ? `Mosaico de ${fmtDate(escolhido.date)}` : "Histórico indisponível"}</span></div>
        <div><div className="m" ref={bRef} /><span className="tag">Atual{atual ? ` (mosaico ${fmtDate(atual.date)})` : ""}</span></div>
      </div>
      <div className="dlg-foot">Imagens: Esri World Imagery Wayback (Maxar, Earthstar Geographics). As datas são da versão do mosaico; a data exata da foto pode ser anterior. Os dois mapas se movem juntos.</div>
    </dialog>
  );
}
