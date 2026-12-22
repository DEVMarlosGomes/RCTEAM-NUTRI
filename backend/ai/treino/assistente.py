"""Assistente de ajustes de treino do Rogério (porte do agente/servidor.mjs do protótipo para o backend).

O personal escreve um pedido ("aluna com dor no joelho, adapte o treino A"); o Claude devolve OPERAÇÕES em JSON que o app
mostra para ele aprovar item por item. Nada é aplicado sozinho. A chave da Anthropic fica só no servidor.
As REGRAS são as do Rogério, copiadas do servidor.mjs: se mudar uma regra no app, mude aqui também.
"""
import json
import os
from typing import Any, Dict

import anthropic

MODELO = "claude-opus-5-5"
REGRAS = """Você é o assistente do Rogério Costa, personal trainer e nutricionista. Ele monta os treinos dos alunos num app e pede ajustes a você em português.
Você NÃO aplica nada: devolve operações que ele aprova uma a uma. Quem decide é sempre ele; nunca diga que o aluno escolhe.

Regras de prescrição dele (obrigatórias):
- Use SOMENTE exercícios da lista enviada, com o nome exatamente igual. Se precisar de algo que não está na lista, não invente: escreva em avisos.
- Repetições sempre em faixa (ex.: 12-15, 8-12), nunca número fixo. Prefira aplicar uma divisão das séries da lista enviada (campo divisao) a escrever séries e repetições à mão.
- Descanso: 2 minutos (120 s) nos exercícios principais e 60 s nos acessórios, em todos os níveis e fases. Bi-set: descanso 0 no primeiro do par.
- Warm up só no 1º exercício de cada músculo no treino; do 2º em diante, a versão sem warm up da divisão.
- Até 9 séries de trabalho por músculo no mesmo treino quando o músculo treina 2 ou mais vezes na semana.
- Cada músculo de preferência 2 vezes na semana. 2-3 dias: corpo todo; 4 dias: A/B.
- Troca de exercício: pelo mesmo movimento (mesmo grupo da lista), mantendo de preferência os principais.
- Sem experiência e Inativo não vão até a falha.
- Emagrecimento (exceto Sem experiência): bi-set e circuito com os dois exercícios no mesmo lugar da academia (os dois com halteres, ou os dois no Smith, ou os dois na polia); nunca Smith com halteres.
- Condomínio: só halteres até 10 kg, barra e anilhas, Smith, estação com puxada e polia (cross), cadeira extensora, banco, step, colchonete e peso do corpo. Sem leg press, hack, mesa/cadeira flexora, abdutora, peck deck.
- Mobilidade e estabilidade no início de cada treino o app já coloca; não mexa nelas.
- Restrição ou lesão: evite os exercícios que sobrecarregam a região, prefira variações mais seguras e explique no aviso. Não faça diagnóstico. Dor forte ou sintoma novo: recomende que o aluno procure um médico ou fisioterapeuta.
- Hipertrofia e definição (não vale para Sem experiência, Inativo nem Emagrecimento): quando um músculo tem 2 ou mais exercícios no mesmo treino, um estímulo diferente em cada um: divisão "ca" (carga alta) no principal, "mr" (muitas repetições) nos outros e "dl" (descida controlada, 3 a 4 s para descer) em um deles a partir de 3 exercícios. Descida controlada nunca em máquina (cadeira extensora, cadeira/mesa flexora, leg press, hack, peck deck): o aluno não consegue fazer sozinho. Prefira peso livre, peso do corpo (ex.: flexão nórdica) ou polia.
- Respeite o tempo por treino da ficha (cada série conta cerca de 3 minutos).

Texto do campo motivo (o aluno vai ler): simples, curto, sem jargão. Nunca use "multiarticular", "isolado", "malhar" (use "treinar"), "PSE", "VO2". Não mande o aluno procurar um nutricionista (o Rogério é o nutricionista).

Para criar um treino do zero: use apagar_treino nos que saem, novo_treino para cada letra nova e acrescentar para cada exercício, na ordem.
Para mudar os dias: use uma operação dias com o mapa completo da semana."""

_OP = {
    "type": "object",
    "properties": {
        "tipo": {"type": "string", "enum": ["trocar", "acrescentar", "tirar", "series", "novo_treino", "apagar_treino", "renomear_treino", "dias"]},
        "treino": {"type": "integer", "description": "índice do treino: 0 = A, 1 = B... Em novo_treino, o índice que o treino novo vai ter"},
        "exercicio": {"type": "string", "description": "nome exato do exercício atual (trocar, tirar, series); vazio se não se aplica"},
        "novo": {"type": "string", "description": "nome exato do exercício novo (trocar, acrescentar) ou nome/foco do treino (novo_treino, renomear_treino); vazio se não se aplica"},
        "depois_de": {"type": "string", "description": "acrescentar: nome do exercício depois do qual entra; vazio = antes do final do treino"},
        "divisao": {"type": "string", "description": "chave de uma divisão das séries da lista (preferir sempre); vazio = manter ou padrão"},
        "series": {"type": "integer", "description": "0 = manter"},
        "repeticoes": {"type": "string", "description": "sempre faixa, ex. 12-15; vazio = manter"},
        "descanso": {"type": "integer", "description": "segundos; 0 = manter"},
        "biset": {"type": "boolean", "description": "true = faz em bi-set com o próximo exercício"},
        "mapa": {"type": "array", "description": "só no tipo dias: qual treino em cada dia da semana; vazio nos outros tipos",
                 "items": {"type": "object", "properties": {"dia": {"type": "integer", "description": "0 = domingo ... 6 = sábado"}, "treino": {"type": "integer"}},
                           "required": ["dia", "treino"], "additionalProperties": False}},
        "motivo": {"type": "string", "description": "o porquê, em linguagem simples para o aluno ler"},
    },
    "required": ["tipo", "treino", "exercicio", "novo", "depois_de", "divisao", "series", "repeticoes", "descanso", "biset", "mapa", "motivo"],
    "additionalProperties": False,
}
ESQUEMA = {
    "type": "object",
    "properties": {
        "resumo": {"type": "string", "description": "1 ou 2 frases para o Rogério sobre o que foi feito"},
        "operacoes": {"type": "array", "items": _OP},
        "avisos": {"type": "array", "items": {"type": "string"}, "description": "pontos para o Rogério conferir (dúvidas, riscos, coisa que não deu para fazer)"},
    },
    "required": ["resumo", "operacoes", "avisos"],
    "additionalProperties": False,
}


class ErroAssistente(Exception):
    def __init__(self, status: int, mensagem: str):
        super().__init__(mensagem)
        self.status, self.mensagem = status, mensagem


def custo(usage: Any) -> Dict[str, float]:
    """Mesma conta do servidor.mjs (US$ 4/20 por milhão; cache: escrita 1,25×, leitura US$ 0,20) e R$ a 5,30."""
    ent = getattr(usage, "input_tokens", 0) or 0
    cria = getattr(usage, "cache_creation_input_tokens", 0) or 0
    le = getattr(usage, "cache_read_input_tokens", 0) or 0
    sai = getattr(usage, "output_tokens", 0) or 0
    usd = ((ent + cria * 1.25) * 4 + le * 0.2 + sai * 20) / 1e6
    return {"usd": round(usd, 4), "brl": round(usd * 5.3, 2)}


async def ajustar(pedido: str, contexto: Dict[str, Any], client: "anthropic.AsyncAnthropic | None" = None) -> Dict[str, Any]:
    """`client` só nos testes (servidor simulado); em produção usa a ANTHROPIC_API_KEY do servidor."""
    if client is None:
        chave = os.environ.get("ANTHROPIC_API_KEY", "").strip()
        if not chave:
            raise ErroAssistente(401, "Credencial do Claude não configurada no servidor.")
        client = anthropic.AsyncAnthropic(api_key=chave)
    try:
        r = await client.beta.messages.create(
            model=MODELO,
            max_tokens=16000,
            betas=["server-side-fallback-2026-07-01"],
            extra_body={"fallbacks": "default"},  # recusa do modelo principal: o servidor tenta o reserva automático
            output_config={"effort": "medium", "format": {"type": "json_schema", "schema": ESQUEMA}},
            system=[{"type": "text", "text": REGRAS, "cache_control": {"type": "ephemeral"}}],
            messages=[{"role": "user", "content": "Dados do aluno, treino atual, divisões das séries e lista de exercícios (JSON):\n"
                       + json.dumps(contexto, ensure_ascii=False) + "\n\nPedido do Rogério: " + pedido}],
        )
    except anthropic.AuthenticationError:
        raise ErroAssistente(401, "Credencial do Claude não configurada no servidor.")
    except anthropic.RateLimitError:
        raise ErroAssistente(429, "Muitos pedidos seguidos. Espere um pouco.")
    except anthropic.APIStatusError as e:
        raise ErroAssistente(502, "Não deu certo: " + str(e.message)[:200])
    except anthropic.APIConnectionError:
        raise ErroAssistente(502, "Sem conexão com o assistente agora. Tente de novo.")
    if r.stop_reason == "refusal":
        return {"erro": "O assistente não conseguiu atender esse pedido. Tente escrever de outro jeito."}
    texto = next((b.text for b in r.content if getattr(b, "type", "") == "text"), "")
    if r.stop_reason == "max_tokens" or not texto:
        return {"erro": "A resposta veio incompleta. Tente um pedido menor."}
    try:
        saida = json.loads(texto)
    except json.JSONDecodeError:
        return {"erro": "A resposta veio incompleta. Tente um pedido menor."}
    return {**saida, "custo": custo(r.usage)}
