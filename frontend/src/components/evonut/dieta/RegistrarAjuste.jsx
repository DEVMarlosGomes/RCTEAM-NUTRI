import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/evo-api";

/**
 * "Registrar ajuste · vN" (2ª etapa · hist1): abre ao salvar o plano. O que mudou vem automático (comparando com a
 * versão anterior); o nutricionista marca o motivo em um clique, escreve a observação interna (o paciente não vê) e,
 * se quiser, um recado para o aluno. Peso, % de gordura e fase vêm da última avaliação.
 */
export function textoMudanca(m) {
  if (m.tipo === "inicial") return "Plano inicial";
  return m.de ? `${m.de} → ${m.para}` : m.para;
}

export default function RegistrarAjuste({ pid, planoId, nome, onFechar, onSalvo }) {
  const [previa, setPrevia] = useState(null);
  const [motivos, setMotivos] = useState([]);
  const [obs, setObs] = useState("");
  const [recado, setRecado] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    api.get(`/patients/${pid}/planos-manuais/${planoId}/ajustes/previa`).then((r) => {
      setPrevia(r.data);
      if (r.data.versao === 1) setMotivos(["Primeira consulta"]);
    }).catch((e) => { toast.error(formatApiError(e.response?.data?.detail)); onFechar(); });
  }, [pid, planoId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") onFechar(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onFechar]);

  const salvar = async () => {
    setSalvando(true);
    try {
      const { data } = await api.post(`/patients/${pid}/planos-manuais/${planoId}/ajustes`, { motivos, observacao: obs, recado });
      const primeiro = String(nome || "").trim().split(/\s+/)[0];
      toast.success(`✓ Ajuste v${data.versao} salvo no histórico${primeiro ? ` de ${primeiro}` : ""}.`);
      onSalvo?.(data);
      onFechar();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setSalvando(false); }
  };
  const alternar = (m) => setMotivos((l) => (l.includes(m) ? l.filter((x) => x !== m) : [...l, m]));
  const dm = previa?.dados_momento || {};
  const n1 = (v) => (v == null ? "—" : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 1 }));

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4" role="dialog" aria-label="Registrar ajuste">
      <div className="rc-card max-h-[92vh] w-full max-w-2xl overflow-y-auto p-5 sm:p-6" data-testid="registrar-ajuste">
        {!previa ? <div className="py-10 text-center text-gray-400"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Comparando com a versão anterior…</div> : (
          <>
            <div className="flex items-start justify-between gap-3">
              <h2 className="rc-h3">Registrar ajuste · <span className="text-rc-blue">v{previa.versao}</span></h2>
              <div className="flex items-center gap-2 text-[12px] text-gray-500">{new Date().toLocaleDateString("pt-BR")}
                <button type="button" onClick={onFechar} className="rc-btn-ghost p-2" aria-label="Fechar"><X className="h-4 w-4" /></button></div>
            </div>
            <section className="mt-3 border border-rc-blue/40 p-3">
              <div className="text-[10.5px] uppercase tracking-[0.14em] text-gray-500">O que mudou (automático{previa.versao_anterior ? `, comparando com a v${previa.versao_anterior}` : ""})</div>
              {previa.mudancas.length === 0 ? <p className="mt-1 text-[13px] text-gray-400">Nada mudou em relação à versão anterior.</p> : (
                <dl className="mt-1.5 grid grid-cols-[minmax(90px,auto)_1fr] gap-x-4 gap-y-1 text-[13px]" data-testid="mudancas">
                  {previa.mudancas.map((m, i) => (<React.Fragment key={i}><dt className="text-gray-400">{m.campo}</dt><dd className="font-semibold text-white">{textoMudanca(m)}</dd></React.Fragment>))}
                </dl>
              )}
            </section>
            <section className="mt-4">
              <div className="text-[10.5px] uppercase tracking-[0.14em] text-gray-500">Motivo (pode marcar mais de um)</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {previa.motivos.filter((m) => m !== "Restaurado" && (m !== "Primeira consulta" || previa.versao === 1)).map((m) => (
                  <button key={m} type="button" onClick={() => alternar(m)} aria-pressed={motivos.includes(m)} data-testid={`motivo-${m}`}
                    className={`h-9 border px-3 text-[12.5px] ${motivos.includes(m) ? "border-rc-blue bg-rc-blue/15 text-white" : "border-white/[0.1] text-gray-300"}`}>{motivos.includes(m) && <Check className="-mt-0.5 mr-1 inline h-3.5 w-3.5" />}{m}</button>
                ))}
              </div>
            </section>
            <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_220px]">
              <div className="space-y-3">
                <label className="block text-[10.5px] uppercase tracking-[0.14em] text-gray-500">Observação interna (o paciente não vê)
                  <textarea className="rc-input mt-1 min-h-[64px] normal-case tracking-normal" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: Peso parado há 3 semanas. Cortei carbo da noite." data-testid="obs-interna" /></label>
                <label className="block text-[10.5px] uppercase tracking-[0.14em] text-gray-500">Recado para o aluno (opcional)
                  <textarea className="rc-input mt-1 min-h-[52px] normal-case tracking-normal" value={recado} onChange={(e) => setRecado(e.target.value)} placeholder="Ex.: Ajustei o jantar para destravar o resultado. Qualquer dúvida, me chama." /></label>
              </div>
              <div className="self-start border border-[#1A1F26] bg-black p-3 text-[12.5px]" data-testid="dados-momento">
                <div className="text-[10.5px] uppercase tracking-[0.14em] text-gray-500">Dados do momento (da última avaliação)</div>
                <div className="mt-1 text-gray-200">Peso {n1(dm.peso)} kg · Gordura {n1(dm.pct_gordura)}%</div>
                {dm.fase && <div className="text-gray-400">Fase: {dm.fase}</div>}
              </div>
            </div>
            <p className="mt-3 text-[12px] text-gray-500">O aluno vê só o que mudou e o recado. O motivo e a observação interna ficam só com você.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={onFechar} className="rc-btn-ghost h-10">Pular</button>
              <button type="button" onClick={salvar} disabled={salvando} className="rc-btn-primary h-10" data-testid="salvar-ajuste">{salvando ? "Salvando…" : <><Check className="h-4 w-4" /> Salvar ajuste</>}</button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
