"""Treino no RCTEAM: o que fica em volta do app de treino do Rogério (treino_app.py + public/treino-app).

O treino em si (rotina, montagem, fases, aeróbio, cargas, treinos feitos, relatórios) é o protótipo aprovado do Rogério.
Aqui ficam as partes do RCTEAM ligadas a ele:
- arquivos no GridFS (`treino_arquivos`) com link assinado (`?t=`), porque <video> e <a download> não mandam o token;
  usado pelos vídeos dos exercícios do app de treino e pelos vídeos de execução;
- horário do treino (lembrete no celular e linha do dia no Hoje);
- vídeo de execução: o aluno manda uma série, o Rogério comenta (vira aviso no app);
- ranking do mês (opcional, cada aluno escolhe participar) e o histórico importado do FitMaster (só leitura).
Os treinos feitos vêm sempre do app de treino (`h.datas_app`, `h.registros_app`).

Coleções: treino_videos, fitmaster_historico (+ GridFS treino_arquivos).
"""
import re
import unicodedata
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any, List, Optional

import jwt
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import Response, StreamingResponse
from motor.motor_asyncio import AsyncIOMotorGridFSBucket
from pydantic import BaseModel, Field

VIDEO_TIPOS = {"video/mp4", "video/webm", "video/quicktime"}
VIDEO_MAX = 60 * 1024 * 1024   # vídeo de execução: uma série
LINK_HORAS = 12


# ── funções puras (testadas em tests/test_treino.py) ─────────────────────────

def sem_acento(texto: Any) -> str:
    t = unicodedata.normalize("NFKD", str(texto or "").strip().lower())
    t = "".join(ch for ch in t if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", t)).strip()


def youtube_embed(url: Optional[str]) -> Optional[str]:
    """Qualquer link do YouTube (watch, youtu.be, shorts, embed) → link de embed. Outros links passam como estão."""
    if not url or not str(url).strip():
        return None
    url = str(url).strip()
    m = re.search(r"(?:youtube\.com/(?:watch\?(?:.*&)?v=|embed/|shorts/)|youtu\.be/)([\w-]{6,})", url)
    return f"https://www.youtube.com/embed/{m.group(1)}" if m else url


def nome_exercicio(nome: str) -> str:
    """'tríceps pulley' → 'Tríceps pulley' (só a primeira letra)."""
    nome = re.sub(r"\s+", " ", str(nome or "").strip())
    return nome[:1].upper() + nome[1:]




class RankingConfigIn(BaseModel):
    ativo: bool


class ParticiparIn(BaseModel):
    participar: bool


def pontos_ranking(treinos_mes: int, sequencia: int, conquistas: int) -> int:
    """Pontuação do FitMaster adaptada ao mês: treinos × 10 + dias seguidos × 5 + conquistas × 20."""
    return treinos_mes * 10 + sequencia * 5 + conquistas * 20


def nome_ranking(nome: Optional[str]) -> str:
    """'Maria Souza Lima' → 'Maria L.' (nunca o nome completo no ranking)."""
    partes = [x for x in str(nome or "Aluno").split() if x]
    return f"{partes[0]} {partes[-1][0]}." if len(partes) > 1 else partes[0]


class RespostaVideoIn(BaseModel):
    texto: str = Field(min_length=1, max_length=2000)


class HorarioIn(BaseModel):
    hora: Optional[str] = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    dias: List[int] = Field(default_factory=lambda: [0, 1, 2, 3, 4], max_length=7)



def build_treino_router(db, require_nutritionist, require_patient, h) -> APIRouter:
    """`h`: iso, now_utc, hoje_br, paciente_do_aluno, exigir_modulo, modulos_de, jwt_secret, avisar(pid, texto, kind),
    avisar_nutri(nid, titulo, corpo, url), sequencia_de(pid, hoje), datas_app(pid) e registros_app(pid) (app de treino do Rogério)."""
    router = APIRouter()
    bucket = AsyncIOMotorGridFSBucket(db, bucket_name="treino_arquivos")

    # ── arquivos (GridFS + link assinado) ──
    def _link(arquivo_id: Optional[str]) -> Optional[str]:
        if not arquivo_id:
            return None
        t = jwt.encode({"arq": arquivo_id, "exp": datetime.now(timezone.utc) + timedelta(hours=LINK_HORAS)}, h.jwt_secret, algorithm="HS256")
        return f"/api/treino/arquivos/{arquivo_id}?t={t}"

    async def _guardar(conteudo, nome: str, tipo: str, dono: str) -> str:
        """`conteudo`: bytes ou arquivo aberto (o vídeo vai em pedaços, sem carregar tudo na memória)."""
        oid = await bucket.upload_from_stream(nome, conteudo, metadata={"content_type": tipo, "nutricionista_id": dono, "criado_em": h.iso(h.now_utc())})
        return str(oid)

    async def _apagar(arquivo_id: Optional[str]):
        if not arquivo_id:
            return
        try:
            await bucket.delete(ObjectId(arquivo_id))
        except Exception:  # já apagado
            pass
    # o app de treino do Rogério (treino_app.py) usa o mesmo armazenamento e os mesmos links assinados
    router.link, router.guardar, router.apagar = _link, _guardar, _apagar

    @router.get("/treino/arquivos/{arquivo_id}")
    async def baixar_arquivo(arquivo_id: str, request: Request, t: str = Query(...)):
        try:
            if jwt.decode(t, h.jwt_secret, algorithms=["HS256"]).get("arq") != arquivo_id:
                raise HTTPException(403, "Link inválido")
            g = await bucket.open_download_stream(ObjectId(arquivo_id))
        except (jwt.InvalidTokenError, InvalidId):
            raise HTTPException(403, "Link inválido ou vencido. Abra o treino de novo.")
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(404, "Arquivo não encontrado")
        tipo = (g.metadata or {}).get("content_type") or "application/octet-stream"
        total = g.length
        inicio, fim = 0, total - 1
        faixa = request.headers.get("range")
        m = re.match(r"bytes=(\d*)-(\d*)", faixa or "")
        if m and (m.group(1) or m.group(2)):
            if m.group(1):
                inicio = int(m.group(1))
                fim = min(int(m.group(2)), total - 1) if m.group(2) else total - 1
            else:
                inicio = max(0, total - int(m.group(2)))
            if inicio > fim or inicio >= total:
                return Response(status_code=416, headers={"Content-Range": f"bytes */{total}"})
        g.seek(inicio)
        tamanho = fim - inicio + 1

        async def corpo():
            falta = tamanho
            while falta > 0:
                bloco = await g.read(min(falta, 1024 * 1024))
                if not bloco:
                    break
                falta -= len(bloco)
                yield bloco

        cab = {"Accept-Ranges": "bytes", "Content-Length": str(tamanho), "Cache-Control": "private, max-age=3600",
               "Content-Disposition": f'inline; filename="{g.filename or "arquivo"}"'}
        if m and (m.group(1) or m.group(2)):
            cab["Content-Range"] = f"bytes {inicio}-{fim}/{total}"
            return StreamingResponse(corpo(), status_code=206, media_type=tipo, headers=cab)
        return StreamingResponse(corpo(), media_type=tipo, headers=cab)

    # ── biblioteca de exercícios ──
    # ── lado do Rogério ──
    async def _paciente(pid: str, user: dict) -> dict:
        p = await db.patients.find_one({"id": pid, "nutricionista_id": user["id"]}, {"_id": 0, "id": 1, "nome": 1, "servico": 1, "assinatura": 1,
                                                                                      "user_id": 1, "has_account": 1, "email": 1, "status_funil": 1})
        if not p:
            raise HTTPException(404, "Paciente não encontrado")
        return p

    @router.get("/patients/{pid}/treino")
    async def treino_do_paciente(pid: str, user=Depends(require_nutritionist)):
        """Ficha › Treino: acesso no CRM e login do app (a rotina fica no app de treino)."""
        p = await _paciente(pid, user)
        mods = h.modulos_de(p)
        return {"acesso_treino": "treino" in mods, "acesso_dieta": "dieta" in mods,
                "tem_conta": bool(p.get("has_account") or p.get("user_id")), "email": p.get("email")}

    def _video_publico(v: dict) -> dict:
        return {**{k: x for k, x in v.items() if k != "_id"}, "video": _link(v.get("arquivo_id"))}

    @router.get("/patients/{pid}/treino/videos")
    async def videos_do_paciente(pid: str, user=Depends(require_nutritionist)):
        await _paciente(pid, user)
        return [_video_publico(v) async for v in db.treino_videos.find({"paciente_id": pid}, {"_id": 0}).sort("enviado_em", -1).limit(50)]

    @router.post("/patients/{pid}/treino/videos/{vid}/responder")
    async def responder_video(pid: str, vid: str, payload: RespostaVideoIn, user=Depends(require_nutritionist)):
        await _paciente(pid, user)
        v = await db.treino_videos.find_one({"id": vid, "paciente_id": pid}, {"_id": 0})
        if not v:
            raise HTTPException(404, "Vídeo não encontrado")
        await db.treino_videos.update_one({"id": vid}, {"$set": {"resposta": payload.texto.strip(), "respondido_em": h.iso(h.now_utc())}})
        await h.avisar(pid, f"O Rogério comentou sua execução do {v['exercicio_nome']}. Veja na aba Treino.", "correcao_video")
        return _video_publico(await db.treino_videos.find_one({"id": vid}, {"_id": 0}))


    @router.get("/patients/{pid}/treino/fitmaster")
    async def historico_fitmaster(pid: str, user=Depends(require_nutritionist)):
        """O que veio do FitMaster e não tem lugar no app novo: avaliações, fotos de evolução, relatos e feedbacks (só leitura)."""
        await _paciente(pid, user)
        out = {"avaliacoes": [], "fotos": [], "relatos": [], "feedbacks": [], "fichas": [], "sessoes": []}
        async for x in db.fitmaster_historico.find({"paciente_id": pid}, {"_id": 0}).sort("data", -1):
            x["fotos"] = [{"rotulo": f.get("rotulo"), "url": _link(f.get("arquivo_id"))} for f in x.get("fotos") or []]
            out.setdefault({"avaliacao": "avaliacoes", "foto": "fotos", "relato": "relatos", "feedback": "feedbacks", "ficha": "fichas",
                            "sessao": "sessoes"}.get(x["tipo"], "outros"), []).append(x)
        return {**out, "total": sum(len(v) for v in out.values())}

    @router.get("/treino/ranking/config")
    async def ranking_config(user=Depends(require_nutritionist)):
        return {"ativo": bool(user.get("treino_ranking")),
                "participantes": await db.patients.count_documents({"nutricionista_id": user["id"], "ranking_participa": True})}

    @router.put("/treino/ranking/config")
    async def ranking_salvar(payload: RankingConfigIn, user=Depends(require_nutritionist)):
        await db.users.update_one({"id": user["id"]}, {"$set": {"treino_ranking": payload.ativo}})
        return {"ativo": payload.ativo}

    # ── app do aluno ──
    # ── app do aluno ──
    async def _aluno(user: dict) -> dict:
        p = await h.paciente_do_aluno(user)
        await h.exigir_modulo(p, "treino")
        return p

    async def treinos_na_semana(pid: str, ate: date) -> int:
        """Treinos concluídos no app de treino nos 7 dias até `ate` (preenche o feedback semanal)."""
        de, ate_s = (ate - timedelta(days=7)).isoformat(), ate.isoformat()
        return len({d for d in await h.datas_app(pid) if de < d <= ate_s})
    router.treinos_na_semana = treinos_na_semana

    async def resumo_para_belmiro(pid: str, ate: date) -> dict:
        """Treinos concluídos no app de treino na semana do feedback (séries, volume, tempo e recordes) para o rascunho do Belmiro."""
        de = (ate - timedelta(days=7)).isoformat()
        doc = await h.registros_app(pid) or {}
        feitos = [{k: f.get(k) for k in ("d", "f", "s", "p", "v", "dur", "rec") if k in f} for f in doc.get("feitos") or []
                  if isinstance(f, dict) and de < str(f.get("d"))[:10] <= ate.isoformat()]
        return {"treinos_feitos": feitos, "rotina": ((doc.get("treino") or {}).get("rot") or {}).get("nome")}
    router.resumo_para_belmiro = resumo_para_belmiro

    @router.get("/patient/treino/exercicios")
    async def aluno_exercicios(user=Depends(require_patient)):
        """Exercícios da rotina atual (para escolher qual execução mandar em vídeo)."""
        p = await _aluno(user)
        doc = await h.registros_app(p["id"]) or {}
        nomes: List[str] = []
        for t in (doc.get("treino") or {}).get("t") or []:
            for e in (t or {}).get("e") or []:
                n = (e or {}).get("n")
                if n and n not in nomes:
                    nomes.append(n)
        return {"exercicios": nomes}

    @router.get("/patient/treino/videos")
    async def aluno_videos(user=Depends(require_patient)):
        p = await _aluno(user)
        return [_video_publico(v) async for v in db.treino_videos.find({"paciente_id": p["id"]}, {"_id": 0}).sort("enviado_em", -1).limit(30)]

    @router.post("/patient/treino/videos", status_code=201)
    async def aluno_enviar_video(file: UploadFile = File(...), exercicio: str = Form(..., max_length=120), comentario: Optional[str] = Form(None),
                                 user=Depends(require_patient)):
        """Correção de execução: o aluno grava a série e o Rogério comenta (o comentário volta como aviso no app)."""
        p = await _aluno(user)
        tipo = (file.content_type or "").lower()
        if tipo not in VIDEO_TIPOS:
            raise HTTPException(400, "Envie um vídeo MP4, WebM ou MOV.")
        file.file.seek(0, 2)
        tamanho = file.file.tell()
        file.file.seek(0)
        if tamanho > VIDEO_MAX:
            raise HTTPException(413, f"Vídeo grande demais (máximo {VIDEO_MAX // (1024 * 1024)} MB). Grave só uma série.")
        nid = p.get("nutricionista_id")
        arq = await _guardar(file.file, file.filename or "execucao.mp4", tipo, nid or "")
        doc = {"id": str(uuid.uuid4()), "paciente_id": p["id"], "nutricionista_id": nid, "exercicio_nome": nome_exercicio(exercicio),
               "comentario": (comentario or "").strip()[:500] or None, "arquivo_id": arq, "enviado_em": h.iso(h.now_utc()), "resposta": None, "respondido_em": None}
        await db.treino_videos.insert_one(dict(doc))
        await h.avisar_nutri(nid, "Vídeo de execução", f"{(p.get('nome') or '').split(' ')[0]} mandou a execução do {doc['exercicio_nome']}.",
                             f"/pacientes/{p['id']}")
        return _video_publico(doc)

    @router.put("/patient/treino/horario")
    async def aluno_horario(payload: HorarioIn, user=Depends(require_patient)):
        """Que horas e em que dias o aluno treina: lembrete no celular e posição do treino na linha do tempo do Hoje."""
        p = await _aluno(user)
        dias = sorted({d for d in payload.dias if 0 <= d <= 6})
        valor = {"hora": payload.hora, "dias": dias} if payload.hora else None
        await db.patients.update_one({"id": p["id"]}, {"$set": {"treino_horario": valor}})
        return {"horario": valor}

    @router.put("/patient/ranking")
    async def aluno_participar(payload: ParticiparIn, user=Depends(require_patient)):
        p = await h.paciente_do_aluno(user)
        await db.patients.update_one({"id": p["id"]}, {"$set": {"ranking_participa": payload.participar}})
        return {"participa": payload.participar}

    @router.get("/patient/ranking")
    async def aluno_ranking(user=Depends(require_patient)):
        """Ranking do mês entre os alunos que aceitaram participar (só aparece se o Rogério ligou). Nome curto: 'Maria L.'"""
        p = await h.paciente_do_aluno(user)
        nutri = await db.users.find_one({"id": p.get("nutricionista_id")}, {"_id": 0, "treino_ranking": 1}) or {}
        if not nutri.get("treino_ranking"):
            return {"ativo": False}
        if not p.get("ranking_participa"):
            return {"ativo": True, "participa": False}
        hoje = h.hoje_br()
        ini_mes = hoje.replace(day=1).isoformat()
        linhas = []
        async for x in db.patients.find({"nutricionista_id": p.get("nutricionista_id"), "ranking_participa": True}, {"_id": 0, "id": 1, "nome": 1}):
            treinos = len({d for d in await h.datas_app(x["id"]) if d >= ini_mes})
            seq = await h.sequencia_de(x["id"], hoje)
            conq = await db.conquistas.count_documents({"paciente_id": x["id"]})
            linhas.append({"nome": nome_ranking(x.get("nome")), "eu": x["id"] == p["id"], "treinos": treinos, "sequencia": seq, "conquistas": conq,
                           "pontos": pontos_ranking(treinos, seq, conq)})
        linhas.sort(key=lambda l: (-l["pontos"], l["nome"]))
        for i, l in enumerate(linhas, start=1):
            l["posicao"] = i
        eu = next((l for l in linhas if l["eu"]), None)
        return {"ativo": True, "participa": True, "mes": hoje.strftime("%Y-%m"), "top": linhas[:10], "eu": eu, "total": len(linhas),
                "regra": "Pontos do mês: treinos × 10 + dias seguidos × 5 + conquistas × 20."}

    return router

