import { NextResponse, type NextRequest } from "next/server";
import { sesionAlmacen } from "@/lib/sistemas/almacen";
import { avisar } from "@/lib/sistemas/servidor";

// Hallazgos del Almacén de Viabilidad, sus categorías y el equipo núcleo para asignar.
// Filtros opcionales: ?sistema=s1&corrida=<id>
export async function GET(request: NextRequest) {
  const ctx = await sesionAlmacen();
  if ("error" in ctx) return ctx.error;
  const { admin, sesion } = ctx;
  const sp = request.nextUrl.searchParams;
  let q = admin.from("almacen_hallazgos").select("*").order("created_at", { ascending: false });
  if (sp.get("sistema")) q = q.eq("sistema", sp.get("sistema")!);
  if (sp.get("corrida")) q = q.eq("corrida_ref", sp.get("corrida")!);
  if (!ctx.nucleo) q = q.eq("asignado_a", sesion.user.id);
  const [{ data: hallazgos, error }, { data: categorias }, { data: perfiles }] = await Promise.all([
    q,
    admin.from("almacen_categorias").select("id, nombre, orden").order("orden").order("nombre"),
    admin.from("profiles").select("id, nombre, email, roles").eq("activo", true).order("nombre"),
  ]);
  if (error) return NextResponse.json({ hallazgos: [], categorias: [], personas: [], sinTabla: true });
  const personas = (perfiles ?? [])
    .filter((p) => (p.roles as string[]).some((r) => r === "administradora" || r === "revisora_nucleo"))
    .map((p) => ({ id: p.id as string, nombre: (p.nombre as string | null) ?? (p.email as string) }));
  return NextResponse.json({
    hallazgos,
    categorias,
    personas,
    yo: sesion.user.id,
    nucleo: ctx.nucleo,
    resuelveTodo: ctx.resuelveTodo,
  });
}

const SISTEMAS_ALMACEN = ["s1", "s2", "s3"];
const UUID = /^[0-9a-f-]{36}$/i;

// Agrega un hallazgo a mano (equipo núcleo), desde S1, S2, S3 o el Almacén.
export async function POST(request: NextRequest) {
  const ctx = await sesionAlmacen();
  if ("error" in ctx) return ctx.error;
  if (!ctx.nucleo) return NextResponse.json({ error: "Solo el equipo núcleo agrega hallazgos." }, { status: 403 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const titulo = typeof b.titulo === "string" ? b.titulo.trim().slice(0, 300) : "";
  if (!titulo) return NextResponse.json({ error: "Escribe el hallazgo." }, { status: 400 });
  if (typeof b.sistema !== "string" || !SISTEMAS_ALMACEN.includes(b.sistema)) {
    return NextResponse.json({ error: "Elige de qué sistema sale." }, { status: 400 });
  }
  const texto = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
  const uuid = (v: unknown) => (typeof v === "string" && UUID.test(v) ? v : null);
  const { data, error } = await ctx.admin
    .from("almacen_hallazgos")
    .insert({
      sistema: b.sistema,
      origen: "Agregado a mano",
      corrida_ref: uuid(b.corrida_ref),
      titulo,
      descripcion: texto(b.descripcion, 2000),
      fuente: texto(b.fuente, 500),
      categoria_id: uuid(b.categoria_id),
      asignado_a: uuid(b.asignado_a),
      fecha_compromiso: typeof b.fecha_compromiso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.fecha_compromiso) ? b.fecha_compromiso : null,
      creado_por: ctx.sesion.user.id,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: "No se pudo guardar." }, { status: 500 });
  if (data.asignado_a && data.asignado_a !== ctx.sesion.user.id) {
    await avisar(ctx.admin, [data.asignado_a], "almacen_asignado", `📦 Te asignaron un hallazgo del Almacén de Viabilidad: ${titulo}`, "/almacen");
  }
  return NextResponse.json({ hallazgo: data });
}
