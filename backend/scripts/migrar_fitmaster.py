"""Migra os alunos e os treinos do FitMaster para o RCTEAM (um app só).

Uso (na pasta backend, com o .env do RCTEAM carregado):

    # 1) simulação: lê tudo, não grava nada, imprime o relatório
    python scripts/migrar_fitmaster.py --origem "mongodb+srv://...fitmaster..." --uploads ../../fitmaster/backend/uploads

    # 2) de verdade
    python scripts/migrar_fitmaster.py --origem "..." --uploads ... --gravar

O que entra:
- alunos (role=student) → pacientes + login do app. A senha é a mesma (os dois usam bcrypt).
  E-mail que já é paciente do RCTEAM: não duplica, só liga o treino no CRM (vira dieta + treino).
- treinos (workouts) → fichas: o mais novo não arquivado = ativa; os outros = arquivadas. Rotina vira nome/objetivo/nível/datas.
- PDF de aeróbico e vídeos MP4 dos exercícios (pasta uploads) → GridFS.
- séries registradas (progress) → treino_series; treinos concluídos (workout_sessions) → treino_sessoes.
- exercícios próprios do personal (exercise_library e exercise_videos) → biblioteca do Rogério.

- avaliações físicas, fotos de evolução, relatos e feedbacks semanais → "Histórico do FitMaster" (coleção `fitmaster_historico`),
  só leitura na aba Treino da ficha (as fotos vão para o GridFS). Não entram nas avaliações do RCTEAM, que têm outro formato.

O que NÃO entra (o relatório conta): pagamentos, chat e notificações. Rodar de novo é seguro: tudo guarda
`origem_fitmaster_id` e é pulado.
"""
import argparse
import asyncio
import os
import secrets
import sys
import uuid
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
if hasattr(sys.stdout, "reconfigure"):  # terminal do Windows (cp1252) não imprime "→"
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from dotenv import load_dotenv  # noqa: E402
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorGridFSBucket  # noqa: E402

import crm  # noqa: E402
from treino import descanso_segundos, nome_exercicio, sem_acento, youtube_embed  # noqa: E402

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

    # ── biblioteca: exercícios próprios do personal e vídeos enviados ──
    async for e in origem.exercise_library.find({"personal_id": {"$in": personais}}, {"_id": 0}):
        if await destino.treino_exercicios.find_one({"origem_fitmaster_id": e["id"]}, {"_id": 1}):
            rel["exercicios_ja_migrados"] += 1
            continue
        chave = sem_acento(e.get("name"))
        if await destino.treino_exercicios.find_one({"chave": chave, "nutricionista_id": nid}, {"_id": 1}):
            rel["exercicios_mesmo_nome_pulados"] += 1
            continue
        vid = None
        if e.get("mp4_video_url"):
            arq = arquivo_local(uploads, e["mp4_video_url"])
            if arq:
                vid = await guardar(arq, "video/mp4" if arq.suffix.lower() == ".mp4" else "video/webm" if arq.suffix.lower() == ".webm" else "video/quicktime")
                rel["videos_copiados"] += 1
            else:
                avisos.append(f"vídeo não achado na pasta uploads: {e['mp4_video_url']} ({e.get('name')})")
        doc = {"id": str(uuid.uuid4()), "nome": nome_exercicio(e.get("name")), "chave": chave,
               "categoria": e.get("category") if e.get("category") in CATEGORIAS_OK else "FUNCIONAL",
               "grupo_muscular": ", ".join(e.get("muscles_worked") or []) or None, "descricao": e.get("description"),
               "instrucoes": e.get("instructions"), "imagem_url": e.get("image_url"), "video_url": youtube_embed(e.get("video_url")),
               "video_arquivo_id": vid, "sistema": False, "nutricionista_id": nid, "origem_fitmaster_id": e["id"],
               "criado_em": e.get("created_at") or AGORA, "atualizado_em": AGORA}
        if gravar:
            await destino.treino_exercicios.insert_one(doc)
        rel["exercicios_migrados"] += 1
    # vídeos enviados por nome de exercício (coleção exercise_videos): viram a versão do Rogério daquele exercício
    async for v in origem.exercise_videos.find({"personal_id": {"$in": personais}}, {"_id": 0}):
        chave = sem_acento(v.get("exercise_name"))
        if await destino.treino_exercicios.find_one({"chave": chave, "nutricionista_id": nid, "video_arquivo_id": {"$ne": None}}, {"_id": 1}):
            continue
        arq = arquivo_local(uploads, v.get("video_url"))
        if not arq:
            avisos.append(f"vídeo não achado na pasta uploads: {v.get('video_url')} ({v.get('exercise_name')})")
            continue
        vid = await guardar(arq, "video/mp4")
        rel["videos_copiados"] += 1
        if gravar:
            meu = await destino.treino_exercicios.find_one({"chave": chave, "nutricionista_id": nid}, {"_id": 0, "id": 1})
            if meu:
                await destino.treino_exercicios.update_one({"id": meu["id"]}, {"$set": {"video_arquivo_id": vid}})
            else:
                base = await destino.treino_exercicios.find_one({"chave": chave, "sistema": True}, {"_id": 0}) or {}
                await destino.treino_exercicios.insert_one({
                    "id": str(uuid.uuid4()), "nome": base.get("nome") or nome_exercicio(v.get("exercise_name")), "chave": chave,
                    "categoria": base.get("categoria") or "FUNCIONAL", "grupo_muscular": base.get("grupo_muscular"), "descricao": None,
                    "instrucoes": None, "imagem_url": None, "video_url": base.get("video_url"), "video_arquivo_id": vid, "sistema": False,
                    "nutricionista_id": nid, "origem_fitmaster_id": v.get("id"), "criado_em": AGORA, "atualizado_em": AGORA})

    # ── alunos ──
    rotinas = {r["id"]: r async for r in origem.routines.find({"personal_id": {"$in": personais}}, {"_id": 0})}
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

        # fichas
        workouts = await origem.workouts.find({"student_id": s["id"]}, {"_id": 0}).sort([("created_at", 1)]).to_list(500)
        ativo_id = next((w["id"] for w in sorted(workouts, key=lambda w: w.get("created_at") or "", reverse=True) if not w.get("archived")), None)
        mapa_ficha, mapa_dia, mapa_ex = {}, {}, {}
        for versao, w in enumerate(workouts, start=1):
            ja = await destino.treino_fichas.find_one({"origem_fitmaster_id": w["id"]}, {"_id": 0})
            if ja:
                mapa_ficha[w["id"]] = ja["id"]
                for d in ja["dias"]:
                    mapa_dia[(w["id"], d["nome"])] = d["id"]
                    for e in d["exercicios"]:
                        mapa_ex[(w["id"], d["nome"], sem_acento(e["nome"]))] = e["id"]
                rel["fichas_ja_migradas"] += 1
                continue
            dias = []
            for d in w.get("days") or []:
                did = str(uuid.uuid4())
                mapa_dia[(w["id"], d.get("day_name"))] = did
                exs = []
                for e in d.get("exercises") or []:
                    eid = str(uuid.uuid4())
                    mapa_ex[(w["id"], d.get("day_name"), sem_acento(e.get("name")))] = eid
                    exs.append({"id": eid, "exercicio_id": None, "nome": nome_exercicio(e.get("name")), "grupo_muscular": e.get("muscle_group") or "",
                                "series": int(e.get("sets") or 3), "reps": str(e.get("reps") or "10-12"), "carga": str(e.get("weight") or ""),
                                "descanso_s": int(e.get("rest_time") or descanso_segundos("")), "metodo": "",
                                "observacao": " · ".join(x for x in (e.get("notes"), e.get("description")) if x),
                                "video_url": youtube_embed(e.get("video_url"))})
                dias.append({"id": did, "nome": d.get("day_name") or f"Treino {len(dias) + 1}", "exercicios": exs})
            rot = rotinas.get(w.get("routine_id")) or {}
            pdf = None
            if w.get("aerobic_pdf_url"):
                arq = arquivo_local(uploads, w["aerobic_pdf_url"])
                if arq:
                    pdf = {"arquivo_id": await guardar(arq, "application/pdf"), "nome": arq.name}
                    rel["pdfs_aerobico_copiados"] += 1
                else:
                    avisos.append(f"{nome}: PDF de aeróbico não achado ({w['aerobic_pdf_url']})")
            fid = str(uuid.uuid4())
            mapa_ficha[w["id"]] = fid
            ficha = {"id": fid, "paciente_id": pid, "nutricionista_id": nid, "nome": rot.get("name") or w.get("name") or "Treino",
                     "objetivo": rot.get("objective"), "nivel": rot.get("level"), "inicio": rot.get("start_date"), "fim": rot.get("end_date"),
                     "observacoes": rot.get("notes"), "aerobico": None, "dias": dias,
                     "status": "ativa" if w["id"] == ativo_id else "arquivada", "versao": versao,
                     "publicado_em": w.get("created_at") or AGORA, "aerobico_pdf": pdf, "origem": "fitmaster", "origem_fitmaster_id": w["id"],
                     "criado_em": w.get("created_at") or AGORA, "atualizado_em": w.get("updated_at") or AGORA}
            if gravar:
                await destino.treino_fichas.insert_one(ficha)
            rel["fichas_migradas"] += 1

        # séries (o último registro do dia vale, como no app novo)
        por_chave = {}
        async for g in origem.progress.find({"student_id": s["id"]}, {"_id": 0}).sort("logged_at", 1):
            w_id = g.get("workout_id")
            data = str(g.get("logged_at") or "")[:10]
            if w_id not in mapa_ficha or not data:
                rel["series_sem_ficha"] += 1
                continue
            dia_nome = g.get("day_name")
            ex_id = mapa_ex.get((w_id, dia_nome, sem_acento(g.get("exercise_name"))))
            if not ex_id:  # registro sem dia: procura o exercício em qualquer dia da ficha
                ex_id = next((v for (ww, dn, ch), v in mapa_ex.items() if ww == w_id and ch == sem_acento(g.get("exercise_name"))), None)
                dia_nome = next((dn for (ww, dn, ch), v in mapa_ex.items() if v == ex_id), dia_nome)
            series = [{"carga": float(x.get("weight") or 0), "reps": int(x.get("reps") or 0)} for x in g.get("sets_completed") or []]
            series = [x for x in series if x["carga"] > 0 or x["reps"] > 0]
            if not series:
                continue
            chave = (mapa_ficha[w_id], ex_id or sem_acento(g.get("exercise_name")), data)
            por_chave[chave] = {"paciente_id": pid, "ficha_id": mapa_ficha[w_id], "exercicio_id": ex_id, "data": data,
                                "dia_id": mapa_dia.get((w_id, dia_nome)), "dia_nome": dia_nome, "exercicio_nome": nome_exercicio(g.get("exercise_name")),
                                "exercicio_chave": sem_acento(g.get("exercise_name")), "series": series, "dificuldade": g.get("difficulty"),
                                "registrado_em": g.get("logged_at"), "origem_fitmaster_id": g.get("id")}
        for doc in por_chave.values():
            if await destino.treino_series.find_one({"origem_fitmaster_id": doc["origem_fitmaster_id"]}, {"_id": 1}):
                continue
            if gravar:
                await destino.treino_series.update_one({k: doc[k] for k in ("paciente_id", "ficha_id", "exercicio_chave", "data")},
                                                       {"$set": doc, "$setOnInsert": {"id": str(uuid.uuid4())}}, upsert=True)
            rel["series_migradas"] += 1

        async for ss in origem.workout_sessions.find({"student_id": s["id"]}, {"_id": 0}):
            if ss.get("workout_id") not in mapa_ficha or await destino.treino_sessoes.find_one({"origem_fitmaster_id": ss["id"]}, {"_id": 1}):
                continue
            data = str(ss.get("completed_at") or "")[:10]
            doc = {"id": str(uuid.uuid4()), "paciente_id": pid, "ficha_id": mapa_ficha[ss["workout_id"]],
                   "dia_id": mapa_dia.get((ss["workout_id"], ss.get("day_name"))), "dia_nome": ss.get("day_name"), "data": data,
                   "esforco": ss.get("effort_score"), "recuperacao": ss.get("recovery_score"),
                   "observacao": " · ".join(x for x in (ss.get("notes"), ss.get("feedback")) if x) or None,
                   "volume_kg": float(ss.get("total_volume_kg") or 0), "reps": int(ss.get("total_reps") or 0), "series": int(ss.get("total_sets") or 0),
                   "exercicios": int(ss.get("exercises_completed") or 0), "total_exercicios": None, "concluido_em": ss.get("completed_at"),
                   "origem_fitmaster_id": ss["id"]}
            if gravar:
                await destino.treino_sessoes.insert_one(doc)
            rel["treinos_concluidos_migrados"] += 1

        # histórico só leitura: avaliações, fotos de evolução, relatos e feedbacks semanais
        for col, tipo, campo_data in (("assessments", "avaliacao", "date"), ("evolution_photos", "foto", "date"),
                                      ("relatos_semanais", "relato", "week_start"), ("feedback_submissions", "feedback", "reference_date")):
            async for x in origem[col].find({"student_id": s["id"]}, {"_id": 0}):
                if await destino.fitmaster_historico.find_one({"origem_fitmaster_id": x.get("id")}, {"_id": 1}):
                    continue
                fotos = []
                candidatas = [("foto", x.get("photo_url")), ("frente", x.get("foto_frente_url")), ("lado", x.get("foto_lateral_url")),
                              ("costas", x.get("foto_costas_url"))] + [(k, v) for k, v in (x.get("photos") or {}).items()]
                for rotulo, url in candidatas:
                    if not url:
                        continue
                    arq = arquivo_local(uploads, url)
                    if arq:
                        tipo_img = "image/png" if arq.suffix.lower() == ".png" else "image/jpeg"
                        fotos.append({"rotulo": rotulo, "arquivo_id": await guardar(arq, tipo_img)})
                        rel["fotos_copiadas"] += 1
                    else:
                        avisos.append(f"{nome}: foto não achada na pasta uploads ({url})")
                dados = {k: v for k, v in x.items() if k not in ("id", "student_id", "personal_id", "photo_url", "photos", "foto_frente_url",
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
