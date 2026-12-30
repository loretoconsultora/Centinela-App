// Contenido de las vistas de S1 y S2 (30 de diciembre de 2026). Sale de los
// documentos de cada sistema en el Drive de VTG. Es una vista de lectura: los
// sistemas todavía no corren con IA dentro de la plataforma.

export type Marca = "cerrado" | "aprobacion" | "info" | "pendiente";

export interface Proceso {
  id: string;
  nombre: string;
  pregunta: string;
  salida: string;
  pasos?: { id: string; nombre: string; quien: string }[];
}

export interface Decision {
  id: string;
  tema: string;
  decision: string;
  /** Decisión que tomó Any a partir de los comentarios del equipo: va en amarillo con «*». */
  deAny?: boolean;
}

export interface Pendiente {
  texto: string;
  quien: string;
  marca: Marca;
}

export interface Caso {
  caso: string;
  documentos: string;
  enlace?: string;
  estado: Marca;
  nota: string;
}

export interface ContenidoSistema {
  proposito: string;
  salida: string;
  procesos: Proceso[];
  decisiones: Decision[];
  pendientes: Pendiente[];
  casos?: Caso[];
  escala?: string[];
  variables?: { familia: string; cuantas: number; duena: string }[];
}

export const CONTENIDO: Record<string, ContenidoSistema> = {
  s1: {
    proposito:
      "Diagnóstico de la situación educativa de Venezuela: lo prescrito, lo implementado y lo logrado, con datos públicos y verificables.",
    salida:
      "Resumen de la situación con fuente por afirmación, nota por área con su acción para el diseño curricular, hallazgos para el almacén de viabilidad y preguntas detonadoras para el Sistema 3.",
    procesos: [
      { id: "1.1", nombre: "Propósito y variables", pregunta: "¿Qué medimos y con qué criterio?", salida: "Variables aprobadas (compuerta 1)" },
      { id: "1.2", nombre: "Recopilar y fichar fuentes", pregunta: "¿Qué fuentes hay y qué tan confiables son?", salida: "Fichas de fuente: SECEL, PISA y ENCOVI 2025" },
      { id: "1.3", nombre: "Filtrar lo curricular", pregunta: "¿Qué es curricular y qué no?", salida: "Lo no curricular pasa al almacén de viabilidad" },
      { id: "1.4", nombre: "Ordenar y llevar a una misma escala", pregunta: "¿Cómo se comparan los datos?", salida: "Tabla maestra con semáforo de confianza" },
      { id: "1.5", nombre: "Comparar", pregunta: "¿Qué dicen las fuentes entre sí y en el tiempo?", salida: "Comparativo entre fuentes y períodos" },
      { id: "1.6", nombre: "Calificar y resumir", pregunta: "¿En qué nivel está cada área?", salida: "Nota por área con rúbrica de cuatro niveles y su acción" },
      { id: "1.7", nombre: "Inspección y cierre", pregunta: "¿Está listo para usarse?", salida: "Versión vigente (compuerta 2)" },
    ],
    decisiones: [
      { id: "1", tema: "Áreas que se califican", decision: "Lenguaje y Matemática. L6 (ciencias, sociales, inglés) no se califica por ahora porque no hay datos." },
      { id: "2", tema: "Nivel esperado", decision: "Estándares internacionales, con columna de acción para el diseño curricular." },
      { id: "2b", tema: "Acción por nivel", decision: "Crítico: nivelación. Débil: refuerzo. En desarrollo: consolidación (ajustar secuencia y tiempos y revisar en la siguiente medición). Adecuado: profundización (subir la exigencia hacia el estándar internacional).", deAny: true },
      { id: "3", tema: "Matemática", decision: "Sigue en Crítico. Basta una fuente en dos cursos." },
      { id: "4", tema: "Migración y trabajo juvenil", decision: "Se incluyen, con las variables de ENCOVI 2025." },
      { id: "5", tema: "Relación con S2", decision: "S1 cierra sin la síntesis del currículo vigente; esa comparación va en S2." },
      { id: "6", tema: "Fuente que pesa más", decision: "SECEL y PISA. El MPPE queda fuera por falta de rigor." },
      { id: "7", tema: "Eventos de alto impacto", decision: "Queda como hipótesis sin dato." },
      { id: "8", tema: "Forma de enseñar heredada", decision: "No se incorpora: S1 se basa en aprendizajes, no en causas." },
      { id: "9", tema: "Personas", decision: "Califican Claudia e Yrabel. Yrabel verifica las cifras. Claudia revisa I1 a I8." },
      { id: "10", tema: "Cómo se ve en la plataforma", decision: "Se usan las respuestas de Mónica." },
      { id: "11", tema: "Compuerta 1", decision: "Cerrada: Claudia revisó I1 a I8 y no hay variables macro de Emiliana.", deAny: true },
      { id: "12", tema: "Dueña y aprobación", decision: "Mónica es la única dueña del S1 y aprueba cada salida.", deAny: true },
    ],
    pendientes: [
      { texto: "Definir las variables de migración y trabajo juvenil y sacarlas de ENCOVI 2025", quien: "Loreto y Mónica", marca: "info" },
      { texto: "Verificar las 7 cifras señaladas", quien: "Yrabel", marca: "aprobacion" },
      { texto: "Doble calificación por área", quien: "Claudia e Yrabel", marca: "aprobacion" },
      { texto: "Dar destino a los 5 hallazgos del almacén", quien: "Claudia", marca: "aprobacion" },
      { texto: "Aprobar cada salida de la corrida", quien: "Mónica", marca: "aprobacion" },
      { texto: "Correr el sistema en la plataforma con IA (documentos ya precargados desde Insumos para S1)", quien: "Loreto", marca: "pendiente" },
    ],
  },
  s2: {
    proposito:
      "Justifica por qué hace falta un currículo nuevo y entrega a S3 y S5 los insumos para el alcance, los propósitos, los fines y los principios. No define el modelo pedagógico (eso es S5).",
    salida:
      "Documento de justificación, lista de elementos diferenciadores y lista de elementos similares frente a los currículos anteriores y de referencia.",
    procesos: [
      { id: "2.1", nombre: "Definir el marco de comparación", pregunta: "¿Qué se compara, con qué casos y con qué variables?", salida: "Marco aprobado (compuerta 1)", pasos: [
        { id: "2.1.1", nombre: "Propósito y pregunta rectora", quien: "Mónica" },
        { id: "2.1.2", nombre: "Casos y recorte", quien: "Mónica y Claudia" },
        { id: "2.1.4", nombre: "Mapa de variables por familia", quien: "IA, validan las dueñas" },
        { id: "2.1.5", nombre: "Libro de códigos", quien: "IA con Loreto, Mónica y Claudia" },
        { id: "2.1.6", nombre: "Compuerta 1", quien: "Aprueba Mónica" },
      ] },
      { id: "2.2", nombre: "Reunir y fichar los documentos", pregunta: "¿Qué documentos hay de cada caso?", salida: "Registro de documentos y mapa de cobertura", pasos: [
        { id: "2.2.1", nombre: "Reunir documentos oficiales o estudios académicos", quien: "Claudia y Mónica" },
        { id: "2.2.4", nombre: "Ficha de cada documento", quien: "IA, valida el equipo" },
      ] },
      { id: "2.3", nombre: "Codificar los currículos", pregunta: "¿Qué dice y qué transmite cada currículo?", salida: "Matriz con cita y página", pasos: [
        { id: "2.3.2", nombre: "Extraer evidencia con cita y página", quien: "IA, se verifica una muestra" },
        { id: "2.3.3", nombre: "Asignar valor, explícito o implícito", quien: "IA, validan Mónica y Claudia" },
        { id: "2.3.5", nombre: "Conciliar diferencias", quien: "Decide Mónica o Claudia" },
      ] },
      { id: "2.4", nombre: "Comparar", pregunta: "¿En qué cambió, en qué coincide y qué tienen en común?", salida: "Comparativo con límites declarados", pasos: [
        { id: "2.4.2", nombre: "Comparar variable por variable", quien: "IA" },
        { id: "2.4.3", nombre: "Elementos comunes y diferenciadores", quien: "IA, valida Mónica" },
        { id: "2.4.5", nombre: "Límite de cada comparación", quien: "IA, confirma una persona" },
      ] },
      { id: "2.5", nombre: "Modelar y simular escenarios", pregunta: "¿Qué pasa si se sigue cada modelo?", salida: "Perfiles, sensibilidad y escenarios con supuestos", pasos: [
        { id: "2.5.1", nombre: "Alcance: A y B", quien: "Decidido" },
        { id: "2.5.2", nombre: "Mapa de influencia", quien: "IA propone, califican Mónica y Claudia" },
        { id: "2.5.4", nombre: "Escenarios con supuestos", quien: "Decide el equipo" },
        { id: "2.5.5", nombre: "Simulador y sensibilidad", quien: "IA, revisa Loreto" },
      ] },
      { id: "2.6", nombre: "Redactar la justificación", pregunta: "¿Por qué hace falta un currículo nuevo?", salida: "Justificación y listas (compuerta 2)", pasos: [
        { id: "2.6.2", nombre: "Borrador con fuente en cada afirmación", quien: "IA, se verifican las citas" },
        { id: "2.6.3", nombre: "Diferenciadores y similares", quien: "IA" },
        { id: "2.6.4", nombre: "Panel de revisión", quien: "IA simula, revisión final humana" },
        { id: "2.6.5", nombre: "Compuerta 2", quien: "Firman Mónica y Claudia" },
      ] },
      { id: "2.7", nombre: "Cierre y actualización", pregunta: "¿Cómo se mantiene vigente?", salida: "Versión vigente", pasos: [
        { id: "2.7.2", nombre: "Publicar la versión vigente", quien: "Mónica" },
      ] },
    ],
    decisiones: [
      { id: "D1", tema: "Propósito", decision: "Justifica el currículo nuevo y aporta insumos para alcance, propósitos, fines y principios.", deAny: true },
      { id: "D2", tema: "Casos", decision: "Todos los documentos que compartió Mónica. México sale del alcance por ahora y queda como pendiente, sin frenar la corrida.", deAny: true },
      { id: "D3", tema: "Unidad de análisis", decision: "Unidad curricular con cita en los currículos oficiales; por documento en los estudios académicos. Cada caso abre con una introducción de principios y fines.", deAny: true },
      { id: "D4", tema: "Variables", decision: "Las 69 variables del equipo, cada una con la dueña que la propuso.", deAny: true },
      { id: "D5", tema: "Simulación", decision: "A (perfiles y sensibilidad) y B (escenarios con juicio de expertos). C queda fuera.", deAny: true },
      { id: "D6", tema: "Currículo oculto", decision: "Lenguaje, valores, ejemplos y actividades con cita; mismas reglas para todos los casos." },
      { id: "D7", tema: "Fuentes", decision: "Documentos oficiales; estudios académicos serios si no hay oficiales." },
      { id: "D9", tema: "Roles", decision: "Dueña: Mónica. Apoyo pedagógico: Claudia. Método y herramienta: Loreto." },
    ],
    casos: [
      { caso: "Venezuela 1997", documentos: "Currículo Básico Nacional 1997 (.docx)", enlace: "https://drive.google.com/file/d/1WQ5z9lAKqofi_EOoPtp_535aiZFW6sJ6/view", estado: "cerrado", nota: "Básica" },
      { caso: "Venezuela chavista", documentos: "Currículo Bolivariano 2007: inicial, primaria y secundaria", enlace: "https://drive.google.com/file/d/1L3CAW2bP226lS18mLQWiDh1KQ2r5FQEL/view", estado: "cerrado", nota: "Inicial, primaria y media. Inicial y primaria las mandó Claudia" },
      { caso: "Referencia: Venezuela 2025", documentos: "Propuestas de contenidos de septiembre 2025: Identidad y Prácticas del Lenguaje", enlace: "https://drive.google.com/file/d/17j2aoCOE7uT_Bfy8z_1t2Dhe8PmwQfXQ/view", estado: "info", nota: "No son currículos (Claudia). Solo para comparar, no se codifican como caso" },
      { caso: "Cuba", documentos: "Adaptaciones curriculares 2020-2021: primaria, primera infancia, escuelas pedagógicas", estado: "cerrado", nota: "Inicial, primaria y media superior" },
      { caso: "China", documentos: "Estándar curricular nacional; plan de educación obligatoria (traducción)", estado: "cerrado", nota: "Básica" },
      { caso: "Rusia", documentos: "Plan unificado soviético, era stalinista, sistema actual y estándares federales", estado: "cerrado", nota: "Histórico y actual" },
      { caso: "Alemania nazi", documentos: "Dos estudios académicos (1933 a 1945)", estado: "cerrado", nota: "Estudio académico" },
      { caso: "Perfil deseado de VTG", documentos: "Borrador 1 del Núcleo Curricular; papel de trabajo del primer avance", estado: "cerrado", nota: "Todas las etapas" },
      { caso: "México", documentos: "Sin documentos", estado: "pendiente", nota: "Fuera del alcance por ahora" },
      { caso: "Italia", documentos: "Sin documentos", estado: "pendiente", nota: "Fuera del alcance por ahora" },
    ],
    variables: [
      { familia: "Filosóficas", cuantas: 15, duena: "Yrabel y Zully" },
      { familia: "Políticas y sociales", cuantas: 17, duena: "Mónica (2 de Yrabel)" },
      { familia: "Pedagógicas", cuantas: 10, duena: "Claudia, con Gaby" },
      { familia: "Autonomía y emprendimiento", cuantas: 21, duena: "Yrabel (por confirmar)" },
      { familia: "Integración STEM", cuantas: 6, duena: "Gabriela" },
    ],
    escala: [
      "Presencia, para todas: 0 no aparece · 1 se menciona · 2 se desarrolla · 3 es eje central.",
      "Orientación, para las de dos polos: 1 polo A pleno · 2 tiende a A · 3 mixto · 4 tiende a B · 5 polo B pleno.",
      "Explícito o implícito: si la evidencia está escrita o se lee en actividades, ejemplos y lenguaje (currículo oculto).",
    ],
    pendientes: [
      { texto: "Currículos de México e Italia", quien: "Sin responsable por ahora", marca: "pendiente" },
      { texto: "Currículo de inicial 2005: ya se cuenta con el recurso, pero es muy pesado para leerse y consultarse. Queda fuera del análisis por ahora, hasta que se comprima el archivo. S2 funciona bien sin él", quien: "Loreto", marca: "pendiente" },
      { texto: "Confirmar la dueña de las variables de autonomía y emprendimiento", quien: "Mónica", marca: "info" },
      { texto: "Aprobar la compuerta 1 (marco y libro de códigos)", quien: "Mónica", marca: "aprobacion" },
      { texto: "Correr el sistema en la plataforma con IA", quien: "Loreto, tras la clave nueva de la API", marca: "pendiente" },
    ],
  },
};
