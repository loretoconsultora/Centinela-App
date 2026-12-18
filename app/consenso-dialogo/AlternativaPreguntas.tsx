"use client";

import { useState } from "react";

const campo = "w-full rounded-[10px] border border-border bg-background px-3 py-2 text-sm text-foreground";
const BOTON = "rounded-[10px] px-3.5 py-2 text-sm font-medium transition disabled:opacity-40";

interface Entrada {
  texto: string;
  link: string;
  archivo: File | null;
}
const vacia = (): Entrada => ({ texto: "", link: "", archivo: null });
const hay = (e: Entrada) => !!e.archivo || e.link.trim().length > 10 || e.texto.trim().length > 20;

// Formulario de una entrada: texto pegado, archivo o link.
function CamposEntrada({ valor, onCambio, placeholder }: { valor: Entrada; onCambio: (e: Entrada) => void; placeholder: string }) {
  return (
    <div className="flex flex-col gap-2">
      <textarea
        className={`${campo} min-h-28`}
        value={valor.texto}
        onChange={(e) => onCambio({ texto: e.target.value, link: "", archivo: null })}
        placeholder={placeholder}
      />
      <p className="text-xs text-foreground-muted">o sube un archivo, o pega el link de un Google Doc:</p>
      <input
        type="file"
        accept=".docx,.pdf,.txt,.md,.vtt,.srt"
        onChange={(e) => onCambio({ texto: "", link: "", archivo: e.target.files?.[0] ?? null })}
        className="text-sm"
      />
      <input
        className={campo}
        value={valor.link}
        onChange={(e) => onCambio({ texto: "", link: e.target.value, archivo: null })}
        placeholder="https://docs.google.com/document/…"
      />
    </div>
  );
}

// Paso 5: se pueden usar las dos cosas a la vez. La transcripción de la reunión (archivo, link o
// texto) y las preguntas detonadoras (añadirlas a mano, o trabajar solo con la transcripción).
export function AlternativaPreguntas({
  corridaId,
  sinPreguntas,
  hayPreguntas,
  transcripcion,
  onCambio,
}: {
  corridaId: string;
  sinPreguntas: boolean;
  /** Ya hay preguntas en el paso 5 (generadas o cargadas). */
  hayPreguntas: boolean;
  transcripcion: { nombre: string; caracteres: number } | null;
  onCambio: () => void;
}) {
  const [verTrans, setVerTrans] = useState(false);
  const [trans, setTrans] = useState<Entrada>(vacia());
  const [verPregs, setVerPregs] = useState(false);
  const [pregs, setPregs] = useState<Entrada>(vacia());
  const [agregar, setAgregar] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(url: string, cuerpo: FormData, alTerminar: () => void) {
    setError(null);
    setOcupado(true);
    try {
      const res = await fetch(url, { method: "POST", body: cuerpo });
      const data = await res.json().catch(() => null);
      if (!res.ok) return setError(data?.error || `No se pudo guardar (código ${res.status}).`);
      alTerminar();
      onCambio();
    } catch {
      setError("Error de conexión.");
    } finally {
      setOcupado(false);
    }
  }

  const cargarEn = (f: FormData, e: Entrada) => {
    if (e.archivo) f.set("archivo", e.archivo);
    else if (e.link.trim()) f.set("link", e.link.trim());
    else f.set("texto", e.texto);
  };

  return (
    <div className="rounded-[10px] border border-border p-4 flex flex-col gap-4">
      <div>
        <p className="text-sm font-medium text-foreground">Transcripción y preguntas detonadoras</p>
        <p className="text-xs text-foreground-muted">
          Si la reunión se hizo antes de tener estas preguntas (o con otras), puedes cargar la transcripción y añadir tus
          propias preguntas detonadoras. Las dos cosas se pueden usar a la vez.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-sm text-foreground">
            <span className="font-medium">Transcripción de la reunión:</span>{" "}
            {transcripcion ? (
              <span className="text-verde">
                cargada ({transcripcion.nombre}, {transcripcion.caracteres.toLocaleString("es-MX")} caracteres)
              </span>
            ) : (
              <span className="text-foreground-muted">todavía no hay</span>
            )}
          </p>
          {!verTrans && (
            <button onClick={() => setVerTrans(true)} className={`${BOTON} border border-border text-foreground`}>
              {transcripcion ? "Reemplazar transcripción" : "Cargar transcripción"}
            </button>
          )}
        </div>
        {verTrans && (
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <CamposEntrada valor={trans} onCambio={setTrans} placeholder="Pega aquí la transcripción de la reunión" />
            <div className="flex gap-2">
              <button
                disabled={ocupado || !hay(trans)}
                onClick={() => {
                  const f = new FormData();
                  f.set("tipo", "transcripcion");
                  cargarEn(f, trans);
                  void enviar(`/api/consenso/corridas/${corridaId}/insumos`, f, () => {
                    setVerTrans(false);
                    setTrans(vacia());
                  });
                }}
                className={`${BOTON} bg-foreground text-white`}
              >
                {ocupado ? "Guardando…" : "Guardar transcripción"}
              </button>
              <button onClick={() => setVerTrans(false)} className="text-sm text-foreground-muted underline underline-offset-2">
                Cancelar
              </button>
            </div>
            <p className="text-xs text-foreground-muted">También puedes cargarla en la pestaña 6 · Reunión: es la misma.</p>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-border pt-4">
        <p className="text-sm font-medium text-foreground">
          Preguntas detonadoras
          {sinPreguntas && <span className="font-normal text-foreground-muted"> · ahora: se trabaja solo con la transcripción</span>}
        </p>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setVerPregs(!verPregs)} className={`${BOTON} border border-border text-foreground`}>
            Añadir preguntas detonadoras
          </button>
          <button
            disabled={ocupado || sinPreguntas}
            onClick={() => {
              const f = new FormData();
              f.set("modo", "sin_preguntas");
              void enviar(`/api/consenso/corridas/${corridaId}/pasos/5/alternativa`, f, () => {});
            }}
            className={`${BOTON} border border-border text-foreground`}
          >
            Usar solo la transcripción (sin preguntas)
          </button>
        </div>
        <p className="text-xs text-foreground-muted">
          «Solo la transcripción»: el paso 7 ordena lo dicho en la reunión por tópico, sin preguntas previas.
        </p>
        {verPregs && (
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <CamposEntrada valor={pregs} onCambio={setPregs} placeholder="Pega aquí tus preguntas detonadoras, por tópico" />
            {hayPreguntas && !sinPreguntas && (
              <div className="flex flex-col gap-1 text-sm text-foreground">
                <label className="flex items-center gap-2">
                  <input type="radio" checked={agregar} onChange={() => setAgregar(true)} />
                  Agregarlas a las preguntas que ya hay
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" checked={!agregar} onChange={() => setAgregar(false)} />
                  Reemplazar las preguntas actuales
                </label>
              </div>
            )}
            <div className="flex gap-2">
              <button
                disabled={ocupado || !hay(pregs)}
                onClick={() => {
                  const f = new FormData();
                  f.set("modo", "propias");
                  f.set("accion", hayPreguntas && !sinPreguntas && agregar ? "agregar" : "reemplazar");
                  cargarEn(f, pregs);
                  void enviar(`/api/consenso/corridas/${corridaId}/pasos/5/alternativa`, f, () => {
                    setVerPregs(false);
                    setPregs(vacia());
                  });
                }}
                className={`${BOTON} border border-verde text-verde`}
              >
                {ocupado ? "Guardando…" : "Guardar preguntas"}
              </button>
              <button onClick={() => setVerPregs(false)} className="text-sm text-foreground-muted underline underline-offset-2">
                Cancelar
              </button>
            </div>
            <p className="text-xs text-foreground-muted">Después las revisas y las apruebas como cualquier otro paso.</p>
          </div>
        )}
      </div>
      {error && <p className="text-sm text-rojo">{error}</p>}
    </div>
  );
}
