import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlarmClock, ArrowLeftRight, BatteryMedium, Check, ChevronDown, FileText, History, Loader2, MessageSquare, Pause, Play, PlayCircle, SkipForward, TrendingUp, Trophy, Video } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/evo-api";
import { avisoFimDescanso, cargaPrescrita, fmtData, fmtDescanso, fmtKg, urlArquivo } from "@/lib/treino";
import { Eyebrow, Folha } from "./ui";

const DIFICULDADE = [[1, "Muito fácil"], [2, "Fácil"], [3, "Ok"], [4, "Difícil"], [5, "No limite"]];

/**
 * Aba Treino (integração FitMaster): a ficha que o Rogério publicou, dia a dia. O aluno marca cada série (carga e
 * repetições), o descanso conta sozinho, vê o vídeo do exercício e conclui o treino (esforço e recuperação).
 */
export default function Treino() {
  const [d, setD] = useState(null);
  const [diaId, setDiaId] = useState(null);
  const [aberto, setAberto] = useState(null);
  const [video, setVideo] = useState(null);
  const [concluir, setConcluir] = useState(false);
  const [historico, setHistorico] = useState(false);
  const [descanso, setDescanso] = useState(null); // {total, fim, pausado, resta}
  const [horario, setHorario] = useState(false);

  const carregar = useCallback(() => {
    api.get("/patient/treino").then((r) => {
      setD(r.data);
      setDiaId((cur) => cur || r.data.dia_sugerido || r.data.dias?.[0]?.id || null);
    }).catch((e) => setD({ publicado: false, erro: formatApiError(e.response?.data?.detail) }));
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  if (!d) return <div className="rc-card flex items-center justify-center gap-2 p-10 text-gray-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando seu treino…</div>;
  if (!d.publicado) return <div className="rc-card p-8 text-center text-[14px] text-gray-300" data-testid="treino-a-caminho">{d.erro || "Seu treino aparece aqui assim que o Rogério publicar."}</div>;

  const dia = d.dias.find((x) => x.id === diaId) || d.dias[0];
  const feitoHoje = (d.concluidos_hoje || []).includes(dia.id);
  const marcados = dia.exercicios.filter((e) => e.hoje?.series?.length).length;

  const iniciarDescanso = (seg) => { if (seg > 0) setDescanso({ total: seg, fim: Date.now() + seg * 1000, pausado: false, resta: seg }); };

  return (
    <div className="space-y-3 pb-20" data-testid="aba-treino">
      <div className="flex items-end justify-between gap-2 pt-1">
        <div className="min-w-0">
          <Eyebrow>Meu treino{d.versao ? ` · v${d.versao}` : ""}</Eyebrow>
          <h1 className="mt-1 truncate text-[18px] font-semibold text-white">{d.nome}</h1>
          <div className="text-[12.5px] text-gray-400">{[d.objetivo, d.nivel].filter(Boolean).join(" · ")}{d.semana ? `${d.objetivo || d.nivel ? " · " : ""}${d.semana} ${d.semana === 1 ? "treino" : "treinos"} nos últimos 7 dias` : ""}</div>
        </div>
        <button type="button" onClick={() => setHistorico(true)} className="rc-btn-ghost h-9 shrink-0 text-[12.5px]" data-testid="abrir-historico-treino"><History className="h-4 w-4" /> Histórico</button>
      </div>

      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="tablist" aria-label="Dia do treino" data-testid="seletor-dia-treino">
        {d.dias.map((x) => {
          const ativo = x.id === dia.id;
          const feito = (d.concluidos_hoje || []).includes(x.id);
          return (
            <button key={x.id} role="tab" aria-selected={ativo} onClick={() => { setDiaId(x.id); setAberto(null); }}
              className={`flex min-h-12 shrink-0 flex-col items-start justify-center border px-3 text-left text-[13px] ${ativo ? "border-rc-blue bg-rc-blue text-black" : "border-[#1A1F26] text-gray-300"}`}>
              <span className="max-w-[160px] truncate font-semibold">{x.nome}</span>
              <span className={`text-[11px] ${ativo ? "text-black/75" : "text-gray-500"}`}>
                {feito ? "✓ feito hoje" : x.id === d.dia_sugerido ? "sugerido hoje" : `${x.exercicios.length} ${x.exercicios.length === 1 ? "exercício" : "exercícios"}`}
              </span>
            </button>
          );
        })}
      </div>

      <button type="button" onClick={() => setHorario(true)} className="flex w-full items-center gap-2 text-left text-[12.5px] text-gray-400" data-testid="horario-treino">
        <AlarmClock className="h-4 w-4 text-rc-blue" />
        {d.horario?.hora ? <>Treino às <b className="text-white">{d.horario.hora}</b> · {diasTexto(d.horario.dias)} <span className="text-rc-blueLight underline">alterar</span></>
          : <span className="text-rc-blueLight underline">Que horas você treina? (lembrete e linha do dia)</span>}
      </button>

      {d.deload && (
        <p className="rc-card flex gap-2 border-l-2 border-rc-amber p-3 text-[13px] text-gray-200" data-testid="aviso-deload">
          <BatteryMedium className="mt-0.5 h-4 w-4 shrink-0 text-rc-amber" />
          <span>Semana de <b>deload</b> até {fmtData(d.deload.ate)}: use cerca de <b>{d.deload.percentual}%</b> da carga (já preenchido). {d.deload.observacao || "Foco em técnica e recuperação."}</span>
        </p>
      )}
      {d.observacoes && <p className="rc-card p-3 text-[13px] text-gray-300">{d.observacoes}</p>}

      <ul className="space-y-2">
        {dia.exercicios.map((e, i) => (
          <Exercicio key={e.id} e={e} n={i + 1} ficha={d} dia={dia} aberto={aberto === e.id} onAbrir={() => setAberto(aberto === e.id ? null : e.id)}
            deload={d.deload} videos={(d.videos || []).filter((v) => v.exercicio_nome === e.nome)} onVideoEnviado={carregar}
            onVideo={(alt) => setVideo(alt || e)} onDescanso={iniciarDescanso} onSalvo={(series) => setD((cur) => ({
              ...cur, dias: cur.dias.map((x) => (x.id !== dia.id ? x : { ...x, exercicios: x.exercicios.map((y) => (y.id === e.id ? { ...y, hoje: series.length ? { series } : null } : y)) })),
            }))} />
        ))}
      </ul>

      {(d.aerobico || d.aerobico_pdf) && (
        <section className="rc-card p-4" data-testid="aerobico">
          <Eyebrow>Aeróbico</Eyebrow>
          {d.aerobico && <p className="mt-1 whitespace-pre-line text-[14px] text-gray-200">{d.aerobico}</p>}
          {d.aerobico_pdf && <a href={urlArquivo(d.aerobico_pdf)} target="_blank" rel="noopener noreferrer" className="rc-btn-secondary mt-2 h-10"><FileText className="h-4 w-4" /> Abrir PDF do aeróbico</a>}
        </section>
      )}

      <button type="button" onClick={() => setConcluir(true)} disabled={feitoHoje} className="rc-btn-primary h-12 w-full" data-testid="concluir-treino">
        {feitoHoje ? <><Check className="h-4 w-4" /> Treino de hoje concluído</> : <><Check className="h-4 w-4" /> Concluir {dia.nome}{marcados ? ` · ${marcados} de ${dia.exercicios.length}` : ""}</>}
      </button>

      {descanso && <Descanso estado={descanso} setEstado={setDescanso} />}
      {video && <VideoExercicio e={video} onFechar={() => setVideo(null)} />}
      {concluir && <Concluir ficha={d} dia={dia} marcados={marcados} onFechar={() => setConcluir(false)} onFeito={() => { setConcluir(false); carregar(); }} />}
      {historico && <Historico onFechar={() => setHistorico(false)} />}
      {horario && <HorarioTreino atual={d.horario} onFechar={() => setHorario(false)} onSalvo={(hz) => { setHorario(false); setD((c) => ({ ...c, horario: hz })); }} />}
    </div>
  );
}

function Exercicio({ e, n, ficha, dia, aberto, onAbrir, onVideo, onDescanso, onSalvo, deload, videos, onVideoEnviado }) {
  const base = () => {
    const salvas = e.hoje?.series || [];
    const ref = e.anterior?.series || [];
    const carga = e.sugestao?.sugerida ?? (ref[0]?.carga || cargaPrescrita(e.carga));
    // deload: a carga de referência vezes o percentual, arredondada para 0,5 kg
    const reduz = (c) => (deload && c !== "" && c != null ? Math.round((Number(c) * deload.percentual) / 50) / 2 : c);
    const br = (v) => (v === "" || v == null ? "" : String(v).replace(".", ","));
    return Array.from({ length: Math.max(e.series || 1, salvas.length) }, (_, i) => ({
      carga: br(salvas[i]?.carga ?? reduz(ref[i]?.carga ?? carga)), reps: salvas[i]?.reps ?? "", feita: !!salvas[i],
    }));
  };
  const [substituto, setSubstituto] = useState(e.hoje?.substituiu ? e.hoje.exercicio_nome : null);
  const [trocar, setTrocar] = useState(false);
  const [enviandoVideo, setEnviandoVideo] = useState(false);
  const arqVideo = useRef(null);
  const alt = substituto ? (e.alternativas || []).find((x) => x.nome === substituto) : null;
  const [linhas, setLinhas] = useState(base);
  const [dif, setDif] = useState(e.hoje?.dificuldade ?? null);
  const [salvando, setSalvando] = useState(false);
  const recordeAvisado = useRef(null);
  const feitas = linhas.filter((l) => l.feita).length;
  const temVideo = e.video_arquivo || e.video_url;

  const salvar = async (novas, novaDif = dif, subst = substituto) => {
    setSalvando(true);
    try {
      const series = novas.filter((l) => l.feita).map((l) => ({ carga: Number(String(l.carga).replace(",", ".")) || 0, reps: Number(l.reps) || 0 }));
      const { data } = await api.put("/patient/treino/series", { ficha_id: ficha.id, dia_id: dia.id, exercicio_id: e.id, series, dificuldade: novaDif, substituto: subst });
      if (data.recorde && data.recorde.carga !== recordeAvisado.current) {
        recordeAvisado.current = data.recorde.carga;
        toast.success(`🏆 Recorde no ${data.recorde.exercicio}: ${fmtKg(data.recorde.carga)} (antes ${fmtKg(data.recorde.anterior)})`, { duration: 6000 });
      }
      onSalvo(series);
    } catch (err) { toast.error(formatApiError(err.response?.data?.detail)); } finally { setSalvando(false); }
  };
  const alterar = (i, campo, v) => setLinhas((cur) => cur.map((l, j) => (j === i ? { ...l, [campo]: v } : l)));
  const escolherTroca = (nome) => {
    setSubstituto(nome);
    setTrocar(false);
    if (linhas.some((l) => l.feita)) salvar(linhas, dif, nome);
    toast.success(nome ? `Hoje você faz ${nome} no lugar.` : `Voltou para ${e.nome}.`);
  };
  const enviarVideo = async (file) => {
    if (!file) return;
    if (file.size > 60 * 1024 * 1024) { toast.error("Vídeo grande demais (máximo 60 MB). Grave só uma série."); return; }
    const fd = new FormData();
    fd.append("file", file);
    fd.append("exercicio", e.nome);
    setEnviandoVideo(true);
    try { await api.post("/patient/treino/videos", fd); toast.success("Vídeo enviado! O Rogério comenta por aqui."); onVideoEnviado?.(); }
    catch (err) { toast.error(formatApiError(err.response?.data?.detail)); } finally { setEnviandoVideo(false); }
  };
  const marcar = (i) => {
    const l = linhas[i];
    if (!l.feita && !l.reps) { toast.info("Coloque quantas repetições você fez."); return; }
    const novas = linhas.map((x, j) => (j === i ? { ...x, feita: !x.feita } : x));
    setLinhas(novas);
    salvar(novas);
    if (!l.feita && i < linhas.length - 1) onDescanso(e.descanso_s || 90);
  };

  return (
    <li className="rc-card" data-testid={`exercicio-${n}`}>
      <button type="button" onClick={onAbrir} className="flex w-full items-start gap-3 p-4 text-left" aria-expanded={aberto}>
        <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center text-[12px] font-bold tabular ${feitas && feitas >= linhas.length ? "bg-rc-blue text-black" : "bg-white/[0.06] text-gray-300"}`}>
          {feitas && feitas >= linhas.length ? <Check className="h-3.5 w-3.5" /> : n}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-white">{substituto || e.nome}</span>
          {substituto && <span className="block text-[12px] text-rc-amber">no lugar de {e.nome}</span>}
          <span className="mt-0.5 block text-[13px] text-gray-400 tabular">
            {e.series} × {e.reps}{e.carga ? ` · ${e.carga}${/kg/i.test(e.carga) ? "" : " kg"}` : ""} · descanso {fmtDescanso(e.descanso_s)}
            {e.metodo ? ` · ${e.metodo}` : ""}
          </span>
          {feitas > 0 && <span className="mt-0.5 block text-[12px] text-rc-blueLight">{feitas} de {linhas.length} séries feitas</span>}
        </span>
        <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-gray-500 transition-transform ${aberto ? "rotate-180" : ""}`} />
      </button>
      {aberto && (
        <div className="border-t border-[#1A1F26] px-4 pb-4 pt-3">
          {e.observacao && <p className="mb-2 text-[13px] text-gray-300">{e.observacao}</p>}
          {e.instrucoes && <p className="mb-2 text-[12.5px] text-gray-400">{e.instrucoes}</p>}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {(alt ? alt.video_arquivo || alt.video_url : temVideo) && <button type="button" onClick={() => onVideo(alt)} className="rc-btn-secondary h-9 text-[12.5px]" data-testid="ver-video"><PlayCircle className="h-4 w-4" /> Ver execução</button>}
            {(e.alternativas || []).length > 0 && <button type="button" onClick={() => setTrocar(true)} className="rc-btn-ghost h-9 text-[12.5px]" data-testid="trocar-exercicio"><ArrowLeftRight className="h-4 w-4" /> {substituto ? "Trocado" : "Aparelho ocupado?"}</button>}
            {e.anterior && <span className="text-[12px] text-gray-400">Última vez ({fmtData(e.anterior.data)}): {e.anterior.series.map((s) => `${fmtKg(s.carga)} × ${s.reps}`).join(" · ")}</span>}
          </div>
          {e.sugestao && (
            <p className="mb-3 border-l-2 border-rc-blue bg-rc-blue/10 px-3 py-2 text-[12.5px] text-gray-200" data-testid="sugestao-carga">
              <TrendingUp className="-mt-0.5 mr-1 inline h-3.5 w-3.5 text-rc-blue" />Pode subir para <b>{fmtKg(e.sugestao.sugerida)}</b> ({e.sugestao.motivo}).
            </p>
          )}
          <div className="grid grid-cols-[2rem_1fr_1fr_3rem] items-center gap-2 text-[11px] uppercase tracking-[0.1em] text-gray-500">
            <span>Série</span><span>Carga (kg)</span><span>Reps</span><span className="text-center">Feita</span>
          </div>
          <ul className="mt-1 space-y-1.5">
            {linhas.map((l, i) => (
              <li key={i} className="grid grid-cols-[2rem_1fr_1fr_3rem] items-center gap-2">
                <span className="text-[13px] tabular text-gray-400">{i + 1}</span>
                <input inputMode="decimal" className="rc-input h-11 tabular" value={l.carga} onChange={(ev) => alterar(i, "carga", ev.target.value.replace(/[^\d.,]/g, ""))}
                  aria-label={`Carga da série ${i + 1}`} disabled={l.feita} />
                <input inputMode="numeric" className="rc-input h-11 tabular" value={l.reps} placeholder={String(e.reps || "").split(/\D/)[0] || ""}
                  onChange={(ev) => alterar(i, "reps", ev.target.value.replace(/\D/g, "").slice(0, 3))} aria-label={`Repetições da série ${i + 1}`} disabled={l.feita} />
                <button type="button" onClick={() => marcar(i)} disabled={salvando} aria-pressed={l.feita} aria-label={l.feita ? `Desmarcar série ${i + 1}` : `Marcar série ${i + 1} como feita`}
                  className={`flex h-11 items-center justify-center border ${l.feita ? "border-rc-blue bg-rc-blue text-black" : "border-[#2B3440] text-gray-400"}`} data-testid={`serie-${i + 1}`}>
                  <Check className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-2">
            <button type="button" className="rc-btn-ghost h-9 text-[12.5px]" onClick={() => setLinhas((cur) => [...cur, { carga: cur[cur.length - 1]?.carga ?? "", reps: "", feita: false }])}>+ série</button>
            <input ref={arqVideo} type="file" accept="video/*" className="hidden" onChange={(ev) => { enviarVideo(ev.target.files?.[0]); ev.target.value = ""; }} />
            <button type="button" className="rc-btn-ghost ml-auto h-9 text-[12.5px]" onClick={() => arqVideo.current?.click()} disabled={enviandoVideo} data-testid="enviar-video-execucao">
              {enviandoVideo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Video className="h-4 w-4" />} Mandar vídeo da execução</button>
          </div>
          {videos?.length > 0 && (
            <ul className="mt-3 space-y-2" data-testid="videos-execucao">
              {videos.map((v) => (
                <li key={v.id} className="border border-[#1A1F26] p-2.5 text-[12.5px]">
                  <div className="flex items-center justify-between gap-2 text-gray-400"><span><Video className="-mt-0.5 mr-1 inline h-3.5 w-3.5" />Seu vídeo · {new Date(v.enviado_em).toLocaleDateString("pt-BR")}</span>
                    <a href={urlArquivo(v.video)} target="_blank" rel="noopener noreferrer" className="text-rc-blueLight underline">ver</a></div>
                  {v.resposta ? <p className="mt-1 text-[13px] text-gray-100"><MessageSquare className="-mt-0.5 mr-1 inline h-3.5 w-3.5 text-rc-blue" /><b>Rogério:</b> {v.resposta}</p>
                    : <p className="mt-1 text-gray-500">Aguardando o comentário do Rogério.</p>}
                </li>
              ))}
            </ul>
          )}
          {feitas > 0 && (
            <div className="mt-3">
              <div className="text-[12px] text-gray-400">Como foi?</div>
              <div className="mt-1 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Dificuldade">
                {DIFICULDADE.map(([v, rot]) => (
                  <button key={v} type="button" role="radio" aria-checked={dif === v} onClick={() => { setDif(v); salvar(linhas, v); }}
                    className={`min-h-9 border px-2.5 text-[12.5px] ${dif === v ? "border-rc-blue bg-rc-blue/15 text-white" : "border-white/[0.1] text-gray-400"}`}>{rot}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {trocar && (
        <Folha titulo="Trocar exercício hoje" onFechar={() => setTrocar(false)} testid="folha-trocar">
          <p className="text-[13px] text-gray-400">{e.alternativas_aprovadas ? "Opções que o Rogério liberou para este exercício." : "Exercícios do mesmo grupo. Prefira o mais parecido."} Vale só para hoje.</p>
          <ul className="mt-2 divide-y divide-[#1A1F26]">
            {e.alternativas.map((x) => (
              <li key={x.nome}><button type="button" onClick={() => escolherTroca(x.nome)} className={`flex min-h-12 w-full items-center justify-between gap-2 text-left text-[14px] ${substituto === x.nome ? "text-rc-blue" : "text-gray-100"}`}>
                {x.nome}{substituto === x.nome && <Check className="h-4 w-4" />}</button></li>
            ))}
          </ul>
          {substituto && <button type="button" onClick={() => escolherTroca(null)} className="mt-2 text-[13px] text-gray-400 underline">voltar para {e.nome}</button>}
        </Folha>
      )}
    </li>
  );
}

function Descanso({ estado, setEstado }) {
  const avisou = useRef(false);
  useEffect(() => {
    avisou.current = false;
  }, [estado.fim]);
  useEffect(() => {
    if (estado.pausado) return undefined;
    const t = setInterval(() => {
      const resta = Math.max(0, Math.round((estado.fim - Date.now()) / 1000));
      setEstado((cur) => (cur ? { ...cur, resta } : cur));
      if (resta === 0 && !avisou.current) {
        avisou.current = true;
        avisoFimDescanso();
        setTimeout(() => setEstado(null), 1500);
      }
    }, 250);
    return () => clearInterval(t);
  }, [estado.fim, estado.pausado, setEstado]);
  const pct = estado.total ? (estado.resta / estado.total) * 100 : 0;
  const pausar = () => setEstado((c) => (c.pausado ? { ...c, pausado: false, fim: Date.now() + c.resta * 1000 } : { ...c, pausado: true }));
  const somar = (s) => setEstado((c) => ({ ...c, total: c.total + s, resta: c.resta + s, fim: c.fim + s * 1000 }));
  // portal: dentro do container animado (transform) o position: fixed não fica preso à tela
  return createPortal(
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 border-t border-rc-blue/40 bg-black/95 backdrop-blur-xl sm:bottom-0" role="timer" aria-live="polite" data-testid="descanso">
      <div className="h-1 bg-white/[0.06]"><div className="h-full bg-rc-blue transition-[width] duration-200" style={{ width: `${pct}%` }} /></div>
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-2.5">
        <span className="text-[12px] uppercase tracking-[0.12em] text-gray-400">Descanso</span>
        <span className="flex-1 text-[24px] font-semibold tabular text-white">{estado.resta === 0 ? "Bora!" : fmtDescanso(estado.resta)}</span>
        <button type="button" onClick={() => somar(15)} className="rc-btn-ghost h-10 text-[12.5px]">+15 s</button>
        <button type="button" onClick={pausar} className="rc-btn-ghost h-10 w-10 p-0" aria-label={estado.pausado ? "Continuar" : "Pausar"}>{estado.pausado ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}</button>
        <button type="button" onClick={() => setEstado(null)} className="rc-btn-ghost h-10 w-10 p-0" aria-label="Pular descanso"><SkipForward className="h-4 w-4" /></button>
      </div>
    </div>,
    document.body,
  );
}

export function VideoExercicio({ e, onFechar }) {
  const arquivo = urlArquivo(e.video_arquivo);
  const yt = !arquivo && /youtube\.com\/embed\//.test(e.video_url || "");
  return (
    <Folha titulo={e.nome} onFechar={onFechar} testid="video-exercicio">
      <div className="aspect-video w-full bg-black">
        {arquivo ? <video src={arquivo} controls playsInline autoPlay className="h-full w-full" />
          : yt ? <iframe title={e.nome} src={`${e.video_url}?rel=0&playsinline=1`} className="h-full w-full" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen />
            : <a href={e.video_url} target="_blank" rel="noopener noreferrer" className="flex h-full items-center justify-center text-rc-blueLight underline">Abrir vídeo</a>}
      </div>
      {e.instrucoes && <p className="mt-3 text-[13px] text-gray-300">{e.instrucoes}</p>}
    </Folha>
  );
}

function Notas({ rotulo, valor, onChange }) {
  return (
    <div>
      <div className="text-[13px] text-gray-300">{rotulo}</div>
      <div className="mt-1 grid grid-cols-10 gap-1" role="radiogroup" aria-label={rotulo}>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((v) => (
          <button key={v} type="button" role="radio" aria-checked={valor === v} onClick={() => onChange(v)}
            className={`h-10 border text-[13px] tabular ${valor === v ? "border-rc-blue bg-rc-blue text-black" : "border-[#1A1F26] text-gray-300"}`}>{v}</button>
        ))}
      </div>
    </div>
  );
}

function Concluir({ ficha, dia, marcados, onFechar, onFeito }) {
  const [esforco, setEsforco] = useState(null);
  const [recuperacao, setRecuperacao] = useState(null);
  const [obs, setObs] = useState("");
  const [enviando, setEnviando] = useState(false);
  const enviar = async () => {
    setEnviando(true);
    try {
      const { data } = await api.post("/patient/treino/concluir", { ficha_id: ficha.id, dia_id: dia.id, esforco, recuperacao, observacao: obs || null });
      toast.success(data.volume_kg ? `Treino concluído! Volume de ${Math.round(data.volume_kg).toLocaleString("pt-BR")} kg.` : "Treino concluído!");
      onFeito();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setEnviando(false); }
  };
  return (
    <Folha titulo={`Concluir ${dia.nome}`} onFechar={onFechar} testid="folha-concluir">
      {marcados < dia.exercicios.length && <p className="mb-3 text-[13px] text-rc-amber">{marcados} de {dia.exercicios.length} exercícios com séries marcadas. Pode concluir assim mesmo.</p>}
      <div className="space-y-4">
        <Notas rotulo="Esforço do treino (1 leve · 10 máximo)" valor={esforco} onChange={setEsforco} />
        <Notas rotulo="Como você estava recuperado? (1 cansado · 10 ótimo)" valor={recuperacao} onChange={setRecuperacao} />
        <label className="block"><span className="text-[13px] text-gray-300">Algo para o Rogério saber? (opcional)</span>
          <textarea className="rc-input mt-1 min-h-[72px]" value={obs} onChange={(e) => setObs(e.target.value)} maxLength={1000} /></label>
      </div>
      <button type="button" onClick={enviar} disabled={enviando} className="rc-btn-primary mt-4 h-12 w-full" data-testid="confirmar-concluir">
        {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Concluir treino
      </button>
    </Folha>
  );
}

function Historico({ onFechar }) {
  const [h, setH] = useState(null);
  useEffect(() => { api.get("/patient/treino/historico").then((r) => setH(r.data)).catch(() => setH({ sessoes: [], evolucao: [] })); }, []);
  return (
    <Folha titulo="Meu histórico de treino" onFechar={onFechar} testid="historico-treino">
      {!h ? <div className="py-6 text-center text-gray-400"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Carregando…</div> : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div className="border border-[#1A1F26] p-3"><Eyebrow>Esta semana</Eyebrow><div className="mt-1 text-[22px] font-semibold tabular text-white">{h.semana}</div></div>
            <div className="border border-[#1A1F26] p-3"><Eyebrow>Últimos 30 dias</Eyebrow><div className="mt-1 text-[22px] font-semibold tabular text-white">{h.ultimos_30}</div></div>
          </div>
          {h.recordes?.length > 0 && (
            <>
              <Eyebrow className="mt-4">Recordes</Eyebrow>
              <ul className="mt-1 divide-y divide-[#1A1F26]">
                {h.recordes.slice(0, 8).map((x) => (
                  <li key={`${x.exercicio_chave}-${x.data}`} className="flex items-center gap-2 py-2 text-[13.5px]">
                    <Trophy className="h-4 w-4 shrink-0 text-rc-amber" /><span className="min-w-0 flex-1 truncate text-gray-100">{x.exercicio_nome}</span>
                    <span className="shrink-0 tabular text-gray-400"><span className="text-gray-500">{fmtData(x.data)}</span> · <b className="text-white">{fmtKg(x.carga)}</b></span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {h.evolucao.length > 0 && (
            <>
              <Eyebrow className="mt-4">Evolução de carga</Eyebrow>
              <ul className="mt-1 divide-y divide-[#1A1F26]">
                {h.evolucao.slice(0, 12).map((e) => {
                  const dif = e.atual - e.inicio;
                  return (
                    <li key={e.nome} className="flex items-center justify-between gap-3 py-2 text-[13.5px]">
                      <span className="min-w-0 truncate text-gray-100">{e.nome}</span>
                      <span className="shrink-0 tabular text-gray-400">{fmtKg(e.inicio)} → <b className="text-white">{fmtKg(e.atual)}</b>
                        {dif !== 0 && <span className={dif > 0 ? "ml-1 text-[#3DDC84]" : "ml-1 text-rc-coral"}>{dif > 0 ? "+" : "−"}{fmtKg(Math.abs(dif))}</span>}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <Eyebrow className="mt-4">Treinos concluídos</Eyebrow>
          {!h.sessoes.length ? <p className="mt-1 text-[13px] text-gray-500">Nenhum treino concluído ainda.</p> : (
            <ul className="mt-1 divide-y divide-[#1A1F26]">
              {h.sessoes.slice(0, 30).map((s) => (
                <li key={s.id || `${s.data}-${s.dia_id}`} className="flex items-center justify-between gap-3 py-2 text-[13.5px]">
                  <span className="min-w-0 truncate text-gray-100"><span className="tabular text-gray-500">{fmtData(s.data)}</span> · {s.dia_nome}</span>
                  <span className="shrink-0 text-[12.5px] tabular text-gray-400">{s.volume_kg ? `${Math.round(s.volume_kg).toLocaleString("pt-BR")} kg` : ""}{s.esforco ? ` · esforço ${s.esforco}` : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Folha>
  );
}

const SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
function diasTexto(dias) {
  const ds = [...(dias || [])].sort();
  if (ds.length === 7) return "todos os dias";
  if (ds.join() === "0,1,2,3,4") return "seg a sex";
  return ds.map((x) => SEMANA[x]).join(", ") || "nenhum dia";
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
