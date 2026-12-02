# 2ª etapa de ajustes — especificação (quadro + vídeos + imagens + PDF)

Fonte: quadro "Novos ajustes do app (2ª etapa)" (https://claude.ai/artifact/6288bJ26NyrH62583xbXa3), 5 vídeos
assistidos quadro a quadro, 3 imagens e o PDF de esboço. Aluno e valores dos vídeos são exemplos.

## Regras gerais (descrição do cli0)
- Menu de baixo do app do aluno: **Hoje · Dieta · Evolução · Feedback · Assistente**.
- Visual da marca: preto #000000, azul #0081FD, Pirulen nos títulos, DIN nos textos.
- Agentes: **Dr. Donatto responde só nutrição**; **Belmiro responde treino** (Consultoria Gold e Consultoria de Treino).
  Este feedback é o da Consultoria Nutricional; a Gold terá um bloco extra de treino.

## cli0 — Área do paciente (parte 1: o que o aluno vê)
Problemas de hoje (print anexo): sem motivo para voltar (entra, baixa o PDF e sai); tela vazia antes do plano
("Ainda não há plano prescrito"); botões de baixar dominam a tela mesmo sem plano; "Olá, Paciente" não usa o nome.

1. **Antes do plano — "Seu plano está a caminho"** (substitui a tela vazia):
   - Linha do tempo: Pagamento confirmado (data) → Formulário de anamnese (data) → Avaliação (data/hora) →
     Plano em preparação → Plano publicado (marcadas ✓ / atual / futuras).
   - "Até a avaliação": tarefas com checkbox — Enviar as 4 fotos do protocolo; Peso em jejum.
2. **Aba Hoje — "O dia dele em uma tela"**:
   - Saudação com o nome e a data ("DOMINGO · 29/11 · BOM DIA, ANA").
   - Cartão da refeição da vez: "AGORA · 07:30 · Café da manhã" (depois "PRÓXIMA · 12:30 · Almoço") com os
     alimentos em medida caseira; botões **"✓ Segui o plano"** e **"⇄ Troquei"**.
   - Progresso "Refeições x de 5"; **Água** em ml (1000 / 3.000 ml) com botões +250 ml / +500 ml.
   - Aviso no dia do feedback: "Hoje é dia do seu feedback semanal · Responder".
   - "Hoje é dia de carbo ALTO/MÉDIO/BAIXO" (ciclo de carbo).
   - Faixa "Seu plano foi atualizado. Ver o que mudou" quando há versão nova.
3. **Troquei — "Quando sai do plano"** ("CAFÉ DA MANHÃ · O QUE MUDOU?"):
   - Usei uma substituição liberada → lista as trocas do alimento (ex.: "Pão francês 50 g por: Pão de forma
     2 fatias (60 g) · Wrap 50 g"); tocar registra "✓ Registrado: pão francês → pão de forma 2 fatias (60 g).
     Conta como plano seguido · entra na % do seu feedback".
   - Fiz outra refeição (texto ou foto). - Pulei a refeição. Tudo entra na % do feedback.
4. **Dieta — "Plano fácil de seguir"** ("MINHA DIETA · PLANO V4"):
   - Seletor dos dias da semana com o tipo de carbo (Dom alto · Seg médio · Ter baixo · Qua alto).
   - Cartões por refeição (nome, horário, kcal), alimento com medida caseira primeiro, líquidos em ml;
     ícone ⇄ abre "TROCAR ARROZ (100 G) POR" com as substituições liberadas e a quantidade
     ("Mesmas calorias e carboidratos, liberadas pelo Rogério").
   - "Plano completo em PDF · Baixar" no fim.
5. **Plano atualizado — "Ele vê o que mudou"** ("PLANO ATUALIZADO · O QUE MUDOU V4"):
   - "Publicado pelo Rogério · 26/11"; resumo: Jantar "Arroz 150 g → 100 g"; Ceia "Pasta de amendoim → iogurte
     natural 170 g"; Calorias do dia "2.400 → 2.200 kcal".
   - Recado opcional do Rogério. Botão "Entendi". **Motivo e observação interna não aparecem.**
6. **Evolução — "Motivação visual"** ("MINHA EVOLUÇÃO · −3,6 KG EM 12 SEM"):
   - Gráfico com abas Peso / Cintura / % gordura; linhas azuis = plano novo.
   - Fotos lado a lado (03/09 × 26/11); "Baixar minha evolução (PDF)" na própria tela. (Detalhado em ava1.)
7. **Feedback semanal — "Uma vez por semana"** ("FEEDBACK SEMANAL · TODO DOMINGO · COMO FOI A SEMANA?"), 1–2 min:
   1. Quanto do plano você seguiu? 100% · 75% · 50% · Menos de 50%; se < 100%: "O que atrapalhou?" Fome ·
      Falta de tempo · Fim de semana/evento · Não gostei de um alimento · Outro.
   2. Alguma refeição foi difícil? Café · Almoço · Lanche · Jantar · Ceia · Nenhuma.
   3. Peso em jejum (em jejum, logo após acordar).
   4–7. Fome, Sono, Energia, Intestino (escala 1–5).
   8. Água por dia: < 1 L · 1–2 L · 2–3 L · > 3 L.
   9. Treinos feitos (de N; N = meta da anamnese) 0…N → "4 de 5 · 80%".
   10. Fotos · 4 posições (opcional).  11. Recado (opcional).  Botão "Enviar feedback". "1 de 2 · role para continuar".
8. **Protocolo de fotos — "Fotos sempre iguais"** ("FEEDBACK · FOTOS DA SEMANA", opcional, 4 posições: frente,
   costas, lado direito, lado esquerdo):
   - Checklist antes da câmera: Mesma roupa das outras fotos · Mesmo local, fundo neutro · Corpo inteiro, dos pés
     à cabeça · Câmera na altura do abdômen · Luz natural. Botões "Ver exemplo" / "Abrir câmera".
   - Câmera "1/4 · Frente": contorno tracejado = sua foto da semana passada; linha na "altura do abdômen";
     "✓ Corpo inteiro · posição igual à anterior"; se cortar pés/cabeça, o app pede de novo.
   - Grade "4 POSIÇÕES ✓" (Frente, Costas, Lado direito, Lado esquerdo) + "Concluir".
9. **Retorno do Rogério — "Resposta dentro do app"** ("FEEDBACK · SEMANA 12 · RETORNO DO ROGÉRIO"):
   - Status Enviado → Em análise → Respondido; "Suas respostas" (Plano 75% · jantar difícil · 68,4 kg; Treinos 4 de 5 ·
     sono 4 · energia 4); mensagem do Rogério em texto ou áudio (▶ Áudio 0:42), com notificação;
     botão "Ver o que mudou no plano".
10. **Assistente — "Dúvidas do seu plano"**: IA responde só com base no plano dele ("Pode sim! No seu plano: 4 col. sopa
    de arroz (100 g) = 150 g de batata-doce cozida. Mesmo carboidrato."); fora disso encaminha ("Boa pergunta: essa
    eu passo para o Rogério te responder. ✓ Enviado para ele"); rodapé "Responde só com base no seu plano. Fora disso,
    encaminha ao Rogério"; "Exames: enviar foto ou PDF · + Enviar" (exames novos de reavaliação, direto na ficha).

## cli0 — parte 2: o lado do Rogério (feedback, exames e privacidade)
1. **Dia do feedback semanal** (na ficha): Dom…Sáb; lembretes automáticos — Véspera: "Amanhã é dia de feedback:
   pese-se em jejum ao acordar." · No dia: "Hoje é dia do seu feedback semanal." **Meta de treinos** (ex.: 5 por semana)
   informada pelo aluno na anamnese; abaixo da meta → pergunta "O que atrapalhou?" (falta de tempo · cansaço ·
   dor/lesão · viagem/evento · outro).
2. **Painel › caixa "Feedbacks da semana"** (semana de 23 a 29/11): filtros Todos · Enviou · Atrasado · Respondido;
   colunas Aluno · Serviço (Nutrição/Gold) · Status · Aderência · Treinos · Peso (↓ / =) · O que atrapalhou;
   ▲ destaque: aderência abaixo de 75%, treinos abaixo da meta ou peso parado.
3. **Responder feedback**: "Esta semana × anteriores" (Sem 10/11/12: aderência, treinos, peso); Atrapalhou, Refeição
   difícil, Recado; "Seu retorno": botões **✦ Dr. Donatto · nutrição** (rascunho só nutrição), **✦ Belmiro · treino**
   (Gold e Treino), **Gravar áudio**, **Ajustar plano**, **Enviar retorno** → "✓ Retorno enviado · a Ana recebe a
   notificação no app". "Rascunho do Dr. Donatto (só nutrição) · você revisa antes de enviar".
4. **Exames** ("tudo na ficha, em um lugar"): Exame · Data · Origem ("Avaliação inicial (formulário)" / "Exame novo ·
   enviado pelo app") · Abrir PDF. Exames iniciais chegam pelo formulário; no app o aluno só envia exames novos
   (foto ou PDF) e o Rogério recebe um aviso.
5. **O que cada um vê**: Admin vê "Calorias 2.400 → 2.200 kcal; Jantar arroz 150 g → 100 g; 🔒 Motivo: Estagnou o
   peso · Início de fase; 🔒 Observação interna". Aluno vê só o que mudou + "Recado do Rogério (opcional)".

## ava1 — Minhas avaliações (histórico interativo com fotos)
Hoje: tabela longa difícil no celular; gráfico com avaliação vazia ("5ª Avaliação" com 0,00); números sem arredondar
(0,7999…); fotos separadas da avaliação.
1. **Resumo primeira × última** ("1ª avaliação (03/03) · última (24/10)"): Peso −3,3 kg (68,2 → 64,9); % gordura −3,8 pts;
   Massa gorda −3,2 kg; Massa magra "mantida"; Cintura −3,5 cm. Setas e cores pelo que é bom (gordura caindo = verde).
   Selo "3 avaliações · feitas por Rogério Costa".
2. **Gráfico interativo**: medidas Peso · % gordura · Massa magra · Massa gorda · Cintura · Quadril…; toque no ponto mostra
   valor, data e diferença ("24/10 · 20,3 % · −3,8 desde 03/03"); só avaliações realizadas, sem barras zeradas.
3. **Linha do tempo**: um cartão por avaliação ("Avaliação 3 · 24/10/2026 · 64,9 kg · 20,3% gordura · cintura 70,5 cm ·
   ✓ Avaliado por Rogério Costa"); ao abrir: abas Composição · Perímetros · Dobras · Fotos; Composição com situação
   (Peso Eutrofia; % gordura, Massa gorda, Massa magra Excelente; Cintura/quadril 0,72 Risco baixo) + comentário do
   Rogério ("Ótima evolução: −3,2 kg de gordura mantendo a massa magra.").
4. **Comparar avaliações A × B**: duas datas; Medida · A · B · Dif. (Cintura, Abdômen, Quadril, Coxa direita, Dobra
   abdominal 22 mm → 16 mm); "Diferenças arredondadas (0,8 cm, não 0,7999…)".
5. **Antes e depois**: fotos com deslizador nas 4 posições (Frente · Costas · Lado dir. · Lado esq.); também com as
   fotos semanais do feedback.
6. **Você publica**: o Rogério revisa e clica "Publicar para o aluno"; o aluno só vê depois de publicada e recebe a
   notificação ("O Rogério publicou sua Avaliação 3. Veja sua evolução!"); ⓘ explica cada termo ("Massa magra: tudo o
   que não é gordura: músculos, ossos, órgãos e água. Manter ou subir é ótimo."); PDF da evolução na mesma tela.
Texto do quadro: avaliações feitas pelo Rogério; mesmos dados do relatório atual, arredondados e sem avaliações vazias;
esta tela **substitui a antiga aba Evolução**.

## pdf1 — PDF do plano alimentar (esboço)
Hoje: marcas (Seven Boys®, Kellogg's®, Panco®, Gallo®…); medida caseira só no ovo; azeite em outro formato; "Escolha uma
das opções abaixo" repetido; carboidrato em vermelho parece alerta; água em dois quadros; endereço no rodapé.
- **Página 1 — resumo para a geladeira**: topo preto com logo e "PLANO ALIMENTAR · RESUMO DO DIA · PARA A GELADEIRA";
  nome; "Dieta para: todos os dias"; à direita kcal e "Água: 3 a 5 litros por dia"; por refeição: horário grande em azul,
  NOME EM CAIXA ALTA, alimentos "Ovos · 3 unidades (135 g)" (medida caseira + gramas, líquidos em ml), **sem
  alternativas**; "Substituições e orientações completas nas próximas páginas."
- **Página 2 — refeições**: topo "PLANO ALIMENTAR · 26.11.2026 · PLANO v4"; nome em azul; "Dieta para"; quadro
  "ORIENTAÇÕES · Água: 3 a 5 litros por dia, distribuídos ao longo do dia." (água num quadro só);
  "RESUMO NUTRICIONAL DA DIETA": kcal, Proteínas (azul) %, Carboidratos (preto) %, Gorduras (cinza) %, Fibras, barra de
  proporção azul/preto/cinza; refeição: "06:00 CAFÉ DA MANHÃ" + "Kcal · Prot · Carb · Gord · Fibras" à direita; cada
  alimento: nome genérico em negrito + medida caseira (gramas) embaixo; alternativas à direita "**Ou:** Mussarela · 1 fatia
  (20 g)" / "Ou: Banana 80 g · Uva rubi 120 g · Melão 250 g · Maçã 100 g"; quadro "OBSERVAÇÕES" da refeição; cada
  refeição inteira na mesma página.
- **Rodapé**: preto, "@rogeriocostatreinador" + "Plano v4 · 26/11/2026 · pág. 2/3"; sem endereço.
- Nomes genéricos, sem marca (pão de milho, whey protein concentrado, azeite extravirgem).
- Gerado pelo app a partir do plano publicado; no app do aluno só o botão "Baixar plano em PDF" (aba Dieta).
- Com ciclo de carbo, "Dieta para" mostra o tipo de dia (ex.: "Dia alto · Seg, Qua, Sex").

## hist1 — Histórico de ajustes da dieta (admin)
Hoje: plano antigo sobrescrito; motivo não registrado; ajuste sem ligação com o resultado.
1. Ao salvar o plano ("Salvar plano"), abre **"Registrar ajuste · v4"**: "O QUE MUDOU (automático, comparando com a v3)":
   Calorias 2.400 → 2.200 kcal; Carboidrato 255 → 205 g; Jantar arroz 150 g → 100 g; Ceia pasta de amendoim → iogurte
   natural. Na Prescrição: meta "2.200 kcal · antes 2.400 (−200)"; refeições alteradas destacadas.
2. **Motivo** em um clique (vários): Estagnou o peso · Fome · Rotina mudou · Treino mudou · Exame · Preferência · Início de
   fase · Ciclo de carbo.
3. **Observação interna (o paciente não vê)**; **Dados do momento (da última avaliação)**: Peso 68,4 kg · Gordura 24% ·
   Fase: cutting · semana 6. Botões "Pular" e "✓ Salvar ajuste" → "✓ Ajuste v4 salvo no histórico da Ana".
4. **Ficha › aba "Ajustes · 4"**: linha do tempo v4/v3/v2/v1: data · kcal · o que mudou · motivo (selos) · peso/gordura do
   momento; "⇄ Comparar duas versões" e "Filtrar por motivo".
5. **Comparar versões** v3 × v4 (Calorias, Proteína, Carboidrato, Gordura, refeições alteradas) e "↺ Restaurar a v3"
   ("Restaurar cria uma v5 igual à v3 (nada é apagado)").
6. **Peso × ajustes da dieta**: gráfico de peso por semana com linhas azuis verticais v1…v4 e notas ("v2 → caiu 4 semanas
   seguidas", "v3 → peso parado 3 semanas").
7. **Dr. Donatto lê o histórico** antes de sugerir ("CONSULTANDO v4 · 2.200 kcal · Estagnou o peso · Início de fase …";
   "Vi no histórico: o corte de 200 kcal da v2 funcionou por 4 semanas, e na v3 o peso estagnou…"). Decisão continua do Rogério.
8. O paciente vê só o que mudou, nunca o motivo nem a observação interna.

## crm1 — CRM: clientes organizados por serviço
Hoje: clientes misturados; renovação de memória; sem visão do funil.
1. **Pacientes com serviço**: filtros Todos · Nutrição · Gold · Treino (contagem); colunas Paciente · Serviço (etiqueta) ·
   Vence em (X dias; laranja perto) · Etapa · Próxima ação (Responder feedback · Renovar · Feedback domingo ·
   Reavaliação em 3 dias).
2. **Serviço contratado** (ficha): Nutrição / Gold / Treino → Plano ("Consultoria nutricional · bimestral (60 dias)";
   "Consultoria Gold · trimestral (90 dias)"), Início e Fim, Pagamento: pago; Dia do feedback semanal (lembrete na véspera
   e no dia); **Módulos ativos**: Dieta · Treino · Feedback nutricional · Feedback completo (com bloco de treino) ·
   Feedback de treino — ligam sozinhos pelo serviço.
   Durações: Nutricional e Treino bimestral (60 dias), Gold trimestral (90 dias).
   Módulos: Nutrição = Dieta + Feedback nutricional; Gold = Dieta + Treino + Feedback completo; Treino = Treino +
   Feedback de treino. A área do paciente mostra só os módulos do serviço dele.
   Nomes: "Consultoria Gold" e "Personal Gold" (para não confundir com o personal presencial).
3. **Funil de clientes** em colunas: Lead · Agendado · Pago · Formulário · Avaliação · Plano entregue · Acompanhamento ·
   Renovação · **Renovou / Encerrado**; filtros Nutrição · Gold · Treino; as etapas iniciais andam sozinhas com o funil de
   vendas ("⚡ Júlia enviou o formulário: card movido sozinho").
4. **Renovações** (entram 15 dias antes de vencer): Cliente · Serviço · Vence em · Aderência · Resultado (−4,2 kg;
   +6 kg no agachamento) · "Mensagem de renovação" (rascunho: "Diego, faltam 9 dias para fechar seu ciclo da Consultoria
   Gold. Em 3 meses foram −4,2 kg com 85% de aderência! Quer garantir o próximo trimestre?" → Enviar no app / Enviar no
   WhatsApp) · "↑ sugerir Gold".
5. **Números do mês** (Painel): Clientes ativos (23 · Nutrição 11 · Gold 7 · Treino 5); Renovações no mês (6 de 8, previstas ×
   feitas); Taxa de renovação (75%, últimos 3 meses); Feedbacks sem resposta (3, responder hoje); barras de clientes ativos
   por serviço.

## Também pedido pelo usuário
- Revisar toda a responsividade de UI/UX (celular, tablet, notebook) das telas novas e existentes.
