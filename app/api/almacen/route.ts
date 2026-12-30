import { NextResponse, type NextRequest } from "next/server";
import { sesionAlmacen } from "@/lib/sistemas/almacen";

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
