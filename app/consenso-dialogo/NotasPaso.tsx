"use client";

import { useState } from "react";
import { BOTON_ICONO, IconoBasura, IconoLapiz } from "@/app/consenso-dialogo/Iconos";

// Notas manuales de un paso (4 o 5): se ven como texto, con un lápiz para anotar o
// editar y un bote de basura para borrarlas.
export function NotasPaso({
  titulo,
  ejemplo,
  guardadas,
  puedeEditar,
  ocupado,
  onGuardar,
}: {
  titulo: string;
  ejemplo: string;
  guardadas: string;
  puedeEditar: boolean;
  ocupado: boolean;
  onGuardar: (texto: string) => Promise<boolean>;
}) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState("");
  const hay = guardadas.trim().length > 0;

  return (
    <div className="flex flex-col gap-2 border-t border-border pt-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-foreground">{titulo}</p>
        {puedeEditar && !editando && (
          <div className="flex gap-1.5">
            <button
              title={hay ? "Editar las notas" : "Anotar"}
              aria-label={hay ? "Editar las notas" : "Anotar"}
              disabled={ocupado}
              onClick={() => {
                setTexto(guardadas);
                setEditando(true);
              }}
              className={BOTON_ICONO}
            >
              <IconoLapiz />
            </button>
            {hay && (
              <button
                title="Borrar las notas"
                aria-label="Borrar las notas"
                disabled={ocupado}
                onClick={async () => {
                  if (confirm("¿Borrar todas las notas de este paso?")) await onGuardar("");
                }}
                className={BOTON_ICONO}
              >
                <IconoBasura />
              </button>
            )}
          </div>
        )}
      </div>
      {editando ? (
        <div className="flex flex-col gap-2">
          <textarea
            autoFocus
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={ejemplo}
            className="w-full min-h-32 rounded-[10px] border border-border bg-background p-3 text-sm text-foreground"
          />
          <div className="flex gap-2">
            <button
              disabled={ocupado}
              onClick={async () => {
                if (await onGuardar(texto)) setEditando(false);
              }}
              className="rounded-[10px] bg-foreground px-3.5 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              Guardar notas
            </button>
            <button onClick={() => setEditando(false)} className="rounded-[10px] border border-border px-3.5 py-2 text-sm text-foreground-muted">
              Cancelar
            </button>
          </div>
        </div>
      ) : hay ? (
        <p className="text-sm text-foreground whitespace-pre-wrap rounded-[10px] bg-surface p-3">{guardadas}</p>
      ) : (
        <p className="text-sm text-foreground-muted">
          Sin notas todavía.{puedeEditar ? " Pulsa el lápiz para anotar." : ""}
        </p>
      )}
    </div>
  );
}
