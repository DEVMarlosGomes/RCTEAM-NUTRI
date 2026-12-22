import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Archive, ArrowDown, ArrowUp, BatteryMedium, Check, Copy, Dumbbell, FileSpreadsheet, FileText, KeyRound, Loader2, Pencil, Plus, Send, Trash2, Trophy, Upload, Video, X,
} from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/evo-api";
import { fmtData, fmtKg, urlArquivo } from "@/lib/treino";

const novoExercicio = () => ({ nome: "", grupo_muscular: "", series: 3, reps: "10-12", carga: "", descanso_s: 90, metodo: "", observacao: "", video_url: "" });
const STATUS = { ativa: ["Ativa no app", "border-rc-blue bg-rc-blue/15 text-white"], rascunho: ["Rascunho", "border-rc-amber/50 text-rc-amber"], arquivada: ["Arquivada", "border-white/[0.1] text-gray-500"] };

/**
 * Ficha › Treino (integração FitMaster): fichas de treino do paciente (rascunho → publicar → ativa no app), importação da
 * planilha, PDF do aeróbico, acesso ao app e o que o aluno registrou (treinos concluídos e evolução de carga).
 */
export default function TreinoPaciente({ d, reload }) {
  const p = d.patient;
  const [dados, setDados] = useState(null);
  const [hist, setHist] = useState(null);
  const [editando, setEditando] = useState(null); // ficha | "nova"
  const [verArquivadas, setVerArquivadas] = useState(false);
  const [ocupado, setOcupado] = useState(null);
  const planilha = useRef(null);

  const carregar = useCallback(() => {
    api.get(`/patients/${p.id}/treino`).then((r) => setDados(r.data)).catch((e) => toast.error(formatApiError(e.response?.data?.detail)));
    api.get(`/patients/${p.id}/treino/historico`).then((r) => setHist(r.data)).catch(() => setHist(null));
  }, [p.id]);
  useEffect(() => { carregar(); }, [carregar]);

  const acao = async (chave, fn, ok) => {
    setOcupado(chave);
    try { await fn(); if (ok) toast.success(ok); carregar(); } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setOcupado(null); }
  };
  const importar = async (file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    setOcupado("importar");
    try {
      const { data } = await api.post(`/patients/${p.id}/treino/importar`, fd);
      toast.success(`Planilha importada: ${data.dias.length} dias, ${data.total_exercicios} exercícios. Revise e publique.`);
      carregar();
      setEditando(data);
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setOcupado(null); if (planilha.current) planilha.current.value = ""; }
  };
  const ligarTreino = () => acao("acesso", () => api.put(`/patients/${p.id}/acessos`, { dieta: !!dados.acesso_dieta, treino: true }).then(() => reload?.()), "Treino liberado no app.");

  if (!dados) return <div className="rc-card flex items-center justify-center gap-2 p-10 text-gray-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando treino…</div>;
  if (editando) {
    return <EditorFicha pid={p.id} ficha={editando === "nova" ? null : editando} onFechar={() => setEditando(null)}
      onSalvo={(f) => { carregar(); setEditando(f); }} />;
  }
  const ativas = dados.fichas.filter((f) => f.status !== "arquivada");
  const arquivadas = dados.fichas.filter((f) => f.status === "arquivada");

  return (
    <div className="space-y-4" data-testid="aba-treino-paciente">
      {!dados.acesso_treino && (
        <div className="rc-card flex flex-wrap items-center gap-3 border-l-2 border-rc-amber p-4" data-testid="treino-desligado">
          <p className="flex-1 text-[13.5px] text-gray-200">O treino está <b>desligado</b> no app deste cliente. Ele não vê a aba Treino até você liberar.</p>
          <button type="button" onClick={ligarTreino} disabled={ocupado === "acesso"} className="rc-btn-primary h-10" data-testid="ligar-treino">
            {ocupado === "acesso" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Liberar treino</button>
        </div>
      )}
      <AcessoApp pid={p.id} temConta={dados.tem_conta} email={dados.email} onCriado={carregar} />

      <div className="flex flex-wrap items-center gap-2">
        <h2 className="rc-h3 mr-auto">Fichas de treino</h2>
        <input ref={planilha} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => importar(e.target.files?.[0])} data-testid="input-planilha" />
        <button type="button" onClick={() => planilha.current?.click()} disabled={ocupado === "importar"} className="rc-btn-secondary h-10" data-testid="importar-planilha">
          {ocupado === "importar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />} Importar planilha</button>
        <button type="button" onClick={() => setEditando("nova")} className="rc-btn-primary h-10" data-testid="nova-ficha"><Plus className="h-4 w-4" /> Nova ficha</button>
      </div>
      <p className="-mt-2 text-[12px] text-gray-500">Planilha no modelo do FitMaster: colunas TREINO, EXERCÍCIO e REPETIÇÕES (e, se quiser, GRUPO MUSCULAR, SÉRIES, CARGA, INTERVALO, MÉTODO, OBSERVAÇÃO, VÍDEO).</p>

      {!ativas.length && <div className="rc-card p-8 text-center text-[13.5px] text-gray-400">Nenhuma ficha ainda. Crie uma ou importe a planilha.</div>}
      {ativas.map((f) => <CartaoFicha key={f.id} f={f} pid={p.id} ocupado={ocupado} acao={acao} onEditar={() => setEditando(f)} />)}
      {arquivadas.length > 0 && (
        <div>
          <button type="button" className="text-[13px] text-rc-blueLight underline" onClick={() => setVerArquivadas((v) => !v)}>
            {verArquivadas ? "Esconder" : "Ver"} {arquivadas.length} {arquivadas.length === 1 ? "ficha arquivada" : "fichas arquivadas"}</button>
          {verArquivadas && <div className="mt-2 space-y-2">{arquivadas.map((f) => <CartaoFicha key={f.id} f={f} pid={p.id} ocupado={ocupado} acao={acao} onEditar={() => setEditando(f)} />)}</div>}
        </div>
      )}

      <VideosParaCorrigir pid={p.id} />
      <HistoricoAluno h={hist} />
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

function CartaoFicha({ f, pid, ocupado, acao, onEditar }) {
  const [st, cls] = STATUS[f.status] || STATUS.rascunho;
  const [deloadAberto, setDeloadAberto] = useState(false);
  const [pct, setPct] = useState(60);
  const [ate, setAte] = useState(() => { const d = new Date(); d.setDate(d.getDate() + 6); return d.toLocaleDateString("en-CA"); });
  const hojeISO = new Date().toLocaleDateString("en-CA");
  const deloadAtivo = f.deload?.ativo && f.deload.ate >= hojeISO;
  const pdf = useRef(null);
  const base = `/patients/${pid}/treino/fichas/${f.id}`;
  const enviarPdf = (file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    acao(`pdf-${f.id}`, () => api.post(`${base}/aerobico`, fd), "PDF do aeróbico anexado.");
  };
  return (
    <article className="rc-card p-4 sm:p-5" data-testid={`ficha-${f.id}`}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[16px] font-semibold text-white">{f.nome}</h3>
            <span className={`border px-2 py-0.5 text-[11.5px] ${cls}`}>{st}{f.versao ? ` · v${f.versao}` : ""}</span>
            {f.origem === "fitmaster" && <span className="border border-white/[0.1] px-2 py-0.5 text-[11.5px] text-gray-400">veio do FitMaster</span>}
          </div>
          <div className="mt-1 text-[12.5px] text-gray-400">
            {[f.objetivo, f.nivel, f.inicio && `de ${fmtData(f.inicio)}`, f.fim && `até ${fmtData(f.fim)}`].filter(Boolean).join(" · ")}
            {f.publicado_em ? `${f.objetivo || f.nivel || f.inicio || f.fim ? " · " : ""}publicada em ${new Date(f.publicado_em).toLocaleDateString("pt-BR")}` : ""}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={onEditar} className="rc-btn-ghost h-9 text-[12.5px]"><Pencil className="h-4 w-4" /> Editar</button>
          {f.status !== "ativa" && (
            <button type="button" onClick={() => acao(`pub-${f.id}`, () => api.post(`${base}/publicar`), "Ficha publicada no app do aluno.")} disabled={!!ocupado}
              className="rc-btn-primary h-9 text-[12.5px]" data-testid="publicar-ficha">{ocupado === `pub-${f.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Publicar</button>
          )}
          <button type="button" onClick={() => acao(`dup-${f.id}`, () => api.post(`${base}/duplicar`), "Cópia criada em rascunho.")} disabled={!!ocupado} className="rc-btn-ghost h-9 w-9 p-0" title="Duplicar" aria-label="Duplicar"><Copy className="h-4 w-4" /></button>
          {f.status === "ativa" && !deloadAtivo && <button type="button" onClick={() => setDeloadAberto((v) => !v)} className="rc-btn-ghost h-9 text-[12.5px]" data-testid="abrir-deload"><BatteryMedium className="h-4 w-4" /> Deload</button>}
          {f.status === "ativa" && <button type="button" onClick={() => acao(`arq-${f.id}`, () => api.post(`${base}/arquivar`), "Ficha arquivada (o aluno fica sem treino ativo).")} disabled={!!ocupado} className="rc-btn-ghost h-9 w-9 p-0" title="Arquivar" aria-label="Arquivar"><Archive className="h-4 w-4" /></button>}
          {f.status !== "ativa" && <button type="button" onClick={() => { if (window.confirm(`Apagar a ficha "${f.nome}"?`)) acao(`del-${f.id}`, () => api.delete(base), "Ficha apagada."); }} disabled={!!ocupado} className="rc-btn-ghost h-9 w-9 p-0 text-rc-coral" title="Apagar" aria-label="Apagar"><Trash2 className="h-4 w-4" /></button>}
        </div>
      </div>
      {deloadAtivo && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-[12.5px] text-rc-amber" data-testid="deload-ativo">
          <BatteryMedium className="h-4 w-4" />Deload até {fmtData(f.deload.ate)}: o aluno vê as cargas a {f.deload.percentual}%.
          <button type="button" className="text-gray-400 underline" onClick={() => acao(`dl-${f.id}`, () => api.put(`${base}/deload`, { ativo: false }), "Deload encerrado.")}>encerrar</button>
        </p>
      )}
      {deloadAberto && !deloadAtivo && (
        <div className="mt-2 flex flex-wrap items-end gap-2 border border-[#1A1F26] p-3" data-testid="form-deload">
          <label className="block"><span className="rc-label">Carga</span>
            <select className="rc-input h-10" value={pct} onChange={(e) => setPct(Number(e.target.value))}>{[40, 50, 60, 70, 80].map((x) => <option key={x} value={x}>{x}% da carga</option>)}</select></label>
          <label className="block"><span className="rc-label">Até</span><input type="date" className="rc-input h-10" value={ate} min={hojeISO} onChange={(e) => setAte(e.target.value)} /></label>
          <button type="button" className="rc-btn-primary h-10" onClick={() => acao(`dl-${f.id}`, () => api.put(`${base}/deload`, { ativo: true, percentual: pct, ate }), "Deload ligado: o aluno foi avisado.").then(() => setDeloadAberto(false))}>
            <Check className="h-4 w-4" /> Ligar deload</button>
          <span className="w-full text-[12px] text-gray-500">O app do aluno mostra o aviso, preenche a carga com o percentual e não sugere subir.</span>
        </div>
      )}
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {(f.dias || []).map((dia) => (
          <div key={dia.id} className="border border-[#1A1F26] p-3">
            <div className="text-[12px] font-semibold uppercase tracking-[0.1em] text-gray-300">{dia.nome}</div>
            <ul className="mt-1.5 space-y-0.5">
              {dia.exercicios.map((e) => (
                <li key={e.id} className="flex justify-between gap-2 text-[12.5px]"><span className="min-w-0 truncate text-gray-200">{e.nome}</span>
                  <span className="shrink-0 tabular text-gray-500">{e.series}×{e.reps}{e.carga ? ` · ${e.carga}` : ""}</span></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px]">
        <input ref={pdf} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => { enviarPdf(e.target.files?.[0]); e.target.value = ""; }} />
        {f.aerobico_pdf ? (
          <>
            <a href={urlArquivo(f.aerobico_pdf)} target="_blank" rel="noopener noreferrer" className="text-rc-blueLight underline"><FileText className="-mt-0.5 mr-1 inline h-3.5 w-3.5" />{f.aerobico_pdf_nome || "Aeróbico (PDF)"}</a>
            <button type="button" className="text-gray-500 underline" onClick={() => acao(`pdfx-${f.id}`, () => api.delete(`${base}/aerobico`), "PDF removido.")}>remover</button>
          </>
        ) : (
          <button type="button" className="rc-btn-ghost h-8 text-[12px]" onClick={() => pdf.current?.click()} disabled={ocupado === `pdf-${f.id}`}>
            {ocupado === `pdf-${f.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Anexar PDF do aeróbico</button>
        )}
        {f.aerobico && <span className="text-gray-400">· Aeróbico: {f.aerobico}</span>}
      </div>
    </article>
  );
}

function EditorFicha({ pid, ficha, onFechar, onSalvo }) {
  const [cfg, setCfg] = useState(null);
  const [lib, setLib] = useState([]);
  const [f, setF] = useState(() => ficha ? JSON.parse(JSON.stringify(ficha)) : { nome: "", objetivo: "", nivel: "", inicio: "", fim: "", observacoes: "", aerobico: "", dias: [{ nome: "A", exercicios: [novoExercicio()] }] });
  const [diaIdx, setDiaIdx] = useState(0);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    api.get("/treino/config").then((r) => setCfg(r.data)).catch(() => {});
    api.get("/treino/exercicios").then((r) => setLib(r.data || [])).catch(() => {});
  }, []);
  const porNome = useMemo(() => Object.fromEntries(lib.map((e) => [e.nome.toLowerCase(), e])), [lib]);
  const dia = f.dias[diaIdx] || f.dias[0];

  const set = (k, v) => setF((c) => ({ ...c, [k]: v }));
  const setDia = (fn) => setF((c) => ({ ...c, dias: c.dias.map((x, i) => (i === diaIdx ? fn(x) : x)) }));
  const setEx = (j, k, v) => setDia((x) => ({ ...x, exercicios: x.exercicios.map((e, i) => {
    if (i !== j) return e;
    const novo = { ...e, [k]: v };
    if (k === "nome") {
      const b = porNome[String(v).toLowerCase()];
      if (b) Object.assign(novo, { exercicio_id: b.id, grupo_muscular: e.grupo_muscular || b.grupo_muscular || "" });
    }
    return novo;
  }) }));
  const mover = (j, delta) => setDia((x) => {
    const exs = [...x.exercicios];
    const k = j + delta;
    if (k < 0 || k >= exs.length) return x;
    [exs[j], exs[k]] = [exs[k], exs[j]];
    return { ...x, exercicios: exs };
  });
  const addDia = () => { setF((c) => ({ ...c, dias: [...c.dias, { nome: String.fromCharCode(65 + c.dias.length), exercicios: [novoExercicio()] }] })); setDiaIdx(f.dias.length); };
  const tirarDia = () => {
    if (f.dias.length <= 1 || !window.confirm(`Tirar o dia "${dia.nome}" da ficha?`)) return;
    setF((c) => ({ ...c, dias: c.dias.filter((_, i) => i !== diaIdx) }));
    setDiaIdx(0);
  };

  const salvar = async () => {
    if (!f.nome.trim()) { toast.error("Dê um nome para a ficha."); return; }
    const dias = f.dias.map((x) => ({ ...x, nome: x.nome.trim() || "Treino", exercicios: x.exercicios.filter((e) => e.nome.trim()).map((e) => ({
      ...e, series: Number(e.series) || 3, descanso_s: Number(e.descanso_s) || 0, video_url: e.video_url || null,
    })) }));
    const corpo = { nome: f.nome.trim(), objetivo: f.objetivo || null, nivel: f.nivel || null, inicio: f.inicio || null, fim: f.fim || null,
      observacoes: f.observacoes || null, aerobico: f.aerobico || null, dias };
    setSalvando(true);
    try {
      const { data } = ficha?.id ? await api.put(`/patients/${pid}/treino/fichas/${ficha.id}`, corpo) : await api.post(`/patients/${pid}/treino/fichas`, corpo);
      toast.success(ficha?.status === "ativa" ? "Ficha salva. O aluno já vê a versão nova." : "Ficha salva em rascunho. Publique quando estiver pronta.");
      onSalvo(data);
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setSalvando(false); }
  };

  return (
    <div className="space-y-4" data-testid="editor-ficha">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="rc-h3 mr-auto">{ficha?.id ? "Editar ficha" : "Nova ficha"}{ficha?.status === "ativa" && <span className="ml-2 text-[12px] font-normal text-rc-amber">ativa no app: salvar já atualiza o aluno</span>}</h2>
        <button type="button" onClick={onFechar} className="rc-btn-ghost h-10">Voltar</button>
        <button type="button" onClick={salvar} disabled={salvando} className="rc-btn-primary h-10" data-testid="salvar-ficha">{salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Salvar</button>
      </div>
      <div className="rc-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block sm:col-span-2"><span className="rc-label">Nome da ficha</span>
          <input className="rc-input h-10" value={f.nome} onChange={(e) => set("nome", e.target.value)} placeholder="Ex.: Hipertrofia · bloco 1" data-testid="nome-ficha" /></label>
        <label className="block"><span className="rc-label">Objetivo</span>
          <input className="rc-input h-10" value={f.objetivo || ""} onChange={(e) => set("objetivo", e.target.value)} placeholder="Hipertrofia" /></label>
        <label className="block"><span className="rc-label">Nível</span>
          <select className="rc-input h-10" value={f.nivel || ""} onChange={(e) => set("nivel", e.target.value)}>
            <option value="">—</option>{(cfg?.niveis || []).map((n) => <option key={n}>{n}</option>)}
          </select></label>
        <label className="block"><span className="rc-label">Início</span><input type="date" className="rc-input h-10" value={f.inicio || ""} onChange={(e) => set("inicio", e.target.value)} /></label>
        <label className="block"><span className="rc-label">Fim</span><input type="date" className="rc-input h-10" value={f.fim || ""} onChange={(e) => set("fim", e.target.value)} /></label>
        <label className="block sm:col-span-2"><span className="rc-label">Aeróbico (texto)</span>
          <input className="rc-input h-10" value={f.aerobico || ""} onChange={(e) => set("aerobico", e.target.value)} placeholder="Ex.: 30 min de esteira em jejum, 3x na semana" /></label>
        <label className="block sm:col-span-2 lg:col-span-4"><span className="rc-label">Orientações gerais (o aluno vê no topo)</span>
          <textarea className="rc-input min-h-[60px]" value={f.observacoes || ""} onChange={(e) => set("observacoes", e.target.value)} /></label>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Dias do treino">
        {f.dias.map((x, i) => (
          <button key={i} role="tab" aria-selected={i === diaIdx} onClick={() => setDiaIdx(i)}
            className={`h-10 border px-3.5 text-[13.5px] ${i === diaIdx ? "border-rc-blue bg-rc-blue text-black font-semibold" : "border-[#1A1F26] text-gray-300"}`}>
            {x.nome || "—"} <span className="opacity-70">· {x.exercicios.length}</span></button>
        ))}
        <button type="button" onClick={addDia} className="rc-btn-ghost h-10 text-[13px]" data-testid="adicionar-dia"><Plus className="h-4 w-4" /> Dia</button>
      </div>

      <section className="rc-card p-4">
        <div className="mb-3 flex flex-wrap items-end gap-2">
          <label className="block"><span className="rc-label">Nome do dia</span>
            <input className="rc-input h-10 w-56" value={dia.nome} onChange={(e) => setDia((x) => ({ ...x, nome: e.target.value }))} /></label>
          {f.dias.length > 1 && <button type="button" onClick={tirarDia} className="rc-btn-ghost h-10 text-[12.5px] text-rc-coral"><Trash2 className="h-4 w-4" /> Tirar este dia</button>}
        </div>
        <datalist id="lista-exercicios">{lib.map((e) => <option key={e.id} value={e.nome}>{e.categoria}</option>)}</datalist>
        <datalist id="lista-metodos">{(cfg?.metodos || []).map((m) => <option key={m} value={m} />)}</datalist>
        <ul className="space-y-3">
          {dia.exercicios.map((e, j) => (
            <li key={e.id || `n${j}`} className="border border-[#1A1F26] p-3" data-testid={`linha-exercicio-${j}`}>
              <div className="flex items-start gap-2">
                <span className="mt-2.5 w-5 shrink-0 text-[12px] tabular text-gray-500">{j + 1}</span>
                <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-6 lg:grid-cols-12">
                  <label className="col-span-2 sm:col-span-6 lg:col-span-4"><span className="rc-label">Exercício</span>
                    <input className="rc-input h-10" list="lista-exercicios" value={e.nome} onChange={(ev) => setEx(j, "nome", ev.target.value)} placeholder="Digite e escolha da biblioteca" /></label>
                  <label className="lg:col-span-2"><span className="rc-label">Grupo</span><input className="rc-input h-10" value={e.grupo_muscular || ""} onChange={(ev) => setEx(j, "grupo_muscular", ev.target.value)} /></label>
                  <label className="lg:col-span-1"><span className="rc-label">Séries</span><input inputMode="numeric" className="rc-input h-10 tabular" value={e.series} onChange={(ev) => setEx(j, "series", ev.target.value.replace(/\D/g, "").slice(0, 2))} /></label>
                  <label className="lg:col-span-1"><span className="rc-label">Reps</span><input className="rc-input h-10 tabular" value={e.reps} onChange={(ev) => setEx(j, "reps", ev.target.value)} /></label>
                  <label className="lg:col-span-1"><span className="rc-label">Carga</span><input className="rc-input h-10 tabular" value={e.carga || ""} onChange={(ev) => setEx(j, "carga", ev.target.value)} placeholder="kg" /></label>
                  <label className="lg:col-span-1"><span className="rc-label">Descanso (s)</span><input inputMode="numeric" className="rc-input h-10 tabular" value={e.descanso_s} onChange={(ev) => setEx(j, "descanso_s", ev.target.value.replace(/\D/g, "").slice(0, 3))} /></label>
                  <label className="lg:col-span-2"><span className="rc-label">Método</span><input className="rc-input h-10" list="lista-metodos" value={e.metodo || ""} onChange={(ev) => setEx(j, "metodo", ev.target.value)} /></label>
                  <label className="col-span-2 sm:col-span-3 lg:col-span-6"><span className="rc-label">Observação</span><input className="rc-input h-10" value={e.observacao || ""} onChange={(ev) => setEx(j, "observacao", ev.target.value)} /></label>
                  <label className="col-span-2 sm:col-span-3 lg:col-span-6"><span className="rc-label">Vídeo (link do YouTube; vazio = o da biblioteca)</span><input className="rc-input h-10" value={e.video_url || ""} onChange={(ev) => setEx(j, "video_url", ev.target.value)} /></label>
                </div>
                <div className="flex shrink-0 flex-col gap-1">
                  <button type="button" onClick={() => mover(j, -1)} disabled={j === 0} className="rc-btn-ghost h-8 w-8 p-0" aria-label="Subir"><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" onClick={() => mover(j, 1)} disabled={j === dia.exercicios.length - 1} className="rc-btn-ghost h-8 w-8 p-0" aria-label="Descer"><ArrowDown className="h-4 w-4" /></button>
                  <button type="button" onClick={() => setDia((x) => ({ ...x, exercicios: x.exercicios.filter((_, i) => i !== j) }))} className="rc-btn-ghost h-8 w-8 p-0 text-rc-coral" aria-label="Tirar exercício"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => setDia((x) => ({ ...x, exercicios: [...x.exercicios, novoExercicio()] }))} className="rc-btn-secondary mt-3 h-10" data-testid="adicionar-exercicio"><Plus className="h-4 w-4" /> Exercício</button>
        <p className="mt-2 text-[12px] text-gray-500">Vídeos e instruções vêm da <Link to="/treino/exercicios" className="text-rc-blueLight underline">biblioteca de exercícios</Link> pelo nome.</p>
      </section>
    </div>
  );
}

function HistoricoAluno({ h }) {
  if (!h) return null;
  return (
    <section className="rc-card p-4 sm:p-5" data-testid="historico-aluno">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h3 className="rc-h3 mr-auto"><Dumbbell className="-mt-1 mr-1.5 inline h-4 w-4 text-rc-blue" />O que o aluno registrou</h3>
        <span className="text-[13px] text-gray-400">Esta semana <b className="tabular text-white">{h.semana}</b></span>
        <span className="text-[13px] text-gray-400">Últimos 30 dias <b className="tabular text-white">{h.ultimos_30}</b></span>
      </div>
      {(h.volume_semanal || []).some((w) => w.total) && <VolumeSemanal semanas={h.volume_semanal} />}
      {h.recordes?.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-gray-300" data-testid="recordes-aluno">
          <span className="rc-label">Recordes</span>
          {h.recordes.slice(0, 6).map((x) => <span key={`${x.exercicio_chave}-${x.data}`}><Trophy className="-mt-0.5 mr-1 inline h-3.5 w-3.5 text-rc-amber" />{x.exercicio_nome} {fmtKg(x.carga)} <span className="text-gray-500">{fmtData(x.data)}</span></span>)}
        </div>
      )}
      {!h.sessoes.length && !h.evolucao.length ? <p className="mt-2 text-[13px] text-gray-500">Nenhum treino registrado no app ainda.</p> : (
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div>
            <div className="rc-label">Treinos concluídos</div>
            <ul className="mt-1 divide-y divide-[#1A1F26]">
              {h.sessoes.slice(0, 15).map((s) => (
                <li key={s.id || `${s.data}-${s.dia_id}`} className="py-1.5 text-[13px]">
                  <div className="flex justify-between gap-3"><span className="text-gray-100"><span className="tabular text-gray-500">{fmtData(s.data)}</span> · {s.dia_nome}</span>
                    <span className="shrink-0 tabular text-gray-400">{s.volume_kg ? `${Math.round(s.volume_kg).toLocaleString("pt-BR")} kg` : ""}{s.esforco ? ` · esforço ${s.esforco}` : ""}{s.recuperacao ? ` · recup. ${s.recuperacao}` : ""}
                      {s.kcal_estimado ? <span title={`Estimativa: ${s.duracao_min} min de treino × 5 MET × peso. Só referência, não muda a meta da dieta.`}> · ≈ {s.kcal_estimado} kcal</span> : ""}</span></div>
                  {s.observacao && <div className="text-[12.5px] text-gray-400">“{s.observacao}”</div>}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="rc-label">Evolução de carga</div>
            <ul className="mt-1 divide-y divide-[#1A1F26]">
              {h.evolucao.slice(0, 15).map((e) => {
                const dif = e.atual - e.inicio;
                return (
                  <li key={e.nome} className="flex justify-between gap-3 py-1.5 text-[13px]">
                    <span className="min-w-0 truncate text-gray-100">{e.nome} <span className="text-gray-500">· {e.pontos.length} {e.pontos.length === 1 ? "registro" : "registros"}</span></span>
                    <span className="shrink-0 tabular text-gray-400">{fmtKg(e.inicio)} → <b className="text-white">{fmtKg(e.atual)}</b>
                      {dif !== 0 && <span className={dif > 0 ? "ml-1 text-[#3DDC84]" : "ml-1 text-rc-coral"}>{dif > 0 ? "+" : "−"}{fmtKg(Math.abs(dif))}</span>}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}

const kg = (v) => `${Math.round(v).toLocaleString("pt-BR")} kg`;

/**
 * Volume semanal (carga × repetições) das últimas 8 semanas: uma série, colunas na cor da marca, dica por coluna.
 * Clicar numa semana abre a divisão por grupo muscular (barras horizontais com o número ao lado: também é a tabela).
 */
function VolumeSemanal({ semanas }) {
  const ultimaComDado = [...semanas].reverse().find((w) => w.total) || semanas[semanas.length - 1];
  const [sel, setSel] = useState(ultimaComDado.semana);
  const [dica, setDica] = useState(null);
  const max = Math.max(...semanas.map((w) => w.total), 1);
  const atual = semanas.find((w) => w.semana === sel) || ultimaComDado;
  const grupos = Object.entries(atual.grupos || {});
  const maxG = Math.max(...grupos.map(([, v]) => v), 1);
  const ALT = 120;
  return (
    <div className="mt-3" data-testid="volume-semanal">
      <div className="rc-label">Volume por semana <span className="normal-case tracking-normal text-gray-500">(carga × repetições · toque numa semana para ver por grupo)</span></div>
      <div className="relative mt-2">
        <div className="flex items-end gap-0.5 border-b border-white/[0.08]" style={{ height: ALT }} role="list">
          {semanas.map((w) => {
            const alt = w.total ? Math.max(3, Math.round((w.total / max) * (ALT - 18))) : 0;
            const ativo = w.semana === sel;
            const rotulo = `Semana de ${fmtData(w.semana)}: ${w.total ? kg(w.total) : "sem registro"}`;
            return (
              <button key={w.semana} type="button" role="listitem" aria-label={rotulo} aria-pressed={ativo} onClick={() => setSel(w.semana)}
                onPointerEnter={() => setDica(w)} onPointerLeave={() => setDica(null)} onFocus={() => setDica(w)} onBlur={() => setDica(null)}
                className="group flex h-full flex-1 flex-col items-center justify-end outline-none">
                {ativo && w.total > 0 && <span className="mb-1 text-[11px] tabular text-gray-200">{(w.total / 1000).toFixed(1).replace(".", ",")} t</span>}
                <span className={`w-full max-w-[24px] rounded-t-[4px] transition-opacity ${ativo ? "bg-rc-blue" : "bg-rc-blue/55 group-hover:bg-rc-blue/80"} group-focus-visible:ring-2 group-focus-visible:ring-white/60`}
                  style={{ height: alt }} />
              </button>
            );
          })}
        </div>
        <div className="mt-1 flex gap-0.5">{semanas.map((w) => <span key={w.semana} className="flex-1 text-center text-[10.5px] tabular text-gray-500">{fmtData(w.semana)}</span>)}</div>
        {dica && (
          <div className="pointer-events-none absolute left-1/2 top-0 z-10 -translate-x-1/2 border border-[#2B3440] bg-[#0B0D10] px-2.5 py-1.5 text-[12px] shadow-lg" role="status">
            <b className="tabular text-white">{dica.total ? kg(dica.total) : "sem registro"}</b> <span className="text-gray-400">· semana de {fmtData(dica.semana)}</span>
            {Object.entries(dica.grupos || {}).slice(0, 3).map(([g, v]) => <div key={g} className="text-gray-400"><span className="tabular text-gray-200">{kg(v)}</span> {g}</div>)}
          </div>
        )}
      </div>
      {grupos.length > 0 && (
        <table className="mt-3 w-full text-[12.5px]" data-testid="volume-grupos">
          <caption className="mb-1 text-left text-gray-400">Semana de {fmtData(atual.semana)} por grupo muscular</caption>
          <tbody>
            {grupos.map(([g, v]) => (
              <tr key={g}>
                <th scope="row" className="w-28 py-0.5 pr-2 text-left font-normal text-gray-300">{g}</th>
                <td className="py-0.5"><span className="block h-2 rounded-r-[4px] bg-rc-blue/70" style={{ width: `${Math.max(2, (v / maxG) * 100)}%` }} /></td>
                <td className="w-24 py-0.5 pl-2 text-right tabular text-gray-200">{kg(v)}</td>
              </tr>
            ))}
          </tbody>
        </table>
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
        <h3 className="rc-h3">Histórico do FitMaster <span className="ml-1 text-[13px] font-normal text-gray-400">{plural(d.avaliacoes.length, "avaliação", "avaliações")} · {plural(d.fotos.length, "foto", "fotos")} · {plural(d.relatos.length + d.feedbacks.length, "relato", "relatos")}</span></h3>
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

