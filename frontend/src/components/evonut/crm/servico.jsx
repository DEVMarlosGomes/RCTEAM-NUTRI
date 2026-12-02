import React from "react";

/** CRM por serviço (2ª etapa · crm1): etiquetas e textos compartilhados. */
export const SERVICOS = [
  ["nutricao", "Nutrição"],
  ["gold", "Gold"],
  ["treino", "Treino"],
];
export const NOME_SERVICO = Object.fromEntries(SERVICOS);

const ESTILO = {
  gold: "bg-white text-black border-white",
  nutricao: "border-white/25 text-gray-100",
  treino: "border-[#2B3440] text-gray-300",
};

export function ServicoTag({ servico, className = "" }) {
  if (!servico) return <span className={`text-[12px] text-gray-600 ${className}`}>—</span>;
  return (
    <span className={`inline-flex h-6 items-center border px-2 text-[11.5px] font-semibold uppercase tracking-[0.06em] ${ESTILO[servico] || ESTILO.nutricao} ${className}`}
      data-testid={`servico-${servico}`}>{NOME_SERVICO[servico] || servico}</span>
  );
}

/** "vence em 9 dias" (laranja perto: até 15 dias; vermelho vencido). */
export function venceEm(dias) {
  if (dias == null) return ["—", "text-gray-600"];
  if (dias < 0) return [`venceu há ${-dias} ${dias === -1 ? "dia" : "dias"}`, "text-rc-coral"];
  if (dias === 0) return ["vence hoje", "text-rc-amber"];
  return [`${dias} ${dias === 1 ? "dia" : "dias"}`, dias <= 15 ? "text-rc-amber" : "text-gray-200"];
}

/** Destaque das ações que pedem resposta. */
export function corDaAcao(acao) {
  if (!acao) return "text-gray-600";
  if (/Responder|Renovar|hoje/i.test(acao)) return "text-rc-amber font-semibold";
  return "text-gray-200";
}
