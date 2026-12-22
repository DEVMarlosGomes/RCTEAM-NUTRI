"""Etapa 3: histórico do FitMaster (migração + rota), ranking com opção de participar e gasto estimado do treino (pelo app de treino)."""
import asyncio
import os
import subprocess
import sys
import tempfile
from datetime import timedelta
from pathlib import Path

import bcrypt

URL = os.environ["TEST_MONGO_URL"]
os.environ.update(MONGO_URL=URL, DB_NAME="rc_teste_p3", JWT_SECRET="teste-e2e-segredo-longo-o-bastante-32b",
                  FRONTEND_URLS="http://localhost:3000", ADMIN_EMAIL="admin@teste.dev", ADMIN_PASSWORD="admin12345")
BACK = sys.argv[1]
sys.path.insert(0, BACK)
os.chdir(BACK)
import httpx  # noqa: E402
import server  # noqa: E402

SP = Path(__file__).parent
UP = Path(tempfile.mkdtemp(prefix="fm_uploads_"))
UP.mkdir(exist_ok=True)
(UP / "evolution_a.jpg").write_bytes(b"\xff\xd8\xff" + b"0" * 500)
(UP / "relato_frente.png").write_bytes(b"\x89PNG" + b"0" * 300)
OK = []


def ok(c, m):
    if not c:
        raise AssertionError(m)
    OK.append(m)
    print("  ok ·", m)


async def main():
    db = server.db
    await db.client.drop_database("rc_teste_p3")
    fm = db.client["fitmaster_p3"]
    await db.client.drop_database("fitmaster_p3")

    async def nada():
        return None
    server.push_loop = nada
    await server.startup()
    t = httpx.ASGITransport(app=server.app)
    nutri = httpx.AsyncClient(transport=t, base_url="http://t")
    await nutri.post("/api/auth/register", json={"email": "rogerio@teste.dev", "password": "segredo123", "name": "Rogério"})

    # FitMaster falso com histórico
    senha = bcrypt.hashpw(b"antiga123", bcrypt.gensalt()).decode()
    await fm.users.insert_many([{"id": "p1", "email": "p@fm.com", "name": "Rogério", "role": "personal"},
                                {"id": "s1", "email": "lia@fm.com", "name": "Lia Martins Rocha", "role": "student", "personal_id": "p1", "password": senha, "is_active": True}])
    await fm.assessments.insert_one({"id": "a1", "student_id": "s1", "personal_id": "p1", "assessment_type": "pollock_7", "date": "2026-05-10",
                                     "weight": 64.5, "body_fat_percentage": 24.1, "waist": 72, "fold_triceps": 18, "notes": None, "created_at": "2026-05-10T10:00:00"})
    await fm.evolution_photos.insert_one({"id": "e1", "student_id": "s1", "personal_id": "p1", "photo_url": "/uploads/evolution_a.jpg", "date": "2026-05-11"})
    await fm.relatos_semanais.insert_one({"id": "r1", "student_id": "s1", "personal_id": "p1", "week_start": "2026-05-18", "dieta_aderencia": 80,
                                          "treino_realizados": 4, "treino_relato": "joelho doeu", "foto_frente_url": "/api/uploads/relato_frente.png"})
    await fm.feedback_submissions.insert_one({"id": "f1", "student_id": "s1", "personal_id": "p1", "reference_date": "2026-05-25",
                                              "general_observations": "semana boa", "measurements": {"fasting_weight": 63.9}, "photos": {"front": "/uploads/sumiu.jpg"}})
    await fm.payments.insert_one({"id": "pg1", "student_id": "s1"})

    env = {**os.environ, "PYTHONIOENCODING": "utf-8"}
    args = [sys.executable, "scripts/migrar_fitmaster.py", "--origem", URL, "--origem-db", "fitmaster_p3", "--uploads", str(UP), "--nutri-email", "rogerio@teste.dev", "--gravar"]
    r = subprocess.run(args, cwd=BACK, env=env, capture_output=True, text=True, encoding="utf-8")
    print("\n".join("    " + x for x in r.stdout.splitlines() if "historico" in x or "fotos" in x or "nao_migrado" in x or "!" in x))
    ok(r.returncode == 0, "migração com histórico roda")
    lia = await db.patients.find_one({"origem_fitmaster_id": "s1"})
    h = (await nutri.get(f"/api/patients/{lia['id']}/treino/fitmaster")).json()
    ok(h["total"] == 4 and len(h["avaliacoes"]) == 1 and len(h["fotos"]) == 1 and len(h["relatos"]) == 1 and len(h["feedbacks"]) == 1,
       "histórico: 1 avaliação, 1 foto, 1 relato, 1 feedback")
    av = h["avaliacoes"][0]
    ok(av["data"] == "2026-05-10" and av["dados"]["body_fat_percentage"] == 24.1 and "notes" not in av["dados"], "avaliação guarda os dados (sem campos vazios)")
    foto = h["fotos"][0]["fotos"][0]
    ok(foto["url"] and (await nutri.get(foto["url"])).content.startswith(b"\xff\xd8"), "foto de evolução abre pelo link assinado")
    ok(h["relatos"][0]["fotos"][0]["rotulo"] == "frente", "foto do relato (frente) copiada")
    ok(h["feedbacks"][0]["fotos"] == [] and "sumiu" in r.stdout, "foto que não está na pasta vira aviso no relatório")
    ok("nao_migrado_payments" in r.stdout, "pagamentos continuam fora (contados no relatório)")
    subprocess.run(args, cwd=BACK, env=env, capture_output=True, text=True, encoding="utf-8")
    ok(await db.fitmaster_historico.count_documents({}) == 4, "rodar de novo não duplica o histórico")

    # ── ranking ──
    alunos = []
    for nome, email in (("Lia Martins Rocha", "lia@fm.com"), ("Bruno Alves", "bruno@teste.dev"), ("Duda", "duda@teste.dev")):
        p = await db.patients.find_one({"email": email}) or (await nutri.post("/api/patients", json={"nome": nome, "email": email})).json()
        await nutri.put(f"/api/patients/{p['id']}/acessos", json={"dieta": False, "treino": True})
        await nutri.post(f"/api/patients/{p['id']}/acesso-app", json={"senha": "senha1234"})
        c = httpx.AsyncClient(transport=t, base_url="http://t")
        await c.post("/api/auth/login", json={"email": email, "password": "senha1234"})
        alunos.append((p["id"], c))
    r = await alunos[0][1].get("/api/patient/ranking")
    ok(r.json() == {"ativo": False}, "ranking desligado por padrão")
    ok((await nutri.put("/api/treino/ranking/config", json={"ativo": True})).json()["ativo"], "Rogério liga o ranking")
    ok((await alunos[0][1].get("/api/patient/ranking")).json() == {"ativo": True, "participa": False}, "aluno ainda não participa (escolha dele)")
    hoje = server._hoje_br()
    await nutri.get("/api/treino-app/estado")  # quem tem treino entra no app de treino
    for i, (pid, c) in enumerate(alunos[:2]):
        await c.put("/api/patient/ranking", json={"participar": True})
        aid = (await c.get("/api/treino-app/estado")).json()["alunos"][0]["id"]
        feitos = [{"d": (hoje - timedelta(days=k)).isoformat(), "t": 0, "f": "A"} for k in range(i + 1)]  # Lia 1 treino, Bruno 2 (seguidos até hoje)
        await c.put(f"/api/treino-app/alunos/{aid}", json={"patch": {"feitos": feitos}, "remover": []})
    rk = (await alunos[0][1].get("/api/patient/ranking")).json()
    nomes = [l["nome"] for l in rk["top"]]
    ok(rk["total"] == 2 and nomes == ["Bruno A.", "Lia R."], f"só quem aceitou, nome curto, Bruno na frente ({nomes})")
    ok(rk["top"][0]["pontos"] == 2 * 10 + 2 * 5 and rk["eu"]["nome"] == "Lia R." and rk["eu"]["posicao"] == 2, "pontos: 2 treinos × 10 + 2 dias × 5 = 30; Lia em 2º")
    ok("Duda" not in str(rk), "quem não aceitou não aparece")
    ok((await nutri.get("/api/treino/ranking/config")).json()["participantes"] == 2, "Rogério vê quantos participam")

    # ── gasto estimado: o app de treino calcula (feitos[].g); a configuração do gasto é só do Rogério ──
    await nutri.put("/api/treino-app/config/rc_app_gasto", json={"valor": '{"fator": 1.1}'})
    pid, c = alunos[1]
    est = (await c.get("/api/treino-app/estado")).json()
    ok("rc_app_gasto" not in est["config"] and "rc_app_gasto" in (await nutri.get("/api/treino-app/estado")).json()["config"],
       "ajuste do gasto estimado só o Rogério vê")
    await c.put(f"/api/treino-app/alunos/{est['alunos'][0]['id']}", json={"patch": {"feitos": [{"d": hoje.isoformat(), "t": 0, "f": "A", "g": 400, "dur": 60}]}, "remover": []})
    ok((await db.treino_app_alunos.find_one({"paciente_id": pid}))["doc"]["feitos"][0]["g"] == 400, "gasto do treino (≈ 400 kcal) gravado pelo app de treino")
    print(f"\n{len(OK)} verificações passaram")


asyncio.get_event_loop().run_until_complete(main())
