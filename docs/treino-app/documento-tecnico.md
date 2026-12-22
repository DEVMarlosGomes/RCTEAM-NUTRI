# App de treino Rogério Costa: documento técnico

Para: o desenvolvedor que vai colocar o app no ar.
Data: 22/12/2026. Versão do protótipo: `app/index.html` desta data.

---

## 1. Resumo

- O app já existe como **protótipo funcional completo**. São telas e regras de prescrição, num único arquivo HTML com JavaScript puro, sem framework e sem build.
- Ele funciona aberto direto no Chrome. **Todos os dados ficam só no navegador** (localStorage e IndexedDB), então hoje cada computador tem os seus dados e o aluno não tem como acessar.
- **Telas e regras foram aprovadas pelo Rogério.** Use o protótipo como especificação viva: o que ele faz na tela é o que o produto tem que fazer.
- **Seu trabalho:**
  - banco de dados online;
  - login do personal e do aluno;
  - guardar os vídeos;
  - hospedagem;
  - colocar no ar o servidor do assistente de IA.
- **Stack:** a escolha é sua. Dá para aproveitar o HTML como front e trocar só a camada de dados, ou reescrever usando o protótipo como referência.
- O app é novo e **não há treinos reais para migrar**. Os alunos que aparecem são exemplos fictícios.

---

## 2. Arquivos entregues

| Arquivo | O que é |
|---|---|
| `app/index.html` (~385 KB, ~2.070 linhas) | O app inteiro: painel do personal + visão do aluno |
| `app/aerobio.html` (~840 KB) | Ferramenta de avaliação e prescrição aeróbia. Abre dentro do app, num iframe |
| `app/pdf-aerobio.js` (~640 KB) | Gera o PDF do plano aeróbio do aluno, no navegador |
| `app/videos/exemplo.mp4` / `.jpg` | Vídeo provisório de exercício (boneco animado). Os vídeos reais ainda serão gravados |
| `app/central-original.html` | Cópia antiga, só de referência. Não usar |
| `agente/servidor.mjs` + `package.json` + `LEIA-ME.txt` | Servidor Node do assistente de IA |
| `referencias/` | Material de estudo que originou as regras (não vai para produção) |
| `entrega-desenvolvedor/site/` | Página com os vídeos das funções e este documento |

---

## 3. Como abrir e testar

1. Abra `app/index.html` no Chrome, com duplo clique. Ele já vem com alunos de exemplo.
2. Navegue pelo menu lateral: Montar treino, Início, Alunos, Modelos, Exercícios, Feedbacks e Ajustes.
3. **"Ver como aluno"** (menu lateral) mostra o app do aluno em formato de celular. O seletor no topo troca de aluno.
4. **Para zerar os dados:** DevTools → Application → Local Storage → apagar as chaves `rc_app_*`.
5. **Assistente de IA:**
   - rode `cd agente`, depois `npm install`, depois `npm start`;
   - precisa de credencial da Anthropic (veja a seção 8).

---

## 4. Arquitetura atual

- Um `<script>` só, envolvido num bloco. As funções **não são globais**.
- **Rotas por hash** (`#inicio`, `#alunos`, `#aluno-hoje`…), controladas por `rota()` / `ver(k)`.
- **Desenho das telas:** cada tela é uma função que devolve uma string HTML. A cada mudança o app grava e redesenha.
- **Estado:** o array `alunos` é salvo **inteiro** no localStorage, na chave `rc_app_treino`, a cada alteração.
- **Bibliotecas de conteúdo** (constantes dentro do HTML):
  - `BIB`: 106 exercícios agrupados por gesto motor;
  - `MOB` / `EST`: mobilidade e estabilidade;
  - `CAR`: cardio;
  - `MD`: cerca de 30 modelos de divisão;
  - `DVS`: cerca de 30 divisões das séries;
  - `TEC`: 16 técnicas;
  - `TMV`: dicas de execução.
- **Fontes:** Google Fonts.
- **Tema:** preto por padrão, com opção de branco.

### Rotas

| Personal (painel) | Aluno (celular) |
|---|---|
| `montar` Montar treino | `aluno-hoje` Hoje |
| `inicio` Início | `aluno-treinos` Treinos |
| `alunos` Alunos e ficha | `aluno-evolucao` Evolução |
| `modelos` Modelos | `aluno-perfil` Perfil |
| `exercicios` Exercícios | `aluno-exercicio` tela do exercício |
| `feedbacks` Relatórios recebidos | `aluno-relatorio` relatório semanal |
| `ajustes` Ajustes | `aluno-aerobio` sessão aeróbia guiada |
| `aerobio` ferramenta aeróbia (iframe) | `aluno-teste` teste de caminhada |

---

## 5. Funções (o que cada tela faz)

Cada item tem um vídeo curto na página de apresentação.

### Painel do personal

1. **Início:** alunos com pendências, relatórios novos, quem treinou hoje, avisos de variação, de semana leve e de evolução.
2. **Alunos:** lista com filtros e etiquetas, e a **ficha**: dados, objetivo, nível, local, dias, tempo por treino, cargas e evolução, relatórios, aeróbio.
3. **Montar treino:** rotina com dias da semana e treinos A/B/C.
   - Séries, repetições e descanso são **botões prontos** (regra do Rogério: digitar o mínimo).
   - Tem quadro de volume por músculo, tempo e kcal estimados, ciclo por semanas e planejamento por fases.
   - A **Conferência do treino** só avisa, nunca muda nada sozinha.
4. **Observação do exercício:** divisão das séries (warm up / working / hard set), esforço, técnicas, dicas de execução e frases prontas.
5. **Montagem automática:**
   - escolhe entre 3 modelos compatíveis com a ficha e monta o treino;
   - mostra a lista do que mudou (trocas, cortes por tempo, inclusões, tipo de estímulo);
   - o personal **marca ou desmarca cada item**, confere e salva.
6. **Fases:** Base, Desenvolvimento e Transição, por prazo do plano.
7. **Modelos:** biblioteca com filtros por objetivo, nível, dias, foco e local.
8. **Exercícios:** biblioteca por grupo muscular, com o vídeo de cada exercício. O personal pode anexar o próprio vídeo.
9. **Assistente de IA:**
   - pedido por escrito ("aluna com dor no joelho, adapte o treino A");
   - a IA devolve operações e o personal aprova item por item.
10. **Feedbacks:** relatórios semanais dos alunos.
11. **Ajustes:** número do WhatsApp, frases prontas, vídeos das técnicas, segundos por repetição, conta de kcal, endereço do assistente e tema.
12. **Aeróbio e HIIT:** a ferramenta `aerobio.html` dentro da ficha. Tem avaliação, resultado, zonas, sessões de fartlek, intervalado, HIIT e tiros, planos HIIT Expert e PDF. "Enviar para o aluno" grava o plano no aluno. Detalhes na seção 9.

### App do aluno

13. **Hoje:**
    - treino do dia, semana e fase, aeróbio do dia;
    - card **"Seu treino mudou"**, que explica cada mudança com o motivo em linguagem simples.
14. **Exercício:** vídeo em loop, séries, repetições, descanso, registro de carga por série, carga sugerida, cronômetro de descanso (opcional).
15. **Concluir treino:** resumo com tempo, séries, kcal e recordes.
16. **Relatório semanal:** 7 perguntas, no dia que o personal escolheu.
17. **Evolução:** gráfico das últimas 8 semanas e maior carga por exercício.
18. **Perfil:** plano e vencimento, botões de WhatsApp com mensagem pronta, tema.
19. **Aeróbio do aluno:** a sessão da semana em etapas, guiada com som, voz e vibração. Também gera o PDF para imprimir.
20. **Teste de caminhada:** o aluno faz sozinho, com perguntas de segurança antes.
21. **Tiro no meio do treino:** nos treinos de emagrecimento, na bike ou na esteira.

---

## 6. Dados

### 6.1 Onde está hoje

| Chave (localStorage) | Conteúdo | No produto |
|---|---|---|
| `rc_app_treino` | **Array com todos os alunos** (tudo do aluno fica dentro do objeto dele) | Banco: tabela/coleção de alunos |
| `rc_app_exercicios` | Exercícios criados pelo personal | Banco (do personal) |
| `rc_app_ex_musculo` | Músculo dos exercícios criados por ele | Banco (do personal) |
| `rc_app_modelos` | Modelos salvos por ele | Banco (do personal) |
| `rc_app_frases` | Frases prontas de observação | Banco (do personal) |
| `rc_app_numeros` | Números extras de séries/reps criados com "+ Livre" | Banco (do personal) |
| `rc_app_tec_video` | Link de vídeo por técnica | Banco (do personal) |
| `rc_app_meu_whats` | WhatsApp do personal | Banco (do personal) |
| `rc_app_seg_rep` | Segundos por repetição (cálculo de tempo) | Banco (do personal) |
| `rc_app_gasto` | Qual conta de kcal o app usa | Banco (do personal) |
| `rc_app_agente` | Endereço do servidor do assistente | Configuração do sistema |
| `rc_app_tema` | Preto/branco | Pode ficar no aparelho |
| `rc_app_descanso` | Cronômetro ligado/desligado (aluno) | Pode ficar no aparelho |
| `rc_app_voz` | Voz na sessão aeróbia (aluno) | Pode ficar no aparelho |
| `rc_app_hora`, `rc_app_teste` | Auxiliares de tela | Pode ficar no aparelho |
| IndexedDB `rc_app_videos` | **Vídeos que o personal anexou** (arquivo + capa), até 100 MB cada | Armazenamento de arquivos (S3 ou similar) + URL no banco |

### 6.2 Objeto do aluno (dentro de `rc_app_treino`)

**Cadastro e plano**
- `id`, `nome`, `whats`, `sexo`, `nasc`, `peso`
- `plano` (Gold ou Training), `inicio`, `status`

**Prescrição**
- `objetivo` (Hipertrofia, Definição ou Emagrecimento)
- `nivel` (Sem experiência, Inativo, Ativo 1, Ativo 2 ou Atleta)
- `divisao`, `freq`
- `tempo`: minutos por treino
- `local`: Academia ou Condomínio
- `cdt`: cardio durante o treino
- `vari` / `valc` / `varU`: variação de exercícios
- `lesoes`, `obs`: notas internas, **o aluno não vê**

**`treino`** (rotina atual)
- `base`
- `t`: lista de treinos A, B, C…, cada um com `e` (lista de exercícios)
- `data`
- `rot`: nome, objetivo, nível, início, fim, dias da semana e qual treino em cada dia, orientações, ciclo
- `mud`: mudanças explicadas ao aluno, mostradas por 14 dias

**`treinos`:** histórico de rotinas anteriores.

**`fas`:** planejamento por fases (prazo, fases, semanas, ênfase, volume).

**Registros do aluno**
- `cargas`: por exercício, `[{d: data, s: [{k: kg, r: reps}]}]`
- `feitos`: treinos concluídos, com resumo e recordes
- `checkins`, `ultimoTreino`, `dia`
- `rels`: relatórios semanais

**Aeróbio**
- `aerof`: dados da ferramenta do personal
- `aero`: plano enviado ao aluno
- `aeroF`: sessões feitas
- `atp` / `atr`: testes de caminhada

**Exercício (`treino.t[i].e[j]`)**
- `n` nome, `s` séries, `r` repetições (**sempre em faixa**, ex. 12-15), `d` descanso em segundos
- `o`: observação
- `c`: encadeado com o próximo (bi-set ou circuito)
- `dv`: divisão das séries
- `hs`: hard sets
- `c5`: última série de 5
- `xh`: hard set extra
- `nv`: data em que entrou como novo (selo "Novo" por 14 dias)

### 6.3 Sugestão de modelagem (você decide)

**Personal**
- configurações
- exercícios próprios
- modelos
- frases
- vídeos

**Aluno**
- vínculo com o personal
- cadastro, plano, prescrição

**Rotina**
- versões: a atual e o histórico
- os treinos ficam dentro dela como JSON

**Registros (tabelas próprias)**
- cargas
- treinos feitos
- relatórios
- aeróbio

Hoje tudo é salvo de uma vez. No servidor, vale salvar por evento. Por exemplo, uma carga registrada vira um insert, e não um regravar do aluno inteiro.

---

## 7. O que precisa sair do navegador

1. **Banco de dados:** tudo da seção 6.
2. **Login:**
   - **Personal:** acesso total.
   - **Aluno:**
     - vê só os próprios dados;
     - não vê `lesoes` nem `obs`, nem kcal pelo método que o personal escolheu (o aluno vê a média);
     - só grava cargas, treinos feitos, relatórios e sessões aeróbias.
   - Hoje "Ver como aluno" é uma simulação dentro do painel. No produto, o aluno entra direto nas rotas `aluno-*`.
3. **Vídeos:**
   - os vídeos dos exercícios ficam em armazenamento de arquivos, com URL salva no banco;
   - o Rogério **ainda vai gravar** os próprios vídeos. Hoje há um vídeo de exemplo para todos;
   - não usar vídeos de terceiros.
4. **Envio do treino ao aluno:**
   - hoje o "salvar" do personal já é o que o aluno vê;
   - no produto, salvar a rotina = publicar para o aluno.
5. **Cronômetro de descanso:**
   - usa `AudioContext` + `navigator.vibrate`;
   - **com a tela bloqueada pode não tocar**. Se for app instalável (PWA) ou nativo, avaliar notificação local.
6. **WhatsApp:** links `wa.me` com mensagem pronta. Não precisa de API.
7. **Sessão aeróbia:** usa `speechSynthesis` (voz) e vibração. A mesma observação da tela bloqueada vale aqui.
8. **PDF do aeróbio:** gerado no navegador por `pdf-aerobio.js`. Pode continuar assim.

---

## 8. Servidor do assistente de IA (`agente/`)

- **Stack:** Node, `@anthropic-ai/sdk`, modelo `claude-opus-5-5`, resposta estruturada (zod).
- **Endpoint:** `POST /ajuste`. Recebe o pedido, a ficha, o treino e a lista de exercícios, e devolve **operações em JSON**. O app mostra as operações para o personal aprovar item por item, e só aceita exercícios da lista dele.
- **Credencial:**
  - variável `ANTHROPIC_API_KEY` **só no servidor**, nunca no navegador;
  - hoje não há credencial configurada, então o assistente foi testado só com resposta simulada.
- **Segurança:** publicar a rota **atrás do login do personal**. Aluno não pode chamar.
- **Regras de prescrição do Rogério:** constante `REGRAS` em `servidor.mjs`. Se mudar uma regra no app, mudar lá também.
- **Custo estimado:** R$ 0,50 a R$ 1,00 por pedido. O valor real aparece na janela do assistente.
- **Endereço:** o app lê o endereço do servidor na chave `rc_app_agente`. Em produção, pode ser fixo.

---

## 9. Aeróbio e HIIT

### 9.1 Ferramenta do personal (`aerobio.html`)

Abre pelo botão "Avaliar e prescrever", no cartão Aeróbio da ficha. As abas seguem a ordem do trabalho:

1. **Aluno:** dados que já vêm da ficha (nome, sexo, idade, peso, nível).
2. **Avaliar:**
   - 8 testes: incremental na esteira, Balke na esteira, Balke na bike, Cooper, 3.000 m, caminhada de 1.600 m, caminhada de 6 minutos e "por nível" (elíptico, escada ou bike sem watts);
   - pré-teste com pressão e batimentos em repouso;
   - perguntas de segurança. Sintoma, isquemia ou cardiopatia exigem confirmar a liberação médica antes de enviar ao aluno.
3. **Resultado:**
   - VO2máx e classificação (diagnóstico);
   - meta de melhora (prognóstico);
   - limiares e as **zonas de treino com velocidade**.
4. **Treino:** periodização mês a mês e 4 tipos de sessão:
   - **Fartlek (básico)** e **Intervalado zonas 3-4**;
   - **HIIT e tiros (zona 5):**
     - métodos: HIIT curto, HIIT longo, supramáximo, sprints repetidos (RST) e SIT;
     - em cada bloco o personal define tiros, segundos de esforço, % da velocidade máxima, pausa e o tipo de pausa (ativa ou parada);
     - o app desenha o gráfico da sessão;
   - **Planos HIIT Expert:**
     - 15 planificações mês a mês por objetivo (ex.: emagrecimento com sobrepeso, 7 fases em 9 meses);
     - um **menu com 44 protocolos** de estudos (ex.: Greer et al.), já calculados para o aluno.
5. **Testes:** como aplicar cada teste.
6. **Consulta:** referências de VO2máx e glossário.

**Botões:**
- **"Enviar para o aluno"** grava o plano em `a.aero`: semanas, dias, sessões e velocidades.
- **"PDF"** gera o documento técnico da avaliação.

### 9.2 O que o aluno vê

- **Aeróbio de hoje**, na tela Hoje, nos dias do plano.
- **Sessão guiada** (`aluno-aerobio`):
  - etapas com tempo e velocidade, por exemplo "10 vezes: 30 s a 7,9-8,8 km/h, 1 min 30 s a 4,1 km/h";
  - som, voz e vibração a cada troca de etapa;
  - ao terminar, o aluno marca a nota de esforço e se sentiu algo;
  - fica gravado em `a.aeroF`. Um sintoma grave vira aviso no Início do personal.
- **PDF para imprimir** (`pdf-aerobio.js`): A4 deitado, com capa, escala de esforço e uma página por semana.
- **Linguagem do aluno:**
  - só a nota de esforço de 0 a 10, "Batimentos máximos" e "Fôlego no teste";
  - nunca VO2máx, PSE, PCR ou Tlim.

### 9.3 Teste de caminhada (o aluno faz sozinho)

1. **Pedido:** na ficha, o personal escolhe 1.600 m ou 3.000 m. Fica gravado em `a.atp = {k, d}` e aparece no Hoje do aluno.
2. **Segurança primeiro:**
   - se o aluno marcar qualquer item, o teste trava (`a.atp.bloq`) e o personal é avisado;
   - só ele libera (`a.atp.lib`).
3. **Passo a passo, em 8 passos:**
   - preparo;
   - esteira (o padrão) ou pista;
   - batimentos em repouso, contados por toque na tela ou pelo relógio;
   - aquecimento;
   - caminhada com cronômetro e voz;
   - batimentos no fim;
   - nota de esforço.
4. **Resultado:**
   - vai para `a.atr` e avisa o personal;
   - ele abre na ferramenta, que já preenche o teste.

### 9.4 Tiro no meio do treino (musculação de emagrecimento)

- **Na ficha:** "Cardio durante o treino" (`a.cdt`) tem 2 opções:
  - bike ou esteira no meio do treino (o padrão);
  - cardio no fim.
- **Como é o tiro:** protocolo Ciolac.
  - Cada série tem 1 minuto forte (nota 7-8 de 10; nos modelos para mulher, nota 6) e 1 minuto leve na mesma máquina (nota 2-3), sem descanso.
  - O tiro faz parte do circuito com os exercícios de musculação.
- **Se o aluno já tem plano aeróbio enviado (`a.aero`):**
  - o tiro mostra as **velocidades do plano**, e não a nota de esforço;
  - o "cardio no fim" vira a sessão da semana, com o botão "Começar o aeróbio".
- **Onde fica a conta:** é feita na hora (`aeVel`, `aeMaq`, `oCar`). O texto salvo no exercício (`e.o`) não muda.
- **Fora da musculação:** exercícios de cardio não contam no volume muscular, nas divisões das séries nem nas técnicas.

### 9.5 Integração técnica

- Abre num **iframe** dentro da ficha. Recebe os dados do aluno pelo atributo `name` do iframe (JSON).
- **Devolve dados por `postMessage`:**
  - `{rc:"guarda"}`: salva o estado da ferramenta em `a.aerof`;
  - `{rc:"envia"}`: envia o plano ao aluno, em `a.aero`.
- O app manda o tema por `postMessage({rcTema})`.
- **Segurança da comunicação:** hoje usa `"*"` como origem. Em produção, **restringir a origem**.
- Fora do iframe, ela funciona sozinha com o próprio localStorage.
- **Tela bloqueada:** a sessão guiada e o teste usam `speechSynthesis`, `AudioContext` e vibração. Com a tela bloqueada podem não tocar. A tela do aluno pede para ele deixá-la aberta.

---

## 10. Regras de negócio que não podem se perder

1. **Nada é aplicado sozinho.** Montagem automática, variação, assistente e semana leve só sugerem. O personal confere e salva.
2. **Quem decide a prescrição é sempre o personal.** O aluno nunca escolhe fase, divisão ou variação.
3. **Repetições sempre em faixa** (12-15, 8-10…), nunca 3x10 fixo.
4. **Texto para o aluno é simples, sem jargão.** Nada de "multiarticular" ou "isolado". O descanso aparece em minutos e segundos.
5. **Toda mudança no treino é explicada ao aluno** com o motivo (card "Seu treino mudou").
6. **"Descida controlada" nunca vai em máquina.** Também está nas `REGRAS` do assistente.
7. **Lesões e anotações do personal são internas.**
8. **O cálculo de kcal e de carga sugerida está no front.** Se migrar a lógica para o servidor, manter as fórmulas:
   - kcal = volume load ÷ 40,5, e 6 MET × peso × tempo;
   - carga sugerida pela fórmula de Brzycki, usando só o hard set com até 12 repetições.

---

## 11. Pendências (decisões que ainda não existem)

| Item | Situação |
|---|---|
| Integração com a avaliação física (outro app do Rogério) | **Você decide como fazer** |
| Vídeos próprios dos exercícios | O Rogério ainda vai gravar. Hoje há 1 vídeo de exemplo |
| Treinos e alunos reais | Não há. O app é novo e começa vazio |
| Ajustes: mensagens de WhatsApp | Parte da tela ainda será construída |
| Plano alimentar no app | Não decidido |
| Pagamento e vencimento do plano | Hoje é só um campo na ficha. Cobrança fica fora do app |

---

## 12. Contato

Dúvida sobre **regra de treino**: com o Rogério.
Dúvida sobre **como algo funciona na tela**: abra o protótipo, ou veja o vídeo correspondente na página de apresentação.
