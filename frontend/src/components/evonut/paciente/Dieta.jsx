import React, { useEffect, useState } from "react";
import { ArrowLeftRight, Download, Loader2, ShoppingCart } from "lucide-react";
import { api } from "@/lib/evo-api";
import ListaCompras from "./ListaCompras";
import { Eyebrow, Folha, baixarPdf } from "./ui";

const CURTO = { alto: "alto", medio: "médio", baixo: "baixo" };

/** Aba Dieta (cli0 item 4): plano fácil de seguir, com as trocas liberadas e o PDF no fim. */
export default function Dieta() {
  const [dia, setDia] = useState(null);
  const [d, setD] = useState(null);
  const [troca, setTroca] = useState(null);
  const [baixando, setBaixando] = useState(false);
  const [compras, setCompras] = useState(false);
  useEffect(() => {
    api.get("/patient/dieta", { params: dia == null ? {} : { dia } }).then((r) => setD(r.data)).catch(() => setD({ publicado: false }));
  }, [dia]);

  if (!d) return <div className="rc-card flex items-center justify-center gap-2 p-10 text-gray-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando sua dieta…</div>;
  if (!d.publicado) return <div className="rc-card p-8 text-center text-[14px] text-gray-300" data-testid="dieta-a-caminho">Seu plano aparece aqui assim que o Rogério publicar.</div>;
  return (
    <div className="space-y-3" data-testid="aba-dieta">
      <div className="flex items-end justify-between gap-2 pt-1">
        <div><Eyebrow>Minha dieta{d.versao ? ` · plano v${d.versao}` : ""}</Eyebrow>
          <div className="mt-1 text-[13px] text-gray-400">{d.kcal ? `${d.kcal.toLocaleString("pt-BR")} kcal no dia` : ""}{d.tipo ? ` · ${d.tipo}` : ""}</div></div>
        <button type="button" onClick={() => setCompras(true)} className="rc-btn-ghost h-9 shrink-0 text-[12.5px]" data-testid="abrir-lista-compras"><ShoppingCart className="h-4 w-4" /> Lista de compras</button>
      </div>
      {compras && <ListaCompras onFechar={() => setCompras(false)} />}
      {d.dias?.length > 0 && (
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="tablist" aria-label="Dia da semana" data-testid="seletor-dias">
          {d.dias.map((x) => {
            const ativo = x.dia === d.dia_sel;
            return (
              <button key={x.data} role="tab" aria-selected={ativo} onClick={() => setDia(x.dia)}
                className={`flex h-14 w-[62px] shrink-0 flex-col items-center justify-center border text-[12.5px] ${ativo ? "border-rc-blue bg-rc-blue text-black" : "border-[#1A1F26] text-gray-300"}`}>
                <span className="font-semibold">{x.rotulo}</span>
                <span className={`text-[11px] ${ativo ? "text-black/80" : "text-gray-500"}`}>{CURTO[x.nivel] || (x.tipo || "").replace(/^Fase \d+ · /, "").slice(0, 8)}</span>
              </button>
            );
          })}
        </div>
      )}
      {d.refeicoes.map((r) => (
        <section key={r.idx} className="rc-card p-4" data-testid={`dieta-refeicao-${r.idx}`}>
          <header className="flex items-baseline justify-between gap-2">
            <h3 className="text-[15px] font-semibold uppercase tracking-[0.04em] text-white">{r.nome}</h3>
            <span className="shrink-0 text-[12.5px] tabular text-gray-400"><b className="text-rc-blue">{r.horario}</b>{r.kcal ? ` · ${r.kcal} kcal` : ""}</span>
          </header>
          <ul className="mt-2 divide-y divide-[#1A1F26]">
            {r.itens.map((it, i) => (
              <li key={i} className="flex min-h-11 items-center gap-2 py-1.5">
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] text-gray-100">{it.nome}</div>
                  <div className="text-[12.5px] tabular text-gray-400">{it.qtd}</div>
                  {it.obs && <div className="text-[12px] text-gray-500">{it.obs}</div>}
                </div>
                {it.subs.length > 0 && (
                  <button type="button" onClick={() => setTroca(it)} className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#1A1F26] text-rc-blueLight" aria-label={`Trocar ${it.nome}`} data-testid="abrir-trocas">
                    <ArrowLeftRight className="h-4 w-4" /></button>
                )}
              </li>
            ))}
          </ul>
          {r.opcoes.filter((o) => o.length).map((op, k) => (
            <div key={k} className="mt-2 border-t border-dashed border-[#2B3440] pt-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-500">Ou</div>
              <ul>{op.map((it, i) => <li key={i} className="flex justify-between gap-2 text-[13.5px]"><span className="text-gray-200">{it.nome}</span><span className="shrink-0 tabular text-gray-400">{it.qtd}</span></li>)}</ul>
            </div>
          ))}
          {r.observacao && <p className="mt-2 border-l-2 border-[#2B3440] pl-2 text-[12.5px] text-gray-400">{r.observacao}</p>}
        </section>
      ))}
      {d.orientacoes?.length > 0 && (
        <section className="rc-card p-4">
          <Eyebrow>Orientações</Eyebrow>
          <p className="mt-1 text-[13px] text-gray-300">Água: {(d.agua_ml / 1000).toLocaleString("pt-BR")} litros por dia, distribuídos ao longo do dia.</p>
          <ul className="mt-2 space-y-2">{d.orientacoes.map((o, i) => <li key={i} className="text-[13px] text-gray-300"><b className="text-white">{o.titulo}</b>{o.texto ? ` · ${o.texto}` : ""}</li>)}</ul>
        </section>
      )}
      <button type="button" disabled={baixando} onClick={async () => { setBaixando(true); await baixarPdf("/patient/diet/pdf", "meu-plano-alimentar.pdf"); setBaixando(false); }}
        className="rc-card flex w-full items-center justify-between p-4 text-left" data-testid="baixar-plano-pdf">
        <span className="text-[14px] text-white">Plano completo em PDF</span>
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-rc-blueLight">{baixando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar</span>
      </button>
      {troca && (
        <Folha titulo={`Trocar ${troca.nome} (${troca.qtd}) por`} onFechar={() => setTroca(null)} testid="folha-trocas">
          <ul className="divide-y divide-[#1A1F26]">
            {troca.subs.map((s, i) => <li key={i} className="flex min-h-11 items-center justify-between gap-3 py-2 text-[14px]"><span className="text-white">{s.nome}</span><span className="shrink-0 tabular text-gray-300">{s.qtd}</span></li>)}
          </ul>
          <p className="mt-3 text-[12.5px] text-gray-500">Mesmas calorias e carboidratos, liberadas pelo Rogério.</p>
        </Folha>
      )}
    </div>
  );
}
