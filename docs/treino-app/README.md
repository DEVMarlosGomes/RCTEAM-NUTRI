# App de treino do Rogério dentro do RCTEAM (um treino só, um app só)

O Rogério entregou o app de treino como **protótipo completo e aprovado** (pasta "APP-TREINO OFICIAL", 22/12/2026). O documento técnico dele está em [documento-tecnico.md](documento-tecnico.md). O protótipo é a especificação: o que ele faz na tela é o que o produto faz.

**Decisão:** o protótipo entra **sem alterar uma linha do código dele**. Uma ponte (`frontend/public/treino-app/ponte.js`) troca o armazenamento do navegador pelo RCTEAM: banco, login, vídeos e assistente. Quando o Rogério mandar uma versão nova, basta rodar o script de atualização (abaixo).

**Um treino só (dez/2026):** o app de treino do Rogério **é** o treino do RCTEAM. O módulo de treino anterior (fichas, biblioteca, séries, deload, troca de exercício, volume semanal) foi apagado; o que só existia nele e não estava no protótipo veio para cá: **horário do treino com lembrete** e **vídeo de execução** comentado pelo Rogério. O histórico do FitMaster continua na ficha, só leitura.

## Onde fica cada parte

| Parte | Onde |
|---|---|
| Protótipo (personal + aluno) | `frontend/public/treino-app/app.html` (= `app/index.html` do Rogério + 1 linha com a ponte) |
| Aeróbio/HIIT e PDF | `frontend/public/treino-app/aerobio.html`, `pdf-aerobio.js` (iguais aos dele) |
| Carregador | `frontend/public/treino-app/index.html`: busca o estado no servidor (que pode estar acordando), grava as configurações e abre o `app.html` |
| Ponte | `frontend/public/treino-app/ponte.js` |
| Servidor | `backend/treino_app.py` (rotas `/api/treino-app/*`) |
| Assistente de IA | `backend/ai/treino/assistente.py` (porte do `agente/servidor.mjs`; as REGRAS dele copiadas literalmente) |
| Telas do app dentro do app do aluno | `frontend/src/components/evonut/paciente/TreinoEmbutido.jsx` (`EmbedTreino` e a aba `TreinoTab`) |
| Horário, vídeo de execução, histórico do FitMaster | `backend/treino.py` (enxuto) |
| Script de atualização | `frontend/scripts/atualizar_treino_app.py` |

## Como entra cada um

- **Rogério:** menu **Treino › App de treino**, que abre em página inteira com o botão "← RCTEAM" para voltar. Na ficha do paciente, a aba **Treino** tem "Abrir a ficha no app de treino", que vai direto à ficha daquele aluno.
- **Aluno: tudo num app só.** Uma barra de baixo só (Hoje, Dieta, Treino, Evolução, Feedback…). As telas do protótipo entram embutidas (`?embed=`), sem a barra de abas dele:
  - **Hoje** (`embed=painel`): a refeição e o treino do dia juntos; o painel do treino tem altura automática;
  - **Treino** (`embed=treino`): as telas de treino do Rogério, com o horário do treino (lembrete no celular) e "Vídeo da execução" no topo;
  - **Evolução** (`embed=evolucao`): Corpo (medidas e avaliações) | Cargas (evolução do app de treino);
  - um toque que leva a outra área (ex.: "começar treino" no Hoje) avisa o app (`postMessage` `rcIr`) e troca a aba;
  - o aluno vê só os próprios dados; a barra de simulação e as rotas do personal não aparecem.
- **Quem pode usar:** só quem tem o **treino ligado no CRM** (Gold, Training ou ligado à mão). Sem isso, o servidor responde 403 e o carregador mostra o aviso.

## Dados (seção 6 do documento técnico)

- **Alunos:**
  - cada aluno do protótipo (o objeto inteiro dele) fica em `treino_app_alunos.doc`, ligado ao paciente (`paciente_id`);
  - paciente com treino ligado entra sozinho, já preenchido: nome, WhatsApp, sexo, nascimento, peso, plano, início e objetivo. O id dele é `p` + id do paciente;
  - "Novo aluno" no protótipo vira paciente do RCTEAM, com serviço Training ou Gold pelo plano escolhido;
  - nome, WhatsApp, plano e início alterados no protótipo também mudam o cadastro e o serviço do paciente;
  - excluir no protótipo só tira o aluno do app de treino; o paciente continua no RCTEAM.
- **Gravação por diferença:**
  - a ponte manda só os campos que mudaram (`PUT /api/treino-app/alunos/{id}` com `patch` e `remover`), então o Rogério e o aluno não apagam o que o outro gravou;
  - relatórios semanais são mesclados por data, e "lido" nunca volta a falso;
  - a tela atualiza a cada 15 s e quando a aba volta ao foco.
- **Aluno:**
  - **grava só** `cargas`, `feitos`, `checkins`, `ultimoTreino`, `rels`, `aeroF`, `atr`, `atp` e `aulasFeitas`; o resto é ignorado no servidor;
  - **não recebe** `lesoes`, `obs` (anotações internas) nem `aerof` (estado técnico da ferramenta aeróbia).
- **Configurações do personal** (`treino_app_config`): exercícios próprios, músculo dos exercícios, modelos, frases, números extras, vídeos das técnicas, WhatsApp, segundos por repetição e conta de kcal. O aluno recebe só as que mudam a tela dele; a conta de kcal não, porque ele vê a média.
- **Vídeos dos exercícios:** saem do IndexedDB e vão para o GridFS (`treino_app_videos`), com limite de 100 MB, envio em pedaços e link assinado. O aluno vê os vídeos do Rogério em qualquer aparelho.
- **Assistente:**
  - `POST /api/treino-app/ajuste`, só para o personal;
  - chave `ANTHROPIC_API_KEY` só no servidor;
  - modelo `claude-opus-5-5`, saída estruturada, fallback automático em caso de recusa;
  - o erro sempre volta como `{erro}`, que é o formato que o protótipo lê.
- **Segurança das mensagens:** a ponte só deixa passar `postMessage` do próprio site, como pede a seção 9.5 do documento técnico.

## Ligado ao resto do RCTEAM

O objeto do aluno no app de treino é a fonte única. Ele alimenta:
- **Hoje:** treino do dia (por `treino.rot.mapa`), feito hoje, horário, pré e pós-treino;
- **lembrete "Hora do treino"** e aviso **"Treino novo"** (sai quando o Rogério muda os treinos ou a rotina; no máximo um a cada 3 h, porque o protótipo grava a cada edição). Para quem só tem treino, o primeiro treino leva o funil a **Plano entregue**;
- **feedback semanal, um só:** as perguntas do relatório semanal do protótipo (treinos e motivo, cargas, intensidade, recuperação, dor e onde, aeróbio, texto) ficam no feedback do RCTEAM. Ao enviar, vira o relatório em `rels` (o painel do Rogério acusa dor como no protótipo). Respondeu no RCTEAM, fica lido lá também. O dia do relatório e o dia do feedback do CRM são o mesmo (RCTEAM: segunda = 0; protótipo: domingo = "0");
- constância, calendário, conquistas (recordes vêm de `feitos[].rec`) e ranking;
- resumo da semana (treinos e volume);
- painel de atenção: sem treinar, carga parada, rotina vencendo (fim da rotina) e vídeo para comentar;
- rascunho do Belmiro.

## Atualizar com uma versão nova do Rogério

```
cd frontend
python scripts/atualizar_treino_app.py "C:/caminho/APP-TREINO OFICIAL"
```

O script:
1. copia `app/index.html` para `app.html` e põe a ponte;
2. copia o aeróbio, o PDF, os vídeos e o documento técnico;
3. avisa se as REGRAS do assistente mudaram no `servidor.mjs`. Nesse caso, copie-as para `backend/ai/treino/assistente.py`.

## Testes

- `backend/tests/test_treino_app.py`: regras de gravação, visão do aluno, treino do dia, dia do relatório, feedback → relatório, alertas e recordes, aviso de treino novo, e o assistente com servidor da Anthropic simulado.
- `backend/tests/test_e2e.py` (precisa de `TEST_MONGO_URL` de um MongoDB **só de teste**): `cenario_um_app` (dieta + app de treino + feedback unificado + atenção + vídeo + lembrete + migração do FitMaster), `cenario_avisos_atencao`, `cenario_prioridade2`, `cenario_etapa3`.

## Pendências

- **Assistente de IA:** não chamado de verdade, porque cada pedido custa R$ 0,50 a R$ 1,00. Testado com servidor simulado. Primeiro uso real: o Rogério faz um pedido em Montar treino.
- **Não vieram do treino anterior, de propósito:**
  - troca de exercício pelo aluno: contraria a regra 2 do Rogério ("o aluno nunca escolhe fase, divisão ou variação");
  - deload: o protótipo já tem a semana leve;
  - volume semanal por grupo: o protótipo já tem a Evolução de 8 semanas e o quadro de volume.
- **Itens da seção 11 do documento técnico:**
  - vídeos próprios dos exercícios (o Rogério vai gravar);
  - mensagens de WhatsApp em Ajustes;
  - integração com a avaliação física do RCTEAM.
