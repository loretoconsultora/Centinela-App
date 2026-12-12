"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { NotificacionesBell } from "@/app/components/NotificacionesBell";
import { puedeUsarApp } from "@/lib/acceso";
import { appPorId, type AppId } from "@/lib/apps";
import type { PerfilPublico } from "@/lib/roles";
import { crearClienteNavegador } from "@/lib/supabase/client";

// Marco común de las páginas de la plataforma (home, Sistemas, Consenso y
// Diálogo...): carga el perfil, aplica las mismas reglas de acceso que el
// resto (sesión, cambio de contraseña, acceso por aplicación) y dibuja la
// cabecera con el regreso al home. Centinela conserva su propia cabecera
// porque su selector de vistas depende de sus roles.

interface Props {
  /** Aplicación que se está abriendo; sin ella, basta con tener sesión (home). */
  app?: AppId;
  children: (perfil: PerfilPublico) => ReactNode;
}

export function PlataformaShell({ app, children }: Props) {
  const router = useRouter();
  const [perfil, setPerfil] = useState<PerfilPublico | null>(null);
  const [errorCuenta, setErrorCuenta] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/me")
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          setErrorCuenta(data.error || "No se pudo cargar tu cuenta.");
          return;
        }
        if (data.debe_cambiar_password) {
          router.replace("/cambiar-password");
          return;
        }
        setPerfil(data as PerfilPublico);
      })
      .catch(() => setErrorCuenta("Error de conexión."));
  }, [router]);

  async function cerrarSesion() {
    try {
      await crearClienteNavegador().auth.signOut();
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  if (errorCuenta) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6">
        <div className="card card-lg p-8 max-w-md text-center flex flex-col gap-4">
          <p className="text-sm text-foreground">{errorCuenta}</p>
          <button
            onClick={cerrarSesion}
            className="self-center rounded-[10px] border border-border px-4 py-2 text-sm text-foreground-muted hover:text-foreground transition"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  if (!perfil) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-sm text-foreground-muted">Cargando…</p>
      </div>
    );
  }

  const sinAcceso = app ? !puedeUsarApp(perfil, app) : false;

  return (
    <div className="min-h-screen w-full bg-background">
      <header className="border-b border-border">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            {app && (
              <Link
                href="/"
                className="text-sm text-foreground-muted hover:text-foreground transition whitespace-nowrap"
                aria-label="Volver a la plataforma"
              >
                ← Plataforma
              </Link>
            )}
            <div>
              <p className="font-semibold tracking-tight text-foreground leading-none">
                Plataforma de trabajo
              </p>
              <p className="text-xs text-foreground-muted leading-none mt-0.5">
                Venezuela, Tierra de Gracia
                {app && !sinAcceso ? ` · ${appPorId(app).nombre}` : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {perfil.roles.includes("administradora") && (
              <Link
                href="/accesos"
                className="text-sm text-foreground-muted hover:text-foreground transition"
              >
                Accesos
              </Link>
            )}
            {((puedeUsarApp(perfil, "centinela") && perfil.roles.length > 0) ||
              puedeUsarApp(perfil, "consenso_dialogo")) && (
              <NotificacionesBell onAbrir={() => router.push("/centinela")} />
            )}
            <span className="text-sm text-foreground-muted hidden sm:inline">
              {perfil.nombre ?? perfil.email}
            </span>
            <button
              onClick={cerrarSesion}
              className="text-sm text-foreground-muted hover:text-foreground transition"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
        <div className="accent-stripe" />
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10 flex flex-col gap-8">
        {sinAcceso ? (
          <div className="card card-lg p-8 max-w-md flex flex-col gap-4">
            <p className="text-sm text-foreground">
              Tu cuenta no tiene acceso a {appPorId(app!).nombre}. Escríbele a la Administradora.
            </p>
            <Link
              href="/"
              className="self-start rounded-[10px] border border-border px-4 py-2 text-sm text-foreground-muted hover:text-foreground transition"
            >
              Volver a la plataforma
            </Link>
          </div>
        ) : (
          children(perfil)
        )}
      </main>
    </div>
  );
}
