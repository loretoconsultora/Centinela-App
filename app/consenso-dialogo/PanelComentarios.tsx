"use client";

import { useEffect, useState } from "react";
import { SelectorRevisores } from "@/app/consenso-dialogo/SelectorRevisores";
import type { CorridaDetalle } from "@/lib/consenso/tipos";

const BOTON = "rounded-[10px] px-3.5 py-2 text-sm font-medium transition disabled:opacity-40";
const campo = "w-full rounded-[10px] border border-border bg-background px-3 py-2 text-sm text-foreground";

// Paso 10 · Comentarios del equipo (vista de la coordinación): a quién se le comparte el
// borrador, los comentarios que llegaron (en la plataforma o en archivos Word de quienes
// revisan sin conexión) y el cierre de la ronda.
export function PanelComentarios({ detalle, onCambio }: { detalle: CorridaDetalle; onCambio: () => void }) {
  const corridaId = detalle.corrida.id;
  const paso9 = detalle.pasos.find((p) => p.subpaso === "9A");
  const paso10 = detalle.pasos.find((p) => p.subpaso === "10");
  const borradorListo = paso9?.estado === "aprobado" && !paso9.desactualizado;
  const cerrada = paso10?.estado === "aprobado" && !paso10.desactualizado;
  const finalAprobada = detalle.pasos.some((p) => p.subpaso === "11" && p.estado === "aprobado" && !p.desactualizado);

  const [personas, setPersonas] = useState<{ id: string; nombre: string }[]>([]);
  const [elegidas, setElegidas] = useState<string[] | null>(null);
  const actuales = detalle.revisores.map((r) => r.id);
  const seleccion = elegidas ?? actuales;
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [texto, setTexto] = useState("");
  const [seccion, setSeccion] = useState("");
  const [autorArchivo, setAutorArchivo] = useState("");
  const [seccionArchivo, setSeccionArchivo] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);

  useEffect(() => {
    fetch("/api/consenso/dimensiones")
      .then((r) => r.json())
      .then((d) => setPersonas(d.profesionales ?? []))
      .catch(() => {});
  }, []);
  // Quienes ya estaban elegidas y no aparecen en la lista (por ejemplo, núcleo) se conservan.
  const lista = [...personas, ...detalle.revisores.filter((r) => !personas.some((p) => p.id === r.id))];

  async function llamar(url: string, init: RequestInit): Promise<boolean> {
    setError(null);
    setOcupado(true);
    try {
      const res = await fetch(url, init);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo completar la acción.");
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
  const json = (method: string, cuerpo: unknown): RequestInit => ({
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
  });

  const abierta = borradorListo && !cerrada && !finalAprobada;

  return (
    <section className="card card-lg p-5 sm:p-6 flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-foreground">Paso 10 · Comentarios del equipo</h3>
          <p className="text-xs text-foreground-muted mt-0.5">
            El equipo lee el borrador (paso 9) y deja sus comentarios. Después, en el paso 11, tú validas cuáles entran.
          </p>
        </div>
        <span className={`text-xs ${cerrada ? "font-medium text-verde" : "text-[#8a6d00]"}`}>
          {!borradorListo ? "Esperando el borrador" : cerrada ? "Comentarios cerrados ✔" : "Abierta a comentarios"}
        </span>
      </div>

      {!borradorListo && (
        <p className="rounded-[10px] border border-border bg-surface p-3 text-sm text-foreground-muted">
          Este paso se abre cuando apruebes el borrador en el paso 9 (Borrador). Mientras tanto puedes elegir quiénes podrán
          comentar.
        </p>
      )}
      {paso10?.desactualizado && (
        <p className="rounded-[10px] border border-border bg-surface p-3 text-xs text-[#8a6d00]">
          El borrador cambió después de esta ronda. Revisa si los comentarios siguen vigentes y vuelve a cerrar la ronda.
        </p>
      )}
      {error && <p className="text-sm text-rojo">{error}</p>}

      <div className="flex flex-col gap-2 border-t border-border pt-4">
        <p className="text-sm font-medium text-foreground">¿Quiénes pueden comentar?</p>
        <SelectorRevisores personas={lista} elegidas={seleccion} onCambio={setElegidas} />
        <button
          disabled={ocupado || elegidas === null}
          onClick={async () => {
            if (await llamar(`/api/consenso/corridas/${corridaId}`, json("PATCH", { revisores: seleccion }))) setElegidas(null);
          }}
          className={`${BOTON} border border-border text-foreground self-start`}
        >
          Guardar lista{borradorListo && !cerrada ? " y avisar a las nuevas" : ""}
        </button>
      </div>

      {borradorListo && (
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <p className="text-sm font-medium text-foreground">Para quien revisa sin conexión</p>
          <p className="text-xs text-foreground-muted">
            Descarga el borrador y la plantilla, y mándalos por el medio que uses. Cuando te devuelvan la plantilla llena,
            súbela abajo.
          </p>
          <div className="flex flex-wrap gap-2">
            <a href={`/api/consenso/corridas/${corridaId}/descargar?parte=borrador&formato=docx`} className={`${BOTON} border border-border text-foreground`}>
              Borrador (Word)
            </a>
            <a href={`/api/consenso/corridas/${corridaId}/descargar?parte=plantilla&formato=docx`} className={`${BOTON} border border-border text-foreground`}>
              Plantilla de comentarios (Word)
            </a>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-border pt-4">
        <p className="text-sm font-medium text-foreground">
          Comentarios recibidos ({detalle.comentarios.length})
        </p>
        {detalle.comentarios.length === 0 && (
          <p className="text-sm text-foreground-muted">Todavía no hay comentarios.</p>
        )}
        <ul className="flex flex-col gap-3">
          {detalle.comentarios.map((c) => (
            <li key={c.id} className="rounded-[10px] border border-border p-3 flex flex-col gap-1.5">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <p className="text-sm font-medium text-foreground">
                  {c.autor_nombre}
                  <span className="ml-2 rounded-full border border-border px-2 py-0.5 text-[11px] font-normal text-foreground-muted">
                    {c.origen === "archivo" ? `Archivo: ${c.archivo_nombre ?? "sin nombre"}` : "En la plataforma"}
                  </span>
                </p>
                {!finalAprobada && (
                  <button
                    disabled={ocupado}
                    onClick={() => {
                      if (confirm("¿Borrar este comentario?"))
                        llamar(`/api/consenso/corridas/${corridaId}/comentarios?cid=${c.id}`, { method: "DELETE" });
                    }}
                    className="text-xs text-foreground-muted underline underline-offset-2 hover:text-rojo"
                  >
                    Borrar
                  </button>
                )}
              </div>
              {c.seccion && <p className="text-xs text-foreground-muted">Apartado: {c.seccion}</p>}
              <p className="text-sm text-foreground whitespace-pre-wrap">
                {c.texto.length > 1200 ? `${c.texto.slice(0, 1200)}…` : c.texto}
              </p>
            </li>
          ))}
        </ul>
      </div>

      {abierta && (
        <div className="grid gap-5 border-t border-border pt-4 lg:grid-cols-2">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-foreground">Agregar un comentario</p>
            <input className={campo} value={seccion} onChange={(e) => setSeccion(e.target.value)} placeholder="Apartado o tópico (opcional)" maxLength={200} />
            <textarea className={`${campo} min-h-24`} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Comentario o redacción propuesta" />
            <button
              disabled={ocupado || texto.trim().length < 3}
              onClick={async () => {
                if (await llamar(`/api/consenso/corridas/${corridaId}/comentarios`, json("POST", { texto, seccion }))) {
                  setTexto("");
                  setSeccion("");
                }
              }}
              className={`${BOTON} border border-border text-foreground self-start`}
            >
              Agregar comentario
            </button>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-foreground">Cargar un archivo de quien revisó sin conexión</p>
            <input className={campo} value={autorArchivo} onChange={(e) => setAutorArchivo(e.target.value)} placeholder="Nombre de quien lo escribió *" maxLength={120} />
            <input className={campo} value={seccionArchivo} onChange={(e) => setSeccionArchivo(e.target.value)} placeholder="Apartado o tópico (opcional)" maxLength={200} />
            <input type="file" accept=".docx,.pdf,.txt,.md" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} className="text-sm" />
            <p className="text-xs text-foreground-muted">
              Sube solo lo que quieras que se tome en cuenta. Word, PDF o texto, hasta 4 MB.
            </p>
            <button
              disabled={ocupado || !archivo || autorArchivo.trim().length < 2}
              onClick={async () => {
                const form = new FormData();
                form.set("archivo", archivo!);
                form.set("autor_nombre", autorArchivo.trim());
                form.set("seccion", seccionArchivo.trim());
                if (await llamar(`/api/consenso/corridas/${corridaId}/comentarios`, { method: "POST", body: form })) {
                  setArchivo(null);
                  setAutorArchivo("");
                  setSeccionArchivo("");
                }
              }}
              className={`${BOTON} border border-border text-foreground self-start`}
            >
              {ocupado ? "Leyendo el archivo…" : "Subir archivo"}
            </button>
          </div>
        </div>
      )}

      {borradorListo && !finalAprobada && (
        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
          {!cerrada ? (
            <button
              disabled={ocupado}
              onClick={() => llamar(`/api/consenso/corridas/${corridaId}/pasos/10`, json("PATCH", { accion: "aprobar" }))}
              className={`${BOTON} border border-verde text-verde`}
            >
              Cerrar comentarios y pasar a validar
            </button>
          ) : (
            <button
              disabled={ocupado}
              onClick={() => llamar(`/api/consenso/corridas/${corridaId}/pasos/10`, json("PATCH", { accion: "reabrir" }))}
              className={`${BOTON} border border-border text-foreground-muted`}
            >
              Reabrir comentarios
            </button>
          )}
          <p className="text-xs text-foreground-muted">
            Al cerrar, nadie más puede agregar comentarios y se habilita el paso 11.
          </p>
        </div>
      )}
    </section>
  );
}
