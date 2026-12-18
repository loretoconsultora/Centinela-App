"use client";

import { useState } from "react";

const campo = "w-full rounded-[10px] border border-border bg-background px-3 py-2 text-sm text-foreground";
const BOTON = "rounded-[10px] px-3.5 py-2 text-sm font-medium transition disabled:opacity-40";

// Paso 5: si las preguntas generadas no se trabajaron con el equipo, hay dos salidas:
// cargar las preguntas propias, o no usar preguntas y sacar las respuestas directo
// de la transcripción de la reunión.
export function AlternativaPreguntas({
  corridaId,
  sinPreguntas,
  onCambio,
}: {
  corridaId: string;
  sinPreguntas: boolean;
  onCambio: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [propias, setPropias] = useState(false);
  const [texto, setTexto] = useState("");
  const [link, setLink] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(cuerpo: FormData) {
    setError(null);
    setOcupado(true);
    try {
      const res = await fetch(`/api/consenso/corridas/${corridaId}/pasos/5/alternativa`, { method: "POST", body: cuerpo });
      const data = await res.json().catch(() => null);
      if (!res.ok) return setError(data?.error || `No se pudo guardar (código ${res.status}).`);
      setAbierto(false);
      setPropias(false);
      setTexto("");
      setLink("");
      setArchivo(null);
      onCambio();
    } catch {
      setError("Error de conexión.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="rounded-[10px] border border-border p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm font-medium text-foreground">
            {sinPreguntas ? "Este paso se salta: se trabaja directo con la transcripción" : "¿Estas preguntas no se trabajaron con el equipo?"}
          </p>
          <p className="text-xs text-foreground-muted">
            Si la reunión se hizo antes de tener estas preguntas (o con otras), puedes cargar las tuyas o usar solo la
            transcripción.
          </p>
        </div>
        {!abierto && (
          <button onClick={() => setAbierto(true)} className={`${BOTON} border border-border text-foreground`}>
            {sinPreguntas ? "Cambiar" : "Ver opciones"}
          </button>
        )}
      </div>

      {abierto && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              disabled={ocupado}
              onClick={() => {
                const f = new FormData();
                f.set("modo", "sin_preguntas");
                void enviar(f);
              }}
              className={`${BOTON} bg-foreground text-white`}
            >
              Usar solo la transcripción (sin preguntas)
            </button>
            <button onClick={() => setPropias(!propias)} className={`${BOTON} border border-border text-foreground`}>
              Cargar mis propias preguntas
            </button>
            <button onClick={() => setAbierto(false)} className="text-sm text-foreground-muted underline underline-offset-2">
              Cerrar
            </button>
          </div>
          <p className="text-xs text-foreground-muted">
            «Solo la transcripción»: el paso 7 ordena lo dicho en la reunión por tópico, sin preguntas previas. Necesitas
            cargar la transcripción en la pestaña 6 · Reunión.
          </p>

          {propias && (
            <div className="flex flex-col gap-2 border-t border-border pt-3">
              <textarea
                className={`${campo} min-h-32`}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Pega aquí tus preguntas, por tópico"
              />
              <input className={campo} value={link} onChange={(e) => setLink(e.target.value)} placeholder="…o pega el link de un Google Doc" />
              <input type="file" accept=".docx,.pdf,.txt,.md" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} className="text-sm" />
              <button
                disabled={ocupado || (!texto.trim() && !link.trim() && !archivo)}
                onClick={() => {
                  const f = new FormData();
                  f.set("modo", "propias");
                  f.set("texto", texto);
                  f.set("link", link);
                  if (archivo) f.set("archivo", archivo);
                  void enviar(f);
                }}
                className={`${BOTON} border border-verde text-verde self-start`}
              >
                {ocupado ? "Guardando…" : "Guardar mis preguntas"}
              </button>
              <p className="text-xs text-foreground-muted">Después las revisas y las apruebas como cualquier otro paso.</p>
            </div>
          )}
        </div>
      )}
      {error && <p className="text-sm text-rojo">{error}</p>}
    </div>
  );
}
