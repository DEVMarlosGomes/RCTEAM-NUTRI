"""Copia uma versão do app de treino do Rogério para o site, sem mudar o código dele.

Uso (na pasta frontend):
    python scripts/atualizar_treino_app.py "C:/caminho/APP-TREINO OFICIAL"

- app/index.html → public/treino-app/app.html, com <script src="ponte.js"></script> como primeiro script do <head>
  (a ponte liga o protótipo ao RCTEAM: banco, login, vídeos, assistente);
- app/aerobio.html, app/pdf-aerobio.js e app/videos/ → public/treino-app/ (iguais);
- entrega-desenvolvedor/documento-tecnico.md → docs/treino-app/ (para consulta).
Depois: conferir as regras novas do assistente (agente/servidor.mjs, constante REGRAS) com backend/ai/treino/assistente.py.
"""
import re
import shutil
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent.parent          # frontend/
DESTINO = AQUI / "public" / "treino-app"
DOCS = AQUI.parent / "docs" / "treino-app"
PONTE = '<script src="ponte.js"></script>'


def main(origem: Path):
    app = origem / "app"
    html = (app / "index.html").read_text(encoding="utf-8")
    if PONTE in html:
        sys.exit("Esse index.html já tem a ponte. Use o arquivo original do Rogério.")
    # logo depois do <meta charset> (ou do <head>), antes de qualquer script do protótipo
    novo, n = re.subn(r"(<meta\s+charset=[^>]*>)", r"\1\n" + PONTE, html, count=1, flags=re.I)
    if n != 1:
        novo, n = re.subn(r"(<head[^>]*>)", r"\1\n" + PONTE, html, count=1, flags=re.I)
    if n != 1:
        sys.exit("Não achei o <head> no index.html.")
    DESTINO.mkdir(parents=True, exist_ok=True)
    (DESTINO / "app.html").write_text(novo, encoding="utf-8")
    for nome in ("aerobio.html", "pdf-aerobio.js"):
        shutil.copy2(app / nome, DESTINO / nome)
    if (app / "videos").is_dir():
        shutil.copytree(app / "videos", DESTINO / "videos", dirs_exist_ok=True)
    doc = origem / "entrega-desenvolvedor" / "documento-tecnico.md"
    if doc.is_file():
        DOCS.mkdir(parents=True, exist_ok=True)
        shutil.copy2(doc, DOCS / "documento-tecnico.md")
    # o assistente: avisar se as regras mudaram
    srv = origem / "agente" / "servidor.mjs"
    if srv.is_file():
        m = re.search(r"const REGRAS = `(.*?)`;", srv.read_text(encoding="utf-8"), re.S)
        py = (AQUI.parent / "backend" / "ai" / "treino" / "assistente.py").read_text(encoding="utf-8")
        if m and m.group(1) not in py:
            print("ATENÇÃO: as REGRAS do assistente mudaram no servidor.mjs. Atualize backend/ai/treino/assistente.py.")
    print(f"App de treino atualizado em {DESTINO}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
