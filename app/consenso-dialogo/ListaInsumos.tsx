import { TIPO_INSUMO_LABEL, type InsumoResumen } from "@/lib/consenso/tipos";

// Documentos de origen de una corrida. Si vinieron de un link de Drive, se
// muestra el link para abrirlos; si fueron archivo o texto pegado, el nombre.
export function ListaInsumos({ insumos }: { insumos: InsumoResumen[] }) {
  if (insumos.length === 0) {
    return <p className="text-sm text-foreground-muted">No hay documentos de origen cargados.</p>;
  }
  return (
    <ul className="flex flex-col gap-2">
      {insumos.map((i) => (
        <li key={i.id} className="text-sm">
          <span className="text-foreground-muted">{TIPO_INSUMO_LABEL[i.tipo]}: </span>
          {i.origen_url ? (
            <a
              href={i.origen_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-foreground underline underline-offset-2 break-all"
            >
              {i.nombre === i.origen_url ? "Abrir documento" : i.nombre}
            </a>
          ) : (
            <span className="text-foreground">{i.nombre}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
