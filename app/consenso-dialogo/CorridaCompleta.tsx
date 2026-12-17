"use client";

import { Markdown } from "@/app/components/Markdown";
import { ListaInsumos } from "@/app/consenso-dialogo/ListaInsumos";
import { PASOS, PASOS_POR_ID, partesDe11 } from "@/lib/consenso/pasos";
import { textoVisibleDePaso8 } from "@/lib/consenso/revision";
import type { CorridaDetalle } from "@/lib/consenso/tipos";

// Vista de lectura de toda la corrida, en orden: documentos de origen y el
// resultado de cada paso. Los pasos 2 y 3 (que nadie necesita leer) quedan
// plegados, y se pueden desplegar si se quieren consultar.
export function CorridaCompleta({ detalle }: { detalle: CorridaDetalle }) {
  const { corrida, dimension } = detalle;
  return (
    <div className="flex flex-col gap-6">
      <section className="card card-lg p-5 sm:p-6 flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-tight text-foreground">Resumen de la corrida</h2>
        <p className="text-sm text-foreground">
          <span className="text-foreground-muted">Título: </span>
          {corrida.titulo}
        </p>
        <p className="text-sm text-foreground">
          <span className="text-foreground-muted">Dimensión: </span>
          {dimension.nombre}
        </p>
        <p className="text-sm text-foreground">
          <span className="text-foreground-muted">Responsable (firma): </span>
          {corrida.responsable_nombre}
        </p>
        <div className="border-t border-border pt-3">
          <p className="text-sm font-medium text-foreground mb-2">Documentos de origen</p>
          <ListaInsumos insumos={detalle.insumos} />
        </div>
      </section>

      {PASOS.map((def) => {
        const paso = detalle.pasos.find((p) => p.subpaso === def.subpaso);
        const hecho = paso?.estado === "aprobado" && !paso.desactualizado;
        const estado = !paso?.resultado
          ? "Sin correr"
          : hecho
            ? def.autoAprobar
              ? "Completado ✔"
              : "Aprobado ✔"
            : paso.desactualizado
              ? "Desactualizado"
              : "Por revisar";
        return (
          <section key={def.subpaso} className="card card-lg p-5 sm:p-6 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                Paso {def.subpaso} · {PASOS_POR_ID[def.subpaso].titulo}
              </h2>
              <span className={`text-xs ${hecho ? "font-medium text-verde" : "text-foreground-muted"}`}>
                {estado}
              </span>
            </div>
            {def.subpaso === "10" ? (
              <p className="text-sm text-foreground">
                {detalle.comentarios.length} comentario{detalle.comentarios.length === 1 ? "" : "s"} recibido
                {detalle.comentarios.length === 1 ? "" : "s"} ·{" "}
                {detalle.comentarios.filter((c) => c.decision !== "pendiente").length} validado
                {detalle.comentarios.filter((c) => c.decision !== "pendiente").length === 1 ? "" : "s"}. Revisoras:{" "}
                {detalle.revisores.length ? detalle.revisores.map((r) => r.nombre).join(", ") : "ninguna elegida"}.
              </p>
            ) : paso?.resultado ? (
              def.colapsado ? (
                <details>
                  <summary className="cursor-pointer text-sm text-foreground underline underline-offset-2">
                    Ver las tablas (opcional)
                  </summary>
                  <div className="mt-3">
                    <Markdown texto={paso.resultado} />
                  </div>
                </details>
              ) : (
                <div className="overflow-x-auto">
                  <Markdown
                    texto={
                      def.subpaso === "8"
                        ? textoVisibleDePaso8(paso.resultado)
                        : def.subpaso === "11"
                          ? partesDe11(paso.resultado).version
                          : paso.resultado
                    }
                  />
                </div>
              )
            ) : (
              <p className="text-sm text-foreground-muted">Este paso todavía no se ha corrido.</p>
            )}
            {paso?.notas && (
              <div className="border-t border-border pt-3">
                <p className="text-sm font-medium text-foreground">Notas manuales</p>
                <p className="text-sm text-foreground whitespace-pre-wrap mt-1">{paso.notas}</p>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
