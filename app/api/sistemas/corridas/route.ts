import { NextResponse, type NextRequest } from "next/server";
import { puedeAprobar, sesionSistemas, UUID_RE } from "@/lib/sistemas/servidor";
import { SISTEMAS } from "@/lib/sistemas";

const valido = (s: unknown): s is string => typeof s === "string" && SISTEMAS.some((x) => x.id === s);

// Corrida activa de un sistema (la que ve todo el equipo) y si la persona puede aprobar.
export async function GET(request: NextRequest) {
  const ctx = await sesionSistemas();
  if ("error" in ctx) return ctx.error;
  const sistema = request.nextUrl.searchParams.get("sistema");
  if (!valido(sistema)) return NextResponse.json({ error: "Sistema desconocido." }, { status: 400 });
  const { data, error } = await ctx.admin
    .from("sistemas_corridas")
    .select("id, estado, updated_at")
    .eq("sistema", sistema)
    .eq("activa", true)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return NextResponse.json({ sinTabla: true, corrida: null, puedeAprobar: true });
  return NextResponse.json({
    corrida: data,
    puedeAprobar: await puedeAprobar(ctx.admin, ctx.sesion, sistema),
    yo: ctx.sesion.user.id,
  });
}

// Guarda el estado de la corrida activa (o la crea si no hay).
export async function PUT(request: NextRequest) {
  const ctx = await sesionSistemas();
  if ("error" in ctx) return ctx.error;
  const b = (await request.json().catch(() => ({}))) as { sistema?: unknown; id?: unknown; estado?: unknown };
  if (!valido(b.sistema) || typeof b.estado !== "object" || !b.estado) {
    return NextResponse.json({ error: "Petición inválida." }, { status: 400 });
  }
  const ahora = new Date().toISOString();
  if (typeof b.id === "string" && UUID_RE.test(b.id)) {
    // Si en el servidor un paso ya tiene una versión más nueva (ajuste de una
    // revisión), se conserva aunque el navegador mande la anterior.
    type Res = Record<string, { texto?: string; version?: number }>;
    const entrante = b.estado as { resultados?: Res };
    const { data: actual } = await ctx.admin.from("sistemas_corridas").select("estado").eq("id", b.id).maybeSingle();
    const srv = ((actual?.estado ?? {}) as { resultados?: Res }).resultados ?? {};
    const resultados: Res = { ...(entrante.resultados ?? {}) };
    for (const [paso, r] of Object.entries(srv)) {
      if ((r.version ?? 1) > (resultados[paso]?.version ?? 1)) resultados[paso] = { ...resultados[paso], ...r };
    }
    const { error } = await ctx.admin
      .from("sistemas_corridas")
      .update({ estado: { ...entrante, resultados }, actualizada_por: ctx.sesion.user.id, updated_at: ahora })
      .eq("id", b.id)
      .eq("sistema", b.sistema);
    if (error) return NextResponse.json({ error: "No se pudo guardar." }, { status: 500 });
    return NextResponse.json({ id: b.id, updated_at: ahora });
  }
  const { data, error } = await ctx.admin
    .from("sistemas_corridas")
    .insert({ sistema: b.sistema, estado: b.estado, creada_por: ctx.sesion.user.id, actualizada_por: ctx.sesion.user.id })
    .select("id, updated_at")
    .single();
  if (error) return NextResponse.json({ error: "No se pudo guardar. ¿Ya se corrió el SQL 12 en Supabase?" }, { status: 500 });
  return NextResponse.json(data);
}

// Nueva corrida: la anterior queda guardada pero deja de ser la activa.
export async function POST(request: NextRequest) {
  const ctx = await sesionSistemas();
  if ("error" in ctx) return ctx.error;
  const b = (await request.json().catch(() => ({}))) as { sistema?: unknown; estado?: unknown };
  if (!valido(b.sistema)) return NextResponse.json({ error: "Petición inválida." }, { status: 400 });
  if (!(await puedeAprobar(ctx.admin, ctx.sesion, b.sistema))) {
    return NextResponse.json({ error: "Solo la dueña del sistema o la administradora pueden empezar una corrida nueva." }, { status: 403 });
  }
  await ctx.admin.from("sistemas_corridas").update({ activa: false }).eq("sistema", b.sistema).eq("activa", true);
  const { data, error } = await ctx.admin
    .from("sistemas_corridas")
    .insert({
      sistema: b.sistema,
      estado: typeof b.estado === "object" && b.estado ? b.estado : {},
      creada_por: ctx.sesion.user.id,
      actualizada_por: ctx.sesion.user.id,
    })
    .select("id, updated_at")
    .single();
  if (error) return NextResponse.json({ error: "No se pudo crear la corrida." }, { status: 500 });
  return NextResponse.json(data);
}
