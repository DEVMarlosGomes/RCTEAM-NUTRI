import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Medal, Pencil, PlayCircle, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import NutriLayout from "@/components/evonut/NutriLayout";
import { VideoExercicio } from "@/components/evonut/paciente/Treino";
import { api, formatApiError } from "@/lib/evo-api";

const VAZIO = { nome: "", categoria: "FUNCIONAL", grupo_muscular: "", descricao: "", instrucoes: "", video_url: "", alternativas: [] };

/**
 * Treino › Exercícios (integração FitMaster): biblioteca usada nas fichas. Os do sistema servem de base; editar um deles
 * cria a sua versão (com o seu vídeo e instruções). O aluno vê o vídeo e a instrução pelo nome do exercício na ficha.
 */
export default function ExerciciosTreino() {
  const [cfg, setCfg] = useState(null);
  const [itens, setItens] = useState(null);
  const [busca, setBusca] = useState("");
  const [cat, setCat] = useState("");
  const [editando, setEditando] = useState(null);
  const [video, setVideo] = useState(null);

  const carregar = useCallback(() => {
    api.get("/treino/exercicios", { params: { busca, categoria: cat } }).then((r) => setItens(r.data)).catch((e) => toast.error(formatApiError(e.response?.data?.detail)));
  }, [busca, cat]);
  useEffect(() => { api.get("/treino/config").then((r) => setCfg(r.data)).catch(() => {}); }, []);
  useEffect(() => { const t = setTimeout(carregar, 250); return () => clearTimeout(t); }, [carregar]);

  const apagar = async (e) => {
    if (!window.confirm(`Apagar "${e.nome}" da biblioteca?`)) return;
    try { await api.delete(`/treino/exercicios/${e.id}`); toast.success("Exercício apagado."); carregar(); } catch (err) { toast.error(formatApiError(err.response?.data?.detail)); }
  };

  return (
    <NutriLayout>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div><div className="rc-eyebrow">Treino</div><h1 className="evo-h2 mt-1">Exercícios</h1></div>
        <div className="flex flex-wrap items-center gap-2">
          <RankingAlunos />
          <button type="button" onClick={() => setEditando(VAZIO)} className="rc-btn-primary h-10" data-testid="novo-exercicio"><Plus className="h-4 w-4" /> Novo exercício</button>
        </div>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <label className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <input className="rc-input h-10 pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar exercício" aria-label="Buscar exercício" /></label>
        <select className="rc-input h-10 w-auto" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria">
          <option value="">Todas as categorias</option>{(cfg?.categorias || []).map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      {!itens ? <div className="rc-card flex items-center justify-center gap-2 p-10 text-gray-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</div>
        : !itens.length ? <div className="rc-card p-8 text-center text-[13.5px] text-gray-400">Nenhum exercício encontrado.</div> : (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" data-testid="lista-exercicios-biblioteca">
            {itens.map((e) => (
              <li key={e.id} className="rc-card flex items-start gap-3 p-3.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14.5px] font-semibold text-white">{e.nome}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                    <span className="border border-white/[0.1] px-1.5 py-0.5 text-gray-400">{e.categoria}</span>
                    <span className={e.sistema ? "text-gray-500" : "text-rc-blueLight"}>{e.sistema ? "sistema" : "seu"}</span>
                    {(e.video_arquivo || e.video_url) && <span className="text-gray-400">· {e.video_arquivo ? "vídeo próprio" : "YouTube"}</span>}
                  </div>
                  {e.instrucoes && <p className="mt-1 line-clamp-2 text-[12.5px] text-gray-400">{e.instrucoes}</p>}
                </div>
                <div className="flex shrink-0 gap-1">
                  {(e.video_arquivo || e.video_url) && <button type="button" onClick={() => setVideo(e)} className="rc-btn-ghost h-9 w-9 p-0" aria-label={`Ver vídeo de ${e.nome}`}><PlayCircle className="h-4 w-4" /></button>}
                  <button type="button" onClick={() => setEditando(e)} className="rc-btn-ghost h-9 w-9 p-0" aria-label={`Editar ${e.nome}`}><Pencil className="h-4 w-4" /></button>
                  {!e.sistema && <button type="button" onClick={() => apagar(e)} className="rc-btn-ghost h-9 w-9 p-0 text-rc-coral" aria-label={`Apagar ${e.nome}`}><Trash2 className="h-4 w-4" /></button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      {editando && <EditarExercicio e={editando} cfg={cfg} onFechar={() => setEditando(null)} onSalvo={() => { setEditando(null); carregar(); }} />}
      {video && <VideoExercicio e={video} onFechar={() => setVideo(null)} />}
    </NutriLayout>
  );
}

function EditarExercicio({ e, cfg, onFechar, onSalvo }) {
  const [f, setF] = useState({ ...VAZIO, ...Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v ?? ""])), alternativas: e.alternativas || [] });
  const [mesmaCat, setMesmaCat] = useState([]);
  useEffect(() => {
    api.get("/treino/exercicios", { params: { categoria: f.categoria } }).then((r) => setMesmaCat((r.data || []).filter((x) => x.chave !== e.chave))).catch(() => {});
  }, [f.categoria, e.chave]);
  const alternarAlt = (id) => setF((c) => ({ ...c, alternativas: c.alternativas.includes(id) ? c.alternativas.filter((x) => x !== id) : [...c.alternativas, id].slice(0, 12) }));
  const [salvando, setSalvando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const arquivo = useRef(null);
  const set = (k) => (ev) => setF((c) => ({ ...c, [k]: ev.target.value }));

  const salvar = async () => {
    setSalvando(true);
    const corpo = { nome: f.nome, categoria: f.categoria, grupo_muscular: f.grupo_muscular || null, descricao: f.descricao || null, instrucoes: f.instrucoes || null, video_url: f.video_url || null,
      alternativas: f.alternativas };
    try {
      const { data } = e.id ? await api.put(`/treino/exercicios/${e.id}`, corpo) : await api.post("/treino/exercicios", corpo);
      toast.success(e.sistema ? "Salvo como a sua versão do exercício." : "Exercício salvo.");
      return data;
    } catch (err) { toast.error(formatApiError(err.response?.data?.detail)); return null; } finally { setSalvando(false); }
  };
  const enviarVideo = async (file) => {
    if (!file) return;
    if (file.size > 60 * 1024 * 1024) { toast.error("Vídeo grande demais (máximo 60 MB)."); return; }
    const salvo = await salvar(); // garante a sua versão antes do vídeo
    if (!salvo) return;
    const fd = new FormData();
    fd.append("file", file);
    setEnviando(true);
    try { await api.post(`/treino/exercicios/${salvo.id}/video`, fd); toast.success("Vídeo enviado."); onSalvo(); } catch (err) { toast.error(formatApiError(err.response?.data?.detail)); } finally { setEnviando(false); }
  };
  const tirarVideo = async () => {
    try { await api.delete(`/treino/exercicios/${e.id}/video`); toast.success("Vídeo removido."); onSalvo(); } catch (err) { toast.error(formatApiError(err.response?.data?.detail)); }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4" role="dialog" aria-label="Exercício" onKeyDown={(ev) => ev.key === "Escape" && onFechar()}>
      <div className="rc-card max-h-[92vh] w-full max-w-lg overflow-y-auto p-5" data-testid="editar-exercicio">
        <div className="flex items-start justify-between gap-3">
          <h2 className="rc-h3">{e.id ? "Editar exercício" : "Novo exercício"}</h2>
          <button type="button" onClick={onFechar} className="rc-btn-ghost p-2" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        {e.sistema && <p className="mt-2 text-[12.5px] text-rc-amber">Exercício do sistema: ao salvar, vira a sua versão (com o seu vídeo e instruções).</p>}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2"><span className="rc-label">Nome</span><input className="rc-input h-10" value={f.nome} onChange={set("nome")} data-testid="nome-exercicio" /></label>
          <label className="block"><span className="rc-label">Categoria</span>
            <select className="rc-input h-10" value={f.categoria} onChange={set("categoria")}>{(cfg?.categorias || [f.categoria]).map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="block"><span className="rc-label">Grupo muscular</span><input className="rc-input h-10" value={f.grupo_muscular} onChange={set("grupo_muscular")} /></label>
          <label className="block sm:col-span-2"><span className="rc-label">Como executar (o aluno vê)</span><textarea className="rc-input min-h-[72px]" value={f.instrucoes} onChange={set("instrucoes")} /></label>
          <label className="block sm:col-span-2"><span className="rc-label">Link do YouTube</span><input className="rc-input h-10" value={f.video_url} onChange={set("video_url")} placeholder="https://youtu.be/..." /></label>
        </div>
        <div className="mt-3" data-testid="alternativas">
          <span className="rc-label">Pode trocar por (aparelho ocupado)</span>
          <p className="text-[12px] text-gray-500">Sem nenhuma marcada, o aluno vê os exercícios da mesma categoria.</p>
          <div className="mt-1.5 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
            {mesmaCat.map((x) => (
              <button key={x.id} type="button" onClick={() => alternarAlt(x.id)} aria-pressed={f.alternativas.includes(x.id)}
                className={`min-h-8 border px-2.5 text-[12.5px] ${f.alternativas.includes(x.id) ? "border-rc-blue bg-rc-blue/15 text-white" : "border-white/[0.1] text-gray-400"}`}>{x.nome}</button>
            ))}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#1A1F26] pt-3">
          <input ref={arquivo} type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" onChange={(ev) => { enviarVideo(ev.target.files?.[0]); ev.target.value = ""; }} />
          <button type="button" onClick={() => arquivo.current?.click()} disabled={enviando || !f.nome.trim()} className="rc-btn-secondary h-10" data-testid="enviar-video">
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {e.video_arquivo ? "Trocar vídeo" : "Enviar vídeo (MP4)"}</button>
          {e.video_arquivo && !e.sistema && <button type="button" onClick={tirarVideo} className="text-[12.5px] text-gray-400 underline">remover vídeo</button>}
          <span className="text-[12px] text-gray-500">Vídeo próprio tem preferência sobre o YouTube. Até 60 MB.</span>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onFechar} className="rc-btn-ghost h-10">Cancelar</button>
          <button type="button" onClick={async () => { if (await salvar()) onSalvo(); }} disabled={salvando || !f.nome.trim()} className="rc-btn-primary h-10" data-testid="salvar-exercicio">{salvando ? "Salvando…" : "Salvar"}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Liga/desliga o ranking do mês no app dos alunos (cada aluno ainda escolhe se participa). */
function RankingAlunos() {
  const [c, setC] = useState(null);
  useEffect(() => { api.get("/treino/ranking/config").then((r) => setC(r.data)).catch(() => {}); }, []);
  if (!c) return null;
  const alternar = async () => {
    try { const { data } = await api.put("/treino/ranking/config", { ativo: !c.ativo }); setC((x) => ({ ...x, ...data }));
      toast.success(data.ativo ? "Ranking ligado: os alunos podem entrar pela folha de constância." : "Ranking desligado."); }
    catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };
  return (
    <button type="button" onClick={alternar} aria-pressed={c.ativo} className="rc-btn-ghost h-10 text-[12.5px]" data-testid="ranking-config"
      title="Os alunos escolhem se participam. Aparece só o primeiro nome e a inicial.">
      <Medal className={`h-4 w-4 ${c.ativo ? "text-rc-amber" : ""}`} /> Ranking entre alunos: {c.ativo ? `ligado · ${c.participantes} participando` : "desligado"}
    </button>
  );
}
