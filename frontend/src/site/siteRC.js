/* eslint-disable */
// Site do Rogério Costa, portado do artifact do site (marcação e roteiro originais).
// Montado dentro de `root` (escopo .site-rc); devolve a função que desmonta e remove as escutas.
// Gerado por gera_site_js.py — para mudar textos, edite aqui mesmo.
const MARCACAO = "<svg width=\"0\" height=\"0\" style=\"position:absolute\" aria-hidden=\"true\"><symbol id=\"wa\" viewBox=\"0 0 24 24\"><path fill=\"currentColor\" d=\"M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1 2.7c.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z\"/></symbol></svg>\n\n<nav>\n  <div class=\"wrap\">\n    <a class=\"logo\" href=\"#inicio\" aria-label=\"Rogério Costa — início\"><img src=\"/site/logo.png\" alt=\"Rogério Costa — Treinador e Nutricionista\"></a>\n    <ul>\n      <li><a href=\"#sobre\">Sobre</a></li>\n      <li><a href=\"#servicos\">Planos</a></li>\n      <li><a href=\"#resultados\">Resultados</a></li>\n      <li><a href=\"/login-paciente\" class=\"app-link\">Área do aluno</a></li>\n      \n    </ul>\n    <a class=\"btn\" href=\"#inicio\" data-go=\"contato\">Falar comigo</a>\n  </div>\n</nav>\n\n<main id=\"view\"></main>\n\n<section class=\"band tex about\" id=\"sobre\">\n  <div class=\"wrap\">\n    <div class=\"pic rv\"><img src=\"/site/portrait.jpg\" alt=\"Rogério Costa\"></div>\n    <div class=\"txt rv\">\n      <span class=\"tag\">Quem será o seu treinador?</span>\n      <h2>Rogério Costa</h2>\n      <p class=\"lead\" style=\"margin-top:20px\">Treinador e nutricionista especializado em ganho de massa muscular e definição. São mais de 10 anos prescrevendo treinos e 6 anos na nutrição esportiva, com pós-graduação em Bodybuilding Coach.</p>\n      <p>Criei o Método RC para planejar treino e alimentação de forma integrada, com estratégias personalizadas, acompanhadas de perto e ajustadas conforme a sua evolução.</p>\n      <div class=\"pill\"><span>+10 anos de treino</span><span>6 anos de nutrição esportiva</span><span>Pós em Bodybuilding Coach</span></div>\n    </div>\n  </div>\n</section>\n\n<section class=\"band cta\" id=\"contato\">\n  <div class=\"wrap\">\n    <div>\n      <h2>Seja bem-vindo(a) ao meu time</h2>\n      <p>Me chame no WhatsApp, tire suas dúvidas e receba a pré-consulta para começarmos.</p>\n    </div>\n    <a class=\"btn\" href=\"#inicio\" data-go=\"contato\"><svg><use href=\"#wa\"/></svg>Falar no WhatsApp</a>\n  </div>\n</section>\n\n<footer>\n  <div class=\"wrap\">\n    <img src=\"/site/logo.png\" alt=\"Rogério Costa — Treinador e Nutricionista\">\n    <p class=\"app-links\"><a href=\"/login-paciente\">Área do aluno</a><a href=\"/login\">Acesso profissional</a></p>\n  </div>\n</footer>\n<div class=\"story\" id=\"story\" hidden role=\"dialog\" aria-modal=\"true\" aria-label=\"Depoimentos em vídeo\">\n  <button type=\"button\" class=\"st-arw\" data-st=\"prev\" aria-label=\"Vídeo anterior\">‹</button>\n  <div class=\"st-box\">\n    <video playsinline preload=\"auto\"></video>\n    <div class=\"st-bars\"></div>\n    <div class=\"st-head\"><img src=\"/site/mark.png\" alt=\"\"><span class=\"st-name\"></span><span class=\"sp\"></span><button type=\"button\" class=\"st-ic\" data-st=\"mute\" aria-label=\"Ligar ou desligar o som\">🔊</button><button type=\"button\" class=\"st-ic\" data-st=\"close\" aria-label=\"Fechar\">✕</button></div>\n    <button type=\"button\" class=\"st-tap p\" data-st=\"prev\" aria-label=\"Voltar\"></button>\n    <button type=\"button\" class=\"st-tap m\" data-st=\"toggle\" aria-label=\"Pausar ou continuar\"></button>\n    <button type=\"button\" class=\"st-tap n\" data-st=\"next\" aria-label=\"Avançar\"></button>\n    <div class=\"st-foot\"><a class=\"btn\" href=\"#inicio\" data-go=\"contato\"><svg><use href=\"#wa\"/></svg>Quero resultados assim</a></div>\n  </div>\n  <button type=\"button\" class=\"st-arw\" data-st=\"next\" aria-label=\"Próximo vídeo\">›</button>\n</div>\n<a class=\"wa-float\" href=\"#inicio\" data-go=\"contato\" aria-label=\"Falar comigo no WhatsApp\"><svg><use href=\"#wa\"/></svg></a>";

// Vídeos de depoimento completos (> 20 MB) que ainda não estão em /public/site/videos: marque true quando enviar.
const VIDEO_COMPLETO = { deborah: false, le: false };

export function montarSite(root) {
  root.innerHTML = MARCACAO;
  const escutas = [];
  let raf = 0; let vivo = true;
  const ouvir = (alvo, tipo, fn, op) => { alvo.addEventListener(tipo, fn, op); escutas.push([alvo, tipo, fn, op]); };
  const porId = (id) => root.querySelector('#' + CSS.escape(id));

  const wa=`<svg><use href="#wa"/></svg>`;
  const ONLINE_STEPS=[['Diagnóstico','Avaliação física e nutricional, presencial ou online, para entender a sua rotina, o seu histórico e o seu objetivo.'],['Seu plano','Você recebe o seu plano personalizado, direto no aplicativo.'],['Acompanhamento','Toda semana você me envia fotos, medidas, peso e como foi a sua semana.'],['Ajustes','O plano é ajustado sempre que a sua evolução pedir.']];
  const PERSONAL_STEPS=[['Diagnóstico','Avaliação física para entender a sua rotina, o seu histórico e o seu objetivo.'],['Plano de treino','Treino planejado para o seu objetivo e o seu nível.'],['Aulas','Treino comigo ao seu lado, com técnica e carga ajustadas na hora.'],['Reavaliação','Acompanhamos a sua evolução e ajustamos o treino sempre que for preciso.']];
  const ON=[
   {id:'consultoria-gold',x:'Treino + dieta',t:'Consultoria Fitness Gold',d:'Treino e dieta integrados, com um único profissional',img:'gold.jpg',pos:'50% 50%',badge:'Completo',
    sub:'Treino e dieta integrados, montados juntos e ajustados durante todo o trimestre.',
    para:'Para quem quer o pacote completo à distância: um único profissional cuidando do treino e da alimentação.',
    l:['Pré-consulta completa','Treino e dieta integrados','Protocolo de fotos','Ajustes de treino e alimentação'],
    f:[['Tudo conversa','Treino e dieta planejados juntos, sem conflito entre profissionais.'],['Três meses de acompanhamento','Tempo para ver mudança de verdade e ajustar o caminho.'],['Suporte direto','Dúvidas resolvidas comigo, pelo WhatsApp.']]},
   {id:'consultoria-nutrition',x:'Plano nutricional',t:'Consultoria Nutrition',d:'Dieta personalizada para a sua rotina e as suas preferências',img:'nutrition.jpg',pos:'55% 70%',
    sub:'Plano alimentar personalizado, com comida de verdade e montado para a sua rotina.',
    para:'Para quem já treina, ou quer começar, e precisa acertar a alimentação para emagrecer, ganhar massa ou melhorar a saúde.',
    l:['Pré-consulta completa','Dieta com substituições','Protocolo de fotos','Ajustes ao longo do plano'],
    f:[['Comida de verdade','Alimentos simples do dia a dia, sem ultraprocessados.'],['Substituições','Opções para trocar sem sair da estratégia.'],['Ajustes contínuos','A dieta muda conforme o seu corpo responde.']]},
   {id:'consultoria-training',x:'Planejamento de treino',t:'Consultoria Training',d:'Treino no aplicativo, com vídeo de cada exercício',img:'training.jpg',pos:'62% 35%',
    sub:'Treino montado para o seu objetivo, com acompanhamento à distância.',
    para:'Para quem treina sozinho na academia e quer um treino profissional, com começo, meio e fim.',
    l:['Pré-consulta completa','Treino para o seu objetivo','Protocolo de fotos','Ajustes ao longo do plano'],
    f:[['Treino com objetivo','Divisão, volume e exercícios escolhidos para o seu resultado.'],['Evolução medida','Protocolo de fotos para comparar com precisão.'],['Ajustes contínuos','O treino evolui junto com você.']]}
  ];
  const PR=[
   {t:'Silver',a:'12 aulas',badge:'Mais vendido'},
   {t:'Gold',a:'30 aulas'},
   {t:'Diamond',a:'50 aulas'}
  ];
  const CAT=[
   {id:'consultoria-online',t:'Consultoria online',d:'Treino e dieta no aplicativo, com acompanhamento à distância, onde você estiver.',img:'card-online.jpg',pos:'50% 15%',x:'Treino, nutrição ou acompanhamento completo',go:'Conhecer a consultoria online'},
   {id:'atendimento-presencial',t:'Atendimento presencial',d:'Treino comigo ao seu lado, com acompanhamento em cada série.',img:'personal.jpg',pos:'50% 30%',x:'Pacotes de 12, 30 e 50 aulas',go:'Conhecer o atendimento presencial'}
  ];

  const DEP=[
   ['caio-felipe','Caio Felipe','De 15,5% para 10% de gordura em 3 meses',['Mesmo já treinando há dois anos, sentia que faltava um acompanhamento de verdade. Com a consultoria do Rogério, evoluí rápido: em 3 meses, reduzi meu percentual de gordura de 15,5% para 10% e ainda tive uma melhora notável na saúde.','A dieta é prática e adaptada à rotina, os treinos são bem explicados, e o suporte pelo WhatsApp é excelente. Recomendo muito pra quem busca resultados reais e duradouros.']],
   ['flavia-fantin','Flavia Fantin','De 73 kg para 61 kg',['Já tinha resultados com os treinos do Rogério, mas faltava disciplina. Com a consultoria, tudo ficou mais claro: alimentação, treinos certos e constância.','Logo nos primeiros meses vi mais energia, menos inchaço e motivação renovada. Amei o suporte, o plano feito pra mim e os ajustes frequentes.','Saí dos 73 kg para 61 kg com mais disposição, autoestima e saúde. Foi uma verdadeira virada de chave! Recomendo pra quem quer mudar de verdade com acompanhamento de excelência.']],
   ['lilian-oliveira','Lilian Oliveira','8 kg a menos em 10 meses, na menopausa',['Entrei na menopausa há três anos e, mesmo treinando com constância, não via resultados. Com a consultoria do Rogério, tudo mudou: dieta e treino adequados, suporte profissional e organização fizeram toda a diferença.','Nos primeiros meses já perdi peso — algo que não havia conseguido em um ano de treino. Em 10 meses, foram 8 kg a menos!','Recomendo muito pra quem busca saúde, energia e o shape tão sonhado. O investimento vale a pena quando temos um profissional tão qualificado ao lado.']],
   ['eduarda-freire','Eduarda Freire','7% de gordura a menos em 3 meses',['Procurei o Rogério porque estagnei no emagrecimento e queria conquistar definição. Sempre tive dificuldade em manter constância na alimentação e um treino focado.','Com o acompanhamento dele, perdi 7% de gordura em três meses, ganhei massa magra e vi resultados reais — tudo isso sem dieta restritiva.','Recomendo muito pra quem quer mudar o estilo de vida com saúde e consistência.']],
   ['kaue-lopes','Kauê Lopes','8% de gordura a menos em 3 meses',['Busquei o Rogério pra ganhar hipertrofia e definição muscular. Tinha dificuldade com horários e quantidades na alimentação, mas com a consultoria tudo ficou mais claro.','Em 3 meses, reduzi 8% de gordura e me senti mais saudável e disposto no dia a dia.','O suporte com treinos e ajustes na dieta fez toda a diferença. Recomendo pra quem quer ganhar massa de forma saudável e organizada.']],
   ['carolina-costa','Carol Costa','Menos gordura, mais massa magra e controle dos doces',['Procurei o Rogério pra perder gordura, ganhar massa magra e melhorar a celulite. Sempre tive dificuldade com treino por insegurança na execução, mas o app e o suporte dele fizeram toda diferença — me senti mais confiante e mantive a rotina.','A alimentação também foi um ponto-chave: nada radical, sem cortar tudo, mas com estratégias que me ajudaram a controlar o vício em doces. Em poucas semanas, já estava mais disciplinada, com mais energia e ânimo pra treinar.','É uma mudança leve, mas com muito foco e resultado real. Uma virada de chave na minha vida!']],
   ['fernanda-zecchin','Fernanda Zecchin','Aluna desde 2016',['Procurei o Rogério após sofrer lesões no joelho por treinar sem orientação. Sentia dores constantes e desmotivação. Com a consultoria, tudo mudou: em um mês, ganhei energia, reduzi as dores e melhorei o fortalecimento muscular.','Gosto muito do suporte constante, da alimentação sem restrições e dos ajustes personalizados. Estou com ele desde 2016 — e não troco por ninguém!']],
   ['rafaela-freire','Rafaela Freire','Mais definição e menos inchaço',['Procurei o Rogério porque não sabia o que comer nem como treinar pra alcançar meus objetivos. Em pouco tempo, vi melhora no rendimento, mais definição, menos inchaço e redução no percentual de gordura.','O que mais gostei foi o suporte diário e o plano totalmente personalizado pra minha rotina.','Recomendo pra quem quer evoluir de verdade e ter mais resultado nos treinos e na definição muscular.']],
   ['florence-van-gent','Florence Van Gent','Mais definição sem perder rendimento',['Procurei o Rogério pra reduzir gordura, ganhar definição e ter mais energia nos treinos. Tinha dificuldade em ajustar a alimentação sem perder rendimento, mas com a consultoria tudo ficou mais claro.','O plano alimentar foi prático, sem mudanças radicais, e os treinos bem direcionados. Logo vi redução no inchaço e mais definição muscular.','Recomendo pra quem quer resultados reais com treino e nutrição alinhados aos seus objetivos.']],
   ['tatiana-brandao','Tatiana Brandão','Mais disposição e sono melhor',['Procurei o Rogério porque vivia desmotivada e com preguiça de treinar. Logo no início, senti a diferença: minha insônia melhorou, ganhei disposição no dia a dia e passei a treinar com mais ânimo.','Os treinos são focados nos meus objetivos e o Rogério está sempre me ensinando como evoluir. Super recomendo, especialmente pra quem sofre com desmotivação e insônia!']],
   ['naiara-jambo','Naiara Jambo','Mais disposição e hábitos melhores',['Procurei o Rogério porque admiro profissionais que realmente se dedicam aos resultados dos alunos. Antes me sentia perdida na alimentação e sem constância, mas com a consultoria tudo ficou claro, prático e bem estruturado.','Logo nas primeiras semanas já tive mais disposição, menos inchaço e hábitos muito melhores. Gosto do suporte individualizado e dos ajustes frequentes, mostrando que cada aluno é tratado de forma única.','Recomendo pra quem quer transformar corpo e mente com saúde e acompanhamento de verdade.']]
  ];
  const EX={
   'caio-felipe':'Em 3 meses, reduzi meu percentual de gordura de 15,5% para 10%. A dieta é prática e adaptada à rotina, e os treinos são bem explicados.',
   'flavia-fantin':'Saí dos 73 kg para 61 kg com mais disposição, autoestima e saúde. Foi uma verdadeira virada de chave!',
   'lilian-oliveira':'Mesmo treinando com constância, não via resultados. Com a consultoria, tudo mudou: em 10 meses, foram 8 kg a menos!',
   'eduarda-freire':'Perdi 7% de gordura em três meses, ganhei massa magra e vi resultados reais — tudo isso sem dieta restritiva.',
   'kaue-lopes':'Tinha dificuldade com horários e quantidades na alimentação. Em 3 meses, reduzi 8% de gordura e me senti mais saudável e disposto.',
   'carolina-costa':'Nada radical, sem cortar tudo, mas com estratégias que me ajudaram a controlar o vício em doces. Uma virada de chave na minha vida!',
   'fernanda-zecchin':'Em um mês, ganhei energia, reduzi as dores e melhorei o fortalecimento muscular. Estou com ele desde 2016 — e não troco por ninguém!',
   'rafaela-freire':'Vi melhora no rendimento, mais definição, menos inchaço e redução no percentual de gordura. O plano é totalmente personalizado pra minha rotina.',
   'florence-van-gent':'O plano alimentar foi prático, sem mudanças radicais, e os treinos bem direcionados. Logo vi menos inchaço e mais definição muscular.',
   'tatiana-brandao':'Logo no início, senti a diferença: minha insônia melhorou, ganhei disposição no dia a dia e passei a treinar com mais ânimo.',
   'naiara-jambo':'Com a consultoria tudo ficou claro, prático e bem estruturado. Nas primeiras semanas já tive mais disposição, menos inchaço e hábitos muito melhores.'
  };
  const VIDS=[['bete','Bete','1:23'],['deborah','Deborah','3:01',VIDEO_COMPLETO.deborah?'deborah':'deborah-preview'],['le','Lê','3:11',VIDEO_COMPLETO.le?'le':'le-preview']];
  const deps=()=>`<section class="band ad-sec" id="resultados">
    <div class="wrap">
      <span class="tag rv">Resultados</span>
      <h2 class="rv">A próxima evolução pode ser a sua</h2>
      <div class="ad-grid">${[12,1,2,3,4,5,6,7,8,9,10,11,12,1,2,3,4,5,6,7,8,9,10,11].map((i,j)=>`<figure class="ad"${j>11?' aria-hidden="true"':''}><img src="/site/ad/ad${i}.jpg" alt="${i===2?'Antes e depois de Rogério Costa':'Antes e depois de aluno'}" loading="lazy">${i===2?'<span class="me-tag">Minha evolução</span>':''}</figure>`).join('')}</div>
    </div>
  </section><section class="band deps">
    <div class="wrap">
      <div class="dep-h">
        <div><span class="tag rv">Depoimentos</span><h2 class="rv">Quem já evoluiu comigo</h2></div>
        <div class="dep-nav"><button type="button" data-dep="-1" aria-label="Anterior">‹</button><button type="button" data-dep="1" aria-label="Próximo">›</button></div>
      </div>
      <div class="vids">${VIDS.map((v,i)=>`<figure class="vid"><video class="pv" src="/site/videos/${v[0]}-preview.mp4" poster="/site/videos/${v[0]}-poster.jpg" muted loop playsinline autoplay preload="metadata" aria-hidden="true"></video><button type="button" data-vid="${i}" aria-label="Assistir depoimento de ${v[1]}"><span class="dur">${v[2]}</span><i></i><b>${v[1]}</b><small>Toque para assistir com som</small></button></figure>`).join('')}</div>
      <div class="dep-track">${DEP.map(d=>`<article class="dep">
        <header><img src="/site/dep/${d[0]}.png" alt="${d[1]}" loading="lazy"><div><b>${d[1]}</b><span class="hl">${d[2]}</span></div></header>
        <blockquote class="ex"><p>“${EX[d[0]]}”</p></blockquote>
        <details><summary>Ler depoimento completo</summary><blockquote>${d[3].map(p=>`<p>${p}</p>`).join('')}</blockquote></details></article>`).join('')}</div>
    </div>
  </section>`;
  ouvir(document,'click',e=>{const b=e.target.closest('[data-dep]');if(!b)return;const t=b.closest('.deps').querySelector('.dep-track');const dir=+b.dataset.dep,end=t.scrollWidth-t.clientWidth;
    if(dir>0&&t.scrollLeft>=end-8)t.scrollTo({left:0,behavior:'smooth'});
    else if(dir<0&&t.scrollLeft<=8)t.scrollTo({left:end,behavior:'smooth'});
    else t.scrollBy({left:dir*t.clientWidth*.9,behavior:'smooth'})});
  const SV=porId('story'),SB=SV.querySelector('.st-box'),SVv=SB.querySelector('video');let si=0,swiped=false;
  SV.querySelector('.st-bars').innerHTML=VIDS.map(()=>'<span><i></i></span>').join('');
  const bars=()=>SV.querySelectorAll('.st-bars i');
  const pvs=on=>root.querySelectorAll('.vid .pv').forEach(p=>on?p.play().catch(()=>{}):p.pause());
  const stLoad=()=>{const v=VIDS[si];SVv.poster=`/site/videos/${v[0]}-poster.jpg`;SVv.src=`/site/videos/${v[3]||v[0]}.mp4`;SV.querySelector('.st-name').textContent=v[1];
    bars().forEach((b,k)=>{b.style.transition='none';b.style.width=k<si?'100%':'0';b.offsetWidth;b.style.transition=''});SVv.muted=false;SV.querySelector('[data-st=mute]').textContent='🔊';SVv.play().catch(()=>SB.classList.add('paused'))};
  const stOpen=i=>{si=i;SV.hidden=false;document.body.style.overflow='hidden';pvs(false);stLoad()};
  const stClose=()=>{SVv.pause();SVv.removeAttribute('src');SVv.load();SV.hidden=true;document.body.style.overflow='';pvs(true)};
  const stGo=d=>{const n=si+d;if(n<0){SVv.currentTime=0;return}if(n>=VIDS.length){stClose();return}si=n;stLoad()};
  const stToggle=()=>SVv.paused?SVv.play():SVv.pause();
  SVv.addEventListener('timeupdate',()=>{const b=bars()[si];if(b&&SVv.duration)b.style.width=(SVv.currentTime/SVv.duration*100)+'%'});
  SVv.addEventListener('ended',()=>stGo(1));
  SVv.addEventListener('play',()=>SB.classList.remove('paused'));
  SVv.addEventListener('pause',()=>{if(!SV.hidden)SB.classList.add('paused')});
  SB.addEventListener('touchstart',e=>{const t=e.touches[0];SB._x=t.clientX;SB._y=t.clientY;swiped=false},{passive:true});
  SB.addEventListener('touchend',e=>{const t=e.changedTouches[0],dx=t.clientX-SB._x,dy=t.clientY-SB._y;
    if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)){swiped=true;stGo(dx<0?1:-1)}else if(dy>100){swiped=true;stClose()}});
  ouvir(document,'click',e=>{
    const b=e.target.closest('[data-vid]');if(b){stOpen(+b.dataset.vid);return}
    if(SV.hidden)return;
    if(e.target===SV){stClose();return}
    const a=e.target.closest('[data-st]');if(!a)return;
    if(swiped){swiped=false;return}
    const k=a.dataset.st;
    if(k==='close')stClose();else if(k==='prev')stGo(-1);else if(k==='next')stGo(1);else if(k==='toggle')stToggle();
    else if(k==='mute'){SVv.muted=!SVv.muted;a.textContent=SVv.muted?'🔇':'🔊'}});
  ouvir(document,'keydown',e=>{if(SV.hidden)return;
    if(e.key==='Escape')stClose();else if(e.key==='ArrowRight')stGo(1);else if(e.key==='ArrowLeft')stGo(-1);else if(e.key===' '){e.preventDefault();stToggle()}});
  ouvir(document,'pointerdown',e=>{const t=e.target.closest('.dep-track,.ad-grid');if(t){t.dataset.hold=Date.now();t._x=null}},{passive:true});
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){let last=0;const tick=ts=>{const dt=Math.min(ts-last,50);last=ts;
    root.querySelectorAll('.ad-grid').forEach(t=>{
      if(t.querySelector('details[open]')||Date.now()-(+t.dataset.hold||0)<4000)return;
      const k=t.children,n=k.length/2;if(!n)return;
      const loop=k[n].offsetLeft-k[0].offsetLeft;
      t._x=(t._x==null?t.scrollLeft:t._x)+dt*.045;
      if(t._x>=loop)t._x-=loop;
      t.scrollLeft=t._x;
    });if(vivo)raf=requestAnimationFrame(tick)};raf=requestAnimationFrame(tick)}

  const card=(x,big)=>`<a class="poster${big?' big':''}" href="#${x.id}" aria-label="${x.t}">
     <span class="bg" style="background-image:url(/site/${x.img});background-position:${x.pos}"></span>
     <img class="logo-s" src="/site/mark.png" alt="">${x.badge?`<span class="badge">${x.badge}</span>`:''}
     <span class="info"><strong>${x.t}</strong><span>${x.d}</span>${x.x?`<span class="x">${x.x}</span>`:''}${x.p?`<span><em>${x.p}</em> · ${x.per}</span>`:''}<span class="go">${x.go||'Ver apresentação'} ›</span></span></a>`;
  const steps=s=>`<div class="steps">${s.map((v,i)=>`<div class="step rv"><b>${['Primeiro','Segundo','Terceiro','Quarto'][i]} passo</b><h3>${v[0]}</h3><p>${v[1]}</p></div>`).join('')}</div>`;
  const feat=f=>`<div class="feat">${f.map(v=>`<div class="rv"><i></i><h3>${v[0]}</h3><p>${v[1]}</p></div>`).join('')}</div>`;
  const hero=(o)=>`<header class="band svc2">
    <div class="wrap">
      <a class="back sv-b" href="#${o.backId}">‹ ${o.back}</a>
      <div class="sv-t">
        <span class="tag rv">${o.k}</span>
        <h1 class="rv">${o.t}</h1>
        <p class="lead rv">${o.sub}</p>
        <div class="acts rv">${o.acts}</div>
      </div>
      <figure class="sv-i"><img src="/site/${o.img}" alt="" style="object-position:${o.pos}"></figure>
    </div>
  </header>`;

  const homeMe=()=>`<header class="band me tex" id="quem">
    <div class="wrap">
      <div class="txt rv">
        <h2>Quem vai te acompanhar</h2>
        <p class="lead">Sou <strong>Rogério Costa</strong>, treinador e nutricionista especializado em <strong>ganho de massa muscular e definição</strong>.</p>
        <p class="lead"><strong>Criei o Método RC</strong> para planejar treino e alimentação de forma integrada, a partir da sua rotina, do seu histórico e do seu objetivo — com estratégias personalizadas, acompanhadas de perto e ajustadas conforme a sua evolução.</p>
        <div class="stats">
          <div><b>+10 anos</b>em treinamento personalizado</div>
          <div><b>6 anos</b>em nutrição esportiva</div>
          <div><b>Pós</b>graduação em Bodybuilding Coach</div>
        </div>
        <div class="acts">
          <a class="btn" href="#inicio" data-go="contato">${wa}Quero começar com você</a>
          <a class="btn line" href="#inicio" data-go="servicos">Ver planos</a>
        </div>
      </div>
      <div class="ph"><img src="/site/inicio.jpg" alt="Rogério Costa no consultório, ao lado da placa Rogério Costa — Treinador e Nutricionista"></div>
    </div>
  </header>`;
  const method=()=>`<section class="band tex method" id="metodo">
    <div class="wrap">
      <div class="m-head">
        <div class="rv">
          <span class="tag">Metodologia exclusiva</span>
          <h2>Método RC</h2>
          <p class="m-sub">Treino e nutrição em um só método</p>
        </div>
        <p class="lead rv">Treino e dieta planejados em conjunto, por quem entende dos dois. Como treinador e nutricionista, garanto que os dois trabalhem na mesma direção — com um acompanhamento completo, um único profissional, um único plano e um único aplicativo.</p>
      </div>
      <div class="eq rv">
        <div class="eq-c"><img src="/site/mark.png" alt=""><h3>Musculação</h3><p>Treino que evolui com você: exercícios, séries e cargas planejados para o seu objetivo e o seu nível.</p></div>
        <span class="eq-op" aria-hidden="true">+</span>
        <div class="eq-c"><img src="/site/mark.png" alt=""><h3>Nutrição</h3><p>Dieta planejada para o seu objetivo, com alimentos simples e fáceis de encaixar na rotina.</p></div>
        <span class="eq-op" aria-hidden="true">=</span>
        <div class="eq-c res"><h3>Mais músculo, mais definição</h3><p>Resultado que cabe na sua rotina, sem abrir mão da vida social.</p></div>
      </div>
      <ol class="m-steps">
        <li class="rv"><b>01</b><h3>Diagnóstico</h3><p>Avaliação física e nutricional para entender a sua rotina, o seu histórico e o seu ponto de partida.</p></li>
        <li class="rv"><b>02</b><h3>Estratégia integrada</h3><p>Treino e dieta planejados em conjunto, na mesma direção.</p></li>
        <li class="rv"><b>03</b><h3>Acompanhamento</h3><p>Toda semana você me envia fotos, medidas, peso e como foi a sua semana.</p></li>
        <li class="rv"><b>04</b><h3>Ajustes</h3><p>Treino e alimentação ajustados sempre que a sua evolução pedir.</p></li>
      </ol>
    </div>
  </section>`;
  const home=()=>homeMe()+`<section class="band home tex" id="servicos">
    <div class="wrap">
      <div class="intro rv"><span class="tag">Serviços</span><h2>Como você quer evoluir?</h2></div>
      <div class="quad">${[...ON.map(x=>({...x,x:'Online: '+x.x})),{...CAT[1],x:'Presencial: Personal na academia'}].map(x=>card(x)).join('')}</div>
    </div>
  </section>`+deps();

  const online=()=>`<header class="band tex hub" id="planos-online">
      <div class="wrap">
        <a class="back" href="#inicio">‹ Início</a>
        <span class="tag">Consultoria online</span>
        <h1>Escolha como quer ser acompanhado</h1>
        <p class="lead">Chega de treinar e comer sem saber se está no caminho certo: eu monto o seu plano, acompanho a sua evolução toda semana e ajusto o que for preciso para você ganhar músculo e definir, de onde estiver.</p>
        <div class="trio">${ON.map(x=>card(x)).join('')}</div>
      </div>
    </header>`+deps();

  const goldPage=x=>hero({img:x.img,pos:x.pos,backId:'servicos',back:'Todos os planos',k:'Consultoria online',t:x.t,
      sub:'Seu treinador e nutricionista em um único acompanhamento: treino e dieta planejados juntos e adaptados à sua rotina, com acompanhamento semanal, ajustes sempre que necessário e suporte direto comigo.',
      acts:`<a class="btn" href="#inicio" data-go="contato">${wa}Consultar valores no WhatsApp</a>`})+`
    <section class="band">
      <div class="wrap">
        <span class="tag rv">Para quem é</span>
        <h2 class="rv">Feito para quem quer ganhar massa e definir</h2>
        <div class="g-main">
          <div class="rv"><h3>Ganho de massa muscular</h3><p>Ganhar músculo com o mínimo de gordura possível, com treino e alimentação planejados para isso.</p></div>
          <div class="rv"><h3>Definição muscular</h3><p>Reduzir gordura e preservar a massa muscular, com treino e dieta trabalhando juntos para deixar o corpo mais definido.</p></div>
          <div class="rv"><h3>Emagrecimento saudável</h3><p>Perder gordura sem dietas radicais e sem abrir mão da vida social, com mais energia no dia a dia.</p></div>
        </div>
      </div>
    </section>
    <section class="band">
      <div class="wrap two g-how">
        <div>
          <span class="tag rv">Como funciona</span>
          <h2 class="rv">Três passos, do planejamento à evolução</h2>
          <ol class="g-steps">
            <li class="rv"><b>1</b><div><h3>Avaliação e planejamento</h3><p>Após a confirmação do pagamento, você recebe um link para agendar a sua consulta, presencial no meu consultório ou online. Analiso o seu perfil, rotina, histórico e objetivos e, <strong>em até 72 horas</strong>, entrego o seu treino e o seu plano alimentar personalizados.</p></div></li>
            <li class="rv"><b>2</b><div><h3>Acompanhamento semanal</h3><p>Toda semana você me envia o seu relato: como foi a semana com o plano, fotos, medidas e peso. Com isso eu acompanho a sua evolução de perto, para você nunca ficar perdido no processo.</p></div></li>
            <li class="rv"><b>3</b><div><h3>Ajustes contínuos</h3><p>O seu plano não é fixo. A partir do relato semanal, ajusto treino e alimentação sempre que necessário para você continuar evoluindo.</p></div></li>
          </ol>
        </div>
        <div class="box rv g-box"><h3>O que está incluso</h3><ul class="inc">${[
          'Consulta e avaliação completa, presencial no consultório ou online',
          'Treino e plano alimentar personalizados, reunidos no meu aplicativo exclusivo',
          'Acompanhamento semanal com análise de fotos, medidas e peso',
          'Ajustes no treino e na dieta conforme a sua evolução',
          'Suporte ilimitado pelo meu WhatsApp particular'].map(v=>`<li>${v}</li>`).join('')}</ul>
          <p class="tot">Valores e condições de pagamento direto comigo, pelo WhatsApp.</p>
          <a class="btn" href="#inicio" data-go="contato">${wa}Consultar valores no WhatsApp</a></div>
      </div>
    </section>
    <section class="band">
      <div class="wrap"><span class="tag rv">Outros planos online</span>
        <div class="trio">${ON.filter(v=>v.id!==x.id).map(v=>card(v)).join('')}${card({...CAT[1],x:''})}</div></div>
    </section>`;

  const nutriPage=x=>hero({img:x.img,pos:x.pos,backId:'servicos',back:'Todos os planos',k:'Consultoria online',t:x.t,
      sub:'Comida de verdade, planejada para o seu objetivo e as suas preferências alimentares, com acompanhamento semanal e suporte direto comigo.',
      acts:`<a class="btn" href="#inicio" data-go="contato">${wa}Consultar valores no WhatsApp</a>`})+`
    <section class="band">
      <div class="wrap">
        <span class="tag rv">Para quem é</span>
        <h2 class="rv">Um plano nutricional personalizado que se encaixa na sua rotina</h2>
        <div class="g-main">
          <div class="rv"><h3>Ganho de massa muscular</h3><p>Comer na quantidade e nos horários certos para ganhar músculo com o mínimo de gordura possível.</p></div>
          <div class="rv"><h3>Definição muscular</h3><p>Reduzir gordura e preservar a massa muscular, com uma alimentação planejada para deixar o corpo mais definido.</p></div>
          <div class="rv"><h3>Emagrecimento saudável</h3><p>Perder gordura sem dietas radicais e sem abrir mão da vida social, com mais energia no dia a dia.</p></div>
        </div>
      </div>
    </section>
    <section class="band">
      <div class="wrap two g-how">
        <div>
          <span class="tag rv">Como funciona</span>
          <h2 class="rv">Três passos, da avaliação ao resultado</h2>
          <ol class="g-steps">
            <li class="rv"><b>1</b><div><h3>Avaliação física e nutricional</h3><p>Na primeira consulta, presencial no meu consultório ou online, analiso o seu condicionamento físico atual, a sua composição corporal e a sua rotina alimentar para traçar a melhor estratégia.</p></div></li>
            <li class="rv"><b>2</b><div><h3>Plano alimentar personalizado</h3><p>Elaboro o seu planejamento nutricional levando em consideração a sua rotina e as suas preferências alimentares, com comida de verdade e opções de substituição.</p></div></li>
            <li class="rv"><b>3</b><div><h3>Acompanhamento semanal</h3><p>Toda semana você me envia o seu relato: como foi a semana com o plano, fotos, medidas e peso. Com isso eu acompanho a sua evolução de perto e ajusto a alimentação sempre que necessário.</p></div></li>
          </ol>
        </div>
        <div class="box rv g-box"><h3>O que está incluso</h3><ul class="inc">${[
          'Avaliação nutricional e da composição corporal, presencial ou online',
          'Plano alimentar personalizado para a sua rotina e as suas preferências',
          'Substituições para variar sem sair da estratégia',
          'Acompanhamento semanal com análise de fotos, medidas e peso',
          'Suporte VIP e ilimitado pelo meu WhatsApp particular'].map(v=>`<li>${v}</li>`).join('')}</ul>
          <p class="tot">Valores e condições de pagamento direto comigo, pelo WhatsApp.</p>
          <a class="btn" href="#inicio" data-go="contato">${wa}Consultar valores no WhatsApp</a></div>
      </div>
    </section>
    <section class="band">
      <div class="wrap"><span class="tag rv">Outros planos online</span>
        <div class="trio">${ON.filter(v=>v.id!==x.id).map(v=>card(v)).join('')}${card({...CAT[1],x:''})}</div></div>
    </section>`;

  const trainPage=x=>hero({img:x.img,pos:x.pos,backId:'servicos',back:'Todos os planos',k:'Consultoria online',t:x.t,
      sub:'Seu personal trainer online durante todo o processo: treino no meu aplicativo, com vídeos de cada exercício, acompanhamento semanal e suporte direto comigo.',
      acts:`<a class="btn" href="#inicio" data-go="contato">${wa}Consultar valores no WhatsApp</a>`})+`
    <section class="band">
      <div class="wrap">
        <span class="tag rv">Para quem é</span>
        <h2 class="rv">Chega de treinar sem saber se está evoluindo</h2>
        <div class="g-main">
          <div class="rv"><h3>Ganho de massa muscular</h3><p>Divisão de treino que se encaixa na sua rotina, pensada para o seu músculo crescer de verdade.</p></div>
          <div class="rv"><h3>Definição muscular</h3><p>Estratégias de treino mais eficientes para potencializar o ganho de massa muscular e a perda de gordura.</p></div>
          <div class="rv"><h3>Emagrecimento saudável</h3><p>Musculação e aeróbio combinados de forma estratégica para otimizar a sua queima de gordura.</p></div>
        </div>
      </div>
    </section>
    <section class="band">
      <div class="wrap two g-how">
        <div>
          <span class="tag rv">Como funciona</span>
          <h2 class="rv">Três passos, da avaliação ao resultado</h2>
          <ol class="g-steps">
            <li class="rv"><b>1</b><div><h3>Avaliação da composição corporal</h3><p>Na primeira consulta, presencial no meu consultório ou online, avalio a sua composição corporal, o seu histórico e a sua rotina para identificar o melhor planejamento.</p></div></li>
            <li class="rv"><b>2</b><div><h3>Treino personalizado no aplicativo</h3><p>Prescrevo o seu treino de forma personalizada e você acessa tudo no meu aplicativo, com vídeos e explicações para cada exercício.</p></div></li>
            <li class="rv"><b>3</b><div><h3>Acompanhamento semanal</h3><p>Toda semana você me envia o seu relato: como foram os treinos, fotos, medidas e peso. Com isso eu acompanho a sua evolução de perto e ajusto o treino sempre que necessário.</p></div></li>
          </ol>
        </div>
        <div class="box rv g-box"><h3>O que está incluso</h3><ul class="inc">${[
          'Avaliação da composição corporal, presencial ou online',
          'Treino personalizado para o seu objetivo',
          'Aplicativo de treino com vídeos e explicações de cada exercício',
          'Acompanhamento semanal com análise de fotos, medidas e peso',
          'Suporte VIP e ilimitado pelo meu WhatsApp particular'].map(v=>`<li>${v}</li>`).join('')}</ul>
          <p class="tot">Valores e condições de pagamento direto comigo, pelo WhatsApp.</p>
          <a class="btn" href="#inicio" data-go="contato">${wa}Consultar valores no WhatsApp</a></div>
      </div>
    </section>
    <section class="band">
      <div class="wrap"><span class="tag rv">Outros planos online</span>
        <div class="trio">${ON.filter(v=>v.id!==x.id).map(v=>card(v)).join('')}${card({...CAT[1],x:''})}</div></div>
    </section>`;

  const plan=x=>hero({img:x.img,pos:x.pos,backId:'consultoria-online',back:'Consultoria online',k:x.d,t:x.t,sub:x.sub,
      acts:`<a class="btn" href="#inicio" data-go="contato">${wa}Consultar valores no WhatsApp</a>`})+`
    <section class="band tex">
      <div class="wrap two">
        <div class="rv"><span class="tag">Para quem é</span><h2>${x.para}</h2></div>
        <div class="rv box"><h3>O que está incluso</h3><ul class="inc">${x.l.map(v=>`<li>${v}</li>`).join('')}</ul>
          <p class="tot">Valores e condições de pagamento direto comigo, pelo WhatsApp.</p>
          <a class="btn" href="#inicio" data-go="contato">${wa}Consultar valores no WhatsApp</a></div>
      </div>
    </section>
    <section class="band tex" style="background:#050506">
      <div class="wrap"><span class="tag rv">Por que escolher</span>${feat(x.f)}</div>
    </section>
    <section class="band tex" style="background:#050506">
      <div class="wrap"><span class="tag rv">Outros planos online</span>
        <div class="trio">${ON.filter(v=>v.id!==x.id).map(v=>card(v)).join('')}${card({...CAT[1],x:''})}</div></div>
    </section>`;

  const presencial=()=>hero({img:'personal.jpg',pos:'50% 30%',backId:'servicos',back:'Todos os planos',k:'Personal trainer',t:'Atendimento presencial',
      sub:'Aulas de personal comigo, com acompanhamento de perto em cada treino.',
      acts:`<a class="btn" href="#inicio" data-go="contato">${wa}Falar comigo no WhatsApp</a>`});
  const presencialOld=()=>`
    <section class="band tex">
      <div class="wrap">
        <span class="tag rv">Como é o acompanhamento</span>
        <h2 class="rv">Treino ao seu lado, da primeira à última série</h2>
        <div class="feat g-for">${[['Treino acompanhado','Técnica, carga e ritmo corrigidos na hora, em cada aula.'],['Treino para o seu objetivo','Ganho de massa muscular ou definição, com um plano feito para o seu nível.'],['Avaliação de evolução','Fotos e medidas para acompanhar o seu progresso.'],['Suporte direto','Dúvidas entre as aulas resolvidas pelo WhatsApp.']].map(v=>`<div class="rv"><i></i><h3>${v[0]}</h3><p>${v[1]}</p></div>`).join('')}</div>
      </div>
    </section>
    <section class="band tex" style="background:#050506">
      <div class="wrap">
        <span class="tag rv">Como funciona</span>
        <h2 class="rv">Do primeiro contato à evolução</h2>
        ${steps(PERSONAL_STEPS)}
      </div>
    </section>
    <section class="band tex" id="pacotes">
      <div class="wrap">
        <span class="tag rv">Pacotes</span>
        <h2 class="rv">Escolha o seu pacote</h2>
        <div class="packs">${PR.map(x=>`<article class="pack rv${x.badge?' hot':''}">${x.badge?`<span class="badge">${x.badge}</span>`:''}
          <h3>${x.t}</h3><p class="k">${x.a}</p>
          <ul class="inc"><li>${x.a} de personal</li><li>Treino planejado para o seu objetivo</li><li>Avaliação de evolução</li></ul>
          <a class="btn${x.badge?'':' line'}" href="#inicio" data-go="contato">${wa}Consultar valores</a></article>`).join('')}</div>
        <p class="note">Valores e formas de pagamento são passados pelo WhatsApp.</p>
      </div>
    </section>`;

  const view=porId('view');
  let io;
  const reveal=()=>{const els=root.querySelectorAll('.rv:not(.on)');
    if(!('IntersectionObserver' in window)){els.forEach(e=>e.classList.add('on'));return}
    io=io||new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('on');io.unobserve(e.target)}}),{threshold:.1});
    els.forEach(e=>io.observe(e))};
  const WA='5511986451730';
  const MSG={'consultoria-gold':'a Consultoria Fitness Gold','consultoria-nutrition':'a Consultoria Nutrition','consultoria-training':'a Consultoria Training','consultoria-online':'a consultoria online','atendimento-presencial':'o atendimento presencial'};
  const wire=id=>{const u=`https://wa.me/${WA}?text=${encodeURIComponent(`Olá, Rogério! Vim pelo site e quero saber mais sobre ${MSG[id]||'o seu acompanhamento'}.`)}`;
    root.querySelectorAll('a[data-go="contato"]').forEach(a=>{a.href=u;a.target='_blank';a.rel='noopener'})};
  const route=()=>{
    const id=location.hash.slice(1);const x=ON.find(v=>v.id===id);
    let html,title;
    if(x){html=x.id==='consultoria-gold'?goldPage(x):x.id==='consultoria-nutrition'?nutriPage(x):x.id==='consultoria-training'?trainPage(x):plan(x);title=x.t;html=html.replace(/<section class="band">\s*<div class="wrap"><span class="tag rv">Outros planos online/,m=>deps()+m)}
    else if(id==='atendimento-presencial'){html=presencial();title='Atendimento presencial'}
    else{html=home();title=''}
    view.innerHTML=html;porId('sobre').hidden=true;porId('contato').hidden=true;document.title=title?`${title} — Rogério Costa`:'Rogério Costa';
    const sv=porId({servicos:'servicos','consultoria-online':'servicos',resultados:'resultados',sobre:'quem'}[id]||'-');
    if(sv)sv.scrollIntoView({behavior:'instant'});else window.scrollTo({top:0,behavior:'instant'});reveal();wire(id);root.querySelectorAll('.vid .pv').forEach(p=>{p.muted=true;p.play().catch(()=>{})})};
  ouvir(window,'hashchange',route);route();
  ouvir(document,'click',e=>{
    const n=e.target.closest('nav a[href^="#"]');if(n&&n.getAttribute('href')===location.hash){e.preventDefault();route();return}
    const g=e.target.closest('[data-go]');
    if(g&&g.dataset.go!=='contato'){e.preventDefault();const t=porId(g.dataset.go);if(t&&!t.hidden)t.scrollIntoView({behavior:'smooth'});else window.scrollTo({top:0,behavior:'smooth'})}
  });

  return () => {
    vivo = false; cancelAnimationFrame(raf);
    escutas.forEach(([a, t, f, o]) => a.removeEventListener(t, f, o));
    document.body.style.overflow = '';
    root.innerHTML = '';
  };
}
