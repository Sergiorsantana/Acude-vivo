"use client";

import dynamic from "next/dynamic";

const MapaApp = dynamic(() => import("./MapaApp"), {
  ssr: false,
  loading: () => (
    <div className="map-app">
      <div className="loading"><div><b>Carregando dados…</b><span>Abrindo o mapa</span></div></div>
    </div>
  ),
});

export default function MapaLoader() {
  return <MapaApp />;
}
