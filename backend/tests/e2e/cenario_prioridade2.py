"""Ponta a ponta da prioridade 2: constância e conquistas, lista de compras, vídeo de execução e alertas novos do painel de atenção.
O treino vem do app de treino do Rogério (deload, troca de exercício e volume semanal do módulo antigo saíram: o app tem semana leve,
a regra 'o aluno nunca escolhe a variação' e a Evolução de 8 semanas)."""
import asyncio
import os
import sys
from datetime import timedelta

os.environ.update(MONGO_URL=os.environ["TEST_MONGO_URL"], DB_NAME="rc_teste_p2", JWT_SECRET="teste-e2e-segredo-longo-o-bastante-32b",
                  FRONTEND_URLS="http://localhost:3000", ADMIN_EMAIL="admin@teste.dev", ADMIN_PASSWORD="admin12345")
sys.path.insert(0, sys.argv[1])
os.chdir(sys.argv[1])
import httpx  # noqa: E402
import server  # noqa: E402

OK, PUSH = [], []


def ok(c, m):
    if not c:
        raise AssertionError(m)
    OK.append(m)
    print("  ok ·", m)


async def main():
    db = server.db
    await db.client.drop_database("rc_teste_p2")

    async def nada():
        return None
    server.push_loop = nada
    await server.startup()
    server.push_mod.webpush = lambda **kw: PUSH.append(kw["data"])
    t = httpx.ASGITransport(app=server.app)
    nutri, aluno = httpx.AsyncClient(transport=t, base_url="http://t"), httpx.AsyncClient(transport=t, base_url="http://t")
    await nutri.post("/api/auth/register", json={"email": "rogerio@teste.dev", "password": "segredo123", "name": "Rogério"})
    nid = (await db.users.find_one({"email": "rogerio@teste.dev"}))["id"]
    pid = (await nutri.post("/api/patients", json={"nome": "Caio Gold", "email": "caio@teste.dev", "telefone": "11955554444", "peso": 80})).json()["id"]
    await nutri.put(f"/api/patients/{pid}/acessos", json={"dieta": True, "treino": True})
    await db.patients.update_one({"id": pid}, {"$set": {"status_funil": "EM_ACOMPANHAMENTO"}})
    it = lambda n, g, medida="Gramas": {"nome": n, "quantidade_g": g, "quantidade": g, "medida_nome": medida}  # noqa: E731
    await db.planos_manuais.insert_one({"id": "pl1", "paciente_id": pid, "nutricionista_id": nid, "atualizado_em": "2026-12-01", "refeicoes": [
        {"nome": "Café", "horario": "07:00", "alimentos": [it("Ovo de galinha cozido", 100), it("Leite desnatado", 200, "ml")]},
        {"nome": "Almoço", "horario": "12:00", "alimentos": [it("Arroz branco cozido", 150), it("Frango grelhado", 150)]},
        {"nome": "Jantar", "horario": "20:00", "alimentos": [it("Frango grelhado", 100)]}]})
    hoje = server._hoje_br()
    aid = next(a for a in (await nutri.get("/api/treino-app/estado")).json()["alunos"] if a["nome"] == "Caio Gold")["id"]
    rotina = {"t": [{"f": "Peito e costas", "e": [{"n": "Supino reto", "s": 3, "r": "8-10"}, {"n": "Remada curvada", "s": 3, "r": "10"}]}],
              "rot": {"nome": "Base", "ini": (hoje - timedelta(days=39)).isoformat(), "fim": (hoje + timedelta(days=3)).isoformat(), "mapa": {"1": 0, "4": 0}},
              "data": (hoje - timedelta(days=39)).isoformat()}
    await nutri.put(f"/api/treino-app/alunos/{aid}", json={"patch": {"treino": rotina}, "remover": []})
    await nutri.post(f"/api/patients/{pid}/acesso-app", json={"senha": "caio12345"})
    await aluno.post("/api/auth/login", json={"email": "caio@teste.dev", "password": "caio12345"})
    await nutri.post("/api/push/inscrever", json={"endpoint": "https://push.invalid/rog", "keys": {"p256dh": "BPk" + "a" * 84, "auth": "x" * 22}})

    # ── lista de compras ──
    r = (await aluno.get("/api/patient/lista-compras", params={"dias": 7})).json()
    itens = {i["nome"]: i["quantidade"] for g in r["grupos"] for i in g["itens"]}
    ok(itens.get("Frango grelhado") == "1,8 kg", f"frango: (150+100) g × 7 dias = 1,8 kg ({itens.get('Frango grelhado')})")
    ok(itens.get("Leite desnatado") == "1,4 L", f"leite em ml vira litros: 200 ml × 7 = 1,4 L ({itens.get('Leite desnatado')})")
    ok(itens.get("Ovo de galinha cozido") == "700 g", "ovo 100 g × 7 = 700 g")
    r3 = (await aluno.get("/api/patient/lista-compras", params={"dias": 3})).json()
    ok({i["nome"]: i["quantidade"] for g in r3["grupos"] for i in g["itens"]}["Arroz branco cozido"] == "450 g", "3 dias: arroz 150 g × 3 = 450 g")

    # ── constância: 1ª vez é silenciosa (treinos gravados pelo app de treino) ──
    feito = lambda k, rec=None: {"d": (hoje - timedelta(days=k)).isoformat(), "t": 0, "f": "Peito e costas", "s": 2, "p": 2, "v": 900, "rec": rec or []}  # noqa: E731
    gravar = lambda fs: aluno.put(f"/api/treino-app/alunos/{aid}", json={"patch": {"feitos": fs}, "remover": []})  # noqa: E731
    await gravar([feito(3), feito(2), feito(1)])
    c = (await aluno.get("/api/patient/constancia")).json()
    ok(c["sequencia"] == 3 and not c["hoje_ativo"], "sequência de 3 dias (hoje em aberto não quebra)")
    ok(next(x for x in c["conquistas"] if x["chave"] == "primeiro_treino")["conquistada"], "conquista 'Primeiro treino' aparece")
    ok(not await db.patient_messages.find_one({"patient_id": pid, "kind": "conquista"}), "1ª vez: conquistas antigas entram sem aviso")
    for k in range(4):
        await db.refeicao_registros.insert_one({"paciente_id": pid, "data": hoje.isoformat(), "idx": k, "conta_como_plano": True})
    c = (await aluno.get("/api/patient/constancia")).json()
    ok(c["sequencia"] == 4 and c["hoje_ativo"], "2+ refeições no plano hoje: sequência vai a 4")
    dia_hoje = next(x for x in c["calendario"] if x["data"] == hoje.isoformat())
    ok(dia_hoje["ativo"] and dia_hoje["refeicoes"] == 4, "calendário do mês marca hoje com as refeições")
    # recorde novo (o app de treino grava em feitos[].rec) → conquista nova com aviso
    await gravar([feito(3), feito(2), feito(1), feito(0, [{"n": "Supino reto", "k": 45, "m": 5}])])
    c = (await aluno.get("/api/patient/constancia")).json()
    av = await db.patient_messages.find_one({"patient_id": pid, "kind": "conquista"})
    ok(av and "Primeiro recorde" in av["content"], "conquista nova ('Primeiro recorde') vira aviso no app (e push)")
    await aluno.get("/api/patient/constancia")
    ok(await db.patient_messages.count_documents({"patient_id": pid, "kind": "conquista"}) == 1, "a conquista não avisa de novo")
    r = await aluno.get("/api/patient/constancia", params={"mes": "2026-11"})
    ok(r.status_code == 200 and len(r.json()["calendario"]) == 30, "calendário de outro mês (novembro: 30 dias)")

    # ── vídeo de execução ──
    r = await aluno.post("/api/patient/treino/videos", files={"file": ("exec.mp4", b"\x00" * 3000, "video/mp4")}, data={"exercicio": "supino reto", "comentario": "tá certo?"})
    ok(r.status_code == 201 and r.json()["video"], "aluno manda vídeo da execução")
    vid = r.json()["id"]
    ok(any("Vídeo de execução" in x for x in PUSH), "Rogério recebe push do vídeo")
    at = next(x for x in (await nutri.get("/api/crm/atencao")).json() if x["id"] == pid)
    ok(any(a["tipo"] == "video_pendente" for a in at["alertas"]), "atenção: vídeo para comentar")
    r = await nutri.post(f"/api/patients/{pid}/treino/videos/{vid}/responder", json={"texto": "Desce mais devagar."})
    ok(r.status_code == 200 and r.json()["resposta"] == "Desce mais devagar.", "Rogério comenta")
    ok(await db.patient_messages.find_one({"patient_id": pid, "kind": "correcao_video"}), "comentário vira aviso no app")
    ok((await aluno.get("/api/patient/treino/videos")).json()[0]["resposta"] == "Desce mais devagar.", "aluno vê o comentário na aba Treino")
    r = await aluno.post("/api/patient/treino/videos", files={"file": ("x.txt", b"oi", "text/plain")}, data={"exercicio": "x"})
    ok(r.status_code == 400, "arquivo que não é vídeo é recusado")

    # ── rotina vencendo (fim da rotina no app de treino) ──
    at = next(x for x in (await nutri.get("/api/crm/atencao")).json() if x["id"] == pid)
    ok(any(a["tipo"] == "ficha_vencendo" and "3 dias" in a["texto"] for a in at["alertas"]), f"atenção: rotina vence em 3 dias ({at['alertas']})")
    print(f"\n{len(OK)} verificações passaram")


asyncio.get_event_loop().run_until_complete(main())
