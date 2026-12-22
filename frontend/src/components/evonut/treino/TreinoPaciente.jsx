import React, { useCallback, useEffect, useState } from "react";
import { Check, Dumbbell, ExternalLink, KeyRound, Loader2, Send, Video, X } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/evo-api";
import { fmtData, urlArquivo } from "@/lib/treino";

/**
 * Ficha › Treino: o treino é montado no app de treino do Rogério (public/treino-app, protótipo aprovado por ele).
 * Aqui ficam o acesso (liberar o treino no app do aluno), o login do aluno e o atalho para a ficha dele no app de treino.
 */
export default function TreinoPaciente({ d, reload }) {
  const p = d.patient;
  const [dados, setDados] = useState(null);
  const [ligando, setLigando] = useState(false);
  const carregar = () => api.get(`/patients/${p.id}/treino`).then((r) => setDados(r.data)).catch((e) => toast.error(formatApiError(e.response?.data?.detail)));
  useEffect(() => { carregar(); }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const ligarTreino = async () => {
    setLigando(true);
    try { await api.put(`/patients/${p.id}/acessos`, { dieta: !!dados.acesso_dieta, treino: true }); toast.success("Treino liberado no app."); carregar(); reload?.(); }
    catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setLigando(false); }
  };
  if (!dados) return <div className="rc-card flex items-center justify-center gap-2 p-10 text-gray-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>;
  return (
    <div className="space-y-4" data-testid="aba-treino-paciente">
      <section className="rc-card p-5 sm:p-6" data-testid="abrir-app-treino">
        <div className="flex flex-wrap items-start gap-4">
          <Dumbbell className="mt-1 h-6 w-6 shrink-0 text-rc-blue" />
          <div className="min-w-0 flex-1">
            <h2 className="rc-h3">App de treino</h2>
            <p className="mt-1 text-[13.5px] text-gray-400">Rotina, montagem automática, fases, aeróbio, relatórios e cargas deste aluno ficam no app de treino.
              {dados.acesso_treino ? " O que você salvar lá o aluno já vê no app dele." : ""}</p>
          </div>
          {dados.acesso_treino ? (
            <a href={`/treino-app/index.html?ficha=p${p.id}#alunos`} className="rc-btn-primary h-11" data-testid="abrir-ficha-app"><ExternalLink className="h-4 w-4" /> Abrir a ficha no app de treino</a>
          ) : (
            <button type="button" onClick={ligarTreino} disabled={ligando} className="rc-btn-primary h-11" data-testid="ligar-treino">
              {ligando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Liberar treino</button>
          )}
        </div>
        {!dados.acesso_treino && <p className="mt-3 border-l-2 border-rc-amber pl-3 text-[13px] text-gray-300" data-testid="treino-desligado">O treino está desligado para este cliente. Libere para ele aparecer no app de treino e ver a aba Treino no app dele.</p>}
      </section>
      <AcessoApp pid={p.id} temConta={dados.tem_conta} email={dados.email} onCriado={carregar} />
      <VideosParaCorrigir pid={p.id} />
      <HistoricoFitmaster pid={p.id} />
    </div>
  );
}

/** Correção de execução: vídeos que o aluno mandou (pendentes primeiro) com resposta que vira aviso no app. */
function VideosParaCorrigir({ pid }) {
  const [lista, setLista] = useState(null);
  const [textos, setTextos] = useState({});
  const [enviando, setEnviando] = useState(null);
  const carregar = useCallback(() => { api.get(`/patients/${pid}/treino/videos`).then((r) => setLista(r.data || [])).catch(() => setLista([])); }, [pid]);
  useEffect(() => { carregar(); }, [carregar]);
  if (!lista?.length) return null;
  const ordenados = [...lista].sort((a, b) => (!!a.resposta - !!b.resposta) || String(b.enviado_em).localeCompare(String(a.enviado_em)));
  const responder = async (v) => {
    setEnviando(v.id);
    try { await api.post(`/patients/${pid}/treino/videos/${v.id}/responder`, { texto: textos[v.id] }); toast.success("Comentário enviado ao aluno."); carregar(); }
    catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setEnviando(null); }
  };
  const pend = lista.filter((v) => !v.resposta).length;
  return (
    <section className="rc-card p-4 sm:p-5" data-testid="videos-para-corrigir">
      <h3 className="rc-h3"><Video className="-mt-1 mr-1.5 inline h-4 w-4 text-rc-blue" />Vídeos de execução{pend ? <span className="ml-2 text-[13px] font-normal text-rc-amber">{pend} para comentar</span> : ""}</h3>
      <ul className="mt-3 grid gap-3 lg:grid-cols-2">
        {ordenados.slice(0, 10).map((v) => (
          <li key={v.id} className="border border-[#1A1F26] p-3">
            <div className="flex items-baseline justify-between gap-2 text-[13px]"><b className="text-white">{v.exercicio_nome}</b>
              <span className="text-gray-500">{new Date(v.enviado_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span></div>
            <video src={urlArquivo(v.video)} controls playsInline preload="metadata" className="mt-2 aspect-video w-full bg-black" />
            {v.comentario && <p className="mt-1 text-[12.5px] text-gray-400">“{v.comentario}”</p>}
            {v.resposta ? <p className="mt-2 text-[13px] text-gray-200"><Check className="-mt-0.5 mr-1 inline h-3.5 w-3.5 text-rc-blue" />{v.resposta}</p> : (
              <div className="mt-2">
                <textarea className="rc-input min-h-[60px]" placeholder="Ex.: desce mais devagar e mantém as escápulas encaixadas." value={textos[v.id] || ""}
                  onChange={(e) => setTextos((t) => ({ ...t, [v.id]: e.target.value }))} />
                <button type="button" onClick={() => responder(v)} disabled={!textos[v.id]?.trim() || enviando === v.id} className="rc-btn-primary mt-2 h-9 text-[12.5px]">
                  {enviando === v.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Enviar comentário</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function AcessoApp({ pid, temConta, email, onCriado }) {
  const [aberto, setAberto] = useState(false);
  const [senha, setSenha] = useState("");
  const [salvando, setSalvando] = useState(false);
  const criar = async () => {
    setSalvando(true);
    try {
      const { data } = await api.post(`/patients/${pid}/acesso-app`, { senha });
      toast.success(data.criado ? `Acesso criado: ${data.email}. Passe a senha ao aluno.` : "Senha do app trocada.");
      setAberto(false); setSenha(""); onCriado();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setSalvando(false); }
  };
  return (
    <div className="rc-card flex flex-wrap items-center gap-3 p-4" data-testid="acesso-app">
      <KeyRound className="h-4 w-4 text-gray-400" />
      <span className="flex-1 text-[13.5px] text-gray-300">
        {temConta ? <>Aluno com login no app{email ? <> · <span className="text-white">{email}</span></> : null}.</> : email ? <>Sem login no app ainda. Crie com o e-mail <span className="text-white">{email}</span>.</> : "Sem e-mail no cadastro: cadastre o e-mail para criar o login do app."}
      </span>
      {email && !aberto && <button type="button" onClick={() => setAberto(true)} className="rc-btn-ghost h-9 text-[12.5px]" data-testid="abrir-acesso-app">{temConta ? "Trocar senha" : "Criar acesso"}</button>}
      {aberto && (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <input type="text" className="rc-input h-10 w-44" placeholder="senha (mín. 6)" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" data-testid="senha-app" />
          <button type="button" onClick={criar} disabled={salvando || senha.length < 6} className="rc-btn-primary h-10">{salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Salvar</button>
          <button type="button" onClick={() => setAberto(false)} className="rc-btn-ghost h-10 w-10 p-0" aria-label="Cancelar"><X className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
}


const ROTULOS_FM = {
  assessment_type: "Tipo", weight: "Peso (kg)", height: "Altura (cm)", body_fat_percentage: "% gordura", muscle_mass: "Massa muscular (kg)", bmi: "IMC",
  chest: "Peito", waist: "Cintura", hip: "Quadril", arm_right: "Braço D", arm_left: "Braço E", thigh_right: "Coxa D", thigh_left: "Coxa E",
  calf_right: "Panturrilha D", calf_left: "Panturrilha E", fold_chest: "Dobra peitoral", fold_abdominal: "Dobra abdominal", fold_thigh: "Dobra coxa",
  fold_triceps: "Dobra tríceps", fold_subscapular: "Dobra subescapular", fold_suprailiac: "Dobra suprailíaca", fold_midaxillary: "Dobra axilar média",
  notes: "Observações", dieta_aderencia: "Dieta (%)", dieta_qualidade: "Dieta", dieta_relato: "Sobre a dieta", treino_aderencia: "Treino (%)",
  treino_realizados: "Treinos feitos", treino_total_planejados: "Treinos planejados", treino_relato: "Sobre o treino", sono_media_horas: "Sono (h)",
  sono_qualidade: "Sono", bem_estar_sentimento: "Bem-estar", dificuldades: "Dificuldades", dificuldades_descricao: "Dificuldades (detalhe)",
  peso_atual: "Peso (kg)", cintura_cm: "Cintura", abdomen_cm: "Abdômen", quadril_cm: "Quadril", general_observations: "Observações",
  measurements: "Medidas", fasting_weight: "Peso em jejum", waist_circumference: "Cintura", abdominal_circumference: "Abdômen",
  hip_circumference: "Quadril", answers: "Respostas", scores: "Notas", sono_relato: "Sobre o sono", bem_estar_relato: "Bem-estar (relato)",
  bem_estar_percepcoes: "Percepções", treino_progressao_carga: "Subiu carga", calorias_semana: "Calorias (semana)", carga_total_semana: "Carga total (semana)",
  repeticoes_semana: "Repetições (semana)",
};
const TIPO_AVALIACAO_FM = { pollock_7: "Pollock 7 dobras", bioimpedance: "Bioimpedância", manual: "Manual" };
const num = (x) => (typeof x === "number" ? String(x).replace(".", ",") : x);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const PULAR_FM = new Set(["created_at", "updated_at", "date", "week_start", "reference_date", "status", "personal_reply", "replied_at"]);
const valorFM = (v, campo) => (campo === "assessment_type" ? TIPO_AVALIACAO_FM[v] || v : Array.isArray(v) ? v.join(", ")
  : typeof v === "object" && v ? Object.entries(v).map(([k, x]) => `${ROTULOS_FM[k] || k}: ${typeof x === "object" && x ? Object.values(x).filter((y) => y != null).map(num).join(" / ") : num(x)}`).join(" · ")
  : typeof v === "boolean" ? (v ? "sim" : "não") : num(v));

/** Histórico do FitMaster (importado na migração, só leitura): avaliações, fotos de evolução, relatos e feedbacks semanais. */
function HistoricoFitmaster({ pid }) {
  const [d, setD] = useState(null);
  const [aberto, setAberto] = useState(false);
  useEffect(() => { api.get(`/patients/${pid}/treino/fitmaster`).then((r) => setD(r.data)).catch(() => {}); }, [pid]);
  if (!d?.total) return null;
  const blocos = [["avaliacoes", "Avaliações físicas"], ["relatos", "Relatos semanais"], ["feedbacks", "Feedbacks semanais"]];
  return (
    <section className="rc-card p-4 sm:p-5" data-testid="historico-fitmaster">
      <button type="button" onClick={() => setAberto((v) => !v)} className="flex w-full items-center justify-between text-left" aria-expanded={aberto}>
        <h3 className="rc-h3">Histórico do FitMaster <span className="ml-1 text-[13px] font-normal text-gray-400">{plural((d.fichas || []).length, "ficha", "fichas")} · {plural(d.avaliacoes.length, "avaliação", "avaliações")} · {plural(d.fotos.length, "foto", "fotos")} · {plural(d.relatos.length + d.feedbacks.length, "relato", "relatos")}</span></h3>
        <span className="text-[13px] text-rc-blueLight">{aberto ? "esconder" : "ver"}</span>
      </button>
      {aberto && (
        <div className="mt-3 space-y-4">
          <p className="text-[12px] text-gray-500">Importado do app antigo, só para consulta. Não entra nas avaliações nem nos gráficos do RCTEAM.</p>
          {d.fotos.length > 0 && (
            <div>
              <div className="rc-label">Fotos de evolução</div>
              <ul className="mt-1 grid grid-cols-3 gap-2 sm:grid-cols-6">
                {d.fotos.flatMap((x) => x.fotos.map((f, i) => (
                  <li key={`${x.id}-${i}`}><a href={urlArquivo(f.url)} target="_blank" rel="noopener noreferrer" className="block">
                    <img src={urlArquivo(f.url)} alt={`Foto de ${fmtData(x.data)}`} loading="lazy" className="aspect-[3/4] w-full border border-[#1A1F26] object-cover" />
                    <span className="text-[11px] tabular text-gray-500">{fmtData(x.data)}</span></a></li>
                )))}
              </ul>
            </div>
          )}
          {(d.fichas || []).length > 0 && (
            <div data-testid="fichas-fitmaster">
              <div className="rc-label">Fichas do FitMaster</div>
              <ul className="mt-1 space-y-2">
                {d.fichas.map((x) => (
                  <li key={x.id} className="border border-[#1A1F26] p-3 text-[12.5px]">
                    <div className="font-semibold text-white">{x.dados?.name || "Ficha"} <span className="font-normal text-gray-500">· {fmtData(x.data)}{x.dados?.archived ? " · arquivada" : ""}</span></div>
                    {(x.dados?.days || []).map((dia, i) => (
                      <div key={i} className="mt-1 text-gray-300"><b className="text-gray-200">{dia.day_name}:</b> {(dia.exercises || []).map((e) => `${e.name} ${e.sets || ""}×${e.reps || ""}${e.weight ? ` ${e.weight}` : ""}`).join(" · ")}</div>
                    ))}
                    {x.fotos?.length > 0 && <a href={urlArquivo(x.fotos[0].url)} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-rc-blueLight underline">PDF do aeróbico</a>}
                  </li>
                ))}
              </ul>
              {(d.sessoes || []).length > 0 && <p className="mt-1 text-[12px] text-gray-500">{plural(d.sessoes.length, "treino concluído", "treinos concluídos")} no FitMaster (o último em {fmtData(d.sessoes[0].data)}).</p>}
            </div>
          )}
          {blocos.map(([k, rot]) => d[k].length > 0 && (
            <div key={k}>
              <div className="rc-label">{rot}</div>
              <ul className="mt-1 space-y-2">
                {d[k].map((x) => (
                  <li key={x.id} className="border border-[#1A1F26] p-3 text-[12.5px]">
                    <div className="font-semibold text-white">{x.data ? `${x.data.slice(8, 10)}/${x.data.slice(5, 7)}/${x.data.slice(0, 4)}` : "sem data"}</div>
                    <dl className="mt-1 grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
                      {Object.entries(x.dados || {}).filter(([c]) => !PULAR_FM.has(c)).map(([c, v]) => (
                        <div key={c} className="flex gap-2"><dt className="shrink-0 text-gray-500">{ROTULOS_FM[c] || c}</dt><dd className="min-w-0 text-gray-200">{valorFM(v, c)}</dd></div>
                      ))}
                    </dl>
                    {x.fotos?.length > 0 && <div className="mt-1 flex gap-2">{x.fotos.map((f, i) => <a key={i} href={urlArquivo(f.url)} target="_blank" rel="noopener noreferrer" className="text-rc-blueLight underline">foto {f.rotulo}</a>)}</div>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

