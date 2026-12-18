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
  contextoConDecisiones,
  disponibilidad,
  esSubpaso,
  topeTokens,
  type EstadoDePaso,
  type Subpaso,
} from "@/lib/consenso/pasos";
import { filasValidadas, leerRevision } from "@/lib/consenso/revision";
import type { Comentario, TipoInsumo } from "@/lib/consenso/tipos";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export const maxDuration = 300;

// Cada llamada trabaja como máximo este tiempo; si el paso no termina, guarda
// lo avanzado y pide continuar en otra llamada. Así un paso puede tardar más
// de 5 minutos sin chocar con el límite de la plataforma.
const TIEMPO_MAX_MS = 240_000;
const CONTINUAR_INSTRUCCION =
  "Continúa exactamente donde te quedaste, sin repetir nada de lo anterior y sin introducciones. Mantén el mismo formato (si estabas dentro de una tabla, sigue con las filas) y termina todo lo que pide la instrucción original.";

const MODELO = process.env.CONSENSO_MODEL || process.env.CENTINELA_MODEL || "claude-opus-5-5";
const MAX_SALIDA = 24000;

// Corre un paso con la IA y devuelve el texto en streaming mientras se genera.
// Al terminar guarda el resultado (estado «por revisar»); aprobarlo es una
// acción aparte de la coordinadora (salvo los pasos 2 y 3, que no se revisan y
// quedan «Completados» al terminar). Con ?continuar=1 retoma un paso que se
// cortó por tiempo.
export async function POST(
  request: NextRequest,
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
  if (sub === "8" || sub === "10") {
    return NextResponse.json(
      { error: sub === "8" ? "El paso 8 no usa IA: usa «Generar tabla de revisión» y complétala." : "El paso 10 no usa IA: es la ronda de comentarios del equipo." },
      { status: 400 }
    );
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
    admin.from("consenso_insumos").select("*").eq("corrida_id", id),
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
  const continuar = request.nextUrl.searchParams.get("continuar") === "1";
  const previoPaso = (pasos ?? []).find((p) => p.subpaso === sub);
  if (continuar) {
    if (!previoPaso || previoPaso.estado !== "corriendo" || !previoPaso.resultado) {
      return NextResponse.json({ error: "No hay un avance que continuar. Corre el paso desde el inicio." }, { status: 409 });
    }
    // El avance parcial no bloquea a su propia continuación.
    estados[sub] = { estado: "por_revisar", desactualizado: false };
  }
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
  const notas: Partial<Record<Subpaso, string>> = {};
  for (const p of pasos ?? []) {
    if (p.resultado) resultados[p.subpaso as Subpaso] = p.resultado;
    if (p.notas) notas[p.subpaso as Subpaso] = p.notas;
  }
  if (sub === "9A") {
    const rev = leerRevision(resultados["8"]);
    if (!rev || filasValidadas(rev).length === 0) {
      return NextResponse.json(
        { error: "La revisión del paso 8 no tiene ninguna fila validada (✔ o ✎). No hay decisiones que redactar." },
        { status: 409 }
      );
    }
  }
  let comentarios: Comentario[] = [];
  if (sub === "11") {
    const { data: coms } = await admin
      .from("consenso_comentarios")
      .select("id, autor_id, autor_nombre, origen, seccion, texto, archivo_nombre, decision, decision_texto, created_at")
      .eq("corrida_id", id)
      .order("created_at");
    comentarios = (coms ?? []) as Comentario[];
    const sinDecidir = comentarios.filter((c) => c.decision === "pendiente").length;
    if (sinDecidir > 0) {
      return NextResponse.json(
        { error: `Faltan ${sinDecidir} comentario${sinDecidir === 1 ? "" : "s"} por validar. Marca cada uno como aceptado, aceptado con ajuste o descartado.` },
        { status: 409 }
      );
    }
  }
  const sistema = construirSistema({
    titulo: corrida.titulo,
    responsable: corrida.responsable_nombre,
    dimension,
    contexto: contextoConDecisiones(
      corrida.contexto,
      (insumos ?? []).map((i) => ({ tipo: i.tipo as TipoInsumo, nombre: i.nombre, texto: i.texto_extraido }))
    ),
    casoEspecial: corrida.caso_especial,
  });
  const mensaje = construirMensaje(sub as Subpaso, {
    insumos: (insumos ?? []).map((i) => ({ tipo: i.tipo as TipoInsumo, nombre: i.nombre, texto: i.texto_extraido, usar: !!i.usar_en_redaccion })),
    resultados,
    notas,
    comentarios,
  });

  // Marca el paso como «corriendo» (conservando lo anterior por si falla).
  const previo = previoPaso;
  const parcialPrevio = continuar ? previo?.resultado ?? "" : "";
  const ahoraIso = new Date().toISOString();
  const { error: eMarca } = await admin.from("consenso_pasos").upsert(
    {
      corrida_id: id,
      subpaso: sub,
      numero: def.numero,
      estado: "corriendo",
      error: null,
      ...(continuar ? {} : { prompt_enviado: mensaje }),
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
        const mensajes: Anthropic.MessageParam[] = [{ role: "user", content: mensaje }];
        if (continuar) {
          mensajes.push({ role: "assistant", content: parcialPrevio.trimEnd() });
          mensajes.push({ role: "user", content: CONTINUAR_INSTRUCCION });
        }
        const stream = client.messages.stream({
          model: MODELO,
          max_tokens: MAX_SALIDA,
          system: sistema,
          messages: mensajes,
        });
        let acumulado = "";
        let cortadoPorTiempo = false;
        stream.on("text", (t) => {
          acumulado += t;
          enviar(t);
        });
        const temporizador = setTimeout(() => {
          cortadoPorTiempo = true;
          stream.abort();
        }, TIEMPO_MAX_MS);

        let final: Anthropic.Message | null = null;
        try {
          final = await stream.finalMessage();
        } catch (errorStream) {
          if (!cortadoPorTiempo) throw errorStream;
        } finally {
          clearTimeout(temporizador);
        }

        const tokensPrevios = { e: previo?.tokens_entrada ?? 0, s: previo?.tokens_salida ?? 0 };

        if (!final) {
          // Se acabó el tiempo de esta llamada: se guarda lo avanzado y se pide continuar.
          const estEntrada = Math.ceil((sistema.length + mensaje.length + parcialPrevio.length) / 3.5);
          const estSalida = Math.ceil(acumulado.length / 3.5);
          await admin
            .from("consenso_pasos")
            .update({
              resultado: parcialPrevio + acumulado,
              estado: "corriendo",
              tokens_entrada: tokensPrevios.e + estEntrada,
              tokens_salida: tokensPrevios.s + estSalida,
              updated_at: new Date().toISOString(),
            })
            .eq("corrida_id", id)
            .eq("subpaso", sub);
          enviar("\n[CONTINUA]");
          return;
        }

        if (String(final.stop_reason) === "refusal") throw new Error("El modelo rechazó procesar este contenido.");
        const texto = (
          parcialPrevio +
          final.content
            .filter((b): b is Anthropic.TextBlock => b.type === "text")
            .map((b) => b.text)
            .join("")
        ).trim();
        if (!texto) throw new Error("El modelo no devolvió contenido. Vuelve a intentarlo.");

        const truncado = final.stop_reason === "max_tokens";
        // Los pasos sin revisión humana (2 y 3) quedan «Completados» solos, salvo que se hayan cortado.
        const completarSolo = !!def.autoAprobar && !truncado;
        await admin
          .from("consenso_pasos")
          .update({
            resultado: texto,
            estado: completarSolo ? "aprobado" : "por_revisar",
            truncado,
            desactualizado: false,
            error: null,
            tokens_entrada: tokensPrevios.e + (final.usage?.input_tokens ?? 0),
            tokens_salida: tokensPrevios.s + (final.usage?.output_tokens ?? 0),
            revisado_por: null,
            revisado_en: completarSolo ? new Date().toISOString() : null,
            updated_at: new Date().toISOString(),
          })
          .eq("corrida_id", id)
          .eq("subpaso", sub);
        await marcarSiguientesDesactualizados(admin, id, sub as Subpaso);
      } catch (e) {
        const mensajeError = e instanceof Error ? e.message : "No se pudo completar el paso.";
        // Si lo guardado era un avance parcial, queda marcado como incompleto
        // (no se puede aprobar hasta volver a correr el paso o completarlo a mano).
        const eraParcial = !!previo?.resultado && (continuar || previo.estado === "corriendo");
        await admin
          .from("consenso_pasos")
          .update({
            estado: previo?.resultado
              ? previo.estado === "aprobado" || previo.estado === "corriendo"
                ? "por_revisar"
                : previo.estado
              : "pendiente",
            ...(eraParcial ? { truncado: true } : {}),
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
