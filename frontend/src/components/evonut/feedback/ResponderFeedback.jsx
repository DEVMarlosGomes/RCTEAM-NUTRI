import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Loader2, Mic, Send, Sparkles, Square, Trash2, Utensils, X } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/evo-api";
import { POSES_FOTO } from "@/lib/fotos";

const ader = (v) => (v == null ? "—" : v === 40 ? "< 50%" : `${v}%`);
const pesoTxt = (v) => (v == null ? "—" : `${String(v).replace(".", ",")} kg`);

/**
 * Responder feedback (cli0 parte 2 · item 3): esta semana × anteriores, o que atrapalhou, refeição difícil, recado e fotos;
 * "Seu retorno" com rascunho do Dr. Donatto (só nutrição) e do Belmiro (treino, Gold e Treino), áudio, Ajustar plano e
 * Enviar retorno (o aluno recebe a notificação no app).
 */
export default function ResponderFeedback({ fid, onFechar }) {
  const [f, setF] = useState(null);
  const [texto, setTexto] = useState("");
  const [gerando, setGerando] = useState(null);
  const [rascunhoDe, setRascunhoDe] = useState(null);
  const [audio, setAudio] = useState(null);
  const [gravando, setGravando] = useState(false);
  const [seg, setSeg] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const rec = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    api.get(`/feedbacks/${fid}`).then((r) => { setF(r.data); setTexto(r.data.retorno?.texto || ""); }).catch((e) => { toast.error(formatApiError(e.response?.data?.detail)); onFechar(); });
    return () => { clearInterval(timer.current); rec.current?.stream?.getTracks().forEach((t) => t.stop()); };
  }, [fid]); // eslint-disable-line react-hooks/exhaustive-deps

  const rascunho = async (agente) => {
    setGerando(agente);
    try {
      const { data } = await api.post(`/feedbacks/${fid}/rascunho`, { agente });
      setTexto((t) => (agente === "belmiro" && t.trim() ? `${t.trim()}\n\nTreino: ${data.texto}` : data.texto));
      setRascunhoDe(agente);
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setGerando(null); }
  };
  const gravar = async () => {
    if (gravando) { rec.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const partes = [];
      mr.ondataavailable = (e) => e.data.size && partes.push(e.data);
      mr.onstop = () => {
        clearInterval(timer.current);
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(partes, { type: mr.mimeType || "audio/webm" });
        const leitor = new FileReader();
        leitor.onload = () => setAudio(leitor.result);
        leitor.readAsDataURL(blob);
        setGravando(false);
      };
      rec.current = mr;
      mr.start();
      setSeg(0); setGravando(true);
      timer.current = setInterval(() => setSeg((s) => { if (s >= 299) mr.stop(); return s + 1; }), 1000);
    } catch { toast.error("Não foi possível usar o microfone."); }
  };
  const enviar = async () => {
    setEnviando(true);
    try {
      const { data } = await api.post(`/feedbacks/${fid}/retorno`, { texto, audio, audio_segundos: audio ? seg : null });
      toast.success(`✓ Retorno enviado · ${data.nome} recebe a notificação no app.`);
      onFechar();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setEnviando(false); }
  };

  const semanas = f ? [...(f.anteriores || []), { semana: f.semana, aderencia: f.aderencia, treinos: f.treinos, meta_treinos: f.meta_treinos, peso: f.peso, atual: true }] : [];
  const treino = f && (f.paciente?.modulos ? f.paciente.modulos.includes("treino") : ["gold", "treino"].includes(f.paciente?.servico));
  const fotos = f ? POSES_FOTO.filter(([k]) => f.fotos?.[k]) : [];

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4" role="dialog" aria-label="Responder feedback">
      <div className="rc-card max-h-[94dvh] w-full max-w-2xl overflow-y-auto p-5 sm:p-6" data-testid="responder-feedback">
        <div className="flex items-start justify-between gap-3">
          <h2 className="rc-h3">{f ? `${f.paciente.nome} · semana ${f.semana}` : "Feedback"}</h2>
          <button type="button" onClick={onFechar} className="rc-btn-ghost p-2" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        {!f ? <div className="py-10 text-center text-gray-400"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Carregando…</div> : (
          <>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-[12.5px] sm:text-[13px]" data-testid="semanas-comparadas">
                <thead><tr className="text-left text-[10.5px] uppercase tracking-[0.12em] text-gray-500"><th className="py-1.5 font-medium"><span className="hidden sm:inline">Esta semana × anteriores</span><span className="sm:hidden">Semanas</span></th>
                  {semanas.map((s) => <th key={s.semana} className={`py-1.5 text-right font-medium ${s.atual ? "text-white" : ""}`}>Sem {s.semana}</th>)}</tr></thead>
                <tbody>
                  {[["Aderência", (s) => ader(s.aderencia)], ["Treinos", (s) => (s.treinos == null ? "—" : `${s.treinos} de ${s.meta_treinos}`)], ["Peso", (s) => pesoTxt(s.peso)]].map(([r, fn]) => (
                    <tr key={r} className="border-t border-[#1A1F26]"><td className="py-1.5 text-gray-400">{r}</td>
                      {semanas.map((s) => <td key={s.semana} className={`py-1.5 text-right tabular ${s.atual ? "font-semibold text-white" : "text-gray-300"}`}>{fn(s)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="mt-3 grid gap-x-4 gap-y-2 text-[13px] sm:grid-cols-2">
              <div><dt className="rc-label">Atrapalhou</dt><dd className="text-gray-200">{[...(f.atrapalhou || []), ...(f.treino_atrapalhou || []).map((x) => `treino: ${x.toLowerCase()}`)].join(", ") || "—"}</dd></div>
              <div><dt className="rc-label">Refeição difícil</dt><dd className="text-gray-200">{(f.refeicao_dificil || []).join(", ") || "—"}</dd></div>
              <div><dt className="rc-label">Fome · sono · energia · intestino</dt><dd className="tabular text-gray-200">{[f.fome, f.sono, f.energia, f.intestino].map((v) => v ?? "—").join(" · ")}</dd></div>
              <div><dt className="rc-label">Água</dt><dd className="text-gray-200">{f.agua || "—"}{f.aderencia_app != null ? ` · marcou ${f.aderencia_app}% no app` : ""}</dd></div>
              {(f.treino_cargas || f.treino_dor) && (
                <div className="sm:col-span-2" data-testid="respostas-treino"><dt className="rc-label">Treino (relatório do app de treino)</dt>
                  <dd className="text-gray-200">{[f.treino_cargas && `cargas ${f.treino_cargas.toLowerCase()}`, f.treino_intens && `intensidade ${f.treino_intens}/5`,
                    f.treino_recup && `recuperação ${f.treino_recup}/5`, f.treino_cardio != null && `aeróbio ${f.treino_cardio}`].filter(Boolean).join(" · ")}
                    {f.treino_dor === "Sim" && <span className="block text-rc-coral">Dor: {(f.treino_onde || []).join(", ").toLowerCase()}{f.treino_sentiu ? ` · “${f.treino_sentiu}”` : ""}</span>}
                    {f.treino_txt && <span className="block text-gray-300">“{f.treino_txt}”</span>}</dd></div>
              )}
              {f.recado && <div className="sm:col-span-2"><dt className="rc-label">Recado</dt><dd className="text-gray-100">“{f.recado}”</dd></div>}
            </dl>
            {fotos.length > 0 && (
              <div className="mt-3 grid grid-cols-4 gap-1.5">{fotos.map(([k, r]) => <figure key={k}><img src={f.fotos[k]} alt={r} className="aspect-[3/4] w-full object-cover" /><figcaption className="text-[10.5px] text-gray-500">{r}</figcaption></figure>)}</div>
            )}

            <div className="mt-4 border-t border-[#1A1F26] pt-4">
              <div className="rc-label">Seu retorno</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button type="button" onClick={() => rascunho("donatto")} disabled={!!gerando} className="rc-btn-lista h-9 text-[12.5px]" data-testid="rascunho-donatto">
                  {gerando === "donatto" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Dr. Donatto · nutrição</button>
                {treino && <button type="button" onClick={() => rascunho("belmiro")} disabled={!!gerando} className="rc-btn-lista h-9 text-[12.5px]" data-testid="rascunho-belmiro">
                  {gerando === "belmiro" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Belmiro · treino</button>}
                <button type="button" onClick={gravar} className={`h-9 border px-3 text-[12.5px] ${gravando ? "border-rc-coral text-rc-coral" : "border-[#2B3440] text-gray-200"}`} data-testid="gravar-audio">
                  {gravando ? <><Square className="-mt-0.5 mr-1 inline h-3.5 w-3.5" />Parar {Math.floor(seg / 60)}:{String(seg % 60).padStart(2, "0")}</> : <><Mic className="-mt-0.5 mr-1 inline h-3.5 w-3.5" />Gravar áudio</>}</button>
                <Link to={`/pacientes/${f.paciente.id}?aba=plano`} className="flex h-9 items-center border border-[#2B3440] px-3 text-[12.5px] text-gray-200"><Utensils className="mr-1 h-3.5 w-3.5" />Ajustar plano</Link>
              </div>
              {rascunhoDe && <p className="mt-2 text-[12px] text-rc-amber">Rascunho do {rascunhoDe === "donatto" ? "Dr. Donatto (só nutrição)" : "Belmiro (só treino)"} · você revisa antes de enviar.</p>}
              <textarea className="rc-input mt-2 min-h-[120px]" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva o retorno para o aluno" data-testid="texto-retorno" />
              {audio && (
                <div className="mt-2 flex items-center gap-2"><audio src={audio} controls className="h-10 flex-1" /><button type="button" onClick={() => setAudio(null)} className="rc-btn-ghost p-2" aria-label="Apagar áudio"><Trash2 className="h-4 w-4" /></button></div>
              )}
              <div className="mt-3 flex justify-end gap-2">
                <button type="button" onClick={onFechar} className="rc-btn-ghost h-10">Fechar</button>
                <button type="button" onClick={enviar} disabled={enviando || gravando || (!texto.trim() && !audio)} className="rc-btn-primary h-10" data-testid="enviar-retorno">
                  {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {f.status === "respondido" ? "Reenviar retorno" : "Enviar retorno"}</button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
