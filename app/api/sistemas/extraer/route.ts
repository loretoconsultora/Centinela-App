import { NextResponse, type NextRequest } from "next/server";
import { obtenerSesion } from "@/lib/sesion";
import { puedeUsarApp } from "@/lib/acceso";
import { conLimite, extraerDeArchivo, extraerDeLink } from "@/lib/extract";

export const maxDuration = 120;

// Saca el texto de un archivo o link para usarlo como documento de un sistema.
export async function POST(request: NextRequest) {
  const sesion = await obtenerSesion();
  if (sesion.estado !== "ok") return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!puedeUsarApp(sesion.perfil, "sistemas")) {
    return NextResponse.json({ error: "Tu cuenta no tiene acceso a Sistemas." }, { status: 403 });
  }
  try {
    const form = await request.formData();
    const archivo = form.get("archivo");
    const link = form.get("link");
    if (archivo instanceof File && archivo.size > 0) {
      const r = await extraerDeArchivo(Buffer.from(await archivo.arrayBuffer()), archivo.name);
      return NextResponse.json({ nombre: archivo.name, ...r });
    }
    if (typeof link === "string" && link.trim()) {
      // Documentos acordados: se leen completos (hasta 1.6 millones de caracteres) y la plataforma los parte.
      const completo = form.get("completo") === "1";
      const r = completo ? await conLimite(1_600_000, () => extraerDeLink(link.trim())) : await extraerDeLink(link.trim());
      return NextResponse.json({ nombre: link.trim(), ...r });
    }
    return NextResponse.json({ error: "Sube un archivo o pega un link." }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudo leer el documento." }, { status: 422 });
  }
}
