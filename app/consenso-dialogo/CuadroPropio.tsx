"use client";

import { useState } from "react";

const campo = "w-full rounded-[10px] border border-border bg-background px-3 py-2 text-sm text-foreground";
const BOTON = "rounded-[10px] px-3.5 py-2 text-sm font-medium transition disabled:opacity-40";

// Paso 4 · opción 2: cargar a mano un cuadro resumen hecho fuera de la plataforma.
export function CuadroPropio({
  corridaId,
  hayResultado,
  onCambio,
}: {
  corridaId: string;
  hayResultado: boolean;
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
      hayResultado &&
      !confirm("Esto reemplaza el cuadro resumen actual y marca como desactualizados los pasos siguientes (no se borran). ¿Continuar?")
    )
      return;
    setError(null);
    setOcupado(true);
    try {
      const f = new FormData();
      if (archivo) f.set("archivo", archivo);
      else if (link.trim()) f.set("link", link.trim());
      else f.set("texto", texto);
      const res = await fetch(`/api/consenso/corridas/${corridaId}/pasos/4/cuadro-propio`, { method: "POST", body: f });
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
          <p className="text-sm font-medium text-foreground">¿El cuadro resumen se hizo fuera de la plataforma?</p>
          <p className="text-xs text-foreground-muted">
            Pega la tabla, sube un archivo o pega un link. Columnas: Tópico | Síntesis de las coincidencias | Síntesis de
            los desacuerdos y tensiones | Comentarios del encuentro online.
          </p>
        </div>
        {!abierto && (
          <button onClick={() => setAbierto(true)} className={`${BOTON} border border-border text-foreground`}>
            Cargar mi propio cuadro
          </button>
        )}
      </div>
      {abierto && (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <textarea
            className={`${campo} min-h-32`}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Pega aquí la tabla (cópiala desde Google Docs, Sheets o Excel)"
          />
          <p className="text-xs text-foreground-muted">o sube un archivo, o pega el link de un Google Doc o Sheet:</p>
          <input type="file" accept=".docx,.pdf,.txt,.md,.xlsx,.csv" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} className="text-sm" />
          <input className={campo} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/…" />
          {error && <p className="text-sm text-rojo">{error}</p>}
          <div className="flex gap-2">
            <button
              disabled={ocupado || (!archivo && link.trim().length < 10 && texto.trim().length < 20)}
              onClick={guardar}
              className={`${BOTON} bg-foreground text-white`}
            >
              {ocupado ? "Guardando…" : "Guardar mi cuadro"}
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
