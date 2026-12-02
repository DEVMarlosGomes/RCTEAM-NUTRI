import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/lib/evo-api";
import { SERVICOS } from "./servico";

/**
 * Painel › Números do mês (2ª etapa · crm1): clientes ativos por serviço, renovações previstas × feitas, taxa de
 * renovação dos últimos 3 meses e feedbacks sem resposta, com barras de clientes ativos por serviço.
 */
export default function NumerosDoMes() {
  const [n, setN] = useState(null);
  useEffect(() => { api.get("/crm/numeros").then((r) => setN(r.data)).catch(() => setN({})); }, []);
  const por = n?.por_servico || {};
  const maior = Math.max(1, ...SERVICOS.map(([k]) => por[k] || 0));
  const num = (v) => (n ? v ?? "—" : "…");
  return (
    <section className="rc-card p-5" data-testid="numeros-do-mes">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="rc-h3">Números do mês</h2>
        <Link to="/clientes" className="text-[12px] text-rc-blueLight hover:underline">Funil de clientes</Link>
      </div>
      <dl className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <dt className="text-[10.5px] uppercase tracking-[0.14em] text-gray-500">Clientes ativos</dt>
          <dd className="flex flex-wrap items-baseline gap-x-2"><span className="rc-num text-[24px] text-white">{num(n?.ativos)}</span>
            <span className="text-[12.5px] text-gray-400">{SERVICOS.map(([k, l]) => `${l} ${por[k] ?? 0}`).join(" · ")}</span></dd>
        </div>
        <div>
          <dt className="text-[10.5px] uppercase tracking-[0.14em] text-gray-500">Renovações no mês</dt>
          <dd className="rc-num text-[20px] text-white">{n?.renovacoes_mes ? `${n.renovacoes_mes.feitas} de ${n.renovacoes_mes.previstas}` : num(null)}</dd>
          <dd className="text-[11.5px] text-gray-500">feitas × previstas</dd>
        </div>
        <div>
          <dt className="text-[10.5px] uppercase tracking-[0.14em] text-gray-500">Taxa de renovação</dt>
          <dd className="rc-num text-[20px] text-white">{n?.taxa_renovacao != null ? `${n.taxa_renovacao}%` : num(null)}</dd>
          <dd className="text-[11.5px] text-gray-500">últimos 3 meses</dd>
        </div>
        <div className="col-span-2 flex items-center justify-between border-t border-white/[0.05] pt-3">
          <div><dt className="text-[10.5px] uppercase tracking-[0.14em] text-gray-500">Feedbacks sem resposta</dt>
            <dd className={`rc-num text-[20px] ${n?.feedbacks_sem_resposta ? "text-rc-amber" : "text-white"}`}>{num(n?.feedbacks_sem_resposta)}</dd></div>
          {n?.feedbacks_sem_resposta > 0 && <span className="text-[12px] text-rc-amber">responder hoje</span>}
        </div>
        <div className="col-span-2 border-t border-white/[0.05] pt-3" data-testid="barras-servico">
          <dt className="mb-2 text-[10.5px] uppercase tracking-[0.14em] text-gray-500">Clientes ativos por serviço</dt>
          {SERVICOS.map(([k, l]) => (
            <dd key={k} className="mb-1.5">
              <div className="flex justify-between text-[12.5px]"><span className="text-gray-300">{l}</span><span className="tabular text-white">{por[k] ?? 0}</span></div>
              <div className="mt-0.5 h-1.5 bg-white/[0.06]"><div className={`h-full ${k === "gold" ? "bg-white" : "bg-rc-blue"}`} style={{ width: `${Math.round(((por[k] || 0) / maior) * 100)}%` }} /></div>
            </dd>
          ))}
        </div>
      </dl>
    </section>
  );
}
