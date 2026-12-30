// Documentos acordados de cada sistema: la plataforma los trae sola desde el
// Drive de VTG, sin que nadie tenga que adjuntarlos. Lógica pura.

export interface DocumentoAcordado {
  id: string;
  titulo: string;
  porque: string;
  enlace: string;
}

export interface BaseSistema {
  /** Qué abarca el diagnóstico o el análisis. */
  alcance: string[];
  documentos: DocumentoAcordado[];
  /** Pasos que se corren una sola vez y quedan fijos, con la fecha de su corrida. */
  pasosFijos: Record<string, string>;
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
};

/** Qué paso de la corrida cierra cada proceso de la guía. «definido» = ya viene definido. */
export const PROCESO_PASO: Record<string, Record<string, string>> = {
  s1: { "1.1": "definido", "1.2": "1.2", "1.3": "1.4", "1.4": "1.4", "1.5": "1.5", "1.6": "1.6", "1.7": "1.7" },
  s2: { "2.1": "2.1", "2.2": "2.2", "2.3": "2.3", "2.4": "2.4", "2.5": "2.5", "2.6": "2.6", "2.7": "2.6" },
};

export const claveCorrida = (sistemaId: string) => `vtg-sistema-${sistemaId}`;
export const EVENTO_CORRIDA = "vtg-sistema-cambio";
