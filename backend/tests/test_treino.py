"""Treino no RCTEAM (em volta do app de treino do Rogério): links do YouTube, acessos do CRM e ranking.

Só funções puras: roda sem servidor e sem banco (`pytest backend/tests/test_treino.py`).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import crm  # noqa: E402
import treino  # noqa: E402



def test_youtube_vira_embed():
    assert treino.youtube_embed("https://www.youtube.com/watch?v=fG_03xSzT2s") == "https://www.youtube.com/embed/fG_03xSzT2s"
    assert treino.youtube_embed("https://youtu.be/fG_03xSzT2s") == "https://www.youtube.com/embed/fG_03xSzT2s"
    assert treino.youtube_embed("https://youtube.com/shorts/abc123XYZ") == "https://www.youtube.com/embed/abc123XYZ"
    assert treino.youtube_embed("https://vimeo.com/1") == "https://vimeo.com/1"
    assert treino.youtube_embed("  ") is None








def test_acessos_do_crm():
    assert crm.modulos_por_acesso(True, True) == ["dieta", "treino", "feedback_completo"]
    assert crm.modulos_por_acesso(False, True) == ["treino", "feedback_treino"]
    assert crm.acessos_de({"servico": {"tipo": "gold"}}) == {"dieta": True, "treino": True}
    assert crm.acessos_de({"servico": {"tipo": "nutricao", "modulos": ["dieta", "treino", "feedback_completo"]}}) == {"dieta": True, "treino": True}
    assert crm.acessos_de({"servico": {"modulos": []}}) == {"dieta": False, "treino": False}



def test_ranking():
    assert treino.pontos_ranking(8, 5, 2) == 80 + 25 + 40
    assert treino.nome_ranking("Maria Souza Lima") == "Maria L."
    assert treino.nome_ranking("João") == "João"
    assert treino.nome_ranking(None) == "Aluno"
