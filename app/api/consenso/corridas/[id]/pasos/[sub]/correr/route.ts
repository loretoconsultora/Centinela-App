import Anthropic from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso, UUID_RE } from "@/lib/consenso/acceso";
import {
  MS_PASO_OBSOLETO,
  cargarCorrida,
  marcarSiguientesDesactualizados,
} from "@/lib/consenso/datos";
import {
  PASOS_POR_ID,
  construirMensaje,
  construirSistema,
  disponibilidad,
  esSubpaso,
  topeTokens,
  type EstadoDePaso,
  type Subpaso,
} from "@/lib/consenso/pasos";
import type { TipoInsumo } from "@/lib/consenso/tipos";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export const maxDuration = 300;

const MODELO = process.env.CONSENSO_MODEL || process.env.CENTINELA_MODEL || "claude-opus-5-5";
const MAX_SALIDA = 24000;

// Corre un paso con la IA y devuelve el texto en streaming mientras se genera.
// Al terminar guarda el resultado (estado «por revisar»); aprobarlo es una
// acción aparte de la coordinadora.
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; sub: string }> }
) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  if (!ctx.puedeCoordinar) {
    return NextResponse.json({ error: "Solo la coordinación puede correr los pasos." }, { status: 403 });
  }
  const { id, sub } = await params;
  if (!UUID_RE.test(id) || !esSubpaso(sub)) {
    return NextResponse.json({ error: "Paso no encontrado." }, { status: 404 });
  }
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Falta configurar ANTHROPIC_API_KEY en el servidor." }, { status: 500 });
  }

  const admin = crearClienteAdmin();
  const base = await cargarCorrida(admin, id);
  if (!base) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });
  const { corrida, dimension } = base;

  const [{ data: insumos }, { data: pasos }] = await Promise.all([
    admin.from("consenso_insumos").select("tipo, nombre, texto_extraido").eq("corrida_id", id),
    admin.from("consenso_pasos").select("*").eq("corrida_id", id),
  ]);

  const ahora = Date.now();
  const estados: Record<string, EstadoDePaso> = {};
  for (const p of pasos ?? []) {
    estados[p.subpaso] = {
      estado: p.estado,
      desactualizado: p.desactualizado,
      obsoleto: p.estado === "corriendo" && ahora - new Date(p.updated_at).getTime() > MS_PASO_OBSOLETO,
    };
  }
  const def = PASOS_POR_ID[sub as Subpaso];
  const disp = disponibilidad(def, estados, (insumos ?? []).map((i) => i.tipo as TipoInsumo));
  if (!disp.puede) return NextResponse.json({ error: disp.motivo }, { status: 409 });

  // Título y responsable son obligatorios antes de correr cualquier cosa.
  if (!corrida.titulo.trim() || !corrida.responsable_nombre.trim()) {
    return NextResponse.json({ error: "Falta el título o la persona responsable de la corrida." }, { status: 409 });
  }

  // Tope de gasto por corrida.
  const tope = topeTokens(process.env.CONSENSO_MAX_TOKENS_POR_CORRIDA);
  const usados = (pasos ?? []).reduce((s, p) => s + p.tokens_entrada + p.tokens_salida, 0);
  if (usados >= tope) {
    return NextResponse.json(
      { error: "Esta corrida llegó a su tope de uso de IA. Avisa a la administradora para ampliarlo." },
      { status: 429 }
    );
  }

  const resultados: Partial<Record<Subpaso, string>> = {};
  for (const p of pasos ?? []) if (p.resultado) resultados[p.subpaso as Subpaso] = p.resultado;
  const sistema = construirSistema({
    titulo: corrida.titulo,
    responsable: corrida.responsable_nombre,
    dimension,
    contexto: corrida.contexto,
    casoEspecial: corrida.caso_especial,
  });
  const mensaje = construirMensaje(sub as Subpaso, {
    insumos: (insumos ?? []).map((i) => ({ tipo: i.tipo as TipoInsumo, nombre: i.nombre, texto: i.texto_extraido })),
    resultados,
  });

  // Marca el paso como «corriendo» (conservando lo anterior por si falla).
  const previo = (pasos ?? []).find((p) => p.subpaso === sub);
  const ahoraIso = new Date().toISOString();
  const { error: eMarca } = await admin.from("consenso_pasos").upsert(
    {
      corrida_id: id,
      subpaso: sub,
      numero: def.numero,
      estado: "corriendo",
      error: null,
      prompt_enviado: mensaje,
      modelo: MODELO,
      corrido_por: ctx.sesion.user.id,
      updated_at: ahoraIso,
    },
    { onConflict: "corrida_id,subpaso" }
  );
  if (eMarca) {
    return NextResponse.json({ error: "No se pudo iniciar el paso. ¿Ya se corrió el SQL 05?" }, { status: 500 });
  }

  const client = new Anthropic({ apiKey });
  const codificador = new TextEncoder();

  const flujo = new ReadableStream<Uint8Array>({
    async start(controller) {
      let abierto = true;
      const enviar = (t: string) => {
        if (!abierto) return;
        try {
          controller.enqueue(codificador.encode(t));
        } catch {
          abierto = false; // la persona cerró la pantalla: el paso sigue y se guarda igual
        }
      };
      try {
        const stream = client.messages.stream({
          model: MODELO,
          max_tokens: MAX_SALIDA,
          system: sistema,
          messages: [{ role: "user", content: mensaje }],
        });
        stream.on("text", (t) => enviar(t));
        const final = await stream.finalMessage();

        if (String(final.stop_reason) === "refusal") throw new Error("El modelo rechazó procesar este contenido.");
        const texto = final.content
          .filter((b): b is Anthropic.TextBlock => b.type === "text")
          .map((b) => b.text)
          .join("")
          .trim();
        if (!texto) throw new Error("El modelo no devolvió contenido. Vuelve a intentarlo.");

        await admin
          .from("consenso_pasos")
          .update({
            resultado: texto,
            estado: "por_revisar",
            truncado: final.stop_reason === "max_tokens",
            desactualizado: false,
            error: null,
            tokens_entrada: final.usage?.input_tokens ?? 0,
            tokens_salida: final.usage?.output_tokens ?? 0,
            revisado_por: null,
            revisado_en: null,
            updated_at: new Date().toISOString(),
          })
          .eq("corrida_id", id)
          .eq("subpaso", sub);
        await marcarSiguientesDesactualizados(admin, id, sub as Subpaso);
      } catch (e) {
        const mensajeError = e instanceof Error ? e.message : "No se pudo completar el paso.";
        await admin
          .from("consenso_pasos")
          .update({
            estado: previo?.resultado
              ? previo.estado === "aprobado" || previo.estado === "corriendo"
                ? "por_revisar"
                : previo.estado
              : "pendiente",
            error: mensajeError.slice(0, 500),
            updated_at: new Date().toISOString(),
          })
          .eq("corrida_id", id)
          .eq("subpaso", sub);
        enviar(`\n\n[ERROR] ${mensajeError}`);
      } finally {
        if (abierto) {
          try {
            controller.close();
          } catch {
            /* ya cerrado */
          }
        }
      }
    },
  });

  return new Response(flujo, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
