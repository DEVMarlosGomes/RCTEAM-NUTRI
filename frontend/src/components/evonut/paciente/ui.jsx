import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/evo-api";

/** Folha que sobe de baixo no celular (diálogo centralizado no computador). */
export function Folha({ titulo, onFechar, children, testid }) {
  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") onFechar(); };
    window.addEventListener("keydown", esc);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = antes; };
  }, [onFechar]);
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4" role="dialog" aria-label={titulo} onClick={onFechar}>
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto border-t border-[#1A1F26] bg-[#0B0D10] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:border"
        onClick={(e) => e.stopPropagation()} data-testid={testid}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-gray-300">{titulo}</h2>
          <button type="button" onClick={onFechar} className="-m-2 p-2 text-gray-400 hover:text-white" aria-label="Fechar"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export async function baixarPdf(url, nome, msgErro = "Não foi possível baixar agora.") {
  try {
    const r = await api.get(url, { responseType: "blob" });
    const href = window.URL.createObjectURL(new Blob([r.data], { type: "application/pdf" }));
    const a = document.createElement("a"); a.href = href; a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => window.URL.revokeObjectURL(href), 60000);
  } catch (e) {
    toast.error(e.response?.status === 404 ? "Seu plano ainda não foi liberado em PDF." : msgErro);
  }
}

/** Rótulo pequeno em caixa alta. */
export const Eyebrow = ({ children, className = "" }) => (
  <div className={`text-[10.5px] font-semibold uppercase tracking-[0.16em] text-gray-500 ${className}`}>{children}</div>
);

export const NIVEL_CARBO = { alto: "ALTO", medio: "MÉDIO", baixo: "BAIXO" };
