"""Treino (integração FitMaster → RCTEAM): biblioteca de exercícios, fichas de treino por paciente, importação de
planilha, registro de séries e treinos concluídos pelo aluno.

Um app só: o aluno vê a aba Treino quando o módulo "treino" está ligado no CRM (Gold, Training ou ligado à mão).
Arquivos (vídeo do exercício, PDF do aeróbico) ficam no GridFS do próprio Mongo, porque o disco do Render é apagado a
cada deploy. Vídeo e PDF saem por link assinado (`?t=`), porque <video> e <a download> não mandam o token.

Coleções: treino_exercicios, treino_fichas, treino_series, treino_sessoes, treino_recordes, treino_videos, fitmaster_historico
(+ GridFS treino_arquivos).
"""
import re
import unicodedata
import uuid
from datetime import date, datetime, timedelta, timezone
from io import BytesIO
from typing import Any, Dict, List, Optional

import jwt
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import Response, StreamingResponse
from motor.motor_asyncio import AsyncIOMotorGridFSBucket
from pydantic import BaseModel, Field

CATEGORIAS = [
    "ABDÔMEN", "AERÓBIO", "ALONGAMENTO", "ANTEBRAÇO", "BÍCEPS", "DORSAL", "ELÁSTICOS E FAIXAS", "FUNCIONAL", "GLÚTEOS",
    "INFERIORES", "MAT PILATES", "MOBILIDADE", "OMBRO", "PARA FAZER EM CASA", "PEITORAL", "TRÍCEPS",
]
NIVEIS = ["Iniciante", "Intermediário", "Avançado"]
METODOS = ["Tradicional", "Bi-set", "Tri-set", "Drop-set", "Rest-pause", "Pirâmide", "Cluster", "FST-7", "Isometria", "Circuito"]

# Exercícios do sistema (os 41 do FitMaster), com o vídeo do YouTube quando havia.
_YT = {
    "supino reto": "fG_03xSzT2s", "supino inclinado": "jPLdzuHckI8", "supino inclinado com halter": "Cjh2fIMQHk0",
    "puxada frontal": "CAwf7n6Luuc", "remada curvada": "kBWAon7ItDw", "agachamento": "ultWZbUMPL8", "leg press": "IZxyjW7MPJQ",
    "rosca direta": "ykJmrZ5v0Oo", "tríceps pulley": "2-LAMcpzODU", "desenvolvimento": "qEwKCR5JCog",
    "elevação lateral": "3VcKaXpzqRo", "extensora": "YyvSfVjQeL0", "flexora": "1Tq3QdYUuHs", "stiff": "1uDiW5--rAE",
    "levantamento terra": "op9kVnSso6Q", "abdominal": "Xyd_fa5zoEU", "prancha": "ASdvN_XEl_c",
}
EXERCICIOS_SISTEMA = {
    "PEITORAL": ["supino reto", "supino inclinado", "supino declinado", "supino inclinado com halter", "crucifixo", "crossover", "flexão"],
    "DORSAL": ["puxada", "puxada frontal", "remada", "remada curvada", "remada baixa", "pulldown"],
    "OMBRO": ["desenvolvimento", "elevação lateral", "elevação frontal"],
    "BÍCEPS": ["rosca", "rosca direta", "rosca alternada", "rosca martelo", "rosca scott"],
    "TRÍCEPS": ["tríceps", "tríceps pulley", "tríceps corda", "tríceps testa", "tríceps francês"],
    "INFERIORES": ["agachamento", "leg press", "extensora", "flexora", "cadeira extensora", "cadeira flexora", "stiff",
                   "levantamento terra", "panturrilha", "gêmeos"],
    "ABDÔMEN": ["abdominal", "abdominal canivete", "abdominal com corda na polia", "prancha", "crunch"],
}

VIDEO_TIPOS = {"video/mp4", "video/webm", "video/quicktime"}
VIDEO_MAX = 60 * 1024 * 1024   # o maior vídeo do FitMaster tem 46 MB
PDF_MAX = 15 * 1024 * 1024
LINK_HORAS = 12


# ── Funções puras (testadas em tests/test_treino.py) ─────────────────────────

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


def descanso_segundos(valor: Any, padrao: int = 90) -> int:
    """'60s', '1 min', '1-2 min', '90', '1,5' → segundos. Número até 10 sem unidade = minutos (como no FitMaster)."""
    t = str(valor or "").strip().lower()
    if not t or t == "nan":
        return padrao
    t = t.replace("–", "-").replace("—", "-").replace(",", ".")
    nums = [float(v) for v in re.findall(r"\d+(?:\.\d+)?", t)]
    if not nums:
        return padrao
    base = nums[0] if len(nums) == 1 else (nums[0] + nums[1]) / 2
    minutos = "min" in t or bool(re.search(r"\d\s*m\b", t)) or ("s" not in t and base <= 10)
    seg = int(round(base * 60)) if minutos else int(round(base))
    return seg if seg > 0 else padrao


def _inteiro(valor: Any, padrao: int = 3) -> int:
    try:
        n = int(float(str(valor).replace(",", ".").strip()))
        return n if n > 0 else padrao
    except (TypeError, ValueError):
        return padrao


def _limpo(valor: Any) -> str:
    if valor is None:
        return ""
    t = str(valor).strip()
    return "" if t.lower() in ("nan", "none", "nat") else t


COLUNAS = {
    "dia": ["treino", "dia", "divisao", "ficha"],
    "exercicio": ["exercicio", "exercicios", "nome"],
    "reps": ["repeticoes", "reps", "rep"],
    "grupo": ["grupo muscular", "grupo", "musculo"],
    "series": ["series", "serie", "sets"],
    "carga": ["carga aluno", "carga", "peso", "kg"],
    "descanso": ["intervalo", "descanso", "pausa"],
    "observacao": ["observacao", "observacoes", "obs"],
    "metodo": ["metodo", "tecnica"],
    "video": ["video", "link video", "link"],
    "descricao": ["descricao", "execucao"],
}


def dias_da_planilha(linhas: List[Dict[str, Any]]) -> List[dict]:
    """Linhas da planilha (dict coluna → valor) → dias da ficha. Colunas obrigatórias: TREINO, EXERCÍCIO e REPETIÇÕES.

    Mesmo formato da planilha do FitMaster (TREINO | GRUPO MUSCULAR | EXERCÍCIO | SÉRIES | REPETIÇÕES | CARGA |
    INTERVALO | MÉTODO | OBSERVAÇÃO | VÍDEO). Linhas sem dia ou sem exercício são ignoradas (espaçadores do modelo).
    """
    if not linhas:
        raise ValueError("Planilha vazia.")
    originais = list(linhas[0].keys())
    por_norm = {}
    for c in originais:
        por_norm.setdefault(sem_acento(c), c)
    col = {k: next((por_norm[a] for a in aliases if a in por_norm), None) for k, aliases in COLUNAS.items()}
    faltam = [r for k, r in (("dia", "TREINO"), ("exercicio", "EXERCÍCIO"), ("reps", "REPETIÇÕES")) if not col[k]]
    if faltam:
        raise ValueError(f"Faltam as colunas {', '.join(faltam)}. Colunas da planilha: {', '.join(map(str, originais)) or '(nenhuma)'}.")
    dias: Dict[str, List[dict]] = {}
    for row in linhas:
        v = lambda k: _limpo(row.get(col[k])) if col[k] else ""  # noqa: E731
        dia, ex = v("dia"), v("exercicio")
        if not dia or not ex:
            continue
        dias.setdefault(dia, []).append({
            "id": str(uuid.uuid4()), "nome": nome_exercicio(ex), "grupo_muscular": v("grupo"),
            "series": _inteiro(v("series"), 3) if col["series"] else 3, "reps": v("reps") or "10-12",
            "carga": v("carga"), "descanso_s": descanso_segundos(v("descanso")), "metodo": v("metodo"),
            "observacao": " · ".join(x for x in (v("observacao"), v("descricao")) if x), "video_url": youtube_embed(v("video")),
        })
    if not dias:
        raise ValueError("Nenhum exercício encontrado. Confira se TREINO e EXERCÍCIO estão preenchidos.")
    return [{"id": str(uuid.uuid4()), "nome": nome, "exercicios": exs} for nome, exs in dias.items()]


def reps_minimas(reps: Any) -> Optional[int]:
    nums = re.findall(r"\d+", str(reps or ""))
    return int(nums[0]) if nums else None


def metricas_sessao(registros: List[dict]) -> dict:
    """Séries registradas no treino → volume (kg × reps), reps, séries e exercícios feitos."""
    volume, reps, series, feitos = 0.0, 0, 0, 0
    for r in registros:
        validas = 0
        for s in r.get("series") or []:
            c = max(0.0, float(s.get("carga") or 0))
            n = max(0, int(s.get("reps") or 0))
            volume += c * n
            reps += n
            if c > 0 or n > 0:
                series += 1
                validas += 1
        feitos += 1 if validas else 0
    return {"volume_kg": round(volume, 1), "reps": reps, "series": series, "exercicios": feitos}


def sugestao_carga(historico: List[dict], reps_alvo: Any) -> Optional[dict]:
    """Sugere subir a carga (regra do FitMaster): 3 últimos registros com dificuldade até 2 (de 5) e todas as séries
    na meta de repetições → +5% (mínimo 2,5 kg). `historico` = registros do exercício, mais novo primeiro."""
    if len(historico) < 3:
        return None
    minimo = reps_minimas(reps_alvo)
    for h in historico[:3]:
        if h.get("dificuldade") is None or h["dificuldade"] > 2:
            return None
        ss = h.get("series") or []
        if not ss or (minimo is not None and any(int(s.get("reps") or 0) < minimo for s in ss)):
            return None
    atual = max((float(s.get("carga") or 0) for s in historico[0]["series"]), default=0)
    if atual <= 0:
        return None
    mais = max(2.5, round(atual * 0.05 * 2) / 2)
    return {"atual": atual, "sugerida": round(atual + mais, 1), "aumento": mais,
            "motivo": "3 treinos seguidos fáceis e com as repetições completas"}


def proximo_dia(dias: List[dict], ultima_sessao_dia_id: Optional[str]) -> Optional[str]:
    """Dia sugerido para hoje: o seguinte ao último concluído (A → B → C → A)."""
    if not dias:
        return None
    ids = [d["id"] for d in dias]
    if ultima_sessao_dia_id not in ids:
        return ids[0]
    return ids[(ids.index(ultima_sessao_dia_id) + 1) % len(ids)]


# ── Modelos ──────────────────────────────────────────────────────────────────

class ExercicioIn(BaseModel):
    nome: str = Field(min_length=2, max_length=120)
    categoria: str = "FUNCIONAL"
    grupo_muscular: Optional[str] = None
    descricao: Optional[str] = None
    instrucoes: Optional[str] = None
    video_url: Optional[str] = None
    imagem_url: Optional[str] = None
    alternativas: List[str] = Field(default_factory=list, max_length=12)  # ids da biblioteca que o aluno pode usar no lugar


class ExercicioFicha(BaseModel):
    id: Optional[str] = None
    exercicio_id: Optional[str] = None
    nome: str = Field(min_length=1, max_length=120)
    grupo_muscular: Optional[str] = ""
    series: int = Field(default=3, ge=1, le=20)
    reps: str = "10-12"
    carga: Optional[str] = ""
    descanso_s: int = Field(default=90, ge=0, le=900)
    metodo: Optional[str] = ""
    observacao: Optional[str] = ""
    video_url: Optional[str] = None


class DiaFicha(BaseModel):
    id: Optional[str] = None
    nome: str = Field(min_length=1, max_length=60)
    exercicios: List[ExercicioFicha] = []


class FichaIn(BaseModel):
    nome: str = Field(min_length=1, max_length=80)
    objetivo: Optional[str] = None
    nivel: Optional[str] = None
    inicio: Optional[str] = None
    fim: Optional[str] = None
    observacoes: Optional[str] = None
    aerobico: Optional[str] = None
    dias: List[DiaFicha] = []


class SeriesIn(BaseModel):
    ficha_id: str
    dia_id: str
    exercicio_id: str
    series: List[Dict[str, float]] = Field(default_factory=list, max_length=20)
    dificuldade: Optional[int] = Field(default=None, ge=1, le=5)
    substituto: Optional[str] = Field(default=None, max_length=120)  # aparelho ocupado: fez outro exercício no lugar


class DeloadIn(BaseModel):
    ativo: bool
    percentual: int = Field(default=60, ge=30, le=95)
    ate: Optional[str] = None
    observacao: Optional[str] = Field(default=None, max_length=300)


class RankingConfigIn(BaseModel):
    ativo: bool


class ParticiparIn(BaseModel):
    participar: bool


MET_MUSCULACAO = 5.0  # estimativa (Compendium: treino de força vigoroso ~5-6 MET)


def kcal_estimado(peso_kg: Optional[float], minutos: Optional[float]) -> Optional[int]:
    """Gasto estimado do treino (MET × peso × horas). Só referência para o Rogério; não mexe na meta da dieta."""
    if not peso_kg or not minutos or minutos < 10:
        return None
    return int(round(MET_MUSCULACAO * float(peso_kg) * min(minutos, 180) / 60))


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


class ConcluirIn(BaseModel):
    ficha_id: str
    dia_id: str
    esforco: Optional[int] = Field(default=None, ge=1, le=10)
    recuperacao: Optional[int] = Field(default=None, ge=1, le=10)
    observacao: Optional[str] = Field(default=None, max_length=1000)


def build_treino_router(db, require_nutritionist, require_patient, h) -> APIRouter:
    """`h`: iso, now_utc, hoje_br, paciente_do_aluno, exigir_modulo, modulos_de, jwt_secret, avisar(pid, texto, kind),
    avisar_nutri(nid, titulo, corpo, url), sequencia_de(pid, hoje)."""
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
    async def semear_sistema():
        """Os exercícios do sistema entram uma vez (idempotente pelo nome)."""
        agora = h.iso(h.now_utc())
        for cat, nomes in EXERCICIOS_SISTEMA.items():
            for n in nomes:
                chave = sem_acento(n)
                if await db.treino_exercicios.find_one({"chave": chave, "sistema": True}, {"_id": 1}):
                    continue
                await db.treino_exercicios.insert_one({
                    "id": str(uuid.uuid4()), "nome": nome_exercicio(n), "chave": chave, "categoria": cat, "grupo_muscular": cat.title(),
                    "descricao": None, "instrucoes": None, "imagem_url": None,
                    "video_url": f"https://www.youtube.com/embed/{_YT[n]}" if n in _YT else None, "video_arquivo_id": None,
                    "sistema": True, "nutricionista_id": None, "criado_em": agora, "atualizado_em": agora})
    router.semear_sistema = semear_sistema

    def _ex_publico(e: dict) -> dict:
        return {**{k: v for k, v in e.items() if k != "_id"}, "video_arquivo": _link(e.get("video_arquivo_id"))}

    @router.get("/treino/config")
    async def config(user=Depends(require_nutritionist)):
        return {"categorias": CATEGORIAS, "niveis": NIVEIS, "metodos": METODOS}

    @router.get("/treino/exercicios")
    async def listar_exercicios(busca: str = "", categoria: str = "", user=Depends(require_nutritionist)):
        filtro: Dict[str, Any] = {"$or": [{"sistema": True}, {"nutricionista_id": user["id"]}], "arquivado": {"$ne": True}}
        if categoria:
            filtro["categoria"] = categoria
        if busca.strip():
            filtro["chave"] = {"$regex": re.escape(sem_acento(busca))}
        itens = await db.treino_exercicios.find(filtro, {"_id": 0}).sort("chave", 1).to_list(2000)
        # próprio do nutricionista vence o do sistema com o mesmo nome
        vistos, saida = set(), []
        for e in sorted(itens, key=lambda x: (x["chave"], x.get("sistema", False))):
            if e["chave"] in vistos:
                continue
            vistos.add(e["chave"])
            saida.append(_ex_publico(e))
        return saida

    async def _exercicio(eid: str, user: dict) -> dict:
        e = await db.treino_exercicios.find_one({"id": eid, "$or": [{"sistema": True}, {"nutricionista_id": user["id"]}]}, {"_id": 0})
        if not e:
            raise HTTPException(404, "Exercício não encontrado")
        return e

    @router.post("/treino/exercicios", status_code=201)
    async def criar_exercicio(payload: ExercicioIn, user=Depends(require_nutritionist)):
        if payload.categoria not in CATEGORIAS:
            raise HTTPException(400, "Categoria inválida")
        chave = sem_acento(payload.nome)
        if await db.treino_exercicios.find_one({"chave": chave, "nutricionista_id": user["id"], "arquivado": {"$ne": True}}, {"_id": 1}):
            raise HTTPException(409, "Você já tem um exercício com esse nome.")
        agora = h.iso(h.now_utc())
        doc = {"id": str(uuid.uuid4()), **payload.model_dump(), "nome": nome_exercicio(payload.nome), "chave": chave,
               "video_url": youtube_embed(payload.video_url), "video_arquivo_id": None, "sistema": False,
               "nutricionista_id": user["id"], "criado_em": agora, "atualizado_em": agora}
        await db.treino_exercicios.insert_one(dict(doc))
        return _ex_publico(doc)

    @router.put("/treino/exercicios/{eid}")
    async def editar_exercicio(eid: str, payload: ExercicioIn, user=Depends(require_nutritionist)):
        """Editar um do sistema cria a sua versão (o do sistema fica igual para os outros)."""
        e = await _exercicio(eid, user)
        if payload.categoria not in CATEGORIAS:
            raise HTTPException(400, "Categoria inválida")
        dados = {**payload.model_dump(), "nome": nome_exercicio(payload.nome), "chave": sem_acento(payload.nome),
                 "video_url": youtube_embed(payload.video_url), "atualizado_em": h.iso(h.now_utc())}
        if e.get("sistema"):
            meu = await db.treino_exercicios.find_one({"chave": e["chave"], "nutricionista_id": user["id"]}, {"_id": 0})
            if meu:
                await db.treino_exercicios.update_one({"id": meu["id"]}, {"$set": {**dados, "arquivado": False}})
                eid = meu["id"]
            else:
                novo = {**e, **dados, "id": str(uuid.uuid4()), "sistema": False, "nutricionista_id": user["id"], "criado_em": dados["atualizado_em"]}
                await db.treino_exercicios.insert_one(novo)
                eid = novo["id"]
        else:
            await db.treino_exercicios.update_one({"id": eid}, {"$set": dados})
        return _ex_publico(await db.treino_exercicios.find_one({"id": eid}, {"_id": 0}))

    @router.delete("/treino/exercicios/{eid}")
    async def apagar_exercicio(eid: str, user=Depends(require_nutritionist)):
        e = await _exercicio(eid, user)
        if e.get("sistema"):
            raise HTTPException(400, "Exercício do sistema não pode ser apagado. Edite para criar a sua versão.")
        await _apagar(e.get("video_arquivo_id"))
        await db.treino_exercicios.delete_one({"id": eid})
        return {"ok": True}

    @router.post("/treino/exercicios/{eid}/video")
    async def enviar_video(eid: str, file: UploadFile = File(...), user=Depends(require_nutritionist)):
        e = await _exercicio(eid, user)
        if e.get("sistema"):
            raise HTTPException(400, "Edite o exercício (cria a sua versão) antes de enviar o vídeo.")
        tipo = (file.content_type or "").lower()
        if tipo not in VIDEO_TIPOS:
            raise HTTPException(400, "Envie um vídeo MP4, WebM ou MOV.")
        file.file.seek(0, 2)
        tamanho = file.file.tell()
        file.file.seek(0)
        if tamanho > VIDEO_MAX:
            raise HTTPException(413, f"Vídeo grande demais (máximo {VIDEO_MAX // (1024 * 1024)} MB).")
        novo = await _guardar(file.file, file.filename or "video.mp4", tipo, user["id"])
        await _apagar(e.get("video_arquivo_id"))
        await db.treino_exercicios.update_one({"id": eid}, {"$set": {"video_arquivo_id": novo, "atualizado_em": h.iso(h.now_utc())}})
        return _ex_publico(await db.treino_exercicios.find_one({"id": eid}, {"_id": 0}))

    @router.delete("/treino/exercicios/{eid}/video")
    async def remover_video(eid: str, user=Depends(require_nutritionist)):
        e = await _exercicio(eid, user)
        await _apagar(e.get("video_arquivo_id"))
        await db.treino_exercicios.update_one({"id": eid}, {"$set": {"video_arquivo_id": None}})
        return {"ok": True}

    # ── fichas do paciente (lado do Rogério) ──
    async def _paciente(pid: str, user: dict) -> dict:
        p = await db.patients.find_one({"id": pid, "nutricionista_id": user["id"]}, {"_id": 0, "id": 1, "nome": 1, "servico": 1, "assinatura": 1,
                                                                                      "user_id": 1, "has_account": 1, "email": 1, "status_funil": 1})
        if not p:
            raise HTTPException(404, "Paciente não encontrado")
        return p

    async def _ficha(pid: str, fid: str) -> dict:
        f = await db.treino_fichas.find_one({"id": fid, "paciente_id": pid}, {"_id": 0})
        if not f:
            raise HTTPException(404, "Ficha não encontrada")
        return f

    def _normalizar_dias(dias: List[DiaFicha]) -> List[dict]:
        saida = []
        for d in dias:
            exs = []
            for e in d.exercicios:
                x = e.model_dump()
                x["id"] = x.get("id") or str(uuid.uuid4())
                x["nome"] = nome_exercicio(x["nome"])
                x["video_url"] = youtube_embed(x.get("video_url"))
                exs.append(x)
            saida.append({"id": d.id or str(uuid.uuid4()), "nome": d.nome.strip(), "exercicios": exs})
        return saida

    async def _videos_da_biblioteca(dias: List[dict], nid: Optional[str]) -> List[dict]:
        """Exercício sem vídeo na ficha: usa o da biblioteca (o seu primeiro, depois o do sistema)."""
        chaves = {sem_acento(e["nome"]) for d in dias for e in d["exercicios"]}
        lib = {}
        async for e in db.treino_exercicios.find({"chave": {"$in": list(chaves)}, "$or": [{"sistema": True}, {"nutricionista_id": nid}],
                                                   "arquivado": {"$ne": True}}, {"_id": 0}):
            if e["chave"] not in lib or not e.get("sistema"):
                lib[e["chave"]] = e
        todos = await db.treino_exercicios.find({"$or": [{"sistema": True}, {"nutricionista_id": nid}], "arquivado": {"$ne": True}},
                                                {"_id": 0, "id": 1, "nome": 1, "chave": 1, "categoria": 1, "video_url": 1, "video_arquivo_id": 1,
                                                 "instrucoes": 1, "descricao": 1, "sistema": 1}).to_list(3000)
        por_id = {x["id"]: x for x in todos}
        unicos = {}
        for x in sorted(todos, key=lambda x: x.get("sistema", False), reverse=True):  # o próprio vence o do sistema
            unicos[x["chave"]] = x

        def _alt(x):
            return {"nome": x["nome"], "video_url": x.get("video_url"), "video_arquivo": _link(x.get("video_arquivo_id")),
                    "instrucoes": x.get("instrucoes") or x.get("descricao")}
        for d in dias:
            for e in d["exercicios"]:
                b = lib.get(sem_acento(e["nome"])) or {}
                e["video_arquivo"] = _link(b.get("video_arquivo_id"))
                e["video_url"] = e.get("video_url") or b.get("video_url")
                e["instrucoes"] = b.get("instrucoes") or b.get("descricao")
                aprovadas = [por_id[i] for i in b.get("alternativas") or [] if i in por_id]
                if aprovadas:
                    e["alternativas"], e["alternativas_aprovadas"] = [_alt(x) for x in aprovadas], True
                elif b.get("categoria"):
                    mesmas = [x for x in unicos.values() if x.get("categoria") == b["categoria"] and x["chave"] != b.get("chave")]
                    e["alternativas"], e["alternativas_aprovadas"] = [_alt(x) for x in mesmas[:8]], False
                else:
                    e["alternativas"], e["alternativas_aprovadas"] = [], False
        return dias

    def _resumo(f: dict) -> dict:
        return {**{k: v for k, v in f.items() if k not in ("_id",)}, "aerobico_pdf": _link((f.get("aerobico_pdf") or {}).get("arquivo_id")),
                "aerobico_pdf_nome": (f.get("aerobico_pdf") or {}).get("nome"),
                "total_exercicios": sum(len(d.get("exercicios") or []) for d in f.get("dias") or [])}

    @router.get("/patients/{pid}/treino")
    async def treino_do_paciente(pid: str, user=Depends(require_nutritionist)):
        p = await _paciente(pid, user)
        fichas = await db.treino_fichas.find({"paciente_id": pid}, {"_id": 0}).sort("criado_em", -1).to_list(100)
        mods = h.modulos_de(p)
        return {"fichas": [_resumo(f) for f in fichas], "acesso_treino": "treino" in mods, "acesso_dieta": "dieta" in mods,
                "tem_conta": bool(p.get("has_account") or p.get("user_id")), "email": p.get("email")}

    @router.post("/patients/{pid}/treino/fichas", status_code=201)
    async def criar_ficha(pid: str, payload: FichaIn, user=Depends(require_nutritionist)):
        await _paciente(pid, user)
        agora = h.iso(h.now_utc())
        doc = {"id": str(uuid.uuid4()), "paciente_id": pid, "nutricionista_id": user["id"], **payload.model_dump(exclude={"dias"}),
               "dias": _normalizar_dias(payload.dias), "status": "rascunho", "versao": None, "publicado_em": None,
               "aerobico_pdf": None, "origem": "manual", "criado_em": agora, "atualizado_em": agora}
        await db.treino_fichas.insert_one(dict(doc))
        return _resumo(doc)

    @router.put("/patients/{pid}/treino/fichas/{fid}")
    async def editar_ficha(pid: str, fid: str, payload: FichaIn, user=Depends(require_nutritionist)):
        await _paciente(pid, user)
        f = await _ficha(pid, fid)
        dados = {**payload.model_dump(exclude={"dias"}), "dias": _normalizar_dias(payload.dias), "atualizado_em": h.iso(h.now_utc())}
        await db.treino_fichas.update_one({"id": fid}, {"$set": dados})
        if f.get("status") == "ativa":
            await h.avisar(pid, f"Seu treino foi atualizado: {payload.nome}. Veja na aba Treino.", "treino_atualizado")
        return _resumo(await _ficha(pid, fid))

    @router.post("/patients/{pid}/treino/fichas/{fid}/publicar")
    async def publicar_ficha(pid: str, fid: str, user=Depends(require_nutritionist)):
        """A ficha vira a ativa do aluno; a anterior é arquivada (fica no histórico)."""
        p = await _paciente(pid, user)
        f = await _ficha(pid, fid)
        if not any(d.get("exercicios") for d in f.get("dias") or []):
            raise HTTPException(400, "A ficha não tem exercícios.")
        ultima = await db.treino_fichas.find_one({"paciente_id": pid, "versao": {"$ne": None}}, {"_id": 0, "versao": 1}, sort=[("versao", -1)])
        agora = h.iso(h.now_utc())
        await db.treino_fichas.update_many({"paciente_id": pid, "status": "ativa", "id": {"$ne": fid}}, {"$set": {"status": "arquivada", "arquivada_em": agora}})
        versao = f.get("versao") or ((ultima or {}).get("versao") or 0) + 1
        await db.treino_fichas.update_one({"id": fid}, {"$set": {"status": "ativa", "versao": versao, "publicado_em": agora}})
        await h.avisar(pid, f"Treino novo liberado: {f['nome']}. Abra a aba Treino.", "treino_atualizado")
        mods = h.modulos_de(p)
        if "dieta" not in mods and p.get("status_funil") not in ("PLANO_ENTREGUE", "EM_ACOMPANHAMENTO", "PERDIDO", "INATIVO"):
            # só treino: a ficha publicada é o "plano entregue" do funil
            await db.patients.update_one({"id": pid}, {"$set": {"status_funil": "PLANO_ENTREGUE"}})
        return {**_resumo(await _ficha(pid, fid)), "acesso_treino": "treino" in h.modulos_de(p)}

    @router.post("/patients/{pid}/treino/fichas/{fid}/arquivar")
    async def arquivar_ficha(pid: str, fid: str, user=Depends(require_nutritionist)):
        await _paciente(pid, user)
        await _ficha(pid, fid)
        await db.treino_fichas.update_one({"id": fid}, {"$set": {"status": "arquivada", "arquivada_em": h.iso(h.now_utc())}})
        return {"ok": True}

    @router.post("/patients/{pid}/treino/fichas/{fid}/duplicar", status_code=201)
    async def duplicar_ficha(pid: str, fid: str, para: Optional[str] = None, user=Depends(require_nutritionist)):
        """Cópia em rascunho (para o mesmo paciente ou outro: `?para=<pid>`). IDs novos para não misturar o histórico."""
        await _paciente(pid, user)
        f = await _ficha(pid, fid)
        destino = para or pid
        await _paciente(destino, user)
        agora = h.iso(h.now_utc())
        dias = [{"id": str(uuid.uuid4()), "nome": d["nome"], "exercicios": [{**e, "id": str(uuid.uuid4())} for e in d.get("exercicios") or []]}
                for d in f.get("dias") or []]
        doc = {**f, "id": str(uuid.uuid4()), "paciente_id": destino, "nome": f"{f['nome']} (cópia)" if destino == pid else f["nome"], "dias": dias,
               "status": "rascunho", "versao": None, "publicado_em": None, "aerobico_pdf": None, "origem": "copia", "criado_em": agora, "atualizado_em": agora}
        doc.pop("arquivada_em", None)
        await db.treino_fichas.insert_one(dict(doc))
        return _resumo(doc)

    @router.delete("/patients/{pid}/treino/fichas/{fid}")
    async def apagar_ficha(pid: str, fid: str, user=Depends(require_nutritionist)):
        await _paciente(pid, user)
        f = await _ficha(pid, fid)
        if f.get("status") == "ativa":
            raise HTTPException(400, "Esta é a ficha ativa do aluno. Publique outra ou arquive antes de apagar.")
        if await db.treino_sessoes.find_one({"ficha_id": fid}, {"_id": 1}):
            raise HTTPException(400, "O aluno já treinou com esta ficha. Arquive em vez de apagar (o histórico fica).")
        await _apagar((f.get("aerobico_pdf") or {}).get("arquivo_id"))
        await db.treino_fichas.delete_one({"id": fid})
        return {"ok": True}

    @router.post("/patients/{pid}/treino/importar", status_code=201)
    async def importar_planilha(pid: str, file: UploadFile = File(...), nome: Optional[str] = Form(None), user=Depends(require_nutritionist)):
        """Planilha do FitMaster (CSV, XLS ou XLSX) → ficha em rascunho para revisar e publicar."""
        await _paciente(pid, user)
        arq = (file.filename or "treino").strip()
        if not arq.lower().endswith((".csv", ".xls", ".xlsx")):
            raise HTTPException(400, "Envie uma planilha .xlsx, .xls ou .csv.")
        conteudo = await file.read()
        try:
            import pandas as pd
            if arq.lower().endswith(".csv"):
                df = None
                for enc in ("utf-8-sig", "cp1252", "latin-1"):
                    try:
                        df = pd.read_csv(BytesIO(conteudo), sep=None, engine="python", encoding=enc, dtype=str)
                        break
                    except UnicodeDecodeError:
                        continue
                if df is None:
                    raise ValueError("Não consegui ler o CSV.")
            else:
                df = pd.read_excel(BytesIO(conteudo), dtype=str)
            df.columns = [_limpo(c) for c in df.columns]
            dias = dias_da_planilha(df.where(df.notna(), None).to_dict("records"))
        except ValueError as e:
            raise HTTPException(400, str(e))
        except Exception as e:  # planilha corrompida, formato estranho
            raise HTTPException(400, f"Não consegui ler a planilha: {e}")
        agora = h.iso(h.now_utc())
        doc = {"id": str(uuid.uuid4()), "paciente_id": pid, "nutricionista_id": user["id"], "nome": (nome or arq.rsplit(".", 1)[0])[:80],
               "objetivo": None, "nivel": None, "inicio": None, "fim": None, "observacoes": None, "aerobico": None, "dias": dias,
               "status": "rascunho", "versao": None, "publicado_em": None, "aerobico_pdf": None, "origem": "planilha",
               "criado_em": agora, "atualizado_em": agora}
        await db.treino_fichas.insert_one(dict(doc))
        return _resumo(doc)

    @router.post("/patients/{pid}/treino/fichas/{fid}/aerobico")
    async def enviar_aerobico(pid: str, fid: str, file: UploadFile = File(...), user=Depends(require_nutritionist)):
        await _paciente(pid, user)
        f = await _ficha(pid, fid)
        if (file.content_type or "").lower() != "application/pdf" and not (file.filename or "").lower().endswith(".pdf"):
            raise HTTPException(400, "Envie o aeróbico em PDF.")
        conteudo = await file.read()
        if len(conteudo) > PDF_MAX:
            raise HTTPException(413, "PDF grande demais (máximo 15 MB).")
        novo = await _guardar(conteudo, file.filename or "aerobico.pdf", "application/pdf", user["id"])
        await _apagar((f.get("aerobico_pdf") or {}).get("arquivo_id"))
        await db.treino_fichas.update_one({"id": fid}, {"$set": {"aerobico_pdf": {"arquivo_id": novo, "nome": file.filename or "aerobico.pdf"}}})
        return _resumo(await _ficha(pid, fid))

    @router.delete("/patients/{pid}/treino/fichas/{fid}/aerobico")
    async def remover_aerobico(pid: str, fid: str, user=Depends(require_nutritionist)):
        await _paciente(pid, user)
        f = await _ficha(pid, fid)
        await _apagar((f.get("aerobico_pdf") or {}).get("arquivo_id"))
        await db.treino_fichas.update_one({"id": fid}, {"$set": {"aerobico_pdf": None}})
        return {"ok": True}

    @router.put("/patients/{pid}/treino/fichas/{fid}/deload")
    async def deload_ficha(pid: str, fid: str, payload: DeloadIn, user=Depends(require_nutritionist)):
        """Semana de descanso ativo: o app do aluno mostra o aviso e já preenche a carga com o percentual (sem sugerir subir)."""
        await _paciente(pid, user)
        f = await _ficha(pid, fid)
        valor = None
        if payload.ativo:
            ate = payload.ate or (h.hoje_br() + timedelta(days=6)).isoformat()
            valor = {"ativo": True, "percentual": payload.percentual, "ate": ate[:10], "observacao": (payload.observacao or "").strip() or None,
                     "desde": h.hoje_br().isoformat()}
        await db.treino_fichas.update_one({"id": fid}, {"$set": {"deload": valor}})
        if valor and f.get("status") == "ativa":
            await h.avisar(pid, f"Semana de deload até {valor['ate'][8:10]}/{valor['ate'][5:7]}: use cerca de {valor['percentual']}% da carga.", "treino_atualizado")
        return _resumo(await _ficha(pid, fid))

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

    async def _historico(pid: str, limite: int = 60) -> dict:
        sessoes = await db.treino_sessoes.find({"paciente_id": pid}, {"_id": 0}).sort("concluido_em", -1).to_list(limite)
        evolucao: Dict[str, Dict[str, Any]] = {}
        async for r in db.treino_series.find({"paciente_id": pid}, {"_id": 0}).sort("data", 1):
            cargas = [float(s.get("carga") or 0) for s in r.get("series") or []]
            if not cargas or max(cargas) <= 0:
                continue
            chave = sem_acento(r["exercicio_nome"])
            ev = evolucao.setdefault(chave, {"nome": r["exercicio_nome"], "pontos": []})
            if ev["pontos"] and ev["pontos"][-1]["data"] == r["data"]:
                ev["pontos"][-1]["carga"] = max(ev["pontos"][-1]["carga"], max(cargas))
            else:
                ev["pontos"].append({"data": r["data"], "carga": max(cargas)})
        lista = sorted(evolucao.values(), key=lambda e: -len(e["pontos"]))
        for e in lista:
            e["inicio"], e["atual"] = e["pontos"][0]["carga"], e["pontos"][-1]["carga"]
        hoje = h.hoje_br()
        seg = hoje - timedelta(days=hoje.weekday())
        recordes = await db.treino_recordes.find({"paciente_id": pid}, {"_id": 0, "paciente_id": 0}).sort("data", -1).to_list(30)
        # volume (carga × reps) por semana e grupo muscular nas últimas 8 semanas; o grupo vem da ficha (ou da biblioteca)
        grupo_de = {}
        async for f in db.treino_fichas.find({"paciente_id": pid}, {"_id": 0, "dias": 1}):
            for d in f.get("dias") or []:
                for e in d.get("exercicios") or []:
                    if (e.get("grupo_muscular") or "").strip():
                        grupo_de[e["id"]] = e["grupo_muscular"].strip().capitalize()
                        grupo_de.setdefault(sem_acento(e["nome"]), e["grupo_muscular"].strip().capitalize())
        cat_lib = {x["chave"]: x["categoria"].capitalize() async for x in db.treino_exercicios.find({}, {"_id": 0, "chave": 1, "categoria": 1})}
        hoje_d = h.hoje_br()
        seg0 = hoje_d - timedelta(days=hoje_d.weekday())
        inicio = seg0 - timedelta(weeks=7)
        semanas = {(inicio + timedelta(weeks=i)).isoformat(): {} for i in range(8)}
        async for r in db.treino_series.find({"paciente_id": pid, "data": {"$gte": inicio.isoformat()}}, {"_id": 0, "data": 1, "exercicio_id": 1,
                                                                                                         "exercicio_chave": 1, "series": 1}):
            d = date.fromisoformat(r["data"])
            sem = (d - timedelta(days=d.weekday())).isoformat()
            if sem not in semanas:
                continue
            g = grupo_de.get(r.get("exercicio_id")) or grupo_de.get(r.get("exercicio_chave")) or cat_lib.get(r.get("exercicio_chave")) or "Outros"
            vol = sum(max(0.0, float(s.get("carga") or 0)) * max(0, int(s.get("reps") or 0)) for s in r.get("series") or [])
            semanas[sem][g] = semanas[sem].get(g, 0) + vol
        volume_semanal = [{"semana": k, "total": round(sum(v.values())), "grupos": {g: round(x) for g, x in sorted(v.items(), key=lambda i: -i[1])}}
                          for k, v in semanas.items()]
        return {"sessoes": sessoes, "evolucao": lista, "recordes": recordes, "volume_semanal": volume_semanal,
                "semana": sum(1 for s in sessoes if s.get("data", "") >= seg.isoformat()),
                "ultimos_30": sum(1 for s in sessoes if s.get("data", "") >= (hoje - timedelta(days=30)).isoformat())}

    @router.get("/patients/{pid}/treino/historico")
    async def historico_paciente(pid: str, user=Depends(require_nutritionist)):
        await _paciente(pid, user)
        return await _historico(pid)

    @router.get("/patients/{pid}/treino/fitmaster")
    async def historico_fitmaster(pid: str, user=Depends(require_nutritionist)):
        """O que veio do FitMaster e não tem lugar no app novo: avaliações, fotos de evolução, relatos e feedbacks (só leitura)."""
        await _paciente(pid, user)
        out = {"avaliacoes": [], "fotos": [], "relatos": [], "feedbacks": []}
        async for x in db.fitmaster_historico.find({"paciente_id": pid}, {"_id": 0}).sort("data", -1):
            x["fotos"] = [{"rotulo": f.get("rotulo"), "url": _link(f.get("arquivo_id"))} for f in x.get("fotos") or []]
            out.setdefault({"avaliacao": "avaliacoes", "foto": "fotos", "relato": "relatos", "feedback": "feedbacks"}.get(x["tipo"], "outros"), []).append(x)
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
    async def _ficha_ativa(pid: str) -> Optional[dict]:
        return await db.treino_fichas.find_one({"paciente_id": pid, "status": "ativa"}, {"_id": 0}, sort=[("publicado_em", -1)])

    async def _aluno(user: dict) -> dict:
        p = await h.paciente_do_aluno(user)
        await h.exigir_modulo(p, "treino")
        return p

    async def treino_de_hoje(p: dict) -> Optional[dict]:
        """Para a aba Hoje: o dia sugerido e se já foi feito hoje."""
        f = await _ficha_ativa(p["id"])
        if not f or not f.get("dias"):
            return None
        hoje = h.hoje_br().isoformat()
        feita = await db.treino_sessoes.find_one({"paciente_id": p["id"], "data": hoje}, {"_id": 0, "dia_nome": 1})
        ultima = await db.treino_sessoes.find_one({"paciente_id": p["id"], "ficha_id": f["id"]}, {"_id": 0, "dia_id": 1}, sort=[("concluido_em", -1)])
        dia_id = proximo_dia(f["dias"], (ultima or {}).get("dia_id"))
        dia = next((d for d in f["dias"] if d["id"] == dia_id), f["dias"][0])
        th = p.get("treino_horario") or {}
        dias_semana = th.get("dias") if isinstance(th.get("dias"), list) else None
        return {"dia_id": dia["id"], "dia_nome": dia["nome"], "exercicios": len(dia.get("exercicios") or []),
                "feito_hoje": bool(feita), "feito_nome": (feita or {}).get("dia_nome"), "horario": th.get("hora"),
                "dia_de_treino": dias_semana is None or h.hoje_br().weekday() in dias_semana}
    router.treino_de_hoje = treino_de_hoje

    async def treinos_na_semana(pid: str, ate: date) -> int:
        """Treinos concluídos no app nos 7 dias até `ate` (preenche o feedback semanal)."""
        return len(await db.treino_sessoes.distinct("data", {"paciente_id": pid, "data": {"$gt": (ate - timedelta(days=7)).isoformat(), "$lte": ate.isoformat()}}))
    router.treinos_na_semana = treinos_na_semana

    async def resumo_para_belmiro(pid: str, ate: date) -> dict:
        """Treino registrado no app na semana do feedback: sessões e as cargas que mais mudaram (para o rascunho do Belmiro)."""
        de = (ate - timedelta(days=7)).isoformat()
        sess = await db.treino_sessoes.find({"paciente_id": pid, "data": {"$gt": de, "$lte": ate.isoformat()}},
                                            {"_id": 0, "dia_nome": 1, "data": 1, "esforco": 1, "recuperacao": 1, "volume_kg": 1,
                                             "exercicios": 1, "total_exercicios": 1, "observacao": 1}).sort("data", 1).to_list(20)
        hist = await _historico(pid, limite=1)
        cargas = [{"exercicio": e["nome"], "inicio_kg": e["inicio"], "atual_kg": e["atual"]} for e in hist["evolucao"][:6]]
        return {"sessoes_no_app": sess, "cargas": cargas}
    router.resumo_para_belmiro = resumo_para_belmiro

    @router.get("/patient/treino")
    async def aluno_treino(user=Depends(require_patient)):
        p = await _aluno(user)
        f = await _ficha_ativa(p["id"])
        if not f:
            return {"publicado": False}
        hoje = h.hoje_br().isoformat()
        dias = await _videos_da_biblioteca(f.get("dias") or [], f.get("nutricionista_id"))
        ultima = await db.treino_sessoes.find_one({"paciente_id": p["id"], "ficha_id": f["id"]}, {"_id": 0, "dia_id": 1}, sort=[("concluido_em", -1)])
        # registros de hoje e o último registro anterior de cada exercício (para mostrar "da última vez")
        regs_hoje = {r["exercicio_id"]: r async for r in db.treino_series.find({"paciente_id": p["id"], "ficha_id": f["id"], "data": hoje}, {"_id": 0})}
        for d in dias:
            for e in d["exercicios"]:
                hist = await db.treino_series.find({"paciente_id": p["id"], "exercicio_chave": sem_acento(e["nome"]), "data": {"$lt": hoje}},
                                                    {"_id": 0, "series": 1, "dificuldade": 1, "data": 1}).sort("data", -1).to_list(3)
                e["anterior"] = hist[0] if hist else None
                e["sugestao"] = sugestao_carga(hist, e.get("reps"))
                e["hoje"] = regs_hoje.get(e["id"])
        concluidos_hoje = await db.treino_sessoes.distinct("dia_id", {"paciente_id": p["id"], "data": hoje})
        dl = f.get("deload") or {}
        deload = dl if dl.get("ativo") and dl.get("ate", "") >= hoje else None
        if deload:
            for d in dias:
                for e in d["exercicios"]:
                    e["sugestao"] = None
        videos = [_video_publico(v) async for v in db.treino_videos.find({"paciente_id": p["id"]}, {"_id": 0}).sort("enviado_em", -1).limit(20)]
        return {"publicado": True, "id": f["id"], "nome": f["nome"], "versao": f.get("versao"), "objetivo": f.get("objetivo"), "nivel": f.get("nivel"),
                "observacoes": f.get("observacoes"), "aerobico": f.get("aerobico"), "aerobico_pdf": _link((f.get("aerobico_pdf") or {}).get("arquivo_id")),
                "dias": dias, "dia_sugerido": proximo_dia(dias, (ultima or {}).get("dia_id")), "concluidos_hoje": concluidos_hoje,
                "semana": await treinos_na_semana(p["id"], h.hoje_br()), "horario": p.get("treino_horario") or None,
                "deload": deload, "videos": videos}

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

    def _exercicio_da_ficha(f: dict, dia_id: str, exercicio_id: str):
        dia = next((d for d in f.get("dias") or [] if d["id"] == dia_id), None)
        ex = next((e for e in (dia or {}).get("exercicios") or [] if e["id"] == exercicio_id), None)
        if not dia or not ex:
            raise HTTPException(404, "Exercício não está na sua ficha. Abra o treino de novo.")
        return dia, ex

    async def _checar_recorde(pid: str, nome: str, data: str, series: List[dict]) -> Optional[dict]:
        """Recorde = maior carga já registrada no exercício (precisa ter histórico antes; o 1º registro não conta)."""
        chave_ex = sem_acento(nome)
        filtro = {"paciente_id": pid, "exercicio_chave": chave_ex, "data": data}
        atual = max((s["carga"] for s in series), default=0)
        antes = 0.0
        async for r in db.treino_series.find({"paciente_id": pid, "exercicio_chave": chave_ex, "data": {"$lt": data}}, {"_id": 0, "series": 1}):
            antes = max([antes, *[float(s.get("carga") or 0) for s in r.get("series") or []]])
        if antes > 0 and atual > antes:
            rec = {"paciente_id": pid, "exercicio_chave": chave_ex, "exercicio_nome": nome, "data": data, "carga": atual, "anterior": antes,
                   "registrado_em": h.iso(h.now_utc())}
            await db.treino_recordes.update_one(filtro, {"$set": rec}, upsert=True)
            return {"exercicio": nome, "carga": atual, "anterior": antes}
        await db.treino_recordes.delete_one(filtro)
        return None

    @router.put("/patient/treino/series")
    async def aluno_series(payload: SeriesIn, user=Depends(require_patient)):
        """Salva as séries do exercício hoje (salvar de novo substitui)."""
        p = await _aluno(user)
        f = await db.treino_fichas.find_one({"id": payload.ficha_id, "paciente_id": p["id"]}, {"_id": 0})
        if not f:
            raise HTTPException(404, "Ficha não encontrada")
        dia, ex = _exercicio_da_ficha(f, payload.dia_id, payload.exercicio_id)
        series = [{"carga": round(max(0.0, float(s.get("carga") or 0)), 2), "reps": max(0, int(s.get("reps") or 0))} for s in payload.series]
        series = [s for s in series if s["carga"] > 0 or s["reps"] > 0]
        hoje = h.hoje_br().isoformat()
        chave = {"paciente_id": p["id"], "ficha_id": f["id"], "exercicio_id": ex["id"], "data": hoje}
        if not series:
            antigo = await db.treino_series.find_one(chave, {"_id": 0, "exercicio_chave": 1})
            await db.treino_series.delete_one(chave)
            await db.treino_recordes.delete_one({"paciente_id": p["id"], "exercicio_chave": (antigo or {}).get("exercicio_chave") or sem_acento(ex["nome"]), "data": hoje})
            return {"ok": True, "series": []}
        feito = nome_exercicio(payload.substituto) if (payload.substituto or "").strip() else ex["nome"]
        doc = {**chave, "dia_id": dia["id"], "dia_nome": dia["nome"], "exercicio_nome": feito, "exercicio_chave": sem_acento(feito),
               "substituiu": ex["nome"] if feito != ex["nome"] else None,
               "series": series, "dificuldade": payload.dificuldade, "registrado_em": h.iso(h.now_utc())}
        await db.treino_series.update_one(chave, {"$set": doc, "$setOnInsert": {"id": str(uuid.uuid4())}}, upsert=True)
        return {"ok": True, "series": series, "recorde": await _checar_recorde(p["id"], feito, hoje, series)}

    @router.post("/patient/treino/concluir", status_code=201)
    async def aluno_concluir(payload: ConcluirIn, user=Depends(require_patient)):
        p = await _aluno(user)
        f = await db.treino_fichas.find_one({"id": payload.ficha_id, "paciente_id": p["id"]}, {"_id": 0})
        if not f:
            raise HTTPException(404, "Ficha não encontrada")
        dia = next((d for d in f.get("dias") or [] if d["id"] == payload.dia_id), None)
        if not dia:
            raise HTTPException(404, "Dia de treino não encontrado")
        hoje = h.hoje_br().isoformat()
        regs = await db.treino_series.find({"paciente_id": p["id"], "ficha_id": f["id"], "dia_id": dia["id"], "data": hoje}, {"_id": 0}).to_list(200)
        inicio = min((r.get("registrado_em") for r in regs if r.get("registrado_em")), default=None)
        minutos = None
        if inicio:
            try:
                minutos = round((h.now_utc() - datetime.fromisoformat(inicio)).total_seconds() / 60)
                minutos = minutos if 10 <= minutos <= 240 else None
            except ValueError:
                minutos = None
        doc = {"id": str(uuid.uuid4()), "paciente_id": p["id"], "ficha_id": f["id"], "dia_id": dia["id"], "dia_nome": dia["nome"], "data": hoje,
               "esforco": payload.esforco, "recuperacao": payload.recuperacao, "observacao": (payload.observacao or "").strip() or None,
               **metricas_sessao(regs), "total_exercicios": len(dia.get("exercicios") or []), "concluido_em": h.iso(h.now_utc()),
               "duracao_min": minutos, "kcal_estimado": kcal_estimado(p.get("peso"), minutos)}
        await db.treino_sessoes.update_one({"paciente_id": p["id"], "dia_id": dia["id"], "data": hoje}, {"$set": doc}, upsert=True)
        return {**doc, "semana": await treinos_na_semana(p["id"], h.hoje_br())}

    @router.get("/patient/treino/historico")
    async def aluno_historico(user=Depends(require_patient)):
        p = await _aluno(user)
        return await _historico(p["id"])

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
            treinos = len(await db.treino_sessoes.distinct("data", {"paciente_id": x["id"], "data": {"$gte": ini_mes}}))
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
