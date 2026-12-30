// Pasos que corren con IA en S1 y S2. Cada paso recibe los documentos cargados
// y los resultados aprobados de los pasos anteriores. Lógica pura.

export interface PasoSistema {
  id: string;
  titulo: string;
  prompt: string;
  /**
   * Qué documentos lee el paso (para gastar menos): «todos» (por defecto),
   * «ninguno» (trabaja solo con los pasos aprobados), «fichas» (el inicio de
   * cada documento) o una lista de ids de documentos acordados.
   */
  docs?: "todos" | "ninguno" | "fichas" | string[];
  /** Se corre una vez por caso, cada una solo con los documentos de ese caso. */
  porCaso?: boolean;
}

export const REGLAS_SISTEMA = `Trabajas para el equipo núcleo de Venezuela, Tierra de Gracia (VTG), en el diseño de un currículo nacional. Responde en español, en markdown, con tablas cuando se pidan.
Reglas fijas:
- Usa solo los documentos cargados y los resultados de pasos anteriores. No inventes fuentes, datos, documentos ni citas.
- Toda afirmación lleva su fuente (documento y página o sección). Si no hay sustento, escribe «sin sustento citado».
- Si falta información para un caso o una variable, escríbelo como pendiente y sigue con lo demás; no frenes la corrida.
- Aplica las mismas reglas a todos los casos, incluido VTG.
- Un documento que no es un currículo (por ejemplo, las propuestas de contenidos de Venezuela de septiembre 2025, Identidad y Prácticas del Lenguaje) no es un caso: no lo codifiques ni lo cuentes en la comparación entre casos. Úsalo solo como referencia y márcalo así.
- El currículo de inicial 2005 de Venezuela existe, pero queda fuera del análisis por ahora porque el archivo es muy pesado; menciónalo como pendiente, sin que frene la corrida.
- Las decisiones marcadas como «decisión de Any» van señaladas con «*».
- Al final de cada paso, cierra con la sección «## Almacén de viabilidad»: una tabla Hallazgo | Fuente | Por qué no es curricular, solo con lo nuevo que apareció en este paso y que no es curricular (infraestructura, servicios, alimentación, docentes, conectividad, institucional o legal, etc.). Si no hay nada nuevo, escribe debajo «Sin hallazgos nuevos». Esta sección es la que se compila al final para el Almacén.`;

export const PASOS_SISTEMA: Record<string, PasoSistema[]> = {
  s1: [
    {
      id: "1.2",
      titulo: "Fichas de las fuentes",
      prompt: `Haz la ficha técnica de cada fuente cargada. Fuentes válidas: SECEL y PISA (las más confiables) y ENCOVI 2025. El MPPE no se usa como fuente por falta de rigor; si aparece, márcalo como «solo contraste».
Tabla: Fuente | Institución | Año | Qué mide | Cobertura (público, privado, nacional, estado) | Grados o edades | Páginas de la ficha | Confiabilidad (alta, media, baja) | Notas.`,
    },
    {
      id: "1.3",
      titulo: "Filtrar lo curricular",
      prompt: `Extrae de las fuentes los datos y hallazgos, cada uno con su página o lámina de origen, y clasifícalos: adquisición de conocimientos (L), implementación curricular (I), contenido (P), migración y trabajo juvenil (M, T) u otro (no curricular). Decide qué se incluye en el diagnóstico y qué no, con su motivo.
Tabla: Dato o hallazgo | Variable (código del paso 1.1, o «ninguna») | Categoría | Fuente y página | Se incluye (sí, no, solo contexto) | Motivo.
Todo lo que no es curricular (por ejemplo PAE, fallas de agua, luz y transporte, dispositivos e internet, sueldos docentes, propuestas institucionales) no se descarta: va en la sección «Almacén de viabilidad» del final, con su fuente. Explica en una línea, antes de esa sección, cuántos hallazgos pasan al almacén.`,
    },
    {
      id: "1.4",
      titulo: "Tabla maestra",
      prompt: `Arma la tabla maestra solo con los datos que el paso 1.3 dejó dentro del diagnóstico: lo logrado (L) e implementado (I). Califica solo Lenguaje y Matemática; L6 (ciencias, sociales, inglés) se lista como «no se califica por falta de datos». Incluye las variables de migración y trabajo juvenil de ENCOVI 2025 definidas en el paso 1.1 (M1 a M3 y T1 a T3), con la lámina de origen.
Tabla: Código | Variable | Área | Grado o tramo | Valor | Unidad | Fuente y página | Año | Semáforo de confianza (verde, amarillo, rojo) | Nota.
No repitas en el almacén lo que el paso 1.3 ya mandó; solo lo nuevo.`,
    },
    {
      id: "1.5",
      titulo: "Comparación entre fuentes y períodos",
      prompt: `Compara las fuentes entre sí y entre períodos para cada variable de la tabla maestra. Señala coincidencias, contradicciones y su posible explicación (por ejemplo, el MPPE solo mide escuelas públicas).
Tabla: Variable | Fuente A | Fuente B | Coinciden (sí, no, parcial) | Diferencia | Explicación posible | Qué se concluye.`,
    },
    {
      id: "1.6",
      titulo: "Calificación por área y acción",
      prompt: `Califica cada área (Lenguaje y Matemática) con la rúbrica de cuatro niveles medida contra estándares internacionales: Crítico, Débil, En desarrollo, Adecuado. Basta una fuente en dos cursos para sostener un nivel.
Acción por nivel*: Crítico, nivelación. Débil, refuerzo. En desarrollo, consolidación (ajustar secuencia y tiempos y revisar en la siguiente medición). Adecuado, profundización (subir la exigencia hacia el estándar internacional). Marca la columna Acción con «*» porque es decisión de Any a partir de los comentarios del equipo.
Tabla: Área | Nivel | Evidencia (fuente, grado, valor) | Acción* | Qué cambia en el currículo.
Después, 8 preguntas detonadoras para el debate del Sistema 3, cada una ligada a un hallazgo.`,
    },
    {
      id: "1.7",
      titulo: "Resumen y cierre",
      prompt: `Redacta el resumen de la situación educativa para el equipo: una página, en párrafos, con la fuente al lado de cada afirmación y una línea «Qué cambia en el currículo» por área. Luego la lista de verificación de la compuerta 2.
Tabla: Criterio | Cumple (sí, no) | Qué falta | Responsable (Mónica aprueba cada salida; Yrabel verifica cifras). La compuerta 1 ya está cerrada*: Claudia revisó I1 a I8 y no hay variables macro de Emiliana; no la listes como pendiente.`,
    },
  ],
  s2: [
    {
      id: "2.1",
      titulo: "Marco y libro de códigos",
      docs: ["s2-variables"],
      prompt: `Con el documento de variables del equipo, arma el libro de códigos. Respeta las familias y la dueña de cada variable: filosóficas (Yrabel y Zully), políticas y sociales (Mónica), pedagógicas (Claudia con Gaby), autonomía y emprendimiento (Yrabel, por confirmar), integración STEM (Gabriela). No fusiones variables sin marcarlo; une las repetidas y dilo.
Escala*: Presencia 0 no aparece, 1 se menciona, 2 se desarrolla, 3 es eje central. Orientación (solo variables de dos polos) 1 polo A pleno a 5 polo B pleno, 3 mixto; nombra los polos en neutro con las palabras del equipo. Marca explícito o implícito (currículo oculto).
Tabla: ID | Familia | Variable | Dueña | Definición operativa | Polo A | Polo B | Evidencia válida | Ejemplo.`,
    },
    {
      id: "2.2",
      titulo: "Fichas de los documentos",
      docs: "fichas",
      prompt: `Haz la ficha de cada documento cargado. Casos: Venezuela 1997, Venezuela chavista (2007), Cuba, China, Rusia, Alemania nazi y el perfil deseado de VTG. México e Italia no tienen documentos: lístalos como pendientes fuera del alcance por ahora*. Las propuestas de septiembre de 2025 se fichan como referencia, no como caso. Ves el inicio de cada documento (portada, índice y primeras páginas): lo que no aparezca se marca «no consta».
Tabla: Documento | Caso | País | Año | Etapa (inicial, primaria, media) | Oficial o estudio académico | Original o traducción | Páginas relevantes.
Después, el mapa de cobertura: Caso × Familia de variables, con «sí», «parcial», «sin documento» o «por confirmar en 2.3» si el inicio del documento no alcanza para saberlo.`,
    },
    {
      id: "2.3",
      titulo: "Codificación con evidencia",
      porCaso: true,
      prompt: `Codifica el caso indicado con el libro de códigos aprobado (paso 2.1), solo con los documentos de ese caso. Unidad de análisis*: unidad curricular (objetivo, contenido o principio por etapa y área) en los currículos oficiales; por documento en los estudios académicos. Abre con un párrafo de introducción sobre los principios y fines educativos del caso.
Una fila por cada variable del libro de códigos, sin saltarte ninguna. Tabla: ID | Variable | Cita textual breve (hasta 40 palabras) | Página | Presencia (0-3) | Orientación (1-5 o n/a) | Explícito o implícito | Confianza. Sin evidencia: «sin evidencia», no la infieras.`,
    },
    {
      id: "2.4",
      titulo: "Comparación",
      docs: "ninguno",
      prompt: `Compara los casos variable por variable con la codificación aprobada.
1) Perfil: Variable | Venezuela 1997 | Venezuela chavista | Cuba | China | Rusia | Alemania nazi | VTG | Brecha con VTG.
2) Elementos en común entre el currículo chavista y los regímenes de referencia, con cita por caso.
3) Elementos diferenciadores de VTG.
4) Límite de cada afirmación: Afirmación | Cobertura | Traducción | Año y etapa | Semáforo.`,
    },
    {
      id: "2.5",
      titulo: "Escenarios y sensibilidad",
      docs: ["s1-diagnostico"],
      prompt: `Alcance de la simulación*: A (perfiles y sensibilidad) y B (escenarios con juicio de expertos). No hagas modelo predictivo. Toma como punto de partida la situación de los aprendizajes del diagnóstico del Sistema 1.
1) Influencia: Variable | Influye en | Influencia 0-3 | Dependencia 0-3 | Razón (propuesta para que califiquen Mónica y Claudia).
2) Escenarios: seguir un régimen de referencia, seguir el modelo chavista, seguir el perfil VTG. Escenario | Supuestos | Variables que cambian | Efecto esperado | Lo que no puede afirmar.
3) Sensibilidad: mueve una variable clave a la vez. Variable | De → a | Cambio en el perfil | Distancia a cada modelo. No es una predicción.`,
    },
    {
      id: "2.6",
      titulo: "Justificación del currículo nuevo",
      docs: ["s1-diagnostico"],
      prompt: `Propósito de S2*: justificar por qué hace falta un currículo nuevo y aportar insumos para el alcance, los propósitos, los fines y los principios. No definas el modelo pedagógico (eso es del Sistema 5). Usa el diagnóstico del Sistema 1 (situación de los aprendizajes) como evidencia de por qué hace falta un currículo nuevo, y cítalo como «S1, paso 1.7» o «S1, paso 1.6».
Redacta el documento de justificación en párrafos, con la fuente al lado de cada afirmación. Después: lista de elementos diferenciadores y lista de elementos similares (Elemento | Frente a qué caso | Evidencia). Cierra con la compuerta 2: Criterio | Cumple | Falla | Dónde, y la lista de pendientes (incluye México e Italia).`,
    },
  ],
};
