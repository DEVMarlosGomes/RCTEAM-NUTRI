import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlarmClock, Check, Loader2, MessageSquare, Video } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/evo-api";
import { urlArquivo } from "@/lib/treino";
import { Folha } from "./ui";

/**
 * Telas de treino do app do Rogério (public/treino-app, protótipo aprovado) dentro do app do aluno: um app só.
 * modo "treino" = aba Treino (altura da tela); "painel" = parte de treino do Hoje; "evolucao" = cargas na Evolução
 * (esses dois com altura automática, a ponte avisa a altura). Um toque que leva a outra área troca a aba do app.
 */
export function EmbedTreino({ modo, hash, tal, className = "", style }) {
  const [altura, setAltura] = useState(modo === "treino" ? null : 0);
  const ref = useRef(null);
  useEffect(() => {
    if (modo === "treino") return undefined;
    const ouvir = (e) => {
      if (e.origin !== window.location.origin || e.source !== ref.current?.contentWindow) return;
      if (e.data?.rcAltura && e.data.modo === modo) setAltura(e.data.rcAltura);
    };
    window.addEventListener("message", ouvir);
    return () => window.removeEventListener("message", ouvir);
  }, [modo]);
  const src = `/treino-app/index.html?aluno=1&embed=${modo}${Number.isInteger(tal) ? `&tal=${tal}` : ""}#${hash || { treino: "aluno-treinos", painel: "aluno-hoje", evolucao: "aluno-evolucao" }[modo]}`;
  return (
    <iframe ref={ref} title={modo === "evolucao" ? "Evolução das cargas" : "Treino"} src={src} data-testid={`embed-${modo}`}
      className={`block w-full border-0 bg-transparent ${className}`}
      style={modo === "treino" ? style : { height: altura || 120, ...style }} />
  );
}

const SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
export function diasTexto(dias) {
  const ds = [...(dias || [])].sort();
  if (ds.length === 7) return "todos os dias";
  if (ds.join() === "0,1,2,3,4") return "seg a sex";
  return ds.map((x) => SEMANA[x]).join(", ") || "nenhum dia";
}

/** Aba Treino: horário (lembrete no celular) + vídeo de execução para o Rogério corrigir + as telas de treino dele. */
export default function TreinoTab({ hash, tal, horario: horario0 }) {
  const [horario, setHorario] = useState(horario0 || null);
  const [folhaHora, setFolhaHora] = useState(false);
  const [folhaVideo, setFolhaVideo] = useState(false);
  useEffect(() => { setHorario(horario0 || null); }, [horario0]);
  return (
    <div className="-mx-4 sm:mx-0" data-testid="aba-treino">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pb-2 text-[12.5px] sm:px-0">
        <button type="button" onClick={() => setFolhaHora(true)} className="flex items-center gap-1.5 text-gray-400" data-testid="horario-treino">
          <AlarmClock className="h-4 w-4 text-rc-blue" />
          {horario?.hora ? <>Treino às <b className="text-white">{horario.hora}</b> · {diasTexto(horario.dias)}</> : <span className="text-rc-blueLight underline">Que horas você treina?</span>}
        </button>
        <button type="button" onClick={() => setFolhaVideo(true)} className="ml-auto flex items-center gap-1.5 text-rc-blueLight" data-testid="abrir-video-execucao">
          <Video className="h-4 w-4" /> Vídeo da execução</button>
      </div>
      <EmbedTreino modo="treino" hash={hash} tal={tal}
        className="h-[calc(100dvh-3.5rem-2.5rem-4.5rem-env(safe-area-inset-bottom))] sm:h-[calc(100dvh-3.5rem-3rem-2.5rem-2rem)]" />
      {folhaHora && <HorarioTreino atual={horario} onFechar={() => setFolhaHora(false)} onSalvo={(h) => { setHorario(h); setFolhaHora(false); }} />}
      {folhaVideo && <VideoExecucao onFechar={() => setFolhaVideo(false)} />}
    </div>
  );
}

function HorarioTreino({ atual, onFechar, onSalvo }) {
  const [hora, setHora] = useState(atual?.hora || "18:00");
  const [dias, setDias] = useState(atual?.dias || [0, 1, 2, 3, 4]);
  const [salvando, setSalvando] = useState(false);
  const salvar = async (semHorario) => {
    setSalvando(true);
    try {
      const { data } = await api.put("/patient/treino/horario", semHorario ? { hora: null, dias: [] } : { hora, dias });
      toast.success(semHorario ? "Horário removido." : "Horário do treino salvo.");
      onSalvo(data.horario);
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setSalvando(false); }
  };
  return (
    <Folha titulo="Horário do treino" onFechar={onFechar} testid="folha-horario-treino">
      <p className="text-[13px] text-gray-400">Com o horário, o treino entra na linha do seu dia (com as refeições de pré e pós-treino) e você recebe um lembrete no celular, se os avisos estiverem ligados.</p>
      <label className="mt-3 block"><span className="text-[13px] text-gray-300">Que horas você treina?</span>
        <input type="time" className="rc-input mt-1 h-12 w-40 tabular" value={hora} onChange={(e) => setHora(e.target.value)} data-testid="hora-treino" /></label>
      <div className="mt-3 text-[13px] text-gray-300">Em quais dias?</div>
      <div className="mt-1 grid grid-cols-7 gap-1" role="group" aria-label="Dias de treino">
        {SEMANA.map((rot, i) => (
          <button key={rot} type="button" aria-pressed={dias.includes(i)} onClick={() => setDias((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]))}
            className={`h-11 border text-[12.5px] ${dias.includes(i) ? "border-rc-blue bg-rc-blue text-black" : "border-[#1A1F26] text-gray-300"}`}>{rot}</button>
        ))}
      </div>
      <button type="button" onClick={() => salvar(false)} disabled={salvando || !hora || !dias.length} className="rc-btn-primary mt-4 h-12 w-full" data-testid="salvar-horario">
        {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Salvar</button>
      {atual?.hora && <button type="button" onClick={() => salvar(true)} className="mt-2 w-full text-[13px] text-gray-400 underline">tirar o horário</button>}
    </Folha>
  );
}

/** Vídeo de execução: o aluno grava uma série, o Rogério comenta (o comentário chega como aviso). */
function VideoExecucao({ onFechar }) {
  const [exercicios, setExercicios] = useState(null);
  const [videos, setVideos] = useState([]);
  const [exercicio, setExercicio] = useState("");
  const [comentario, setComentario] = useState("");
  const [enviando, setEnviando] = useState(false);
  const arquivo = useRef(null);
  const carregar = useCallback(() => {
    api.get("/patient/treino/exercicios").then((r) => setExercicios(r.data.exercicios || [])).catch(() => setExercicios([]));
    api.get("/patient/treino/videos").then((r) => setVideos(r.data || [])).catch(() => {});
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const enviar = async (file) => {
    if (!file) return;
    if (file.size > 60 * 1024 * 1024) { toast.error("Vídeo grande demais (máximo 60 MB). Grave só uma série."); return; }
    const fd = new FormData();
    fd.append("file", file); fd.append("exercicio", exercicio); if (comentario.trim()) fd.append("comentario", comentario.trim());
    setEnviando(true);
    try { await api.post("/patient/treino/videos", fd); toast.success("Vídeo enviado! O Rogério comenta por aqui."); setComentario(""); carregar(); }
    catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setEnviando(false); }
  };
  return (
    <Folha titulo="Vídeo da execução" onFechar={onFechar} testid="folha-video-execucao">
      <p className="text-[13px] text-gray-400">Grave uma série de lado e mande para o Rogério conferir a execução.</p>
      {!exercicios ? <div className="py-4 text-center text-gray-400"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Carregando…</div> : (
        <>
          <label className="mt-3 block"><span className="text-[13px] text-gray-300">Qual exercício?</span>
            <select className="rc-input mt-1 h-12" value={exercicio} onChange={(e) => setExercicio(e.target.value)} data-testid="video-exercicio">
              <option value="">Escolher</option>{exercicios.map((n) => <option key={n} value={n}>{n}</option>)}
            </select></label>
          <label className="mt-2 block"><span className="text-[13px] text-gray-300">Quer perguntar algo? (opcional)</span>
            <input className="rc-input mt-1 h-11" maxLength={300} value={comentario} onChange={(e) => setComentario(e.target.value)} /></label>
          <input ref={arquivo} type="file" accept="video/*" className="hidden" onChange={(e) => { enviar(e.target.files?.[0]); e.target.value = ""; }} />
          <button type="button" onClick={() => arquivo.current?.click()} disabled={!exercicio || enviando} className="rc-btn-primary mt-3 h-12 w-full" data-testid="enviar-video-execucao">
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Video className="h-4 w-4" />} Gravar ou escolher o vídeo</button>
        </>
      )}
      {videos.length > 0 && (
        <ul className="mt-4 space-y-2" data-testid="videos-execucao">
          {videos.map((v) => (
            <li key={v.id} className="border border-[#1A1F26] p-2.5 text-[12.5px]">
              <div className="flex items-center justify-between gap-2 text-gray-400"><span><b className="text-gray-200">{v.exercicio_nome}</b> · {new Date(v.enviado_em).toLocaleDateString("pt-BR")}</span>
                <a href={urlArquivo(v.video)} target="_blank" rel="noopener noreferrer" className="text-rc-blueLight underline">ver</a></div>
              {v.resposta ? <p className="mt-1 text-[13px] text-gray-100"><MessageSquare className="-mt-0.5 mr-1 inline h-3.5 w-3.5 text-rc-blue" /><b>Rogério:</b> {v.resposta}</p>
                : <p className="mt-1 text-gray-500">Aguardando o comentário do Rogério.</p>}
            </li>
          ))}
        </ul>
      )}
    </Folha>
  );
}
