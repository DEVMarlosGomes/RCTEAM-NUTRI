"""App de treino do Rogério ligado ao RCTEAM: regras de gravação, visão do aluno, treino do dia e o assistente.

O assistente é testado com um servidor da Anthropic simulado (httpx.MockTransport): nada é cobrado e nada sai da máquina.
"""
import asyncio
import json
import os
import sys
from datetime import date

import anthropic
import httpx

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import treino_app as ta  # noqa: E402
from ai.treino import assistente  # noqa: E402


def test_doc_inicial_do_paciente_do_crm():
    p = {"id": "abc", "nome": "Ana Pereira", "telefone": "(11) 91111-2222", "sexo": "F", "data_nascimento": "1995-04-10", "peso": 62,
         "objetivo": "Hipertrofia e definição", "servico": {"tipo": "gold"}, "assinatura": {"inicio": "2026-12-01"}, "status_funil": "EM_ACOMPANHAMENTO"}
    d = ta.doc_inicial(p, date(2026, 12, 22))
    assert d["id"] == "pabc" and not d["id"].startswith("s")  # "s..." o protótipo trata como exemplo
    assert d["whats"] == "11911112222" and d["sexo"] == "Feminino" and d["plano"] == "Consultoria Gold"
    assert d["inicio"] == "2026-12-01" and d["objetivo"] == "Hipertrofia" and d["status"] == "ativo"
    vazio = ta.doc_inicial({"id": "x", "nome": "Bia"}, date(2026, 12, 22))
    assert "sexo" not in vazio and vazio["nome"] == "Bia"


def test_relatorios_mesclados_e_lido_nao_volta():
    guardados = [{"data": "2026-12-14", "treinos": "4", "lido": True}, {"data": "2026-12-21", "treinos": "3", "lido": False}]
    do_aluno = [{"data": "2026-12-14", "treinos": "4"}, {"data": "2026-12-21", "treinos": "3"}, {"data": "2026-12-28", "treinos": "5"}]
    r = ta.mesclar_relatorios(guardados, do_aluno)
    assert [x["data"] for x in r] == ["2026-12-14", "2026-12-21", "2026-12-28"]
    assert r[0]["lido"] is True  # o aluno mandou sem "lido": continua lido
    personal = [{"data": "2026-12-21", "treinos": "3", "lido": True}]
    assert ta.mesclar_relatorios(r, personal)[1]["lido"] is True


def test_aluno_so_grava_os_campos_dele():
    doc = {"id": "p1", "nome": "Ana", "objetivo": "Hipertrofia", "lesoes": "joelho", "treino": {"t": [1]}, "cargas": {}}
    patch = {"objetivo": "Força", "treino": {"t": []}, "cargas": {"Supino": [{"d": "2026-12-22", "s": [{"k": 40, "r": 10}]}]},
             "feitos": [{"d": "2026-12-22", "t": 0}], "id": "outro"}
    novo = ta.aplicar_patch(doc, patch, ["lesoes", "cargas"], aluno=True)
    assert novo["objetivo"] == "Hipertrofia" and novo["treino"] == {"t": [1]} and novo["lesoes"] == "joelho" and novo["id"] == "p1"
    assert novo["feitos"][0]["d"] == "2026-12-22"
    assert "cargas" not in novo  # o aluno pode tirar o que é dele
    personal = ta.aplicar_patch(doc, {"objetivo": "Força"}, ["lesoes"], aluno=False)
    assert personal["objetivo"] == "Força" and "lesoes" not in personal


def test_aluno_nao_ve_anotacoes():
    v = ta.visao_do_aluno({"id": "p1", "nome": "Ana", "lesoes": "x", "obs": "y", "aerof": {"vo2": 40}, "aero": {"sem": 1}})
    assert set(v) == {"id", "nome", "aero"}


def test_treino_do_dia_pelo_mapa():
    doc = {"treino": {"t": [{"f": "Superiores", "e": [1, 2, 3]}, {"f": "Inferiores", "e": [1, 2]}], "rot": {"mapa": {"1": 0, "2": 1, "4": 0}}},
           "feitos": [{"d": "2026-12-20", "t": 0}]}
    terca = date(2026, 12, 22)  # getDay() = 2
    assert ta.dia_js(terca) == 2 and ta.dia_js(date(2026, 12, 20)) == 0
    t = ta.treino_de_hoje(doc, terca)
    assert t["dia_nome"] == "Treino B · Inferiores" and t["exercicios"] == 2 and t["dia_de_treino"] and not t["feito_hoje"]
    quarta = ta.treino_de_hoje(doc, date(2026, 12, 23))  # sem treino na quarta: mostra o próximo (quinta, A)
    assert quarta["dia_nome"] == "Treino A · Superiores" and not quarta["dia_de_treino"]
    doc["feitos"].append({"d": "2026-12-22", "t": 1})
    assert ta.treino_de_hoje(doc, terca)["feito_hoje"]
    assert ta.datas_feitas(doc) == {"2026-12-20", "2026-12-22"}
    assert ta.treino_de_hoje({"treino": {}}, terca) is None


def _cliente(responder):
    pedidos = []

    def handler(req: httpx.Request):
        pedidos.append(json.loads(req.content))
        return responder(req)
    c = anthropic.AsyncAnthropic(api_key="teste", http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)), max_retries=0)
    return c, pedidos


def _msg(texto, stop="end_turn"):
    return httpx.Response(200, json={"id": "msg_1", "type": "message", "role": "assistant", "model": "claude-opus-5-5",
                                     "content": [{"type": "text", "text": texto}], "stop_reason": stop, "stop_sequence": None,
                                     "usage": {"input_tokens": 1000, "output_tokens": 500, "cache_creation_input_tokens": 0, "cache_read_input_tokens": 3000}})


def test_assistente_monta_o_pedido_e_le_as_operacoes():
    saida = {"resumo": "Troquei o agachamento.", "avisos": [], "operacoes": [{"tipo": "trocar", "treino": 0, "exercicio": "Agachamento livre",
             "novo": "Leg press", "depois_de": "", "divisao": "", "series": 0, "repeticoes": "", "descanso": 0, "biset": False, "mapa": [], "motivo": "Poupa o joelho"}]}
    c, pedidos = _cliente(lambda r: _msg(json.dumps(saida)))
    r = asyncio.run(assistente.ajustar("aluna com dor no joelho, adapte o treino A", {"aluno": {"nome": "Ana"}}, client=c))
    assert r["operacoes"][0]["novo"] == "Leg press" and r["custo"] == {"usd": 0.0146, "brl": 0.08}
    p = pedidos[0]
    assert p["model"] == "claude-opus-5-5" and p["fallbacks"] == "default"
    assert p["system"][0]["cache_control"] == {"type": "ephemeral"} and "Descida controlada nunca em máquina" in p["system"][0]["text"]
    assert p["output_config"]["format"]["type"] == "json_schema" and p["output_config"]["effort"] == "medium"
    assert "Pedido do Rogério: aluna com dor no joelho" in p["messages"][0]["content"]


def test_assistente_recusa_e_resposta_incompleta():
    c, _ = _cliente(lambda r: _msg("", stop="refusal"))
    assert "não conseguiu atender" in asyncio.run(assistente.ajustar("pedido", {}, client=c))["erro"]
    c, _ = _cliente(lambda r: _msg('{"resumo": "x"', stop="max_tokens"))
    assert "incompleta" in asyncio.run(assistente.ajustar("pedido", {}, client=c))["erro"]


def test_assistente_erros_da_api():
    c, _ = _cliente(lambda r: httpx.Response(401, json={"type": "error", "error": {"type": "authentication_error", "message": "bad key"}}))
    try:
        asyncio.run(assistente.ajustar("pedido", {}, client=c))
        raise AssertionError("devia falhar")
    except assistente.ErroAssistente as e:
        assert e.status == 401 and "Credencial" in e.mensagem
    c, _ = _cliente(lambda r: httpx.Response(429, json={"type": "error", "error": {"type": "rate_limit_error", "message": "devagar"}}))
    try:
        asyncio.run(assistente.ajustar("pedido", {}, client=c))
        raise AssertionError("devia falhar")
    except assistente.ErroAssistente as e:
        assert e.status == 429


def test_dia_do_feedback_e_do_relatorio():
    # RCTEAM: segunda = 0 ... domingo = 6; protótipo: domingo = "0" ... sábado = "6"
    assert ta.dia_do_relatorio(0) == "1" and ta.dia_do_relatorio(6) == "0" and ta.dia_do_relatorio(None) == ""
    assert ta.dia_do_feedback("1") == 0 and ta.dia_do_feedback("0") == 6 and ta.dia_do_feedback("") is None
    for d in range(7):
        assert ta.dia_do_feedback(ta.dia_do_relatorio(d)) == d


def test_feedback_vira_relatorio_do_app_de_treino():
    doc = {"treino": {"rot": {"mapa": {"1": 0, "3": 1, "5": 0}}}, "cardio": "2"}
    pl, ca = ta.plano_da_semana(doc)
    assert (pl, ca) == (3, 2) and ta.plano_da_semana({"freq": "4"}) == (4, 0)
    f = {"id": "fb1", "treinos": 2, "treino_atrapalhou": ["Cansaço"], "treino_cargas": "Subiram", "treino_intens": 4, "treino_recup": 3,
         "treino_dor": "Sim", "treino_onde": ["Joelho"], "treino_sentiu": "fisgada", "treino_cardio": 1, "treino_txt": "ok"}
    r = ta.relatorio_do_feedback(f, pl, ca, "2026-12-22")
    assert r["treinos"] == "2" and r["intens"] == "4" and r["dor"] == "Sim" and r["onde"] == ["Joelho"] and r["motivo"] == ["Cansaço"]
    assert r["pl"] == 3 and r["ca"] == 2 and r["lido"] is False and r["data"] == "2026-12-22" and r["feedback_id"] == "fb1"


def test_alertas_e_recordes_pelo_app_de_treino():
    hoje = date(2026, 12, 22)
    cg = {"Supino": [{"d": "2026-12-01", "s": [{"k": 40, "r": 10}]}, {"d": "2026-12-08", "s": [{"k": 40, "r": 10}]}, {"d": "2026-12-15", "s": [{"k": 40, "r": 9}]}],
          "Remada": [{"d": "2026-12-01", "s": [{"k": 30, "r": 10}]}, {"d": "2026-12-08", "s": [{"k": 32, "r": 10}]}, {"d": "2026-12-15", "s": [{"k": 34, "r": 10}]}]}
    assert ta.cargas_paradas({"cargas": cg}, hoje) == ["Supino"]
    assert ta.fim_da_rotina({"treino": {"rot": {"ini": "2026-11-01", "sem": 6}}}) == date(2026, 12, 13)
    assert ta.fim_da_rotina({"treino": {"rot": {"fim": "2027-01-10"}}}) == date(2027, 1, 10)
    feitos = [{"d": "2026-12-20", "rec": [{"n": "Supino", "k": 45, "m": 5}]}, {"d": "2026-12-22", "rec": [{"n": "Agachamento", "k": 80, "m": 2.5}]}]
    assert ta.recordes(feitos)[0] == {"exercicio_nome": "Agachamento", "carga": 80, "anterior": 77.5, "data": "2026-12-22"}
    assert len(ta.feitos_entre({"feitos": feitos}, date(2026, 12, 21), hoje)) == 1


def test_aviso_de_treino_novo_so_quando_o_treino_muda():
    t = {"t": [{"f": "A", "e": [{"n": "Supino"}]}], "rot": {"mapa": {"1": 0}}}
    assert ta.treino_mudou({}, {"treino": t})
    assert ta.treino_mudou({"treino": t}, {"treino": {**t, "rot": {"mapa": {"1": 0, "3": 0}}}})
    assert not ta.treino_mudou({"treino": t}, {"treino": dict(t), "obs": "anotação"})  # só anotação: sem aviso
    assert not ta.treino_mudou({}, {"treino": {"t": []}})  # rotina vazia: nada para o aluno ver
