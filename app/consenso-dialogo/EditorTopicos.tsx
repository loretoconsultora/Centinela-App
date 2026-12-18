"use client";

import { useEffect, useRef, useState } from "react";
import { Markdown } from "@/app/components/Markdown";
import { BOTON_ICONO, IconoBasura, IconoLapiz } from "@/app/consenso-dialogo/Iconos";
import {
  agregarFila,
  cambiarFila,
  escribirTablaTopicos,
  quitarFila,
  quitarFilas,
  type TablaTopicos,
} from "@/lib/consenso/topicos";

const campo = "w-full rounded-[8px] border border-border bg-background px-2 py-1.5 text-sm text-foreground";

// Paso 1A: la lista de tópicos con un lápiz (editar) y un bote de basura (borrar) por fila.
// Cada cambio se guarda de inmediato. Cuando el paso está aprobado, se muestra sin controles.
export function EditorTopicos({
  tabla,
  editable,
  ocupado,
  onGuardar,
}: {
  tabla: TablaTopicos;
  editable: boolean;
  ocupado: boolean;
  onGuardar: (markdown: string) => Promise<boolean>;
}) {
  const [editando, setEditando] = useState<number | null>(null);
  const [valores, setValores] = useState<string[]>([]);
  const [nueva, setNueva] = useState(false);
  // Selección para borrar varios tópicos a la vez.
  const [marcados, setMarcados] = useState<Set<number>>(new Set());
  const casillaTodos = useRef<HTMLInputElement>(null);
  const total = tabla.filas.length;
  const todos = total > 0 && marcados.size === total;
  // Si la tabla cambió (se borró o se recargó), la selección ya no aplica.
  const [totalPrevio, setTotalPrevio] = useState(total);
  if (totalPrevio !== total) {
    setTotalPrevio(total);
    setMarcados(new Set());
  }
  useEffect(() => {
    if (casillaTodos.current) casillaTodos.current.indeterminate = marcados.size > 0 && marcados.size < total;
  }, [marcados, total]);
  const columnaNumero = /^(n\.?\s*[º°o]|#|n[úu]m)/i.test(tabla.encabezado[0] ?? "");
  const primeraEditable = columnaNumero ? 1 : 0;

  async function guardar(t: TablaTopicos) {
    return onGuardar(escribirTablaTopicos(t));
  }

  return (
    <div className="flex flex-col gap-3">
      {tabla.antes && <Markdown texto={tabla.antes} />}
      {editable && total > 0 && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2 text-foreground">
            <input
              type="checkbox"
              checked={todos}
              disabled={ocupado}
              onChange={(e) => setMarcados(e.target.checked ? new Set(tabla.filas.map((_, i) => i)) : new Set())}
            />
            Seleccionar todos
          </label>
          <span className="text-xs text-foreground-muted">
            {marcados.size === 0 ? "Marca los tópicos que quieras borrar." : `${marcados.size} de ${total} seleccionados`}
          </span>
          {marcados.size > 0 && (
            <>
              <button
                disabled={ocupado}
                onClick={async () => {
                  const n = marcados.size;
                  const aviso =
                    n === total
                      ? `¿Borrar TODOS los tópicos (${n})? La lista quedará vacía.`
                      : `¿Borrar ${n} tópico${n === 1 ? "" : "s"} seleccionado${n === 1 ? "" : "s"}?`;
                  if (confirm(aviso) && (await guardar(quitarFilas(tabla, [...marcados])))) setMarcados(new Set());
                }}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-rojo px-3 py-1.5 text-xs font-medium text-rojo disabled:opacity-40"
              >
                <IconoBasura /> Borrar seleccionados ({marcados.size})
              </button>
              <button onClick={() => setMarcados(new Set())} className="text-xs text-foreground-muted underline underline-offset-2">
                Quitar selección
              </button>
            </>
          )}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="text-left text-xs text-foreground-muted">
              {editable && (
                <th className="border-b border-border px-2 py-2 w-8">
                  <input
                    ref={casillaTodos}
                    type="checkbox"
                    aria-label="Seleccionar todos los tópicos"
                    checked={todos}
                    disabled={ocupado}
                    onChange={(e) => setMarcados(e.target.checked ? new Set(tabla.filas.map((_, i) => i)) : new Set())}
                  />
                </th>
              )}
              {tabla.encabezado.map((h, i) => (
                <th key={i} className="border-b border-border px-2 py-2 font-medium">{h}</th>
              ))}
              {editable && <th className="border-b border-border px-2 py-2" />}
            </tr>
          </thead>
          <tbody>
            {tabla.filas.map((fila, n) => (
              <tr key={n} className={`align-top border-b border-border ${marcados.has(n) ? "bg-surface" : ""}`}>
                {editable && (
                  <td className="px-2 py-2">
                    <input
                      type="checkbox"
                      aria-label={`Seleccionar el tópico ${fila[primeraEditable]}`}
                      checked={marcados.has(n)}
                      disabled={ocupado}
                      onChange={(e) => {
                        const s = new Set(marcados);
                        if (e.target.checked) s.add(n);
                        else s.delete(n);
                        setMarcados(s);
                      }}
                    />
                  </td>
                )}
                {editando === n ? (
                  <>
                    {fila.map((celda, c) => (
                      <td key={c} className="px-2 py-2">
                        {c < primeraEditable ? (
                          celda
                        ) : (
                          <textarea
                            className={`${campo} min-h-16`}
                            value={valores[c] ?? ""}
                            onChange={(e) => setValores(valores.map((v, k) => (k === c ? e.target.value : v)))}
                          />
                        )}
                      </td>
                    ))}
                    <td className="px-2 py-2 whitespace-nowrap">
                      <button
                        disabled={ocupado || !(valores[primeraEditable] ?? "").trim()}
                        onClick={async () => {
                          if (await guardar(cambiarFila(tabla, n, valores))) setEditando(null);
                        }}
                        className="rounded-[8px] bg-foreground px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-40"
                      >
                        Guardar
                      </button>{" "}
                      <button onClick={() => setEditando(null)} className="text-xs text-foreground-muted underline underline-offset-2">
                        Cancelar
                      </button>
                    </td>
                  </>
                ) : (
                  <>
                    {fila.map((celda, c) => (
                      <td key={c} className="px-2 py-2 text-foreground">{celda}</td>
                    ))}
                    {editable && (
                      <td className="px-2 py-2 whitespace-nowrap">
                        <div className="flex gap-1.5">
                          <button
                            title="Editar este tópico"
                            aria-label={`Editar el tópico ${fila[primeraEditable]}`}
                            disabled={ocupado}
                            onClick={() => {
                              setEditando(n);
                              setValores(fila);
                              setNueva(false);
                            }}
                            className={BOTON_ICONO}
                          >
                            <IconoLapiz />
                          </button>
                          <button
                            title="Borrar este tópico"
                            aria-label={`Borrar el tópico ${fila[primeraEditable]}`}
                            disabled={ocupado}
                            onClick={async () => {
                              if (confirm(`¿Borrar el tópico «${fila[primeraEditable]}»?`)) await guardar(quitarFila(tabla, n));
                            }}
                            className={BOTON_ICONO}
                          >
                            <IconoBasura />
                          </button>
                        </div>
                      </td>
                    )}
                  </>
                )}
              </tr>
            ))}
            {nueva && (
              <tr className="align-top border-b border-border">
                {editable && <td />}
                {tabla.encabezado.map((_, c) => (
                  <td key={c} className="px-2 py-2">
                    {c < primeraEditable ? (
                      "·"
                    ) : (
                      <textarea
                        className={`${campo} min-h-16`}
                        value={valores[c] ?? ""}
                        placeholder={tabla.encabezado[c]}
                        onChange={(e) => {
                          const v = [...valores];
                          while (v.length < tabla.encabezado.length) v.push("");
                          v[c] = e.target.value;
                          setValores(v);
                        }}
                      />
                    )}
                  </td>
                ))}
                <td className="px-2 py-2 whitespace-nowrap">
                  <button
                    disabled={ocupado || !(valores[primeraEditable] ?? "").trim()}
                    onClick={async () => {
                      const v = tabla.encabezado.map((_, c) => valores[c] ?? "");
                      if (await guardar(agregarFila(tabla, v))) {
                        setNueva(false);
                        setValores([]);
                      }
                    }}
                    className="rounded-[8px] bg-foreground px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-40"
                  >
                    Agregar
                  </button>{" "}
                  <button onClick={() => setNueva(false)} className="text-xs text-foreground-muted underline underline-offset-2">
                    Cancelar
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {editable && !nueva && editando === null && (
        <button
          disabled={ocupado}
          onClick={() => {
            setNueva(true);
            setValores(tabla.encabezado.map(() => ""));
          }}
          className="self-start rounded-[10px] border border-border px-3 py-1.5 text-xs font-medium text-foreground"
        >
          + Agregar un tópico
        </button>
      )}
      {tabla.despues && (
        <div className="overflow-x-auto">
          <Markdown texto={tabla.despues} />
        </div>
      )}
    </div>
  );
}
