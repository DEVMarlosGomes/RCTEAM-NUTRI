"""Regras do módulo de treino (integração FitMaster): planilha, descanso, YouTube, sugestão de carga, métricas e acessos.

Só funções puras: roda sem servidor e sem banco (`pytest backend/tests/test_treino.py`).
"""
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import crm  # noqa: E402
import treino  # noqa: E402


def test_descanso_em_segundos():
    assert treino.descanso_segundos("60s") == 60
    assert treino.descanso_segundos("1 min") == 60
    assert treino.descanso_segundos("1-2 min") == 90
    assert treino.descanso_segundos("1,5") == 90      # número pequeno sem unidade = minutos
    assert treino.descanso_segundos("45") == 45
    assert treino.descanso_segundos("") == 90
    assert treino.descanso_segundos(None, padrao=60) == 60


def test_youtube_vira_embed():
    assert treino.youtube_embed("https://www.youtube.com/watch?v=fG_03xSzT2s") == "https://www.youtube.com/embed/fG_03xSzT2s"
    assert treino.youtube_embed("https://youtu.be/fG_03xSzT2s") == "https://www.youtube.com/embed/fG_03xSzT2s"
    assert treino.youtube_embed("https://youtube.com/shorts/abc123XYZ") == "https://www.youtube.com/embed/abc123XYZ"
    assert treino.youtube_embed("https://vimeo.com/1") == "https://vimeo.com/1"
    assert treino.youtube_embed("  ") is None


def test_planilha_do_fitmaster():
    linhas = [
        {"TREINO": "A", "GRUPO MUSCULAR": "Peito", "EXERCÍCIO": "supino reto", "SÉRIES": "4", "REPETIÇÕES": "8-10",
         "CARGA (ALUNO)": "30", "INTERVALO": "1 min", "MÉTODO": "Drop-set", "OBSERVAÇÃO": "última até a falha", "VÍDEO": "https://youtu.be/fG_03xSzT2s"},
        {"TREINO": "A", "EXERCÍCIO": "crucifixo", "REPETIÇÕES": "12", "SÉRIES": None},
        {"TREINO": None, "EXERCÍCIO": None, "REPETIÇÕES": None},  # linha espaçadora
        {"TREINO": "B", "EXERCÍCIO": "agachamento", "REPETIÇÕES": "10", "SÉRIES": "nan"},
    ]
    dias = treino.dias_da_planilha(linhas)
    assert [d["nome"] for d in dias] == ["A", "B"]
    sup = dias[0]["exercicios"][0]
    assert sup["nome"] == "Supino reto" and sup["series"] == 4 and sup["reps"] == "8-10" and sup["carga"] == "30"
    assert sup["descanso_s"] == 60 and sup["metodo"] == "Drop-set" and sup["video_url"].endswith("/embed/fG_03xSzT2s")
    assert dias[0]["exercicios"][1]["series"] == 3  # vazio → 3
    assert dias[1]["exercicios"][0]["series"] == 3  # "nan" → 3
    assert all(e["id"] for d in dias for e in d["exercicios"])


def test_planilha_sem_coluna_obrigatoria():
    with pytest.raises(ValueError, match="REPETIÇÕES"):
        treino.dias_da_planilha([{"Dia": "A", "Exercicio": "remada"}])
    with pytest.raises(ValueError, match="Nenhum exercício"):
        treino.dias_da_planilha([{"Dia": None, "Exercicio": None, "Reps": None}])


def test_colunas_sem_acento_e_minusculas():
    dias = treino.dias_da_planilha([{"dia": "Upper", "exercicio": "remada", "repeticoes": "10", "descanso": "90s"}])
    assert dias[0]["nome"] == "Upper" and dias[0]["exercicios"][0]["descanso_s"] == 90


def test_metricas_da_sessao():
    regs = [{"series": [{"carga": 30, "reps": 10}, {"carga": 30, "reps": 8}]}, {"series": [{"carga": 0, "reps": 15}]}, {"series": []}]
    m = treino.metricas_sessao(regs)
    assert m == {"volume_kg": 540.0, "reps": 33, "series": 3, "exercicios": 2}


def test_sugestao_de_carga():
    facil = {"dificuldade": 2, "series": [{"carga": 40, "reps": 10}, {"carga": 40, "reps": 10}]}
    s = treino.sugestao_carga([facil, facil, facil], "8-10")
    assert s["atual"] == 40 and s["sugerida"] == 42.5 and s["aumento"] == 2.5
    pesado = treino.sugestao_carga([{"dificuldade": 2, "series": [{"carga": 100, "reps": 10}]}] * 3, "10")
    assert pesado["aumento"] == 5.0 and pesado["sugerida"] == 105.0
    assert treino.sugestao_carga([facil, facil], "8-10") is None                       # poucos registros
    assert treino.sugestao_carga([{**facil, "dificuldade": 4}, facil, facil], "8") is None  # difícil
    assert treino.sugestao_carga([{"dificuldade": 1, "series": [{"carga": 40, "reps": 6}]}] * 3, "8-10") is None  # reps abaixo


def test_proximo_dia_gira():
    dias = [{"id": "a"}, {"id": "b"}, {"id": "c"}]
    assert treino.proximo_dia(dias, None) == "a"
    assert treino.proximo_dia(dias, "a") == "b"
    assert treino.proximo_dia(dias, "c") == "a"
    assert treino.proximo_dia(dias, "x") == "a"
    assert treino.proximo_dia([], "a") is None


def test_acessos_do_crm():
    assert crm.modulos_por_acesso(True, True) == ["dieta", "treino", "feedback_completo"]
    assert crm.modulos_por_acesso(False, True) == ["treino", "feedback_treino"]
    assert crm.acessos_de({"servico": {"tipo": "gold"}}) == {"dieta": True, "treino": True}
    assert crm.acessos_de({"servico": {"tipo": "nutricao", "modulos": ["dieta", "treino", "feedback_completo"]}}) == {"dieta": True, "treino": True}
    assert crm.acessos_de({"servico": {"modulos": []}}) == {"dieta": False, "treino": False}


def test_gasto_estimado():
    assert treino.kcal_estimado(80, 60) == 400          # 5 MET × 80 kg × 1 h
    assert treino.kcal_estimado(80, 300) == 1200        # teto de 3 h
    assert treino.kcal_estimado(80, 5) is None          # menos de 10 min não estima
    assert treino.kcal_estimado(None, 60) is None


def test_ranking():
    assert treino.pontos_ranking(8, 5, 2) == 80 + 25 + 40
    assert treino.nome_ranking("Maria Souza Lima") == "Maria L."
    assert treino.nome_ranking("João") == "João"
    assert treino.nome_ranking(None) == "Aluno"
