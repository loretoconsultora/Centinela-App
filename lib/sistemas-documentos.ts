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
  },
};
