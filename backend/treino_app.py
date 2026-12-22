"""App de treino do Rogério (protótipo aprovado em `frontend/public/treino-app/`) ligado ao RCTEAM.

O protótipo roda sem mudanças: a ponte (`treino-app/ponte.js`) dá a ele a interface de banco que ele já usa
(`window.claude.use("db")`: coleção "alunos", doc.set/delete, onSnapshot) e troca o localStorage/IndexedDB das
configurações e dos vídeos por estas rotas. Documento técnico do Rogério: docs/treino-app/documento-tecnico.md.

- Cada aluno do protótipo (`doc`, o objeto inteiro dele) fica em `treino_app_alunos`, ligado ao paciente do RCTEAM.
  Paciente com o módulo treino ligado no CRM entra sozinho (já preenchido); aluno novo criado no protótipo vira paciente.
- Gravação por diferença (a ponte manda só os campos que mudaram): o Rogério e o aluno não apagam o que o outro gravou.
- O aluno só vê o próprio objeto, sem `lesoes`, `obs` e `aerof` (anotações e dados técnicos do personal), e só grava os
  próprios registros (cargas, treinos feitos, relatórios, aeróbio, teste de caminhada).
- Configurações do personal (exercícios, modelos, frases, vídeos das técnicas, WhatsApp...) em `treino_app_config`;
  vídeos dos exercícios no GridFS (`treino_app_videos`), com link assinado.
"""
import json
import uuid
from datetime import date, timedelta
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field

# campos que o aluno grava (tudo o mais vem do personal)
CAMPOS_DO_ALUNO = {"cargas", "feitos", "checkins", "ultimoTreino", "rels", "aeroF", "atr", "atp", "aulasFeitas", "atualizado"}
# o aluno não recebe: anotações internas do personal e o estado da ferramenta aeróbia (VO2, limiares...)
OCULTOS_DO_ALUNO = {"lesoes", "obs", "aerof"}
# chaves de configuração do personal que o protótipo guardava no navegador (rc_app_*)
CONFIG_PERSONAL = {"rc_app_exercicios", "rc_app_ex_musculo", "rc_app_modelos", "rc_app_frases", "rc_app_numeros", "rc_app_tec_video",
                   "rc_app_meu_whats", "rc_app_seg_rep", "rc_app_gasto"}
# o aluno recebe as que mudam a tela dele (exercícios próprios, vídeos das técnicas, WhatsApp, tempo por repetição);
# "rc_app_gasto" não: o aluno vê sempre a média de kcal
CONFIG_ALUNO = CONFIG_PERSONAL - {"rc_app_gasto", "rc_app_modelos", "rc_app_frases", "rc_app_numeros"}
PLANO_SERVICO = {"Consultoria Gold": "gold", "Consultoria Training": "treino"}
SERVICO_PLANO = {"gold": "Consultoria Gold", "treino": "Consultoria Training"}
OBJETIVOS = ["Hipertrofia", "Definição", "Emagrecimento", "Força", "Saúde"]
VIDEO_MAX = 100 * 1024 * 1024  # limite do protótipo (VMAX = 100 MB)
DOC_MAX = 3_000_000            # um aluno inteiro (rotina + histórico) cabe com folga


# ── funções puras (testadas em tests/test_treino_app.py) ──────────────────────

def id_do_paciente(pid: str) -> str:
    """Id do aluno no protótipo para um paciente do RCTEAM. Começa com "p": o protótipo trata id com "s" como exemplo."""
    return "p" + pid


def dia_do_relatorio(dia_feedback: Optional[int]) -> str:
    """Dia do feedback do RCTEAM (segunda = 0) → dia do relatório no protótipo (texto, domingo = "0")."""
    return str((dia_feedback + 1) % 7) if isinstance(dia_feedback, int) and 0 <= dia_feedback <= 6 else ""


def dia_do_feedback(dia: Any) -> Optional[int]:
    """Dia do relatório no protótipo ("0" = domingo) → dia do feedback do RCTEAM (segunda = 0)."""
    try:
        d = int(str(dia))
    except (TypeError, ValueError):
        return None
    return (d + 6) % 7 if 0 <= d <= 6 else None


def plano_da_semana(doc: Optional[dict]) -> tuple:
    """(treinos planejados, aeróbios planejados) como o protótipo calcula (metas): dias do mapa, senão a frequência."""
    doc = doc or {}
    mapa = ((doc.get("treino") or {}).get("rot") or {}).get("mapa") or {}
    try:
        pl = len(mapa) or int(doc.get("freq") or 0) or None
    except (TypeError, ValueError):
        pl = len(mapa) or None
    try:
        ca = int(doc.get("cardio") or 0)
    except (TypeError, ValueError):
        ca = 0
    return pl, ca


def relatorio_do_feedback(f: dict, pl: Optional[int], ca: int, data: str) -> dict:
    """Feedback semanal do RCTEAM → relatório no formato do protótipo (o painel de treino do Rogério lê `rels`)."""
    s = lambda v: "" if v is None else str(v)  # noqa: E731 — o protótipo guarda tudo como texto
    return {"data": data, "lido": False, "pl": pl or f.get("meta_treinos") or 3, "ca": ca, "motivo": f.get("treino_atrapalhou") or [],
            "onde": f.get("treino_onde") or [], "treinos": s(f.get("treinos")), "cargas": s(f.get("treino_cargas")), "intens": s(f.get("treino_intens")),
            "recup": s(f.get("treino_recup")), "dor": s(f.get("treino_dor")), "sentiu": s(f.get("treino_sentiu")), "cardio": s(f.get("treino_cardio")),
            "txt": s(f.get("treino_txt")), "origem": "feedback do app", "feedback_id": f.get("id")}


def doc_inicial(p: dict, hoje: date) -> dict:
    """Aluno novo no protótipo a partir do cadastro do RCTEAM (nome, WhatsApp, sexo, nascimento, peso, plano, início)."""
    sexo = {"F": "Feminino", "M": "Masculino", "feminino": "Feminino", "masculino": "Masculino"}.get(str(p.get("sexo") or "").strip(), "")
    sv = p.get("servico") or {}
    a = p.get("assinatura") or {}
    tipo = sv.get("tipo")
    objetivo = next((o for o in OBJETIVOS if o.lower() in str(p.get("objetivo") or "").lower()), "")
    d = {"id": id_do_paciente(p["id"]), "nome": p.get("nome") or "Aluno", "whats": "".join(ch for ch in str(p.get("telefone") or "") if ch.isdigit()),
         "sexo": sexo, "nasc": str(p.get("data_nascimento") or "")[:10], "peso": p.get("peso") or "",
         "plano": SERVICO_PLANO.get(tipo, "Consultoria Training" if tipo != "nutricao" else ""),
         "inicio": str(a.get("inicio") or p.get("created_at") or hoje.isoformat())[:10],
         "objetivo": objetivo, "status": "inativo" if p.get("status_funil") in ("INATIVO", "PERDIDO") or a.get("ativo") is False else "ativo",
         "dia": dia_do_relatorio(sv.get("dia_feedback")), "diaDesde": hoje.isoformat() if isinstance(sv.get("dia_feedback"), int) else "",
         "criado": str(p.get("created_at") or ""), "atualizado": str(p.get("created_at") or "")}
    return {k: v for k, v in d.items() if v not in ("", None)} | {"id": d["id"], "nome": d["nome"]}


def mesclar_relatorios(guardados: list, novos: list) -> list:
    """Relatórios semanais: o aluno acrescenta, o personal marca 'lido'. Junta pela data; 'lido' nunca volta a falso."""
    por_data: Dict[str, dict] = {}
    ordem: List[str] = []
    for r in (guardados or []) + (novos or []):
        if not isinstance(r, dict):
            continue
        k = str(r.get("data") or len(ordem))
        if k not in por_data:
            ordem.append(k)
            por_data[k] = dict(r)
        else:
            lido = bool(por_data[k].get("lido")) or bool(r.get("lido"))
            por_data[k] = {**por_data[k], **r, "lido": lido}
    return [por_data[k] for k in ordem][-52:]


def aplicar_patch(doc: dict, patch: dict, remover: List[str], aluno: bool) -> dict:
    """Aplica a diferença enviada pela ponte. Aluno: só os campos dele. Relatórios sempre mesclados."""
    novo = dict(doc)
    for k, v in (patch or {}).items():
        if k == "id" or (aluno and k not in CAMPOS_DO_ALUNO):
            continue
        novo[k] = mesclar_relatorios(doc.get("rels") or [], v or []) if k == "rels" and isinstance(v, list) else v
    for k in remover or []:
        if k != "id" and (not aluno or k in CAMPOS_DO_ALUNO):
            novo.pop(k, None)
    return novo


def dia_js(d: date) -> int:
    """Dia da semana como no protótipo (JavaScript getDay): domingo = 0 ... sábado = 6."""
    return (d.weekday() + 1) % 7


def datas_feitas(doc: Optional[dict]) -> set:
    """Datas (AAAA-MM-DD) em que o aluno concluiu um treino no app do Rogério."""
    return {str(f.get("d"))[:10] for f in (doc or {}).get("feitos") or [] if isinstance(f, dict) and f.get("d")}


def treino_de_hoje(doc: Optional[dict], hoje: date) -> Optional[dict]:
    """Para o Hoje do RCTEAM: qual treino da rotina cai hoje (mapa dia → treino) e se já foi feito."""
    tr = (doc or {}).get("treino") or {}
    lista = tr.get("t") or []
    if not lista:
        return None
    mapa = (tr.get("rot") or {}).get("mapa") or {}
    idx = mapa.get(str(dia_js(hoje)), mapa.get(dia_js(hoje)))
    feitos_hoje = [f for f in doc.get("feitos") or [] if isinstance(f, dict) and str(f.get("d"))[:10] == hoje.isoformat()]

    def nome(i):
        t = lista[i] if isinstance(i, int) and 0 <= i < len(lista) else {}
        foco = (t or {}).get("f") or ""
        return f"Treino {chr(65 + i)}" + (f" · {foco}" if foco else "") if isinstance(i, int) else "Treino"
    if feitos_hoje:
        i = feitos_hoje[-1].get("t")
        return {"dia_nome": nome(i), "exercicios": len((lista[i] if isinstance(i, int) and i < len(lista) else {}).get("e") or []),
                "feito_hoje": True, "feito_nome": nome(i), "dia_de_treino": True, "horario": None, "app": True, "indice": i}
    if not isinstance(idx, int) or not 0 <= idx < len(lista):
        # dia sem treino no mapa: mostra o próximo
        for k in range(1, 8):
            j = mapa.get(str((dia_js(hoje) + k) % 7))
            if isinstance(j, int) and 0 <= j < len(lista):
                return {"dia_nome": nome(j), "exercicios": len(lista[j].get("e") or []), "feito_hoje": False, "feito_nome": None,
                        "dia_de_treino": False, "horario": None, "app": True, "indice": j}
        return None
    return {"dia_nome": nome(idx), "exercicios": len(lista[idx].get("e") or []), "feito_hoje": False, "feito_nome": None,
            "dia_de_treino": True, "horario": None, "app": True, "indice": idx}


def _data(v) -> Optional[date]:
    try:
        return date.fromisoformat(str(v)[:10]) if v else None
    except ValueError:
        return None


def fim_da_rotina(doc: Optional[dict]) -> Optional[date]:
    """Fim da rotina atual: o 'fim' dela, ou início + semanas (como o protótipo calcula)."""
    rot = ((doc or {}).get("treino") or {}).get("rot") or {}
    fim = _data(rot.get("fim"))
    if fim:
        return fim
    ini = _data(rot.get("ini"))
    sem = rot.get("sem")
    return ini + timedelta(weeks=int(sem)) if ini and isinstance(sem, (int, float)) and sem > 0 else None


def cargas_paradas(doc: Optional[dict], hoje: date) -> List[str]:
    """Exercícios registrados em 3+ semanas das últimas 4 sem subir a maior carga (alerta do painel de atenção)."""
    de = hoje - timedelta(days=28)
    parados = []
    for nome, regs in ((doc or {}).get("cargas") or {}).items():
        por_sem: Dict[date, float] = {}
        for r in regs or []:
            d = _data((r or {}).get("d"))
            mx = max([float((s or {}).get("k") or 0) for s in (r or {}).get("s") or [] if s] or [0])
            if d and d >= de and mx > 0:
                seg = d - timedelta(days=d.weekday())
                por_sem[seg] = max(por_sem.get(seg, 0), mx)
        if len(por_sem) >= 3 and por_sem[max(por_sem)] <= por_sem[min(por_sem)]:
            parados.append(nome)
    return parados


def feitos_entre(doc: Optional[dict], de: date, ate: date) -> List[dict]:
    return [f for f in (doc or {}).get("feitos") or [] if isinstance(f, dict) and de.isoformat() <= str(f.get("d"))[:10] <= ate.isoformat()]


def recordes(feitos: List[dict]) -> List[dict]:
    """Recordes gravados pelo protótipo ao concluir o treino (rec: [{n, k, m}]) → {exercicio_nome, carga, anterior}."""
    out = []
    for f in feitos:
        for r in f.get("rec") or []:
            if isinstance(r, dict) and r.get("n") and r.get("k"):
                out.append({"exercicio_nome": r["n"], "carga": r["k"], "anterior": round(float(r["k"]) - float(r.get("m") or 0), 2), "data": str(f.get("d"))[:10]})
    return sorted(out, key=lambda x: -float(x["carga"]))


def visao_do_aluno(doc: dict) -> dict:
    return {k: v for k, v in doc.items() if k not in OCULTOS_DO_ALUNO}


def treino_mudou(antes: dict, depois: dict) -> bool:
    """Os treinos (exercícios) ou a rotina (dias, nome, período) mudaram: o aluno recebe o aviso 'Treino novo'."""
    a, d = (antes or {}).get("treino") or {}, (depois or {}).get("treino") or {}
    return bool(d.get("t")) and (a.get("t") != d.get("t") or a.get("rot") != d.get("rot"))


class PatchIn(BaseModel):
    patch: Dict[str, Any] = Field(default_factory=dict)
    remover: List[str] = Field(default_factory=list)


class ConfigIn(BaseModel):
    valor: Optional[str] = Field(default=None, max_length=1_000_000)


def build_treino_app_router(db, require_nutritionist, get_current_user, h) -> APIRouter:
    """`h`: iso, now_utc, hoje_br, modulos_de, link(arquivo_id), guardar(conteudo, nome, tipo, dono), apagar(arquivo_id),
    servicos (crm.SERVICOS), ajuste(pedido, contexto) → dict (assistente de IA), avisar(pid, texto, kind) (aviso no app)."""
    router = APIRouter(prefix="/treino-app")

    async def _quem(user: dict) -> dict:
        """personal: {perfil, nid}; aluno: {perfil, nid, paciente}. Aluno precisa do treino liberado no CRM."""
        if user.get("role") == "nutritionist":
            return {"perfil": "personal", "nid": user["id"]}
        if user.get("role") == "patient":
            p = await db.patients.find_one({"id": user.get("patient_id")}, {"_id": 0, "lead_token": 0, "fotos": 0, "comprovante": 0})
            if not p:
                raise HTTPException(404, "Paciente não encontrado")
            if "treino" not in h.modulos_de(p):
                raise HTTPException(403, "O treino não faz parte do seu plano. Fale com o Rogério para liberar.")
            return {"perfil": "aluno", "nid": p.get("nutricionista_id"), "paciente": p}
        raise HTTPException(403, "Acesso negado")

    async def _semear(nid: str):
        """Paciente com treino liberado e sem aluno no app: entra já preenchido."""
        ja = set(await db.treino_app_alunos.distinct("paciente_id", {"nutricionista_id": nid}))
        hoje = h.hoje_br()
        async for p in db.patients.find({"nutricionista_id": nid, "id": {"$nin": list(ja)}}, {"_id": 0, "lead_token": 0, "fotos": 0, "comprovante": 0}):
            if "treino" not in h.modulos_de(p):
                continue
            d = doc_inicial(p, hoje)
            await db.treino_app_alunos.update_one({"id": d["id"]}, {"$setOnInsert": {"id": d["id"], "nutricionista_id": nid, "paciente_id": p["id"], "doc": d,
                                                                                    "criado_em": h.iso(h.now_utc()), "excluido": False}}, upsert=True)

    async def _config(nid: str, chaves: set) -> dict:
        return {c["chave"]: c["valor"] async for c in db.treino_app_config.find({"nutricionista_id": nid, "chave": {"$in": list(chaves)}}, {"_id": 0})}

    async def _videos(nid: str) -> list:
        return [{"nome": v["nome"], "video": h.link(v.get("video_id")), "capa": h.link(v.get("capa_id"))}
                async for v in db.treino_app_videos.find({"nutricionista_id": nid}, {"_id": 0})]

    @router.get("/estado")
    async def estado(user=Depends(get_current_user)):
        """Tudo o que o protótipo precisa ao abrir: alunos (o aluno recebe só o dele), configurações e vídeos."""
        q = await _quem(user)
        nid = q["nid"]
        if q["perfil"] == "personal":
            await _semear(nid)
            alunos = [x["doc"] async for x in db.treino_app_alunos.find({"nutricionista_id": nid, "excluido": {"$ne": True}}, {"_id": 0, "doc": 1})]
            cfg = await _config(nid, CONFIG_PERSONAL)
        else:
            p = q["paciente"]
            x = await db.treino_app_alunos.find_one({"paciente_id": p["id"], "excluido": {"$ne": True}}, {"_id": 0, "doc": 1})
            if not x:
                d = doc_inicial(p, h.hoje_br())
                await db.treino_app_alunos.update_one({"id": d["id"]}, {"$setOnInsert": {"id": d["id"], "nutricionista_id": nid, "paciente_id": p["id"], "doc": d,
                                                                                        "criado_em": h.iso(h.now_utc()), "excluido": False}}, upsert=True)
                x = {"doc": d}
            alunos = [visao_do_aluno(x["doc"])]
            cfg = await _config(nid, CONFIG_ALUNO)
        nutri = await db.users.find_one({"id": nid}, {"_id": 0, "name": 1}) or {}
        return {"perfil": q["perfil"], "alunos": alunos, "config": cfg, "videos": await _videos(nid), "personal": nutri.get("name")}

    async def _criar_paciente(nid: str, d: dict) -> str:
        """Aluno cadastrado no protótipo ("Novo aluno") vira paciente do RCTEAM com o serviço do plano escolhido."""
        tipo = PLANO_SERVICO.get(d.get("plano") or "", "treino")
        hoje = h.hoje_br()
        try:
            inicio = date.fromisoformat(str(d.get("inicio") or hoje.isoformat())[:10])
        except ValueError:
            inicio = hoje
        dias = (h.servicos.get(tipo) or {}).get("dias", 60)
        agora = h.iso(h.now_utc())
        pid = str(uuid.uuid4())
        await db.patients.insert_one({
            "id": pid, "nutricionista_id": nid, "lead_token": uuid.uuid4().hex, "nome": d.get("nome") or "Aluno",
            "telefone": d.get("whats") or "", "email": None, "sexo": {"Feminino": "F", "Masculino": "M"}.get(d.get("sexo") or ""),
            "data_nascimento": d.get("nasc") or None, "peso": float(d["peso"]) if str(d.get("peso") or "").replace(".", "", 1).isdigit() else None,
            "objetivo": d.get("objetivo") or None, "status_funil": "INATIVO" if d.get("status") == "inativo" else "EM_ACOMPANHAMENTO",
            "origem": "app de treino", "servico": {"tipo": tipo, "plano_nome": SERVICO_PLANO.get(tipo), "pago": False, "atualizado_em": agora},
            "assinatura": {"plano": SERVICO_PLANO.get(tipo), "inicio": inicio.isoformat(), "vencimento": (inicio + timedelta(days=dias)).isoformat(),
                           "ativo": d.get("status") != "inativo", "duracao_dias": dias},
            "created_at": agora, "updated_at": agora})
        return pid

    async def _sincronizar_cadastro(pid: str, antes: dict, depois: dict):
        """Mudou nome, WhatsApp, plano ou início no protótipo: atualiza o cadastro e o serviço do paciente."""
        upd: Dict[str, Any] = {}
        if depois.get("nome") and depois.get("nome") != antes.get("nome"):
            upd["nome"] = depois["nome"]
        if depois.get("whats") != antes.get("whats") and depois.get("whats"):
            upd["telefone"] = depois["whats"]
        if depois.get("plano") != antes.get("plano") and depois.get("plano") in PLANO_SERVICO:
            tipo = PLANO_SERVICO[depois["plano"]]
            upd.update({"servico.tipo": tipo, "servico.plano_nome": depois["plano"], "assinatura.plano": depois["plano"]})
        if depois.get("dia") != antes.get("dia"):
            upd["servico.dia_feedback"] = dia_do_feedback(depois.get("dia"))  # o dia do relatório é o dia do feedback semanal
        if depois.get("inicio") != antes.get("inicio") and depois.get("inicio"):
            try:
                ini = date.fromisoformat(str(depois["inicio"])[:10])
                dias = (h.servicos.get(PLANO_SERVICO.get(depois.get("plano") or "", "treino")) or {}).get("dias", 60)
                upd.update({"assinatura.inicio": ini.isoformat(), "assinatura.vencimento": (ini + timedelta(days=dias)).isoformat()})
            except ValueError:
                pass
        if upd:
            upd["updated_at"] = h.iso(h.now_utc())
            await db.patients.update_one({"id": pid}, {"$set": upd})

    @router.put("/alunos/{aid}")
    async def gravar(aid: str, payload: PatchIn, user=Depends(get_current_user)):
        """Grava a diferença de um aluno. Personal: qualquer campo (aluno novo vira paciente). Aluno: só o dele e os campos dele."""
        if len(json.dumps(payload.patch, default=str)) > DOC_MAX:
            raise HTTPException(413, "Dados grandes demais.")
        q = await _quem(user)
        x = await db.treino_app_alunos.find_one({"id": aid}, {"_id": 0})
        if q["perfil"] == "aluno":
            if not x or x.get("paciente_id") != q["paciente"]["id"]:
                raise HTTPException(403, "Você só pode gravar os seus dados.")
            novo = aplicar_patch(x["doc"], payload.patch, payload.remover, aluno=True)
            await db.treino_app_alunos.update_one({"id": aid}, {"$set": {"doc": novo, "atualizado_em": h.iso(h.now_utc())}})
            return {"ok": True, "doc": visao_do_aluno(novo)}
        if x and x["nutricionista_id"] != q["nid"]:
            raise HTTPException(404, "Aluno não encontrado")
        if not x:
            if aid.startswith("s"):
                raise HTTPException(400, "Aluno de exemplo não é gravado.")
            base = {"id": aid}
            novo = aplicar_patch(base, payload.patch, payload.remover, aluno=False)
            pid = await _criar_paciente(q["nid"], novo)
            await db.treino_app_alunos.insert_one({"id": aid, "nutricionista_id": q["nid"], "paciente_id": pid, "doc": novo,
                                                   "criado_em": h.iso(h.now_utc()), "atualizado_em": h.iso(h.now_utc()), "excluido": False})
            return {"ok": True, "doc": novo, "paciente_id": pid}
        novo = aplicar_patch(x["doc"], payload.patch, payload.remover, aluno=False)
        await db.treino_app_alunos.update_one({"id": aid}, {"$set": {"doc": novo, "atualizado_em": h.iso(h.now_utc()), "excluido": False}})
        await _sincronizar_cadastro(x["paciente_id"], x["doc"], novo)
        if treino_mudou(x["doc"], novo):
            await _avisar_treino_novo(x["paciente_id"])
            await _treino_entregue(x["paciente_id"])
        return {"ok": True, "doc": novo}

    async def _treino_entregue(pid: str):
        """Só treino: o treino montado é o "plano entregue" do funil (como a dieta publicada para quem tem dieta)."""
        p = await db.patients.find_one({"id": pid}, {"_id": 0, "status_funil": 1, "servico": 1, "assinatura": 1})
        if p and "dieta" not in h.modulos_de(p) and p.get("status_funil") not in ("PLANO_ENTREGUE", "EM_ACOMPANHAMENTO", "PERDIDO", "INATIVO"):
            await db.patients.update_one({"id": pid}, {"$set": {"status_funil": "PLANO_ENTREGUE", "updated_at": h.iso(h.now_utc())}})

    async def _avisar_treino_novo(pid: str):
        """O protótipo grava a cada edição: um aviso a cada 3 h no máximo (o push sai pelo laço de avisos)."""
        desde = h.iso(h.now_utc() - timedelta(hours=3))
        if await db.patient_messages.find_one({"patient_id": pid, "kind": "treino_atualizado", "created_at": {"$gte": desde}}, {"_id": 1}):
            return
        await h.avisar(pid, "Seu treino foi atualizado pelo Rogério. Abra a aba Treino para ver o que mudou.", "treino_atualizado")

    @router.delete("/alunos/{aid}")
    async def excluir(aid: str, user=Depends(require_nutritionist)):
        """Tira o aluno do app de treino (o paciente e o histórico continuam no RCTEAM; volta se o treino for ligado de novo no CRM)."""
        x = await db.treino_app_alunos.find_one({"id": aid, "nutricionista_id": user["id"]}, {"_id": 0, "paciente_id": 1})
        if not x:
            raise HTTPException(404, "Aluno não encontrado")
        # o documento fica (excluido=True): assim o paciente não volta sozinho no próximo carregamento
        await db.treino_app_alunos.update_one({"id": aid}, {"$set": {"excluido": True, "excluido_em": h.iso(h.now_utc())}})
        return {"ok": True}

    @router.put("/config/{chave}")
    async def salvar_config(chave: str, payload: ConfigIn, user=Depends(require_nutritionist)):
        if chave not in CONFIG_PERSONAL:
            raise HTTPException(400, "Configuração desconhecida")
        if payload.valor is None:
            await db.treino_app_config.delete_one({"nutricionista_id": user["id"], "chave": chave})
        else:
            await db.treino_app_config.update_one({"nutricionista_id": user["id"], "chave": chave},
                                                  {"$set": {"valor": payload.valor, "atualizado_em": h.iso(h.now_utc())}}, upsert=True)
        return {"ok": True}

    @router.put("/videos")
    async def enviar_video(nome: str = Form(..., max_length=160), video: UploadFile = File(...), capa: UploadFile = File(...),
                           user=Depends(require_nutritionist)):
        """Vídeo do Rogério para um exercício (o protótipo manda o arquivo e a capa que ele gera)."""
        tipo = (video.content_type or "").lower()
        if not tipo.startswith("video/"):
            raise HTTPException(400, "Envie um arquivo de vídeo.")
        video.file.seek(0, 2)
        tam = video.file.tell()
        video.file.seek(0)
        if tam > VIDEO_MAX:
            raise HTTPException(413, "Vídeo grande demais (máximo 100 MB).")
        vid = await h.guardar(video.file, video.filename or "video.mp4", tipo, user["id"])
        cid = await h.guardar(await capa.read(), "capa.jpg", capa.content_type or "image/jpeg", user["id"])
        ant = await db.treino_app_videos.find_one({"nutricionista_id": user["id"], "nome": nome}, {"_id": 0})
        await db.treino_app_videos.update_one({"nutricionista_id": user["id"], "nome": nome},
                                              {"$set": {"video_id": vid, "capa_id": cid, "atualizado_em": h.iso(h.now_utc())}}, upsert=True)
        if ant:
            await h.apagar(ant.get("video_id"))
            await h.apagar(ant.get("capa_id"))
        return {"nome": nome, "video": h.link(vid), "capa": h.link(cid)}

    @router.delete("/videos")
    async def apagar_video(nome: str = Query(..., max_length=160), user=Depends(require_nutritionist)):
        ant = await db.treino_app_videos.find_one({"nutricionista_id": user["id"], "nome": nome}, {"_id": 0})
        if ant:
            await h.apagar(ant.get("video_id"))
            await h.apagar(ant.get("capa_id"))
            await db.treino_app_videos.delete_one({"nutricionista_id": user["id"], "nome": nome})
        return {"ok": True}

    class AjusteIn(BaseModel):
        pedido: str = Field(min_length=3, max_length=4000)
        contexto: Dict[str, Any] = Field(default_factory=dict)

    @router.post("/ajuste")
    async def ajuste(payload: AjusteIn, user=Depends(require_nutritionist)):
        """Assistente de ajustes (porte do agente/servidor.mjs). Só o personal chama; a chave da Anthropic fica no servidor."""
        if len(json.dumps(payload.contexto, default=str)) > 1_500_000:
            raise HTTPException(413, "Contexto grande demais.")
        return await h.ajuste(payload.pedido, payload.contexto)

    async def registros_do_aluno(paciente_id: str) -> Optional[dict]:
        """Para o resto do RCTEAM (Hoje, feedback, constância, atenção): o objeto do aluno no app de treino."""
        x = await db.treino_app_alunos.find_one({"paciente_id": paciente_id, "excluido": {"$ne": True}}, {"_id": 0, "doc": 1})
        return (x or {}).get("doc")
    router.registros_do_aluno = registros_do_aluno

    async def _gravar_doc(paciente_id: str, mudar) -> bool:
        x = await db.treino_app_alunos.find_one({"paciente_id": paciente_id, "excluido": {"$ne": True}}, {"_id": 0, "id": 1, "doc": 1})
        if not x:
            return False
        novo = mudar(dict(x["doc"]))
        if novo is not None:
            await db.treino_app_alunos.update_one({"id": x["id"]}, {"$set": {"doc": novo, "atualizado_em": h.iso(h.now_utc())}})
        return True

    async def registrar_relatorio(paciente_id: str, feedback: dict, data: str) -> bool:
        """Feedback semanal enviado no RCTEAM vira o relatório semanal do app de treino (aparece no painel do Rogério)."""
        def mudar(doc):
            pl, ca = plano_da_semana(doc)
            doc["rels"] = mesclar_relatorios(doc.get("rels") or [], [relatorio_do_feedback(feedback, pl, ca, data)])
            return doc
        return await _gravar_doc(paciente_id, mudar)
    router.registrar_relatorio = registrar_relatorio

    async def marcar_lido(paciente_id: str, feedback_id: str):
        """Rogério respondeu o feedback no RCTEAM: o relatório fica lido também no app de treino."""
        def mudar(doc):
            rels = doc.get("rels") or []
            if not any(r.get("feedback_id") == feedback_id for r in rels if isinstance(r, dict)):
                return None
            doc["rels"] = [{**r, "lido": True} if isinstance(r, dict) and r.get("feedback_id") == feedback_id else r for r in rels]
            return doc
        await _gravar_doc(paciente_id, mudar)
    router.marcar_lido = marcar_lido

    async def sincronizar_dia(paciente_id: str, dia_feedback: Optional[int]):
        """Dia do feedback mudou no CRM: muda o dia do relatório no app de treino."""
        def mudar(doc):
            novo = dia_do_relatorio(dia_feedback)
            if doc.get("dia", "") == novo:
                return None
            doc["dia"], doc["diaDesde"] = novo, h.hoje_br().isoformat()
            return doc
        await _gravar_doc(paciente_id, mudar)
    router.sincronizar_dia = sincronizar_dia

    async def hoje_do_aluno(p: dict) -> Optional[dict]:
        return treino_de_hoje(await registros_do_aluno(p["id"]), h.hoje_br())
    router.hoje_do_aluno = hoje_do_aluno

    async def datas_do_aluno(paciente_id: str) -> set:
        return datas_feitas(await registros_do_aluno(paciente_id))
    router.datas_do_aluno = datas_do_aluno

    return router
