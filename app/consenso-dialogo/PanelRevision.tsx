"use client";

import { useState } from "react";
import { Markdown } from "@/app/components/Markdown";
import { PASOS_POR_ID, disponibilidad } from "@/lib/consenso/pasos";
import {
  ETIQUETA_MARCA,
  SIMBOLO_MARCA,
  leerRevision,
  pendientesDeRevision,
  revisionAMarkdown,
  validarTodo,
  type FilaRevision,
  type MarcaRevision,
  type Revision,
} from "@/lib/consenso/revision";
import type { CorridaDetalle } from "@/lib/consenso/tipos";

const BOTON = "rounded-[10px] px-3.5 py-2 text-sm font-medium transition disabled:opacity-40";
const campo = "w-full rounded-[10px] border border-border bg-background px-3 py-2 text-sm text-foreground";

const COLOR_MARCA: Record<MarcaRevision, string> = {
  ok: "border-verde bg-[#e3f3e6] text-verde",
  editado: "border-[#d9b300] bg-[#fff4d6] text-[#8a6d00]",
  no: "border-rojo bg-[#fdeaea] text-rojo",
};

// Paso 8: la persona responsable de la dimensión revisa, fila por fila, lo
// que propuso el prellenado del paso 7 y deja la decisión final. No usa IA.
export function PanelRevision({ detalle, onCambio }: { detalle: CorridaDetalle; onCambio: () => void }) {
  const def = PASOS_POR_ID["8"];
  const paso = detalle.pasos.find((p) => p.subpaso === "8");
  const { puedeCoordinar } = detalle;
  const corridaId = detalle.corrida.id;
  const guardada = leerRevision(paso?.resultado);

  // null = se muestra lo guardado; con valor = cambios sin guardar.
  const [edicion, setEdicion] = useState<Revision | null>(null);
  const revision = edicion ?? guardada;
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const estados = Object.fromEntries(
    detalle.pasos.map((p) => [p.subpaso, { estado: p.estado, desactualizado: p.desactualizado, obsoleto: p.obsoleto }])
  );
  const disp = disponibilidad(def, estados, []);
  const aprobada = paso?.estado === "aprobado" && !paso.desactualizado;
  const soloLectura = !puedeCoordinar || aprobada;

  async function llamar(url: string, metodo: string, cuerpo?: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
    setError(null);
    setOcupado(true);
    try {
      const res = await fetch(url, {
        method: metodo,
        headers: { "Content-Type": "application/json" },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError((data.error as string) || "No se pudo completar la acción.");
      return { ok: res.ok, data };
    } catch {
      setError("Error de conexión.");
      return { ok: false, data: {} };
    } finally {
      setOcupado(false);
    }
  }

  async function generar() {
    let r = await llamar(`/api/consenso/corridas/${corridaId}/revision`, "POST", {});
    if (!r.ok && r.data.requiereConfirmar) {
      if (!window.confirm("Ya hay decisiones tomadas en esta revisión. Si la generas de nuevo, se pierden. ¿Continuar?")) {
        setError(null);
        return;
      }
      r = await llamar(`/api/consenso/corridas/${corridaId}/revision`, "POST", { confirmar: true });
    }
    if (r.ok) {
      setEdicion(null);
      onCambio();
    }
  }

  async function guardar(): Promise<boolean> {
    if (!edicion) return true;
    const r = await llamar(`/api/consenso/corridas/${corridaId}/pasos/8`, "PATCH", { resultado: JSON.stringify(edicion) });
    if (r.ok) {
      setEdicion(null);
      onCambio();
    }
    return r.ok;
  }

  async function aprobar() {
    if (!(await guardar())) return;
    const r = await llamar(`/api/consenso/corridas/${corridaId}/pasos/8`, "PATCH", { accion: "aprobar" });
    if (r.ok) onCambio();
  }

  async function reabrir() {
    const r = await llamar(`/api/consenso/corridas/${corridaId}/pasos/8`, "PATCH", { accion: "reabrir" });
    if (r.ok) onCambio();
  }

  function cambiar(i: number, cambios: Partial<FilaRevision>) {
    if (!revision) return;
    setEdicion({ ...revision, filas: revision.filas.map((f, k) => (k === i ? { ...f, ...cambios } : f)) });
  }

  function marcar(i: number, marca: MarcaRevision) {
    const f = revision!.filas[i];
    // Al validar tal cual, la decisión parte de la propuesta (si no hay una ya).
    cambiar(i, { marca, decision: marca === "ok" && !f.decision.trim() ? f.propuesta : f.decision });
  }

  const sinMarcar = revision ? revision.filas.filter((f) => !f.marca).length : 0;
  const [aviso, setAviso] = useState<string | null>(null);

  function validarTodas() {
    if (!revision) return;
    const { validadas, sinDecision } = validarTodo(revision);
    const detalle = [
      `Se validarán tal cual ${validadas} fila${validadas === 1 ? "" : "s"} (decisión final = la propuesta, todo va en el documento, sin anexo).`,
      sinDecision ? `${sinDecision} fila${sinDecision === 1 ? "" : "s"} sin propuesta (no se discutió) se marcarán ✘ Sin decisión.` : "",
      "Las filas que ya tienen check no se tocan. Después puedes cambiar cualquier fila.",
    ]
      .filter(Boolean)
      .join("\n\n");
    if (!confirm(detalle)) return;
    const r = validarTodo(revision);
    setEdicion(r.revision);
    setAviso(
      `Listo: ${r.validadas} validada${r.validadas === 1 ? "" : "s"} y ${r.sinDecision} sin decisión. Pulsa «Guardar avance» o «Aprobar revisión y continuar».`
    );
  }

  const pendientes = revision ? pendientesDeRevision(revision) : [];
  const hechas = revision ? revision.filas.length - revision.filas.filter((f) => !f.marca).length : 0;

  return (
    <section className="card card-lg p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-foreground">Paso 8 · {def.titulo}</h3>
          <p className="text-xs text-foreground-muted mt-0.5">
            La persona responsable de la dimensión ({detalle.corrida.responsable_nombre}) revisa cada
            propuesta del paso 7 y deja la decisión final. Aquí no interviene la IA.
          </p>
        </div>
        {aprobada ? (
          <span className="text-xs font-medium text-verde">Aprobada ✔</span>
        ) : paso?.desactualizado ? (
          <span className="text-xs text-[#8a6d00]">Desactualizada</span>
        ) : revision ? (
          <span className="text-xs text-[#8a6d00]">
            {hechas} de {revision.filas.length} filas revisadas
          </span>
        ) : (
          <span className="text-xs text-foreground-muted">Sin generar</span>
        )}
      </div>

      {paso?.desactualizado && (
        <p className="rounded-[10px] bg-surface border border-border p-3 text-xs text-[#8a6d00]">
          El paso 7 cambió después de esta revisión. Revisa si las decisiones siguen vigentes o genera
          la tabla de nuevo.
        </p>
      )}
      {error && <p className="text-sm text-rojo">{error}</p>}
      {aviso && !error && <p className="text-sm text-verde">{aviso}</p>}

      {puedeCoordinar && (
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={generar} disabled={ocupado || !disp.puede} className={`${BOTON} bg-foreground text-white`}>
            {revision ? "Generar de nuevo desde el paso 7" : "Generar tabla de revisión"}
          </button>
          {revision && !aprobada && (
            <>
              {sinMarcar > 0 && (
                <button onClick={validarTodas} disabled={ocupado} className={`${BOTON} border border-verde text-verde`}>
                  Validar todo ({sinMarcar} sin marcar)
                </button>
              )}
              <button onClick={guardar} disabled={ocupado || !edicion} className={`${BOTON} border border-border text-foreground`}>
                Guardar avance
              </button>
              <button onClick={aprobar} disabled={ocupado || pendientes.length > 0} className={`${BOTON} border border-verde text-verde`}>
                Aprobar revisión y continuar
              </button>
            </>
          )}
          {aprobada && (
            <button onClick={reabrir} disabled={ocupado} className={`${BOTON} border border-border text-foreground-muted`}>
              Reabrir
            </button>
          )}
        </div>
      )}
      {puedeCoordinar && !disp.puede && <p className="text-xs text-foreground-muted">{disp.motivo}</p>}
      {revision && !aprobada && pendientes.length > 0 && puedeCoordinar && (
        <p className="text-xs text-foreground-muted">
          Para aprobar falta: {pendientes[0]}
          {pendientes.length > 1 ? ` (y ${pendientes.length - 1} más)` : ""}
        </p>
      )}

      {revision && soloLectura && (
        <div className="overflow-x-auto">
          <Markdown texto={revisionAMarkdown(revision, "todas")} />
        </div>
      )}

      {revision && !soloLectura && (
        <ol className="flex flex-col gap-4">
          {revision.filas.map((f, i) => (
            <li key={i} className="rounded-[12px] border border-border p-4 flex flex-col gap-3">
              <div>
                <p className="text-xs text-foreground-muted">{f.topico}</p>
                <p className="text-sm font-semibold text-foreground">{f.pregunta}</p>
              </div>
              <div className="rounded-[10px] bg-surface border border-border p-3 text-sm flex flex-col gap-1">
                <p className="text-xs font-medium text-foreground-muted">
                  Propuesta del paso 7 · por validar{f.estado ? ` · ${f.estado}` : ""}
                </p>
                <p className="text-foreground">{f.propuesta || "Sin propuesta (no se discutió)."}</p>
                {f.quien && <p className="text-xs text-foreground-muted">Quién lo dijo: {f.quien}</p>}
                {f.fragmento && <p className="text-xs text-foreground-muted">Fragmento: {f.fragmento}</p>}
              </div>

              <div role="radiogroup" aria-label={`Check de la fila ${i + 1}`} className="flex flex-wrap gap-2">
                {(["ok", "editado", "no"] as MarcaRevision[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={f.marca === m}
                    onClick={() => marcar(i, m)}
                    className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                      f.marca === m ? COLOR_MARCA[m] : "border-border text-foreground-muted hover:text-foreground"
                    }`}
                  >
                    {SIMBOLO_MARCA[m]} {ETIQUETA_MARCA[m]}
                  </button>
                ))}
              </div>

              <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
                Decisión final
                <textarea
                  className={`${campo} min-h-20`}
                  value={f.decision}
                  onChange={(e) =>
                    cambiar(i, { decision: e.target.value, marca: f.marca === "ok" && e.target.value !== f.propuesta ? "editado" : f.marca })
                  }
                  placeholder={f.marca === "no" ? "Opcional: lo que falta para cerrar esta pregunta" : "Lo que decide el equipo"}
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
                <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
                  Dónde se concreta
                  <input
                    className={campo}
                    value={f.donde}
                    onChange={(e) => cambiar(i, { donde: e.target.value })}
                    placeholder="Modelo, etapa inicial, primaria, media…"
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
                  ¿Va a anexo?
                  <select className={campo} value={f.anexo ? "si" : "no"} onChange={(e) => cambiar(i, { anexo: e.target.value === "si" })}>
                    <option value="no">No</option>
                    <option value="si">Sí</option>
                  </select>
                </label>
              </div>
              <label className="flex flex-col gap-1 text-sm font-medium text-foreground">
                Notas
                <input className={campo} value={f.notas} onChange={(e) => cambiar(i, { notas: e.target.value })} />
              </label>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
