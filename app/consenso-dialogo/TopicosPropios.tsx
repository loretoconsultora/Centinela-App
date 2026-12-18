"use client";

import { useState } from "react";

const campo = "w-full rounded-[10px] border border-border bg-background px-3 py-2 text-sm text-foreground";
const BOTON = "rounded-[10px] px-3.5 py-2 text-sm font-medium transition disabled:opacity-40";

// Paso 1A: alternativa a que la IA proponga los tópicos. Para dimensiones que ya se trabajaron,
// se cargan los tópicos propios (escritos, en archivo o en un Google Doc).
export function TopicosPropios({
  corridaId,
  hayLista,
  onCambio,
}: {
  corridaId: string;
  hayLista: boolean;
  onCambio: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [link, setLink] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar() {
    if (
      hayLista &&
      !confirm(
        "Esto reemplaza la lista de tópicos actual y marca como desactualizados los pasos siguientes (no se borran). ¿Continuar?"
      )
    )
      return;
    setError(null);
    setOcupado(true);
    try {
      const f = new FormData();
      if (archivo) f.set("archivo", archivo);
      else if (link.trim()) f.set("link", link.trim());
      else f.set("texto", texto);
      const res = await fetch(`/api/consenso/corridas/${corridaId}/pasos/1A/propios`, { method: "POST", body: f });
      const data = await res.json().catch(() => null);
      if (!res.ok) return setError(data?.error || `No se pudo guardar (código ${res.status}).`);
      setAbierto(false);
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
          <p className="text-sm font-medium text-foreground">¿Ya tienes los tópicos de esta dimensión?</p>
          <p className="text-xs text-foreground-muted">
            Si la dimensión ya se trabajó antes, carga tus tópicos en vez de que la IA los proponga. Después los puedes
            ajustar con el lápiz y el bote de basura y aprobarlos.
          </p>
        </div>
        {!abierto && (
          <button onClick={() => setAbierto(true)} className={`${BOTON} border border-border text-foreground`}>
            Cargar mis propios tópicos
          </button>
        )}
      </div>
      {abierto && (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <textarea
            className={`${campo} min-h-32`}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={"Un tópico por línea. Puede llevar descripción después de «:»\nEj.:\n1. Definición de inclusión: qué es y qué abarca\n2. Responsabilidad de la inclusión"}
          />
          <p className="text-xs text-foreground-muted">o sube un archivo, o pega el link de un Google Doc:</p>
          <input type="file" accept=".docx,.pdf,.txt,.md,.xlsx,.csv" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} className="text-sm" />
          <input className={campo} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/document/…" />
          {error && <p className="text-sm text-rojo">{error}</p>}
          <div className="flex gap-2">
            <button
              disabled={ocupado || (!archivo && link.trim().length < 10 && texto.trim().length < 3)}
              onClick={guardar}
              className={`${BOTON} bg-foreground text-white`}
            >
              {ocupado ? "Guardando…" : "Guardar mis tópicos"}
            </button>
            <button onClick={() => setAbierto(false)} className="text-sm text-foreground-muted underline underline-offset-2">
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
