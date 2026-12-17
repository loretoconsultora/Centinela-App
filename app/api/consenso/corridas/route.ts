import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso, UUID_RE } from "@/lib/consenso/acceso";
import { PASOS_CONTADOS } from "@/lib/consenso/pasos";
import type { CorridaResumen, EstatusCorrida } from "@/lib/consenso/tipos";
import { crearClienteAdmin } from "@/lib/supabase/admin";

// Lista de corridas.
export async function GET() {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  const admin = crearClienteAdmin();

  const { data: corridas, error } = await admin
    .from("consenso_corridas")
    .select("*, consenso_dimensiones(nombre)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    return NextResponse.json(
      { error: "No se pudo leer las corridas. ¿Ya se corrió el SQL 05 en Supabase?" },
      { status: 500 }
    );
  }
  const ids = (corridas ?? []).map((c) => c.id as string);
  const { data: pasos } = ids.length
    ? await admin.from("consenso_pasos").select("corrida_id, subpaso, estado, desactualizado").in("corrida_id", ids)
    : { data: [] as { corrida_id: string; subpaso: string; estado: string; desactualizado: boolean }[] };

  // Completada = la versión corregida (paso 11) está aprobada y al día.
  const conConclusion = new Set(
    (pasos ?? [])
      .filter((p) => p.subpaso === "11" && p.estado === "aprobado" && !p.desactualizado)
      .map((p) => p.corrida_id)
  );
  // Quien no es núcleo ni administradora ve las corridas completas y aquellas
  // donde fue elegida para comentar un borrador ya aprobado.
  const conBorrador = new Set(
    (pasos ?? [])
      .filter((p) => p.subpaso === "9A" && p.estado === "aprobado" && !p.desactualizado)
      .map((p) => p.corrida_id)
  );
  const yo = ctx.sesion.user.id;
  const visibles = ctx.puedeCoordinar
    ? (corridas ?? [])
    : (corridas ?? []).filter(
        (c) =>
          conConclusion.has(c.id as string) ||
          (conBorrador.has(c.id as string) && ((c.revisores as string[] | null) ?? []).includes(yo))
      );

  const resumen: CorridaResumen[] = visibles.map((c) => {
    const dim = c.consenso_dimensiones as unknown as { nombre: string } | null;
    const suyos = (pasos ?? []).filter((p) => p.corrida_id === c.id);
    const aprobados = suyos.filter((p) => p.estado === "aprobado" && !p.desactualizado && PASOS_CONTADOS.includes(p.subpaso as never)).length;
    const estatus: EstatusCorrida = conConclusion.has(c.id as string)
      ? "completada"
      : suyos.some((p) => p.estado !== "pendiente")
        ? "en_proceso"
        : "sin_iniciar";
    return {
      id: c.id as string,
      titulo: c.titulo as string,
      dimension_id: (c.dimension_id as string | null) ?? null,
      dimension_nombre: dim?.nombre ?? (c.dimension_otra as string | null) ?? "Otra dimensión",
      responsable_nombre: c.responsable_nombre as string,
      estado: c.estado as "en_curso" | "cerrada",
      estatus,
      aprobados,
      total: PASOS_CONTADOS.length,
      created_at: c.created_at as string,
    };
  });
  return NextResponse.json({ corridas: resumen, puedeCoordinar: ctx.puedeCoordinar });
}

// Crea una corrida. Título, dimensión y responsable son obligatorios: el
// responsable es quien firma el documento final.
export async function POST(request: NextRequest) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  if (!ctx.puedeCoordinar) {
    return NextResponse.json({ error: "Solo la coordinación puede crear corridas." }, { status: 403 });
  }

  let b: Record<string, unknown>;
  try {
    b = await request.json();
  } catch {
    return NextResponse.json({ error: "Petición inválida." }, { status: 400 });
  }
  const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const titulo = texto(b.titulo, 200);
  const dimensionId = texto(b.dimension_id, 60);
  const dimensionOtra = texto(b.dimension_otra, 200);
  const responsableId = texto(b.responsable_id, 60);
  const responsableOtro = texto(b.responsable_otro, 120);
  if (!titulo) return NextResponse.json({ error: "Escribe el título de lo que se va a trabajar." }, { status: 400 });
  if (!dimensionId && !dimensionOtra) {
    return NextResponse.json({ error: "Elige la dimensión o escribe cuál es." }, { status: 400 });
  }
  if (!responsableId && !responsableOtro) {
    return NextResponse.json({ error: "Elige quién es la persona responsable (la que firma) o escribe su nombre." }, { status: 400 });
  }

  const admin = crearClienteAdmin();
  let dim: { id: string; caso_especial: boolean } | null = null;
  if (dimensionId) {
    const { data } = await admin.from("consenso_dimensiones").select("id, caso_especial").eq("id", dimensionId).maybeSingle();
    if (!data) return NextResponse.json({ error: "Dimensión no encontrada." }, { status: 400 });
    dim = data as { id: string; caso_especial: boolean };
  }
  let resp: { id: string | null; nombre: string } | null = null;
  if (responsableId) {
    const { data } = await admin
      .from("profiles")
      .select("id, nombre, email")
      .eq("id", responsableId)
      .eq("activo", true)
      .maybeSingle();
    if (!data) return NextResponse.json({ error: "La persona responsable no existe o está inactiva." }, { status: 400 });
    resp = { id: data.id as string, nombre: (data.nombre as string | null) ?? (data.email as string) };
  } else {
    resp = { id: null, nombre: responsableOtro };
  }

  const tipologia = texto(b.tipologia, 1) || "A";
  if (tipologia !== "A") {
    return NextResponse.json(
      { error: "Las tipologías B y C todavía están en definición. Por ahora usa la A (diálogo y consenso)." },
      { status: 400 }
    );
  }
  const revisoresPedidos = Array.isArray(b.revisores)
    ? [...new Set((b.revisores as unknown[]).filter((r): r is string => typeof r === "string" && UUID_RE.test(r)))].slice(0, 60)
    : [];

  const contexto = {
    tema: texto(b.tema, 300),
    pregunta_detonadora: texto(b.pregunta_detonadora, 1000),
    profesionales: texto(b.profesionales, 1000),
    decisiones_cerradas: texto(b.decisiones_cerradas, 8000),
  };
  const fila = {
    dimension_id: dim?.id ?? null,
    dimension_otra: dim ? null : dimensionOtra,
    titulo,
    contexto,
    caso_especial: !!dim?.caso_especial,
    responsable_id: resp.id,
    responsable_nombre: resp.nombre,
    creada_por: ctx.sesion.user.id,
  };
  let { data, error } = await admin
    .from("consenso_corridas")
    .insert({ ...fila, tipologia, revisores: revisoresPedidos })
    .select("id")
    .single();
  if (error && revisoresPedidos.length === 0) {
    // Todavía no se corrió el SQL 09: se crea igual, sin revisoras ni tipología.
    ({ data, error } = await admin.from("consenso_corridas").insert(fila).select("id").single());
  }
  if (error && revisoresPedidos.length > 0) {
    return NextResponse.json({ error: "No se pudo guardar a las revisoras. ¿Ya se corrió el SQL 09 en Supabase?" }, { status: 500 });
  }
  if (error || !data) {
    return NextResponse.json({ error: "No se pudo crear la corrida." }, { status: 500 });
  }
  return NextResponse.json({ id: data.id });
}
