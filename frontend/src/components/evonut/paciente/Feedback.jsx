import React, { useCallback, useEffect, useState } from "react";
import { Camera, Check, ChevronRight, Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/evo-api";
import FotosProtocolo from "./FotosProtocolo";
import { Eyebrow, Folha } from "./ui";

const ADERENCIA = [[100, "100%"], [75, "75%"], [50, "50%"], [40, "Menos de 50%"]];
const ESCALAS = [["fome", "Fome", "1 = nenhuma · 5 = muita"], ["sono", "Sono", "1 = péssimo · 5 = ótimo"], ["energia", "Energia", "1 = baixa · 5 = alta"], ["intestino", "Intestino", "1 = preso · 5 = ótimo"]];
const SO_DIETA = ["fome", "intestino"]; // quem tem só treino não responde
const CARGAS = [["Subiram", "Subiram"], ["Mantiveram", "Mantiveram"], ["Caíram", "Caíram"]];
const STATUS = [["enviado", "Enviado"], ["em_analise", "Em análise"], ["respondido", "Respondido"]];
const dmBR = (iso) => (iso ? `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}` : "");

function Opcoes({ valor, opcoes, onChange, multi = false, testid }) {
  const ativo = (v) => (multi ? (valor || []).includes(v) : valor === v);
  const clicar = (v) => (multi ? onChange(ativo(v) ? valor.filter((x) => x !== v) : [...(valor || []), v]) : onChange(v));
  return (
    <div className="mt-2 flex flex-wrap gap-1.5" data-testid={testid}>
      {opcoes.map(([v, r]) => (
        <button key={String(v)} type="button" onClick={() => clicar(v)} aria-pressed={ativo(v)}
          className={`min-h-11 border px-3.5 text-[13.5px] ${ativo(v) ? "border-rc-blue bg-rc-blue/15 font-semibold text-white" : "border-[#1A1F26] text-gray-300"}`}>{r}</button>
      ))}
    </div>
  );
}

const Pergunta = ({ n, titulo, dica, children }) => (
  <div className="border-b border-[#1A1F26] py-4 last:border-0">
    <div className="text-[14.5px] font-semibold text-white"><span className="mr-1.5 text-rc-blue">{n}.</span>{titulo}</div>
    {dica && <div className="mt-0.5 text-[12px] text-gray-500">{dica}</div>}
    {children}
  </div>
);

/** Aba Feedback (cli0 itens 7–9): uma vez por semana, 1–2 min; depois, o retorno do Rogério dentro do app. */
export default function Feedback({ onIr }) {
  const [info, setInfo] = useState(null);
  const [aberto, setAberto] = useState(null);
  const carregar = useCallback(() => api.get("/patient/feedback").then((r) => setInfo(r.data)).catch(() => setInfo({ erro: true })), []);
  useEffect(() => { carregar(); }, [carregar]);
  if (!info) return <div className="rc-card flex items-center justify-center gap-2 p-10 text-gray-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>;
  if (info.erro) return <div className="rc-card p-8 text-center text-gray-400">Não foi possível carregar agora.</div>;
  const sit = info.situacao || {};
  return (
    <div className="space-y-3" data-testid="aba-feedback">
      {!sit.enviado ? <Formulario info={info} onEnviado={carregar} /> : (
        <section className="rc-card p-4 text-center"><Check className="mx-auto h-6 w-6 text-rc-blue" /><p className="mt-1 text-[14px] text-white">Feedback desta semana enviado.</p>
          {sit.dia_nome && <p className="text-[12.5px] text-gray-500">O próximo é {sit.dia_nome === "sábado" || sit.dia_nome === "domingo" ? "no" : "na"} {sit.dia_nome}.</p>}</section>
      )}
      {info.historico?.length > 0 && (
        <section className="rc-card p-4">
          <Eyebrow>Seus feedbacks</Eyebrow>
          <ul className="mt-2 divide-y divide-[#1A1F26]">
            {info.historico.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => setAberto(f.id)} className="flex min-h-12 w-full items-center gap-3 text-left" data-testid={`historico-${f.id}`}>
                  <span className="flex-1"><span className="block text-[14px] text-white">Semana {f.semana} · {dmBR(f.criado_em)}</span>
                    <span className="text-[12.5px] text-gray-400">Plano {f.aderencia === 40 ? "< 50" : f.aderencia}%{f.peso ? ` · ${String(f.peso).replace(".", ",")} kg` : ""}</span></span>
                  <span className={`text-[12px] ${f.status === "respondido" ? "font-semibold text-rc-blueLight" : "text-gray-500"}`}>{STATUS.find(([k]) => k === f.status)?.[1]}{f.status === "respondido" && !f.retorno_visto_em ? " · novo" : ""}</span>
                  <ChevronRight className="h-4 w-4 text-gray-500" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {aberto && <Retorno fid={aberto} onFechar={() => { setAberto(null); carregar(); }} onIr={onIr} />}
    </div>
  );
}

function Formulario({ info, onEnviado }) {
  const [pagina, setPagina] = useState(1);
  const [r, setR] = useState({ aderencia: null, atrapalhou: [], refeicao_dificil: [], peso: "", fome: null, sono: null, energia: null, intestino: null,
    agua: null, treinos: info.treinos_app != null ? Math.min(info.treinos_app, info.meta_treinos || 5) : null, treino_atrapalhou: [], recado: "",
    treino_cargas: null, treino_intens: null, treino_recup: null, treino_dor: null, treino_onde: [], treino_sentiu: "", treino_cardio: null, treino_txt: "" });
  const [fotos, setFotos] = useState({});
  const [fotosAberto, setFotosAberto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const set = (k) => (v) => setR((c) => ({ ...c, [k]: v }));
  const meta = info.meta_treinos || 5;
  const sit = info.situacao || {};
  const dieta = info.dieta !== false;
  const escalas = ESCALAS.filter(([k]) => dieta || !SO_DIETA.includes(k));
  const prox = (dieta ? 4 : 2) + escalas.length; // número da 1ª pergunta da página 2 (as do treino são T1…T7)
  const pagina1Ok = (!dieta || (r.aderencia != null && r.fome)) && r.peso && r.sono && r.energia;
  const dor = r.treino_dor === "Sim";
  const pagina2Ok = !info.treino || (r.treinos != null && r.treino_cargas && r.treino_intens && r.treino_recup && r.treino_dor
    && (!dor || (r.treino_onde.length && r.treino_sentiu.trim())) && (!info.cardio_meta || r.treino_cardio != null));
  const enviar = async () => {
    setEnviando(true);
    try {
      const t = info.treino ? {} : { treinos: null, treino_atrapalhou: [], treino_cargas: null, treino_intens: null, treino_recup: null, treino_dor: null, treino_onde: [], treino_sentiu: null, treino_cardio: null, treino_txt: null };
      await api.post("/patient/feedback", { ...r, ...t, aderencia: dieta ? r.aderencia : null, treino_onde: dor ? r.treino_onde : [], treino_sentiu: dor ? r.treino_sentiu : null,
        peso: r.peso ? Number(String(r.peso).replace(",", ".")) : null, fotos });
      toast.success("Feedback enviado! O Rogério responde por aqui.");
      onEnviado();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setEnviando(false); }
  };
  return (
    <section className="rc-card p-4 sm:p-5" data-testid="form-feedback">
      <Eyebrow>Feedback semanal{sit.dia_nome ? ` · toda ${sit.dia_nome}` : ""}</Eyebrow>
      <h2 className="rc-h2 mt-1">Como foi a semana?</h2>
      <p className="mt-1 text-[12.5px] text-gray-500">Leva 1 a 2 minutos · {pagina} de 2</p>
      {pagina === 1 ? (
        <>
          {dieta && <><Pergunta n={1} titulo="Quanto do plano você seguiu?" dica={info.aderencia_app != null ? `Pelo que você marcou no app: ${info.aderencia_app}%` : null}>
            <Opcoes valor={r.aderencia} opcoes={ADERENCIA} onChange={set("aderencia")} testid="q-aderencia" />
            {r.aderencia != null && r.aderencia < 100 && (
              <div className="mt-3"><div className="text-[13px] text-gray-300">O que atrapalhou?</div>
                <Opcoes multi valor={r.atrapalhou} opcoes={info.opcoes.atrapalhou.map((x) => [x, x])} onChange={set("atrapalhou")} /></div>
            )}
          </Pergunta>
          <Pergunta n={2} titulo="Alguma refeição foi difícil?">
            <Opcoes multi valor={r.refeicao_dificil} opcoes={[...info.refeicoes.map((x) => [x, x]), ["Nenhuma", "Nenhuma"]]}
              onChange={(v) => set("refeicao_dificil")(v.includes("Nenhuma") && !r.refeicao_dificil.includes("Nenhuma") ? ["Nenhuma"] : v.filter((x) => x !== "Nenhuma"))} />
          </Pergunta></>}
          <Pergunta n={dieta ? 3 : 1} titulo="Peso em jejum" dica="Em jejum, logo após acordar.">
            <div className="mt-2 flex items-center gap-2"><input inputMode="decimal" className="rc-input h-12 w-32 text-[18px]" value={r.peso} onChange={(e) => set("peso")(e.target.value)} placeholder="68,4" aria-label="Peso em jejum" data-testid="q-peso" /><span className="text-gray-400">kg</span></div>
          </Pergunta>
          {escalas.map(([k, rot, dica], i) => (
            <Pergunta key={k} n={(dieta ? 4 : 2) + i} titulo={rot} dica={dica}>
              <Opcoes valor={r[k]} opcoes={[1, 2, 3, 4, 5].map((v) => [v, String(v)])} onChange={set(k)} testid={`q-${k}`} />
            </Pergunta>
          ))}
          <button type="button" onClick={() => { setPagina(2); window.scrollTo({ top: 0, behavior: "smooth" }); }} disabled={!pagina1Ok} className="rc-btn-primary mt-2 h-12 w-full" data-testid="continuar-feedback">Continuar</button>
          {!pagina1Ok && <p className="mt-2 text-center text-[12px] text-gray-500">{dieta ? "Responda plano, peso, fome, sono e energia para continuar." : "Responda peso, sono e energia para continuar."}</p>}
        </>
      ) : (
        <>
          <Pergunta n={prox} titulo="Água por dia">
            <Opcoes valor={r.agua} opcoes={info.opcoes.agua.map((x) => [x, x])} onChange={set("agua")} testid="q-agua" />
          </Pergunta>
          {info.treino && <BlocoTreino r={r} set={set} info={info} meta={meta} dor={dor} />}
          <Pergunta n={prox + 1} titulo="Fotos · 4 posições" dica="Opcional. Sempre no mesmo padrão.">
            <button type="button" onClick={() => setFotosAberto(true)} className="mt-2 flex min-h-12 w-full items-center gap-3 border border-[#1A1F26] px-3 text-left text-[14px] text-white" data-testid="abrir-fotos">
              <Camera className="h-5 w-5 text-rc-blue" /><span className="flex-1">{Object.keys(fotos).length ? `${Object.keys(fotos).length} de 4 fotos` : "Tirar as fotos da semana"}</span><ChevronRight className="h-4 w-4 text-gray-500" />
            </button>
          </Pergunta>
          <Pergunta n={prox + 2} titulo="Recado" dica="Opcional.">
            <textarea className="rc-input mt-2 min-h-[80px]" value={r.recado} onChange={(e) => set("recado")(e.target.value)} placeholder="Algo que o Rogério precisa saber?" />
          </Pergunta>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => setPagina(1)} className="rc-btn-ghost h-12">Voltar</button>
            <button type="button" onClick={enviar} disabled={enviando || !pagina2Ok} className="rc-btn-primary h-12 flex-1" data-testid="enviar-feedback">{enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Enviar feedback</button>
          </div>
        </>
      )}
      {fotosAberto && (
        <Folha titulo="Feedback · fotos da semana" onFechar={() => setFotosAberto(false)}>
          <FotosProtocolo fotos={fotos} onChange={setFotos} anteriores={info.fotos_anteriores || {}} onConcluir={() => setFotosAberto(false)} />
        </Folha>
      )}
    </section>
  );
}

/** Bloco de treino = relatório semanal do app de treino do Rogério (mesmas perguntas; vira o relatório no painel de treino dele). */
function BlocoTreino({ r, set, info, meta, dor }) {
  const ate = (n) => Array.from({ length: n + 1 }, (_, i) => [i, String(i)]);
  const escala = [1, 2, 3, 4, 5].map((v) => [v, String(v)]);
  return (
    <div data-testid="bloco-treino">
      <Pergunta n="T1" titulo="Quantos treinos você fez nesta semana?" dica={`de ${meta} planejados`}>
        <Opcoes valor={r.treinos} opcoes={ate(meta)} onChange={set("treinos")} testid="q-treinos" />
        {info.treinos_app != null && <div className="mt-1 text-[12px] text-gray-500" data-testid="treinos-app">{info.treinos_app} {info.treinos_app === 1 ? "treino concluído" : "treinos concluídos"} no app nos últimos 7 dias (já marcado; ajuste se treinou fora do app).</div>}
        {r.treinos != null && r.treinos < meta && (
          <div className="mt-3"><div className="text-[13px] text-gray-300">O que atrapalhou? <span className="text-gray-500">Pode marcar mais de uma</span></div>
            <Opcoes multi valor={r.treino_atrapalhou} opcoes={info.opcoes.treino_atrapalhou.map((x) => [x, x])} onChange={set("treino_atrapalhou")} /></div>
        )}
      </Pergunta>
      <Pergunta n="T2" titulo="Como ficaram suas cargas ou repetições em relação à semana passada?">
        <Opcoes valor={r.treino_cargas} opcoes={CARGAS} onChange={set("treino_cargas")} testid="q-cargas" />
      </Pergunta>
      <Pergunta n="T3" titulo="Qual foi a intensidade dos seus treinos?" dica="1 = bem leve · 3 = moderado · 5 = até a falha">
        <Opcoes valor={r.treino_intens} opcoes={escala} onChange={set("treino_intens")} testid="q-intens" />
      </Pergunta>
      <Pergunta n="T4" titulo="Como está sua recuperação entre os treinos?" dica="1 = muito dolorido/cansado · 3 = normal · 5 = totalmente recuperado">
        <Opcoes valor={r.treino_recup} opcoes={escala} onChange={set("treino_recup")} testid="q-recup" />
      </Pergunta>
      <Pergunta n="T5" titulo="Sentiu alguma dor ou lesão durante os treinos?">
        <Opcoes valor={r.treino_dor} opcoes={[["Não", "Não"], ["Sim", "Sim"]]} onChange={set("treino_dor")} testid="q-dor" />
        {dor && (
          <div className="mt-3 space-y-2">
            <div className="text-[13px] text-gray-300">Onde? <span className="text-gray-500">Pode marcar mais de uma</span></div>
            <Opcoes multi valor={r.treino_onde} opcoes={(info.opcoes.onde || []).map((x) => [x, x])} onChange={set("treino_onde")} testid="q-onde" />
            <label className="block"><span className="text-[13px] text-gray-300">Conte rapidamente o que sentiu</span>
              <input className="rc-input mt-1 h-11" maxLength={200} value={r.treino_sentiu} onChange={(e) => set("treino_sentiu")(e.target.value)} data-testid="q-sentiu" /></label>
          </div>
        )}
      </Pergunta>
      {info.cardio_meta > 0 && (
        <Pergunta n="T6" titulo="Quantas sessões de aeróbio você fez nesta semana?" dica={info.cardio_meta === 1 ? "de 1 planejada" : `de ${info.cardio_meta} planejadas`}>
          <Opcoes valor={r.treino_cardio} opcoes={ate(info.cardio_meta)} onChange={set("treino_cardio")} testid="q-cardio" />
        </Pergunta>
      )}
      <Pergunta n={info.cardio_meta > 0 ? "T7" : "T6"} titulo="Quer comentar algo sobre o treino?" dica="Opcional.">
        <textarea className="rc-input mt-2 min-h-[72px]" maxLength={600} value={r.treino_txt} onChange={(e) => set("treino_txt")(e.target.value)}
          placeholder="Ex.: quero trocar o leg press, a máquina vive ocupada" data-testid="q-treino-txt" />
      </Pergunta>
    </div>
  );
}

/** Retorno do Rogério (cli0 item 9): status Enviado → Em análise → Respondido, suas respostas e a mensagem (texto ou áudio). */
function Retorno({ fid, onFechar, onIr }) {
  const [f, setF] = useState(null);
  const [audio, setAudio] = useState(null);
  useEffect(() => { api.get(`/patient/feedbacks/${fid}`).then((r) => setF(r.data)).catch(() => onFechar()); }, [fid]); // eslint-disable-line react-hooks/exhaustive-deps
  const ouvir = async () => { const { data } = await api.get(`/patient/feedbacks/${fid}/audio`); setAudio(data.audio); };
  const idx = f ? STATUS.findIndex(([k]) => k === f.status) : 0;
  const seg = f?.retorno?.audio_segundos;
  return (
    <Folha titulo={f ? `Feedback · semana ${f.semana}${f.status === "respondido" ? " · retorno do Rogério" : ""}` : "Feedback"} onFechar={onFechar} testid="retorno-feedback">
      {!f ? <Loader2 className="mx-auto h-5 w-5 animate-spin text-gray-400" /> : (
        <>
          <ol className="grid grid-cols-3 gap-1 text-center text-[11.5px]">
            {STATUS.map(([k, r], i) => <li key={k} className={`border-t-2 pt-1.5 ${i <= idx ? "border-rc-blue text-white" : "border-[#1A1F26] text-gray-500"}`}>{r}</li>)}
          </ol>
          <Eyebrow className="mt-4">Suas respostas</Eyebrow>
          <p className="mt-1 text-[13.5px] text-gray-200">
            {f.aderencia != null ? `Plano ${f.aderencia === 40 ? "< 50" : f.aderencia}%` : ""}{f.refeicao_dificil?.length && !f.refeicao_dificil.includes("Nenhuma") ? ` · ${f.refeicao_dificil.join(", ").toLowerCase()} difícil` : ""}{f.peso ? ` · ${String(f.peso).replace(".", ",")} kg` : ""}
          </p>
          <p className="text-[13.5px] text-gray-200">{f.treinos != null ? `Treinos ${f.treinos} de ${f.meta_treinos}` : ""}{f.sono ? ` · sono ${f.sono}` : ""}{f.energia ? ` · energia ${f.energia}` : ""}</p>
          {f.retorno ? (
            <div className="mt-4 border-l-2 border-rc-blue bg-black p-3">
              <div className="text-[11px] uppercase tracking-[0.12em] text-gray-500">Rogério · {new Date(f.retorno.em).toLocaleDateString("pt-BR")}</div>
              {f.retorno.texto && <p className="mt-1 whitespace-pre-line text-[14px] text-gray-100">{f.retorno.texto}</p>}
              {seg != null && (audio ? <audio src={audio} controls autoPlay className="mt-2 w-full" /> : (
                <button type="button" onClick={ouvir} className="rc-btn-secondary mt-2 h-10" data-testid="ouvir-audio"><Play className="h-4 w-4" /> Áudio {Math.floor(seg / 60)}:{String(seg % 60).padStart(2, "0")}</button>
              ))}
            </div>
          ) : <p className="mt-4 text-[13px] text-gray-400">O Rogério vai responder por aqui. Você recebe um aviso.</p>}
          {f.retorno && <button type="button" onClick={() => { onFechar(); onIr("hoje"); }} className="rc-btn-ghost mt-3 h-11 w-full">Ver o que mudou no plano</button>}
        </>
      )}
    </Folha>
  );
}
