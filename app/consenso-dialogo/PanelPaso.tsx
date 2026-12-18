"use client";

import { useEffect, useState } from "react";
import { Markdown } from "@/app/components/Markdown";
import { CargandoPaso } from "@/app/consenso-dialogo/CargandoPaso";
import { AlternativaPreguntas } from "@/app/consenso-dialogo/AlternativaPreguntas";
import { EditorTopicos } from "@/app/consenso-dialogo/EditorTopicos";
import { CuadroPropio } from "@/app/consenso-dialogo/CuadroPropio";
import { TopicosPropios } from "@/app/consenso-dialogo/TopicosPropios";
import { NotasPaso } from "@/app/consenso-dialogo/NotasPaso";
import { PASOS_POR_ID, disponibilidad, esSinPreguntas, partesDe11, type Subpaso } from "@/lib/consenso/pasos";
import { partesDelPaso4 } from "@/lib/consenso/cuadro";
import { leerRevision, tablaDeDecisiones } from "@/lib/consenso/revision";
import { leerTablaTopicos } from "@/lib/consenso/topicos";
import type { CorridaDetalle, PasoGuardado } from "@/lib/consenso/tipos";

const BOTON = "rounded-[10px] px-3.5 py-2 text-sm font-medium transition disabled:opacity-40";

function Etiqueta({ paso, autoAprobar }: { paso: PasoGuardado | undefined; autoAprobar: boolean }) {
  if (!paso) return <span className="text-xs text-foreground-muted">Sin correr</span>;
  if (paso.estado === "corriendo") return <span className="text-xs text-[#8a6d00]">Corriendo…</span>;
  if (paso.estado === "aprobado" && !paso.desactualizado) {
    return <span className="text-xs font-medium text-verde">{autoAprobar ? "Completado" : "Aprobado"} ✔</span>;
  }
  if (paso.estado === "aprobado") return <span className="text-xs text-[#8a6d00]">Desactualizado</span>;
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
  const [vuelta, setVuelta] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState("");
  const [ocupado, setOcupado] = useState(false);
  // Paso 9A: papel de trabajo (texto corrido) o tabla de decisiones.
  const [vista9, setVista9] = useState<"papel" | "tabla">("papel");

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

  const estados = Object.fromEntries(
    detalle.pasos.map((p) => [p.subpaso, { estado: p.estado, desactualizado: p.desactualizado, obsoleto: p.obsoleto }])
  );
  const disp = disponibilidad(def, estados, detalle.insumos.map((i) => i.tipo));
  const sigueCorriendoEnOtraPestana = paso?.estado === "corriendo" && !paso.obsoleto && !corriendo;

  // Corre el paso. Si una llamada no alcanza a terminar (el servidor trabaja
  // por tramos de unos 4 minutos), se pide continuar automáticamente: la
  // pantalla de carga se mantiene hasta que el paso termina de verdad.
  async function correr(retomar = false) {
    setError(null);
    setVivo("");
    setVuelta(0);
    setSeg(0);
    setCorriendo(true);
    const MARCA_CONTINUA = "\n[CONTINUA]";
    const MAX_TRAMOS = 8;
    try {
      let acumulado = "";
      let continuar = retomar;
      for (let tramo = 0; tramo < MAX_TRAMOS; tramo++) {
        setVuelta(tramo);
        const res = await fetch(
          `/api/consenso/corridas/${corridaId}/pasos/${subpaso}/correr${continuar ? "?continuar=1" : ""}`,
          { method: "POST" }
        );
        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}));
          setError(data.error || "No se pudo correr el paso.");
          return;
        }
        const lector = res.body.getReader();
        const decodificador = new TextDecoder();
        let deEsteTramo = "";
        for (;;) {
          const { done, value } = await lector.read();
          if (done) break;
          deEsteTramo += decodificador.decode(value, { stream: true });
          setVivo(acumulado + deEsteTramo.replace(MARCA_CONTINUA, ""));
        }
        const pideContinuar = deEsteTramo.endsWith(MARCA_CONTINUA);
        acumulado += deEsteTramo.replace(MARCA_CONTINUA, "");
        const marca = deEsteTramo.lastIndexOf("[ERROR] ");
        if (marca >= 0) {
          setError(deEsteTramo.slice(marca + 8).trim());
          return;
        }
        if (!pideContinuar) return;
        continuar = true;
      }
      setError("El paso es muy largo y no alcanzó a terminar. Usa «Continuar donde se quedó».");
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
  const esFinal = subpaso === "9A" || subpaso === "9B" || subpaso === "11";
  const aprobado = paso?.estado === "aprobado" && !paso.desactualizado;
  const mostrarNotas = subpaso === "4" || subpaso === "5";
  const rev8 = subpaso === "9A" ? leerRevision(detalle.pasos.find((p) => p.subpaso === "8")?.resultado) : null;
  const tabla9 = rev8 ? tablaDeDecisiones(rev8) : "";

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
      subpaso === "1A" && leerTablaTopicos(paso!.resultado!) ? (
        <EditorTopicos
          tabla={leerTablaTopicos(paso!.resultado!)!}
          editable={puedeCoordinar && !aprobado && paso!.estado !== "corriendo"}
          ocupado={ocupado}
          onGuardar={(md) => patch({ resultado: md })}
        />
      ) : subpaso === "7" && leerTablaTopicos(paso!.resultado!) ? (
        // Prellenado: lápiz para editar cada fila, bote de basura y selección para borrar varias.
        <EditorTopicos
          tabla={leerTablaTopicos(paso!.resultado!)!}
          editable={puedeCoordinar && !aprobado && paso!.estado !== "corriendo"}
          ocupado={ocupado}
          onGuardar={(md) => patch({ resultado: md })}
          nombre="fila"
          nombres="filas"
          rotulo={(f) => `${f[0] ?? ""} · ${f[1] ?? ""}`.slice(0, 120)}
          opciones={{ 5: ["Dicho con claridad", "Dicho parcialmente", "No se discutió", "Hay posturas distintas"] }}
        />
      ) : subpaso === "11" ? (
        <div className="flex flex-col gap-4">
          <Markdown texto={partesDe11(paso!.resultado).version} />
          {partesDe11(paso!.resultado).cambios && (
            <details className="rounded-[10px] border border-border p-3">
              <summary className="cursor-pointer text-sm font-medium text-foreground">
                Qué cambió y qué no se aplicó (para ti; no va en el documento final)
              </summary>
              <div className="mt-3 overflow-x-auto">
                <Markdown texto={partesDe11(paso!.resultado).cambios} />
              </div>
            </details>
          )}
        </div>
      ) : subpaso === "4" && partesDelPaso4(paso!.resultado).cuadro ? (
        // El cuadro resumen va arriba; el detalle por tópico, debajo.
        <div className="flex flex-col gap-5">
          <div className="overflow-x-auto">
            <Markdown texto={partesDelPaso4(paso!.resultado).cuadro} />
          </div>
          {partesDelPaso4(paso!.resultado).detalle && (
            <div className="flex flex-col gap-2 border-t border-border pt-4">
              <p className="text-sm font-medium text-foreground">Detalle por tópico</p>
              <div className="overflow-x-auto">
                <Markdown texto={partesDelPaso4(paso!.resultado).detalle} />
              </div>
            </div>
          )}
        </div>
      ) : subpaso === "9A" ? (
        <div className="flex flex-col gap-3">
          <div className="inline-flex self-start rounded-[10px] border border-border p-0.5 text-sm" role="tablist" aria-label="Vista del papel de trabajo">
            {(
              [
                ["papel", "Papel de trabajo"],
                ["tabla", "Tabla de decisiones"],
              ] as const
            ).map(([v, t]) => (
              <button
                key={v}
                role="tab"
                aria-selected={vista9 === v}
                onClick={() => setVista9(v)}
                className={`rounded-[8px] px-3 py-1.5 font-medium ${vista9 === v ? "bg-foreground text-white" : "text-foreground-muted"}`}
              >
                {t}
              </button>
            ))}
          </div>
          {vista9 === "papel" ? (
            <Markdown texto={paso!.resultado!} />
          ) : tabla9 ? (
            <div className="overflow-x-auto">
              <Markdown texto={tabla9} />
            </div>
          ) : (
            <p className="text-sm text-foreground-muted">Todavía no hay decisiones validadas en el paso 8.</p>
          )}
        </div>
      ) : (
        <Markdown texto={paso!.resultado!} />
      )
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
        <Etiqueta paso={paso} autoAprobar={!!def.autoAprobar} />
      </div>

      {def.autoAprobar && paso?.estado === "aprobado" && !paso.desactualizado && (
        <p className="rounded-[10px] border border-verde bg-surface p-3 text-sm font-medium text-verde">
          ✔ Paso {def.subpaso} · {def.titulo} — Completado
        </p>
      )}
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
        <div className="flex items-center gap-3 rounded-[10px] border border-border bg-surface p-3">
          <span
            aria-hidden="true"
            className="h-5 w-5 shrink-0 rounded-full border-2 border-border border-t-foreground animate-spin"
          />
          <p className="text-sm text-foreground">
            Este paso se está corriendo. Puede tardar varios minutos; el resultado aparecerá aquí al
            terminar.
          </p>
        </div>
      )}

      {subpaso === "4" && puedeCoordinar && paso?.estado !== "corriendo" && !corriendo && (
        <CuadroPropio corridaId={corridaId} hayResultado={tieneResultado} onCambio={onCambio} />
      )}

      {subpaso === "1A" && puedeCoordinar && paso?.estado !== "corriendo" && !corriendo && (
        <TopicosPropios corridaId={corridaId} hayLista={tieneResultado} onCambio={onCambio} />
      )}

      {subpaso === "5" && puedeCoordinar && paso?.estado !== "corriendo" && !corriendo && (
        <AlternativaPreguntas
          corridaId={corridaId}
          sinPreguntas={esSinPreguntas(paso?.resultado)}
          hayPreguntas={tieneResultado}
          transcripcion={
            detalle.insumos
              .filter((i) => i.tipo === "transcripcion")
              .map((i) => ({ nombre: i.nombre, caracteres: i.caracteres }))[0] ?? null
          }
          onCambio={onCambio}
        />
      )}

      {puedeCoordinar && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              if (
                tieneResultado &&
                !confirm(
                  "Volver a correr reemplaza el resultado de este paso y marca como desactualizados los pasos siguientes (no se borran; los vuelves a correr cuando quieras). ¿Continuar?"
                )
              )
                return;
              void correr();
            }}
            disabled={corriendo || !disp.puede || ocupado}
            className={`${BOTON} bg-foreground text-white`}
          >
            {corriendo ? "Corriendo…" : tieneResultado ? "Volver a correr" : "Correr paso"}
          </button>
          {paso?.estado === "corriendo" && paso.obsoleto && tieneResultado && (
            <button
              onClick={() => correr(true)}
              disabled={corriendo || ocupado}
              className={`${BOTON} border border-border text-foreground`}
            >
              Continuar donde se quedó
            </button>
          )}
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
        <p className="text-xs text-foreground-muted">
          {disp.motivo}
          {subpaso === "7" && !detalle.insumos.some((i) => i.tipo === "transcripcion")
            ? " Se carga en la pestaña 6 · Reunión."
            : ""}
        </p>
      )}
      {esFinal && tieneResultado && puedeCoordinar && (
        <div className="flex flex-col gap-2">
          {(subpaso === "9A"
            ? [
                { parte: "borrador", texto: "Descargar el papel de trabajo (para el equipo):" },
                ...(tabla9 ? [{ parte: "tabla", texto: "Descargar la tabla de decisiones:" }] : []),
              ]
            : [
                {
                  parte: subpaso === "9B" ? "anexo" : "conclusion",
                  texto: aprobado ? "Descargar:" : "Descargar (sin aprobar):",
                },
              ]
          ).map((d) => (
            <div key={d.parte} className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-foreground-muted">{d.texto}</span>
              {(["docx", "pdf"] as const).map((f) => (
                <a
                  key={f}
                  href={`/api/consenso/corridas/${corridaId}/descargar?parte=${d.parte}&formato=${f}`}
                  className={`${BOTON} border border-border text-foreground`}
                >
                  {f === "docx" ? "Word (.docx)" : "PDF"}
                </a>
              ))}
            </div>
          ))}
        </div>
      )}

      {corriendo && (
        <CargandoPaso
          titulo={`Paso ${def.subpaso} · ${def.titulo}`}
          segundos={seg}
          caracteres={vivo.length}
          vuelta={vuelta}
          vivo={vivo}
        />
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

      {(subpaso === "9A" || subpaso === "11") && tieneResultado && !corriendo && (
        <p className="border-t border-border pt-3 text-sm text-foreground-muted">
          Firma: <span className="font-medium text-foreground">{detalle.corrida.responsable_nombre}</span>{" "}
          (responsable de la dimensión)
        </p>
      )}
      {subpaso === "9A" && aprobado && (
        <p className="text-xs text-verde">
          ✔ Borrador aprobado: pasa al paso 10 para que el equipo lo comente. Las personas elegidas reciben un aviso.
        </p>
      )}
      {subpaso === "11" && aprobado && (
        <p className="text-xs text-verde">
          ✔ Versión corregida aprobada: la corrida queda «Completada» y la pueden ver docentes y profesionales. Ya puede
          entrar al compilado (paso 12).
        </p>
      )}

      {mostrarNotas && tieneResultado && (
        <NotasPaso
          titulo={subpaso === "4" ? "Notas manuales (conclusiones de la reunión, por tópico)" : "Notas de la reunión (por pregunta)"}
          ejemplo="Ej.: Tópico 3 · sí se queda; Tópico 5 · se mueve a anexos"
          guardadas={paso?.notas ?? ""}
          puedeEditar={puedeCoordinar}
          ocupado={ocupado}
          onGuardar={(t) => patch({ notas: t })}
        />
      )}
    </section>
  );
}
