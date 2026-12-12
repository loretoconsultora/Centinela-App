"use client";

import { useEffect, useRef, useState } from "react";
import { Markdown } from "@/app/components/Markdown";
import { PASOS_POR_ID, disponibilidad, type Subpaso } from "@/lib/consenso/pasos";
import type { CorridaDetalle, PasoGuardado } from "@/lib/consenso/tipos";

const BOTON = "rounded-[10px] px-3.5 py-2 text-sm font-medium transition disabled:opacity-40";

function Etiqueta({ paso }: { paso: PasoGuardado | undefined }) {
  if (!paso) return <span className="text-xs text-foreground-muted">Sin correr</span>;
  if (paso.estado === "corriendo") return <span className="text-xs text-[#8a6d00]">Corriendo…</span>;
  if (paso.estado === "aprobado") return <span className="text-xs text-verde">Aprobado</span>;
  if (paso.estado === "por_revisar") return <span className="text-xs text-[#8a6d00]">Por revisar</span>;
  return <span className="text-xs text-foreground-muted">Sin correr</span>;
}

// Un paso del proceso: correrlo, ver el resultado en tablas, editarlo,
// anotar notas manuales y aprobarlo para pasar al siguiente.
export function PanelPaso({
  detalle,
  subpaso,
  onCambio,
}: {
  detalle: CorridaDetalle;
  subpaso: Subpaso;
  onCambio: () => void;
}) {
  const def = PASOS_POR_ID[subpaso];
  const paso = detalle.pasos.find((p) => p.subpaso === subpaso);
  const { puedeCoordinar } = detalle;
  const corridaId = detalle.corrida.id;

  const [corriendo, setCorriendo] = useState(false);
  const [seg, setSeg] = useState(0);
  const [vivo, setVivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState("");
  // null = se muestran las notas guardadas; con texto = lo que se está escribiendo.
  const [notasEditadas, setNotasEditadas] = useState<string | null>(null);
  const notas = notasEditadas ?? paso?.notas ?? "";
  const [ocupado, setOcupado] = useState(false);
  const vivoRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    if (!corriendo) return;
    const t = setInterval(() => setSeg((s) => s + 1), 1000);
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", aviso);
    return () => {
      clearInterval(t);
      window.removeEventListener("beforeunload", aviso);
    };
  }, [corriendo]);
  useEffect(() => {
    if (vivoRef.current) vivoRef.current.scrollTop = vivoRef.current.scrollHeight;
  }, [vivo]);

  const estados = Object.fromEntries(
    detalle.pasos.map((p) => [p.subpaso, { estado: p.estado, desactualizado: p.desactualizado, obsoleto: p.obsoleto }])
  );
  const disp = disponibilidad(def, estados, detalle.insumos.map((i) => i.tipo));
  const sigueCorriendoEnOtraPestana = paso?.estado === "corriendo" && !paso.obsoleto && !corriendo;

  async function correr() {
    setError(null);
    setVivo("");
    setSeg(0);
    setCorriendo(true);
    try {
      const res = await fetch(`/api/consenso/corridas/${corridaId}/pasos/${subpaso}/correr`, { method: "POST" });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "No se pudo correr el paso.");
        return;
      }
      const lector = res.body.getReader();
      const decodificador = new TextDecoder();
      let acumulado = "";
      for (;;) {
        const { done, value } = await lector.read();
        if (done) break;
        acumulado += decodificador.decode(value, { stream: true });
        setVivo(acumulado);
      }
      const marca = acumulado.lastIndexOf("[ERROR] ");
      if (marca >= 0) setError(acumulado.slice(marca + 8).trim());
    } catch {
      setError("Se perdió la conexión. Si el paso siguió corriendo, aparecerá aquí en un momento.");
    } finally {
      setCorriendo(false);
      setVivo("");
      onCambio();
    }
  }

  async function patch(cuerpo: Record<string, unknown>): Promise<boolean> {
    setError(null);
    setOcupado(true);
    try {
      const res = await fetch(`/api/consenso/corridas/${corridaId}/pasos/${subpaso}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo guardar.");
        return false;
      }
      onCambio();
      return true;
    } catch {
      setError("Error de conexión.");
      return false;
    } finally {
      setOcupado(false);
    }
  }

  const tieneResultado = !!paso?.resultado;
  const mostrarNotas = subpaso === "4" || subpaso === "5";
  const mm = Math.floor(seg / 60);
  const ss = String(seg % 60).padStart(2, "0");

  const resultado = tieneResultado ? (
    editando ? (
      <div className="flex flex-col gap-2">
        <textarea
          value={borrador}
          onChange={(e) => setBorrador(e.target.value)}
          className="w-full min-h-80 rounded-[10px] border border-border bg-background p-3 font-mono text-xs text-foreground"
        />
        <div className="flex gap-2">
          <button
            disabled={ocupado}
            onClick={async () => {
              if (await patch({ resultado: borrador })) setEditando(false);
            }}
            className={`${BOTON} bg-foreground text-white`}
          >
            Guardar cambios
          </button>
          <button onClick={() => setEditando(false)} className={`${BOTON} border border-border text-foreground-muted`}>
            Cancelar
          </button>
        </div>
      </div>
    ) : (
      <Markdown texto={paso!.resultado!} />
    )
  ) : null;

  return (
    <section className="card card-lg p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-foreground">
            Paso {def.subpaso} · {def.titulo}
          </h3>
          {def.colapsado && (
            <p className="text-xs text-foreground-muted mt-0.5">
              Nadie lee este resultado: queda como sustento de los pasos siguientes.
            </p>
          )}
        </div>
        <Etiqueta paso={paso} />
      </div>

      {paso?.desactualizado && (
        <p className="rounded-[10px] bg-surface border border-border p-3 text-xs text-[#8a6d00]">
          Este resultado quedó desactualizado porque cambió un paso anterior. Vuelve a correrlo, o
          apruébalo si sigue vigente.
        </p>
      )}
      {paso?.truncado && (
        <p className="rounded-[10px] bg-surface border border-border p-3 text-xs text-rojo">
          La respuesta se cortó por longitud y está incompleta. Vuelve a correr el paso, o complétala
          a mano con «Editar», antes de aprobar.
        </p>
      )}
      {(error || paso?.error) && <p className="text-sm text-rojo">{error ?? paso?.error}</p>}
      {sigueCorriendoEnOtraPestana && (
        <p className="text-sm text-[#8a6d00]">Este paso se está corriendo. El resultado aparecerá aquí al terminar.</p>
      )}

      {puedeCoordinar && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={correr}
            disabled={corriendo || !disp.puede || ocupado}
            className={`${BOTON} bg-foreground text-white`}
          >
            {corriendo ? "Corriendo…" : tieneResultado ? "Volver a correr" : "Correr paso"}
          </button>
          {tieneResultado && !editando && paso?.estado !== "corriendo" && (
            <button
              onClick={() => {
                setBorrador(paso!.resultado!);
                setEditando(true);
              }}
              className={`${BOTON} border border-border text-foreground`}
            >
              Editar
            </button>
          )}
          {paso?.estado === "por_revisar" && !editando && (
            <button
              onClick={() => patch({ accion: "aprobar" })}
              disabled={ocupado || paso.truncado}
              className={`${BOTON} border border-verde text-verde`}
            >
              Aprobar y continuar
            </button>
          )}
          {paso?.estado === "aprobado" && (
            <button
              onClick={() => patch({ accion: "reabrir" })}
              disabled={ocupado}
              className={`${BOTON} border border-border text-foreground-muted`}
            >
              Reabrir
            </button>
          )}
        </div>
      )}
      {puedeCoordinar && !disp.puede && !corriendo && (
        <p className="text-xs text-foreground-muted">{disp.motivo}</p>
      )}

      {corriendo && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-foreground-muted">
            La IA está trabajando ({mm}:{ss}). No cierres esta pestaña; los pasos largos pueden tardar
            unos minutos.
          </p>
          <pre
            ref={vivoRef}
            className="max-h-64 overflow-auto rounded-[10px] bg-surface border border-border p-3 text-xs whitespace-pre-wrap text-foreground-muted"
          >
            {vivo || "Leyendo el material…"}
          </pre>
        </div>
      )}

      {!corriendo &&
        resultado &&
        (def.colapsado && !editando ? (
          <details>
            <summary className="cursor-pointer text-sm text-foreground underline underline-offset-2">
              Ver resultado
            </summary>
            <div className="mt-3">{resultado}</div>
          </details>
        ) : (
          resultado
        ))}

      {mostrarNotas && tieneResultado && (
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <label className="text-sm font-medium text-foreground">
            {subpaso === "4" ? "Notas manuales (conclusiones de la reunión, por tópico)" : "Notas de la reunión (por pregunta)"}
          </label>
          <textarea
            value={notas}
            onChange={(e) => setNotasEditadas(e.target.value)}
            disabled={!puedeCoordinar}
            placeholder="Ej.: Tópico 3 · sí se queda; Tópico 5 · se mueve a anexos"
            className="w-full min-h-24 rounded-[10px] border border-border bg-background p-3 text-sm text-foreground"
          />
          {puedeCoordinar && (
            <button
              onClick={async () => {
                if (await patch({ notas })) setNotasEditadas(null);
              }}
              disabled={ocupado || notas === (paso?.notas ?? "")}
              className={`${BOTON} border border-border text-foreground self-start`}
            >
              Guardar notas
            </button>
          )}
        </div>
      )}
    </section>
  );
}
