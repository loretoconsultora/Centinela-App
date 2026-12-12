import "server-only";
import { NextResponse } from "next/server";
import { obtenerSesion, type Sesion } from "@/lib/sesion";
import { puedeUsarApp } from "@/lib/acceso";
import { respuestaSinApp } from "@/lib/acceso-servidor";

export type SesionOk = Extract<Sesion, { estado: "ok" }>;

/**
 * Verifica quién hace la petición y si puede usar el módulo de consenso.
 * Coordinan (crean corridas, suben insumos, corren y aprueban pasos) las
 * administradoras y las revisoras de núcleo; el resto con acceso al módulo
 * solo lee.
 */
export async function sesionConsenso(): Promise<
  { error: NextResponse } | { sesion: SesionOk; puedeCoordinar: boolean }
> {
  const sesion = await obtenerSesion();
  if (sesion.estado === "sin_sesion") {
    return { error: NextResponse.json({ error: "No autenticado." }, { status: 401 }) };
  }
  if (sesion.estado === "sin_acceso") {
    return { error: NextResponse.json({ error: "Tu cuenta no tiene acceso activo." }, { status: 403 }) };
  }
  if (!puedeUsarApp(sesion.perfil, "consenso_dialogo")) {
    return { error: respuestaSinApp("consenso_dialogo") };
  }
  if (sesion.perfil.debe_cambiar_password) {
    return {
      error: NextResponse.json({ error: "Primero debes cambiar tu contraseña inicial." }, { status: 403 }),
    };
  }
  const puedeCoordinar =
    sesion.perfil.roles.includes("administradora") || sesion.perfil.roles.includes("revisora_nucleo");
  return { sesion, puedeCoordinar };
}

export const UUID_RE = /^[0-9a-f-]{36}$/i;
