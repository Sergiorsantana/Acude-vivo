import { Suspense } from "react";
import Relatorio from "@/components/Relatorio";

export const metadata = { title: "Relatório de Situação Hídrica — Açude Vivo" };

export default function Page() {
  return (
    <Suspense fallback={<div className="relatorio"><main className="page"><p className="empty">Carregando dados…</p></main></div>}>
      <Relatorio />
    </Suspense>
  );
}
