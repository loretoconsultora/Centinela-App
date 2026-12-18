"use client";

import { useState } from "react";
import { TIPO_INSUMO_LABEL, type CorridaDetalle, type TipoInsumo } from "@/lib/consenso/tipos";

const campo = "w-full rounded-[10px] border border-border bg-background px-3 py-2 text-sm text-foreground";

export interface CampoInsumo {
  tipo: TipoInsumo;
  obligatorio: boolean;
  ayuda: string;
  /** Permite también pegar el texto directamente. */
  permiteTexto?: boolean;
}

export const CAMPOS_BASE: CampoInsumo[] = [
  { tipo: "debate", obligatorio: true, ayuda: "La tabla donde el equipo aporta. Es la base de todo el proceso." },
  { tipo: "planeacion_macro", obligatorio: false, ayuda: "Opcional: permite verificar los tópicos contra la planeación (paso 1B)." },
  { tipo: "ejes_transversales", obligatorio: false, ayuda: "Opcional: se usa junto con la planeación macro en el paso 1B." },
];

// Paso 6 (la reunión): lo que se dijo, para prellenar las respuestas en el paso 7.
export const CAMPOS_REUNION: CampoInsumo[] = [
  {
    tipo: "transcripcion",
    obligatorio: true,
    ayuda:
      "La transcripción de Meet o Zoom: link del Google Doc de Drive, o archivo .docx, .txt, .vtt, .srt o PDF.",
  },
  {
    tipo: "notas_manuales",
    obligatorio: false,
    ayuda: "Opcional: notas tomadas a mano en la reunión (link, archivo o texto pegado).",
    permiteTexto: true,
  },
  {
    tipo: "documento_apoyo",
    obligatorio: false,
    ayuda:
      "Opcional: otro documento que también responde preguntas o tópicos (por ejemplo, el documento de bienestar para el tópico 14). Link, archivo o texto pegado.",
    permiteTexto: true,
  },
  {
    tipo: "cuadro_previo",
    obligatorio: false,
    ayuda:
      "Opcional: el cuadro o las preguntas con respuestas que ya se trabajaron en la reunión con otra herramienta (por ejemplo, el paso 5 resuelto, con los comentarios del encuentro). Link, archivo o texto pegado.",
    permiteTexto: true,
  },
];

function Campo({
  corridaId,
  tipo,
  obligatorio,
  ayuda,
  permiteTexto,
  actual,
  puedeCoordinar,
  onCambio,
}: {
  corridaId: string;
  tipo: TipoInsumo;
  obligatorio: boolean;
  ayuda: string;
  permiteTexto?: boolean;
  actual: CorridaDetalle["insumos"][number] | undefined;
  puedeCoordinar: boolean;
  onCambio: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [link, setLink] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function subir() {
    setError(null);
    setEnviando(true);
    try {
      const form = new FormData();
      form.set("tipo", tipo);
      if (archivo) form.set("archivo", archivo);
      else if (link.trim()) form.set("link", link.trim());
      else form.set("texto", texto);
      const res = await fetch(`/api/consenso/corridas/${corridaId}/insumos`, { method: "POST", body: form });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        return setError(
          data?.error ||
            `El servidor no alcanzó a leer el documento (código ${res.status}). Si es un Google Doc muy grande, descárgalo como Word (.docx) y súbelo como archivo.`
        );
      }
      setLink("");
      setTexto("");
      setArchivo(null);
      setAbierto(false);
      onCambio();
    } catch {
      setError("Error de conexión.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="rounded-[10px] border border-border p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm font-medium text-foreground">
            {TIPO_INSUMO_LABEL[tipo]} {obligatorio && <span className="text-rojo">*</span>}
          </p>
          <p className="text-xs text-foreground-muted">{ayuda}</p>
        </div>
        {actual ? (
          <span className="text-xs text-verde">Cargado</span>
        ) : (
          <span className={`text-xs ${obligatorio ? "text-rojo" : "text-foreground-muted"}`}>
            {obligatorio ? "Falta cargarlo" : "No cargado"}
          </span>
        )}
      </div>
      {actual && (
        <p className="text-xs text-foreground-muted break-all">
          {actual.nombre} · {actual.caracteres.toLocaleString("es-MX")} caracteres
        </p>
      )}
      {actual?.advertencia && <p className="text-xs text-[#8a6d00]">{actual.advertencia}</p>}
      {puedeCoordinar && !abierto && (
        <button
          onClick={() => setAbierto(true)}
          className="self-start text-xs text-foreground underline underline-offset-2"
        >
          {actual ? "Reemplazar" : "Cargar"}
        </button>
      )}
      {abierto && (
        <div className="flex flex-col gap-2">
          <input
            className={campo}
            value={link}
            onChange={(e) => {
              setLink(e.target.value);
              setArchivo(null);
            }}
            placeholder="Link de Google Doc o de Drive"
          />
          <p className="text-xs text-foreground-muted">o sube un archivo (hasta 4 MB):</p>
          <input
            type="file"
            accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.md,.vtt,.srt"
            onChange={(e) => {
              setArchivo(e.target.files?.[0] ?? null);
              setLink("");
            }}
            className="text-sm"
          />
          {permiteTexto && (
            <>
              <p className="text-xs text-foreground-muted">o pega el texto:</p>
              <textarea
                className={`${campo} min-h-24`}
                value={texto}
                onChange={(e) => {
                  setTexto(e.target.value);
                  setLink("");
                  setArchivo(null);
                }}
                placeholder="Pega aquí las notas"
              />
            </>
          )}
          {error && <p className="text-xs text-rojo">{error}</p>}
          <div className="flex gap-2">
            <button
              onClick={subir}
              disabled={enviando || (!archivo && link.trim().length < 10 && texto.trim().length < 20)}
              className="rounded-[10px] bg-foreground px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
            >
              {enviando ? "Leyendo el documento…" : "Guardar"}
            </button>
            <button onClick={() => setAbierto(false)} className="text-xs text-foreground-muted">
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function InsumosPanel({
  detalle,
  onCambio,
  campos = CAMPOS_BASE,
}: {
  detalle: CorridaDetalle;
  onCambio: () => void;
  campos?: CampoInsumo[];
}) {
  return (
    <section className={`grid gap-3 ${campos.length >= 3 ? "lg:grid-cols-3" : "sm:grid-cols-2"}`}>
      {campos.map((c) => (
        <Campo
          key={c.tipo}
          corridaId={detalle.corrida.id}
          tipo={c.tipo}
          obligatorio={c.obligatorio}
          ayuda={c.ayuda}
          permiteTexto={c.permiteTexto}
          actual={detalle.insumos.find((i) => i.tipo === c.tipo)}
          puedeCoordinar={detalle.puedeCoordinar}
          onCambio={onCambio}
        />
      ))}
    </section>
  );
}
