import "server-only";
import { NextResponse } from "next/server";
import { appPorId, type AppId } from "./apps";

/** Respuesta 403 estándar de las rutas de API cuando no hay acceso a la app. */
export function respuestaSinApp(app: AppId) {
  return NextResponse.json(
    { error: `No tienes acceso a ${appPorId(app).nombre}. Escríbele a la Administradora.` },
    { status: 403 }
  );
}
