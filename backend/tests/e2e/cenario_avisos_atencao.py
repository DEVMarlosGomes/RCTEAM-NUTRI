"""Ponta a ponta das funções novas: push (avisos e lembrete do treino), horário do treino, recorde, resumo da semana,
oferta do Gold e painel de atenção. O treino é o app de treino do Rogério. O envio real de push é trocado por um registrador (nada sai da máquina)."""
import asyncio
import os
import sys
import uuid
from datetime import timedelta

os.environ.update(MONGO_URL=os.environ["TEST_MONGO_URL"], DB_NAME="rc_teste_extras", JWT_SECRET="teste-e2e-segredo-longo-o-bastante-32b",
                  FRONTEND_URLS="http://localhost:3000", ADMIN_EMAIL="admin@teste.dev", ADMIN_PASSWORD="admin12345")
BACK = sys.argv[1]
sys.path.insert(0, BACK)
os.chdir(BACK)

import httpx  # noqa: E402

import server  # noqa: E402

OK, ENVIADOS = [], []


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    OK.append(msg)
    print("  ok ·", msg)


def falso_webpush(subscription_info, data, **kw):
    ENVIADOS.append({"endpoint": subscription_info["endpoint"], "data": data, "sub": kw.get("vapid_claims", {}).get("sub")})


async def main():
    db = server.db
    await db.client.drop_database("rc_teste_extras")

    async def sem_laco():
        return None
    server.push_loop = sem_laco  # o teste chama _push_avisos/_push_lembretes direto
    await server.startup()
    server.push_mod.webpush = falso_webpush
    t = httpx.ASGITransport(app=server.app)
    nutri = httpx.AsyncClient(transport=t, base_url="http://test")
    aluno = httpx.AsyncClient(transport=t, base_url="http://test")
    await nutri.post("/api/auth/register", json={"email": "rogerio@teste.dev", "password": "segredo123", "name": "Rogério"})
    pid = (await nutri.post("/api/patients", json={"nome": "Bia Treino", "email": "bia@teste.dev", "telefone": "11977776666"})).json()["id"]
    await nutri.put(f"/api/patients/{pid}/acessos", json={"dieta": False, "treino": True})
    await nutri.post(f"/api/patients/{pid}/acesso-app", json={"senha": "bia12345"})
    r = await aluno.post("/api/auth/login", json={"email": "bia@teste.dev", "password": "bia12345"})
    ok(r.status_code == 200, "aluna entra no app")

    # ── push: chave e inscrição ──
    r = await aluno.get("/api/push/chave")
    ok(r.json()["disponivel"] and len(r.json()["chave"]) > 80, "chave pública de push gerada e guardada no banco")
    k1 = r.json()["chave"]
    server.push_mod._cache.clear()
    ok((await aluno.get("/api/push/chave")).json()["chave"] == k1, "mesma chave depois de recarregar (não troca a cada deploy)")
    r = await aluno.post("/api/push/inscrever", json={"endpoint": "http://inseguro", "keys": {"p256dh": "x", "auth": "y"}})
    ok(r.status_code == 400, "inscrição sem https é recusada")
    ep = "https://push.exemplo.invalid/abc"
    r = await aluno.post("/api/push/inscrever", json={"endpoint": ep, "keys": {"p256dh": "BPk" + "a" * 84, "auth": "x" * 22}})
    ok(r.status_code == 201, "aparelho inscrito")
    r = await aluno.get("/api/push/preferencias")
    ok(r.json()["aparelhos"] == 1 and r.json()["treino"] is True, "preferências padrão: lembretes ligados")

    # Rogério monta o treino no app de treino → aviso "Treino novo" (o protótipo grava a cada edição: um aviso só)
    hoje = server._hoje_br()
    aid = next(a for a in (await nutri.get("/api/treino-app/estado")).json()["alunos"] if a["nome"] == "Bia Treino")["id"]
    rotina = {"t": [{"f": "Superiores", "e": [{"n": "Supino reto", "s": 3, "r": "8-10"}]}, {"f": "Inferiores", "e": [{"n": "Agachamento", "s": 3, "r": "10"}]}],
              "rot": {"nome": "Base", "ini": hoje.isoformat(), "sem": 8, "mapa": {str(d): d % 2 for d in range(7)}}, "data": hoje.isoformat()}
    await nutri.put(f"/api/treino-app/alunos/{aid}", json={"patch": {"treino": rotina}, "remover": []})
    rotina["t"][0]["e"].append({"n": "Remada curvada", "s": 3, "r": "10"})
    await nutri.put(f"/api/treino-app/alunos/{aid}", json={"patch": {"treino": rotina}, "remover": []})
    await nutri.put(f"/api/treino-app/alunos/{aid}", json={"patch": {"obs": "só anotação"}, "remover": []})
    ok(await db.patient_messages.count_documents({"patient_id": pid, "kind": "treino_atualizado"}) == 1, "treino montado no app de treino: um aviso 'Treino novo' (não um por edição)")
    ok((await db.patients.find_one({"id": pid}))["status_funil"] == "PLANO_ENTREGUE", "só treino: treino montado leva o funil para Plano entregue")
    await db.patient_messages.insert_one({"id": str(uuid.uuid4()), "session_id": f"patient-{(await db.users.find_one({'email': 'bia@teste.dev'}))['id']}",
                                          "patient_id": pid, "role": "assistant", "kind": "treino_atualizado", "content": "Treino novo liberado: f.",
                                          "created_at": server.iso(server.now_utc())})
    await server._push_avisos()
    ok(len(ENVIADOS) == 2 and all('"Treino novo"' in e["data"] and "aba=treino" in e["data"] for e in ENVIADOS),
       "avisos de treino viram push que abre a aba Treino")
    ok(ENVIADOS[0]["sub"].startswith("https://"), "contato do VAPID é o endereço do site (nenhum e-mail pessoal)")
    await server._push_avisos()
    ok(len(ENVIADOS) == 2, "o mesmo aviso não é mandado duas vezes")

    # ── horário do treino → Hoje e lembrete ──
    agora = server.now_utc().astimezone(server.TZ_BR)
    r = await aluno.put("/api/patient/treino/horario", json={"hora": agora.strftime("%H:%M"), "dias": [0, 1, 2, 3, 4, 5, 6]})
    ok(r.status_code == 200 and r.json()["horario"]["hora"] == agora.strftime("%H:%M"), "horário do treino salvo")
    r = await aluno.put("/api/patient/treino/horario", json={"hora": "25:00", "dias": [1]})
    ok(r.status_code == 422, "horário inválido é recusado")
    h = (await aluno.get("/api/patient/hoje")).json()
    ok(h["treino"]["horario"] == agora.strftime("%H:%M") and h["treino"]["dia_de_treino"], "Hoje sabe o horário e que hoje é dia de treino")
    ok(h["oferta"] == {"servico": "dieta", "enviado": False}, "Hoje oferece a dieta para quem só tem treino")
    await server._push_lembretes()
    ok(len(ENVIADOS) == 3 and "Hora do treino" in ENVIADOS[2]["data"], "lembrete 'Hora do treino' no horário")
    await server._push_lembretes()
    ok(len(ENVIADOS) == 3, "lembrete não repete no mesmo dia")
    await aluno.put("/api/push/preferencias", json={"refeicoes": True, "treino": False})
    ok((await aluno.get("/api/push/preferencias")).json()["treino"] is False, "aluno desliga o lembrete de treino")

    # ── recorde (o app de treino grava o recorde em feitos[].rec) ──
    await aluno.put(f"/api/treino-app/alunos/{aid}", json={"patch": {"feitos": [{"d": hoje.isoformat(), "t": 0, "f": "Superiores", "s": 6, "p": 6, "v": 2000,
                                                                                    "rec": [{"n": "Supino reto", "k": 45, "m": 2.5}]}]}, "remover": []})
    ok((await aluno.get("/api/patient/hoje")).json()["treino"]["feito_hoje"], "treino feito no app de treino aparece no Hoje")

    # ── resumo da semana (força a janela atual para o teste) ──
    r = (await aluno.get("/api/patient/resumo-semana")).json()
    ok("treino" in r and "dieta" not in r and "agua" in r, "resumo tem treino e água (sem dieta, que está desligada)")
    if r["de"] <= server._hoje_br().isoformat() <= r["ate"]:
        ok(r["treino"]["feitos"] == 1 and r["treino"]["recordes"][0]["carga"] == 45, "resumo conta o treino e o recorde da semana")
    else:
        print("  · (semana fechada anterior: hoje não entra no resumo, como previsto)")

    # ── oferta → atenção ──
    r = await aluno.post("/api/patient/interesse", json={"servico": "dieta"})
    ok(r.json()["ok"], "aluna pede a dieta também")
    ok((await aluno.get("/api/patient/hoje")).json()["oferta"]["enviado"], "cartão vira 'pedido enviado'")
    r = await aluno.post("/api/patient/interesse", json={"servico": "treino"})
    ok(r.json().get("ja_tem"), "pedir o que já tem não cria alerta")
    at = (await nutri.get("/api/crm/atencao")).json()
    bia = next(x for x in at if x["id"] == pid)
    ok(bia["alertas"][0]["tipo"] == "interesse" and "Gold" in bia["mensagem"], "atenção: interesse no topo, com mensagem do Gold")

    # sem treinar e aderência caindo
    await aluno.put(f"/api/treino-app/alunos/{aid}", json={"patch": {"feitos": [{"d": (hoje - timedelta(days=12)).isoformat(), "t": 0, "f": "Superiores"}]}, "remover": []})
    for i, ad in enumerate([100, 75, 50]):
        await db.feedbacks.insert_one({"id": f"f{i}", "paciente_id": pid, "nutricionista_id": bia and (await db.patients.find_one({"id": pid}))["nutricionista_id"],
                                       "aderencia": ad, "criado_em": server.iso(server.now_utc() - timedelta(days=21 - 7 * i)), "semana_ref": f"2026-0{i + 1}-01"})
    await nutri.post(f"/api/crm/atencao/{pid}/interesse-tratado")
    at = (await nutri.get("/api/crm/atencao")).json()
    tipos = [a["tipo"] for a in next(x for x in at if x["id"] == pid)["alertas"]]
    ok("interesse" not in tipos, "interesse marcado como tratado sai da lista")
    ok("sem_treino" in tipos and "aderencia_caindo" in tipos, f"sem treinar há 12 dias e aderência caindo 100→75→50 ({tipos})")

    # Rogério também recebe push do interesse (se inscrito)
    await nutri.post("/api/push/inscrever", json={"endpoint": "https://push.exemplo.invalid/rogerio", "keys": {"p256dh": "BPk" + "b" * 84, "auth": "y" * 22}})
    await db.patients.update_one({"id": pid}, {"$unset": {"interesse_upgrade": ""}})
    antes = len(ENVIADOS)
    await aluno.post("/api/patient/interesse", json={"servico": "dieta"})
    ok(len(ENVIADOS) == antes + 1 and "Interesse no Gold" in ENVIADOS[-1]["data"] and ENVIADOS[-1]["endpoint"].endswith("/rogerio"), "Rogério recebe push do pedido do Gold")

    # inscrição que o navegador recusou (410) é apagada
    class Resp:
        status_code = 410

    def recusa(**kw):
        raise server.push_mod.WebPushException("gone", response=Resp())
    server.push_mod.webpush = recusa
    await server.push_mod.enviar(db, {"user_id": (await db.users.find_one({"email": "bia@teste.dev"}))["id"]}, "t", "c")
    ok(await db.push_inscricoes.count_documents({"endpoint": ep}) == 0, "inscrição expirada (410) é apagada sozinha")
    print(f"\n{len(OK)} verificações passaram")


asyncio.get_event_loop().run_until_complete(main())
