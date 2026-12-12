"use client";

import Link from "next/link";
import { Markdown } from "@/app/components/Markdown";
import { ListaInsumos } from "@/app/consenso-dialogo/ListaInsumos";
import type { CorridaDetalle } from "@/lib/consenso/tipos";

// Lo que ve quien no es núcleo ni administradora: el título, los documentos
// de origen (el input) y la conclusión final (la redacción). Nada más.
export function VistaLector({ detalle }: { detalle: CorridaDetalle }) {
  const { corrida, dimension } = detalle;
  const final = detalle.pasos.find((p) => p.subpaso === "9A");
  return (
    <>
      <div>
        <Link href="/consenso-dialogo" className="text-xs text-foreground-muted hover:text-foreground">
          ← Todas las conclusiones
        </Link>
        <p className="text-xs text-foreground-muted mt-3">{dimension.nombre}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{corrida.titulo}</h1>
        <p className="text-sm text-foreground-muted mt-1">
          Responsable (firma): <span className="text-foreground">{corrida.responsable_nombre}</span>
        </p>
      </div>

      <section className="card card-lg p-5 sm:p-6 flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-tight text-foreground">Documentos de origen</h2>
        <p className="text-xs text-foreground-muted">Las tablas de debate de donde salió esta conclusión.</p>
        <ListaInsumos insumos={detalle.insumos} />
      </section>

      <section className="card card-lg p-5 sm:p-6 flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-tight text-foreground">Conclusión final</h2>
        {final?.resultado ? <Markdown texto={final.resultado} /> : null}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-foreground-muted">Descargar:</span>
          {(["docx", "pdf"] as const).map((f) => (
            <a
              key={f}
              href={`/api/consenso/corridas/${corrida.id}/descargar?parte=conclusion&formato=${f}`}
              className="rounded-[10px] border border-border px-3.5 py-2 text-sm font-medium text-foreground"
            >
              {f === "docx" ? "Word (.docx)" : "PDF"}
            </a>
          ))}
        </div>
        <p className="text-sm text-foreground-muted border-t border-border pt-3">
          Firma: {corrida.responsable_nombre}
        </p>
      </section>
    </>
  );
}
