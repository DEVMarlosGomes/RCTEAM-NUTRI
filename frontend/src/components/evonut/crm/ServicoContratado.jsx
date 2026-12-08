import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/evo-api";

const hojeISO = () => new Date().toLocaleDateString("en-CA");
const somarDias = (iso, dias) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + dias); return d.toLocaleDateString("en-CA"); };
const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]; // mesmo índice do backend (date.weekday)

/**
 * Ficha › Serviço contratado (2ª etapa · crm1): Nutrição / Gold / Treino → plano e duração (60 ou 90 dias), início e fim,
 * pagamento, dia do feedback semanal (lembrete na véspera e no dia) e módulos ativos (ligam sozinhos pelo serviço).
 */
export default function ServicoContratado({ paciente, onFechar, onSalvo }) {
  const [cfg, setCfg] = useState(null);
  const sv = paciente.servico || {};
  const a = paciente.assinatura || {};
  const [tipo, setTipo] = useState(sv.tipo || (/gold/i.test(a.plano || "") ? "gold" : /treino/i.test(a.plano || "") ? "treino" : "nutricao"));
  const [nomeGold, setNomeGold] = useState(["Consultoria Gold", "Personal Gold"].includes(sv.plano_nome) ? sv.plano_nome : "Consultoria Fitness Gold");
  const [inicio, setInicio] = useState(String(a.inicio || hojeISO()).slice(0, 10));
  const [fim, setFim] = useState(a.vencimento ? String(a.vencimento).slice(0, 10) : "");
  const [fimManual, setFimManual] = useState(!!a.vencimento);
  const [valor, setValor] = useState(a.valor ?? "");
  const [pago, setPago] = useState(!!(sv.pago || a.pago || a.ultimo_pagamento));
  const [dia, setDia] = useState(sv.dia_feedback ?? "");
  const [metaTreinos, setMetaTreinos] = useState(sv.meta_treinos ?? "");
  const [modulos, setModulos] = useState(Array.isArray(sv.modulos) ? sv.modulos : null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => { api.get("/crm/config").then((r) => setCfg(r.data)).catch(() => toast.error("Não foi possível carregar os serviços.")); }, []);
  const s = cfg?.servicos?.[tipo];
  const fimCalc = s ? somarDias(inicio, s.dias) : "";
  const fimUsado = fimManual && fim ? fim : fimCalc;
  const ativos = useMemo(() => modulos || s?.modulos || [], [modulos, s]);
  const trocarTipo = (t) => { setTipo(t); setModulos(null); setFimManual(false); };
  const alternarModulo = (m) => setModulos((cur) => { const base = cur || s?.modulos || []; return base.includes(m) ? base.filter((x) => x !== m) : [...base, m]; });

  const salvar = async () => {
    setSalvando(true);
    try {
      const { data } = await api.put(`/patients/${paciente.id}/servico`, {
        tipo, nome_gold: tipo === "gold" ? nomeGold : null, inicio, fim: fimUsado, valor: valor === "" ? null : Number(String(valor).replace(",", ".")),
        pago, dia_feedback: dia === "" ? null : Number(dia), meta_treinos: metaTreinos === "" ? null : Number(metaTreinos), modulos: modulos,
      });
      toast.success(`Serviço salvo: ${data.servico.rotulo_plano}.`);
      onSalvo?.(data);
      onFechar();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setSalvando(false); }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4" role="dialog" aria-label="Serviço contratado"
      onKeyDown={(e) => e.key === "Escape" && onFechar()}>
      <div className="rc-card max-h-[92vh] w-full max-w-xl overflow-y-auto p-5 sm:p-6" data-testid="servico-contratado">
        <div className="flex items-start justify-between gap-3">
          <h2 className="rc-h3">Serviço contratado</h2>
          <button type="button" onClick={onFechar} className="rc-btn-ghost p-2" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        {!cfg ? <div className="py-10 text-center text-gray-400"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Carregando…</div> : (
          <>
            <div className="mt-4 grid grid-cols-3 border border-[#1A1F26]" role="radiogroup" aria-label="Serviço">
              {Object.entries(cfg.servicos).map(([k, v]) => (
                <button key={k} type="button" role="radio" aria-checked={tipo === k} onClick={() => trocarTipo(k)} data-testid={`servico-opcao-${k}`}
                  className={`h-11 text-[13.5px] font-semibold ${tipo === k ? "bg-rc-blue text-black" : "text-gray-300 hover:bg-white/[0.04]"}`}>{v.nome}</button>
              ))}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <span className="rc-label">Plano</span>
                {tipo === "gold" ? (
                  <select className="rc-input h-10" value={nomeGold} onChange={(e) => setNomeGold(e.target.value)} aria-label="Nome do plano Gold">
                    {cfg.nomes_gold.map((n) => <option key={n} value={n}>{n} · {s.periodo} ({s.dias} dias)</option>)}
                  </select>
                ) : <div className="rc-input flex h-10 items-center text-gray-200" data-testid="rotulo-plano">{s.plano} · {s.periodo} ({s.dias} dias)</div>}
              </div>
              <label className="block"><span className="rc-label">Início</span>
                <input type="date" className="rc-input h-10" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
              <label className="block"><span className="rc-label">Fim {!fimManual && <span className="normal-case tracking-normal text-gray-500">(automático)</span>}</span>
                <input type="date" className="rc-input h-10" value={fimUsado} onChange={(e) => { setFim(e.target.value); setFimManual(true); }} data-testid="servico-fim" /></label>
              <label className="block"><span className="rc-label">Valor (R$)</span>
                <input inputMode="decimal" className="rc-input h-10" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" /></label>
              <div><span className="rc-label">Pagamento</span>
                <button type="button" onClick={() => setPago((v) => !v)} aria-pressed={pago} data-testid="servico-pago"
                  className={`flex h-10 w-full items-center gap-2 border px-3 text-[13.5px] ${pago ? "border-[#3DDC84]/50 text-[#3DDC84]" : "border-[#2B3440] text-gray-400"}`}>
                  {pago ? <><Check className="h-4 w-4" /> Pago</> : "Pendente (toque para marcar pago)"}
                </button></div>
              <label className="block"><span className="rc-label">Dia do feedback semanal</span>
                <select className="rc-input h-10" value={dia} onChange={(e) => setDia(e.target.value)} data-testid="servico-dia-feedback">
                  <option value="">Sem dia definido</option>
                  {DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                </select>
                <span className="mt-1 block text-[12px] text-gray-500">O aluno recebe lembrete na véspera e no dia.</span></label>
              <label className="block"><span className="rc-label">Meta de treinos por semana</span>
                <input inputMode="numeric" className="rc-input h-10" value={metaTreinos} onChange={(e) => setMetaTreinos(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="da anamnese" data-testid="servico-meta-treinos" />
                <span className="mt-1 block text-[12px] text-gray-500">Vazio = dias de treino que o aluno informou na anamnese.</span></label>
            </div>
            <div className="mt-4">
              <div className="rc-label">Módulos ativos {modulos ? <button type="button" className="ml-2 normal-case tracking-normal text-rc-blueLight underline" onClick={() => setModulos(null)}>voltar ao padrão do serviço</button> : <span className="normal-case tracking-normal text-gray-500">(ligam sozinhos pelo serviço)</span>}</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="servico-modulos">
                {Object.entries(cfg.modulos).map(([k, rot]) => (
                  <button key={k} type="button" onClick={() => alternarModulo(k)} aria-pressed={ativos.includes(k)}
                    className={`min-h-9 border px-3 py-1 text-left text-[12.5px] ${ativos.includes(k) ? "border-rc-blue bg-rc-blue/15 text-white" : "border-white/[0.1] text-gray-500"}`}>
                    {ativos.includes(k) && <Check className="-mt-0.5 mr-1 inline h-3.5 w-3.5" />}{rot}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[12px] text-gray-500">A área do aluno mostra só os módulos ativos.</p>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={onFechar} className="rc-btn-ghost h-10">Cancelar</button>
              <button type="button" onClick={salvar} disabled={salvando} className="rc-btn-primary h-10" data-testid="salvar-servico">{salvando ? "Salvando…" : "Salvar serviço"}</button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
