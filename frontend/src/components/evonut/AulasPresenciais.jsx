import React, { useCallback, useEffect, useState } from "react";
import { Dumbbell, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/evo-api";

const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"]; // 0 = segunda (mesmo índice do backend)

/**
 * Agenda › Aulas presenciais (fn2): horários de aula do Rogério. O link de agendamento não oferece esses horários
 * e deixa 30 min de deslocamento antes e depois de cada aula.
 */
export default function AulasPresenciais() {
  const [lista, setLista] = useState([]);
  const [form, setForm] = useState({ titulo: "Aula presencial", dias_semana: [], data: "", inicio: "06:00", fim: "08:00", local: "", tipo: "aula_presencial" });
  const [aberto, setAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const carregar = useCallback(() => api.get("/agenda/bloqueios").then((r) => setLista(r.data || [])).catch(() => {}), []);
  useEffect(() => { carregar(); }, [carregar]);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const alternarDia = (i) => set("dias_semana", form.dias_semana.includes(i) ? form.dias_semana.filter((x) => x !== i) : [...form.dias_semana, i]);
  const salvar = async (e) => {
    e.preventDefault();
    setSalvando(true);
    try {
      await api.post("/agenda/bloqueios", { ...form, data: form.data || null, local: form.local || null, dias_semana: form.data ? [] : form.dias_semana });
      toast.success("Horário bloqueado no agendamento.");
      setAberto(false);
      setForm((f) => ({ ...f, dias_semana: [], data: "" }));
      carregar();
    } catch (err) { toast.error(formatApiError(err.response?.data?.detail)); } finally { setSalvando(false); }
  };
  const apagar = async (b) => {
    if (!window.confirm(`Liberar "${b.titulo}" (${b.inicio}–${b.fim})?`)) return;
    await api.delete(`/agenda/bloqueios/${b.id}`).catch(() => {});
    carregar();
  };
  const quando = (b) => (b.data ? new Date(`${b.data}T12:00:00`).toLocaleDateString("pt-BR") : (b.dias_semana || []).map((i) => DIAS[i]).join(", "));

  return (
    <section className="evo-card p-5" data-testid="aulas-presenciais">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="evo-h3 flex items-center gap-2"><Dumbbell className="h-4 w-4 text-rc-blue" /> Aulas presenciais</h2>
          <p className="mt-1 text-[12.5px] text-gray-400">O link de agendamento não oferece esses horários e deixa 30 min de deslocamento antes e depois.</p>
        </div>
        <button type="button" onClick={() => setAberto((v) => !v)} className="evo-btn-secondary h-10" data-testid="nova-aula"><Plus className="h-4 w-4" /> Bloquear horário</button>
      </div>
      {aberto && (
        <form onSubmit={salvar} className="mt-4 grid gap-3 border border-[#1A1F26] bg-black p-4 sm:grid-cols-2">
          <label className="sm:col-span-2"><span className="evo-label">Título</span><input className="evo-input" value={form.titulo} onChange={(e) => set("titulo", e.target.value)} /></label>
          <div className="sm:col-span-2"><span className="evo-label">Repete nos dias</span>
            <div className="mt-1 flex flex-wrap gap-1.5" role="group" aria-label="Dias da semana">
              {DIAS.map((d, i) => (
                <button key={d} type="button" onClick={() => alternarDia(i)} aria-pressed={form.dias_semana.includes(i)} disabled={!!form.data}
                  className={`h-10 min-w-[48px] border px-2 text-[13px] disabled:opacity-40 ${form.dias_semana.includes(i) ? "border-rc-blue bg-rc-blue/15 font-semibold text-white" : "border-[#2B3440] text-gray-300"}`} data-testid={`aula-dia-${i}`}>{d}</button>
              ))}
            </div>
          </div>
          <label><span className="evo-label">Ou só numa data</span><input type="date" className="evo-input" value={form.data} onChange={(e) => set("data", e.target.value)} /></label>
          <label><span className="evo-label">Local (opcional)</span><input className="evo-input" value={form.local} onChange={(e) => set("local", e.target.value)} placeholder="Ex.: academia" /></label>
          <label><span className="evo-label">Início</span><input type="time" className="evo-input" value={form.inicio} onChange={(e) => set("inicio", e.target.value)} data-testid="aula-inicio" /></label>
          <label><span className="evo-label">Fim</span><input type="time" className="evo-input" value={form.fim} onChange={(e) => set("fim", e.target.value)} data-testid="aula-fim" /></label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" onClick={() => setAberto(false)} className="evo-btn-ghost">Cancelar</button>
            <button disabled={salvando || (!form.data && !form.dias_semana.length)} className="evo-btn-primary" data-testid="salvar-aula">Salvar</button>
          </div>
        </form>
      )}
      {lista.length > 0 && (
        <ul className="mt-4 divide-y divide-[#1A1F26]">
          {lista.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-[13.5px]">
              <span className="rc-num w-[110px] shrink-0 tabular text-white">{b.inicio}–{b.fim}</span>
              <span className="min-w-0 flex-1"><span className="font-semibold text-white">{b.titulo}</span><span className="text-gray-400"> · {quando(b)}{b.local ? ` · ${b.local}` : ""}</span></span>
              <button type="button" onClick={() => apagar(b)} className="evo-btn-ghost p-2 text-evo-coral" aria-label={`Liberar ${b.titulo}`}><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
