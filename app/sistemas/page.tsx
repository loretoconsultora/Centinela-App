"use client";

import { PlataformaShell } from "@/app/components/PlataformaShell";
import { TarjetaApp } from "@/app/components/TarjetaApp";
import { SISTEMAS } from "@/lib/sistemas";

// Sistemas de VTG que ya están corriendo o en desarrollo. Solo aparecen los
// registrados en lib/sistemas.ts; no se listan vacíos.
export default function SistemasPage() {
  return (
    <PlataformaShell app="sistemas">
      {() => (
        <>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Sistemas</h1>
            <p className="text-sm text-foreground-muted mt-1">
              Los sistemas de VTG que ya están corriendo o en desarrollo.
            </p>
          </div>
          {SISTEMAS.length === 0 ? (
            <div className="card card-lg p-6 max-w-xl">
              <p className="text-sm text-foreground">
                Todavía no hay sistemas en la plataforma. Cada sistema aparecerá aquí cuando esté
                corriendo o en desarrollo.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {SISTEMAS.map((s) => (
                <TarjetaApp
                  key={s.id}
                  href={`/sistemas/${s.id}`}
                  nombre={s.nombre}
                  descripcion={s.descripcion}
                  estado={s.estado}
                />
              ))}
            </div>
          )}
        </>
      )}
    </PlataformaShell>
  );
}
