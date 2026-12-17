"use client";

import { useState } from "react";
import type { Comentario, CorridaDetalle, DecisionComentario } from "@/lib/consenso/tipos";

const BOTON = "rounded-[10px] px-3 py-1.5 text-xs font-medium transition disabled:opacity-40";

const OPCIONES: { valor: DecisionComentario; etiqueta: string; clase: string }[] = [
  { valor: "acepta", etiqueta: "Aceptar", clase: "border-verde text-verde" },
  { valor: "ajuste", etiqueta: "Aceptar con ajuste", clase: "border-[#d9b300] text-[#8a6d00]" },
  { valor: "descarta", etiqueta: "Descartar", clase: "border-border text-foreground-muted" },
];

// Paso 11 · la responsable decide qué comentarios entran y cuáles no, antes de generar
// la versión corregida. Cuando la versión corregida está aprobada queda bloqueado.
export function PanelValidacion({ detalle, onCambio }: { detalle: CorridaDetalle; onCambio: () => void }) {
  const corridaId = detalle.corrida.id;
  const cerrada = detalle.pasos.some((p) => p.subpaso === "10" && p.estado === "aprobado" && !p.desactualizado);
  const bloqueado = detalle.pasos.some((p) => p.subpaso === "11" && p.estado === "aprobado" && !p.desactualizado);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [ajustes, setAjustes] = useState<Record<string, string>>({});

  async function decidir(c: Comentario, decision: DecisionComentario, decisionTexto?: string) {
    setError(null);
    setOcupado(true);
    try {
      const res = await fetch(`/api/consenso/corridas/${corridaId}/comentarios`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comentario_id: c.id, decision, decision_texto: decisionTexto }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error || "No se pudo guardar la decisión.");
      else onCambio();
    } catch {
      setError("Error de conexión.");
    } finally {
      setOcupado(false);
    }
  }

  const total = detalle.comentarios.length;
  const decididos = detalle.comentarios.filter((c) => c.decision !== "pendiente").length;

  return (
    <section className="card card-lg p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-foreground">Validar los comentarios</h3>
          <p className="text-xs text-foreground-muted mt-0.5">
            Marca cada comentario. Si dudas, habla directamente con quien lo escribió. Solo lo aceptado entra a la versión corregida.
          </p>
        </div>
        <span className={`text-xs ${decididos === total ? "font-medium text-verde" : "text-[#8a6d00]"}`}>
          {total === 0 ? "Sin comentarios" : `${decididos} de ${total} validados`}
        </span>
      </div>

      {!cerrada && (
        <p className="rounded-[10px] border border-border bg-surface p-3 text-sm text-foreground-muted">
          Primero cierra la ronda de comentarios en el paso 10. Mientras esté abierta pueden llegar más comentarios.
        </p>
      )}
      {bloqueado && (
        <p className="rounded-[10px] border border-border bg-surface p-3 text-sm text-foreground-muted">
          🔒 La versión corregida está aprobada, así que las decisiones quedaron bloqueadas. Para cambiarlas, reabre el paso 11.
        </p>
      )}
      {error && <p className="text-sm text-rojo">{error}</p>}
      {total === 0 && cerrada && (
        <p className="text-sm text-foreground-muted">
          No hubo comentarios. Puedes correr el paso igual: la versión corregida quedará sin cambios.
        </p>
      )}

      <ul className="flex flex-col gap-3">
        {detalle.comentarios.map((c, i) => {
          const ajusteTexto = ajustes[c.id] ?? c.decision_texto ?? "";
          const bloquear = ocupado || bloqueado || !cerrada;
          return (
            <li key={c.id} className="rounded-[10px] border border-border p-3 flex flex-col gap-2">
              <p className="text-sm font-medium text-foreground">
                {i + 1}. {c.autor_nombre}
                {c.seccion && <span className="ml-2 text-xs font-normal text-foreground-muted">Apartado: {c.seccion}</span>}
              </p>
              <p className="text-sm text-foreground whitespace-pre-wrap">
                {c.texto.length > 1500 ? `${c.texto.slice(0, 1500)}…` : c.texto}
              </p>
              <div className="flex flex-wrap gap-2">
                {OPCIONES.map((o) => (
                  <button
                    key={o.valor}
                    disabled={bloquear}
                    onClick={() => (o.valor === "ajuste" ? setAjustes({ ...ajustes, [c.id]: ajusteTexto }) : decidir(c, o.valor))}
                    className={`${BOTON} border ${o.clase} ${c.decision === o.valor ? "bg-surface ring-1 ring-current" : ""}`}
                  >
                    {c.decision === o.valor ? "✔ " : ""}
                    {o.etiqueta}
                  </button>
                ))}
                {c.decision !== "pendiente" && !bloquear && (
                  <button onClick={() => decidir(c, "pendiente")} className="text-xs text-foreground-muted underline underline-offset-2">
                    Deshacer
                  </button>
                )}
              </div>
              {(c.decision === "ajuste" || ajustes[c.id] !== undefined) && (
                <div className="flex flex-col gap-2">
                  <textarea
                    value={ajusteTexto}
                    disabled={bloquear}
                    onChange={(e) => setAjustes({ ...ajustes, [c.id]: e.target.value })}
                    placeholder="Cómo debe quedar (tu ajuste)"
                    className="w-full min-h-16 rounded-[10px] border border-border bg-background p-2 text-sm text-foreground"
                  />
                  <button
                    disabled={bloquear || ajusteTexto.trim().length < 3}
                    onClick={() => decidir(c, "ajuste", ajusteTexto)}
                    className={`${BOTON} border border-[#d9b300] text-[#8a6d00] self-start`}
                  >
                    Guardar ajuste
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
