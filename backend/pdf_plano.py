"""PDF do plano alimentar no padrão da marca (item 8 dos ajustes do Rogério).

Azul #0081FD e preto; títulos Montserrat (no lugar da Pirulen) e textos DM Sans (no lugar da DIN); topo preto com
logo, PLANO ALIMENTAR e data; resumo preto com kcal e macros; cartões de hidratação e orientações; uma refeição
por cartão com selo do horário e alternativas em pílulas "OU"; faixa preta "Total do dia"; página de orientações
com etiquetas PODE / EVITE / ATÉ 100 G; rodapé preto com @rogeriocostatreinador e nº da página (sem endereço).
Nomes limpos (sem fonte da tabela, sem marca, sem nome científico). Fundo branco para economizar tinta.
"""
import base64
import html
import re
from datetime import datetime
from pathlib import Path
from typing import Optional

AZUL = "#0081FD"
INSTAGRAM = "@rogeriocostatreinador"
_PASTA = Path(__file__).parent / "pdf_marca"


def _img64(nome: str) -> str:
    try:
        return "data:image/png;base64," + base64.b64encode((_PASTA / nome).read_bytes()).decode()
    except OSError:
        return ""


LOGO_BRANCO = _img64("logo_branco.png")
SIMBOLO = _img64("simbolo_azul.png")

# ── nomes limpos para o cliente ────────────────────────────────────────────
_MARCAS = ["Integralmedica", "Integral Medica", "Pullman", "Gallo", "Panco", "Seven Boys", "Wickbold", "Toddy", "Batavo",
           "Parmalat", "Kellogg's", "Kelloggs", "La Sereníssima", "Max Titanium", "Ninho", "Nestlé", "Nestle", "Sadia",
           "Perdigão", "Seara", "Piracanjuba", "Italac", "Vigor", "Danone", "Yoki", "Quaker", "Bauducco", "Growth",
           "Dux", "Probiótica", "Black Skull", "Optimum Nutrition"]
_FONTES = r"\(?\b(TACO|TBCA|IBGE|Tucunduva|USDA)\b\)?"


def nome_limpo(nome: str) -> str:
    n = str(nome or "").replace("®", "").replace("™", "")
    n = re.sub(_FONTES, "", n, flags=re.I)
    for m in _MARCAS:
        n = re.sub(rf"\s*-?\s*\b{re.escape(m)}\b", "", n, flags=re.I)
    # nome científico (gênero + espécie) e "s/ sal, drenado" de tabela
    n = re.sub(r",\s*[A-Z][a-z]+ [a-z]+(?: [A-Z]\.?)?(?:,|$)", ",", n)
    n = re.sub(r"/\s*\d+\s*minutos?", "", n, flags=re.I)
    n = re.sub(r"\s*-\s*$", "", n)
    n = re.sub(r"\s*,\s*,", ",", n)
    n = re.sub(r"[\s,]+$", "", n).strip()
    return n or str(nome or "")


def nome_generico(nome: str) -> str:
    """'Arroz, integral, cozido' → 'Arroz integral cozido' (sem marca, sem vírgulas de tabela)."""
    n = nome_limpo(nome)
    n = re.sub(r"\s*,\s*", " ", n)
    n = re.sub(r"\(a\)|\(o\)", "", n)
    n = re.sub(r"\s+", " ", n).strip()
    return n[:1].upper() + n[1:] if n else n


def _esc(v) -> str:
    return html.escape(str(v if v is not None else ""))


def _num(v, casas=1) -> str:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return "0"
    if abs(f - round(f)) < 0.05:
        return str(int(round(f)))
    return f"{f:.{casas}f}".replace(".", ",")


def _plural(medida: str, qtd: float) -> str:
    m = medida.strip()
    if qtd <= 1:
        return m.lower()
    trocas = [(r"^colher", "colheres"), (r"^unidade", "unidades"), (r"^fatia", "fatias"), (r"^concha", "conchas"),
              (r"^xícara", "xícaras"), (r"^copo", "copos"), (r"^pedaço", "pedaços"), (r"^escumadeira", "escumadeiras"),
              (r"^porção", "porções"), (r"^filé", "filés"), (r"^bife", "bifes"), (r"^pote", "potes")]
    ml = m.lower()
    adjetivos = {"médio": "médios", "medio": "médios", "média": "médias", "grande": "grandes", "pequeno": "pequenos",
                 "pequena": "pequenas", "americano": "americanos", "cheia": "cheias", "cheio": "cheios", "rasa": "rasas", "raso": "rasos"}
    for rx, sub in trocas:
        if re.match(rx, ml):
            ml = re.sub(rx, sub, ml, count=1)
            return " ".join(adjetivos.get(w, w) for w in ml.split(" "))
    return ml


def quantidade(item: dict) -> str:
    medida = str(item.get("medida_nome") or "")
    # líquidos: "200 ml" ou "2 copos médios (480 ml)"
    try:
        q_ml = float(item.get("quantidade") or 0)
    except (TypeError, ValueError):
        q_ml = 0
    if medida.strip().lower() == "ml":
        return f"{_num(q_ml)} ml"
    m_ml = re.search(r"\((\d+(?:[.,]\d+)?)\s*ml\)", medida, re.I)
    if m_ml:
        unidade_ml = float(m_ml.group(1).replace(",", "."))
        nome_medida = re.sub(r"\s*\(.*ml\)\s*$", "", medida, flags=re.I)
        return f"{_num(q_ml)} {_plural(nome_medida, q_ml)} ({_num(q_ml * unidade_ml)} ml)"
    g = item.get("quantidade_g")
    try:
        g = float(g or 0)
    except (TypeError, ValueError):
        g = 0
    unidade = "ml" if "ml" in medida.lower() else "g"
    gramas = f"{_num(g, 0 if g >= 10 else 1)} {unidade}" if g else ""
    if not medida or medida.lower() == "gramas":
        return gramas
    try:
        q = float(item.get("quantidade") or 0)
    except (TypeError, ValueError):
        q = 0
    caseira = f"{_num(q)} {_plural(medida, q)}".strip()
    # "3 unidades (135 g)": medida caseira primeiro, gramas entre parênteses
    return f"{caseira} ({gramas})" if gramas else caseira


# ── orientações: tema e etiqueta ───────────────────────────────────────────
TEMAS = [
    ("Bebidas", "B", r"\b(água|agua|bebida|suco|refrigerante|café|cafe|chá|cha|álcool|alcool|cerveja|vinho|isotônico|hidrata)"),
    ("Calorias livres", "C", r"\b(livre|à vontade|a vontade|tempero|adoçante|adocante|zero|diet|light)"),
    ("Preparo", "P", r"\b(prepar|assad|grelhad|cozid|frit|azeite|óleo|oleo|air ?fryer|forno|refogad|sal\b)"),
    ("Frutas", "F", r"\b(fruta|banana|maçã|maca|mamão|mamao|morango|laranja|uva)"),
    ("Carnes e peixes", "M", r"\b(carne|frango|peixe|patinho|alcatra|ovo|atum|tilápia|tilapia|coxão|coxao|músculo|musculo|lombo|filé|file)"),
    ("Vegetais", "V", r"\b(vegeta|verdura|legume|salada|folha|grupo a|grupo b|brócolis|brocolis|alface)"),
]


def etiqueta(frase: str) -> Optional[str]:
    f = frase.lower()
    if re.search(r"até\s*100\s*g|ate\s*100\s*g", f):
        return "ATÉ 100 G"
    if re.search(r"\b(evit|não |nao |nunca|proib|reduz|limit)", f):
        return "EVITE"
    if re.search(r"\b(pode|liberad|à vontade|a vontade|prefira|use|inclua|consuma|beba)", f):
        return "PODE"
    return None


def tema(titulo: str, texto: str) -> tuple:
    # o título da orientação manda; sem título que bata, vale a frase
    for base in (str(titulo or "").lower(), f"{titulo} {texto}".lower()):
        for nome, letra, rx in TEMAS:
            if re.search(rx, base):
                return nome, letra
    return (titulo.strip() or "Orientações"), (titulo.strip()[:1].upper() or "O")


def _frases(texto: str) -> list:
    partes = re.split(r"\n+|(?<=[.!;])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ•\-])", str(texto or ""))
    return [p.strip(" •-\t") for p in partes if p and p.strip(" •-\t")]


def _pilulas(frase: str) -> Optional[list]:
    """Listas ("Cortes: patinho, alcatra, músculo") viram pílulas."""
    m = re.match(r"^([^:]{3,60}):\s*(.+)$", frase)
    if not m:
        return None
    itens = [i.strip(" .") for i in re.split(r",|;|\s+e\s+", m.group(2)) if i.strip(" .")]
    return [m.group(1).strip(), itens] if len(itens) >= 3 else None


# ── HTML ───────────────────────────────────────────────────────────────────
CSS = f"""
@import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@600;800;900&family=DM+Sans:wght@400;500;700&display=swap');
@page {{ size: A4; margin: 12mm 12mm 20mm 12mm;
  @top-left {{ content: string(cab); font-family: 'Montserrat', Arial, sans-serif; font-size: 7.5pt; font-weight: 800;
    letter-spacing: 1.5pt; color: #000; border-bottom: 1.5pt solid {AZUL}; vertical-align: bottom; padding-bottom: 2mm; }}
  @bottom-left {{ content: "{INSTAGRAM}"; background: #000; color: #fff; font-family: 'DM Sans', Arial, sans-serif; font-size: 8.5pt;
    padding-left: 6mm; margin-bottom: 6mm; }}
  @bottom-center {{ content: ""; background: #000; margin-bottom: 6mm; }}
  @bottom-right {{ content: "Página " counter(page) " de " counter(pages); background: #000; color: #fff; font-family: 'DM Sans', Arial, sans-serif;
    font-size: 8.5pt; padding-right: 6mm; margin-bottom: 6mm; }} }}
@page :first {{ @top-left {{ content: none; border: none; }} }}
* {{ box-sizing: border-box; }}
body {{ font-family: 'DM Sans', Arial, Helvetica, sans-serif; font-size: 10pt; color: #111; margin: 0; }}
h1, h2, h3, .tit {{ font-family: 'Montserrat', Arial, sans-serif; }}
.cab-str {{ string-set: cab content(); height: 0; overflow: hidden; color: transparent; font-size: 1pt; }}
.topo {{ background: #000 url('{SIMBOLO}') no-repeat right 6mm center; background-size: auto 62%; color: #fff; border-radius: 4mm;
  padding: 6mm 36mm 6mm 7mm; position: relative; }}
.topo table {{ width: 100%; border-collapse: collapse; }}
.topo .logo {{ height: 11mm; }}
.topo .pa {{ text-align: right; font-family: 'Montserrat', Arial, sans-serif; font-weight: 900; font-size: 15pt; letter-spacing: 1pt; }}
.topo .data {{ color: {AZUL}; font-weight: 700; font-size: 9pt; letter-spacing: 1pt; margin-top: 1mm; }}
.para {{ margin: 6mm 1mm 4mm; }}
.para .rot {{ font-size: 8pt; color: #666; letter-spacing: 1.5pt; text-transform: uppercase; }}
.para .nome {{ font-family: 'Montserrat', Arial, sans-serif; font-weight: 900; font-size: 18pt; text-transform: uppercase; line-height: 1.1; }}
.para .obj {{ color: {AZUL}; font-weight: 700; margin-top: 1mm; }}
.resumo {{ background: #000; color: #fff; border-radius: 4mm; padding: 5mm 6mm; }}
.ciclo {{ margin: 3mm 0 0; padding: 2.5mm 4mm; border-left: 1.2mm solid #0081FD; background: #F2F7FF; font-size: 9pt; color: #111; }}
.resumo table {{ width: 100%; border-collapse: collapse; }}
.resumo .kcal {{ font-family: 'Montserrat', Arial, sans-serif; font-weight: 900; font-size: 26pt; line-height: 1; }}
.resumo .kcal small {{ font-size: 9pt; font-weight: 600; color: #aaa; }}
.resumo .m {{ text-align: center; }} .resumo .m b {{ display: block; font-size: 13pt; }} .resumo .m span {{ font-size: 7.5pt; color: #aaa; letter-spacing: 1pt; text-transform: uppercase; }}
.barra {{ height: 2.2mm; border-radius: 2mm; overflow: hidden; margin-top: 4mm; background: #222; }}
.barra div {{ height: 100%; float: left; }}
.cards {{ width: 100%; border-collapse: separate; border-spacing: 3mm 0; margin: 4mm -3mm 2mm; }}
.card {{ border: 0.8pt solid #ddd; border-radius: 3mm; padding: 3.5mm 4mm; vertical-align: top; }}
.card .t {{ font-family: 'Montserrat', Arial, sans-serif; font-weight: 800; font-size: 8pt; letter-spacing: 1.2pt; color: {AZUL}; text-transform: uppercase; }}
.card p {{ margin: 1.5mm 0 0; font-size: 9.5pt; }}
.ref {{ border: 0.8pt solid #ddd; border-radius: 3.5mm; margin-top: 4mm; page-break-inside: avoid; }}
.ref .h {{ padding: 3mm 4mm; border-bottom: 0.8pt solid #eee; }}
.ref .h table {{ width: 100%; border-collapse: collapse; }}
.selo {{ display: inline-block; background: {AZUL}; color: #fff; font-weight: 700; font-size: 9pt; border-radius: 2mm; padding: 0.8mm 2.5mm; margin-right: 2.5mm; }}
.ref .nome {{ font-family: 'Montserrat', Arial, sans-serif; font-weight: 800; font-size: 11pt; text-transform: uppercase; }}
.ref .mac {{ text-align: right; font-size: 8pt; color: #555; white-space: nowrap; }} .ref .mac b {{ color: #000; font-size: 9.5pt; }}
.al {{ width: 100%; border-collapse: collapse; }}
.al td {{ padding: 2mm 4mm; border-bottom: 0.5pt solid #f0f0f0; vertical-align: top; }}
.al .q {{ text-align: right; white-space: nowrap; font-weight: 700; width: 38%; }}
.ou {{ margin-top: 1.2mm; }}
.pil {{ display: inline-block; border: 0.8pt solid {AZUL}; border-radius: 10mm; padding: 0.6mm 2.4mm; margin: 0.8mm 1.2mm 0 0; font-size: 8.5pt; color: #333; }}
.pil b {{ color: {AZUL}; font-size: 7.5pt; margin-right: 1mm; }} .pil strong {{ color: #000; }}
.obsal {{ font-size: 8.5pt; color: #666; font-style: italic; margin-top: 0.8mm; }}
.opc {{ padding: 2mm 4mm 0; font-size: 8pt; font-weight: 800; color: {AZUL}; letter-spacing: 1pt; }}
.robs {{ background: #f2f2f2; padding: 2.5mm 4mm; font-size: 9pt; color: #333; border-radius: 0 0 3.5mm 3.5mm; }}
.total {{ background: #000; color: #fff; border-radius: 3.5mm; padding: 4mm 5mm; margin-top: 5mm; page-break-inside: avoid; }}
.total table {{ width: 100%; border-collapse: collapse; }}
.total .tit {{ font-weight: 900; font-size: 11pt; letter-spacing: 1pt; }}
.orient {{ page-break-before: always; }}
.orient h2 {{ font-weight: 900; font-size: 16pt; text-transform: uppercase; margin: 0 0 4mm; }}
.oc {{ border: 0.8pt solid #ddd; border-radius: 3.5mm; padding: 3.5mm 4mm; margin-bottom: 3.5mm; page-break-inside: avoid; }}
.oc .ic {{ display: inline-block; width: 7mm; height: 7mm; line-height: 7mm; text-align: center; border-radius: 50%; background: {AZUL}; color: #fff;
  font-family: 'Montserrat', Arial, sans-serif; font-weight: 900; font-size: 9pt; margin-right: 2.5mm; }}
.oc .tt {{ font-family: 'Montserrat', Arial, sans-serif; font-weight: 800; font-size: 10.5pt; text-transform: uppercase; }}
.oc ul {{ list-style: none; margin: 2.5mm 0 0; padding: 0; }}
.oc li {{ margin: 1.6mm 0; font-size: 9.5pt; }}
.tag {{ display: inline-block; font-size: 7pt; font-weight: 800; letter-spacing: 0.8pt; border-radius: 1.5mm; padding: 0.4mm 1.8mm; margin-right: 2mm; color: #fff; }}
.tag.pode {{ background: {AZUL}; }} .tag.evite {{ background: #000; }} .tag.ate {{ background: #fff; color: #000; border: 0.8pt solid #000; }}
"""


def _macros(t: dict, compacto=False) -> str:
    k = _num(t.get("energia_kcal"), 0)
    if compacto:
        return f'<b>{k} kcal</b><br/>P {_num(t.get("proteinas_g"))} g · C {_num(t.get("carboidratos_g"))} g · G {_num(t.get("lipidios_g"))} g'
    return k


def _alimentos(itens: list, com_ou: bool) -> str:
    linhas = ""
    for it in itens or []:
        nome = nome_limpo(it.get("nome") or it.get("alimento_nome") or "")
        if not nome:
            continue
        extra = ""
        subs = [s for s in (it.get("substitutos") or []) if (s.get("nome") or s.get("alimento_nome"))]
        if com_ou and subs:
            extra += '<div class="ou">' + "".join(
                f'<span class="pil"><b>OU</b><strong>{_esc(nome_limpo(s.get("nome") or s.get("alimento_nome")))}</strong> · {_esc(quantidade(s))}</span>'
                for s in subs) + "</div>"
        if (it.get("observacao") or "").strip():
            extra += f'<div class="obsal">{_esc(it["observacao"])}</div>'
        linhas += f'<tr><td>{_esc(nome)}{extra}</td><td class="q">{_esc(quantidade(it))}</td></tr>'
    return f'<table class="al">{linhas}</table>' if linhas else ""


def _bloco_ciclo(paciente: dict, plano: dict, hoje: datetime) -> str:
    """Ciclo de carbo (cid1/cic1): qual dieta é esta, em que dias usar e o que vale hoje."""
    import ciclos as ciclos_mod
    ciclo = paciente.get("ciclo_carbo")
    tipo = plano.get("ciclo_tipo")
    if not ciclo or not tipo:
        return ""
    partes = [f"<b>{_esc(ciclos_mod.rotulo_tipo(ciclo, tipo))}</b>"]
    dias = ciclos_mod.dias_do_tipo(ciclo, tipo)
    if dias:
        partes.append("use em: " + ", ".join(ciclos_mod.NOME_DIA[d] for d in dias))
    sit = ciclos_mod.situacao(ciclo, hoje.date())
    if sit:
        partes.append(f"hoje: {_esc(sit.get('texto'))}")
    return f'<div class="ciclo">CICLO DE CARBOIDRATO · {" · ".join(partes)}</div>'


# ── PDF do plano (2ª etapa · pdf1): página 1 para a geladeira; depois refeições com "Ou:", sem marcas ──
CSS_PDF1 = f"""
@page {{ size: A4; margin: 16mm 12mm 22mm 12mm;
  @top-left {{ content: string(cab); font-family: 'Montserrat', Arial, sans-serif; font-size: 7.5pt; font-weight: 800;
    letter-spacing: 1.5pt; color: #000; border-bottom: 1.5pt solid {AZUL}; vertical-align: bottom; padding-bottom: 2mm; }}
  @bottom-left {{ content: "{INSTAGRAM}"; background: #000; color: #fff; font-family: 'DM Sans', Arial, sans-serif; font-size: 8.5pt;
    padding-left: 6mm; margin-bottom: 6mm; }}
  @bottom-center {{ content: ""; background: #000; margin-bottom: 6mm; }}
  @bottom-right {{ content: string(rod) " · pág. " counter(page) "/" counter(pages); background: #000; color: #fff;
    font-family: 'DM Sans', Arial, sans-serif; font-size: 8.5pt; padding-right: 6mm; margin-bottom: 6mm; }} }}
@page :first {{ margin-top: 10mm; @top-left {{ content: none; border: none; }} }}
.rod-str {{ string-set: rod content(); height: 0; overflow: hidden; color: transparent; font-size: 1pt; }}
.topo .sub {{ color: {AZUL}; font-weight: 800; font-size: 7pt; letter-spacing: 1.2pt; margin-top: 1mm; white-space: nowrap; }}
.gel-cab {{ width: 100%; border-collapse: collapse; margin: 5mm 0 3mm; }}
.gel-cab .nome {{ font-family: 'Montserrat', Arial, sans-serif; font-weight: 900; font-size: 17pt; text-transform: uppercase; line-height: 1.1; }}
.gel-cab .para {{ margin: 1mm 0 0; font-size: 9.5pt; color: #444; }}
.gel-cab .dir {{ text-align: right; vertical-align: top; white-space: nowrap; }}
.gel-cab .kcal {{ font-family: 'Montserrat', Arial, sans-serif; font-weight: 900; font-size: 20pt; line-height: 1; }}
.gel-cab .kcal small {{ font-size: 8.5pt; color: #666; font-weight: 600; }}
.gel-cab .agua {{ font-size: 9pt; color: {AZUL}; font-weight: 700; margin-top: 1.5mm; }}
.gel {{ width: 100%; border-collapse: collapse; }}
.gel td {{ border-top: 0.8pt solid #e3e3e3; padding: 2.6mm 2mm; vertical-align: top; }}
.gel .h {{ width: 23mm; font-family: 'Montserrat', Arial, sans-serif; font-weight: 900; font-size: 15pt; color: {AZUL}; line-height: 1; }}
.gel .n {{ font-family: 'Montserrat', Arial, sans-serif; font-weight: 800; font-size: 10pt; text-transform: uppercase; margin-bottom: 1mm; }}
.gel .a {{ font-size: 9.5pt; line-height: 1.45; }}
.gel tr {{ page-break-inside: avoid; }}
.gel-nota {{ margin-top: 4mm; font-size: 9pt; color: #555; font-weight: 700; }}
.quebra {{ page-break-before: always; }}
.p2 .nome-az {{ font-family: 'Montserrat', Arial, sans-serif; font-weight: 900; font-size: 16pt; color: {AZUL}; text-transform: uppercase; }}
.p2 .para {{ font-size: 9.5pt; color: #444; margin: 0.5mm 0 3.5mm; }}
.box {{ border: 0.8pt solid #ddd; border-radius: 3mm; padding: 3mm 4mm; margin-bottom: 3.5mm; page-break-inside: avoid; }}
.box .t {{ font-family: 'Montserrat', Arial, sans-serif; font-weight: 800; font-size: 8pt; letter-spacing: 1.2pt; color: {AZUL}; text-transform: uppercase; }}
.box p {{ margin: 1.2mm 0 0; font-size: 9.5pt; }}
.rn table {{ width: 100%; border-collapse: collapse; margin-top: 2mm; }}
.rn td {{ text-align: center; font-size: 8pt; color: #555; text-transform: uppercase; letter-spacing: 0.6pt; }}
.rn td b {{ display: block; font-size: 13pt; color: #000; text-transform: none; letter-spacing: 0; }}
.rn .k b {{ font-family: 'Montserrat', Arial, sans-serif; font-weight: 900; font-size: 18pt; }}
.rn .pt b {{ color: {AZUL}; }} .rn .gd b {{ color: #8A8F96; }}
.rn .barra {{ height: 2.4mm; border-radius: 2mm; overflow: hidden; margin-top: 3mm; background: #eee; }}
.rn .barra div {{ height: 100%; float: left; }}
.rf {{ border: 0.8pt solid #ddd; border-radius: 3mm; margin-top: 3.5mm; page-break-inside: avoid; overflow: hidden; }}
.rf .hd {{ width: 100%; border-collapse: collapse; background: #000; color: #fff; }}
.rf .hd td {{ padding: 2.6mm 4mm; }}
.rf .hd .hr {{ font-family: 'Montserrat', Arial, sans-serif; font-weight: 900; font-size: 12pt; color: {AZUL}; white-space: nowrap; width: 1%; }}
.rf .hd .nm {{ font-family: 'Montserrat', Arial, sans-serif; font-weight: 800; font-size: 10.5pt; text-transform: uppercase; }}
.rf .hd .mc {{ text-align: right; font-size: 7.5pt; color: #bbb; white-space: nowrap; }} .rf .hd .mc b {{ color: #fff; font-size: 8.5pt; }}
.it {{ width: 100%; border-collapse: collapse; }}
.it td {{ padding: 2.2mm 4mm; border-bottom: 0.5pt solid #f0f0f0; vertical-align: top; }}
.it .ali {{ width: 50%; }} .it .ali b {{ font-size: 10pt; }} .it .ali .qt {{ font-size: 9pt; color: #444; margin-top: 0.4mm; }}
.it .ali .ob {{ font-size: 8.5pt; color: #777; font-style: italic; }}
.it .alt {{ width: 50%; font-size: 8.8pt; color: #333; text-align: left; }} .it .alt div {{ margin-bottom: 0.6mm; }} .it .alt b {{ color: {AZUL}; }}
.rf .opt {{ padding: 2mm 4mm 0; font-size: 7.5pt; font-weight: 800; letter-spacing: 1pt; color: {AZUL}; }}
.rf .obs {{ margin: 2.5mm 4mm 3mm; background: #f4f4f4; border-radius: 2mm; padding: 2mm 3mm; font-size: 9pt; }}
.rf .obs .t {{ font-size: 7.5pt; font-weight: 800; letter-spacing: 1.2pt; color: #000; display: block; margin-bottom: 0.6mm; }}
"""


def _dieta_para(paciente: dict, plano: dict) -> str:
    """'todos os dias' ou, com ciclo de carbo, o tipo do dia: 'Dia alto · Seg, Qua, Sex'."""
    import ciclos as ciclos_mod
    ciclo, tipo = paciente.get("ciclo_carbo"), plano.get("ciclo_tipo")
    if not ciclo or not tipo:
        return "todos os dias"
    curto = {"seg": "Seg", "ter": "Ter", "qua": "Qua", "qui": "Qui", "sex": "Sex", "sab": "Sáb", "dom": "Dom"}
    rot = ciclos_mod.rotulo_tipo(ciclo, tipo) or tipo
    rot = {"Carbo alto": "Dia alto", "Carbo médio": "Dia médio", "Carbo baixo": "Dia baixo"}.get(rot, rot)
    dias = ciclos_mod.dias_do_tipo(ciclo, tipo)
    return f"{rot} · {', '.join(curto.get(d, d) for d in dias)}" if dias else rot


def _agua_texto(plano: dict, paciente: dict) -> str:
    pd = plano.get("prescricao_dietetica") or {}
    try:
        lmin, lmax = float(pd.get("agua_min_ml") or 0) / 1000, float(pd.get("agua_max_ml") or 0) / 1000
    except (TypeError, ValueError):
        lmin = lmax = 0
    if lmin and lmax:
        return f"{_num(lmin)} a {_num(lmax)} litros por dia"
    if lmin or lmax:
        return f"{_num(lmin or lmax)} litros por dia"
    return "3 a 5 litros por dia"


def _itens_validos(itens: list) -> list:
    return [it for it in itens or [] if nome_generico(it.get("nome") or it.get("alimento_nome") or "")]


def _linha_geladeira(it: dict) -> str:
    return f"{_esc(nome_generico(it.get('nome') or it.get('alimento_nome')))} · {_esc(quantidade(it))}"


def _tabela_itens(itens: list, com_ou: bool) -> str:
    linhas = ""
    for it in _itens_validos(itens):
        ob = f'<div class="ob">{_esc(it["observacao"])}</div>' if (it.get("observacao") or "").strip() else ""
        subs = [s for s in (it.get("substitutos") or []) if (s.get("nome") or s.get("alimento_nome"))] if com_ou else []
        ou = "".join(f'<div><b>Ou:</b> {_esc(nome_generico(s.get("nome") or s.get("alimento_nome")))} · {_esc(quantidade(s))}</div>' for s in subs)
        linhas += (f'<tr><td class="ali"><b>{_esc(nome_generico(it.get("nome") or it.get("alimento_nome")))}</b><div class="qt">{_esc(quantidade(it))}</div>{ob}</td>'
                   f'<td class="alt">{ou}</td></tr>')
    return f'<table class="it">{linhas}</table>' if linhas else ""


def html_plano(paciente: dict, plano: dict, opcoes: Optional[dict] = None, hoje: Optional[datetime] = None) -> str:
    o = {"ou": True, "macros": True, "orientacoes": True, "total": True, "versao": None, **(opcoes or {})}
    hoje = hoje or datetime.now()
    t = plano.get("totais_dia") or {}
    kcal = float(t.get("energia_kcal") or 0)
    p, c, g, fib = (float(t.get(k) or 0) for k in ("proteinas_g", "carboidratos_g", "lipidios_g", "fibras_g"))
    pct = lambda grama, f: round(grama * f / kcal * 100) if kcal else 0  # noqa: E731
    nome_pac = paciente.get("nome") or ""
    versao = f"Plano v{o['versao']}" if o.get("versao") else "Plano"
    para = _dieta_para(paciente, plano)
    agua = _agua_texto(plano, paciente)
    refeicoes = [r for r in plano.get("refeicoes") or [] if _itens_validos(r.get("alimentos")) or (r.get("nome") or "").strip()]
    logo = f"<img class=logo src={LOGO_BRANCO} />" if LOGO_BRANCO else "<b>ROGÉRIO COSTA</b>"

    corpo = f'<div class="rod-str">{_esc(versao)} · {hoje.strftime("%d/%m/%Y")}</div>'
    # Página 1 — resumo do dia para a geladeira (sem alternativas)
    corpo += (f'<div class="topo"><table><tr><td>{logo}</td><td class="pa">PLANO ALIMENTAR'
              f'<div class="sub">RESUMO DO DIA · PARA A GELADEIRA</div></td></tr></table></div>')
    corpo += (f'<table class="gel-cab"><tr><td><div class="nome">{_esc(nome_pac)}</div><div class="para">Dieta para: <b>{_esc(para)}</b></div></td>'
              f'<td class="dir"><div class="kcal">{_num(kcal, 0)} <small>kcal</small></div><div class="agua">Água: {_esc(agua)}</div></td></tr></table>')
    linhas = ""
    for r in refeicoes:
        itens = "<br/>".join(_linha_geladeira(it) for it in _itens_validos(r.get("alimentos")))
        linhas += (f'<tr><td class="h">{_esc((r.get("horario") or "").strip()[:5])}</td>'
                   f'<td><div class="n">{_esc(r.get("nome") or "Refeição")}</div><div class="a">{itens}</div></td></tr>')
    corpo += f'<table class="gel">{linhas}</table><div class="gel-nota">Substituições e orientações completas nas próximas páginas.</div>'

    # Página 2 em diante — refeições completas
    corpo += f'<div class="quebra p2"><div class="cab-str">PLANO ALIMENTAR · {hoje.strftime("%d.%m.%Y")} · {_esc(versao.upper().replace("PLANO V", "PLANO v"))}</div>'
    corpo += f'<div class="nome-az">{_esc(nome_pac)}</div><div class="para">Dieta para: <b>{_esc(para)}</b>{" · " + _esc(plano.get("objetivo")) if plano.get("objetivo") else ""}</div>'
    corpo += f'<div class="box"><span class="t">Orientações</span><p>Água: {_esc(agua)}, distribuídos ao longo do dia.</p></div>'
    pp, pc = pct(p, 4), pct(c, 4)
    pg = max(0, 100 - pp - pc) if kcal else 0
    corpo += (f'<div class="box rn"><span class="t">Resumo nutricional da dieta</span><table><tr>'
              f'<td class="k"><b>{_num(kcal, 0)}</b>kcal</td><td class="pt"><b>{_num(p, 0)} g</b>Proteínas · {pp}%</td>'
              f'<td><b>{_num(c, 0)} g</b>Carboidratos · {pc}%</td><td class="gd"><b>{_num(g, 0)} g</b>Gorduras · {pg}%</td>'
              f'<td><b>{_num(fib, 0)} g</b>Fibras</td></tr></table>'
              f'<div class="barra"><div style="width:{pp}%;background:{AZUL}"></div><div style="width:{pc}%;background:#000"></div>'
              f'<div style="width:{pg}%;background:#9AA3AE"></div></div></div>')
    for r in refeicoes:
        tt = r.get("totais") or {}
        mac = (f'<td class="mc"><b>{_num(tt.get("energia_kcal"), 0)}</b> kcal · Prot <b>{_num(tt.get("proteinas_g"), 0)}</b> · Carb <b>{_num(tt.get("carboidratos_g"), 0)}</b>'
               f' · Gord <b>{_num(tt.get("lipidios_g"), 0)}</b> · Fibras <b>{_num(tt.get("fibras_g"), 0)}</b></td>') if o["macros"] else ""
        corpo += (f'<div class="rf"><table class="hd"><tr><td class="hr">{_esc((r.get("horario") or "").strip()[:5])}</td>'
                  f'<td class="nm">{_esc(r.get("nome") or "Refeição")}</td>{mac}</tr></table>{_tabela_itens(r.get("alimentos"), o["ou"])}')
        if o["ou"]:
            for i, op in enumerate(r.get("opcoes") or [], 2):
                tab = _tabela_itens(op.get("alimentos"), True)
                if tab:
                    corpo += f'<div class="opt">OU · OPÇÃO {i}</div>{tab}'
        if (r.get("observacao") or "").strip():
            corpo += f'<div class="obs"><span class="t">OBSERVAÇÕES</span>{_esc(r["observacao"])}</div>'
        corpo += "</div>"
    if o["total"]:
        corpo += (f'<div class="total"><table><tr><td class="tit">TOTAL DO DIA</td>'
                  f'<td style="text-align:right"><b style="font-size:13pt">{_num(kcal, 0)} kcal</b> &nbsp; Prot {_num(p, 0)} g · Carb {_num(c, 0)} g · Gord {_num(g, 0)} g · Fibras {_num(fib, 0)} g</td></tr></table></div>')
    for ls in [x for x in (plano.get("listas_substituicao") or []) if x.get("alimentos")]:
        corpo += (f'<div class="rf"><table class="hd"><tr><td class="nm">Lista de substituição · {_esc(ls.get("nome") or "")}</td></tr></table>'
                  f'{_tabela_itens(ls["alimentos"], False)}</div>')
    corpo += "</div>"

    # Orientações por tema (água já está no quadro acima)
    blocos_or = [(r.get("titulo") or "", r.get("texto") or "") for r in (plano.get("recomendacoes") or []) if (r.get("titulo") or r.get("texto") or "").strip()]
    blocos_or += [(x.get("titulo") or "", x.get("conteudo") or "") for x in (plano.get("orientacoes") or [])]
    if (plano.get("observacoes") or "").strip():
        blocos_or.append(("Orientações", plano["observacoes"]))
    if o["orientacoes"] and blocos_or:
        por_tema = {}
        for titulo, texto in blocos_or:
            for f in _frases(texto):
                if re.search(r"\b(litros?|ml)\b.*\bágua\b|\bágua\b.*\b(litros?|ml)\b", f, re.I):
                    continue  # água num quadro só
                nome_t, letra = tema(titulo, f)
                por_tema.setdefault((nome_t, letra), []).append(f)
        if por_tema:
            corpo += '<div class="orient"><h2>Orientações do plano</h2>'
            for (nome_t, letra), frases in por_tema.items():
                itens = ""
                for f in frases:
                    pil = _pilulas(f)
                    tag = etiqueta(f)
                    classe = {"PODE": "pode", "EVITE": "evite", "ATÉ 100 G": "ate"}.get(tag or "")
                    tag_html = f'<span class="tag {classe}">{tag}</span>' if tag else ""
                    if pil:
                        itens += f'<li>{tag_html}<b>{_esc(pil[0])}:</b> ' + "".join(f'<span class="pil">{_esc(x)}</span>' for x in pil[1]) + "</li>"
                    else:
                        itens += f"<li>{tag_html}{_esc(f)}</li>"
                corpo += f'<div class="oc"><span class="ic">{_esc(letra)}</span><span class="tt">{_esc(nome_t)}</span><ul>{itens}</ul></div>'
            corpo += "</div>"
    return f'<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><style>{CSS}{CSS_PDF1}</style></head><body>{corpo}</body></html>'


# ── Relatório "Sua evolução" (Comparativo), no mesmo visual do plano ───────
_INDICADORES_EVOL = [
    ("Peso", lambda e: e.get("peso"), "kg"),
    ("% de gordura", lambda e: (e.get("composicao") or {}).get("pct_gordura"), "%"),
    ("Massa magra", lambda e: (e.get("composicao") or {}).get("massa_magra"), "kg"),
    ("Massa gorda", lambda e: (e.get("composicao") or {}).get("massa_gorda"), "kg"),
    ("Cintura", lambda e: (e.get("perimetria") or {}).get("cintura"), "cm"),
    ("Abdômen", lambda e: (e.get("perimetria") or {}).get("abdomen"), "cm"),
    ("Quadril", lambda e: (e.get("perimetria") or {}).get("quadril"), "cm"),
    ("Braço contraído", lambda e: (e.get("perimetria") or {}).get("braco_contraido_d"), "cm"),
    ("Coxa", lambda e: (e.get("perimetria") or {}).get("coxa_d"), "cm"),
]


def _data_aval(e: dict) -> str:
    v = str(e.get("data_avaliacao") or e.get("created_at") or "")[:10]
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})", v)
    return f"{m.group(3)}/{m.group(2)}/{m.group(1)}" if m else "—"


def html_evolucao(paciente: dict, a: dict, b: dict, fotos: Optional[list] = None, hoje: Optional[datetime] = None) -> str:
    hoje = hoje or datetime.now()
    hip = bool(re.search(r"hipertrof|ganho|massa|bulking", str(paciente.get("objetivo") or ""), re.I))
    bom_sobe = {"Peso": hip, "% de gordura": False, "Massa magra": True, "Massa gorda": False, "Cintura": False,
                "Abdômen": False, "Quadril": None, "Braço contraído": True, "Coxa": True}
    linhas = ""
    destaques = []
    for rot, fn, un in _INDICADORES_EVOL:
        try:
            va, vb = fn(a), fn(b)
            va = float(va) if va not in (None, "") else None
            vb = float(vb) if vb not in (None, "") else None
        except (TypeError, ValueError):
            va = vb = None
        if va is None and vb is None:
            continue
        d = (vb - va) if va is not None and vb is not None else None
        seta = "—" if d is None or abs(d) < 0.05 else ("▲" if d > 0 else "▼")
        sentido = bom_sobe.get(rot)
        cor = "#111"
        if d is not None and abs(d) >= 0.05 and sentido is not None:
            cor = "#0a8f4e" if (d > 0) == sentido else "#d64545"
            if (d > 0) == sentido:
                destaques.append(f"{rot}: {'+' if d > 0 else '−'}{_num(abs(d))} {un}")
        fa = f"{_num(va)} {un}" if va is not None else "não medido"
        fb = f"{_num(vb)} {un}" if vb is not None else "não medido"
        fd = f"{_num(abs(d))} {un}" if d is not None else ""
        linhas += (f"<tr><td>{_esc(rot)}</td><td class='q'>{fa}</td><td class='q'>{fb}</td>"
                   f"<td class='q' style='color:{cor}'>{seta} {fd}</td></tr>")
    nome = paciente.get("nome") or ""
    logo = f"<img class=logo src={LOGO_BRANCO} />" if LOGO_BRANCO else "<b>ROGÉRIO COSTA</b>"
    corpo = f'<div class="cab-str">SUA EVOLUÇÃO · {_esc(nome.upper())}</div>'
    corpo += (f'<div class="topo"><table><tr><td>{logo}</td>'
              f'<td class="pa">SUA EVOLUÇÃO<div class="data">{hoje.strftime("%d/%m/%Y")}</div></td></tr></table></div>')
    objetivo = f" · {_esc(paciente.get('objetivo'))}" if paciente.get("objetivo") else ""
    corpo += (f'<div class="para"><div class="rot">Relatório de</div><div class="nome">{_esc(nome)}</div>'
              f'<div class="obj">{_data_aval(a)} → {_data_aval(b)}{objetivo}</div></div>')
    if destaques:
        corpo += ('<div class="resumo"><div style="font-family:Montserrat,Arial;font-weight:800;letter-spacing:1pt;font-size:9pt;color:#0081FD">CONQUISTAS</div>'
                  + "".join(f'<div style="font-size:12pt;font-weight:700;margin-top:1.5mm">{_esc(x)}</div>' for x in destaques[:4]) + "</div>")
    corpo += (f'<div class="ref"><div class="h"><span class="nome">Comparativo</span></div><table class="al">'
              f'<tr><td><b>Indicador</b></td><td class="q">{_data_aval(a)}</td><td class="q">{_data_aval(b)}</td><td class="q">Diferença</td></tr>'
              f'{linhas}</table></div>')
    # 4 posições; a foto antiga "lado" conta como lado direito
    por = {(f.get("avaliacao_id"), "lado_direito" if f.get("pose") == "lado" else f.get("pose")): f.get("data_url") for f in (fotos or [])}
    poses = (("frente", "Frente"), ("costas", "Costas"), ("lado_direito", "Lado dir."), ("lado_esquerdo", "Lado esq."))
    if any(por.get((x["id"], pose)) for x in (a, b) for pose, _ in poses):
        linhas_fotos = ""
        for par in (poses[:2], poses[2:]):
            celulas = ""
            for pose, rot in par:
                for x in (a, b):
                    url = por.get((x["id"], pose))
                    img = f'<img src="{url}" style="width:100%;border-radius:2mm"/>' if url else '<div style="height:30mm;background:#f2f2f2;border-radius:2mm"></div>'
                    celulas += (f'<td style="width:25%;padding:1mm;vertical-align:top;text-align:center;font-size:7.5pt;color:#666">'
                                f"{img}{rot} · {_data_aval(x)}</td>")
            linhas_fotos += f"<tr>{celulas}</tr>"
        corpo += f'<div class="ref" style="padding:3mm"><div class="nome" style="margin-bottom:2mm">FOTOS</div><table style="width:100%">{linhas_fotos}</table></div>'
    corpo += '<p style="margin-top:6mm;font-size:9.5pt;color:#444">Continue firme no plano. Qualquer dúvida, é só chamar no WhatsApp.</p>'
    return f'<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><style>{CSS}</style></head><body>{corpo}</body></html>'
