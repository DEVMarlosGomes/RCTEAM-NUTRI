import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Equal } from "lucide-react";
import { api } from "@/lib/evo-api";
import { ServicoTag } from "@/components/evonut/crm/servico";
import ResponderFeedback from "./ResponderFeedback";

const FILTROS = [["todos", "Todos"], ["enviou", "Enviou"], ["atrasado", "Atrasado"], ["respondido", "Respondido"]];
const ROT_STATUS = { enviou: "Enviou", atrasado: "Atrasado", respondido: "Respondido", aguardando: "Aguardando" };
const COR_STATUS = { enviou: "text-rc-blueLight", atrasado: "text-rc-coral", respondido: "text-[#3DDC84]", aguardando: "text-gray-500" };
const dm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function Peso({ l }) {
  if (l.peso == null) return <span className="text-gray-600">—</span>;
  const d = l.peso_dif;
  const I = d == null ? null : Math.abs(d) < 0.2 ? Equal : d < 0 ? ArrowDown : ArrowUp;
  return <span className="tabular text-gray-200">{String(l.peso).replace(".", ",")} {I && <I className="-mt-0.5 inline h-3.5 w-3.5 text-gray-400" />}</span>;
}

/**
 * Painel › Feedbacks da semana (cli0 parte 2 · item 2): Todos · Enviou · Atrasado · Respondido; Aluno · Serviço · Status ·
 * Aderência · Treinos · Peso (↓ / =) · O que atrapalhou; ▲ aderência abaixo de 75%, treinos abaixo da meta ou peso parado.
 */
export default function FeedbacksDaSemana() {
  const [dados, setDados] = useState(null);
  const [filtro, setFiltro] = useState("todos");
  const [aberto, setAberto] = useState(null);
  const carregar = useCallback(() => api.get("/feedbacks/semana").then((r) => setDados(r.data)).catch(() => setDados({ linhas: [], contagem: {} })), []);
  useEffect(() => { carregar(); }, [carregar]);
  const linhas = (dados?.linhas || []).filter((l) => filtro === "todos" || l.status === filtro);
  return (
    <section className="rc-card p-4 sm:p-5" data-testid="feedbacks-da-semana">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="rc-h3">Feedbacks da semana</h2>
        {dados?.semana && <span className="text-[12px] text-gray-500">semana de {dm(dados.semana)} a {dm(dados.fim)}</span>}
      </div>
      <div className="mt-3 inline-flex max-w-full overflow-x-auto border border-[#1A1F26] [scrollbar-width:none]" role="tablist">
        {FILTROS.map(([k, r]) => (
          <button key={k} role="tab" aria-selected={filtro === k} onClick={() => setFiltro(k)}
            className={`h-9 shrink-0 px-3 text-[12.5px] ${filtro === k ? "bg-white/[0.08] font-semibold text-white" : "text-gray-400"}`}>
            {r}{k !== "todos" && dados?.contagem?.[k] != null ? <span className="ml-1 opacity-70">{dados.contagem[k]}</span> : null}
          </button>
        ))}
      </div>
      {!dados ? <div className="mt-3 h-20 animate-pulse-soft bg-white/[0.03]" /> : !linhas.length ? (
        <p className="mt-4 text-[13px] text-gray-500">{dados.linhas.length ? "Ninguém neste filtro." : "Defina o dia do feedback no Serviço de cada aluno para acompanhar aqui."}</p>
      ) : (
        <>
          {/* computador: tabela */}
          <div className="mt-3 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead><tr className="text-left text-[10.5px] uppercase tracking-[0.12em] text-gray-500">
                <th className="py-2 pr-3 font-medium">Aluno</th><th className="py-2 pr-3 font-medium">Serviço</th><th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 pr-3 font-medium">Aderência</th><th className="py-2 pr-3 font-medium">Treinos</th><th className="py-2 pr-3 font-medium">Peso</th><th className="py-2 font-medium">O que atrapalhou</th>
              </tr></thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.paciente_id} className={`border-t border-[#1A1F26] ${l.feedback_id ? "cursor-pointer hover:bg-white/[0.03]" : ""}`} onClick={() => l.feedback_id && setAberto(l.feedback_id)} data-testid={`fb-${l.paciente_id}`}>
                    <td className="py-2 pr-3 font-semibold text-white">{l.alertas.length > 0 && <AlertTriangle className="-mt-0.5 mr-1 inline h-3.5 w-3.5 text-rc-amber" aria-label={l.alertas.join(", ")} />}{l.nome}</td>
                    <td className="py-2 pr-3"><ServicoTag servico={l.servico} /></td>
                    <td className={`py-2 pr-3 ${COR_STATUS[l.status]}`}>{ROT_STATUS[l.status]}{l.status === "aguardando" && l.dia ? ` · ${l.dia}` : ""}</td>
                    <td className={`py-2 pr-3 tabular ${l.aderencia != null && l.aderencia < 75 ? "font-semibold text-rc-amber" : "text-gray-200"}`}>{l.aderencia == null ? "—" : l.aderencia === 40 ? "< 50%" : `${l.aderencia}%`}</td>
                    <td className={`py-2 pr-3 tabular ${l.treinos != null && l.meta_treinos && l.treinos < l.meta_treinos ? "font-semibold text-rc-amber" : "text-gray-200"}`}>{l.treinos == null ? "—" : `${l.treinos} de ${l.meta_treinos}`}</td>
                    <td className="py-2 pr-3"><Peso l={l} /></td>
                    <td className="py-2 text-gray-300">{l.atrapalhou.join(", ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* celular: cartões */}
          <ul className="mt-3 space-y-2 md:hidden">
            {linhas.map((l) => (
              <li key={l.paciente_id}>
                <button type="button" disabled={!l.feedback_id} onClick={() => setAberto(l.feedback_id)} className="w-full border border-[#1A1F26] bg-black p-3 text-left">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold text-white">{l.alertas.length > 0 && <AlertTriangle className="-mt-0.5 mr-1 inline h-3.5 w-3.5 text-rc-amber" />}{l.nome}</span>
                    <span className={`shrink-0 text-[12px] ${COR_STATUS[l.status]}`}>{ROT_STATUS[l.status]}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-gray-300">
                    <ServicoTag servico={l.servico} />
                    {l.aderencia != null && <span>Plano {l.aderencia === 40 ? "< 50" : l.aderencia}%</span>}
                    {l.treinos != null && <span>Treinos {l.treinos}/{l.meta_treinos}</span>}
                    {l.peso != null && <span>Peso <Peso l={l} /></span>}
                  </div>
                  {l.alertas.length > 0 && <div className="mt-1 text-[12px] text-rc-amber">{l.alertas.join(" · ")}</div>}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {aberto && <ResponderFeedback fid={aberto} onFechar={() => { setAberto(null); carregar(); }} />}
    </section>
  );
}
