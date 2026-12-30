import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { avisar, esAdmin, sesionSistemas, UUID_RE } from "@/lib/sistemas/servidor";

// Revisoras de cada paso y personas del núcleo para elegir. Cambiarlas: solo administradora.
export async function GET(request: NextRequest) {
  const ctx = await sesionSistemas();
  if ("error" in ctx) return ctx.error;
  const sistema = request.nextUrl.searchParams.get("sistema") ?? "";
  if (sistema === "s1") await moverRevisionAlmacen(ctx.admin);
  if (sistema === "s2") await sembrarRevisorasS2(ctx.admin);
  const { data, error } = await ctx.admin.from("sistemas_revisoras").select("*").eq("sistema", sistema).order("paso").order("orden");
  if (error) return NextResponse.json({ revisoras: [], personas: [], sinTabla: true });
  const { data: perfiles } = await ctx.admin.from("profiles").select("id, nombre, email, roles").eq("activo", true).order("nombre");
  const personas = (perfiles ?? [])
    .filter((p) => (p.roles as string[]).some((r) => r === "administradora" || r === "revisora_nucleo"))
    .map((p) => ({ id: p.id as string, nombre: (p.nombre as string | null) ?? (p.email as string) }));
  return NextResponse.json({ revisoras: data, personas, puedeEditar: esAdmin(ctx.sesion) });
}

export async function PATCH(request: NextRequest) {
  const ctx = await sesionSistemas();
  if ("error" in ctx) return ctx.error;
  if (!esAdmin(ctx.sesion)) return NextResponse.json({ error: "Solo la administradora cambia las revisoras." }, { status: 403 });
  const b = (await request.json().catch(() => ({}))) as { id?: unknown; perfil_id?: unknown };
  if (typeof b.id !== "string" || !UUID_RE.test(b.id) || (b.perfil_id !== null && (typeof b.perfil_id !== "string" || !UUID_RE.test(b.perfil_id)))) {
    return NextResponse.json({ error: "Petición inválida." }, { status: 400 });
  }
  const { data: def, error } = await ctx.admin
    .from("sistemas_revisoras")
    .update({ perfil_id: b.perfil_id })
    .eq("id", b.id)
    .select("sistema, paso, nombre, alcance")
    .single();
  if (error || !def) return NextResponse.json({ error: "No se pudo guardar." }, { status: 500 });
  // Las revisiones abiertas de esa revisora pasan a la persona elegida, con aviso.
  if (b.perfil_id) {
    const { data: abiertas } = await ctx.admin
      .from("sistemas_revisiones")
      .update({ revisora_id: b.perfil_id })
      .eq("sistema", def.sistema)
      .eq("paso", def.paso)
      .eq("revisora_nombre", def.nombre)
      .neq("estado", "verificada")
      .select("id");
    for (const a of abiertas ?? []) {
      await avisar(
        ctx.admin,
        [b.perfil_id as string],
        "sistema_revision",
        `✋ Revisión pendiente en ${String(def.sistema).toUpperCase()}, paso ${def.paso}: ${def.alcance}`,
        `/sistemas/${def.sistema}?revision=${a.id}`,
      );
    }
  }
  return NextResponse.json({ ok: true });
}

// El almacén de S1 ahora se arma en el paso 1.3 y se compila en el 1.7: la
// revisión de Claudia pasa de 1.4 a esos dos pasos (una sola vez).
async function moverRevisionAlmacen(admin: SupabaseClient) {
  const { data: vieja } = await admin
    .from("sistemas_revisoras")
    .select("id, perfil_id")
    .eq("sistema", "s1")
    .eq("paso", "1.4")
    .eq("nombre", "Claudia")
    .maybeSingle();
  if (!vieja) return;
  await admin
    .from("sistemas_revisoras")
    .update({
      paso: "1.3",
      orden: 1,
      alcance: "Revisar lo que se filtró como no curricular y dar destino, responsable y fecha a los hallazgos del almacén de viabilidad (paso 1.3.4).",
    })
    .eq("id", vieja.id);
  await admin.from("sistemas_revisoras").upsert(
    {
      sistema: "s1",
      paso: "1.7",
      perfil_id: vieja.perfil_id,
      nombre: "Claudia",
      orden: 1,
      alcance: "Revisar el almacén de viabilidad ya compilado de toda la corrida: categorías, destino, responsable y fecha (paso 1.7.3).",
    },
    { onConflict: "sistema,paso,nombre", ignoreDuplicates: true },
  );
}

// S2 sigue la misma revisión en flujo que S1: Mónica aprueba cada salida y
// Claudia y Yrabel revisan los pasos que la ruta les asigna (una sola vez).
async function sembrarRevisorasS2(admin: SupabaseClient) {
  const { count } = await admin.from("sistemas_revisoras").select("id", { count: "exact", head: true }).eq("sistema", "s2");
  if (count) return;
  const { data: perfiles } = await admin.from("profiles").select("id, nombre").eq("activo", true);
  const id = (patron: RegExp) => (perfiles ?? []).find((p) => patron.test(String(p.nombre ?? "")))?.id ?? null;
  const claudia = id(/claudia/i);
  const yrabel = id(/y?irabel/i);
  await admin.from("sistemas_revisoras").upsert(
    [
      { sistema: "s2", paso: "2.1", perfil_id: claudia, nombre: "Claudia", orden: 1, alcance: "Validar el libro de códigos, en especial las variables pedagógicas (paso 2.1.5)." },
      { sistema: "s2", paso: "2.1", perfil_id: yrabel, nombre: "Yrabel", orden: 2, alcance: "Validar las variables filosóficas y de autonomía y emprendimiento (paso 2.1.4)." },
      { sistema: "s2", paso: "2.3", perfil_id: claudia, nombre: "Claudia", orden: 1, alcance: "Verificar una muestra de citas y páginas, y validar los valores asignados (pasos 2.3.2 y 2.3.3)." },
      { sistema: "s2", paso: "2.5", perfil_id: claudia, nombre: "Claudia", orden: 1, alcance: "Calificar el mapa de influencia de las variables (paso 2.5.2)." },
      { sistema: "s2", paso: "2.6", perfil_id: claudia, nombre: "Claudia", orden: 1, alcance: "Revisar la justificación y firmar la compuerta 2 con Mónica (paso 2.6.5)." },
    ],
    { onConflict: "sistema,paso,nombre", ignoreDuplicates: true },
  );
}
