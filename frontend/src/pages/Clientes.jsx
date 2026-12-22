import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowUpRight, BellRing, Check, Loader2, MessageCircle, Send, Smartphone, Zap } from "lucide-react";
import { toast } from "sonner";
import NutriLayout from "@/components/evonut/NutriLayout";
import { api, formatApiError } from "@/lib/evo-api";
import { SERVICOS, ServicoTag, corDaAcao, venceEm } from "@/components/evonut/crm/servico";
import { ativarPush, estadoPush } from "@/lib/push";

const zap = (fone, msg = "") => {
  const d = String(fone || "").replace(/\D/g, "");
  return d ? `https://wa.me/${d.length <= 11 ? `55${d}` : d}${msg ? `?text=${encodeURIComponent(msg)}` : ""}` : null;
};
const hora = (v) => new Date(v).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/**
 * Clientes (2ª etapa · crm1): funil de clientes em colunas (Lead → … → Renovou / Encerrado) com filtro por serviço e
 * renovações (15 dias antes de vencer) com a mensagem pronta para enviar no app ou no WhatsApp.
 */
export default function Clientes() {
  const [aba, setAba] = useState(() => new URLSearchParams(window.location.search).get("aba") || "funil");
  return (
    <NutriLayout>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div><div className="rc-eyebrow">CRM por serviço</div><h1 className="evo-h2 mt-1">Clientes</h1></div>
        <div className="inline-flex border border-[#1A1F26]" role="tablist" aria-label="Visão">
          {[["funil", "Funil de clientes"], ["atencao", "Precisa de atenção"], ["renovacoes", "Renovações"]].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={aba === k} onClick={() => setAba(k)} data-testid={`aba-${k}`}
              className={`h-10 px-4 text-[13.5px] ${aba === k ? "bg-white/[0.08] font-semibold text-white" : "text-gray-400 hover:text-white"}`}>{l}</button>
          ))}
        </div>
      </div>
      {aba === "funil" ? <Funil /> : aba === "atencao" ? <Atencao /> : <Renovacoes />}
    </NutriLayout>
  );
}

function FiltroServico({ valor, onChange, contagem, total }) {
  return (
    <div className="inline-flex max-w-full overflow-x-auto border border-[#1A1F26] [scrollbar-width:none]" role="tablist" aria-label="Serviço">
      {[["", "Todos", total], ...SERVICOS.map(([k, l]) => [k, l, contagem?.[k]])].map(([k, l, n]) => (
        <button key={k || "todos"} role="tab" aria-selected={valor === k} onClick={() => onChange(k)} data-testid={`funil-servico-${k || "todos"}`}
          className={`h-9 shrink-0 px-3.5 text-[13px] ${valor === k ? "bg-white/[0.08] font-semibold text-white" : "text-gray-400 hover:text-white"}`}>
          {l}{n != null && <span className="ml-1 tabular opacity-70">{n}</span>}
        </button>
      ))}
    </div>
  );
}

function Funil() {
  const navigate = useNavigate();
  const [servico, setServico] = useState("");
  const [dados, setDados] = useState(null);
  const [arrastando, setArrastando] = useState(null);
  const [alvo, setAlvo] = useState(null);

  const carregar = useCallback(() => {
    api.get("/crm/funil", { params: servico ? { servico } : {} }).then((r) => setDados(r.data)).catch((e) => toast.error(formatApiError(e.response?.data?.detail)));
  }, [servico]);
  useEffect(() => { carregar(); }, [carregar]);

  const mover = async (card, coluna) => {
    if (!card || card.etapa === coluna.chave) return;
    if (!coluna.arrastavel) { toast.info(`"${coluna.rotulo}" anda sozinho (pagamento ou vencimento). Registre o pagamento em Pagamentos.`); return; }
    try {
      await api.post("/crm/funil/mover", { paciente_id: card.id, etapa: coluna.chave });
      toast.success(`${card.nome?.split(" ")[0]} → ${coluna.rotulo}`);
      carregar();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };

  if (!dados) return <div className="rc-card flex items-center justify-center gap-2 p-10 text-gray-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando funil…</div>;
  const colunas = dados.colunas;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <FiltroServico valor={servico} onChange={setServico} contagem={dados.contagem} total={dados.total} />
        <span className="text-[12px] text-gray-500">Arraste o card entre as colunas. As etapas iniciais andam sozinhas com o funil de vendas.</span>
      </div>
      {dados.eventos?.length > 0 && (
        <ul className="flex flex-wrap gap-2" data-testid="eventos-funil">
          {dados.eventos.slice(0, 4).map((e) => (
            <li key={e.id} className="border border-[#1A1F26] bg-[#0B0D10] px-2.5 py-1 text-[12px] text-gray-300">
              <Zap className="-mt-0.5 mr-1 inline h-3.5 w-3.5 text-rc-blue" />{e.texto}: card movido sozinho <span className="text-gray-500">· {hora(e.criado_em)}</span>
            </li>
          ))}
        </ul>
      )}
      {/* colunas com rolagem lateral própria (no celular, uma coluna por vez com encaixe) */}
      <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 [scroll-snap-type:x_mandatory]" data-testid="funil-colunas">
        <div className="flex gap-3">
          {colunas.map((col) => (
            <section key={col.chave} data-testid={`coluna-${col.chave}`}
              className={`flex w-[78vw] max-w-[260px] shrink-0 flex-col border bg-[#0B0D10] [scroll-snap-align:start] sm:w-[236px] ${alvo === col.chave ? (col.arrastavel ? "border-rc-blue" : "border-rc-coral/60") : "border-[#1A1F26]"}`}
              onDragOver={(e) => { e.preventDefault(); setAlvo(col.chave); }} onDragLeave={() => setAlvo(null)}
              onDrop={(e) => { e.preventDefault(); setAlvo(null); mover(arrastando, col); setArrastando(null); }}>
              <header className={`flex items-center justify-between border-b border-[#1A1F26] px-3 py-2 ${["renovou", "encerrado"].includes(col.chave) ? "bg-white/[0.03]" : ""}`}>
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.1em] text-gray-300">{col.rotulo}</h2>
                <span className="tabular text-[12px] text-gray-500">{col.cards.length}</span>
              </header>
              <ul className="flex min-h-[120px] flex-col gap-2 p-2">
                {col.cards.map((c) => {
                  const [ven, corVen] = venceEm(c.vence_em);
                  return (
                    <li key={c.id} draggable onDragStart={() => setArrastando(c)} onDragEnd={() => setArrastando(null)}
                      className="cursor-grab border border-[#1A1F26] bg-black p-2.5 active:cursor-grabbing" data-testid={`card-${c.id}`}>
                      <button type="button" onClick={() => navigate(`/pacientes/${c.id}`)} className="block w-full text-left">
                        <div className="truncate text-[13.5px] font-semibold text-white">{c.nome}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                          <ServicoTag servico={c.servico} />
                          {c.servico && <span className={`tabular ${corVen}`}>{c.vence_em != null && c.vence_em >= 0 && c.vence_em !== 0 ? `vence em ${ven}` : ven}</span>}
                        </div>
                        {c.proxima_acao && <div className={`mt-1 text-[12px] ${corDaAcao(c.proxima_acao)}`}>→ {c.proxima_acao}</div>}
                      </button>
                      <AcessosApp card={c} onSalvo={carregar} />
                      {/* toque (sem arrastar): mover por lista */}
                      <select className="mt-2 h-8 w-full border border-[#1A1F26] bg-transparent px-1.5 text-[12px] text-gray-400 lg:hidden" value=""
                        onChange={(e) => mover(c, colunas.find((x) => x.chave === e.target.value))} aria-label={`Mover ${c.nome}`}>
                        <option value="">Mover para…</option>
                        {colunas.filter((x) => x.arrastavel && x.chave !== col.chave).map((x) => <option key={x.chave} value={x.chave}>{x.rotulo}</option>)}
                      </select>
                    </li>
                  );
                })}
                {!col.cards.length && <li className="px-1 py-4 text-center text-[12px] text-gray-600">—</li>}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Acesso no app (integração treino + dieta): liga/desliga o que o cliente usa. Gold = os dois; fechou separado = um só. */
function AcessosApp({ card, onSalvo }) {
  const [ac, setAc] = useState(card.acessos || { dieta: true, treino: false });
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { if (card.acessos) setAc(card.acessos); }, [card.acessos]);
  const alternar = async (k) => {
    const novo = { ...ac, [k]: !ac[k] };
    setAc(novo);
    setSalvando(true);
    try {
      const { data } = await api.put(`/patients/${card.id}/acessos`, novo);
      setAc(data.acessos);
      const nome = card.nome?.split(" ")[0];
      toast.success(`${nome}: ${k === "dieta" ? "dieta" : "treino"} ${novo[k] ? "liberado" : "desligado"} no app.`);
      onSalvo?.();
    } catch (e) { setAc(ac); toast.error(formatApiError(e.response?.data?.detail)); } finally { setSalvando(false); }
  };
  return (
    <div className="mt-2 flex items-center gap-1.5" role="group" aria-label={`Acesso de ${card.nome} no app`} data-testid={`acessos-${card.id}`}>
      <span className="text-[11px] uppercase tracking-[0.08em] text-gray-500">App</span>
      {[["dieta", "Dieta"], ["treino", "Treino"]].map(([k, rot]) => (
        <button key={k} type="button" disabled={salvando} onClick={() => alternar(k)} aria-pressed={!!ac[k]} data-testid={`acesso-${k}`}
          title={ac[k] ? `Desligar ${rot.toLowerCase()} no app` : `Liberar ${rot.toLowerCase()} no app`}
          className={`min-h-7 flex-1 border px-2 text-[12px] disabled:opacity-60 ${ac[k] ? "border-rc-blue bg-rc-blue/15 text-white" : "border-white/[0.1] text-gray-500 hover:text-gray-300"}`}>
          {rot}
        </button>
      ))}
    </div>
  );
}

const COR_ALERTA = { interesse: "text-[#3DDC84]", sem_treino: "text-rc-coral", aderencia_caindo: "text-rc-coral", sem_refeicao: "text-rc-amber",
  aderencia_baixa: "text-rc-amber", carga_parada: "text-rc-amber", feedback_atrasado: "text-gray-300" };

/** Precisa de atenção (app × CRM): quem sumiu do treino ou da dieta, aderência caindo, carga parada, feedback atrasado e
 * quem pediu o outro serviço no app. Mensagem pronta para o WhatsApp. */
function Atencao() {
  const [lista, setLista] = useState(null);
  const [textos, setTextos] = useState({});
  const [push, setPush] = useState(null);
  const carregar = useCallback(() => {
    api.get("/crm/atencao").then((r) => { setLista(r.data || []); setTextos(Object.fromEntries((r.data || []).map((x) => [x.id, x.mensagem]))); })
      .catch((e) => toast.error(formatApiError(e.response?.data?.detail)));
  }, []);
  useEffect(() => { carregar(); estadoPush().then(setPush).catch(() => setPush("sem_suporte")); }, [carregar]);
  const ligarPush = async () => {
    try { const s = await ativarPush(); setPush(s); if (s === "ativo") toast.success("Você vai receber no celular quando um aluno pedir o Gold."); } catch (e) { toast.error(e.message); }
  };
  const tratado = async (x) => {
    try { await api.post(`/crm/atencao/${x.id}/interesse-tratado`); carregar(); } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };

  if (!lista) return <div className="rc-card flex items-center justify-center gap-2 p-10 text-gray-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>;
  return (
    <div className="space-y-3" data-testid="lista-atencao">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-[12.5px] text-gray-500">Clientes em acompanhamento com algum sinal no app. Mais urgente primeiro.</p>
        {push === "inativo" && <button type="button" onClick={ligarPush} className="rc-btn-ghost h-9 text-[12.5px]" data-testid="push-rogerio"><BellRing className="h-4 w-4" /> Avisos no celular</button>}
      </div>
      {!lista.length && <div className="rc-card p-8 text-center text-[13.5px] text-gray-400" data-testid="atencao-vazio">Tudo em dia: ninguém precisa de atenção agora.</div>}
      {lista.map((x) => {
        const link = zap(x.telefone, textos[x.id] || x.mensagem);
        const interesse = x.alertas.some((a) => a.tipo === "interesse");
        return (
          <article key={x.id} className="rc-card p-4 sm:p-5" data-testid={`atencao-${x.id}`}>
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/pacientes/${x.id}`} className="text-[15px] font-semibold text-white hover:underline">{x.nome}</Link>
              <ServicoTag servico={x.servico} />
            </div>
            <ul className="mt-2 space-y-1">
              {x.alertas.map((a) => (
                <li key={a.tipo} className={`flex items-start gap-2 text-[13.5px] ${COR_ALERTA[a.tipo] || "text-gray-200"}`}>
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>{a.texto}</span></li>
              ))}
            </ul>
            <label className="mt-3 block"><span className="rc-label">Mensagem</span>
              <textarea className="rc-input mt-1 min-h-[64px]" value={textos[x.id] ?? ""} onChange={(e) => setTextos((t) => ({ ...t, [x.id]: e.target.value }))} /></label>
            <div className="mt-2 flex flex-wrap gap-2">
              {link ? <a href={link} target="_blank" rel="noopener noreferrer" className="rc-btn-primary h-10"><MessageCircle className="h-4 w-4" /> Enviar no WhatsApp</a>
                : <span className="text-[12.5px] text-gray-500">Sem telefone no cadastro.</span>}
              {interesse && <button type="button" onClick={() => tratado(x)} className="rc-btn-ghost h-10 text-[12.5px]"><Check className="h-4 w-4" /> Já falei sobre o Gold</button>}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function Renovacoes() {
  const [lista, setLista] = useState(null);
  const [textos, setTextos] = useState({});
  const [enviando, setEnviando] = useState(null);
  const carregar = useCallback(() => {
    api.get("/crm/renovacoes").then((r) => {
      setLista(r.data || []);
      setTextos(Object.fromEntries((r.data || []).map((x) => [x.id, x.mensagem])));
    }).catch((e) => toast.error(formatApiError(e.response?.data?.detail)));
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const enviar = async (x, canal) => {
    const texto = textos[x.id] || x.mensagem;
    setEnviando(`${x.id}-${canal}`);
    try {
      const { data } = await api.post(`/crm/renovacoes/${x.id}/enviar`, { canal, texto });
      if (canal === "whatsapp" && data.status !== "enviada") {
        // sem número oficial ligado: abre o WhatsApp com a mensagem pronta
        const link = zap(x.telefone, texto);
        if (link) window.open(link, "_blank", "noopener"); else toast.error("Paciente sem telefone.");
      } else toast.success(canal === "app" ? "Mensagem enviada no app." : "Mensagem enviada no WhatsApp.");
      carregar();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setEnviando(null); }
  };

  if (!lista) return <div className="rc-card flex items-center justify-center gap-2 p-10 text-gray-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando renovações…</div>;
  if (!lista.length) return <div className="rc-card p-8 text-center text-[13.5px] text-gray-400" data-testid="renovacoes-vazio">Ninguém vence nos próximos 15 dias.</div>;
  return (
    <div className="space-y-3" data-testid="lista-renovacoes">
      <p className="text-[12.5px] text-gray-500">Entram aqui 15 dias antes de vencer. Revise a mensagem e envie.</p>
      {lista.map((x) => {
        const [ven, corVen] = venceEm(x.vence_em);
        return (
          <article key={x.id} className="rc-card p-4 sm:p-5" data-testid={`renovacao-${x.id}`}>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))]">
              <div className="col-span-2 min-w-0 sm:col-span-1"><div className="rc-label">Cliente</div><Link to={`/pacientes/${x.id}`} className="block truncate font-semibold text-white hover:underline">{x.nome}</Link></div>
              <div><div className="rc-label">Serviço</div><ServicoTag servico={x.servico} /></div>
              <div><div className="rc-label">Vence em</div><span className={`tabular ${corVen}`}>{ven}</span></div>
              <div><div className="rc-label">Aderência</div><span className="tabular text-gray-200">{x.aderencia != null ? `${x.aderencia}%` : "—"}</span></div>
              <div><div className="rc-label">Resultado</div><span className="tabular text-gray-200">{x.resultado || "—"}</span></div>
            </div>
            <label className="mt-3 block"><span className="rc-label">Mensagem de renovação</span>
              <textarea className="rc-input mt-1 min-h-[112px] sm:min-h-[76px]" value={textos[x.id] ?? ""} onChange={(e) => setTextos((t) => ({ ...t, [x.id]: e.target.value }))} data-testid="mensagem-renovacao" /></label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" className="rc-btn-primary h-10" onClick={() => enviar(x, "app")} disabled={!!enviando}>
                {enviando === `${x.id}-app` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Smartphone className="h-4 w-4" />} Enviar no app</button>
              <button type="button" className="rc-btn-secondary h-10" onClick={() => enviar(x, "whatsapp")} disabled={!!enviando}>
                {enviando === `${x.id}-whatsapp` ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />} Enviar no WhatsApp</button>
              {x.mensagem_gold && (
                <button type="button" className="rc-btn-lista h-10" onClick={() => setTextos((t) => ({ ...t, [x.id]: t[x.id] === x.mensagem_gold ? x.mensagem : x.mensagem_gold }))} data-testid="sugerir-gold">
                  <ArrowUpRight className="h-4 w-4" /> {textos[x.id] === x.mensagem_gold ? "voltar à mensagem normal" : "sugerir Gold"}</button>
              )}
              {x.ultimo_envio && <span className="text-[12px] text-gray-500"><Send className="-mt-0.5 mr-1 inline h-3 w-3" />enviada {x.ultimo_envio.canal === "app" ? "no app" : "no WhatsApp"} em {hora(x.ultimo_envio.em)}</span>}
            </div>
          </article>
        );
      })}
    </div>
  );
}
