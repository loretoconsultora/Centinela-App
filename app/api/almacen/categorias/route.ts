import { NextResponse, type NextRequest } from "next/server";
import { sesionAlmacen } from "@/lib/sistemas/almacen";

// Crea una categoría nueva del Almacén (equipo núcleo).
export async function POST(request: NextRequest) {
  const ctx = await sesionAlmacen();
  if ("error" in ctx) return ctx.error;
  if (!ctx.nucleo) return NextResponse.json({ error: "Solo el equipo núcleo crea categorías." }, { status: 403 });
  const b = (await request.json().catch(() => ({}))) as { nombre?: unknown };
  const nombre = typeof b.nombre === "string" ? b.nombre.trim().slice(0, 80) : "";
  if (!nombre) return NextResponse.json({ error: "Escribe el nombre de la categoría." }, { status: 400 });
  const { data, error } = await ctx.admin
    .from("almacen_categorias")
    .insert({ nombre, creada_por: ctx.sesion.user.id })
    .select("id, nombre, orden")
    .single();
  if (error) return NextResponse.json({ error: "No se pudo crear. ¿Ya existe una con ese nombre?" }, { status: 409 });
  return NextResponse.json({ categoria: data });
}
