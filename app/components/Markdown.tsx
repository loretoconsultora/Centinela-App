"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// Muestra texto en markdown (con tablas). No admite HTML crudo.
export function Markdown({ texto }: { texto: string }) {
  return (
    <div className="md-resultado">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{texto}</ReactMarkdown>
    </div>
  );
}
