"""Migra os alunos e os treinos do FitMaster para o RCTEAM (um app só).

Uso (na pasta backend, com o .env do RCTEAM carregado):

    # 1) simulação: lê tudo, não grava nada, imprime o relatório
    python scripts/migrar_fitmaster.py --origem "mongodb+srv://...fitmaster..." --uploads ../../fitmaster/backend/uploads

    # 2) de verdade
    python scripts/migrar_fitmaster.py --origem "..." --uploads ... --gravar

O que entra (formato do app de treino do Rogério, public/treino-app):
- alunos (role=student) → pacientes + login do app (a senha é a mesma: os dois usam bcrypt) + o aluno no app de treino
  (`treino_app_alunos`, preenchido pelo cadastro). E-mail que já é paciente: não duplica, só liga o treino no CRM.
- cargas registradas (progress) → `cargas` do aluno no app de treino ({exercício: [{d, s: [{k, r}]}]}): a carga sugerida e a
  evolução do app partem daí.
- vídeos próprios dos exercícios (exercise_library / exercise_videos, pasta uploads) → vídeos do app de treino (GridFS).
  Exercícios próprios do personal → "Exercícios seus" do app de treino (rc_app_exercicios).
- fichas (workouts), treinos concluídos (workout_sessions), avaliações físicas, fotos de evolução, relatos e feedbacks
  semanais → "Histórico do FitMaster" (`fitmaster_historico`), só leitura na aba Treino da ficha. A rotina nova é montada no
  app de treino (montagem automática): o formato da ficha antiga não tem as regras do Rogério (divisão das séries, fases...).

O que NÃO entra (o relatório conta): pagamentos, chat e notificações. Rodar de novo é seguro: tudo guarda
`origem_fitmaster_id` e é pulado.
"""
import argparse
import asyncio
import os
import secrets
import sys
import uuid
import json
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
if hasattr(sys.stdout, "reconfigure"):  # terminal do Windows (cp1252) não imprime "→"
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from dotenv import load_dotenv  # noqa: E402
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorGridFSBucket  # noqa: E402

import crm  # noqa: E402
from treino import nome_exercicio  # noqa: E402
from treino_app import doc_inicial, id_do_paciente  # noqa: E402

load_dotenv(Path(__file__).resolve().parent.parent / ".env")
AGORA = datetime.now(timezone.utc).isoformat()
SEXO = {"m": "M", "masculino": "M", "male": "M", "f": "F", "feminino": "F", "female": "F"}
CATEGORIAS_OK = {"ABDÔMEN", "AERÓBIO", "ALONGAMENTO", "ANTEBRAÇO", "BÍCEPS", "DORSAL", "ELÁSTICOS E FAIXAS", "FUNCIONAL", "GLÚTEOS",
                 "INFERIORES", "MAT PILATES", "MOBILIDADE", "OMBRO", "PARA FAZER EM CASA", "PEITORAL", "TRÍCEPS"}


def arquivo_local(uploads: Path, url: str):
    """'/uploads/x.pdf' ou '/api/uploads/x.pdf' → caminho na pasta uploads (se existir)."""
    if not uploads or not url:
        return None
    nome = str(url).split("?")[0].rstrip("/").split("/")[-1]
    p = uploads / nome
    return p if p.is_file() else None


async def main(a):
    origem = AsyncIOMotorClient(a.origem)[a.origem_db]
    destino = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    bucket = AsyncIOMotorGridFSBucket(destino, bucket_name="treino_arquivos")
    uploads = Path(a.uploads).resolve() if a.uploads else None
    gravar = a.gravar
    rel = Counter()
    avisos = []

    nutri = await destino.users.find_one({"email": a.nutri_email.lower()} if a.nutri_email else {"role": "nutritionist"},
                                         {"_id": 0}, sort=[("created_at", 1)])
    if not nutri or nutri.get("role") != "nutritionist":
        sys.exit("Conta do nutricionista não encontrada no RCTEAM (use --nutri-email).")
    nid = nutri["id"]
    print(f"{'GRAVANDO' if gravar else 'SIMULAÇÃO (nada é gravado)'} · destino {os.environ['DB_NAME']} · nutricionista {nutri['email']}\n")

    async def guardar(caminho: Path, tipo: str):
        if not gravar:
            return "simulado"
        return str(await bucket.upload_from_stream(caminho.name, caminho.read_bytes(),
                                                    metadata={"content_type": tipo, "nutricionista_id": nid, "criado_em": AGORA, "origem": "fitmaster"}))

    filtro_personal = {"role": "personal"}
    if a.personal_email:
        filtro_personal["email"] = {"$regex": f"^{a.personal_email}$", "$options": "i"}
    personais = [p["id"] async for p in origem.users.find(filtro_personal, {"_id": 0, "id": 1})]
    if not personais:
        sys.exit("Nenhum personal encontrado no FitMaster.")

    # ── vídeos dos exercícios → app de treino (um por exercício, pelo nome) e exercícios próprios do personal ──
    async def video_do_app(nome_ex: str, url: str, origem_id: str):
        if await destino.treino_app_videos.find_one({"nutricionista_id": nid, "nome": nome_ex}, {"_id": 1}):
            rel["videos_ja_no_app"] += 1
            return
        arq = arquivo_local(uploads, url)
        if not arq:
            avisos.append(f"vídeo não achado na pasta uploads: {url} ({nome_ex})")
            return
        tipo = "video/mp4" if arq.suffix.lower() == ".mp4" else "video/webm" if arq.suffix.lower() == ".webm" else "video/quicktime"
        vid = await guardar(arq, tipo)
        rel["videos_copiados"] += 1
        if gravar:
            await destino.treino_app_videos.update_one({"nutricionista_id": nid, "nome": nome_ex}, {"$set": {
                "video_id": vid, "capa_id": None, "origem_fitmaster_id": origem_id, "atualizado_em": AGORA}}, upsert=True)

    meus = []
    async for e in origem.exercise_library.find({"personal_id": {"$in": personais}}, {"_id": 0}):
        nome_ex = nome_exercicio(e.get("name"))
        if nome_ex and not e.get("is_system"):
            meus.append(nome_ex)
        if e.get("mp4_video_url"):
            await video_do_app(nome_ex, e["mp4_video_url"], e.get("id"))
    async for v in origem.exercise_videos.find({"personal_id": {"$in": personais}}, {"_id": 0}):
        await video_do_app(nome_exercicio(v.get("exercise_name")), v.get("video_url"), v.get("id"))
    if meus:
        atual = await destino.treino_app_config.find_one({"nutricionista_id": nid, "chave": "rc_app_exercicios"}, {"_id": 0, "valor": 1})
        lista = json.loads((atual or {}).get("valor") or "[]")
        novos = [n for n in meus if n not in lista]
        if novos and gravar:
            await destino.treino_app_config.update_one({"nutricionista_id": nid, "chave": "rc_app_exercicios"},
                                                       {"$set": {"valor": json.dumps(lista + novos, ensure_ascii=False), "atualizado_em": AGORA}}, upsert=True)
        rel["exercicios_proprios"] += len(novos)

    async for s in origem.users.find({"role": "student", "personal_id": {"$in": personais}}, {"_id": 0}):
        email = (s.get("email") or "").lower().strip()
        nome = s.get("name") or email
        p = await destino.patients.find_one({"origem_fitmaster_id": s["id"]}, {"_id": 0}) or \
            (await destino.patients.find_one({"nutricionista_id": nid, "email": email}, {"_id": 0}) if email else None)
        if p:
            mods = crm.modulos_de(p)
            if "treino" not in mods:
                novos = crm.modulos_por_acesso("dieta" in mods, True)
                if gravar:
                    await destino.patients.update_one({"id": p["id"]}, {"$set": {"servico.modulos": novos, "origem_fitmaster_id": s["id"]}})
                rel["pacientes_existentes_treino_ligado"] += 1
                print(f"  · {nome}: já era paciente → treino ligado ({'dieta + treino' if 'dieta' in mods else 'só treino'})")
            else:
                rel["pacientes_existentes"] += 1
            pid = p["id"]
        else:
            pid = str(uuid.uuid4())
            ativo = s.get("is_active", True) is not False
            doc = {"id": pid, "nutricionista_id": nid, "lead_token": secrets.token_urlsafe(16), "nome": nome, "email": email or None,
                   "telefone": s.get("phone") or "", "data_nascimento": s.get("birth_date"), "sexo": SEXO.get(str(s.get("gender") or "").lower()),
                   "objetivo": s.get("objective"), "observacoes_fitmaster": "\n".join(x for x in (
                       f"Restrições: {s['medical_restrictions']}" if s.get("medical_restrictions") else "",
                       f"Contato de emergência: {s['emergency_contact']}" if s.get("emergency_contact") else "",
                       f"Endereço: {s['address']}" if s.get("address") else "", s.get("notes") or "") if x) or None,
                   "status_funil": "EM_ACOMPANHAMENTO" if ativo else "INATIVO", "origem": "fitmaster", "origem_fitmaster_id": s["id"],
                   "servico": {"tipo": "treino", "plano_nome": crm.SERVICOS["treino"]["plano"], "pago": False, "dia_feedback": None,
                               "meta_treinos": None, "atualizado_em": AGORA},
                   "created_at": s.get("created_at") or AGORA, "updated_at": AGORA}
            if gravar:
                await destino.patients.insert_one(doc)
            rel["pacientes_novos"] += 1
            print(f"  + {nome}: paciente novo (Consultoria Training{'' if ativo else ', inativo'})")
        # login do app (mesma senha)
        conta = await destino.users.find_one({"email": email}, {"_id": 0, "id": 1, "role": 1, "patient_id": 1}) if email else None
        if conta and (conta.get("role") != "patient" or conta.get("patient_id") != pid):
            avisos.append(f"{nome}: o e-mail {email} já é de outra conta no RCTEAM; login não criado")
        elif not conta and email and s.get("password", "").startswith("$2"):
            uid = str(uuid.uuid4())
            if gravar:
                await destino.users.insert_one({"id": uid, "email": email, "name": nome, "password_hash": s["password"], "role": "patient",
                                                "patient_id": pid, "nutricionista_id": nid, "created_at": AGORA, "origem": "fitmaster"})
                await destino.patients.update_one({"id": pid}, {"$set": {"user_id": uid, "has_account": True}})
            rel["logins_criados"] += 1

        # aluno no app de treino: cadastro + cargas registradas
        p_atual = await destino.patients.find_one({"id": pid}, {"_id": 0}) or {"id": pid, "nome": nome, "telefone": s.get("phone"),
                                                                                "sexo": SEXO.get(str(s.get("gender") or "").lower()),
                                                                                "data_nascimento": s.get("birth_date"), "objetivo": s.get("objective"),
                                                                                "servico": {"tipo": "treino"}}
        cargas = {}
        async for g in origem.progress.find({"student_id": s["id"]}, {"_id": 0}).sort("logged_at", 1):
            data = str(g.get("logged_at") or "")[:10]
            series = [{"k": float(x.get("weight") or 0), "r": int(x.get("reps") or 0)} for x in g.get("sets_completed") or []]
            series = [x for x in series if x["k"] > 0 or x["r"] > 0]
            if not data or not series:
                continue
            lista = cargas.setdefault(nome_exercicio(g.get("exercise_name")), [])
            lista[:] = [x for x in lista if x["d"] != data] + [{"d": data, "s": series}]  # o último registro do dia vale
        x_app = await destino.treino_app_alunos.find_one({"paciente_id": pid}, {"_id": 0})
        if x_app:
            juntas = dict((x_app.get("doc") or {}).get("cargas") or {})
            for ex, regs in cargas.items():
                ja = {r["d"] for r in juntas.get(ex) or []}
                juntas[ex] = sorted((juntas.get(ex) or []) + [r for r in regs if r["d"] not in ja], key=lambda r: r["d"])
            if gravar and cargas:
                await destino.treino_app_alunos.update_one({"paciente_id": pid}, {"$set": {"doc.cargas": juntas, "atualizado_em": AGORA}})
            rel["alunos_no_app_ja_existiam"] += 1
        else:
            d_app = {**doc_inicial(p_atual, datetime.now(timezone.utc).date()), "cargas": cargas}
            if gravar:
                await destino.treino_app_alunos.insert_one({"id": id_do_paciente(pid), "nutricionista_id": nid, "paciente_id": pid, "doc": d_app,
                                                            "criado_em": AGORA, "atualizado_em": AGORA, "excluido": False, "origem": "fitmaster"})
            rel["alunos_no_app_de_treino"] += 1
        rel["exercicios_com_cargas"] += len(cargas)

        # histórico só leitura: avaliações, fotos de evolução, relatos e feedbacks semanais
        for col, tipo, campo_data in (("workouts", "ficha", "created_at"), ("workout_sessions", "sessao", "completed_at"),
                                      ("assessments", "avaliacao", "date"), ("evolution_photos", "foto", "date"),
                                      ("relatos_semanais", "relato", "week_start"), ("feedback_submissions", "feedback", "reference_date")):
            async for x in origem[col].find({"student_id": s["id"]}, {"_id": 0}):
                if await destino.fitmaster_historico.find_one({"origem_fitmaster_id": x.get("id")}, {"_id": 1}):
                    continue
                fotos = []
                candidatas = [("foto", x.get("photo_url")), ("aerobico", x.get("aerobic_pdf_url")), ("frente", x.get("foto_frente_url")), ("lado", x.get("foto_lateral_url")),
                              ("costas", x.get("foto_costas_url"))] + [(k, v) for k, v in (x.get("photos") or {}).items()]
                for rotulo, url in candidatas:
                    if not url:
                        continue
                    arq = arquivo_local(uploads, url)
                    if arq:
                        tipo_img = {".png": "image/png", ".pdf": "application/pdf"}.get(arq.suffix.lower(), "image/jpeg")
                        fotos.append({"rotulo": rotulo, "arquivo_id": await guardar(arq, tipo_img)})
                        rel["fotos_copiadas"] += 1
                    else:
                        avisos.append(f"{nome}: foto não achada na pasta uploads ({url})")
                dados = {k: v for k, v in x.items() if k not in ("id", "student_id", "personal_id", "photo_url", "photos", "foto_frente_url", "aerobic_pdf_url", "workout_id",
                                                                 "foto_lateral_url", "foto_costas_url") and v not in (None, "", [], {})}
                doc = {"id": str(uuid.uuid4()), "paciente_id": pid, "tipo": tipo, "data": str(x.get(campo_data) or x.get("created_at") or "")[:10],
                       "dados": dados, "fotos": fotos, "origem_fitmaster_id": x.get("id"), "importado_em": AGORA}
                if gravar:
                    await destino.fitmaster_historico.insert_one(doc)
                rel[f"historico_{tipo}"] += 1

    # ── o que fica de fora (para decidir) ──
    alunos = [x["id"] async for x in origem.users.find({"role": "student", "personal_id": {"$in": personais}}, {"_id": 0, "id": 1})]
    for col in ("payments", "checkins"):
        n = await origem[col].count_documents({"student_id": {"$in": alunos}})
        if n:
            rel[f"nao_migrado_{col}"] = n
    n = await origem.messages.count_documents({"$or": [{"sender_id": {"$in": alunos}}, {"receiver_id": {"$in": alunos}}]})
    if n:
        rel["nao_migrado_messages"] = n

    print("\nRelatório")
    for k, v in sorted(rel.items()):
        print(f"  {k:<40} {v}")
    if avisos:
        print("\nAtenção")
        for x in avisos:
            print("  !", x)
    if not gravar:
        print("\nNada foi gravado. Confira e rode de novo com --gravar.")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--origem", default=os.environ.get("FITMASTER_MONGO_URL"), help="URL do Mongo do FitMaster (ou FITMASTER_MONGO_URL)")
    ap.add_argument("--origem-db", default=os.environ.get("FITMASTER_DB_NAME", "fitmaster"))
    ap.add_argument("--uploads", help="pasta backend/uploads do FitMaster (vídeos e PDFs)")
    ap.add_argument("--nutri-email", help="conta do Rogério no RCTEAM (padrão: a primeira conta de nutricionista)")
    ap.add_argument("--personal-email", help="migrar só os alunos deste personal do FitMaster")
    ap.add_argument("--gravar", action="store_true", help="grava de verdade (sem isto é só simulação)")
    args = ap.parse_args()
    if not args.origem:
        sys.exit("Informe --origem (ou FITMASTER_MONGO_URL).")
    asyncio.run(main(args))
