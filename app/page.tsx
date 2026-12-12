"use client";

import { PlataformaShell } from "@/app/components/PlataformaShell";
import { TarjetaApp } from "@/app/components/TarjetaApp";
import { puedeUsarApp } from "@/lib/acceso";
import { APPS } from "@/lib/apps";

// Home de la plataforma: una card por cada aplicación a la que la persona
// tiene acceso. Agregar una aplicación = agregar una entrada en lib/apps.ts.
export default function HomePage() {
  return (
    <PlataformaShell>
      {(perfil) => {
        const visibles = APPS.filter((a) => puedeUsarApp(perfil, a.id));
        return (
          <>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {perfil.nombre ? `Hola, ${perfil.nombre.split(" ")[0]}` : "Hola"}
              </h1>
              <p className="text-sm text-foreground-muted mt-1">
                Elige la aplicación con la que quieres trabajar.
              </p>
            </div>
            {visibles.length === 0 ? (
              <p className="text-sm text-foreground-muted">
                Tu cuenta todavía no tiene aplicaciones habilitadas. Escríbele a la Administradora.
              </p>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {visibles.map((a) => (
                  <TarjetaApp
                    key={a.id}
                    href={a.ruta}
                    nombre={a.nombre}
                    descripcion={a.descripcion}
                    estado={a.estado}
                    conLogo={a.id === "centinela"}
                  />
                ))}
                {perfil.roles.includes("administradora") && (
                  <TarjetaApp
                    href="/accesos"
                    nombre="Accesos"
                    descripcion="Matriz de quién puede usar cada aplicación de la plataforma."
                    estado="activa"
                  />
                )}
              </div>
            )}
          </>
        );
      }}
    </PlataformaShell>
  );
}
