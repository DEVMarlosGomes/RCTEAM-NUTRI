"""Notificações push do app (Web Push / PWA): chaves VAPID, inscrições do aparelho e envio.

As chaves são geradas uma vez e ficam no banco (`meta_sistema._id = "vapid"`), então não há variável de ambiente para
configurar. Inscrição que o navegador recusa (404/410) é apagada sozinha. Sem `pywebpush` instalado, o push fica
desligado e o resto do app segue normal.
"""
import asyncio
import base64
import json
import logging
import os
from typing import Optional

log = logging.getLogger("push")

try:
    from cryptography.hazmat.primitives import serialization
    from py_vapid import Vapid01
    from pywebpush import WebPushException, webpush
    DISPONIVEL = True
except Exception:  # noqa: BLE001 — dependência opcional
    DISPONIVEL = False

_cache: dict = {}


def _b64url(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


async def chaves(db) -> Optional[dict]:
    """{"publica": <applicationServerKey b64url>, "vapid": Vapid01} — gera e grava na primeira vez."""
    if not DISPONIVEL:
        return None
    if _cache.get("vapid"):
        return _cache
    doc = await db.meta_sistema.find_one({"_id": "vapid"})
    if not doc:
        v = Vapid01()
        v.generate_keys()
        pem = v.private_pem().decode()
        try:
            await db.meta_sistema.insert_one({"_id": "vapid", "privada_pem": pem})
        except Exception:  # outra instância gravou antes: usa a dela
            pass
        doc = await db.meta_sistema.find_one({"_id": "vapid"})
    v = Vapid01.from_pem(doc["privada_pem"].encode())
    pub = v.public_key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    _cache.update({"vapid": v, "publica": _b64url(pub)})
    return _cache


def _contato() -> str:
    """`sub` do VAPID: endereço https do site (exigido pelos serviços de push; não expõe e-mail de ninguém)."""
    for u in (os.environ.get("PUSH_CONTATO"), *(os.environ.get("FRONTEND_URLS") or os.environ.get("FRONTEND_URL") or "").split(",")):
        u = (u or "").strip()
        if u.startswith("https://") or u.startswith("mailto:"):
            return u
    return "https://rcteamnutri.vercel.app"


async def enviar(db, filtro: dict, titulo: str, corpo: str, url: str = "/paciente", tag: Optional[str] = None) -> int:
    """Manda para todos os aparelhos inscritos que batem com `filtro` (ex.: {"user_id": ...}). Devolve quantos receberam."""
    k = await chaves(db)
    if not k:
        return 0
    dados = json.dumps({"titulo": titulo, "corpo": corpo, "url": url, "tag": tag}, ensure_ascii=False)
    enviados = 0
    async for s in db.push_inscricoes.find(filtro, {"_id": 0}):
        info = {"endpoint": s["endpoint"], "keys": s["keys"]}
        try:
            await asyncio.to_thread(webpush, subscription_info=info, data=dados, vapid_private_key=k["vapid"],
                                    vapid_claims={"sub": _contato()}, ttl=6 * 3600, timeout=10)
            enviados += 1
        except WebPushException as e:
            status = getattr(e.response, "status_code", None)
            if status in (404, 410):
                await db.push_inscricoes.delete_one({"endpoint": s["endpoint"]})
            else:
                log.warning("push falhou (%s): %s", status, str(e)[:200])
        except Exception as e:  # noqa: BLE001 — rede, timeout
            log.warning("push falhou: %s", str(e)[:200])
    return enviados
