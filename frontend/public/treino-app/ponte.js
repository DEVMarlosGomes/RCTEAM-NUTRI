/* Ponte entre o app de treino do Rogério (app.html, protótipo aprovado, sem alterações) e o RCTEAM.
 *
 * Roda antes do protótipo (é o primeiro <script> do app.html). O index.html (carregador) já buscou o estado no servidor
 * e deixou em sessionStorage "rc_treino_estado"; sem ele, volta para o carregador.
 *
 * O que a ponte faz:
 *  - window.claude.use("db"): a interface de banco que o protótipo já usa (collection("alunos").onSnapshot, doc().set/delete),
 *    gravando por diferença em /api/treino-app/alunos/{id} e atualizando a cada 15 s (e quando a aba volta);
 *  - configurações do personal (rc_app_exercicios, rc_app_modelos, rc_app_frases...) sincronizadas com o servidor;
 *  - vídeos (o protótipo guardava no IndexedDB "rc_app_videos"): enviados para o servidor e lidos de lá;
 *  - chamadas para o backend com o cookie do login; erro do assistente sempre no formato {erro};
 *  - modo aluno: só as telas do aluno, sem a barra de simulação ("Voltar ao painel" / troca de aluno).
 */
(function () {
  "use strict";
  var API = "";
  try { API = (localStorage.getItem("rc_api") || "").replace(/\/+$/, ""); } catch (e) {}
  var bruto = null;
  try { bruto = sessionStorage.getItem("rc_treino_estado"); } catch (e) {}
  var RC = null;
  try { RC = bruto ? JSON.parse(bruto) : null; } catch (e) { RC = null; }
  if (!API || !RC) { location.replace("index.html" + location.search + location.hash); return; }
  window.RC_TREINO = RC;
  var ALUNO = RC.perfil === "aluno";

  var CONFIG = ["rc_app_exercicios", "rc_app_ex_musculo", "rc_app_modelos", "rc_app_frases", "rc_app_numeros", "rc_app_tec_video",
    "rc_app_meu_whats", "rc_app_seg_rep", "rc_app_gasto"];
  var setItem0 = Storage.prototype.setItem, removeItem0 = Storage.prototype.removeItem;

  // ── chamadas ao backend (cookie do login) ──
  function chamar(metodo, caminho, corpo, ehForm) {
    var op = { method: metodo, credentials: "include", headers: {} };
    if (corpo !== undefined) {
      if (ehForm) op.body = corpo; else { op.headers["content-type"] = "application/json"; op.body = JSON.stringify(corpo); }
    }
    return fetch0(API + "/api" + caminho, op).then(function (r) {
      if (r.status === 401) { aviso("Sua sessão expirou. Entre de novo."); setTimeout(function () { location.href = ALUNO ? "/login-paciente" : "/login"; }, 1500); }
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { var e = new Error(j.detail || j.erro || ("erro " + r.status)); e.status = r.status; throw e; });
      return r.json();
    });
  }
  var fetch0 = window.fetch.bind(window);
  window.fetch = function (url, op) {
    var u = typeof url === "string" ? url : (url && url.url) || "";
    if (API && u.indexOf(API) === 0) {
      op = Object.assign({}, op || {}, { credentials: "include" });
      var agente = u.indexOf("/treino-app/ajuste") >= 0;
      return fetch0(url, op).then(function (r) {
        if (!agente || r.ok) return r;
        // o protótipo lê {erro} no corpo; login vencido ou sem permissão vira mensagem clara
        return r.clone().json().catch(function () { return {}; }).then(function (j) {
          if (j.erro) return r;
          var msg = r.status === 401 ? "Sua sessão expirou. Entre de novo no RCTEAM." : r.status === 403 ? "Só o personal usa o assistente." : (j.detail || "Não deu certo agora.");
          return new Response(JSON.stringify({ erro: String(msg) }), { status: r.status, headers: { "content-type": "application/json" } });
        });
      });
    }
    return fetch0(url, op);
  };

  function aviso(t) {
    try { var e = document.getElementById("toast"); if (e) { e.textContent = t; e.classList.add("on"); clearTimeout(e._t); e._t = setTimeout(function () { e.classList.remove("on"); }, 3200); } } catch (x) {}
  }

  // ── configurações: o carregador já gravou as do servidor; mudanças do personal voltam para o servidor ──
  var pendCfg = {}, tCfg = null;
  function enviaCfg() {
    var ks = Object.keys(pendCfg); pendCfg = {};
    ks.forEach(function (k) {
      var v = null; try { v = localStorage.getItem(k); } catch (e) {}
      chamar("PUT", "/treino-app/config/" + encodeURIComponent(k), { valor: v }).catch(function () { aviso("Não foi possível salvar o ajuste. Confira a internet."); });
    });
  }
  function marcaCfg(store, k) {
    if (ALUNO || store !== localStorage || CONFIG.indexOf(k) < 0) return;
    pendCfg[k] = 1; clearTimeout(tCfg); tCfg = setTimeout(enviaCfg, 600);
  }
  Storage.prototype.setItem = function (k, v) { setItem0.call(this, k, v); marcaCfg(this, k); };
  Storage.prototype.removeItem = function (k) { removeItem0.call(this, k); marcaCfg(this, k); };
  // o protótipo lê o endereço do assistente aqui
  setItem0.call(localStorage, "rc_app_agente", API + "/api/treino-app/ajuste");

  // ── banco: interface que o protótipo já usa ──
  var copia = function (x) { return x == null ? x : JSON.parse(JSON.stringify(x)); };
  var igual = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };
  var servidor = {}, tela = {}, pendentes = {}, ouvintes = [];
  (RC.alunos || []).forEach(function (d) { servidor[d.id] = copia(d); tela[d.id] = copia(d); });
  function emitir() {
    var docs = Object.keys(tela).map(function (id) { var d = tela[id]; return { id: id, data: function () { return copia(d); } }; });
    ouvintes.forEach(function (f) { try { f({ docs: docs, metadata: { fromCache: false, hasPendingWrites: false } }); } catch (e) { console.error(e); } });
  }
  function diferenca(base, rec) {
    var patch = {}, remover = [];
    Object.keys(rec).forEach(function (k) { if (k !== "id" && !igual(rec[k], base[k])) patch[k] = rec[k]; });
    Object.keys(base).forEach(function (k) { if (k !== "id" && !(k in rec)) remover.push(k); });
    return { patch: patch, remover: remover };
  }
  var db = {
    collection: function () {
      return {
        onSnapshot: function (ok) { ouvintes.push(ok); setTimeout(emitir, 0); iniciaAtualizacao(); return function () { ouvintes = ouvintes.filter(function (f) { return f !== ok; }); }; },
      };
    },
    doc: function (caminho) {
      var id = String(caminho).split("/")[1];
      return {
        set: function (rec) {
          rec = copia(rec); rec.id = id;
          var base = servidor[id] || { id: id }, d = diferenca(base, rec), antes = tela[id];
          tela[id] = rec; emitir(); // como o Firestore: a tela muda na hora
          if (!Object.keys(d.patch).length && !d.remover.length && servidor[id]) return Promise.resolve();
          pendentes[id] = (pendentes[id] || 0) + 1;
          return chamar("PUT", "/treino-app/alunos/" + encodeURIComponent(id), d).then(function (j) {
            servidor[id] = copia(j.doc);
            pendentes[id]--;
            if (!pendentes[id] && !igual(tela[id], j.doc)) { tela[id] = copia(j.doc); emitir(); }
          }, function (e) {
            pendentes[id]--;
            if (antes === undefined) delete tela[id]; else tela[id] = antes;
            emitir(); throw e;
          });
        },
        delete: function () {
          var antes = tela[id]; delete tela[id]; emitir();
          return chamar("DELETE", "/treino-app/alunos/" + encodeURIComponent(id)).then(function () { delete servidor[id]; },
            function (e) { if (antes !== undefined) tela[id] = antes; emitir(); throw e; });
        },
      };
    },
  };
  window.claude = window.claude || {};
  var use0 = window.claude.use;
  window.claude.use = function (nome) { return nome === "db" ? Promise.resolve(db) : use0 ? use0.call(window.claude, nome) : Promise.resolve(null); };

  // o que o Rogério ou o aluno gravaram em outro aparelho
  var tAt = null;
  function atualizar() {
    if (document.hidden) return;
    chamar("GET", "/treino-app/estado").then(function (j) {
      var mudou = false, vistos = {};
      (j.alunos || []).forEach(function (d) {
        vistos[d.id] = 1;
        if (pendentes[d.id]) return;
        if (!igual(servidor[d.id], d)) { servidor[d.id] = copia(d); mudou = true; }
        if (!igual(tela[d.id], d)) { tela[d.id] = copia(d); mudou = true; }
      });
      Object.keys(tela).forEach(function (id) { if (!vistos[id] && !pendentes[id] && servidor[id]) { delete tela[id]; delete servidor[id]; mudou = true; } });
      try { RC.alunos = j.alunos; RC.videos = j.videos; sessionStorage.setItem("rc_treino_estado", JSON.stringify(Object.assign({}, RC, { alunos: j.alunos, videos: j.videos }))); } catch (e) {}
      if (mudou) emitir();
    }).catch(function () {});
  }
  function iniciaAtualizacao() {
    if (tAt) return;
    tAt = setInterval(atualizar, 15000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) atualizar(); });
  }

  // ── vídeos dos exercícios: servidor no lugar do IndexedDB "rc_app_videos" ──
  var urlAbs = function (u) { return u ? (/^https?:/.test(u) ? u : API + u) : null; };
  var coU0 = URL.createObjectURL, roU0 = URL.revokeObjectURL;
  // vídeo sem capa (ex.: veio do FitMaster): usa a capa de exemplo do protótipo
  URL.createObjectURL = function (x) { return x && "__rcUrl" in x ? (x.__rcUrl || "videos/exemplo.jpg") : coU0.call(URL, x); };
  URL.revokeObjectURL = function (u) { if (typeof u === "string" && u.indexOf("blob:") !== 0) return; return roU0.call(URL, u); };
  var vids = function () { return RC.videos || []; };
  function requisicao() { return { result: undefined, onsuccess: null, onerror: null, error: null }; }
  function transacao(modo) {
    var tx = { oncomplete: null, onerror: null, onabort: null, error: null };
    var feito = function (req, valor) { req.result = valor; setTimeout(function () { if (tx.oncomplete) tx.oncomplete({ target: tx }); }, 0); return req; };
    var falha = function (req, e) { tx.error = e; setTimeout(function () { if (tx.onerror) tx.onerror({ target: tx }); }, 0); return req; };
    tx.objectStore = function () {
      return {
        getAllKeys: function () { return feito(requisicao(), vids().map(function (v) { return v.nome; })); },
        getAll: function () { return feito(requisicao(), vids().map(function (v) { return { v: { __rcUrl: urlAbs(v.video) }, p: { __rcUrl: urlAbs(v.capa) } }; })); },
        put: function (valor, nome) {
          var req = requisicao();
          if (ALUNO || modo !== "readwrite") { falha(req, new Error("sem permissão")); return req; }
          var f = new FormData(); f.append("nome", nome); f.append("video", valor.v, valor.v.name || "video.mp4"); f.append("capa", valor.p, "capa.jpg");
          chamar("PUT", "/treino-app/videos", f, true).then(function (j) {
            RC.videos = vids().filter(function (v) { return v.nome !== nome; }).concat([j]); feito(req, nome);
          }, function (e) { falha(req, e); });
          return req;
        },
        delete: function (nome) {
          var req = requisicao();
          if (ALUNO) { falha(req, new Error("sem permissão")); return req; }
          chamar("DELETE", "/treino-app/videos?nome=" + encodeURIComponent(nome)).then(function () {
            RC.videos = vids().filter(function (v) { return v.nome !== nome; }); feito(req, undefined);
          }, function (e) { falha(req, e); });
          return req;
        },
      };
    };
    return tx;
  }
  var banco = { transaction: function (_s, modo) { return transacao(modo); }, close: function () {}, createObjectStore: function () {}, objectStoreNames: { contains: function () { return true; } } };
  var open0 = indexedDB.open.bind(indexedDB);
  indexedDB.open = function (nome, versao) {
    if (nome !== "rc_app_videos") return open0(nome, versao);
    var req = requisicao();
    setTimeout(function () { req.result = banco; if (req.onsuccess) req.onsuccess({ target: req }); }, 0);
    return req;
  };

  // ── segurança: o protótipo aceita postMessage de qualquer origem ("*"); aqui só passa o que vem do próprio site
  //    (a ferramenta do aeróbio é um iframe daqui mesmo). Pedido do documento técnico, seção 9.5. ──
  var addEv0 = window.addEventListener;
  window.addEventListener = function (tipo, fn, op) {
    if (tipo === "message" && typeof fn === "function") {
      var orig = fn;
      fn = function (e) { if (e.origin === location.origin) return orig.call(this, e); };
    }
    return addEv0.call(this, tipo, fn, op);
  };

  // ── embutido no app do aluno (um app só): ?embed=treino | painel | evolucao ──
  //  treino  = aba Treino (lista, exercício, aeróbio guiado, teste de caminhada);
  //  painel  = parte de treino do Hoje (treino do dia, "Seu treino mudou", fase, aeróbio do dia), altura automática;
  //  evolucao = evolução de cargas (dentro da aba Evolução), altura automática.
  //  Sem cabeçalho nem menu de baixo do protótipo (o app já tem os dele); o relatório semanal é o Feedback do app.
  var EMBED = ALUNO ? new URLSearchParams(location.search).get("embed") : null;
  var PERMITIDAS = { treino: ["aluno-treinos", "aluno-exercicio", "aluno-aerobio", "aluno-teste"], painel: ["aluno-hoje"], evolucao: ["aluno-evolucao"] }[EMBED] || null;
  var ABA_DA_ROTA = { "aluno-hoje": "hoje", "aluno-relatorio": "feedback", "aluno-evolucao": "evolucao", "aluno-perfil": "hoje",
    "aluno-treinos": "treino", "aluno-exercicio": "treino", "aluno-aerobio": "treino", "aluno-teste": "treino" };
  function avisaPai(msg) { try { if (window.parent !== window) window.parent.postMessage(msg, location.origin); } catch (e) {} }
  if (EMBED && PERMITIDAS) {
    var escolhido = null;
    document.addEventListener("click", function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-t^="veral|"]') : null;
      escolhido = el ? parseInt(el.getAttribute("data-t").split("|")[1], 10) : null;
    }, true);
    var guarda = function () {
      var k = location.hash.slice(1);
      if (PERMITIDAS.indexOf(k) >= 0) return;
      if (k && ABA_DA_ROTA[k]) avisaPai({ rcIr: ABA_DA_ROTA[k], hash: "#" + k, tal: escolhido });
      location.replace("#" + PERMITIDAS[0]);
    };
    guarda(); window.addEventListener("hashchange", guarda);
    // treino escolhido no Hoje ("Treino B é o de hoje" = botão data-t="veral|1" do protótipo): a aba Treino abre nele.
    // O protótipo guarda a escolha numa variável interna; a ponte só lê o botão tocado e, do outro lado, toca o botão "Treino B".
    var TAL = parseInt(new URLSearchParams(location.search).get("tal"), 10);
    if (EMBED === "treino" && TAL >= 0) {
      var tentativas = 0, abre = setInterval(function () {
        var b = document.querySelector('.x-fil [data-t="veral|' + TAL + '"]');
        if (b && b.getAttribute("aria-pressed") !== "true") b.click();
        if ((b && b.getAttribute("aria-pressed") === "true") || ++tentativas > 75 || location.hash.slice(1) !== "aluno-treinos") clearInterval(abre);
      }, 200);
    }
    if (EMBED !== "treino") {
      var altura = 0, mede = function () {
        var h = Math.ceil(document.documentElement.scrollHeight);
        if (Math.abs(h - altura) > 2) { altura = h; avisaPai({ rcAltura: h, modo: EMBED }); }
      };
      document.addEventListener("DOMContentLoaded", function () {
        new MutationObserver(mede).observe(document.body, { childList: true, subtree: true, attributes: true });
        window.addEventListener("resize", mede); setTimeout(mede, 300); setInterval(mede, 1500);
      });
    }
    // o cartão e o botão do relatório semanal somem: o relatório é o Feedback semanal do app
    document.addEventListener("DOMContentLoaded", function () {
      var esconde = function () {
        document.querySelectorAll("section.card").forEach(function (s) {
          var t = s.querySelector("h3"); if (t && /^Relatório semanal/.test(t.textContent.trim())) s.style.display = "none";
        });
      };
      new MutationObserver(esconde).observe(document.body, { childList: true, subtree: true }); esconde();
    });
  }

  // ── visual: voltar para o RCTEAM e modo aluno ──
  var css = ALUNO
    ? ".x-demo{display:none!important}.x-side{display:none!important}"
    : "";
  if (EMBED) css += "nav.x-atab{display:none!important}header:has(>.hin){display:none!important}[data-x='ver:aluno-relatorio']{display:none!important}"
    + ".rc-volta{display:none!important}html,body{background:transparent}";
  css += ".rc-volta{position:fixed;z-index:60;right:10px;top:calc(10px + env(safe-area-inset-top));padding:6px 10px;border-radius:10px;font:600 12px Barlow,system-ui,sans-serif;"
    + "background:rgba(0,0,0,.72);color:#fff;border:1px solid rgba(255,255,255,.18);text-decoration:none}"
    + ".rc-volta:hover{border-color:#0081FD}@media(min-width:1024px){.rc-volta{left:auto;right:14px;top:auto;bottom:14px}}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  document.addEventListener("DOMContentLoaded", function () {
    var a = document.createElement("a");
    a.className = "rc-volta"; a.href = ALUNO ? "/paciente" : "/dashboard"; a.textContent = ALUNO ? "← Voltar ao app" : "← RCTEAM";
    document.body.appendChild(a);
  });
  if (ALUNO) {
    // o aluno só anda pelas telas dele
    var soAluno = function () { var k = location.hash.slice(1); if (k.indexOf("aluno-") !== 0) location.replace("#aluno-hoje"); };
    soAluno(); window.addEventListener("hashchange", soAluno);
  }
  // ficha de um aluno pedida pelo RCTEAM (?ficha=<id>): abre a ficha quando o protótipo terminar de carregar
  var ficha = new URLSearchParams(location.search).get("ficha");
  if (ficha && !ALUNO) {
    // espera a linha do aluno aparecer na lista de Alunos e usa o mesmo clique do protótipo (data-x="ficha:<id>")
    var tenta = 0, abre = setInterval(function () {
      tenta++;
      var linha = document.querySelector('.row[data-id="' + ficha.replace(/"/g, "") + '"]');
      if (linha) {
        var b = document.createElement("button"); b.type = "button"; b.dataset.x = "ficha:" + ficha; b.hidden = true;
        document.body.appendChild(b); b.click(); b.remove(); clearInterval(abre);
      }
      if (tenta > 60) clearInterval(abre);
    }, 250);
  }
})();
