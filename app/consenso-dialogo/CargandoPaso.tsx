"use client";

// Pantalla de «cargando» mientras la IA trabaja en un paso. Los pasos largos
// pueden pasar de 5 minutos: el contador de tiempo y el de caracteres que
// van creciendo muestran que el proceso sigue avanzando y no se trabó.
export function CargandoPaso({
  titulo,
  segundos,
  caracteres,
  vuelta,
  vivo,
}: {
  titulo: string;
  segundos: number;
  caracteres: number;
  vuelta: number;
  vivo: string;
}) {
  const mm = Math.floor(segundos / 60);
  const ss = String(segundos % 60).padStart(2, "0");
  const ultimas = vivo.split("\n").filter((l) => l.trim()).slice(-4).join("\n");

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-live="polite"
      aria-label={`Trabajando en ${titulo}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-6"
    >
      <div className="card card-lg w-full max-w-lg p-8 flex flex-col items-center gap-4 text-center">
        <span
          aria-hidden="true"
          className="h-12 w-12 rounded-full border-4 border-border border-t-foreground animate-spin"
        />
        <div>
          <p className="text-base font-semibold text-foreground">Trabajando en {titulo}</p>
          <p className="text-sm text-foreground-muted mt-1">
            Tiempo transcurrido: <span className="font-medium text-foreground tabular-nums">{mm}:{ss}</span>
          </p>
        </div>
        <p className="text-sm text-foreground">
          {caracteres > 0
            ? `Escribiendo el resultado… ${caracteres.toLocaleString("es-MX")} caracteres hasta ahora.`
            : "Leyendo el material y preparando el resultado…"}
        </p>
        <p className="text-xs text-foreground-muted">
          Los pasos largos pueden tardar varios minutos, incluso más de 5
          {vuelta > 0 ? " (el trabajo continúa por partes, es normal)" : ""}. Sigue trabajando
          aunque parezca lento; no cierres ni recargues esta pestaña.
        </p>
        {ultimas && (
          <pre className="w-full max-h-24 overflow-hidden rounded-[10px] bg-surface border border-border p-2 text-left text-[11px] whitespace-pre-wrap text-foreground-muted">
            {ultimas}
          </pre>
        )}
      </div>
    </div>
  );
}
