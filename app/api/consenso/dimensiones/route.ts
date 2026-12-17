import { NextResponse } from "next/server";
import { sesionConsenso } from "@/lib/consenso/acceso";
import { crearClienteAdmin } from "@/lib/supabase/admin";

// Datos para el formulario de «Nueva corrida»: las dimensiones y las personas
// que pueden ser responsables (activas, con acceso al módulo).
export async function GET() {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;

  const admin = crearClienteAdmin();
  const [{ data: dimensiones, error: e1 }, { data: perfiles, error: e2 }] = await Promise.all([
    admin.from("consenso_dimensiones").select("*").order("orden"),
    admin.from("profiles").select("id, nombre, email, roles, apps").eq("activo", true).order("nombre"),
  ]);
  if (e1 || e2) {
    return NextResponse.json(
      { error: "No se pudo leer el módulo. ¿Ya se corrió el SQL 05 en Supabase?" },
      { status: 500 }
    );
  }
  const responsables = (perfiles ?? [])
    .filter(
      (p) =>
        (p.roles as string[]).includes("administradora") ||
        (p.roles as string[]).includes("revisora_nucleo") ||
        (p.apps as string[]).includes("consenso_dialogo")
    )
    .sort((a, b) => ((a.nombre ?? a.email) as string).localeCompare((b.nombre ?? b.email) as string, "es"))
    .map((p) => ({ id: p.id as string, nombre: (p.nombre as string | null) ?? (p.email as string) }));
  // Profesionales y docentes con acceso al módulo (no son núcleo ni administradoras): pueden ser
  // elegidas para comentar los borradores.
  const profesionales = (perfiles ?? [])
    .filter(
      (p) =>
        !(p.roles as string[]).includes("administradora") &&
        !(p.roles as string[]).includes("revisora_nucleo") &&
        (p.apps as string[]).includes("consenso_dialogo")
    )
    .map((p) => ({ id: p.id as string, nombre: (p.nombre as string | null) ?? (p.email as string) }));
  return NextResponse.json({
    dimensiones,
    responsables,
    profesionales,
    yo: ctx.sesion.user.id,
    puedeCoordinar: ctx.puedeCoordinar,
  });
}
