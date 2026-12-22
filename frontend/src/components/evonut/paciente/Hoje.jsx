import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeftRight, Check, ChevronRight, Circle, Droplets, Dumbbell, Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/evo-api";
import { reduzirFoto } from "@/lib/fotos";
import { textoMudanca } from "../dieta/RegistrarAjuste";
import AvisosCelular from "./AvisosCelular";
import { ChipSequencia } from "./Constancia";
import FotosProtocolo from "./FotosProtocolo";
import ResumoSemana from "./ResumoSemana";
import { Eyebrow, Folha, NIVEL_CARBO } from "./ui";

const minutos = (h) => { const m = /^(\d{1,2}):(\d{2})/.exec(h || ""); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const ROTULO_REG = { segui: "✓ seguiu", substituicao: "⇄ trocou (liberada)", outra: "outra refeição", pulei: "pulou" };

/** Aba Hoje (2ª etapa · cli0 item 2): o dia do aluno em uma tela. */
export default function Hoje({ onIr }) {
  const [d, setD] = useState(null);
  const [troca, setTroca] = useState(null);
  const [novidade, setNovidade] = useState(false);
  const carregar = useCallback(() => api.get("/patient/hoje").then((r) => setD(r.data)).catch(() => setD({ erro: true })), []);
  useEffect(() => { carregar(); }, [carregar]);

  if (!d) return <div className="rc-card flex items-center justify-center gap-2 p-10 text-gray-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando seu dia…</div>;
  if (d.erro) return <div className="rc-card p-8 text-center text-gray-400">Não foi possível carregar agora. Puxe para atualizar.</div>;
  if (!d.publicado) return <PlanoACaminho d={d} onAtualizar={carregar} />;

  const registrar = async (idx, corpo, msg) => {
    try {
      await api.post(`/patient/hoje/refeicoes/${idx}`, corpo);
      if (msg) toast.success(msg);
      setTroca(null);
      carregar();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };
  const desfazer = async (idx) => { await api.delete(`/patient/hoje/refeicoes/${idx}`).catch(() => {}); carregar(); };
  const agua = async (ml) => {
    setD((cur) => ({ ...cur, agua: { ...cur.agua, ml: Math.max(0, cur.agua.ml + ml) } }));
    try { const { data } = await api.post("/patient/hoje/agua", { ml }); setD((cur) => ({ ...cur, agua: { ...cur.agua, ml: data.ml } })); } catch { carregar(); }
  };

  // refeição da vez: a primeira ainda não marcada; "AGORA" se o horário já chegou (ou chega em 30 min), senão "PRÓXIMA"
  const [hh, mm] = (d.hora || "00:00").split(":").map(Number);
  const agoraMin = hh * 60 + mm;
  const pendentes = d.refeicoes.filter((r) => !d.registros[String(r.idx)]);
  const daVez = pendentes[0];
  const rotuloVez = daVez && (minutos(daVez.horario) == null || minutos(daVez.horario) <= agoraMin + 30) ? "AGORA" : "PRÓXIMA";
  const pctAgua = Math.min(100, Math.round((d.agua.ml / d.agua.meta) * 100));
  // linha do tempo dieta × treino: o treino entra entre as refeições pelo horário; a refeição até 3 h antes é o pré-treino
  // e a primeira até 3 h depois é o pós-treino
  const treinoMin = d.treino?.horario && d.treino.dia_de_treino ? minutos(d.treino.horario) : null;
  const comHora = d.refeicoes.filter((r) => minutos(r.horario) != null);
  const pre = treinoMin == null ? null : [...comHora].reverse().find((r) => minutos(r.horario) <= treinoMin && treinoMin - minutos(r.horario) <= 180);
  const pos = treinoMin == null ? null : comHora.find((r) => minutos(r.horario) > treinoMin && minutos(r.horario) - treinoMin <= 180);
  const posTreino = treinoMin == null ? -1 : d.refeicoes.findIndex((r) => minutos(r.horario) != null && minutos(r.horario) > treinoMin);
  const linhaTreino = treinoMin == null ? null : (
    <li key="treino" className="flex min-h-11 items-center gap-3 py-1.5" data-testid="linha-treino">
      {d.treino.feito_hoje ? <Check className="h-4 w-4 shrink-0 text-rc-blue" /> : <Dumbbell className="h-4 w-4 shrink-0 text-rc-blue" />}
      <span className="w-12 shrink-0 text-[12.5px] tabular text-rc-blueLight">{d.treino.horario}</span>
      <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-white">Treino {d.treino.dia_nome}</span>
      {d.treino.feito_hoje ? <span className="text-[12px] text-gray-400">✓ feito</span>
        : <button type="button" onClick={() => onIr("treino")} className="text-[12px] text-rc-blueLight">abrir</button>}
    </li>
  );

  return (
    <div className="space-y-3" data-testid="aba-hoje">
      <Eyebrow className="pt-1 text-gray-400">{d.cabecalho}</Eyebrow>
      <AvisosCelular />
      <ChipSequencia />
      <ResumoSemana />

      {d.novidade && (
        <button type="button" onClick={() => setNovidade(true)} className="rc-card flex w-full items-center gap-3 border-l-2 border-rc-blue p-4 text-left" data-testid="faixa-plano-atualizado">
          <span className="flex-1 text-[14px] text-white">Seu plano foi atualizado. <span className="text-rc-blueLight">Ver o que mudou</span></span>
          <ChevronRight className="h-4 w-4 text-gray-400" />
        </button>
      )}
      {(d.feedback?.hoje || d.feedback?.atrasado) && (
        <button type="button" onClick={() => onIr("feedback")} className="rc-card flex w-full items-center gap-3 p-4 text-left" data-testid="aviso-feedback">
          <span className="flex-1 text-[14px] text-white">{d.feedback.hoje ? "Hoje é dia do seu feedback semanal" : "Seu feedback semanal está atrasado"}</span>
          <span className="text-[13px] font-semibold text-rc-blueLight">Responder</span>
        </button>
      )}
      {d.ciclo && (
        <div className="rc-card flex items-center justify-between p-4" data-testid="dia-carbo">
          <span className="text-[14px] text-white">Hoje é dia de carbo <b className="text-rc-blue">{NIVEL_CARBO[d.ciclo.nivel] || d.ciclo.texto}</b></span>
          {!NIVEL_CARBO[d.ciclo.nivel] && <span className="text-[12px] text-gray-400">{d.ciclo.texto}</span>}
        </div>
      )}

      {d.treino && (
        <button type="button" onClick={() => onIr("treino")} className="rc-card flex w-full items-center gap-3 p-4 text-left" data-testid="treino-de-hoje">
          <Dumbbell className={`h-5 w-5 shrink-0 ${d.treino.feito_hoje ? "text-gray-500" : "text-rc-blue"}`} />
          <span className="min-w-0 flex-1">
            <Eyebrow className={d.treino.feito_hoje || !d.treino.dia_de_treino ? "" : "text-rc-blue"}>
              {d.treino.feito_hoje ? "Treino feito hoje" : !d.treino.dia_de_treino ? "Dia de descanso · próximo treino" : `Treino de hoje${d.treino.horario ? ` · ${d.treino.horario}` : ""}`}</Eyebrow>
            <span className="mt-0.5 block truncate text-[15px] font-semibold text-white">{d.treino.feito_hoje ? d.treino.feito_nome : d.treino.dia_nome}</span>
            {!d.treino.feito_hoje && <span className="text-[12.5px] text-gray-400">{d.treino.exercicios} {d.treino.exercicios === 1 ? "exercício" : "exercícios"}</span>}
          </span>
          <span className="text-[13px] font-semibold text-rc-blueLight">{d.treino.feito_hoje ? <Check className="h-4 w-4 text-rc-blue" /> : "Começar"}</span>
        </button>
      )}

      {daVez ? (
        <section className="rc-card p-4" data-testid="refeicao-da-vez">
          <Eyebrow className={rotuloVez === "AGORA" ? "text-rc-blue" : ""}>{rotuloVez} · {daVez.horario || "—"}</Eyebrow>
          <h2 className="mt-1 text-[20px] font-semibold text-white">{daVez.nome}</h2>
          <ul className="mt-2 space-y-1.5">
            {daVez.itens.map((it, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 text-[14px]"><span className="text-gray-100">{it.nome}</span><span className="shrink-0 text-right text-[13px] tabular text-gray-400">{it.qtd}</span></li>
            ))}
          </ul>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => registrar(daVez.idx, { tipo: "segui" }, "Boa! Refeição registrada.")} className="rc-btn-primary h-12" data-testid="segui-plano"><Check className="h-4 w-4" /> Segui o plano</button>
            <button type="button" onClick={() => setTroca(daVez)} className="rc-btn-secondary h-12" data-testid="troquei"><ArrowLeftRight className="h-4 w-4" /> Troquei</button>
          </div>
        </section>
      ) : d.refeicoes.length ? (
        <section className="rc-card p-5 text-center" data-testid="dia-completo"><Check className="mx-auto h-6 w-6 text-rc-blue" /><p className="mt-1 text-[14px] text-white">Todas as refeições de hoje registradas.</p></section>
      ) : null}

      {!d.sem_dieta && <section className="rc-card p-4">
        <div className="flex items-baseline justify-between"><Eyebrow>{linhaTreino ? "Seu dia" : "Refeições"}</Eyebrow><span className="text-[13px] tabular text-white" data-testid="progresso-refeicoes">{d.feitas} de {d.refeicoes.length}</span></div>
        <div className="mt-2 h-1.5 bg-white/[0.06]"><div className="h-full bg-rc-blue" style={{ width: `${d.refeicoes.length ? Math.min(100, (d.feitas / d.refeicoes.length) * 100) : 0}%` }} /></div>
        <ul className="mt-3 divide-y divide-[#1A1F26]">
          {d.refeicoes.flatMap((r, i) => {
            const reg = d.registros[String(r.idx)];
            const tag = r === pre ? "pré-treino" : r === pos ? "pós-treino" : null;
            const item = (
              <li key={r.idx} className="flex min-h-11 items-center gap-3 py-1.5">
                {reg ? <Check className="h-4 w-4 shrink-0 text-rc-blue" /> : <Circle className="h-4 w-4 shrink-0 text-gray-600" />}
                <span className="w-12 shrink-0 text-[12.5px] tabular text-gray-500">{r.horario}</span>
                <span className="min-w-0 flex-1 truncate text-[13.5px] text-gray-100">{r.nome}
                  {tag && <span className="ml-1.5 border border-rc-blue/40 px-1.5 py-px text-[10.5px] uppercase tracking-[0.08em] text-rc-blueLight" data-testid={`tag-${tag}`}>{tag}</span>}</span>
                {reg ? (
                  <button type="button" onClick={() => desfazer(r.idx)} className="flex items-center gap-1 text-[12px] text-gray-400" title="Desfazer">{ROTULO_REG[reg.tipo]}<Undo2 className="h-3.5 w-3.5" /></button>
                ) : (
                  <button type="button" onClick={() => setTroca({ ...r, marcar: true })} className="text-[12px] text-rc-blueLight">marcar</button>
                )}
              </li>
            );
            return i === posTreino && linhaTreino ? [linhaTreino, item] : [item];
          })}
          {linhaTreino && posTreino === -1 && linhaTreino}
        </ul>
      </section>}

      <section className="rc-card p-4" data-testid="agua">
        <div className="flex items-baseline justify-between">
          <Eyebrow><Droplets className="-mt-0.5 mr-1 inline h-3.5 w-3.5 text-rc-blue" />Água</Eyebrow>
          <span className="text-[14px] tabular text-white"><b>{d.agua.ml.toLocaleString("pt-BR")}</b> <span className="text-gray-500">/ {d.agua.meta.toLocaleString("pt-BR")} ml</span></span>
        </div>
        <div className="mt-2 h-2 bg-white/[0.06]"><div className="h-full bg-rc-blue transition-all" style={{ width: `${pctAgua}%` }} /></div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button type="button" onClick={() => agua(250)} className="rc-btn-secondary h-11" data-testid="agua-250">+250 ml</button>
          <button type="button" onClick={() => agua(500)} className="rc-btn-secondary h-11">+500 ml</button>
          <button type="button" onClick={() => agua(-250)} disabled={!d.agua.ml} className="rc-btn-ghost h-11 text-[12.5px]">desfazer</button>
        </div>
      </section>

      {d.oferta && <Oferta oferta={d.oferta} onEnviado={carregar} />}

      {troca && <Troquei refeicao={troca} onFechar={() => setTroca(null)} onRegistrar={registrar} />}
      {novidade && d.novidade && <OQueMudou nov={d.novidade} onFechar={() => setNovidade(false)} onEntendi={async () => {
        await api.post(`/patient/plano/novidades/${d.novidade.id}/entendi`).catch(() => {});
        setNovidade(false); carregar();
      }} />}
    </div>
  );
}

/** Troquei (cli0 item 3): substituição liberada (conta como plano seguido), outra refeição (texto ou foto) ou pulei. */
function Troquei({ refeicao, onFechar, onRegistrar }) {
  const [modo, setModo] = useState(null);
  const [texto, setTexto] = useState("");
  const [foto, setFoto] = useState(null);
  const comSubs = refeicao.itens.filter((i) => i.subs.length);
  return (
    <Folha titulo={`${refeicao.nome} · ${refeicao.marcar ? "como foi?" : "o que mudou?"}`} onFechar={onFechar} testid="folha-troquei">
      {!modo && (
        <div className="space-y-2">
          {refeicao.marcar && <button type="button" onClick={() => onRegistrar(refeicao.idx, { tipo: "segui" }, "Refeição registrada.")} className="rc-btn-primary h-12 w-full"><Check className="h-4 w-4" /> Segui o plano</button>}
          <button type="button" onClick={() => setModo("subs")} disabled={!comSubs.length} className="flex min-h-12 w-full items-center justify-between border border-[#1A1F26] px-4 text-left text-[14px] text-white disabled:opacity-40" data-testid="usei-substituicao">
            Usei uma substituição liberada <ChevronRight className="h-4 w-4 text-gray-400" /></button>
          <button type="button" onClick={() => setModo("outra")} className="flex min-h-12 w-full items-center justify-between border border-[#1A1F26] px-4 text-left text-[14px] text-white">
            Fiz outra refeição <ChevronRight className="h-4 w-4 text-gray-400" /></button>
          <button type="button" onClick={() => onRegistrar(refeicao.idx, { tipo: "pulei" }, "Registrado: refeição pulada.")} className="flex min-h-12 w-full items-center justify-between border border-[#1A1F26] px-4 text-left text-[14px] text-white">
            Pulei a refeição <ChevronRight className="h-4 w-4 text-gray-400" /></button>
          <p className="pt-1 text-[12px] text-gray-500">Tudo entra na % do seu feedback semanal.</p>
        </div>
      )}
      {modo === "subs" && (
        <div className="space-y-3">
          {comSubs.map((it) => (
            <div key={it.nome}>
              <div className="text-[13px] text-gray-400">{it.nome} {it.qtd} por:</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {it.subs.map((s) => (
                  <button key={s.nome + s.qtd} type="button" className="min-h-10 border border-rc-blue/50 px-3 text-left text-[13px] text-white"
                    onClick={() => onRegistrar(refeicao.idx, { tipo: "substituicao", de: it.nome.toLowerCase(), para: `${s.nome.toLowerCase()} ${s.qtd}` },
                      `✓ Registrado: ${it.nome.toLowerCase()} → ${s.nome.toLowerCase()} ${s.qtd}. Conta como plano seguido.`)}>
                    {s.nome} · {s.qtd}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <p className="text-[12px] text-gray-500">Conta como plano seguido · entra na % do seu feedback.</p>
          <button type="button" onClick={() => setModo(null)} className="text-[12.5px] text-gray-400 underline">Voltar</button>
        </div>
      )}
      {modo === "outra" && (
        <div className="space-y-3">
          <textarea className="rc-input min-h-[88px]" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="O que você comeu?" />
          <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 border border-dashed border-[#2B3440] text-[13px] text-gray-300">
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setFoto(await reduzirFoto(f, 900)); }} />
            {foto ? "Foto anexada ✓" : "Anexar foto (opcional)"}
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={() => setModo(null)} className="rc-btn-ghost h-11">Voltar</button>
            <button type="button" disabled={!texto.trim() && !foto} onClick={() => onRegistrar(refeicao.idx, { tipo: "outra", texto, foto }, "Registrado.")} className="rc-btn-primary h-11 flex-1">Registrar</button>
          </div>
        </div>
      )}
    </Folha>
  );
}

/** Plano atualizado (cli0 item 5): só o que mudou e o recado, nunca o motivo nem a observação interna. */
export function OQueMudou({ nov, onFechar, onEntendi }) {
  return (
    <Folha titulo={`Plano atualizado · o que mudou v${nov.versao}`} onFechar={onFechar} testid="o-que-mudou">
      <p className="text-[12.5px] text-gray-500">Publicado pelo Rogério · {new Date(nov.criado_em).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}</p>
      <dl className="mt-3 space-y-2">
        {(nov.mudancas || []).map((m, i) => (
          <div key={i} className="border-b border-[#1A1F26] pb-2"><dt className="text-[12px] text-gray-500">{m.campo === "Calorias" ? "Calorias do dia" : m.campo}</dt><dd className="text-[14px] text-white">{textoMudanca(m)}</dd></div>
        ))}
      </dl>
      {nov.recado && <blockquote className="mt-3 border-l-2 border-rc-blue bg-black px-3 py-2 text-[13.5px] text-gray-100"><span className="block text-[11px] uppercase tracking-[0.12em] text-gray-500">Recado do Rogério</span>“{nov.recado}”</blockquote>}
      <button type="button" onClick={onEntendi} className="rc-btn-primary mt-4 h-12 w-full" data-testid="entendi"><Check className="h-4 w-4" /> Entendi</button>
    </Folha>
  );
}

/** Antes do plano (cli0 item 1): "Seu plano está a caminho", linha do tempo e tarefas até a avaliação. */
function PlanoACaminho({ d, onAtualizar }) {
  const [fotosAberto, setFotosAberto] = useState(false);
  const [fotos, setFotos] = useState({});
  const [peso, setPeso] = useState("");
  const [pesoAberto, setPesoAberto] = useState(false);
  const enviarFotos = async (novas) => {
    setFotos(novas);
    const ultima = Object.keys(novas).find((k) => novas[k] !== fotos[k]);
    if (!ultima) return;
    try { await api.post("/patient/fotos-iniciais", { pose: ultima, data_url: novas[ultima] }); } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };
  const salvarPeso = async () => {
    const v = Number(String(peso).replace(",", "."));
    if (!v) return;
    try { await api.post("/patient/peso-jejum", { valor: v }); toast.success("Peso registrado."); setPesoAberto(false); onAtualizar(); } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };
  return (
    <div className="space-y-3" data-testid="plano-a-caminho">
      <Eyebrow className="pt-1 text-gray-400">{d.cabecalho}</Eyebrow>
      <section className="rc-card p-5">
        <h2 className="rc-h2">Seu plano está a caminho</h2>
        <ol className="mt-4">
          {d.etapas.map((e, i) => (
            <li key={e.nome} className="relative flex gap-3 pb-4 last:pb-0">
              {i < d.etapas.length - 1 && <span className={`absolute left-[9px] top-5 h-full w-px ${e.estado === "feito" ? "bg-rc-blue" : "bg-[#1A1F26]"}`} />}
              <span className={`relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border ${e.estado === "feito" ? "border-rc-blue bg-rc-blue text-black" : e.estado === "atual" ? "border-rc-blue bg-black" : "border-[#2B3440] bg-black"}`}>
                {e.estado === "feito" ? <Check className="h-3.5 w-3.5" /> : e.estado === "atual" ? <span className="h-2 w-2 bg-rc-blue" /> : null}
              </span>
              <div>
                <div className={`text-[14px] ${e.estado === "futuro" ? "text-gray-500" : "font-semibold text-white"}`}>{e.nome}</div>
                {e.detalhe && <div className="text-[12.5px] text-gray-400">{e.detalhe}</div>}
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className="rc-card p-5">
        <Eyebrow>Até a avaliação</Eyebrow>
        <ul className="mt-2 space-y-2">
          {d.tarefas.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => (t.id === "fotos" ? setFotosAberto(true) : setPesoAberto(true))}
                className={`flex min-h-12 w-full items-center gap-3 border px-3 text-left ${t.feito ? "border-rc-blue/50" : "border-[#1A1F26]"}`} data-testid={`tarefa-${t.id}`}>
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center border ${t.feito ? "border-rc-blue bg-rc-blue text-black" : "border-[#2B3440]"}`}>{t.feito && <Check className="h-3.5 w-3.5" />}</span>
                <span className="flex-1"><span className="block text-[14px] text-white">{t.texto}</span><span className="text-[12px] text-gray-500">{t.detalhe}</span></span>
                <ChevronRight className="h-4 w-4 text-gray-500" />
              </button>
            </li>
          ))}
        </ul>
      </section>
      {fotosAberto && (
        <Folha titulo="Fotos do protocolo" onFechar={() => { setFotosAberto(false); onAtualizar(); }}>
          <FotosProtocolo fotos={fotos} onChange={enviarFotos} onConcluir={() => { setFotosAberto(false); toast.success("Fotos enviadas."); onAtualizar(); }} />
        </Folha>
      )}
      {pesoAberto && (
        <Folha titulo="Peso em jejum" onFechar={() => setPesoAberto(false)}>
          <p className="text-[13px] text-gray-400">Ao acordar, depois de ir ao banheiro e antes de comer ou beber.</p>
          <div className="mt-3 flex gap-2">
            <input inputMode="decimal" className="rc-input h-12 flex-1 text-[18px]" value={peso} onChange={(e) => setPeso(e.target.value)} placeholder="Ex.: 68,4" aria-label="Peso em kg" autoFocus />
            <button type="button" onClick={salvarPeso} className="rc-btn-primary h-12 px-6">Salvar</button>
          </div>
        </Folha>
      )}
    </div>
  );
}

/** Quem tem só um serviço: convite para o outro (vira alerta "interesse" no CRM do Rogério). */
function Oferta({ oferta, onEnviado }) {
  const [enviando, setEnviando] = useState(false);
  const treino = oferta.servico === "treino";
  if (oferta.enviado) return <p className="rc-card p-4 text-[13px] text-gray-400" data-testid="oferta-enviada">Pedido enviado: o Rogério vai falar com você sobre {treino ? "o treino" : "a dieta"}.</p>;
  const quero = async () => {
    setEnviando(true);
    try { await api.post("/patient/interesse", { servico: oferta.servico }); toast.success("Pedido enviado! O Rogério vai falar com você."); onEnviado(); }
    catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setEnviando(false); }
  };
  return (
    <section className="rc-card p-4" data-testid="oferta">
      <Eyebrow className="text-rc-blue">Consultoria Fitness Gold</Eyebrow>
      <p className="mt-1 text-[14.5px] font-semibold text-white">{treino ? "Quer o treino junto com a dieta?" : "Quer a dieta junto com o treino?"}</p>
      <p className="mt-0.5 text-[13px] text-gray-400">No Gold, treino e dieta ficam no mesmo app e são ajustados juntos pelo Rogério.</p>
      <button type="button" onClick={quero} disabled={enviando} className="rc-btn-secondary mt-3 h-10" data-testid="quero-gold">
        {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <ChevronRight className="h-4 w-4" />} Tenho interesse</button>
    </section>
  );
}
