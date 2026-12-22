"""Um app só (dieta + treino do Rogério): ponta a ponta no servidor de verdade contra um MongoDB de teste.

Aluna Gold (Ana: dieta + treino), aluna só treino (Bia), aluna só dieta (Nina). O treino é o app do Rogério
(treino_app): rotina, cargas e treinos feitos ficam no objeto do aluno; o resto do RCTEAM lê de lá. O feedback semanal é um só
e vira o relatório do app de treino. O envio de push é trocado por um registrador: nada sai da máquina.
"""
import asyncio
import os
import subprocess
import sys
import tempfile
from datetime import timedelta
from pathlib import Path

import bcrypt

URL = os.environ["TEST_MONGO_URL"]
os.environ.update(MONGO_URL=URL, DB_NAME="rc_teste_um_app", JWT_SECRET="teste-e2e-segredo-longo-o-bastante-32b",
                  FRONTEND_URLS="http://localhost:3000", ADMIN_EMAIL="admin@teste.dev", ADMIN_PASSWORD="admin12345")
BACK = sys.argv[1]
sys.path.insert(0, BACK)
os.chdir(BACK)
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
    for nome in ("rc_teste_um_app", "fitmaster_um_app"):
        await db.client.drop_database(nome)

    async def nada():
        return None
    server.push_loop = nada
    await server.startup()
    server.push_mod.webpush = lambda **kw: PUSH.append(kw["data"])
    t = httpx.ASGITransport(app=server.app)
    cli = lambda: httpx.AsyncClient(transport=t, base_url="http://t")  # noqa: E731
    nutri = cli()
    await nutri.post("/api/auth/register", json={"email": "rogerio@teste.dev", "password": "segredo123", "name": "Rogério Costa"})
    nid = (await db.users.find_one({"email": "rogerio@teste.dev"}))["id"]
    hoje = server._hoje_br()
    dia_js = (hoje.weekday() + 1) % 7

    async def paciente(nome, email, dieta, treino, extra=None):
        p = (await nutri.post("/api/patients", json={"nome": nome, "email": email, "telefone": "11900000000", "peso": 70, **(extra or {})})).json()
        await nutri.put(f"/api/patients/{p['id']}/acessos", json={"dieta": dieta, "treino": treino})
        await db.patients.update_one({"id": p["id"]}, {"$set": {"status_funil": "EM_ACOMPANHAMENTO"}})
        await nutri.post(f"/api/patients/{p['id']}/acesso-app", json={"senha": "senha1234"})
        c = cli()
        await c.post("/api/auth/login", json={"email": email, "password": "senha1234"})
        return p["id"], c
    ana, ca = await paciente("Ana Gold Pereira", "ana@teste.dev", True, True, {"sexo": "F"})
    bia, cb = await paciente("Bia Só Treino", "bia@teste.dev", False, True)
    nina, cn = await paciente("Nina Só Dieta", "nina@teste.dev", True, False)
    await nutri.put(f"/api/patients/{ana}/servico", json={"tipo": "gold", "pago": True, "dia_feedback": hoje.weekday(), "modulos": None})
    await db.planos_manuais.insert_one({"id": "pl1", "paciente_id": ana, "nutricionista_id": nid, "atualizado_em": "2026-12-01", "refeicoes": [
        {"nome": "Almoço", "horario": "12:00", "alimentos": [{"nome": "Arroz branco cozido", "quantidade_g": 150, "quantidade": 150, "medida_nome": "Gramas"}]}]})

    # ── o app de treino do Rogério ──
    est = (await nutri.get("/api/treino-app/estado")).json()
    nomes = sorted(a["nome"] for a in est["alunos"])
    ok(est["perfil"] == "personal" and nomes == ["Ana Gold Pereira", "Bia Só Treino"], "Rogério vê só quem tem treino (Ana e Bia; Nina não)")
    ana_doc = next(a for a in est["alunos"] if a["nome"].startswith("Ana"))
    ok(ana_doc["dia"] == str(dia_js), "dia do feedback do CRM vira o dia do relatório no app de treino")
    rotina = {"t": [{"f": "Superiores", "e": [{"n": "Supino reto com barra", "s": 3, "r": "8-10", "d": 120}]},
                    {"f": "Inferiores", "e": [{"n": "Agachamento livre", "s": 3, "r": "10-12", "d": 120}]}],
              "rot": {"nome": "Hipertrofia", "ini": (hoje - timedelta(days=37)).isoformat(), "sem": 6, "mapa": {str(dia_js): 1, str((dia_js + 2) % 7): 0}},
              "data": (hoje - timedelta(days=37)).isoformat()}
    r = await nutri.put(f"/api/treino-app/alunos/{ana_doc['id']}", json={"patch": {"treino": rotina, "cardio": "2", "lesoes": "Joelho D"}, "remover": []})
    ok(r.status_code == 200, "Rogério salva a rotina da Ana no app de treino")
    bia_doc = next(a for a in est["alunos"] if a["nome"].startswith("Bia"))
    await nutri.put(f"/api/treino-app/alunos/{bia_doc['id']}", json={"patch": {"treino": {**rotina, "data": (hoje - timedelta(days=10)).isoformat()}}, "remover": []})

    # aluna registra cargas e treino feito (o que o protótipo grava)
    sem3 = lambda k: (hoje - timedelta(weeks=k)).isoformat()  # noqa: E731
    cargas = {"Supino reto com barra": [{"d": sem3(3), "s": [{"k": 40, "r": 10}]}, {"d": sem3(2), "s": [{"k": 40, "r": 10}]}, {"d": sem3(1), "s": [{"k": 40, "r": 9}]}]}
    seg_resumo = server._segunda(hoje) - (timedelta(days=7) if hoje.weekday() < 5 else timedelta(0))
    feitos = [{"d": hoje.isoformat(), "t": 1, "f": "Inferiores", "s": 3, "p": 3, "v": 1500, "g": 900, "dur": 40, "rec": [{"n": "Agachamento livre", "k": 60, "m": 5}]},
              {"d": (seg_resumo + timedelta(days=1)).isoformat(), "t": 0, "f": "Superiores", "s": 3, "p": 3, "v": 1200, "g": 800, "dur": 35, "rec": []}]
    est_a = (await ca.get("/api/treino-app/estado")).json()
    ok(est_a["perfil"] == "aluno" and "lesoes" not in est_a["alunos"][0], "aluna recebe só o dela, sem as anotações do Rogério")
    r = await ca.put(f"/api/treino-app/alunos/{ana_doc['id']}", json={"patch": {"cargas": cargas, "feitos": feitos, "objetivo": "Força"}, "remover": []})
    doc = (await db.treino_app_alunos.find_one({"paciente_id": ana}))["doc"]
    ok(doc["cargas"] == cargas and doc.get("objetivo") != "Força" and doc["lesoes"] == "Joelho D", "aluna grava cargas e treinos; o resto fica como o Rogério deixou")
    ok((await cn.get("/api/treino-app/estado")).status_code == 403, "quem não tem treino não abre o app de treino")

    # ── Hoje do RCTEAM ──
    await ca.put("/api/patient/treino/horario", json={"hora": "18:30", "dias": list(range(7))})
    h = (await ca.get("/api/patient/hoje")).json()
    ok(h["treino"]["dia_nome"] == "Treino B · Inferiores" and h["treino"]["feito_hoje"] and h["treino"]["horario"] == "18:30",
       "Hoje: treino do dia pelo mapa da rotina, feito hoje e o horário do aluno")
    ok((await ca.get("/api/patient/me")).json()["treino_horario"]["hora"] == "18:30", "horário do treino vem no /patient/me")

    # ── um feedback só = relatório do app de treino ──
    info = (await ca.get("/api/patient/feedback")).json()
    ok(info["treino"] and info["dieta"] and info["meta_treinos"] == 2 and info["cardio_meta"] == 2 and info["treinos_app"] == 1,
       "feedback já sabe: 2 treinos planejados (mapa), 2 aeróbios e 1 treino feito no app")
    fb = {"aderencia": 75, "atrapalhou": ["Fome"], "peso": 63.5, "fome": 3, "sono": 4, "energia": 4, "treinos": 1, "treino_atrapalhou": ["Cansaço"],
          "treino_cargas": "Subiram", "treino_intens": 4, "treino_recup": 3, "treino_dor": "Sim", "treino_onde": ["Joelho"], "treino_sentiu": "fisgada",
          "treino_cardio": 1, "treino_txt": "leg press ocupado"}
    r = await ca.post("/api/patient/feedback", json=fb)
    ok(r.status_code == 201, "aluna manda o feedback semanal (dieta + perguntas do relatório de treino)")
    fid = r.json()["id"]
    rel = (await db.treino_app_alunos.find_one({"paciente_id": ana}))["doc"]["rels"][-1]
    ok(rel["treinos"] == "1" and rel["dor"] == "Sim" and rel["onde"] == ["Joelho"] and rel["intens"] == "4" and rel["pl"] == 2 and not rel["lido"],
       "o feedback vira o relatório semanal no app de treino (o painel do Rogério acusa a dor)")
    await nutri.post(f"/api/feedbacks/{fid}/retorno", json={"texto": "Vamos poupar o joelho."})
    ok((await db.treino_app_alunos.find_one({"paciente_id": ana}))["doc"]["rels"][-1]["lido"], "respondeu no RCTEAM: relatório lido também no app de treino")
    r = await cb.post("/api/patient/feedback", json={"peso": 70, "sono": 4, "energia": 3, "treinos": 0, "treino_cargas": "Mantiveram", "treino_intens": 3,
                                                       "treino_recup": 3, "treino_dor": "Não"})
    ok(r.status_code == 201 and (await cb.get("/api/patient/feedback")).json()["dieta"] is False, "só treino: feedback sem as perguntas da dieta")
    r = await cn.post("/api/patient/feedback", json={"peso": 60, "sono": 3, "energia": 3})
    ok(r.status_code == 400, "com dieta, a aderência continua obrigatória")
    # dia do relatório mudado no app de treino volta para o CRM
    await nutri.put(f"/api/treino-app/alunos/{bia_doc['id']}", json={"patch": {"dia": "3"}, "remover": []})
    ok((await db.patients.find_one({"id": bia}))["servico"]["dia_feedback"] == 2, "dia do relatório (quarta) vira o dia do feedback no CRM")

    # ── constância, ranking, resumo ──
    cs = (await ca.get("/api/patient/constancia")).json()
    ok(any(x.get("treino") for x in cs["calendario"] if x["data"] == hoje.isoformat()), "constância marca o dia do treino do app de treino")
    ok(next(c for c in cs["conquistas"] if c["chave"] == "primeiro_recorde")["conquistada"], "recorde gravado pelo app de treino vale conquista")
    await nutri.put("/api/treino/ranking/config", json={"ativo": True})
    await ca.put("/api/patient/ranking", json={"participar": True})
    rk = (await ca.get("/api/patient/ranking")).json()
    ok(rk["eu"]["treinos"] >= 1 and rk["eu"]["nome"] == "Ana P.", "ranking conta os treinos do app de treino")
    rs = (await ca.get("/api/patient/resumo-semana")).json()
    ok(rs["treino"]["feitos"] >= 1 and rs["treino"]["volume_kg"] >= 1200, "resumo da semana: treinos e volume do app de treino")

    # ── painel de atenção ──
    at = {x["id"]: [a["tipo"] for a in x["alertas"]] for x in (await nutri.get("/api/crm/atencao")).json()}
    ok("carga_parada" in at.get(ana, []) and "ficha_vencendo" in at.get(ana, []), f"atenção: carga parada e rotina vencendo pela rotina do app ({at.get(ana)})")
    ok("sem_treino" in at.get(bia, []), "atenção: Bia sem treinar no app de treino")

    # ── vídeo de execução ──
    ok((await ca.get("/api/patient/treino/exercicios")).json()["exercicios"] == ["Supino reto com barra", "Agachamento livre"], "exercícios da rotina para escolher o vídeo")
    r = await ca.post("/api/patient/treino/videos", files={"file": ("e.mp4", b"\x00" * 2000, "video/mp4")}, data={"exercicio": "Agachamento livre"})
    vid = r.json()["id"]
    ok(r.status_code == 201 and len((await ca.get("/api/patient/treino/videos")).json()) == 1, "aluna manda o vídeo da execução e vê na lista")
    ok("video_pendente" in [a["tipo"] for a in next(x for x in (await nutri.get("/api/crm/atencao")).json() if x["id"] == ana)["alertas"]], "atenção: vídeo para comentar")
    await nutri.post(f"/api/patients/{ana}/treino/videos/{vid}/responder", json={"texto": "Joelho alinhado, ótimo."})
    ok(await db.patient_messages.find_one({"patient_id": ana, "kind": "correcao_video"}), "comentário do Rogério vira aviso no app")

    # ── lembrete e Belmiro ──
    agora = server.now_utc().astimezone(server.TZ_BR)
    await db.patients.update_one({"id": bia}, {"$set": {"treino_horario": {"hora": agora.strftime("%H:%M"), "dias": list(range(7))}}})
    await cb.post("/api/push/inscrever", json={"endpoint": "https://push.invalid/bia", "keys": {"p256dh": "BPk" + "a" * 84, "auth": "x" * 22}})
    await server._push_lembretes()
    ok(any("Hora do treino" in x for x in PUSH), "lembrete 'Hora do treino' com o treino do app de treino")
    b = await server._treino_router.resumo_para_belmiro(ana, hoje)
    ok(b["rotina"] == "Hipertrofia" and any(f["d"] == hoje.isoformat() for f in b["treinos_feitos"]), "Belmiro recebe os treinos feitos da semana")

    # ── o módulo antigo saiu ──
    ok((await nutri.get("/api/treino/exercicios")).status_code == 404 and (await ca.get("/api/patient/treino")).status_code == 404,
       "rotas do treino antigo não existem mais")
    ok((await ca.get("/api/patient/lista-compras", params={"dias": 7})).json()["grupos"], "o resto do app (lista de compras) segue igual")

    # ── migração do FitMaster para o formato do app de treino ──
    fm = db.client["fitmaster_um_app"]
    senha = bcrypt.hashpw(b"antiga123", bcrypt.gensalt()).decode()
    up = Path(tempfile.mkdtemp(prefix="fm_up_"))
    (up / "video_remada.mp4").write_bytes(b"\x00" * 3000)
    await fm.users.insert_many([{"id": "p1", "email": "p@fm.com", "name": "Rogério", "role": "personal"},
                                {"id": "s1", "email": "joao@fm.com", "name": "João FitMaster", "role": "student", "personal_id": "p1", "password": senha, "gender": "masculino"}])
    await fm.workouts.insert_one({"id": "w1", "student_id": "s1", "name": "Treino velho", "created_at": "2026-05-01T10:00:00",
                                  "days": [{"day_name": "A", "exercises": [{"name": "Remada curvada", "sets": 3, "reps": "10", "weight": "30"}]}]})
    await fm.progress.insert_many([{"id": "g1", "student_id": "s1", "workout_id": "w1", "exercise_name": "remada curvada", "sets_completed": [{"weight": 30, "reps": 10}], "logged_at": "2026-05-02T10:00:00"},
                                   {"id": "g2", "student_id": "s1", "workout_id": "w1", "exercise_name": "remada curvada", "sets_completed": [{"weight": 32, "reps": 9}], "logged_at": "2026-05-02T11:00:00"}])
    await fm.workout_sessions.insert_one({"id": "ws1", "student_id": "s1", "workout_id": "w1", "completed_at": "2026-05-02T12:00:00", "total_volume_kg": 288})
    await fm.exercise_library.insert_one({"id": "x1", "name": "Remada cavalinho", "category": "DORSAL", "personal_id": "p1", "is_system": False})
    await fm.exercise_videos.insert_one({"id": "v1", "exercise_name": "remada curvada", "video_url": "/uploads/video_remada.mp4", "personal_id": "p1"})
    env = {**os.environ, "PYTHONIOENCODING": "utf-8"}
    args = [sys.executable, "scripts/migrar_fitmaster.py", "--origem", URL, "--origem-db", "fitmaster_um_app", "--uploads", str(up), "--nutri-email", "rogerio@teste.dev"]
    r = subprocess.run(args, cwd=BACK, env=env, capture_output=True, text=True, encoding="utf-8")
    ok(r.returncode == 0 and not await db.patients.find_one({"origem_fitmaster_id": "s1"}), "simulação da migração não grava nada")
    r = subprocess.run(args + ["--gravar"], cwd=BACK, env=env, capture_output=True, text=True, encoding="utf-8")
    ok(r.returncode == 0, "migração grava")
    joao = await db.patients.find_one({"origem_fitmaster_id": "s1"})
    u = await db.users.find_one({"email": "joao@fm.com"})
    ok(joao and bcrypt.checkpw(b"antiga123", u["password_hash"].encode()), "aluno do FitMaster entra com a senha antiga")
    jd = (await db.treino_app_alunos.find_one({"paciente_id": joao["id"]}))["doc"]
    ok(jd["cargas"]["Remada curvada"] == [{"d": "2026-05-02", "s": [{"k": 32.0, "r": 9}]}] and jd["sexo"] == "Masculino",
       "cargas do FitMaster no formato do app de treino (o último registro do dia vale)")
    hist = (await nutri.get(f"/api/patients/{joao['id']}/treino/fitmaster")).json()
    ok(len(hist["fichas"]) == 1 and len(hist["sessoes"]) == 1, "ficha e treino concluído do FitMaster ficam no histórico (só leitura)")
    vids = (await nutri.get("/api/treino-app/estado")).json()["videos"]
    cfg = (await nutri.get("/api/treino-app/estado")).json()["config"]
    ok(any(v["nome"] == "Remada curvada" and v["video"] for v in vids) and "Remada cavalinho" in cfg.get("rc_app_exercicios", ""),
       "vídeo do FitMaster entra no app de treino e o exercício próprio vira 'Exercício seu'")
    antes = await db.treino_app_alunos.count_documents({})
    subprocess.run(args + ["--gravar"], cwd=BACK, env=env, capture_output=True, text=True, encoding="utf-8")
    ok(await db.treino_app_alunos.count_documents({}) == antes and await db.fitmaster_historico.count_documents({}) == 2, "rodar de novo não duplica")
    print(f"\n{len(OK)} verificações passaram")


asyncio.get_event_loop().run_until_complete(main())
