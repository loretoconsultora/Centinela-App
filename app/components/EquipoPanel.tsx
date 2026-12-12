"use client";

import { useEffect, useState } from "react";
import { ROL_LABEL, type PerfilEquipo } from "@/lib/roles";
import { APPS, esApp, type AppId } from "@/lib/apps";

// Vista de Administradora: quién tiene acceso y con qué rol.
// Por ahora es de solo lectura; las altas y cambios se hacen en Supabase.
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
        <h2 className="text-lg font-semibold tracking-tight text-foreground">Equipo y accesos</h2>
        <p className="text-sm text-foreground-muted mt-0.5">
          Personas con acceso a la plataforma, el rol de cada una y las aplicaciones que tiene habilitadas (se cambian con las casillas).
        </p>
      </div>

      {error && <p className="text-sm text-rojo">{error}</p>}
      {!equipo && !error && <p className="text-sm text-foreground-muted">Cargando…</p>}

      {equipo && (
        <div className="overflow-x-auto -mx-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-foreground-muted">
                <th className="px-2 py-2 font-medium">Nombre</th>
                <th className="px-2 py-2 font-medium">Correo</th>
                <th className="px-2 py-2 font-medium">Roles</th>
                <th className="px-2 py-2 font-medium">Aplicaciones</th>
                <th className="px-2 py-2 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody>
              {equipo.map((p) => (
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
                  <td className="px-2 py-2.5">
                    {p.roles.includes("administradora") ? (
                      <span className="text-xs text-foreground-muted">Todas</span>
                    ) : (
                      <div className="flex flex-col gap-1">
                        {APPS.map((a) => (
                          <label key={a.id} className="flex items-center gap-1.5 text-xs text-foreground">
                            <input
                              type="checkbox"
                              checked={(p.apps ?? []).includes(a.id)}
                              disabled={guardando === p.email}
                              onChange={() => alternarApp(p, a.id)}
                            />
                            {a.nombre}
                          </label>
                        ))}
                      </div>
                    )}
                  </td>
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
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
