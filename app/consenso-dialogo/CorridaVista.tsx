"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PlataformaShell } from "@/app/components/PlataformaShell";
import { AlmacenCorrida } from "@/app/sistemas/AlmacenCorrida";
import { CorridaCompleta } from "@/app/consenso-dialogo/CorridaCompleta";
import { ContextoPanel, InformacionAdicionalPanel } from "@/app/consenso-dialogo/ContextoPanel";
import { CAMPOS_REUNION, InsumosPanel } from "@/app/consenso-dialogo/InsumosPanel";
import { PanelComentarios } from "@/app/consenso-dialogo/PanelComentarios";
import { PanelRevision } from "@/app/consenso-dialogo/PanelRevision";
import { PanelValidacion } from "@/app/consenso-dialogo/PanelValidacion";
import { VistaLector } from "@/app/consenso-dialogo/VistaLector";
import { PanelPaso } from "@/app/consenso-dialogo/PanelPaso";
import { PESTANAS, cuadroResumenDe4 } from "@/lib/consenso/pasos";
import { Markdown } from "@/app/components/Markdown";
import type { CorridaDetalle } from "@/lib/consenso/tipos";

function Contenido({ id }: { id: string }) {
  const aviso = useSearchParams().get("aviso");
  const [detalle, setDetalle] = useState<CorridaDetalle | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 0 = corrida completa; 1 a 11 = pasos del proceso (el 6 es la reunión).
  const [pestana, setPestana] = useState(1);

  const cargar = useCallback(() => {
    fetch(`/api/consenso/corridas/${id}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) setError(data.error || "No se pudo cargar la corrida.");
        else setDetalle(data);
      })
      .catch(() => setError("Error de conexión."));
  }, [id]);
  useEffect(cargar, [cargar]);

  // Si un paso sigue corriendo (por ejemplo, tras recargar), se consulta cada 5 s.
  const hayCorriendo = !!detalle?.pasos.some((p) => p.estado === "corriendo" && !p.obsoleto);
  useEffect(() => {
    if (!hayCorriendo) return;
    const t = setInterval(cargar, 5000);
    return () => clearInterval(t);
  }, [hayCorriendo, cargar]);

  if (error) return <p className="text-sm text-rojo">{error}</p>;
  if (!detalle) return <p className="text-sm text-foreground-muted">Cargando…</p>;

  if (detalle.vistaLector) return <VistaLector detalle={detalle} onCambio={cargar} />;

  const { corrida, dimension, uso } = detalle;
  const pctUso = Math.round((uso.tokens / uso.tope) * 100);
  const aprobado = (sub: string) =>
    detalle.pasos.some((p) => p.subpaso === sub && p.estado === "aprobado" && !p.desactualizado);
  const actual = PESTANAS.find((p) => p.numero === pestana);
  const hayPlaneacion = detalle.insumos.some((i) => i.tipo === "planeacion_macro");

  return (
    <>
      <div>
        <Link href="/consenso-dialogo" className="text-xs text-foreground-muted hover:text-foreground">
          ← Todas las corridas
        </Link>
        <p className="text-xs text-foreground-muted mt-3">{dimension.nombre}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{corrida.titulo}</h1>
        <p className="text-sm text-foreground-muted mt-1">
          Responsable (firma): <span className="text-foreground">{corrida.responsable_nombre}</span> · Tipología{" "}
          {detalle.tipologia}
        </p>
        {detalle.puedeCoordinar && (
          <p className={`text-xs mt-1 ${pctUso >= 80 ? "text-rojo" : "text-foreground-muted"}`}>
            Uso de IA de esta corrida: {uso.tokens.toLocaleString("es-MX")} de {uso.tope.toLocaleString("es-MX")} tokens ({pctUso}%)
            {pctUso >= 80 ? " · cerca del tope" : ""}
          </p>
        )}
      </div>

      {aviso && <p className="text-sm text-rojo">{aviso} Carga el documento de debate aquí abajo para continuar.</p>}

      <InsumosPanel detalle={detalle} onCambio={cargar} />

      <nav aria-label="Pasos" className="flex gap-1 overflow-x-auto border-b border-border -mb-2">
        <button
          onClick={() => setPestana(0)}
          aria-current={pestana === 0 ? "page" : undefined}
          className={`whitespace-nowrap border-b-2 px-3 pb-2.5 pt-1 text-sm font-semibold transition ${
            pestana === 0
              ? "border-foreground text-foreground"
              : "border-transparent text-foreground-muted hover:text-foreground"
          }`}
        >
          Corrida completa
        </button>
        {PESTANAS.map((p) => {
          const hecho =
            p.numero === 6
              ? detalle.insumos.some((i) => i.tipo === "transcripcion")
              : p.pasos.filter((s) => s !== "1B" && s !== "9B").every((s) => aprobado(s));
          return (
            <button
              key={p.numero}
              onClick={() => setPestana(p.numero)}
              aria-current={pestana === p.numero ? "page" : undefined}
              className={`whitespace-nowrap border-b-2 px-3 pb-2.5 pt-1 text-sm font-medium transition ${
                pestana === p.numero
                  ? "border-foreground text-foreground"
                  : "border-transparent text-foreground-muted hover:text-foreground"
              }`}
            >
              {p.numero} {p.titulo} {hecho ? <span className="text-verde">✔</span> : null}
            </button>
          );
        })}
        <Link
          href="/consenso-dialogo/compilado"
          className="whitespace-nowrap border-b-2 border-transparent px-3 pb-2.5 pt-1 text-sm font-medium text-foreground-muted hover:text-foreground"
        >
          12 Compilado →
        </Link>
      </nav>

      <div className="flex flex-col gap-6">
        {!actual && <CorridaCompleta detalle={detalle} />}
        {actual?.numero === 6 && (
          <section className="card card-lg p-5 sm:p-6 flex flex-col gap-4">
            <div>
              <h3 className="text-base font-semibold tracking-tight text-foreground">
                Paso 6 · Reunión del equipo
              </h3>
              <p className="text-sm text-foreground-muted mt-1">
                Con las preguntas orientadoras del paso 5 se hace la reunión. Aquí se carga lo que se dijo:
                la transcripción (obligatoria) y, si las hay, notas a mano. Con eso el paso 7 prellena
                las respuestas. Las notas que escribas en los pasos 4 y 5 también se envían.
              </p>
              {!aprobado("5") && (
                <p className="text-xs text-[#8a6d00] mt-2">
                  Todavía no está aprobado el paso 5 (preguntas orientadoras); puedes cargar la
                  transcripción desde ya.
                </p>
              )}
            </div>
            <InsumosPanel detalle={detalle} onCambio={cargar} campos={CAMPOS_REUNION} />
            <InformacionAdicionalPanel detalle={detalle} onCambio={cargar} />
          </section>
        )}
        {actual?.numero === 5 && cuadroResumenDe4(detalle.pasos.find((p) => p.subpaso === "4")?.resultado) && (
          <details className="card card-lg p-5 sm:p-6" open>
            <summary className="cursor-pointer text-base font-semibold tracking-tight text-foreground">
              Cuadro resumen del paso 4 (para leer junto a las preguntas)
            </summary>
            <div className="mt-3 overflow-x-auto">
              <Markdown texto={cuadroResumenDe4(detalle.pasos.find((p) => p.subpaso === "4")?.resultado)} />
            </div>
          </details>
        )}
        {actual?.numero === 9 && detalle.puedeCoordinar && <ContextoPanel detalle={detalle} onCambio={cargar} />}
        {actual?.numero === 10 && <PanelComentarios detalle={detalle} onCambio={cargar} />}
        {actual?.numero === 11 && <PanelValidacion detalle={detalle} onCambio={cargar} />}
        {actual?.pasos.map((sub) => {
          if (sub === "8") return <PanelRevision key={sub} detalle={detalle} onCambio={cargar} />;
          if (sub === "10") return null;
          if (sub === "1B" && !hayPlaneacion) {
            return (
              <p key={sub} className="text-sm text-foreground-muted">
                Para verificar los tópicos contra la planeación macro (paso 1B), carga la planeación
                macro y, si los tienes, los ejes transversales.
              </p>
            );
          }
          return <PanelPaso key={sub} detalle={detalle} subpaso={sub} onCambio={cargar} />;
        })}
        {actual?.numero === 1 && (
          <p className="text-xs text-foreground-muted">
            Antes de aprobar el paso 1A, ajusta la lista con «Editar» (une, separa, agrega o quita
            tópicos). La lista aprobada es la que usa el paso 2.
          </p>
        )}
      </div>
      <AlmacenCorrida sistemaId="s3" corridaId={id} />
    </>
  );
}

export function CorridaVista({ id }: { id: string }) {
  return <PlataformaShell app="consenso_dialogo">{() => <Contenido id={id} />}</PlataformaShell>;
}
