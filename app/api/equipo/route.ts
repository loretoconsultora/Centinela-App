import { NextResponse } from "next/server";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { esApp } from "@/lib/apps";

// Lista del equipo para la vista de Administradora. Solo la ve quien tenga
// ese rol (verificado aquí y, además, por las reglas RLS de Supabase).
export async function GET() {
  const sesion = await obtenerSesion();
  if (sesion.estado === "sin_sesion") {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }
  if (sesion.estado === "sin_acceso" || !sesion.perfil.roles.includes("administradora")) {
    return NextResponse.json({ error: "Sin permiso." }, { status: 403 });
  }

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("profiles")
    .select("email, nombre, nucleo, roles, apps, activo, debe_cambiar_password")
    .order("nombre", { ascending: true });

  if (error) {
    return NextResponse.json({ error: "No se pudo leer el equipo." }, { status: 500 });
  }
  return NextResponse.json(data);
}

// Cambia las aplicaciones habilitadas de una persona. Solo la administradora.
// Se escribe con la clave de servidor después de verificar el rol aquí.
export async function PATCH(request: Request) {
  const sesion = await obtenerSesion();
  if (sesion.estado === "sin_sesion") {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }
  if (sesion.estado === "sin_acceso" || !sesion.perfil.roles.includes("administradora")) {
    return NextResponse.json({ error: "Sin permiso." }, { status: 403 });
  }

  let cuerpo: { email?: unknown; apps?: unknown };
  try {
    cuerpo = await request.json();
  } catch {
    return NextResponse.json({ error: "Petición inválida." }, { status: 400 });
  }
  if (typeof cuerpo.email !== "string" || !Array.isArray(cuerpo.apps) || !cuerpo.apps.every(esApp)) {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }
  const apps = Array.from(new Set(cuerpo.apps as string[]));

  const admin = crearClienteAdmin();
  const { data, error } = await admin
    .from("profiles")
    .update({ apps })
    .eq("email", cuerpo.email.toLowerCase())
    .select("email")
    .maybeSingle();
  if (error || !data) {
    return NextResponse.json({ error: "No se pudo guardar el cambio." }, { status: 500 });
  }
  return NextResponse.json({ email: data.email, apps });
}
