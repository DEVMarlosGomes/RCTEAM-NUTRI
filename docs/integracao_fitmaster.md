# Integração FitMaster (treino) + RCTEAM-NUTRI (dieta): um app só

> **Atualização (22/12/2026):** o Rogério entregou o app de treino como protótipo aprovado. Agora o treino do RCTEAM é o app dele (ver [treino-app/README.md](treino-app/README.md)). Segundo o documento técnico dele, "não há treinos reais para migrar": a migração do FitMaster deixou de ser necessária. O módulo descrito abaixo saiu dos menus.


O Rogério Costa atende os dois tipos de cliente no RCTEAM. Quem fecha o Gold usa treino e dieta. Quem fecha só um serviço tem só aquele liberado. No CRM, ele liga ou desliga cada um. O treino do FitMaster (`DEVMarlosGomes/fitmaster`) foi trazido para dentro do RCTEAM. Depois da migração dos dados, o FitMaster pode ser desligado.

---

## 1. Acesso por cliente (CRM)

- **Card do funil** (`pages/Clientes.jsx`, `AcessosApp`): botões **App: Dieta · Treino**.
- **`PUT /patients/{pid}/acessos`** `{dieta, treino}` → `crm.modulos_por_acesso`:
  - dieta + treino → `dieta, treino, feedback_completo` (Gold)
  - só dieta → `dieta, feedback_nutricional` (Nutrition)
  - só treino → `treino, feedback_treino` (Training)
  - nenhum → só Hoje, Evolução e Assistente
  - Igual ao padrão do serviço contratado: volta ao automático.
- **O servidor bloqueia (403), não só esconde a aba:** as rotas de dieta do aluno exigem o módulo `dieta` e as de treino exigem `treino` (`_exigir_modulo`).
- **Aba Treino da ficha:** quando o treino está desligado, mostra o aviso com o botão **Liberar treino**.

## 2. O que foi construído

**Backend: `backend/treino.py`** (`build_treino_router`, ligado em `server.py`)

| Parte | Rotas | Coleção |
|---|---|---|
| Biblioteca de exercícios: 41 do sistema (semeados no startup) + os próprios. Editar um do sistema cria a versão do Rogério | `GET/POST /treino/exercicios`, `PUT/DELETE /treino/exercicios/{id}`, `POST/DELETE …/{id}/video` | `treino_exercicios` |
| Fichas por paciente: rascunho → publicar (vira a ativa; a anterior é arquivada; versão v1, v2…) | `GET /patients/{pid}/treino`, `POST/PUT/DELETE …/treino/fichas[/{fid}]`, `…/publicar`, `…/arquivar`, `…/duplicar` | `treino_fichas` |
| Importar a planilha do FitMaster (CSV/XLS/XLSX; colunas TREINO, EXERCÍCIO, REPETIÇÕES + opcionais) | `POST /patients/{pid}/treino/importar` | |
| PDF do aeróbico | `POST/DELETE …/fichas/{fid}/aerobico` | GridFS |
| App do aluno: ficha ativa, dia sugerido (A → B → C), "da última vez", sugestão de carga (regra do FitMaster: 3 treinos fáceis com reps completas → +5%, mínimo 2,5 kg) | `GET /patient/treino` | |
| Séries do exercício no dia (salvar de novo substitui) | `PUT /patient/treino/series` | `treino_series` |
| Concluir treino: esforço, recuperação, volume (kg × reps) | `POST /patient/treino/concluir` | `treino_sessoes` |
| Histórico e evolução de carga | `GET /patient/treino/historico`, `GET /patients/{pid}/treino/historico` | |
| Login do app criado pelo Rogério (para quem não fez a pré-consulta) | `POST /patients/{pid}/acesso-app` | `users` |

**Arquivos (vídeos e PDFs)** ficam no **GridFS do próprio Mongo** (bucket `treino_arquivos`). Não ficam no disco do Render, que é apagado a cada deploy. Saem por link assinado (`/api/treino/arquivos/{id}?t=…`, válido por 12 h), porque `<video>` não manda token. O vídeo é enviado em pedaços, tem limite de 60 MB (o maior do FitMaster tem 46 MB) e toca com Range (206).

**Ligações com o que já existia:**
- **Hoje:** cartão "Treino de hoje" (ou "Treino feito hoje"). Para quem tem só treino, a ficha publicada conta como "plano publicado" e o funil vai para Plano entregue.
- **Feedback semanal:** "treinos na semana" já vem marcado com os treinos concluídos no app.
- **Belmiro:** recebe as sessões da semana e as cargas registradas.
- **Avisos do app:** `treino_atualizado` ("Treino novo liberado…") abre a aba Treino.

**Frontend:**
- **Ficha do paciente:** aba **Treino** (`components/evonut/treino/TreinoPaciente.jsx`) com:
  - fichas e editor (dias, exercícios com autocompletar da biblioteca, séries, reps, carga, descanso, método, observação, vídeo)
  - importar planilha, publicar, duplicar, arquivar e PDF do aeróbico
  - criar ou trocar a senha do app
  - "O que o aluno registrou"
- **Menu Treino › Exercícios:** `pages/ExerciciosTreino.jsx`, com envio de vídeo MP4.
- **App do aluno:** aba **Treino** (`components/evonut/paciente/Treino.jsx`) com:
  - dias, séries com carga e reps e "da última vez"
  - descanso automático com bipe e vibração (+15 s, pausar, pular)
  - vídeo (próprio ou YouTube), aeróbico, concluir treino e histórico

## 3. Migração dos dados do FitMaster

`backend/scripts/migrar_fitmaster.py`. Os passos:

1. Rode primeiro a simulação (não grava nada):
   ```
   cd backend
   python scripts/migrar_fitmaster.py --origem "<MONGO_URL do FitMaster>" --origem-db fitmaster --uploads <pasta fitmaster/backend/uploads>
   ```
2. Confira o relatório e os avisos.
3. Rode de novo com `--gravar`.

Rodar outra vez é seguro: tudo guarda `origem_fitmaster_id`.

**O que entra:**
- **Alunos:** viram pacientes, com o serviço Consultoria Training. O **login do app usa a mesma senha** (os dois apps usam bcrypt). Se o e-mail já é de um paciente do RCTEAM, o cadastro não é duplicado: o script só liga o treino.
- **Treinos:** viram fichas. O mais novo não arquivado fica ativo; os outros ficam arquivados. A rotina vira o nome, o objetivo, o nível e as datas da ficha.
- **Arquivos:** PDF do aeróbico e vídeos próprios vão para o GridFS.
- **Registros do aluno:** as séries (`progress`) e os treinos concluídos (`workout_sessions`).
- **Exercícios próprios** do personal.

**O que fica de fora** (o relatório conta cada um): avaliações físicas, fotos de evolução (o FitMaster não guarda a posição da foto), relatos e feedbacks semanais, pagamentos, chat e notificações. Ver a seção 5.

Testado com uma cópia falsa do banco do FitMaster, com os mesmos campos: simulação, gravação e segunda rodada sem duplicar.

## 4. Testes

- `backend/tests/test_treino.py`: regras puras (planilha, descanso, YouTube, sugestão de carga, métricas, rodízio de dias, acessos).
- **Ponta a ponta contra MongoDB 8.2 local:** 43 verificações, da importação da planilha ao bloqueio quando o treino é desligado. Inclui vídeo com Range, PDF com link assinado e o feedback com os treinos do app.
- **Telas conferidas em screenshot:** computador para o Rogério, celular para o aluno.

## 5. Pendências e cuidados

1. **Antes de rodar a migração:** pegar a `MONGO_URL` de produção do FitMaster e a pasta `uploads` do servidor dele. A pasta do git não é a da produção.
2. **Dados de alunos no repositório do FitMaster:** fotos de feedback e de perfil, planilhas e logs estão salvos no git. É preciso tirar esses arquivos do git (e do histórico) e deixar o repositório privado.
3. **Senhas padrão no FitMaster:** `JWT_SECRET` e a senha do administrador têm valor padrão no código. Conferir a produção enquanto ele estiver no ar.
4. **A CONFIRMAR com o Rogério:**
   - Avaliações e fotos do FitMaster: entram como histórico?
   - Mais alguém além do Rogério monta treino? Isso precisaria de um papel "treinador".
   - A gamificação (conquistas e ranking) continua?
5. **Deploy:** `requirements.txt` ganhou `openpyxl` e `xlrd`, para ler planilhas XLSX e XLS.

---

## 6. Funções extras sobre dieta + treino (dez/2026)

| Função | Onde |
|---|---|
| **App instalável + avisos no celular (push).** Avisos que o app já gerava (plano ou treino novo, avaliação, retorno do feedback, resposta do Rogério) viram push. Também há lembrete na hora de cada refeição ainda não marcada e na hora do treino ainda não feito. O aluno liga ou desliga cada lembrete. | `backend/push.py` (chaves VAPID geradas uma vez e guardadas em `meta_sistema`), `push_loop` em `server.py` (a cada 60 s; `push_log` evita repetição), rotas `/push/*`; front `public/sw.js`, `public/manifest.webmanifest`, `lib/push.js`, `paciente/AvisosCelular.jsx` |
| **Hoje unificado dieta × treino.** Com o horário do treino, o treino entra na linha "Seu dia" entre as refeições. A refeição até 3 h antes vira pré-treino e a primeira até 3 h depois vira pós-treino. Dia sem treino mostra "dia de descanso". | `PUT /patient/treino/horario` (`patients.treino_horario`), `Hoje.jsx`, `Treino.jsx` (`HorarioTreino`) |
| **Precisa de atenção (CRM).** Lista quem quer o outro serviço, quem está sem treinar há 5+ dias ou sem marcar refeições há 5+ dias, quem tem aderência caindo 3 semanas seguidas ou ≤ 50%, carga parada há 3+ semanas e feedback atrasado. Traz mensagem pronta para o WhatsApp. | `GET /crm/atencao`, aba em `Clientes.jsx` |
| **Recordes e resumo da semana.** Recorde detectado ao salvar a série (precisa de histórico antes), com aviso na hora e lista no histórico. Resumo no Hoje de sábado a segunda (treinos, volume, dieta, água, recordes) e imagem 1080 × 1350 para compartilhar. | `treino_recordes`, `GET /patient/resumo-semana`, `ResumoSemana.jsx` |
| **Oferta do Gold no app.** Quem tem só um serviço vê "Quer o treino/dieta junto?". O toque vira alerta no painel de atenção e push para o Rogério, se ele ativou os avisos lá. | `POST /patient/interesse`, `patients.interesse_upgrade`, `Oferta` em `Hoje.jsx` |

**Cuidados:**
- **iPhone:** o push só funciona com o app instalado pela tela de início (iOS 16.4+). O cartão do Hoje explica o passo a passo.
- **Lembretes no horário** dependem de o servidor estar acordado. No plano gratuito do Render, o serviço dorme sem uso e os lembretes daquele período se perdem. Os avisos de plano/treino novo saem quando o servidor acorda, dentro de 2 h.
- **Troca automática do carbo em dia de treino:** ficou de fora de propósito, porque muda a prescrição. A CONFIRMAR com o Rogério.
- **Dependência nova:** `pywebpush`. Sem ela, o push fica desligado e o resto funciona.

## 7. Prioridade 2 (dez/2026)

| Função | Onde |
|---|---|
| **Constância.** Chip "🔥 N dias seguidos" no Hoje. A folha mostra a sequência atual e a melhor, o calendário do mês (pontos de treino, dieta e água) e 12 conquistas. Dia conta com treino concluído, 2+ refeições no plano ou a meta de água; hoje em aberto não quebra a sequência. Conquista nova vira aviso e push. Na 1ª vez, as já conquistadas entram em silêncio. | `GET /patient/constancia`, coleções `conquistas` e `conquistas_meta`, `paciente/Constancia.jsx` |
| **Lista de compras.** Soma o plano de 3, 7 ou 14 dias, respeitando o tipo de cada dia do ciclo de carbo. Agrupa pelo grupo do alimento, em g/kg e ml/L. O aluno marca o que comprou (fica no celular) e manda por WhatsApp. As opções de troca não entram. | `GET /patient/lista-compras`, `paciente/ListaCompras.jsx` (botão na aba Dieta) |
| **Deload.** Na ficha ativa, o Rogério liga o deload (40 a 80% da carga, até uma data). O aluno recebe aviso, vê a faixa na aba Treino e a carga já vem reduzida, sem sugestão de subir. | `PUT /patients/{pid}/treino/fichas/{fid}/deload`, `fichas.deload` |
| **Ficha vencendo.** Alerta no painel de atenção 7 dias antes do fim da ficha (ou depois de vencida). | `/crm/atencao` (`ficha_vencendo`) |
| **Volume semanal por grupo muscular.** Colunas das últimas 8 semanas (carga × reps) e divisão por grupo da semana escolhida. O grupo vem da ficha; sem grupo, usa a categoria da biblioteca. | `_historico.volume_semanal`, `VolumeSemanal` em `TreinoPaciente.jsx` |
| **Troca de exercício pelo aluno.** Aparelho ocupado: o aluno troca só naquele dia. Usa as alternativas que o Rogério aprovou na biblioteca; sem nenhuma aprovada, mostra as da mesma categoria. A série fica gravada com o exercício feito e `substituiu`. | `ExercicioIn.alternativas`, `SeriesIn.substituto`, botão "Aparelho ocupado?" |
| **Correção de execução por vídeo.** O aluno manda o vídeo de uma série (até 60 MB). O Rogério recebe push, vê o vídeo na aba Treino da ficha e no painel de atenção, e responde; a resposta vira aviso e push. | `POST /patient/treino/videos`, `/patients/{pid}/treino/videos[/{vid}/responder]`, coleção `treino_videos` |

**Correções que apareceram nos testes:**
- No celular, o aviso flutuante (sonner) passava 16 px da tela. Corrigido em `index.css`.
- A barra de refeições passava de 100% quando havia marcação de uma refeição que saiu do plano. Agora o Hoje só conta as refeições do plano do dia.

**Ficou para decidir:** ranking entre alunos (com quem aceitar participar); relógio e celular (exige app nativo); gasto calórico do treino na meta (decisão clínica); avaliações e fotos antigas do FitMaster (esperando o banco).

## 8. Etapa 3 (dez/2026)

| Função | Onde |
|---|---|
| **Histórico do FitMaster.** A migração agora traz avaliações físicas, fotos de evolução, relatos e feedbacks semanais (fotos para o GridFS). Ficam só para consulta na aba Treino da ficha ("Histórico do FitMaster"); não se misturam com as avaliações do RCTEAM. Pagamentos, chat e check-ins continuam fora (contados no relatório). | `scripts/migrar_fitmaster.py`, coleção `fitmaster_historico`, `GET /patients/{pid}/treino/fitmaster` |
| **Ranking entre alunos.** Desligado por padrão: o Rogério liga em Treino › Exercícios. Cada aluno escolhe participar na folha de constância. Mostra só o nome curto ("Maria L."). Pontos do mês: treinos × 10 + dias seguidos × 5 + conquistas × 20 (fórmula do FitMaster adaptada). | `/treino/ranking/config`, `/patient/ranking`, `patients.ranking_participa` |
| **Gasto estimado do treino.** Ao concluir, se houver de 10 a 240 min entre a 1ª série e a conclusão: 5 MET × peso × horas. Aparece só para o Rogério, no histórico da ficha, como referência. Não muda a meta da dieta. | `treino_sessoes.duracao_min` / `kcal_estimado` |

**Ainda fora:** relógio e dados de saúde do celular (exige app nativo); usar o gasto do treino para ajustar a dieta (decisão clínica do Rogério).

## 9. Testes no repositório e simulação com dados reais

- **`backend/tests/test_e2e.py`** roda os 5 cenários de ponta a ponta (`tests/e2e/cenario_*.py`, mais de 150 verificações):
  - treino;
  - migração;
  - avisos e atenção;
  - prioridade 2;
  - etapa 3.

  Cada cenário roda num processo próprio, contra um MongoDB **só de teste**, porque os cenários apagam e recriam bancos inteiros. Sem `TEST_MONGO_URL`, os testes são pulados.
  ```
  mongod --dbpath <pasta-vazia> --port 27099
  TEST_MONGO_URL=mongodb://127.0.0.1:27099 pytest tests/test_e2e.py tests/test_treino.py -v
  ```
- **Simulação da migração com dados no formato real** (22/12/2026, cópia de testes do FitMaster no MongoDB local; nada gravado, conferido pelas contagens do destino). Resultado: 5 alunos, 4 fichas, 10 registros de séries, 6 treinos concluídos, 15 fotos, 2 vídeos, 2 PDFs de aeróbico, 3 relatos e 3 feedbacks, sem erro e sem arquivo faltando. A cópia local não é a produção: o "Rogério Costa" ali não tem alunos.
- `tests/test_iter2.py` (antigo) não carrega no Windows sem GTK (WeasyPrint). Não tem relação com o treino.

