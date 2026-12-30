"use client";

import Link from "next/link";
import { AlmacenLista } from "@/app/almacen/AlmacenLista";

// Hallazgos del almacén de esta corrida, por tema, en la pantalla de resultado.
export function AlmacenCorrida({ sistemaId, corridaId }: { sistemaId: string; corridaId: string | null }) {
  return (
    <section className="rounded-[10px] border border-border p-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">Hallazgos para el almacén de viabilidad, por tema</p>
        <Link href="/almacen" className="text-xs underline text-foreground">
          Abrir el Almacén de Viabilidad
        </Link>
      </div>
      {corridaId ? (
        <AlmacenLista sistema={sistemaId} corrida={corridaId} compacto />
      ) : (
        <p className="text-xs text-foreground-muted">Aparecen al aprobar el paso con la tabla del almacén.</p>
      )}
    </section>
  );
}
