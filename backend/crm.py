"""CRM por serviço (2ª etapa · crm1): serviço contratado, módulos, etapa do funil de clientes, próxima ação e renovação.

Funções puras: o server.py busca os dados no banco e chama estas funções.
"""
from datetime import date, timedelta
from typing import Optional

SERVICOS = {
    "nutricao": {"nome": "Nutrição", "plano": "Consultoria Nutrition", "periodo": "bimestral", "dias": 60,
                 "modulos": ["dieta", "feedback_nutricional"]},
    "gold": {"nome": "Gold", "plano": "Consultoria Fitness Gold", "periodo": "trimestral", "dias": 90,
             "modulos": ["dieta", "treino", "feedback_completo"]},
    "treino": {"nome": "Treino", "plano": "Consultoria Training", "periodo": "bimestral", "dias": 60,
               "modulos": ["treino", "feedback_treino"]},
}
# nome do site: "Consultoria Fitness Gold"; "Consultoria Gold" e "Personal Gold" continuam aceitos
NOMES_GOLD = ["Consultoria Fitness Gold", "Consultoria Gold", "Personal Gold"]
MODULOS = {"dieta": "Dieta", "treino": "Treino", "feedback_nutricional": "Feedback nutricional",
           "feedback_completo": "Feedback completo (com bloco de treino)", "feedback_treino": "Feedback de treino"}
DIAS_SEMANA = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"]  # date.weekday()

ETAPAS = [("lead", "Lead"), ("agendado", "Agendado"), ("pago", "Pago"), ("formulario", "Formulário"), ("avaliacao", "Avaliação"),
          ("plano_entregue", "Plano entregue"), ("acompanhamento", "Acompanhamento"), ("renovacao", "Renovação"),
          ("renovou", "Renovou"), ("encerrado", "Encerrado")]
ROTULO_ETAPA = dict(ETAPAS)
# arrastar o card para estas colunas muda o status do paciente; as outras dependem de pagamento/vencimento
STATUS_DA_ETAPA = {"lead": "LEAD_INICIADO", "agendado": "CONSULTA_AGENDADA", "formulario": "ANAMNESE_COMPLETA",
                   "avaliacao": "CONSULTA_REALIZADA", "plano_entregue": "PLANO_ENTREGUE", "acompanhamento": "EM_ACOMPANHAMENTO",
                   "encerrado": "INATIVO"}
# "⚡ Júlia enviou o formulário: card movido sozinho"
TEXTO_MOVIMENTO = {"agendado": "agendou a consulta", "pago": "pagou a consulta", "formulario": "enviou o formulário",
                   "avaliacao": "fez a avaliação", "plano_entregue": "recebeu o plano", "acompanhamento": "entrou em acompanhamento",
                   "renovacao": "entrou na janela de renovação", "renovou": "renovou", "encerrado": "encerrou o ciclo", "lead": "voltou para lead"}

JANELA_RENOVACAO = 15      # entra em Renovação 15 dias antes de vencer
DIAS_RENOVOU = 15          # fica em "Renovou" por 15 dias depois do pagamento da renovação
DIAS_ATE_ACOMPANHAMENTO = 7  # plano entregue há 7 dias → acompanhamento


def _data(v) -> Optional[date]:
    try:
        return date.fromisoformat(str(v)[:10]) if v else None
    except ValueError:
        return None


def servico_de(p: dict) -> Optional[str]:
    """Serviço do paciente; sem cadastro, deduz pelo nome do plano (gold/treino/nutri)."""
    s = (p.get("servico") or {}).get("tipo")
    if s in SERVICOS:
        return s
    plano = str((p.get("assinatura") or {}).get("plano") or "").lower()
    if "gold" in plano:
        return "gold"
    if "treino" in plano or "training" in plano or "personal" in plano:
        return "treino"
    if plano:
        return "nutricao"
    return None


def modulos_de(p: dict) -> list:
    sv = p.get("servico") or {}
    if isinstance(sv.get("modulos"), list):
        return [m for m in sv["modulos"] if m in MODULOS]
    tipo = servico_de(p)
    return list(SERVICOS[tipo]["modulos"]) if tipo else ["dieta", "feedback_nutricional"]


def acessos_de(p: dict) -> dict:
    """O que o cliente vê no app: {"dieta": bool, "treino": bool} (chaves do CRM; vêm dos módulos)."""
    mods = modulos_de(p)
    return {"dieta": "dieta" in mods, "treino": "treino" in mods}


def modulos_por_acesso(dieta: bool, treino: bool) -> list:
    """Liga/desliga do CRM → módulos, com o feedback certo para a combinação (completo, nutricional ou de treino)."""
    if dieta and treino:
        return ["dieta", "treino", "feedback_completo"]
    if dieta:
        return ["dieta", "feedback_nutricional"]
    if treino:
        return ["treino", "feedback_treino"]
    return []


def nome_plano(tipo: str, nome_gold: Optional[str] = None) -> str:
    if tipo == "gold" and nome_gold in NOMES_GOLD:
        return nome_gold
    return SERVICOS[tipo]["plano"]


def rotulo_plano(tipo: str, nome_gold: Optional[str] = None) -> str:
    """'Consultoria Gold · trimestral (90 dias)'."""
    s = SERVICOS[tipo]
    return f"{nome_plano(tipo, nome_gold)} · {s['periodo']} ({s['dias']} dias)"


def dias_para_vencer(p: dict, hoje: date) -> Optional[int]:
    a = p.get("assinatura") or {}
    if a.get("ativo") is False:
        return None
    v = _data(a.get("vencimento"))
    return (v - hoje).days if v else None


def etapa_do_cliente(p: dict, ctx: dict, hoje: date) -> str:
    """Etapa no funil de clientes. ctx: pago (bool), avaliado (bool), renovou_em (date|None), etapa_desde (date|None)."""
    st = p.get("status_funil")
    a = p.get("assinatura") or {}
    if st in ("PERDIDO", "INATIVO") or (a and a.get("ativo") is False):
        return "encerrado"
    dias = dias_para_vencer(p, hoje)
    ren = ctx.get("renovou_em")
    if ren and (hoje - ren).days <= DIAS_RENOVOU and (dias is None or dias > JANELA_RENOVACAO):
        return "renovou"
    if dias is not None:
        if dias < -JANELA_RENOVACAO:
            return "encerrado"
        if dias <= JANELA_RENOVACAO and st in ("PLANO_ENTREGUE", "EM_ACOMPANHAMENTO", "CONSULTA_REALIZADA"):
            return "renovacao"
    if st == "EM_ACOMPANHAMENTO":
        return "acompanhamento"
    if st == "PLANO_ENTREGUE":
        desde = ctx.get("etapa_desde")
        if ctx.get("etapa_atual") == "plano_entregue" and desde and (hoje - desde).days >= DIAS_ATE_ACOMPANHAMENTO:
            return "acompanhamento"
        if ctx.get("etapa_atual") == "acompanhamento":
            return "acompanhamento"
        return "plano_entregue"
    if st == "CONSULTA_REALIZADA" or ctx.get("avaliado"):
        return "avaliacao"
    if st == "ANAMNESE_COMPLETA":
        return "formulario"
    if ctx.get("pago"):
        return "pago"
    if st in ("CONSULTA_AGENDADA", "COMPROVANTE_ENVIADO"):
        return "agendado"
    return "lead"


def proxima_acao(p: dict, etapa: str, ctx: dict, hoje: date) -> Optional[str]:
    """'Responder feedback' · 'Renovar' · 'Feedback domingo' · 'Reavaliação em 3 dias' · …"""
    if ctx.get("feedback_pendente"):
        return "Responder feedback"
    if etapa == "renovacao":
        return "Renovar"
    prox = ctx.get("proxima_consulta")
    if prox is not None and 0 <= (prox - hoje).days <= 7 and etapa in ("plano_entregue", "acompanhamento", "renovou", "avaliacao"):
        d = (prox - hoje).days
        return "Reavaliação hoje" if d == 0 else "Reavaliação amanhã" if d == 1 else f"Reavaliação em {d} dias"
    if etapa in ("plano_entregue", "acompanhamento", "renovou"):
        dia = (p.get("servico") or {}).get("dia_feedback")
        if isinstance(dia, int) and 0 <= dia <= 6:
            return "Feedback hoje" if hoje.weekday() == dia else f"Feedback {DIAS_SEMANA[dia]}"
        return "Definir dia do feedback"
    return {"lead": "Enviar proposta", "agendado": "Confirmar pagamento", "pago": "Enviar formulário",
            "formulario": "Fazer a avaliação", "avaliacao": "Entregar o plano", "encerrado": None}.get(etapa)


def mensagem_renovacao(p: dict, tipo: Optional[str], dias: Optional[int], resultado: Optional[str], aderencia: Optional[float],
                       sugerir_gold: bool = False) -> str:
    """'Diego, faltam 9 dias para fechar seu ciclo da Consultoria Gold. Em 3 meses foram −4,2 kg com 85% de aderência!
    Quer garantir o próximo trimestre?'"""
    nome = str(p.get("nome") or "").split(" ")[0] or "Oi"
    s = SERVICOS.get(tipo or "nutricao")
    plano = (p.get("servico") or {}).get("plano_nome") or s["plano"]
    meses = {60: "2 meses", 90: "3 meses"}.get(s["dias"], f"{s['dias']} dias")
    proximo = "o próximo trimestre" if s["periodo"] == "trimestral" else "o próximo bimestre"
    if dias is None:
        quando = "seu ciclo está chegando ao fim"
    elif dias > 1:
        quando = f"faltam {dias} dias para fechar seu ciclo da {plano}"
    elif dias == 1:
        quando = f"falta 1 dia para fechar seu ciclo da {plano}"
    elif dias == 0:
        quando = f"hoje fecha seu ciclo da {plano}"
    else:
        quando = f"seu ciclo da {plano} fechou há {-dias} {'dia' if dias == -1 else 'dias'}"
    partes = [f"{nome}, {quando}."]
    conquista = [x for x in (resultado, f"{round(aderencia)}% de aderência" if aderencia is not None else None) if x]
    if conquista:
        partes.append(f"Em {meses} foram {' com '.join(conquista)}!")
    if sugerir_gold and tipo != "gold":
        partes.append("Para o próximo ciclo, que tal subir para a Consultoria Fitness Gold? Treino e dieta juntos, com acompanhamento completo toda semana.")
    else:
        partes.append(f"Quer garantir {proximo}?")
    return " ".join(partes)


def resultado_peso(avaliacoes: list) -> Optional[str]:
    """'−4,2 kg' entre a primeira e a última avaliação com peso."""
    pesos = [(str(e.get("data_avaliacao") or e.get("created_at") or ""), e.get("peso")) for e in avaliacoes if e.get("peso") is not None]
    pesos.sort()
    if len(pesos) < 2:
        return None
    try:
        dif = float(pesos[-1][1]) - float(pesos[0][1])
    except (TypeError, ValueError):
        return None
    if abs(dif) < 0.1:
        return "peso mantido"
    return f"{'+' if dif > 0 else '−'}{abs(dif):.1f} kg".replace(".", ",")


def renovou_em(pagamentos: list) -> Optional[date]:
    """Data do último pagamento que renovou um plano que já existia (tinha vencimento anterior)."""
    datas = [_data(pg.get("data_pagamento")) for pg in pagamentos if pg.get("vencimento_anterior") and pg.get("novo_vencimento")]
    datas = [d for d in datas if d]
    return max(datas) if datas else None


def lembrete_feedback(dia: Optional[int], hoje: date) -> Optional[str]:
    """'vespera' ou 'dia' quando cabe lembrar o feedback semanal."""
    if not isinstance(dia, int) or not 0 <= dia <= 6:
        return None
    if hoje.weekday() == dia:
        return "dia"
    if (hoje + timedelta(days=1)).weekday() == dia:
        return "vespera"
    return None
