"""Testes de ponta a ponta do app (dieta + app de treino do Rogério), avisos, CRM e migração do FitMaster (servidor de verdade + MongoDB de teste).

Cada cenário roda num processo próprio (o motor prende o cliente ao event loop do processo) e apaga/recria os seus
bancos de teste (rc_teste_*, fitmaster_*). NUNCA aponte TEST_MONGO_URL para o banco de produção.

    # um mongod separado, só para teste (não o do dia a dia, que tem outros bancos)
    mongod --dbpath <pasta-vazia> --port 27099
    TEST_MONGO_URL=mongodb://127.0.0.1:27099 pytest tests/test_e2e.py -v

Sem TEST_MONGO_URL (ou se não responder), os testes são pulados. O envio de push é trocado por um registrador: nada sai da máquina.
"""
import os
import socket
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlparse

import pytest

BACK = Path(__file__).resolve().parent.parent
E2E = Path(__file__).resolve().parent / "e2e"
URL = os.environ.get("TEST_MONGO_URL", "")  # sem padrão: precisa apontar de propósito para um MongoDB só de teste
# cada cenário usa o próprio banco; cenario_um_app = dieta + app de treino do Rogério + migração do FitMaster
CENARIOS = ["cenario_um_app", "cenario_avisos_atencao", "cenario_prioridade2", "cenario_etapa3"]


def _mongo_no_ar() -> bool:
    if not URL:
        return False
    u = urlparse(URL)
    if u.scheme != "mongodb" or u.hostname not in ("127.0.0.1", "localhost"):
        return False  # só banco local: os cenários apagam bancos inteiros
    try:
        with socket.create_connection((u.hostname, u.port or 27017), timeout=1):
            return True
    except OSError:
        return False


pytestmark = pytest.mark.skipif(not _mongo_no_ar(), reason="defina TEST_MONGO_URL com um MongoDB local só de teste")


@pytest.mark.parametrize("cenario", CENARIOS)
def test_cenario(cenario):
    env = {**os.environ, "TEST_MONGO_URL": URL, "PYTHONIOENCODING": "utf-8"}
    r = subprocess.run([sys.executable, "-X", "utf8", str(E2E / f"{cenario}.py"), str(BACK)], cwd=E2E, env=env,
                       capture_output=True, text=True, encoding="utf-8", timeout=600)
    saida = r.stdout + r.stderr
    passou = "verificações passaram" in saida or "NÃO DUPLICOU" in saida
    assert r.returncode == 0 and passou, saida[-4000:]
