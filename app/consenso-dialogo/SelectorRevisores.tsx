"use client";

// Casillas para elegir quiénes pueden comentar el borrador (paso 10).
export function SelectorRevisores({
  personas,
  elegidas,
  onCambio,
}: {
  personas: { id: string; nombre: string }[];
  elegidas: string[];
  onCambio: (ids: string[]) => void;
}) {
  if (personas.length === 0) {
    return (
      <p className="text-xs text-foreground-muted">
        Todavía no hay profesionales con acceso a este módulo. Se les da en «Equipo y accesos».
      </p>
    );
  }
  const alternar = (id: string) =>
    onCambio(elegidas.includes(id) ? elegidas.filter((x) => x !== id) : [...elegidas, id]);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-3 text-xs">
        <button type="button" onClick={() => onCambio(personas.map((p) => p.id))} className="underline underline-offset-2 text-foreground-muted hover:text-foreground">
          Marcar todas
        </button>
        <button type="button" onClick={() => onCambio([])} className="underline underline-offset-2 text-foreground-muted hover:text-foreground">
          Quitar todas
        </button>
      </div>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {personas.map((p) => (
          <li key={p.id}>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="checkbox" checked={elegidas.includes(p.id)} onChange={() => alternar(p.id)} />
              {p.nombre}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
