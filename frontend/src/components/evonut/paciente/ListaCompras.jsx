import React, { useEffect, useState } from "react";
import { Check, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/evo-api";
import { fmtData } from "@/lib/treino";
import { Folha } from "./ui";

const CHAVE = "rc_compras_marcados";
const lerMarcados = () => { try { return JSON.parse(localStorage.getItem(CHAVE) || "{}"); } catch { return {}; } };

/** Lista de compras dos próximos dias, somada do plano (cada dia com o seu tipo do ciclo de carbo), por grupo. */
export default function ListaCompras({ onFechar }) {
  const [dias, setDias] = useState(7);
  const [d, setD] = useState(null);
  const [marcados, setMarcados] = useState(lerMarcados);
  useEffect(() => { setD(null); api.get("/patient/lista-compras", { params: { dias } }).then((r) => setD(r.data)).catch(() => setD({ publicado: false })); }, [dias]);
  const alternar = (nome) => setMarcados((c) => {
    const novo = { ...c, [nome]: !c[nome] };
    try { localStorage.setItem(CHAVE, JSON.stringify(novo)); } catch { /* sem armazenamento */ }
    return novo;
  });
  const limpar = () => { setMarcados({}); try { localStorage.removeItem(CHAVE); } catch { /* */ } };
  const texto = () => [`Lista de compras · ${fmtData(d.de)} a ${fmtData(d.ate)}`, ...d.grupos.flatMap((g) => [``, g.grupo.toUpperCase(),
    ...g.itens.map((i) => `${marcados[i.nome] ? "✓" : "•"} ${i.nome} · ${i.quantidade}`)])].join("\n");
  const compartilhar = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "Lista de compras", text: texto() });
      else { await navigator.clipboard.writeText(texto()); toast.success("Lista copiada."); }
    } catch (e) { if (e?.name !== "AbortError") toast.error("Não foi possível compartilhar."); }
  };

  return (
    <Folha titulo="Lista de compras" onFechar={onFechar} testid="lista-compras">
      <div className="flex items-center gap-2">
        <div className="inline-flex border border-[#1A1F26]" role="radiogroup" aria-label="Período">
          {[[7, "7 dias"], [14, "14 dias"], [3, "3 dias"]].map(([n, rot]) => (
            <button key={n} type="button" role="radio" aria-checked={dias === n} onClick={() => setDias(n)}
              className={`h-9 px-3 text-[13px] ${dias === n ? "bg-white/[0.08] font-semibold text-white" : "text-gray-400"}`}>{rot}</button>
          ))}
        </div>
        {d?.publicado && <button type="button" onClick={compartilhar} className="rc-btn-ghost ml-auto h-9 text-[12.5px]"><Share2 className="h-4 w-4" /> Enviar</button>}
      </div>
      {!d ? <div className="py-8 text-center text-gray-400"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Somando o plano…</div>
        : !d.publicado ? <p className="py-6 text-center text-[13.5px] text-gray-400">A lista aparece quando o seu plano estiver publicado.</p> : (
          <>
            <p className="mt-2 text-[12px] text-gray-500">Soma do plano de {fmtData(d.de)} a {fmtData(d.ate)} (as opções de troca não entram). Quantidades em peso cru ou pronto, como no plano.</p>
            {d.grupos.map((g) => (
              <section key={g.grupo} className="mt-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">{g.grupo}</div>
                <ul className="mt-1 divide-y divide-[#1A1F26]">
                  {g.itens.map((i) => (
                    <li key={i.nome}>
                      <button type="button" onClick={() => alternar(i.nome)} aria-pressed={!!marcados[i.nome]} className="flex min-h-11 w-full items-center gap-3 py-1.5 text-left">
                        <span className={`flex h-5 w-5 shrink-0 items-center justify-center border ${marcados[i.nome] ? "border-rc-blue bg-rc-blue text-black" : "border-[#2B3440]"}`}>{marcados[i.nome] && <Check className="h-3.5 w-3.5" />}</span>
                        <span className={`min-w-0 flex-1 text-[14px] ${marcados[i.nome] ? "text-gray-500 line-through" : "text-gray-100"}`}>{i.nome}</span>
                        <span className="shrink-0 text-[13px] tabular text-gray-400">{i.quantidade}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {Object.values(marcados).some(Boolean) && <button type="button" onClick={limpar} className="mt-3 text-[13px] text-gray-400 underline">desmarcar tudo</button>}
          </>
        )}
    </Folha>
  );
}
