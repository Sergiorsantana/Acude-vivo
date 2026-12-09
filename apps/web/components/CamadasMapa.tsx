"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import type { Feature, FeatureCollection, GeoJsonObject } from "geojson";
import {
  COLOR,
  type Municipio,
  type Reservatorio,
  type Snapshot,
  type View,
  munPath,
  passFilter,
  resPct,
  resRadius,
  showKey,
  statusOf,
} from "@/lib/modelo";
import { legendaHtml, munPopup, resPopup, tooltipMun, tooltipRes, type Indice } from "@/lib/popups";

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/";

export interface AcoesMapa {
  flyRes: (r: Reservatorio) => void;
  flyMun: (cod: string) => void;
}

interface Props {
  dados: Snapshot;
  ix: Indice;
  geoMun: FeatureCollection;
  geoPisf: FeatureCollection;
  view: View;
  acoes: MutableRefObject<AcoesMapa>;
  onBounds: (b: L.LatLngBounds) => void;
}

export default function CamadasMapa({ dados, ix, geoMun, geoPisf, view, acoes, onBounds }: Props) {
  const map = useMap();
  const viewRef = useRef(view);
  viewRef.current = view;
  const built = useRef<{
    mun: L.GeoJSON;
    res: L.LayerGroup;
    pisf: L.GeoJSON;
    markers: Map<number, L.CircleMarker>;
    munLayer: Map<string, L.Layer>;
    base: L.TileLayer;
    baseKind: "sat" | "topo";
    labels: L.TileLayer;
    legend: HTMLElement;
  } | null>(null);

  useEffect(() => {
    map.createPane("labels");
    const pane = map.getPane("labels");
    if (pane) {
      pane.style.zIndex = "450";
      pane.style.pointerEvents = "none";
    }
    const sat = L.tileLayer(ESRI + "World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18, attribution: "Imagens © Esri, Maxar, Earthstar Geographics" });
    const labels = L.tileLayer(ESRI + "Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18, pane: "labels" });
    sat.addTo(map);
    labels.addTo(map);
    L.control.scale({ imperial: false }).addTo(map);
    let legendDiv: HTMLElement = L.DomUtil.create("div", "legend");
    const Legend = L.Control.extend({
      options: { position: "bottomright" },
      onAdd() {
        legendDiv = L.DomUtil.create("div", "legend");
        legendDiv.innerHTML = legendaHtml(viewRef.current.modo);
        return legendDiv;
      },
    });
    const legendCtl = new Legend();
    legendCtl.addTo(map);

    const mun = L.geoJSON(geoMun as GeoJsonObject, {
      style: () => ({ weight: 0.6, color: "#0d1416", fillOpacity: 0.5 }),
    });
    const munLayer = new Map<string, L.Layer>();
    mun.eachLayer((layer) => {
      const feat = (layer as L.Layer & { feature?: Feature }).feature;
      const cod = feat?.properties?.codarea as string | undefined;
      const m = cod ? ix.munBy.get(cod) : undefined;
      if (!m || !cod) return;
      munLayer.set(cod, layer);
      const path = layer as L.Layer & { bindPopup: Function; bindTooltip: Function };
      path.bindPopup(() => munPopup(m, viewRef.current, ix, dados), { maxWidth: 320 });
      path.bindTooltip(() => tooltipMun(m, viewRef.current, ix.resBy), { sticky: true });
    });
    mun.addTo(map);

    const markers = new Map<number, L.CircleMarker>();
    const res = L.layerGroup();
    for (const r of dados.reservatorios) {
      if (r.lat == null || r.lng == null) continue;
      const mk = L.circleMarker([r.lat, r.lng], {
        radius: resRadius(r),
        weight: 1.5,
        color: "#fff",
        fillOpacity: 0.95,
        fillColor: COLOR[statusOf(resPct(r, viewRef.current.month))],
      });
      mk.bindPopup(() => resPopup(r, viewRef.current, ix, dados), { maxWidth: 320 });
      mk.bindTooltip(() => tooltipRes(r, viewRef.current.month), { direction: "top" });
      markers.set(r.codigo, mk);
    }
    res.addTo(map);

    const pisf = L.geoJSON(geoPisf as GeoJsonObject, { style: { color: "#38bdf8", weight: 3, opacity: 0.9 } });
    pisf.eachLayer((layer) => {
      const feat = (layer as L.Layer & { feature?: Feature }).feature;
      const ramal = feat?.properties?.adt_ramal as string | undefined;
      (layer as L.Layer & { bindTooltip: Function }).bindTooltip(
        `Transposição do São Francisco${ramal ? " · " + ramal : ""}`,
        { sticky: true },
      );
    });
    pisf.addTo(map);

    built.current = { mun, res, pisf, markers, munLayer, base: sat, baseKind: "sat", labels, legend: legendDiv };

    acoes.current.flyRes = (r) => {
      if (r.lat == null || r.lng == null) {
        window.alert("Açude sem localização no mapa.");
        return;
      }
      const mk = markers.get(r.codigo);
      map.flyTo([r.lat, r.lng], Math.max(map.getZoom(), 11), { duration: 0.8 });
      window.setTimeout(() => mk?.openPopup(), 850);
    };
    acoes.current.flyMun = (cod) => {
      const layer = munLayer.get(cod) as (L.Layer & { getBounds?: () => L.LatLngBounds; openPopup?: (latlng?: L.LatLngExpression) => void }) | undefined;
      const m = ix.munBy.get(cod);
      if (!layer?.getBounds || !m?.centro) return;
      map.flyToBounds(layer.getBounds(), { maxZoom: 10, duration: 0.8 });
      window.setTimeout(() => layer.openPopup?.(m.centro as L.LatLngExpression), 850);
    };

    const emit = () => onBounds(map.getBounds());
    emit();
    let timer: number | undefined;
    const onMove = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(emit, 120);
    };
    map.on("moveend", onMove);

    return () => {
      map.off("moveend", onMove);
      window.clearTimeout(timer);
      const cur = built.current;
      if (cur) {
        if (map.hasLayer(cur.mun)) map.removeLayer(cur.mun);
        if (map.hasLayer(cur.res)) map.removeLayer(cur.res);
        if (map.hasLayer(cur.pisf)) map.removeLayer(cur.pisf);
        if (map.hasLayer(cur.base)) map.removeLayer(cur.base);
        if (map.hasLayer(cur.labels)) map.removeLayer(cur.labels);
      }
      legendCtl.remove();
      built.current = null;
    };
    // Camadas nascem com o snapshot. O viewRef atualiza o popup sem reconstruir o mapa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, dados, geoMun, geoPisf]);

  useEffect(() => {
    const b = built.current;
    if (!b) return;
    const v = view;
    b.legend.innerHTML = legendaHtml(v.modo);
    b.mun.setStyle((feat) => {
      const cod = feat?.properties?.codarea as string | undefined;
      const m = cod ? ix.munBy.get(cod) : undefined;
      return { weight: 0.6, ...munPath(m, v, ix.resBy) };
    });
    // Atualiza só o que mudou: remover e recolocar todos os marcadores fecharia o popup aberto.
    for (const r of dados.reservatorios) {
      const mk = b.markers.get(r.codigo);
      if (!mk) continue;
      const st = statusOf(resPct(r, v.month));
      const visivel = passFilter(r, v.uf, v.q) && v.show[showKey(st)];
      if (!visivel) {
        if (b.res.hasLayer(mk)) b.res.removeLayer(mk);
        continue;
      }
      mk.setStyle({ fillColor: COLOR[st] });
      if (!b.res.hasLayer(mk)) b.res.addLayer(mk);
      if (mk.isPopupOpen()) mk.setPopupContent(resPopup(r, v, ix, dados));
    }
    if (v.lyRes) {
      if (!map.hasLayer(b.res)) b.res.addTo(map);
    } else if (map.hasLayer(b.res)) map.removeLayer(b.res);
    if (v.lyMun) {
      if (!map.hasLayer(b.mun)) b.mun.addTo(map);
    } else if (map.hasLayer(b.mun)) map.removeLayer(b.mun);
    if (v.lyPisf) {
      if (!map.hasLayer(b.pisf)) b.pisf.addTo(map);
    } else if (map.hasLayer(b.pisf)) map.removeLayer(b.pisf);

    const wantTopo = v.basemap === "topo";
    const wantKind = wantTopo ? "topo" : "sat";
    if (b.baseKind !== wantKind) {
      map.removeLayer(b.base);
      b.baseKind = wantKind;
      b.base = L.tileLayer(
        wantTopo ? "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png" : ESRI + "World_Imagery/MapServer/tile/{z}/{y}/{x}",
        wantTopo
          ? { maxZoom: 17, attribution: "© OpenStreetMap, SRTM | © OpenTopoMap" }
          : { maxZoom: 18, attribution: "Imagens © Esri, Maxar, Earthstar Geographics" },
      ).addTo(map);
      if (map.hasLayer(b.labels)) b.labels.bringToFront();
    }
    const wantLabels = v.basemap === "sat-lbl";
    if (wantLabels && !map.hasLayer(b.labels)) b.labels.addTo(map);
    if (!wantLabels && map.hasLayer(b.labels)) map.removeLayer(b.labels);
  }, [view, map, dados, ix]);

  const ufRef = useRef<string | null>(null);
  useEffect(() => {
    if (ufRef.current === null) {
      ufRef.current = view.uf;
      return;
    }
    if (ufRef.current === view.uf) return;
    ufRef.current = view.uf;
    const pts = dados.municipios.filter((m) => m.centro && (!view.uf || m.uf === view.uf)).map((m) => m.centro!) as L.LatLngExpression[];
    if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [20, 20] });
  }, [view.uf, dados.municipios, map]);

  return null;
}
