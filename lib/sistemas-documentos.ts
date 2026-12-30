// Documentos acordados de cada sistema: la plataforma los trae sola desde el
// Drive de VTG, sin que nadie tenga que adjuntarlos. Lógica pura.

export interface DocumentoAcordado {
  id: string;
  titulo: string;
  porque: string;
  enlace: string;
  /** Caso al que pertenece (S2): en la codificación cada caso se corre solo con sus documentos. */
  caso?: string;
  /** Si todavía no se puede traer del Drive, por qué (no se intenta cargar). */
  pendiente?: string;
  /** Se lista pero no se lee con IA (por ejemplo, un original sin texto legible). */
  soloConsulta?: string;
  /** Viene del resultado aprobado de otro sistema, no del Drive. */
  deSistema?: { sistema: string; pasos: string[] };
}

/** Sección de la pantalla de resultado: qué paso mostrar y con qué título. */
export interface SeccionResultado {
  paso: string;
  titulo: string;
}

export interface BaseSistema {
  /** Qué abarca el diagnóstico o el análisis. */
  alcance: string[];
  documentos: DocumentoAcordado[];
  /** Pasos que se corren una sola vez y quedan fijos, con la fecha de su corrida. */
  pasosFijos: Record<string, string>;
  /** Pasos que se muestran en la pantalla de resultado, en este orden. */
  resultado: SeccionResultado[];
  /** Palabras de la pantalla: «diagnóstico» en S1, «análisis» en S2. */
  palabra: string;
  /** Paso ya definido por el equipo: no se corre con IA, se muestra y se pasa a los demás pasos. */
  pasoDefinido?: { id: string; titulo: string; pregunta: string; salida: string; estado: string; texto: string };
}

const drive = (id: string) => `https://drive.google.com/file/d/${id}/view`;

export const BASE_SISTEMA: Record<string, BaseSistema> = {
  s1: {
    alcance: [
      "Situación educativa de Venezuela con datos hasta el cierre de 2025: lo prescrito, lo implementado y lo logrado.",
      "Se califican Lenguaje y Matemática. L6 (ciencias, sociales e inglés) no se califica por ahora porque no hay datos.",
      "El nivel esperado son los estándares internacionales, con una acción para el diseño curricular por área.",
      "Se incluyen migración y trabajo juvenil, con ENCOVI 2025.",
      "Fuera del alcance: el MPPE como fuente (falta de rigor), las causas como la forma de enseñar heredada, y la síntesis del currículo vigente (va en S2).",
    ],
    documentos: [
      {
        id: "secel-2025",
        titulo: "Informe SECEL, abril 2025",
        porque: "Fuente principal sobre aprendizajes en Venezuela. SECEL y PISA son las fuentes que más pesan.",
        enlace: drive("1KbghtUFQ8dDm2AZ5JyxScQu8jbo_augx"),
      },
      {
        id: "pisa-secel",
        titulo: "Informe PISA-SECEL",
        porque: "Pone los resultados de SECEL frente a PISA, para medir contra el estándar internacional.",
        enlace: drive("1xIJfpytPXkJkbJAPaQ9_WhHzPbhCTcXL"),
      },
      {
        id: "pisa-2025-p1",
        titulo: "PISA 2025, Volume I (OCDE), parte 1: resumen y resultados por materia",
        porque: "Referencia internacional para el nivel esperado en Lenguaje y Matemática: resumen ejecutivo, qué es PISA y resultados de 2025.",
        enlace: drive("1KnUvD0PeSC0LzcRzLddo3od1AXex3rHF"),
      },
      {
        id: "pisa-2025-p2",
        titulo: "PISA 2025, Volume I (OCDE), parte 2: cambios entre ciclos y resultados por país",
        porque: "Tendencia entre ciclos y resultados por país, para comparar con América Latina.",
        enlace: drive("1QBL3j8Wcajqq7LP0ubT8qLTb_8AsNxUn"),
      },
      {
        id: "encovi-2025",
        titulo: "ENCOVI 2025, Encuesta Nacional sobre Condiciones de Vida",
        porque: "Condiciones de vida, migración y trabajo juvenil.",
        enlace: drive("1TsGs-sTFhGglm_tKSWb19aDZxrFFi2SL"),
      },
    ],
    pasosFijos: { "1.2": "diciembre de 2026" },
    palabra: "diagnóstico",
    resultado: [
      { paso: "1.7", titulo: "Resumen de la situación y compuerta 2" },
      { paso: "1.6", titulo: "Nota por área, acción y preguntas detonadoras para el Sistema 3" },
      { paso: "1.4", titulo: "Tabla maestra" },
      { paso: "1.3", titulo: "Lo que se filtró: qué entra al diagnóstico y qué pasa al almacén" },
    ],
    pasoDefinido: {
      id: "1.1",
      titulo: "Propósito y variables",
      pregunta: "¿Qué medimos y con qué criterio?",
      salida: "Variables aprobadas (compuerta 1)",
      estado: "Definido el 5 de diciembre de 2026 · compuerta 1 cerrada*",
      texto: `### Propósito
El diagnóstico es informativo y de decisión. Criterio central (Mónica): el estado de adquisición de los aprendizajes básicos.

| Decisión que informa | Qué responde |
|---|---|
| A. Aprendizajes (criterio central) | ¿Cuál es el estado de adquisición de los aprendizajes básicos? |
| B. Problemas del currículo actual | ¿Cuáles se priorizan? |
| C. Requisitos de implementación | ¿Cuáles pasan al almacén de viabilidad? |
| D. Línea base | ¿Desde dónde se miden las mejoras? |

### Variables por nivel
| ID | Variable | Definición operativa | Escala | Fuente | Decisión |
|---|---|---|---|---|---|
| P1 | Currículo prescrito de matemática y lengua | Contenidos y énfasis que declaran los programas oficiales vigentes | Cualitativa | Tabla de contenidos de VTG (última versión) | B |
| I1 | Asistencia regular | % de estudiantes que asiste de forma irregular a clases | % | ENCOVI 2025 | B, C |
| I2 | Trayectoria escolar | % de niños sin rezago escolar, por sexo, en 7 a 11 y 12 a 17 años | % | ENCOVI 2025 | B, D |
| I3 | Alimentación escolar (PAE) | % de beneficiarios del PAE que lo reciben todos los días | % | ENCOVI 2025 | C |
| I4 | Cobertura de 3 a 24 años | % de la población de 3 a 24 años escolarizada | % | ENCOVI 2025 | D |
| I5 | Cobertura por edad | % escolarizado por grupo de edad (6 a 11, 12 a 17) | % | ENCOVI 2025 | D |
| I6 | Sector de la matrícula | Distribución de la matrícula entre pública y privada | % | ENCOVI 2025 | C |
| I7 | Percepción de la calidad | % de acuerdo con «La calidad de la enseñanza es alta» | % | ENCOVI 2025 | B |
| I8 | Condición docente | Personal calificado y dominio de contenidos | Cualitativa | Informe SECEL | C |
| L1 | Matemáticas | Promedio, % de aprobados, nivel de desempeño | /20, %, niveles I a IV | Informe PISA-SECEL, Informe SECEL | A, B, D |
| L2 | Lectura y escritura | Lectura, escritura y comprensión lectora | /20, %, niveles I a IV | Informe PISA-SECEL, Informe SECEL | A, B, D |
| L3 | Brecha público y privado | Diferencia de desempeño entre colegios públicos y privados | Puntos /20 y % | Informe PISA-SECEL, Informe SECEL | A |
| L4 | Referencia histórica 2001 | UNESCO 2001 contra el porcentaje esperado, por nivel (solo contexto) | % por nivel | Informe PISA-SECEL | Contexto |
| L5 | Referencia regional | Miranda en PISA 2009+ | Puntos y niveles | Informe PISA-SECEL | Contexto |
| L6 | Ciencias y otras áreas | Ciencias, sociales, inglés y otras áreas | Sin dato | Sin dato | A, no se califica por ahora |

### Migración y trabajo juvenil*
Nivel implementado (contexto del aula y su entorno). Fuente: ENCOVI 2025, con el nombre de la lámina.

| ID | Variable | Definición operativa | Escala | Fuente (lámina de ENCOVI 2025) | Decisión |
|---|---|---|---|---|---|
| M1 | Efecto de la emigración en la población | Población estimada en 2025 frente a la proyectada, y cambios en los hogares atribuidos a la emigración | Millones de personas y % | «Estimaciones de la población venezolana», «Hogares: perfil demográfico» | D |
| M2 | Retorno de migrantes | % de personas emigradas que retornaron, por país de procedencia y antigüedad, y si retorna primero la población infantil | % | «Migrantes retornados reportados por los hogares» | C, D |
| M3 | Intención de retorno | % de migrantes con planes de retornar | % | «Propensión a retornar entre hombres y mujeres migrantes» | D |
| T1 | Desescolarización por trabajo | % de adolescentes (12 a 17) y jóvenes (18 a 24) fuera de la escuela cuya razón principal es «tiene que trabajar» | % | «Razón principal de la desescolarización de adolescentes y jóvenes» | B, C |
| T2 | Desescolarización por cuidado de hijos u hogar | % de adolescentes y jóvenes fuera de la escuela cuya razón principal es cuidar hijos u hogar | % | «Razón principal de la desescolarización de adolescentes y jóvenes» | B, C |
| T3 | Participación laboral de jóvenes de 15 a 24 | Población económicamente activa de 15 a 24 años, por sexo | Millares | «Población en edad de trabajar y población económicamente activa» | C |

Límite: ENCOVI no trae datos de niños que se quedaron sin sus padres ni de niños que llegan con otros currículos. Se marca «sin dato».

### Compuerta 1: cerrada
- Claudia revisó las variables I1 a I8.*
- No hay variables macro de Emiliana: la matriz queda como está.*
- Mónica es la única dueña del S1 y aprueba cada salida, paso por paso, con el botón Aprobar.*

\* Decisión de Any, a partir de los comentarios del equipo. Las variables M y T las definió Loreto con ENCOVI 2025, a pedido de Any.

Fuente: «Sistema 1 · Corrida de procesos y pasos (v0.2)», 7 de diciembre de 2026.`,
    },
  },
  s2: {
    palabra: "análisis",
    alcance: [
      "Compara el currículo vigente (Venezuela chavista, 2007) con el de 1997, con los regímenes de referencia (Cuba, China, Rusia y Alemania nazi) y con el perfil deseado de VTG.*",
      "Usa las 69 variables del equipo en cinco familias, cada una con su dueña. Escala: presencia de 0 a 3, orientación de 1 a 5 y si la evidencia es explícita o implícita (currículo oculto).*",
      "Simula A (perfiles y sensibilidad) y B (escenarios con juicio de expertos). C queda fuera.*",
      "Las propuestas de contenidos de septiembre de 2025 son referencia para comparar, no un caso (Claudia).",
      "Fuera del alcance por ahora: México e Italia (sin documentos) y el currículo de inicial 2005 (muy pesado para leerse).",
      "No define el modelo pedagógico: eso es del Sistema 5.",
    ],
    documentos: [
      { id: "s2-variables", caso: "Marco", titulo: "S2 Hoja de ruta y mapa de variables de comparación de currículos", porque: "Las 69 variables del equipo por familia, con su dueña. Base del libro de códigos (paso 2.1).", enlace: "https://docs.google.com/document/d/11Op6_peIJTTTiCbUxNhrHeyiQlCpq1KuMJi2q8WWzYo/edit" },
      { id: "s1-diagnostico", caso: "Marco", titulo: "Diagnóstico del Sistema 1 (resumen 1.7 y nota por área 1.6)", porque: "La situación de los aprendizajes en Venezuela: evidencia de por qué hace falta un currículo nuevo. Se trae sola de la corrida de S1, con lo último que aprobó Mónica.", enlace: "/sistemas/s1", deSistema: { sistema: "s1", pasos: ["1.7", "1.6"] } },
      { id: "s2-webs", caso: "Marco", titulo: "Webs para S2 (enlaces de Mónica)", porque: "Sitios oficiales de Cuba y China y fuentes del plan soviético, para contrastar.", enlace: "https://docs.google.com/document/d/1rJusLFr9SWpqaIyf-QDBsEpL2fRRnWCIy7Glp-BvCKs/edit" },
      { id: "ve-1997", caso: "Venezuela 1997", titulo: "Currículo Básico Nacional 1997", porque: "Caso de la etapa democrática anterior al chavismo: punto de partida de la comparación.", enlace: drive("1-niD_Ej9nQ9BLPpJSgHuyFXa3Hsx1nLe") },
      { id: "ve-2007-inicial", caso: "Venezuela chavista", titulo: "Currículo de Educación Inicial Bolivariana 2007", porque: "Currículo vigente, etapa inicial (lo mandó Claudia).", enlace: drive("1vKPTaVORsj9mA6VZ7GKd3Vi5m4-xU2DO") },
      { id: "ve-2007-primaria", caso: "Venezuela chavista", titulo: "Currículo de Educación Primaria Bolivariana 2007", porque: "Currículo vigente, etapa primaria (lo mandó Claudia).", enlace: "https://docs.google.com/document/d/1f4y-n769LmHRTaztsPkWTeYclLIqxB-DIw_MXbviohY/edit" },
      { id: "ve-2007-secundaria", caso: "Venezuela chavista", titulo: "Currículo Bolivariano Nacional, secundaria 2007", porque: "Currículo vigente, etapa media.", enlace: drive("1Wi5p-iy4EE29qM9p0mdgUpUqv4nmM-Oo") },
      { id: "cuba-primaria", caso: "Cuba", titulo: "Educación primaria de Cuba (folleto actualizado)", porque: "Régimen de referencia: adaptaciones curriculares de primaria.", enlace: drive("1MT_MfqOlQH0ml2x9fj6eY5xQeYgacZOG") },
      { id: "cuba-infancia", caso: "Cuba", titulo: "Programa de la Primera Infancia de Cuba", porque: "Régimen de referencia: etapa inicial.", enlace: drive("1usnXMQh4s1e-daGrd7ksPLJL-0RYa9LS") },
      { id: "cuba-pedagogicas", caso: "Cuba", titulo: "Escuelas pedagógicas de Cuba", porque: "Régimen de referencia: formación media y de docentes.", enlace: drive("1U8XvceOmuaWaW2vPeokh7M9Gx9eAGHYr") },
      { id: "china-estandar", caso: "China", titulo: "Estándar curricular nacional de educación básica de China (original en chino)", porque: "Régimen de referencia: estándar oficial.", enlace: drive("1vFdgJ7dbU7siwA13PCpYMGkrCQSwqXhN"), soloConsulta: "Está en chino y su texto no se puede extraer; la IA usa la traducción del plan, que cubre el caso." },
      { id: "china-plan", caso: "China", titulo: "Plan y estándares curriculares de educación obligatoria de China (traducción)", porque: "Régimen de referencia: plan de educación obligatoria, traducido.", enlace: drive("1CF588kmeNJ68zw27W9G5oaa2HVpZa8cP") },
      { id: "rusia-sovietico", caso: "Rusia", titulo: "Análisis del plan de estudios unificado soviético", porque: "Régimen de referencia: el plan soviético.", enlace: drive("1cFRSbILzT0wMn13KMOHSsRgfn5u1nmkW") },
      { id: "rusia-stalin", caso: "Rusia", titulo: "Resumen del currículo escolar de la era stalinista", porque: "Régimen de referencia: la era stalinista.", enlace: drive("1FgtnAC5TfxG_Z-2TVICPzBDeQU6QAU-H") },
      { id: "rusia-actual", caso: "Rusia", titulo: "Estructura del sistema educativo y currículo general de Rusia", porque: "Régimen de referencia: el sistema actual.", enlace: drive("1k6_xgPh3E66W5niKAhjr4G_tiK4cPbpT") },
      { id: "rusia-federales", caso: "Rusia", titulo: "Estándares educativos estatales federales de la Federación Rusa", porque: "Régimen de referencia: estándares federales vigentes.", enlace: drive("1kJzt3bHhRdWS9ldHmZrdTH5fn1GAq9-a") },
      { id: "alemania-educacion", caso: "Alemania nazi", titulo: "Education in Nazi Germany from 1933 to 1945", porque: "Régimen de referencia: estudio académico (no hay currículo oficial).", enlace: drive("12NNrwxT6pOlPgj5GkJjjlQ8j4aTNlD5S") },
      { id: "alemania-infancia", caso: "Alemania nazi", titulo: "Childhood in Nazi Germany", porque: "Régimen de referencia: estudio académico sobre la infancia.", enlace: drive("19jpp2AP_9qbXD07PXS1jxt5c1luHU3qQ") },
      { id: "vtg-borrador", caso: "Perfil deseado de VTG", titulo: "Borrador 1 del Núcleo Curricular de Educación Nacional (VTG)", porque: "El perfil deseado: contra qué se mide la distancia de cada caso.", enlace: drive("1-xYI9-vCnbWVVgdIRQNiuemBGwyklCsD") },
      { id: "vtg-papel", caso: "Perfil deseado de VTG", titulo: "Papel de trabajo sobre el primer avance del diseño curricular de VTG", porque: "El perfil deseado, con el avance del diseño.", enlace: drive("1bgpl_tbhu_qbCN7_wJmySfiXid290XxW") },
      { id: "ref-identidad", caso: "Referencia 2025", titulo: "Identidad, propuesta de contenidos (consulta), septiembre 2025", porque: "No es un currículo (Claudia): solo para comparar, no se codifica como caso.", enlace: drive("17j2aoCOE7uT_Bfy8z_1t2Dhe8PmwQfXQ") },
      { id: "ref-lenguaje", caso: "Referencia 2025", titulo: "Prácticas del Lenguaje, propuesta de contenidos (consulta), septiembre 2025", porque: "No es un currículo (Claudia): solo para comparar, no se codifica como caso.", enlace: "https://docs.google.com/document/d/1M_g30xauY2eWPARg7uyUpt0MS5WfuRKEvXG4UC-f1mY/edit" },
    ],
    pasosFijos: {},
    resultado: [
      { paso: "2.6", titulo: "Justificación del currículo nuevo, listas y compuerta 2" },
      { paso: "2.4", titulo: "Comparación entre casos y con VTG" },
      { paso: "2.5", titulo: "Escenarios y sensibilidad" },
      { paso: "2.3", titulo: "Codificación con evidencia, por caso" },
    ],
  },
};

/** Casos que se codifican uno por uno (los que no son marco ni referencia). */
export function casosCodificables(base: BaseSistema): string[] {
  const vistos: string[] = [];
  for (const d of base.documentos) {
    if (d.caso && d.caso !== "Marco" && !d.caso.startsWith("Referencia") && !vistos.includes(d.caso)) vistos.push(d.caso);
  }
  return vistos;
}

/** Qué paso de la corrida cierra cada proceso de la guía. «definido» = ya viene definido. */
export const PROCESO_PASO: Record<string, Record<string, string>> = {
  s1: { "1.1": "definido", "1.2": "1.2", "1.3": "1.3", "1.4": "1.4", "1.5": "1.5", "1.6": "1.6", "1.7": "1.7" },
  s2: { "2.1": "2.1", "2.2": "2.2", "2.3": "2.3", "2.4": "2.4", "2.5": "2.5", "2.6": "2.6", "2.7": "2.6" },
};

export const claveCorrida = (sistemaId: string) => `vtg-sistema-${sistemaId}`;
export const EVENTO_CORRIDA = "vtg-sistema-cambio";
