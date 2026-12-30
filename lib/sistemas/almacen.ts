import "server-only";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { obtenerSesion } from "@/lib/sesion";
import { puedeUsarApp } from "@/lib/acceso";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { esAprobadoraAlguna, esNucleo, type SesionOk } from "@/lib/sistemas/servidor";

export interface CtxAlmacen {
  sesion: SesionOk;
  admin: SupabaseClient;
  /** Ve todo el Almacén y puede asignar y clasificar. */
  nucleo: boolean;
  /** Puede marcar cualquier hallazgo como resuelto (Any y Mónica). */
  resuelveTodo: boolean;
}

// El Almacén lo ve el equipo núcleo; quien no es núcleo ve solo lo que tiene asignado.
export async function sesionAlmacen(): Promise<CtxAlmacen | { error: NextResponse }> {
  const sesion = await obtenerSesion();
  if (sesion.estado !== "ok") return { error: NextResponse.json({ error: "No autenticado." }, { status: 401 }) };
  const admin = crearClienteAdmin();
  const nucleo = esNucleo(sesion) || puedeUsarApp(sesion.perfil, "almacen");
  if (!nucleo) {
    const { count } = await admin
      .from("almacen_hallazgos")
      .select("id", { count: "exact", head: true })
      .eq("asignado_a", sesion.user.id);
    if (!count) return { error: NextResponse.json({ error: "Tu cuenta no tiene acceso al Almacén." }, { status: 403 }) };
  }
  return { sesion, admin, nucleo, resuelveTodo: await esAprobadoraAlguna(admin, sesion) };
}
