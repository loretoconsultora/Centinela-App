"use client";

import { useEffect, useState } from "react";
import { ROL_LABEL, type PerfilEquipo } from "@/lib/roles";
import { APPS, esApp, type AppId } from "@/lib/apps";

// Matriz de accesos de la plataforma (persona × aplicación). Solo la ve la
// administradora. Las altas de personas y los roles se siguen haciendo en Supabase.
export function EquipoPanel() {
  const [equipo, setEquipo] = useState<PerfilEquipo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState<string | null>(null);

  async function alternarApp(p: PerfilEquipo, app: AppId) {
    const actuales = (p.apps ?? []).filter(esApp);
    const nuevas = actuales.includes(app) ? actuales.filter((a) => a !== app) : [...actuales, app];
    setGuardando(p.email);
    setError(null);
    try {
      const res = await fetch("/api/equipo", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: p.email, apps: nuevas }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo guardar el cambio.");
        return;
      }
      setEquipo((eq) => eq && eq.map((x) => (x.email === p.email ? { ...x, apps: nuevas } : x)));
    } catch {
      setError("Error de conexión.");
    } finally {
      setGuardando(null);
    }
  }

  useEffect(() => {
    fetch("/api/equipo")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) setError(data.error || "No se pudo cargar el equipo.");
        else setEquipo(data);
      })
      .catch(() => setError("Error de conexión."));
  }, []);

  return (
    <section className="card card-lg p-6 sm:p-8">
      <div className="mb-4">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">Matriz de accesos</h2>
        <p className="text-sm text-foreground-muted mt-0.5">
          Qué aplicaciones puede abrir cada persona. Marca o desmarca la casilla y se guarda al
          instante. Las administradoras ven todas. Los roles de cada persona se muestran como
          referencia.
        </p>
      </div>

      {error && <p className="text-sm text-rojo mb-3">{error}</p>}
      {!equipo && !error && <p className="text-sm text-foreground-muted">Cargando…</p>}

      {equipo && (
        <div className="overflow-x-auto -mx-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-foreground-muted">
                <th className="px-2 py-2 font-medium">Nombre</th>
                <th className="px-2 py-2 font-medium">Correo</th>
                <th className="px-2 py-2 font-medium">Roles</th>
                {APPS.map((a) => (
                  <th key={a.id} className="px-2 py-2 font-medium text-center">
                    {a.nombre}
                  </th>
                ))}
                <th className="px-2 py-2 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody>
              {equipo.map((p) => {
                const esAdminFila = p.roles.includes("administradora");
                return (
                  <tr key={p.email} className="border-t border-border align-top">
                    <td className="px-2 py-2.5 text-foreground">{p.nombre ?? "—"}</td>
                    <td className="px-2 py-2.5 text-foreground-muted">{p.email}</td>
                    <td className="px-2 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {p.roles.map((r) => (
                          <span
                            key={r}
                            className="rounded-full bg-surface border border-border px-2 py-0.5 text-xs text-foreground"
                          >
                            {ROL_LABEL[r]}
                          </span>
                        ))}
                      </div>
                    </td>
                    {APPS.map((a) => (
                      <td key={a.id} className="px-2 py-2.5 text-center">
                        <input
                          type="checkbox"
                          aria-label={`${a.nombre} para ${p.nombre ?? p.email}`}
                          checked={esAdminFila || (p.apps ?? []).includes(a.id)}
                          disabled={esAdminFila || guardando === p.email}
                          onChange={() => alternarApp(p, a.id)}
                        />
                      </td>
                    ))}
                    <td className="px-2 py-2.5 text-xs">
                      {!p.activo ? (
                        <span className="text-rojo">Inactiva</span>
                      ) : p.debe_cambiar_password ? (
                        <span className="text-[#8a6d00]">Pendiente de cambiar contraseña</span>
                      ) : (
                        <span className="text-verde">Activa</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
