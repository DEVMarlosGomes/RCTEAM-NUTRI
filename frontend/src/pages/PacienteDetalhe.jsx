import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import NutriLayout from "@/components/evonut/NutriLayout";
import { api, formatApiError } from "@/lib/evo-api";
import StatusBadge from "@/components/evonut/StatusBadge";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { CalendarPlus, MessageCircle, Send } from "lucide-react";
import { Activity, Brain, Utensils, FileText, Sparkles, ArrowDown, ArrowUp, Minus, Printer, FlaskConical, Upload, Trash2, Download, BellRing, Zap, ClipboardList, Plus, ChevronDown, ChevronRight, Save, X, Scale, Edit2, Search, Loader2, PieChart, History, Dumbbell } from "lucide-react";
import { toast } from "sonner";
import NudgeManager from "@/components/evonut/NudgeManager";
import Antropometria from "@/components/evonut/Antropometria";
import GastoEnergetico from "@/components/evonut/GastoEnergetico";
import PrescricaoDietetica from "@/components/evonut/PrescricaoDietetica";
import AnalisesDieteticas from "@/components/evonut/AnalisesDieteticas";
import AnamneseBlocos from "@/components/evonut/AnamneseBlocos";
import PrevisaoMacros from "@/components/evonut/PrevisaoMacros";
import RecordatorioDia from "@/components/evonut/RecordatorioDia";
import { abrirAnexo } from "@/lib/anamnese";
import SeletorObjetivos from "@/components/evonut/SeletorObjetivos";
import FormularioStatus from "@/components/evonut/FormularioStatus";
import DrHouseResultado from "@/components/evonut/DrHouseResultado";
import Comparativo from "@/components/evonut/Comparativo";
import AjustesHistorico from "@/components/evonut/AjustesHistorico";
import ServicoContratado from "@/components/evonut/crm/ServicoContratado";
import TreinoPaciente from "@/components/evonut/treino/TreinoPaciente";
import { ServicoTag } from "@/components/evonut/crm/servico";

// Abas numa linha só, numeradas na ordem do atendimento (ajuste pac1 do Rogério).
const TABS = [
  { k: "anamnese", l: "Anamnese", icon: FileText },
  { k: "exames", l: "Exames", icon: FlaskConical },
  { k: "recordatorio", l: "Recordatório", icon: ClipboardList },
  { k: "antropometria", l: "Antropometria", icon: Activity },
  { k: "gasto", l: "Gasto", icon: Zap },
  { k: "macros", l: "Macros", icon: PieChart },
  { k: "plano", l: "Prescrição", icon: Utensils },
  { k: "ajustes", l: "Ajustes", icon: History },
  { k: "treino", l: "Treino", icon: Dumbbell },
  { k: "lembretes", l: "Lembretes", icon: BellRing },
  { k: "comparativo", l: "Comparativo", icon: Sparkles },
];

export default function PacienteDetalhe() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  // ?aba=plano / exames / anamnese… (atalhos do Painel)
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get("aba") || "anamnese");
  const reload = () => api.get(`/patients/${id}`).then((r) => setD(r.data));
  useEffect(() => {
    api.get(`/patients/${id}`).then((r) => setD(r.data));
  }, [id]);

  if (!d) return (
    <NutriLayout>
      <div className="rc-card p-6 sm:p-8 animate-pulse-soft">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-white/[0.05]" />
          <div className="space-y-3"><div className="h-7 w-64 rounded bg-white/[0.05]" /><div className="h-3 w-40 rounded bg-white/[0.05]" /></div>
        </div>
      </div>
    </NutriLayout>
  );
  const p = d.patient;
  const idade = (() => {
    if (!p.data_nascimento) return null;
    const nasc = new Date(p.data_nascimento);
    if (Number.isNaN(nasc.getTime())) return null;
    const hoje = new Date();
    return hoje.getFullYear() - nasc.getFullYear() - (hoje < new Date(hoje.getFullYear(), nasc.getMonth(), nasc.getDate()) ? 1 : 0);
  })();
  // um só peso na ficha: o da avaliação mais recente (o cadastro só quando não há avaliação)
  const ultimaAval = [...(d.evaluations || [])].sort((x, y) => String(x.data_avaliacao || x.created_at || "").localeCompare(String(y.data_avaliacao || y.created_at || ""))).pop();
  const pesoAtual = ultimaAval?.peso ?? p.peso;
  const alturaAtual = ultimaAval?.altura ?? p.altura;
  const imc = pesoAtual && alturaAtual ? (pesoAtual / ((alturaAtual / 100) ** 2)) : null;
  const iniciais = (p.nome || "P").trim().split(/\s+/).filter(Boolean);

  return (
    <NutriLayout compacto={tab === "plano" || tab === "recordatorio"}>
      <header className="rc-card mb-4 px-5 py-4 sm:px-6" data-testid="cabecalho-paciente">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="w-12 h-12 shrink-0 rounded-xl bg-rc-raised flex items-center justify-center rc-num text-xl text-rc-blue uppercase shadow-[0_0_0_1px_rgba(255,255,255,0.08)]">
            {(iniciais[0]?.[0] || "P") + (iniciais.length > 1 ? iniciais[iniciais.length - 1][0] : "")}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display uppercase text-[17px] sm:text-[21px] leading-tight text-white break-words line-clamp-2">{p.nome}</h1>
              <StatusBadge status={p.status_funil} />
            </div>
            <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-[12.5px] text-gray-400 mt-1.5">
              {p.email && <span className="truncate">{p.email}</span>}
              {p.telefone && <span className="tabular">{(() => { const t = String(p.telefone).replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, ""); return t.length === 11 ? `${t.slice(0, 2)} ${t.slice(2, 7)}-${t.slice(7)}` : t.length === 10 ? `${t.slice(0, 2)} ${t.slice(2, 6)}-${t.slice(6)}` : p.telefone; })()}</span>}
              <span className="tabular">{[idade != null && `${idade} anos`, pesoAtual && `${String(pesoAtual).replace(".", ",")} kg`, alturaAtual && `${alturaAtual} cm`, imc && `IMC ${String(Math.round(imc * 10) / 10).replace(".", ",")}`].filter(Boolean).join(" · ")}</span>
            </div>
          </div>
          <div className="min-w-0 basis-full sm:basis-auto" data-testid="objetivo-destaque">
            <div className="text-[10.5px] uppercase tracking-[0.14em] text-gray-500">Objetivo</div>
            {p.objetivo ? (
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-rc-blue/15 px-2.5 py-1 text-[13.5px] font-semibold text-rc-blue">★ {p.objetivo}</span>
                {(p.objetivos || []).filter((o) => o !== p.objetivo).map((o) => <span key={o} className="rounded-lg bg-white/[0.05] px-2 py-1 text-[12px] text-gray-300">{o}</span>)}
              </div>
            ) : <div className="mt-1 text-[13px] text-gray-500">aguardando o formulário</div>}
          </div>
          <Relatorios pid={p.id} />
        </div>
        <ResumoFicha d={d} onPrescricao={() => setTab("plano")} reload={reload} />
      </header>

      <nav className={`sticky top-14 lg:top-0 z-20 -mx-4 px-4 sm:-mx-6 sm:px-6 ${tab === "plano" || tab === "recordatorio" ? "" : "lg:-mx-10 lg:px-10"} mb-6 bg-rc-ink/85 backdrop-blur-xl border-b border-white/[0.06]`} aria-label="Seções do paciente">
        <div role="tablist" className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TABS.map((t, n) => (
            <button key={t.k} role="tab" aria-selected={tab === t.k} data-testid={`tab-${t.k}`} onClick={() => setTab(t.k)}
              className={`relative shrink-0 inline-flex items-center gap-1.5 h-12 px-2.5 text-[13.5px] transition-colors duration-150 ${tab === t.k ? "text-white font-medium" : "text-gray-400 hover:text-gray-100"}`}>
              <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold tabular ${tab === t.k ? "bg-rc-blue text-black" : "bg-white/[0.06] text-gray-400"}`}>{n + 1}</span>
              {t.l}{t.k === "ajustes" && d.ajustes_total ? ` · ${d.ajustes_total}` : ""}
              <span aria-hidden className={`absolute left-2 right-2 -bottom-px h-[2px] rounded-full bg-rc-blue transition-transform duration-200 ease-out origin-center ${tab === t.k ? "scale-x-100" : "scale-x-0"}`} />
            </button>
          ))}
        </div>
      </nav>

      <div key={tab} className="animate-fade-up">
      {tab === "anamnese" && <Anamnese d={d} reload={reload} />}
      {tab === "ia" && <IATab d={d} reload={reload} />}
      {tab === "antropometria" && <Antropometria d={d} reload={reload} />}
      {tab === "gasto" && <GastoEnergetico d={d} reload={reload} onIrMacros={() => setTab("macros")} />}
      {tab === "macros" && <PrevisaoMacros d={d} reload={reload} onIrGasto={() => setTab("gasto")} onIrPrescricao={() => { setTab("plano"); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}
      {tab === "exames" && <Exames d={d} reload={reload} />}
      {tab === "adequacao" && <AnalisesDieteticas d={d} />}
      {tab === "plano" && <PrescricaoDietetica d={d} reload={reload} onAbrirAnamnese={() => { setTab("anamnese"); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}
      {tab === "recordatorio" && <RecordatorioDia d={d} reload={reload} onIrPrescricao={() => { setTab("plano"); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}
      {tab === "lembretes" && <NudgeManager patientId={d.patient.id} />}
      {tab === "comparativo" && <Comparativo d={d} />}
      {tab === "ajustes" && <AjustesHistorico d={d} onMudou={reload} />}
      {tab === "treino" && <TreinoPaciente d={d} reload={reload} />}
      </div>
    </NutriLayout>
  );
}

/** Linha do cabeçalho (ajuste pac1): última/próxima consulta, situação do plano, evolução desde a 1ª avaliação e ações rápidas. */
function ResumoFicha({ d, onPrescricao, reload }) {
  const p = d.patient;
  const [servicoAberto, setServicoAberto] = useState(false);
  const agora = new Date().toISOString().slice(0, 16);
  const consultas = (d.consultations || []).filter((c) => c.data_hora && !/CANCEL/i.test(c.status || "")).map((c) => String(c.data_hora));
  const ultima = consultas.filter((x) => x.slice(0, 16) < agora).sort().pop();
  const proxima = consultas.filter((x) => x.slice(0, 16) >= agora).sort()[0];
  const fmtData = (v) => (v ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}${v.length > 10 ? ` ${v.slice(11, 16)}` : ""}` : "—");
  const venc = p.assinatura?.vencimento ? new Date(`${String(p.assinatura.vencimento).slice(0, 10)}T12:00:00`) : null;
  const dias = venc ? Math.round((venc - new Date()) / 86400000) : null;
  const plano = !venc ? ["sem plano", "text-gray-500"] : p.assinatura?.ativo === false ? ["cancelado", "text-gray-500"]
    : dias < 0 ? [`vencido há ${-dias} d`, "text-rc-coral"] : dias <= 7 ? [`vence em ${dias} d`, "text-rc-amber"] : [`ativo · vence em ${dias} d`, "text-[#3DDC84]"];
  const avs = [...(d.evaluations || [])].sort((a, b) => String(a.data_avaliacao || a.created_at || "").localeCompare(String(b.data_avaliacao || b.created_at || "")));
  const delta = (fn) => (avs.length >= 2 && fn(avs[0]) != null && fn(avs[avs.length - 1]) != null ? fn(avs[avs.length - 1]) - fn(avs[0]) : null);
  const dPeso = delta((e) => (e.peso != null ? Number(e.peso) : null));
  const dMM = delta((e) => (e.composicao?.massa_magra != null ? Number(e.composicao.massa_magra) : null));
  const sinal = (v, un) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1).replace(".", ",")} ${un}`);
  const fone = String(p.telefone || "").replace(/\D/g, "");
  const zap = fone ? `https://wa.me/${fone.length <= 11 ? `55${fone}` : fone}` : null;
  const enviarFormulario = async () => {
    try {
      const { data } = await api.post(`/patients/${p.id}/formulario/enviar`, { tipo: "inicial" });
      const url = `${window.location.origin}/pre-consulta/${data.token}`;
      try { await navigator.clipboard.writeText(url); } catch { /* sem área de transferência */ }
      if (zap) window.open(`${zap}?text=${encodeURIComponent(`Oi, ${(p.nome || "").split(" ")[0]}! Segue o formulário pré-consulta: ${url}`)}`, "_blank", "noopener");
      toast.success("Formulário enviado. Link copiado.");
      reload?.();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };
  const item = (rot, val, cls = "text-gray-100") => (
    <div className="min-w-0"><div className="text-[10.5px] uppercase tracking-[0.14em] text-gray-500">{rot}</div><div className={`mt-0.5 text-[13.5px] font-medium tabular ${cls}`}>{val}</div></div>
  );
  return (
    <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/[0.05] pt-3 sm:flex sm:flex-wrap sm:items-end sm:gap-x-6" data-testid="resumo-ficha">
      {item("Última consulta", fmtData(ultima))}
      {item("Próxima consulta", fmtData(proxima))}
      <button type="button" onClick={() => setServicoAberto(true)} className="min-w-0 text-left hover:opacity-80" data-testid="abrir-servico" title="Serviço contratado">
        <div className="text-[10.5px] uppercase tracking-[0.14em] text-gray-500">Serviço · plano</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">{p.servico?.tipo ? <ServicoTag servico={p.servico.tipo} /> : <span className="text-[12.5px] text-rc-blueLight underline">definir serviço</span>}
          <span className={`text-[13.5px] font-medium tabular ${plano[1]}`}>{plano[0]}</span></div>
      </button>
      {servicoAberto && <ServicoContratado paciente={p} onFechar={() => setServicoAberto(false)} onSalvo={() => reload?.()} />}
      <div className="col-span-2 sm:col-span-1 min-w-0">{item("Desde a 1ª avaliação", avs.length >= 2 ? `peso ${sinal(dPeso, "kg")} · massa magra ${sinal(dMM, "kg")}` : "—")}</div>
      <div className="col-span-2 flex flex-wrap gap-1.5 sm:col-span-1 sm:ml-auto">
        {zap && <a href={zap} target="_blank" rel="noopener noreferrer" className="rc-btn-ghost h-9 text-[12.5px]"><MessageCircle className="h-4 w-4" /> WhatsApp</a>}
        <Link to="/agenda" className="rc-btn-ghost h-9 text-[12.5px]"><CalendarPlus className="h-4 w-4" /> Agendar retorno</Link>
        <button type="button" onClick={enviarFormulario} className="rc-btn-ghost h-9 text-[12.5px]"><Send className="h-4 w-4" /> Enviar formulário</button>
        <button type="button" onClick={onPrescricao} className="rc-btn-secondary h-9 text-[12.5px]"><Utensils className="h-4 w-4" /> Abrir prescrição</button>
      </div>
    </div>
  );
}

function Relatorios({ pid }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => { if (!ref.current?.contains(e.target)) setAberto(false); };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} className="rc-btn-secondary h-10" data-testid="relatorios">
        <Download className="w-4 h-4" /> Relatórios <ChevronDown className="w-4 h-4" />
      </button>
      {aberto && (
        <div className="absolute right-0 top-full mt-1.5 z-30 w-56 rounded-xl bg-rc-raised p-1.5 shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_16px_40px_-16px_rgba(0,0,0,0.8)]">
          <PdfBtn pid={pid} tipo="anamnese" label="Anamnese" bloco />
          <PdfBtn pid={pid} tipo="antropometria" label="Antropometria" bloco />
          <PdfBtn pid={pid} tipo="exames" label="Exames" bloco />
        </div>
      )}
    </div>
  );
}

function PdfBtn({ pid, tipo, label, bloco }) {
  const [loading, setLoading] = useState(false);
  const download = async () => {
    setLoading(true);
    try {
      const r = await api.get(`/patients/${pid}/relatorios/${tipo}`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([r.data], { type: "application/pdf" }));
      const a = document.createElement("a"); a.href = url; a.download = `${tipo}.pdf`;
      document.body.appendChild(a); a.click(); a.remove(); window.URL.revokeObjectURL(url);
    } catch { toast.error(`Erro ao gerar PDF de ${tipo}`); }
    finally { setLoading(false); }
  };
  return (
    <button onClick={download} disabled={loading} className={`rc-btn-ghost text-[12.5px] px-2.5 py-1.5 ${bloco ? "w-full justify-start" : ""}`}>
      {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" strokeWidth={1.75} />} {label}
    </button>
  );
}

function idadeAnosMeses(dataNascimento) {
  if (!dataNascimento) return null;
  const nasc = new Date(`${String(dataNascimento).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(nasc.getTime())) return null;
  const hoje = new Date();
  let meses = (hoje.getFullYear() - nasc.getFullYear()) * 12 + (hoje.getMonth() - nasc.getMonth());
  if (hoje.getDate() < nasc.getDate()) meses -= 1;
  if (meses < 0) return null;
  const anos = Math.floor(meses / 12);
  const resto = meses % 12;
  return `${anos} ${anos === 1 ? "ano" : "anos"}${resto ? ` e ${resto} ${resto === 1 ? "mês" : "meses"}` : ""}`;
}

const dadosPessoaisDe = (p) => ({
  nome: p.nome || "",
  data_nascimento: p.data_nascimento ? String(p.data_nascimento).slice(0, 10) : "",
  email: p.email || "",
  telefone: p.telefone || "",
  sexo: ["F", "M"].includes(p.sexo) ? p.sexo : "",
  gestante: Boolean(p.gestante),
  atleta: Boolean(p.atleta),
  fase_treino: p.fase_treino || "",
  usa_esteroides: Boolean(p.usa_esteroides),
  altura: p.altura != null ? String(p.altura) : "",
  peso: p.peso != null ? String(p.peso).replace(".", ",") : "",
  objetivo: p.objetivo || "",
  objetivos: p.objetivos?.length ? p.objetivos : p.objetivo ? [p.objetivo] : [],
  data_primeira_consulta: p.data_primeira_consulta || (p.created_at ? String(p.created_at).slice(0, 10) : ""),
  observacoes: p.observacoes || "",
});

function DadosPessoais({ patient, reload }) {
  const [form, setForm] = useState(() => dadosPessoaisDe(patient));
  const [saving, setSaving] = useState(false);
  const original = useMemo(() => dadosPessoaisDe(patient), [patient]);
  const alterado = JSON.stringify(form) !== JSON.stringify(original);
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const idadeTexto = idadeAnosMeses(form.data_nascimento);

  useEffect(() => { setForm(dadosPessoaisDe(patient)); }, [patient]);

  const save = async () => {
    if (form.nome.trim().length < 2) {
      toast.error("Informe o nome do paciente.");
      return;
    }
    setSaving(true);
    try {
      await api.patch(`/patients/${patient.id}`, {
        ...form,
        nome: form.nome.trim(),
        email: form.email.trim() || null,
        telefone: form.telefone.trim(),
        data_nascimento: form.data_nascimento || null,
        data_primeira_consulta: form.data_primeira_consulta || null,
        sexo: form.sexo || null,
        gestante: form.sexo === "F" ? form.gestante : false,
        fase_treino: form.fase_treino || null,
        altura: form.altura.trim() ? Math.round(Number(form.altura.replace(",", "."))) || null : null,
        peso: form.peso.trim() ? Number(form.peso.replace(",", ".")) || null : null,
      });
      toast.success("Dados pessoais salvos.");
      reload?.();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="evo-card p-5" data-testid="anamnese-dados-pessoais">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="evo-h3">Dados pessoais</h3>
          <p className="mt-1 text-xs text-gray-500">Identificação e contato do paciente. As alterações também atualizam o cabeçalho e o cadastro.</p>
        </div>
        {alterado && (
          <button type="button" onClick={() => setForm(original)} className="evo-btn-ghost text-xs"><X className="w-3 h-3" /> Desfazer</button>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="block sm:col-span-2">
          <span className="evo-label">Nome do paciente</span>
          <input className="evo-input" value={form.nome} onChange={(e) => set("nome", e.target.value)} data-testid="dp-nome" />
        </label>
        <label className="block">
          <span className="evo-label">Data de nascimento</span>
          <input type="date" className="evo-input" value={form.data_nascimento} onChange={(e) => set("data_nascimento", e.target.value)} data-testid="dp-nascimento" />
          <span className="block text-[11px] text-gray-500 mt-1 h-4">{idadeTexto || ""}</span>
        </label>
        <label className="block">
          <span className="evo-label">Data da 1ª consulta</span>
          <input type="date" className="evo-input" value={form.data_primeira_consulta} onChange={(e) => set("data_primeira_consulta", e.target.value)} />
        </label>
        <label className="block sm:col-span-2">
          <span className="evo-label">E-mail</span>
          <input type="email" className="evo-input" value={form.email} onChange={(e) => set("email", e.target.value)} data-testid="dp-email" />
        </label>
        <label className="block">
          <span className="evo-label">Telefone / WhatsApp</span>
          <input type="tel" className="evo-input" value={form.telefone} onChange={(e) => set("telefone", e.target.value)} placeholder="(11) 90000-0000" data-testid="dp-telefone" />
        </label>
        <label className="block">
          <span className="evo-label">Sexo biológico</span>
          <select className="evo-input" value={form.sexo} onChange={(e) => set("sexo", e.target.value)} data-testid="dp-sexo">
            <option value="">Aguardando o formulário</option>
            <option value="F">Feminino</option>
            <option value="M">Masculino</option>
          </select>
        </label>
        <div className="block sm:col-span-2 lg:col-span-4">
          <span className="evo-label">Objetivos <span className="normal-case tracking-normal font-normal text-gray-500">· vêm do formulário; ajuste se precisar (★ = principal)</span></span>
          <SeletorObjetivos valor={form.objetivos} principal={form.objetivo} onChange={(lista, princ) => setForm((f) => ({ ...f, objetivos: lista, objetivo: princ }))} />
        </div>
        <label className="block">
          <span className="evo-label">Estatura (cm)</span>
          <input className="evo-input" inputMode="numeric" value={form.altura} onChange={(e) => set("altura", e.target.value)} placeholder="ex.: 178" data-testid="dp-altura" />
        </label>
        <label className="block">
          <span className="evo-label">Peso atual (kg)</span>
          <input className="evo-input" inputMode="decimal" value={form.peso} onChange={(e) => set("peso", e.target.value)} placeholder="ex.: 82,5" data-testid="dp-peso" />
        </label>
        <label className="block">
          <span className="evo-label">Atleta</span>
          <select className="evo-input" value={form.atleta ? "sim" : "nao"} onChange={(e) => set("atleta", e.target.value === "sim")} data-testid="dp-atleta">
            <option value="nao">Não</option>
            <option value="sim">Sim</option>
          </select>
          <span className="block text-[11px] text-gray-500 mt-1">Define o critério de cor das dobras cutâneas.</span>
        </label>
        <label className="block">
          <span className="evo-label">Fase</span>
          <select className="evo-input" value={form.fase_treino} onChange={(e) => set("fase_treino", e.target.value)} data-testid="dp-fase">
            <option value="">Não definida</option>
            <option value="off">Off-season</option>
            <option value="cutting">Cutting</option>
          </select>
          <span className="block text-[11px] text-gray-500 mt-1">Escolhe a tabela de % de gordura do atleta e sugere o objetivo dos macros.</span>
        </label>
        <label className="block">
          <span className="evo-label">Uso de esteroides</span>
          <select className="evo-input" value={form.usa_esteroides ? "sim" : "nao"} onChange={(e) => set("usa_esteroides", e.target.value === "sim")} data-testid="dp-esteroides">
            <option value="nao">Não</option>
            <option value="sim">Sim</option>
          </select>
          <span className="block text-[11px] text-gray-500 mt-1">Campo sensível: visível só para você (não sai no PDF nem no app do paciente).</span>
        </label>
        {form.sexo === "F" && (
          <label className="block">
            <span className="evo-label">Gestante</span>
            <select className="evo-input" value={form.gestante ? "sim" : "nao"} onChange={(e) => set("gestante", e.target.value === "sim")}>
              <option value="nao">Não</option>
              <option value="sim">Sim</option>
            </select>
          </label>
        )}
        <label className="block sm:col-span-2 lg:col-span-4">
          <span className="evo-label">Observações</span>
          <textarea
            className="evo-input min-h-[160px] leading-relaxed resize-y"
            value={form.observacoes}
            onChange={(e) => set("observacoes", e.target.value)}
            placeholder={"Anote aqui qualquer informação relevante. Ex.:\n7:30 - 25g de farinha de aveia + whey + geleia + café\n9:00 - treino\n4x dias de treino"}
            data-testid="dp-observacoes"
          />
        </label>
      </div>
      <div className="flex justify-end mt-4">
        <button type="button" onClick={save} disabled={saving || !alterado} className="evo-btn-primary" data-testid="dp-salvar">
          <Save className="w-4 h-4" /> {saving ? "Salvando..." : "Salvar dados pessoais"}
        </button>
      </div>
    </section>
  );
}

// Anamnese = status do formulário com alertas + Bloco 1 (dados pessoais, no card) + blocos do formulário.
function Anamnese({ d, reload }) {
  return (
    <div className="space-y-3">
      <DadosPessoais patient={d.patient} reload={reload} />
      <FormularioStatus d={d} reload={reload} />
      <AnamneseBlocos pacienteId={d.patient.id} sexoPaciente={d.patient.sexo} inicial={d.anamnese_v2} />
    </div>
  );
}

function IATab({ d, reload }) {
  const [loading, setLoading] = useState(false);
  const last = d.ai_analyses?.[0];
  const run = async () => {
    setLoading(true);
    try {
      await api.post(`/patients/${d.patient.id}/analysis`);
      toast.success("Análise gerada!");
      reload();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally { setLoading(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-400">A IA gera um diagnóstico estruturado com base na anamnese e na avaliação mais recente.</p>
        <button data-testid="run-analysis" onClick={run} disabled={loading} className="evo-btn-primary">
          <Brain className="w-4 h-4" /> {loading ? "Analisando..." : last ? "Gerar nova análise" : "Gerar análise"}
        </button>
      </div>
      {!last && <div className="evo-card p-8 text-gray-400 text-sm">Nenhuma análise ainda. Clique em <strong>Gerar análise</strong>.</div>}
      {last && (
        <div className="evo-card p-6 prose prose-invert max-w-none">
          <div className="text-xs text-gray-500 mb-2">{new Date(last.created_at).toLocaleString("pt-BR")}</div>
          <div className="whitespace-pre-wrap text-gray-200 text-sm leading-relaxed">{last.content}</div>
        </div>
      )}
    </div>
  );
}

function AdequacaoClinicaLegado({ d }) {
  const pid = d.patient.id;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get(`/patients/${pid}/adequacao`)
      .then((res) => { if (active) setData(res.data); })
      .catch(() => { if (active) setData(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [pid]);

  if (loading) return <div className="evo-card p-8 text-gray-400 text-sm">Carregando análises...</div>;

  const plano = data?.plano;
  const recordatorio = data?.recordatorio;
  const comparativo = data?.comparativo || [];
  const dri = data?.dri_relevantes || [];

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="evo-card p-5">
          <div className="text-[10px] uppercase tracking-wider text-gray-500">Plano base</div>
          {plano ? (
            <>
              <div className="text-lg font-semibold mt-1">{plano.titulo || "Plano manual"}</div>
              <div className="text-xs text-gray-500 mt-1">Meta kcal: {plano.meta_kcal || "—"} · Energia do plano: {plano.totais_dia?.energia_kcal || 0} kcal</div>
            </>
          ) : <div className="text-sm text-gray-500 mt-2">Nenhum plano manual encontrado.</div>}
        </div>
        <div className="evo-card p-5">
          <div className="text-[10px] uppercase tracking-wider text-gray-500">Recordatório base</div>
          {recordatorio ? (
            <>
              <div className="text-lg font-semibold mt-1">{recordatorio.data || "—"}</div>
              <div className="text-xs text-gray-500 mt-1">Energia do dia: {recordatorio.totais_dia?.energia_kcal || 0} kcal · {recordatorio.finalizado ? "Finalizado" : "Rascunho"}</div>
            </>
          ) : <div className="text-sm text-gray-500 mt-2">Nenhum recordatório encontrado.</div>}
        </div>
      </div>

      {plano && recordatorio ? (
        <div className="grid xl:grid-cols-5 gap-4">
          <div className="xl:col-span-3 evo-card p-5">
            <h3 className="evo-h3 mb-4">Adequação do recordatório versus plano</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              {comparativo.map((item) => (
                <div key={item.codigo} className="rounded-lg border border-white/[0.06] bg-evo-bg p-3">
                  <div className="text-[10px] uppercase tracking-wider text-gray-500">{item.codigo.replaceAll("_", " ")}</div>
                  <div className="flex items-end justify-between gap-2 mt-2">
                    <div>
                      <div className="text-xs text-gray-500">Plano</div>
                      <div className="font-semibold">{item.plano}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500">Recordatório</div>
                      <div className="font-semibold">{item.recordatorio}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-gray-500">Aderência</div>
                      <div className={`font-semibold ${item.delta > 0 ? "text-evo-coral" : item.delta < 0 ? "text-blue-400" : "text-evo-teal"}`}>{item.pct_vs_plano != null ? `${item.pct_vs_plano}%` : "—"}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="xl:col-span-2 evo-card p-5">
            <h3 className="evo-h3 mb-4">DRIs relevantes</h3>
            {dri.length === 0 ? (
              <div className="text-sm text-gray-500">Sem adequações calculadas no último recordatório.</div>
            ) : (
              <div className="space-y-2">
                {dri.map((item) => (
                  <div key={item.nutriente} className="rounded-lg border border-white/[0.06] bg-evo-bg p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold">{item.label}</div>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold uppercase ${item.status === "baixo" ? BADGE.baixo : item.status === "alto" ? BADGE.alto : BADGE.normal}`}>
                        {item.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-gray-500 mt-1">
                      {item.valor_recordatorio} / {item.recomendacao || "—"} {item.tipo_dri ? `· ${item.tipo_dri}` : ""}
                    </div>
                    <div className="text-xs mt-1 text-white">{item.pct_adequacao != null ? `${item.pct_adequacao}% de adequação` : "Sem referência"}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="evo-card p-8 text-gray-400 text-sm">Cadastre ao menos um plano manual e um recordatório para liberar a leitura de adequação.</div>
      )}
    </div>
  );
}

const DOBRAS_FIELDS = {
  pollock7: ["subescapular","triceps","peitoral","axilar","suprailiaca","abdominal","coxa"],
  pollock3_M: ["peitoral","abdominal","coxa"],
  pollock3_F: ["triceps","suprailiaca","coxa"],
  faulkner: ["triceps","subescapular","suprailiaca","abdominal"],
};
const PERIM_FIELDS = [
  ["braco_relaxado_d","Braco Rel. D"],["cintura","Cintura"],["abdomen","Abdômen"],
  ["quadril","Quadril"],["coxa_d","Coxa D"],["panturrilha_d","Panturrilha D"],
  ["torax","Tórax"],["pescoco","Pescoço"],
];

export function AntropometriaLegado({ d, reload }) {
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    peso: d.patient.peso || "", altura: d.patient.altura || "",
    idade: 30, sexo: d.patient.sexo || "F", sexo_num: d.patient.sexo === "M" ? 1 : 2,
    gestante: false, ig_semanas: "",
    nivel_atividade: 1.55, objetivo: d.patient.objetivo || "manutencao",
    protocolo_dobras: "pollock3", protocolo_tmb: "mifflin_st_jeor",
    dobras: {}, perimetria: {}, bioimpedancia: {},
  });
  const set = (k, v) => setForm((s) => ({ ...s, [k]: v }));
  const setD = (k, v) => setForm((s) => ({ ...s, dobras: { ...s.dobras, [k]: v } }));
  const setP = (k, v) => setForm((s) => ({ ...s, perimetria: { ...s.perimetria, [k]: v } }));
  const setB = (k, v) => setForm((s) => ({ ...s, bioimpedancia: { ...s.bioimpedancia, [k]: v } }));

  const dobrasFields = useMemo(() => {
    if (form.protocolo_dobras === "pollock7") return DOBRAS_FIELDS.pollock7;
    if (form.protocolo_dobras === "pollock3") return form.sexo === "M" ? DOBRAS_FIELDS.pollock3_M : DOBRAS_FIELDS.pollock3_F;
    if (form.protocolo_dobras === "faulkner") return DOBRAS_FIELDS.faulkner;
    return [];
  }, [form.protocolo_dobras, form.sexo]);

  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        peso: parseFloat(form.peso), altura: parseFloat(form.altura),
        idade: parseInt(form.idade), sexo: form.sexo,
        sexo_num: form.sexo === "M" ? 1 : 2,
        gestante: form.gestante,
        ig_semanas: form.ig_semanas ? parseInt(form.ig_semanas) : null,
        nivel_atividade: parseFloat(form.nivel_atividade), objetivo: form.objetivo,
        protocolo_dobras: form.protocolo_dobras, protocolo_tmb: form.protocolo_tmb,
        dobras: Object.fromEntries(Object.entries(form.dobras).map(([k, v]) => [k, parseFloat(v) || 0])),
        perimetria: Object.fromEntries(Object.entries(form.perimetria).filter(([,v]) => v).map(([k, v]) => [k, parseFloat(v)])),
        bioimpedancia: Object.fromEntries(Object.entries(form.bioimpedancia).filter(([,v]) => v !== "" && v != null).map(([k, v]) => [k, parseFloat(v)])),
      };
      const { data } = editingId
        ? await api.put(`/patients/${d.patient.id}/evaluations/${editingId}`, payload)
        : await api.post(`/patients/${d.patient.id}/evaluations-v2`, payload);
      toast.success(`${editingId ? "Avaliação atualizada" : "Avaliação salva"}. IMC: ${data.composicao.imc} (${data.composicao.imc_classificacao})`);
      setEditingId(null);
      reload();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally { setSaving(false); }
  };

  const evaluations = d.evaluations || [];
  const last = evaluations[0];
  const comp = last?.composicao || {};
  const chartData = [...evaluations].reverse().map((e, i) => ({
    name: `Av${i + 1}`, peso: e.peso,
    pct_gordura: e.composicao?.pct_gordura,
    massa_magra: e.composicao?.massa_magra,
  }));

  const editEvaluation = (evaluation) => {
    setEditingId(evaluation.id);
    setForm({
      peso: evaluation.peso ?? "", altura: evaluation.altura ?? "", idade: evaluation.idade ?? 30,
      sexo: evaluation.sexo || "F", sexo_num: evaluation.sexo === "M" ? 1 : 2,
      gestante: Boolean(evaluation.gestante), ig_semanas: evaluation.ig_semanas ?? "",
      nivel_atividade: evaluation.nivel_atividade ?? 1.55, objetivo: evaluation.objetivo || "manutencao",
      protocolo_dobras: evaluation.protocolo_dobras || "pollock3", protocolo_tmb: evaluation.protocolo_tmb || "mifflin_st_jeor",
      dobras: evaluation.dobras || {}, perimetria: evaluation.perimetria || {}, bioimpedancia: evaluation.bioimpedancia || {},
    });
  };

  const deleteEvaluation = async (evaluation) => {
    if (!window.confirm("Excluir esta avaliação antropométrica?")) return;
    try {
      await api.delete(`/patients/${d.patient.id}/evaluations/${evaluation.id}`);
      toast.success("Avaliação excluída.");
      if (editingId === evaluation.id) setEditingId(null);
      reload();
    } catch (error) { toast.error(formatApiError(error.response?.data?.detail)); }
  };

  return (
    <div className="grid lg:grid-cols-5 gap-5">
      <div className="lg:col-span-3 space-y-4">
        <div className="evo-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="evo-h3">{editingId ? "Editar avaliação" : "Nova avaliação"}</h3>
            {editingId && <button onClick={() => setEditingId(null)} className="evo-btn-ghost text-xs"><X className="w-3 h-3" /> Cancelar edição</button>}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Inp l="Peso (kg)" v={form.peso} onChange={(v) => set("peso", v)} t="number" tid="anth-peso" />
            <Inp l="Altura (cm)" v={form.altura} onChange={(v) => set("altura", v)} t="number" tid="anth-altura" />
            <Inp l="Idade" v={form.idade} onChange={(v) => set("idade", v)} t="number" tid="anth-idade" />
            <Sel l="Sexo" v={form.sexo} onChange={(v) => set("sexo", v)} opts={[["M","Masculino"],["F","Feminino"]]} tid="anth-sexo" />
            <Sel l="Protocolo TMB" v={form.protocolo_tmb} onChange={(v) => set("protocolo_tmb", v)}
              opts={[["mifflin_st_jeor","Mifflin St Jeor"],["harris_benedict_1984","Harris-Benedict 1984"],["harris_benedict_1919","Harris-Benedict 1919"],["fao_who_1985","FAO/WHO 1985"],["fao_who_2004","FAO/WHO 2004"],["cunningham","Cunningham"],["tinsley_peso","Tinsley Peso"]]} tid="anth-tmb" />
            <Sel l="Nível atividade" v={form.nivel_atividade} onChange={(v) => set("nivel_atividade", v)}
              opts={[[1.2,"Sedentário"],[1.375,"Leve"],[1.55,"Moderado"],[1.725,"Intenso"],[1.9,"Atleta"]]} tid="anth-atividade" />
          </div>
          <div className="flex items-center gap-3 mt-3">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={form.gestante} onChange={(e) => set("gestante", e.target.checked)} className="w-4 h-4" />
              Gestante
            </label>
            {form.gestante && (
              <Inp l="IG (semanas)" v={form.ig_semanas} onChange={(v) => set("ig_semanas", v)} t="number" tid="anth-ig" />
            )}
          </div>

          <div className="mt-5">
            <label className="evo-label">Protocolo de dobras</label>
            <div className="flex gap-2 flex-wrap">
              {[["pollock7","Pollock 7"],["pollock3","Pollock 3"],["faulkner","Faulkner"]].map(([k, l]) => (
                <button key={k} data-testid={`proto-${k}`} onClick={() => set("protocolo_dobras", k)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${form.protocolo_dobras === k ? "bg-evo-purple/20 border-evo-purple/40 text-white" : "border-white/[0.08] text-gray-300 hover:border-white/[0.2]"}`}>
                  {l}
                </button>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
              {dobrasFields.map((k) => (
                <Inp key={k} l={`${k} (mm)`} v={form.dobras[k] || ""} onChange={(v) => setD(k, v)} t="number" tid={`dobra-${k}`} />
              ))}
            </div>
          </div>

          <div className="mt-5">
            <div className="evo-label">Perimetria (cm)</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {PERIM_FIELDS.map(([k, l]) => (
                <Inp key={k} l={l} v={form.perimetria[k] || ""} onChange={(v) => setP(k, v)} t="number" tid={`perim-${k}`} />
              ))}
            </div>
          </div>

          <div className="mt-5">
            <div className="evo-label">Bioimpedância (opcional)</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <Inp l="% Gordura" v={form.bioimpedancia.pct_gordura || ""} onChange={(v) => setB("pct_gordura", v)} t="number" />
              <Inp l="Massa Magra (kg)" v={form.bioimpedancia.massa_magra_kg || ""} onChange={(v) => setB("massa_magra_kg", v)} t="number" />
              <Inp l="% Água corporal" v={form.bioimpedancia.agua_corporal_pct || ""} onChange={(v) => setB("agua_corporal_pct", v)} t="number" />
              <Inp l="Gordura Visceral" v={form.bioimpedancia.gordura_visceral || ""} onChange={(v) => setB("gordura_visceral", v)} t="number" />
              <Inp l="% Músculo Esq." v={form.bioimpedancia.musculo_esqueletico_pct || ""} onChange={(v) => setB("musculo_esqueletico_pct", v)} t="number" />
            </div>
          </div>

          <button data-testid="save-evaluation" onClick={save} disabled={saving || !form.peso || !form.altura} className="evo-btn-primary mt-6 w-full">
            {saving ? "Calculando..." : editingId ? "Atualizar avaliação" : "Salvar avaliação"}
          </button>
        </div>
      </div>

      <div className="lg:col-span-2 space-y-4">
        <div className="evo-card p-5">
          <h3 className="evo-h3 mb-3">Resultados (última avaliação)</h3>
          {last ? (
            <div className="grid grid-cols-2 gap-2 text-sm">
              <Metric l="IMC" v={comp.imc} tag={comp.imc_classificacao} />
              <Metric l="Peso Ideal" v={comp.peso_ideal_min ? `${comp.peso_ideal_min}–${comp.peso_ideal_max} kg` : "—"} />
              <Metric l="TMB" v={comp.tmb ? `${comp.tmb} kcal` : "—"} />
              <Metric l="GET" v={comp.get_kcal ? `${comp.get_kcal} kcal` : "—"} />
              <Metric l="% Gordura" v={comp.pct_gordura ?? "—"} tag={comp.pct_gordura_classificacao} />
              <Metric l="Massa Magra" v={comp.massa_magra ? `${comp.massa_magra} kg` : "—"} />
              <Metric l="Massa Gorda" v={comp.massa_gorda ? `${comp.massa_gorda} kg` : "—"} />
              <Metric l="Peso Residual" v={comp.peso_residual ? `${comp.peso_residual} kg` : "—"} />
              {comp.ic != null && <Metric l="Índice Conicidade" v={comp.ic} tag={comp.ic_classificacao} />}
              {comp.rcq != null && <Metric l="RCQ" v={comp.rcq} tag={comp.rcq_risco ? "Risco" : "Normal"} />}
              {comp.amb != null && <Metric l="AMB (cm²)" v={comp.amb} />}
              {comp.agb != null && <Metric l="AGB (cm²)" v={comp.agb} />}
              {comp.bioimpedancia?.agua_corporal_pct != null && <Metric l="% Água" v={`${comp.bioimpedancia.agua_corporal_pct}%`} />}
              {comp.bioimpedancia?.gordura_visceral != null && <Metric l="Gordura Visceral" v={comp.bioimpedancia.gordura_visceral} />}
              {comp.bioimpedancia?.musculo_esqueletico_pct != null && <Metric l="% Músculo" v={`${comp.bioimpedancia.musculo_esqueletico_pct}%`} />}
              {comp.imc_gestacional_classificacao && (
                <Metric l="IMC Gestacional" v={comp.imc_gestacional_classificacao} />
              )}
            </div>
          ) : <div className="text-sm text-gray-500">Sem avaliação ainda.</div>}
        </div>

        <div className="evo-card p-5">
          <h3 className="evo-h3 mb-4">Evolução</h3>
          {chartData.length === 0 ? (
            <div className="text-sm text-gray-500">Adicione avaliações para ver a evolução.</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="2 4" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="name" stroke="#4C5766" tick={{ fill: "#8A97A6" }} tickLine={false} axisLine={false} fontSize={11} />
                <YAxis stroke="#4C5766" tick={{ fill: "#8A97A6" }} tickLine={false} axisLine={false} fontSize={11} width={40} />
                <Tooltip contentStyle={{ background: "#161C25", border: "none", boxShadow: "0 0 0 1px rgba(255,255,255,0.08), 0 16px 40px -16px rgba(0,0,0,0.8)", borderRadius: 10, fontSize: 12 }} labelStyle={{ color: "#AEB8C4" }} cursor={{ stroke: "rgba(255,255,255,0.12)" }} />
                <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: "#AEB8C4" }} />
                <Line type="monotone" dataKey="peso" stroke="#4DA6FF" strokeWidth={2.5} dot={{ r: 3, strokeWidth: 0, fill: "#4DA6FF" }} activeDot={{ r: 5, strokeWidth: 0 }} />
                <Line type="monotone" dataKey="pct_gordura" stroke="#FFA53B" strokeWidth={2.5} dot={{ r: 3, strokeWidth: 0, fill: "#FFA53B" }} activeDot={{ r: 5, strokeWidth: 0 }} />
                <Line type="monotone" dataKey="massa_magra" stroke="#0081FD" strokeWidth={2.5} dot={{ r: 3, strokeWidth: 0, fill: "#0081FD" }} activeDot={{ r: 5, strokeWidth: 0 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}

function Inp({ l, v, onChange, t = "text", tid }) {
  return (
    <div>
      <label className="evo-label">{l}</label>
      <input data-testid={tid} type={t} className="evo-input" value={v} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
function Sel({ l, v, onChange, opts, tid }) {
  return (
    <div>
      <label className="evo-label">{l}</label>
      <select data-testid={tid} className="evo-input" value={v} onChange={(e) => onChange(e.target.value)}>
        {opts.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}
      </select>
    </div>
  );
}
function Metric({ l, v, tag }) {
  return (
    <div className="p-3 rounded-lg bg-evo-bg border border-white/[0.04]">
      <div className="text-[10px] uppercase tracking-wider text-gray-500">{l}</div>
      <div className="font-display text-xl font-semibold mt-1">{v}</div>
      {tag && <div className="text-[10px] mt-1 text-evo-teal">{tag}</div>}
    </div>
  );
}

function PlanoAlimentarLegado({ d, reload }) {
  const [subTab, setSubTab] = useState("manual");
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {[["manual","Plano Manual"],["ia","IA"]].map(([k,l]) => (
          <button key={k} onClick={() => setSubTab(k)}
            className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-all ${subTab===k?"bg-evo-purple/15 text-white border-evo-purple/40":"border-white/[0.06] text-gray-400 hover:text-white"}`}>
            {l}
          </button>
        ))}
      </div>
      {subTab === "manual" && <PlanoManual d={d} reload={reload} />}
      {subTab === "ia" && <PlanoIA d={d} reload={reload} />}
    </div>
  );
}

function PlanoIA({ d, reload }) {
  const [obj, setObj] = useState(d.patient.objetivo || "manutencao");
  const [restr, setRestr] = useState("");
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const last = d.meal_plans?.[0];

  const gen = async () => {
    setLoading(true);
    try {
      await api.post(`/patients/${d.patient.id}/meal-plan`, { objetivo: obj, restricoes: restr });
      toast.success("Plano gerado pela IA!");
      reload();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally { setLoading(false); }
  };

  const downloadPdf = async () => {
    if (!last) return;
    setDownloading(true);
    try {
      const r = await api.get(`/patients/${d.patient.id}/meal-plan/${last.id}/pdf`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([r.data], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `evonut-plano-${(d.patient.nome || "paciente").toLowerCase().replace(/\s+/g, "-")}-v${last.version}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      window.URL.revokeObjectURL(url);
      toast.success("PDF baixado");
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Falha ao gerar PDF");
    } finally { setDownloading(false); }
  };

  return (
    <div className="space-y-4">
      <div className="evo-card p-5 grid sm:grid-cols-3 gap-3 items-end">
        <div>
          <label className="evo-label">Objetivo</label>
          <select data-testid="plan-obj" className="evo-input" value={obj} onChange={(e) => setObj(e.target.value)}>
            <option value="emagrecimento">Emagrecimento</option>
            <option value="manutencao">Manutenção</option>
            <option value="hipertrofia">Hipertrofia</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="evo-label">Restrições / preferências</label>
          <input data-testid="plan-restr" className="evo-input" value={restr} onChange={(e) => setRestr(e.target.value)} placeholder="Ex.: sem lactose, vegetariano..." />
        </div>
        <div className="sm:col-span-3">
          <button data-testid="generate-plan" onClick={gen} disabled={loading} className="evo-btn-primary w-full">
            <Utensils className="w-4 h-4" /> {loading ? "Gerando plano..." : last ? "Gerar nova versão" : "Gerar plano com IA"}
          </button>
        </div>
      </div>

      {!last && <div className="evo-card p-8 text-gray-400 text-sm">Nenhum plano ainda. Cadastre uma avaliação física e clique em <strong>Gerar plano</strong>.</div>}

      {last && (
        <div className="evo-card p-6 print:bg-white print:text-black">
          <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
            <div>
              <div className="text-xs text-gray-500">Versão {last.version} · {new Date(last.created_at).toLocaleString("pt-BR")}</div>
              <h3 className="evo-h3 mt-1">Plano alimentar — {last.kcal_total} kcal/dia</h3>
            </div>
            <div className="flex gap-2">
              <button data-testid="download-plan-pdf" onClick={downloadPdf} disabled={downloading} className="evo-btn-primary text-sm">
                <Download className="w-4 h-4" /> {downloading ? "Gerando..." : "Baixar PDF"}
              </button>
              <button data-testid="print-plan" onClick={() => window.print()} className="evo-btn-secondary text-sm">
                <Printer className="w-4 h-4" /> Imprimir
              </button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 mb-5">
            <Macro l="Proteína" v={`${last.proteina_g} g`} pct={last.ptn_pct} color="purple" />
            <Macro l="Carboidrato" v={`${last.carboidrato_g} g`} pct={last.cho_pct} color="teal" />
            <Macro l="Gordura" v={`${last.gordura_g} g`} pct={last.lip_pct} color="amber" />
          </div>
          <div className="whitespace-pre-wrap text-sm text-gray-200 leading-relaxed">{last.content}</div>
        </div>
      )}
    </div>
  );
}

function Macro({ l, v, pct, color }) {
  const map = { purple: "from-evo-purple/20 to-evo-purple/5 text-evo-purple", teal: "from-evo-teal/20 to-evo-teal/5 text-evo-teal", amber: "from-evo-amber/20 to-evo-amber/5 text-evo-amber" };
  return (
    <div className={`p-4 rounded-lg bg-gradient-to-br ${map[color]} border border-white/[0.06]`}>
      <div className="text-[10px] uppercase tracking-wider opacity-70">{l}</div>
      <div className="font-display text-2xl font-semibold mt-1 text-white">{v}</div>
      <div className="text-xs mt-1">{pct}%</div>
    </div>
  );
}

// ── Plano Manual ─────────────────────────────────────────────────

const REFEICOES_PADRAO = ["Café da manhã","Lanche da manhã","Almoço","Lanche da tarde","Jantar","Ceia"];

const GRUPOS_FILTRO = [
  "Carnes e Proteínas","Cereais, Raízes, Tubérculos e Frutos",
  "Feijão e Leguminosas","Frutas","Frutas Oleosas","Leite e Derivados",
  "Vegetais A (livres para o consumo)","Vegetais B","Fibras A","Fibras B",
  "Oleaginosas e Sementes","Óleos e Gorduras","Pães e Variedades",
  "Sucos Naturais e Integrais","Livres","Outros",
];

function FoodSearchModal({ refNome, onSelect, onClose }) {
  const [q, setQ] = useState("");
  const [grupo, setGrupo] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => { setTimeout(() => inputRef.current?.focus(), 60); }, []);

  useEffect(() => {
    if (q.length < 2 && !grupo) { setResults([]); return; }
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: "30" });
        if (q.length >= 2) params.set("q", q);
        if (grupo) params.set("grupo", grupo);
        const { data } = await api.get(`/alimentos?${params}`);
        setResults(data.items ?? data);
      } catch {} finally { setLoading(false); }
    }, 280);
    return () => clearTimeout(t);
  }, [q, grupo]);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-xl flex flex-col bg-[#0C1018] border border-white/[0.1] rounded-t-3xl sm:rounded-2xl shadow-[0_32px_80px_-8px_rgba(0,0,0,0.8)] max-h-[90vh] sm:max-h-[74vh]">
        {/* Handle mobile */}
        <div className="flex justify-center pt-3 pb-1 sm:hidden shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/[0.15]" />
        </div>

        {/* Context label */}
        <div className="px-5 pt-2 pb-1 sm:pt-4 shrink-0">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#3DA0FF]">{refNome}</p>
        </div>

        {/* Search bar */}
        <div className="px-4 pb-3 shrink-0">
          <div className="flex items-center gap-3 bg-white/[0.05] rounded-xl px-4 py-3 border border-white/[0.08] focus-within:border-[#0081FD]/50 focus-within:bg-white/[0.07] transition-all duration-200">
            <Search className="w-4 h-4 text-gray-500 shrink-0" />
            <input
              ref={inputRef}
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Buscar alimento..."
              className="flex-1 bg-transparent text-white placeholder-gray-600 text-sm outline-none"
            />
            {loading
              ? <Loader2 className="w-4 h-4 text-gray-600 animate-spin shrink-0" />
              : q && <button onClick={() => setQ("")} className="text-gray-600 hover:text-gray-300 transition-colors shrink-0"><X className="w-4 h-4" /></button>
            }
          </div>
        </div>

        {/* Group chips */}
        <div className="flex gap-1.5 px-4 pb-3 overflow-x-auto shrink-0" style={{scrollbarWidth:"none",msOverflowStyle:"none"}}>
          <button onClick={() => setGrupo("")}
            className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-bold transition-all border ${!grupo ? "bg-[#0081FD] text-black border-[#0081FD]" : "bg-white/[0.05] text-gray-400 hover:bg-white/[0.09] border-white/[0.08]"}`}
          >Todos</button>
          {GRUPOS_FILTRO.map(g => (
            <button key={g} onClick={() => setGrupo(g === grupo ? "" : g)}
              className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-bold transition-all border whitespace-nowrap ${grupo === g ? "bg-[#0081FD] text-black border-[#0081FD]" : "bg-white/[0.05] text-gray-400 hover:bg-white/[0.09] border-white/[0.08]"}`}
            >{g}</button>
          ))}
        </div>

        <div className="h-px bg-white/[0.06] shrink-0" />

        {/* Results */}
        <div className="overflow-y-auto flex-1">
          {results.length === 0 && !loading && (
            <div className="flex flex-col items-center justify-center py-12 text-gray-600 gap-2">
              <Search className="w-7 h-7 opacity-30" />
              <p className="text-sm">{(q.length >= 2 || grupo) ? "Nenhum resultado encontrado" : "Digite para buscar ou filtre por grupo"}</p>
            </div>
          )}
          {results.map(f => (
            <button key={f.id} onMouseDown={() => { onSelect(f); onClose(); }}
              className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-white/[0.04] border-b border-white/[0.04] text-left transition-colors group"
            >
              <div className="flex-1 min-w-0">
                <div className="text-sm text-white font-medium leading-snug truncate group-hover:text-[#3DA0FF] transition-colors">{f.nome}</div>
                <div className="text-[11px] text-gray-500 mt-0.5 truncate">
                  {f.grupo_display ?? f.grupo ?? f.categoria ?? "—"}
                  {f.fonte ? <span className="text-gray-700"> · {f.fonte}</span> : null}
                </div>
              </div>
              <div className="text-right shrink-0 pl-3">
                <div className="text-sm font-bold text-white tabular-nums">{f.energia_kcal_100g != null ? Math.round(f.energia_kcal_100g) : "—"}</div>
                <div className="text-[10px] text-gray-600">kcal/100g</div>
              </div>
            </button>
          ))}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/[0.06] flex items-center justify-between shrink-0">
          <p className="text-[11px] text-gray-600">{results.length > 0 ? `${results.length} resultado${results.length !== 1 ? "s" : ""}` : ""}</p>
          <button onClick={onClose} className="text-xs text-gray-500 hover:text-white transition-colors font-bold uppercase tracking-wider">Fechar</button>
        </div>
      </div>
    </div>
  );
}

async function loadFoodOperationalData(alimentoId) {
  const [measuresRes, equivalentsRes] = await Promise.allSettled([
    api.get(`/alimentos/${alimentoId}/medidas`),
    api.get(`/alimentos/${alimentoId}/equivalentes`),
  ]);
  const measures = measuresRes.status === "fulfilled" ? (measuresRes.value.data?.medidas || []) : [];
  const equivalents = equivalentsRes.status === "fulfilled" ? (equivalentsRes.value.data?.equivalentes || []) : [];
  return { measures, equivalents };
}

function dedupeMeasures(measures = [], fallbackMeasure = null, fallbackGrams = null) {
  const raw = [{ nome: "Gramas", gramas: 1 }, ...measures];
  if (fallbackMeasure && fallbackGrams) raw.push({ nome: fallbackMeasure, gramas: fallbackGrams });
  const seen = new Set();
  return raw.filter((item) => {
    const key = String(item?.nome || "").trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function gramsForMeasure(measures = [], measureName = "Gramas", quantity = 0, fallback = 0) {
  const qty = Number(quantity || 0);
  if (!qty) return 0;
  if (!measureName || String(measureName).toLowerCase() === "gramas") return qty;
  const found = measures.find((item) => String(item.nome || "").toLowerCase() === String(measureName).toLowerCase());
  if (!found) return fallback || qty;
  return Number(((Number(found.gramas || 0)) * qty).toFixed(2));
}

function sanitizePlanoDraft(draft) {
  return {
    titulo: draft.titulo,
    objetivo: draft.objetivo || null,
    meta_kcal: draft.meta_kcal || null,
    meta_proteina_g: draft.meta_proteina_g || null,
    meta_carboidrato_g: draft.meta_carboidrato_g || null,
    meta_lipidio_g: draft.meta_lipidio_g || null,
    orientacao_ids: draft.orientacao_ids || [],
    observacoes: draft.observacoes || "",
    refeicoes: (draft.refeicoes || []).map((ref) => ({
      nome: ref.nome,
      horario: ref.horario || "",
      meta_kcal: ref.meta_kcal || null,
      meta_pct: ref.meta_pct || null,
      alimentos: (ref.alimentos || []).map((item) => ({
        alimento_id: item.alimento_id,
        medida_nome: item.medida_nome || "Gramas",
        quantidade: Number(item.quantidade || 0),
        quantidade_g: Number(item.quantidade_g || 0),
        substituivel: item.substituivel !== false,
        observacao: item.observacao || "",
      })),
    })),
  };
}

function sanitizeRecordatorioDraft(draft) {
  return {
    data: draft.data,
    observacoes: draft.observacoes || "",
    finalizado: !!draft.finalizado,
    refeicoes: (draft.refeicoes || []).map((ref, index) => ({
      numero: ref.numero || index + 1,
      nome: ref.nome,
      horario: ref.horario || "",
      observacao: ref.observacao || "",
      itens: (ref.itens || []).map((item, itemIndex) => ({
        n: item.n || itemIndex + 1,
        alimento_id: item.alimento_id || null,
        alimento_nome: item.alimento_nome || "",
        medida_nome: item.medida_nome || "Gramas",
        quantidade: Number(item.quantidade || 0),
        quantidade_g: Number(item.quantidade_g || 0),
      })),
    })),
  };
}

function summarizeSnapshot(snapshot = {}) {
  const refeicoes = snapshot.refeicoes || [];
  const alimentos = refeicoes.reduce((acc, ref) => acc + (ref.alimentos || []).length, 0);
  return {
    titulo: snapshot.titulo || "Plano",
    meta_kcal: snapshot.meta_kcal ?? null,
    meta_proteina_g: snapshot.meta_proteina_g ?? null,
    meta_carboidrato_g: snapshot.meta_carboidrato_g ?? null,
    meta_lipidio_g: snapshot.meta_lipidio_g ?? null,
    refeicoes: refeicoes.length,
    alimentos,
    orientacoes: (snapshot.orientacao_ids || []).length,
    observacoes: snapshot.observacoes || "",
  };
}

function compareSnapshots(current = {}, previous = {}) {
  const labels = {
    titulo: "Título",
    meta_kcal: "Meta kcal",
    meta_proteina_g: "Proteína",
    meta_carboidrato_g: "Carboidratos",
    meta_lipidio_g: "Lipídios",
    refeicoes: "Refeições",
    alimentos: "Alimentos",
    orientacoes: "Orientações",
    observacoes: "Observações",
  };
  const changes = [];
  for (const key of Object.keys(labels)) {
    const a = current[key] ?? "";
    const b = previous[key] ?? "";
    if (String(a) !== String(b)) {
      changes.push({ field: labels[key], current: a || "—", previous: b || "—" });
    }
  }
  return changes;
}

function summarizeFoodItem(item = {}) {
  const nome = item.alimento_nome || item._nome || item.alimento_id || "Alimento";
  return `${nome} · ${item.quantidade_g ?? 0}g${item.medida_nome ? ` · ${item.medida_nome}` : ""}`;
}

function compareMealSnapshots(currentSnapshot = {}, previousSnapshot = {}) {
  const currentMeals = currentSnapshot.refeicoes || [];
  const previousMeals = previousSnapshot.refeicoes || [];
  const previousByMeal = new Map(previousMeals.map((meal) => [meal.nome || "", meal]));
  const diffs = [];

  for (const meal of currentMeals) {
    const prevMeal = previousByMeal.get(meal.nome || "") || { alimentos: [] };
    const currentFoods = meal.alimentos || [];
    const prevFoods = prevMeal.alimentos || [];
    const prevByFood = new Map(prevFoods.map((food) => [food.alimento_id || `${food.alimento_nome}-${food.medida_nome}`, food]));
    const currentByFood = new Map(currentFoods.map((food) => [food.alimento_id || `${food.alimento_nome}-${food.medida_nome}`, food]));

    const changes = [];
    for (const food of currentFoods) {
      const key = food.alimento_id || `${food.alimento_nome}-${food.medida_nome}`;
      const prevFood = prevByFood.get(key);
      if (!prevFood) {
        changes.push({ type: "added", label: summarizeFoodItem(food) });
        continue;
      }
      const gramsChanged = Number(food.quantidade_g || 0) !== Number(prevFood.quantidade_g || 0);
      const measureChanged = String(food.medida_nome || "") !== String(prevFood.medida_nome || "");
      if (gramsChanged || measureChanged) {
        changes.push({
          type: "changed",
          label: food.alimento_nome || food._nome || food.alimento_id,
          current: summarizeFoodItem(food),
          previous: summarizeFoodItem(prevFood),
        });
      }
    }
    for (const food of prevFoods) {
      const key = food.alimento_id || `${food.alimento_nome}-${food.medida_nome}`;
      if (!currentByFood.has(key)) {
        changes.push({ type: "removed", label: summarizeFoodItem(food) });
      }
    }
    if (changes.length > 0) {
      diffs.push({ meal: meal.nome || "Refeição", changes });
    }
  }

  for (const meal of previousMeals) {
    if (!currentMeals.find((current) => (current.nome || "") === (meal.nome || ""))) {
      diffs.push({
        meal: meal.nome || "Refeição",
        changes: [{ type: "removed_meal", label: `Refeição removida com ${(meal.alimentos || []).length} alimento(s)` }],
      });
    }
  }

  return diffs;
}

function PlanoManual({ d }) {
  const pid = d.patient.id;
  const [planos, setPlanos] = useState([]);
  const [sel, setSel] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [addTo, setAddTo] = useState(null); // refeição index
  const [eqOpen, setEqOpen] = useState(null);
  const [orientacoesCatalog, setOrientacoesCatalog] = useState([]);
  const [templates, setTemplates] = useState([]);

  const loadPlanos = async () => {
    try {
      const { data } = await api.get(`/patients/${pid}/planos-manuais`);
      setPlanos(data);
      if (data.length && !sel) setSel(data[0]);
    } catch {}
  };
  useEffect(() => {
    let active = true;
    api.get(`/patients/${pid}/planos-manuais`)
      .then(({ data }) => {
        if (!active) return;
        setPlanos(data);
        setSel((current) => current || data[0] || null);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [pid]);

  useEffect(() => {
    let active = true;
    api.get("/orientacoes")
      .then(({ data }) => {
        if (!active) return;
        setOrientacoesCatalog(data || []);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    api.get("/plano-templates")
      .then(({ data }) => {
        if (!active) return;
        setTemplates(data || []);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const newDraft = () => setDraft({
    titulo: "Plano Alimentar", objetivo: "", meta_kcal: "", meta_proteina_g: "", meta_carboidrato_g: "", meta_lipidio_g: "",
    orientacao_ids: [],
    refeicoes: REFEICOES_PADRAO.map(n => ({ nome: n, horario: "", meta_kcal: "", meta_pct: "", alimentos: [] })),
    observacoes: "",
  });

  const addFood = async (refIdx, alim) => {
    const operational = await loadFoodOperationalData(alim.id);
    const qtd = parseFloat(alim.porcao_padrao_g) || parseFloat(alim.quantidade_referencia_g) || 100;
    const measures = dedupeMeasures(operational.measures, alim.medida_caseira, qtd);
    const defaultMeasure = measures.find((item) => item.nome !== "Gramas")?.nome || "Gramas";
    const defaultQty = defaultMeasure === "Gramas"
      ? qtd
      : Math.max(1, Number((qtd / Number(measures.find((item) => item.nome === defaultMeasure)?.gramas || qtd)).toFixed(2)));
    setDraft(prev => {
      const refs = [...prev.refeicoes];
      refs[refIdx] = {
        ...refs[refIdx],
        alimentos: [...refs[refIdx].alimentos, {
          alimento_id: alim.id,
          medida_nome: defaultMeasure,
          quantidade: defaultMeasure === "Gramas" ? qtd : defaultQty,
          quantidade_g: defaultMeasure === "Gramas" ? qtd : gramsForMeasure(measures, defaultMeasure, defaultQty, qtd),
          _nome: alim.nome,
          _kcal100g: alim.energia_kcal_100g ?? null,
          _grupo: alim.grupo_display ?? alim.grupo ?? alim.categoria ?? null,
          _medidas: measures,
          _equivalentes: operational.equivalents || [],
        }],
      };
      return { ...prev, refeicoes: refs };
    });
  };

  const removeFood = (refIdx, fIdx) => {
    setDraft(prev => {
      const refs = [...prev.refeicoes];
      refs[refIdx] = { ...refs[refIdx], alimentos: refs[refIdx].alimentos.filter((_, i) => i !== fIdx) };
      return { ...prev, refeicoes: refs };
    });
  };

  const updateFoodQtd = (refIdx, fIdx, val) => {
    const v = Math.max(0, parseFloat(val) || 0);
    setDraft(prev => {
      const refs = [...prev.refeicoes];
      const alims = [...refs[refIdx].alimentos];
      const item = { ...alims[fIdx], quantidade: v };
      item.quantidade_g = gramsForMeasure(item._medidas, item.medida_nome, v, item.quantidade_g);
      alims[fIdx] = item;
      refs[refIdx] = { ...refs[refIdx], alimentos: alims };
      return { ...prev, refeicoes: refs };
    });
  };

  const updateFoodMeasure = (refIdx, fIdx, medidaNome) => {
    setDraft(prev => {
      const refs = [...prev.refeicoes];
      const alims = [...refs[refIdx].alimentos];
      const item = { ...alims[fIdx], medida_nome: medidaNome };
      const currentQty = Number(item.quantidade || item.quantidade_g || 0);
      item.quantidade_g = gramsForMeasure(item._medidas, medidaNome, currentQty, item.quantidade_g);
      alims[fIdx] = item;
      refs[refIdx] = { ...refs[refIdx], alimentos: alims };
      return { ...prev, refeicoes: refs };
    });
  };

  const applyEquivalent = async (refIdx, fIdx, eq) => {
    if (!eq?.alimento_id) {
      toast.error("Equivalente sem mapeamento para alimento do banco.");
      return;
    }
    const operational = await loadFoodOperationalData(eq.alimento_id);
    const measures = dedupeMeasures(operational.measures, eq.medida_nome, eq.quantidade);
    setDraft(prev => {
      const refs = [...prev.refeicoes];
      const alims = [...refs[refIdx].alimentos];
      const grams = gramsForMeasure(measures, eq.medida_nome || "Gramas", Number(eq.quantidade || 0), Number(eq.quantidade || 0));
      alims[fIdx] = {
        ...alims[fIdx],
        alimento_id: eq.alimento_id,
        medida_nome: eq.medida_nome || "Gramas",
        quantidade: Number(eq.quantidade || 0),
        quantidade_g: grams,
        _nome: eq.nome,
        _kcal100g: eq.energia_kcal_100g ?? null,
        _grupo: eq.grupo || null,
        _medidas: measures,
        _equivalentes: operational.equivalents || [],
      };
      refs[refIdx] = { ...refs[refIdx], alimentos: alims };
      return { ...prev, refeicoes: refs };
    });
    setEqOpen(null);
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload = sanitizePlanoDraft(draft);
      let saved;
      if (editMode && sel?.id) {
        const { data } = await api.put(`/patients/${pid}/planos-manuais/${sel.id}`, payload);
        saved = data;
      } else {
        const { data } = await api.post(`/patients/${pid}/planos-manuais`, payload);
        saved = data;
      }
      toast.success("Plano salvo!");
      setDraft(null); setEditMode(false);
      await loadPlanos();
      setSel(saved);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Erro ao salvar plano");
    } finally { setSaving(false); }
  };

  const deletePlano = async (pmid) => {
    if (!window.confirm("Excluir este plano?")) return;
    await api.delete(`/patients/${pid}/planos-manuais/${pmid}`);
    toast.success("Plano excluído");
    setSel(null); await loadPlanos();
  };

  const duplicatePlano = async (pmid) => {
    try {
      const { data } = await api.post(`/patients/${pid}/planos-manuais/${pmid}/duplicar`);
      toast.success("Plano duplicado");
      await loadPlanos();
      setSel(data);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Erro ao duplicar plano");
    }
  };

  const saveAsTemplate = async (pmid, titulo) => {
    const nome = window.prompt("Nome do template", `${titulo || "Plano"} - template`);
    if (!nome) return;
    try {
      const { data } = await api.post(`/patients/${pid}/planos-manuais/${pmid}/template`, { nome });
      toast.success("Template salvo");
      setTemplates((prev) => [data, ...prev.filter((item) => item.id !== data.id)]);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Erro ao salvar template");
    }
  };

  const applyTemplate = async (templateId) => {
    try {
      const { data } = await api.post(`/patients/${pid}/plano-templates/${templateId}/aplicar`);
      toast.success("Template aplicado ao paciente");
      await loadPlanos();
      setSel(data);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Erro ao aplicar template");
    }
  };

  const downloadPdf = async (pmid, nome) => {
    try {
      const r = await api.get(`/patients/${pid}/relatorios/plano-alimentar/${pmid}`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([r.data], { type: "application/pdf" }));
      const a = document.createElement("a"); a.href = url; a.download = `plano-${(nome||"").replace(/\s+/g,"-")}.pdf`;
      document.body.appendChild(a); a.click(); a.remove(); window.URL.revokeObjectURL(url);
    } catch { toast.error("Erro ao gerar PDF"); }
  };

  const hydrateDraftFromPlano = async (plano) => {
    const cache = new Map();
    const hydrateItem = async (item) => {
      const key = item.alimento_id;
      if (!cache.has(key)) cache.set(key, loadFoodOperationalData(key));
      const operational = await cache.get(key);
      const measures = dedupeMeasures(
        operational.measures,
        item.medida_nome,
        item.quantidade && item.quantidade_g ? Number(item.quantidade_g) / Number(item.quantidade) : item.quantidade_g
      );
      return {
        ...item,
        quantidade: item.quantidade ?? item.quantidade_g,
        medida_nome: item.medida_nome || "Gramas",
        _nome: item.alimento_nome || item.alimento_id,
        _kcal100g: item.quantidade_g ? Math.round((Number(item.nutrientes?.energia_kcal || 0) / Number(item.quantidade_g)) * 100) : null,
        _grupo: item.grupo || null,
        _medidas: measures,
        _equivalentes: operational.equivalents || [],
      };
    };
    const refs = [];
    for (const ref of (plano.refeicoes || [])) {
      const foods = [];
      for (const item of (ref.alimentos || [])) foods.push(await hydrateItem(item));
      refs.push({
        ...ref,
        meta_kcal: ref.meta_kcal || "",
        meta_pct: ref.meta_pct || "",
        alimentos: foods,
      });
    }
    return {
      ...plano,
      refeicoes: refs,
      meta_kcal: plano.meta_kcal || "",
      meta_proteina_g: plano.meta_proteina_g || "",
      meta_carboidrato_g: plano.meta_carboidrato_g || "",
      meta_lipidio_g: plano.meta_lipidio_g || "",
      orientacao_ids: plano.orientacao_ids || [],
      observacoes: plano.observacoes || "",
    };
  };

  // — EDIT MODE —
  if (draft !== null) {
    return (
      <>
        {addTo !== null && (
          <FoodSearchModal
            refNome={draft.refeicoes[addTo]?.nome ?? "Refeição"}
            onSelect={f => addFood(addTo, f)}
            onClose={() => setAddTo(null)}
          />
        )}
        <div className="space-y-5 pb-10">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3 className="text-base font-bold text-white">{editMode ? "Editando plano" : "Novo plano"}</h3>
              <p className="text-xs text-gray-500 mt-0.5">Preencha as metas e monte as refeições</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setDraft(null); setEditMode(false); }} className="evo-btn-ghost text-xs">Cancelar</button>
              <button onClick={save} disabled={saving} className="evo-btn-primary text-xs px-5 py-2">
                {saving ? "Salvando..." : "Salvar Plano"}
              </button>
            </div>
          </div>

          {/* Meta fields */}
          <div className="evo-card p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-3">Informações do plano</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="col-span-2 sm:col-span-3">
                <label className="evo-label">Título</label>
                <input className="evo-input" value={draft.titulo} onChange={e => setDraft(p=>({...p,titulo:e.target.value}))} />
              </div>
              <div>
                <label className="evo-label">Meta kcal/dia</label>
                <input type="number" className="evo-input" placeholder="ex: 2000" value={draft.meta_kcal} onChange={e => setDraft(p=>({...p,meta_kcal:e.target.value}))} />
              </div>
              <div>
                <label className="evo-label">Proteína (g)</label>
                <input type="number" className="evo-input" placeholder="ex: 150" value={draft.meta_proteina_g} onChange={e => setDraft(p=>({...p,meta_proteina_g:e.target.value}))} />
              </div>
              <div>
                <label className="evo-label">Carboidratos (g)</label>
                <input type="number" className="evo-input" placeholder="ex: 250" value={draft.meta_carboidrato_g} onChange={e => setDraft(p=>({...p,meta_carboidrato_g:e.target.value}))} />
              </div>
              <div>
                <label className="evo-label">Lipídios (g)</label>
                <input type="number" className="evo-input" placeholder="ex: 70" value={draft.meta_lipidio_g} onChange={e => setDraft(p=>({...p,meta_lipidio_g:e.target.value}))} />
              </div>
              <div className="col-span-2">
                <label className="evo-label">Observações / Objetivo</label>
                <input className="evo-input" value={draft.observacoes} onChange={e => setDraft(p=>({...p,observacoes:e.target.value}))} />
              </div>
            </div>
          </div>

          <div className="evo-card p-4">
            <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Orientações vinculadas</p>
                <p className="text-xs text-gray-500 mt-1">Selecione as orientações que devem acompanhar este plano.</p>
              </div>
              <a href="/orientacoes" className="evo-btn-secondary text-xs px-3 py-1.5">Abrir biblioteca</a>
            </div>
            {orientacoesCatalog.length === 0 ? (
              <p className="text-sm text-gray-500">Nenhuma orientação cadastrada.</p>
            ) : (
              <div className="grid gap-2">
                {orientacoesCatalog.map((item) => {
                  const selected = (draft.orientacao_ids || []).includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setDraft((prev) => ({
                        ...prev,
                        orientacao_ids: selected
                          ? (prev.orientacao_ids || []).filter((id) => id !== item.id)
                          : [...(prev.orientacao_ids || []), item.id],
                      }))}
                      className={`w-full text-left rounded-xl border px-3 py-3 transition-all ${selected ? "border-[#0081FD]/40 bg-[#0081FD]/[0.08]" : "border-white/[0.08] bg-white/[0.02] hover:border-white/[0.14]"}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">{item.titulo}</div>
                          <div className="text-[11px] text-gray-500 mt-1">
                            {item.categoria || "Sem categoria"}
                            {!!item.objetivos?.length && ` · ${item.objetivos.join(", ")}`}
                          </div>
                        </div>
                        <span className={`text-[10px] uppercase tracking-widest font-bold ${selected ? "text-[#3DA0FF]" : "text-gray-600"}`}>
                          {selected ? "Incluída" : "Selecionar"}
                        </span>
                      </div>
                      <p className="text-xs text-gray-400 mt-2 whitespace-pre-wrap line-clamp-2">{item.conteudo}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Refeições */}
          {draft.refeicoes.map((ref, ri) => {
            const kcalRef = ref.alimentos.reduce((s, a) => s + (a._kcal100g ? Math.round((a._kcal100g / 100) * a.quantidade_g) : 0), 0);
            return (
              <div key={ri} className="evo-card overflow-hidden">
                {/* Meal header */}
                <div className="flex items-center gap-3 px-4 py-3 bg-gradient-to-r from-[#0081FD]/[0.07] to-transparent border-b border-white/[0.06]">
                  <div className="w-7 h-7 rounded-lg bg-[#0081FD]/15 border border-[#0081FD]/20 flex items-center justify-center shrink-0">
                    <span className="text-xs font-bold text-[#3DA0FF]">{ri + 1}</span>
                  </div>
                  <input
                    className="flex-1 bg-transparent text-white font-bold text-sm focus:outline-none min-w-0 placeholder-gray-600"
                    value={ref.nome}
                    placeholder="Nome da refeição"
                    onChange={e => setDraft(p => { const rs=[...p.refeicoes]; rs[ri]={...rs[ri],nome:e.target.value}; return {...p,refeicoes:rs}; })}
                  />
                  <input
                    className="w-20 bg-white/[0.05] border border-white/[0.06] rounded-lg px-2 py-1 text-xs text-gray-400 focus:outline-none focus:border-[#0081FD]/30 text-center shrink-0"
                    placeholder="00:00"
                    value={ref.horario}
                    onChange={e => setDraft(p => { const rs=[...p.refeicoes]; rs[ri]={...rs[ri],horario:e.target.value}; return {...p,refeicoes:rs}; })}
                  />
                  <input
                    className="w-24 bg-white/[0.05] border border-white/[0.06] rounded-lg px-2 py-1 text-xs text-gray-400 focus:outline-none focus:border-[#0081FD]/30 text-center shrink-0"
                    placeholder="Meta kcal"
                    value={ref.meta_kcal || ""}
                    onChange={e => setDraft(p => { const rs=[...p.refeicoes]; rs[ri]={...rs[ri],meta_kcal:e.target.value}; return {...p,refeicoes:rs}; })}
                  />
                  {kcalRef > 0 && (
                    <span className="text-xs text-gray-500 shrink-0 tabular-nums hidden sm:block">{kcalRef}&nbsp;kcal</span>
                  )}
                </div>

                {/* Food items */}
                <div className="px-3 pt-2 pb-1 space-y-0.5">
                  {ref.alimentos.length === 0 && (
                    <p className="text-xs text-gray-700 py-3 text-center">Nenhum alimento adicionado</p>
                  )}
                  {ref.alimentos.map((a, fi) => {
                    const kcalItem = a._kcal100g ? Math.round((a._kcal100g / 100) * a.quantidade_g) : null;
                    return (
                      <React.Fragment key={fi}>
                        <div className="flex items-center gap-2 py-2 px-2 rounded-xl hover:bg-white/[0.03] group/item transition-colors">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-gray-200 leading-tight truncate">{a._nome || a.alimento_id}</p>
                            {a._grupo && <p className="text-[10px] text-gray-600 mt-0.5">{a._grupo}</p>}
                          </div>
                          {kcalItem != null && (
                            <span className="text-[11px] text-gray-600 tabular-nums shrink-0 hidden sm:block">{kcalItem}&nbsp;kcal</span>
                          )}
                          <div className="flex items-center gap-2 shrink-0">
                            <select
                              value={a.medida_nome || "Gramas"}
                              onChange={e => updateFoodMeasure(ri, fi, e.target.value)}
                              className="bg-white/[0.05] border border-white/[0.08] rounded-lg px-2 py-1 text-xs text-gray-300 focus:outline-none focus:border-[#0081FD]/40"
                            >
                              {(a._medidas || [{ nome: "Gramas", gramas: 1 }]).map((m) => (
                                <option key={m.nome} value={m.nome}>{m.nome}</option>
                              ))}
                            </select>
                            <button
                              onClick={() => updateFoodQtd(ri, fi, Math.max(0, Number(a.quantidade || 0) - 1))}
                              className="w-6 h-6 rounded-md bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-gray-500 hover:text-white transition-colors"
                            ><Minus className="w-3 h-3" /></button>
                            <input
                              type="number"
                              value={a.quantidade ?? a.quantidade_g}
                              onChange={e => updateFoodQtd(ri, fi, e.target.value)}
                              className="w-14 bg-white/[0.05] border border-white/[0.08] rounded-lg px-1 py-1 text-center text-sm text-white focus:outline-none focus:border-[#0081FD]/40 tabular-nums"
                            />
                            <button
                              onClick={() => updateFoodQtd(ri, fi, Number(a.quantidade || 0) + 1)}
                              className="w-6 h-6 rounded-md bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-gray-500 hover:text-white transition-colors"
                            ><Plus className="w-3 h-3" /></button>
                            <div className="text-[11px] text-gray-600 min-w-[56px] text-right">{a.quantidade_g}g</div>
                          </div>
                          {!!(a._equivalentes || []).length && (
                            <button
                              onClick={() => setEqOpen(eqOpen === `${ri}-${fi}` ? null : `${ri}-${fi}`)}
                              className="text-[11px] text-[#3DA0FF] hover:text-white transition-colors shrink-0"
                            >
                              Eq.
                            </button>
                          )}
                          <button
                            onClick={() => removeFood(ri, fi)}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-700 hover:text-red-400 hover:bg-red-500/10 transition-all opacity-0 group-hover/item:opacity-100 shrink-0"
                          ><X className="w-3.5 h-3.5" /></button>
                        </div>
                        {eqOpen === `${ri}-${fi}` && (a._equivalentes || []).length > 0 && (
                          <div className="ml-2 mb-2 mr-2 rounded-lg border border-[#0081FD]/20 bg-[#0081FD]/[0.05] p-2">
                            <div className="text-[10px] uppercase tracking-widest text-[#3DA0FF] font-bold mb-2">Equivalentes</div>
                            <div className="space-y-1.5">
                              {(a._equivalentes || []).map((eq, eqIdx) => (
                                <button
                                  key={`${eq.nome}-${eqIdx}`}
                                  onClick={() => applyEquivalent(ri, fi, eq)}
                                  className="w-full text-left rounded-md px-2 py-1.5 hover:bg-white/[0.05] transition-colors"
                                >
                                  <div className="text-xs text-white">{eq.nome}</div>
                                  <div className="text-[10px] text-gray-500">
                                    {(eq.medida_nome || "Gramas")} {eq.quantidade ? `· ${eq.quantidade}` : ""}
                                    {eq.grupo ? ` · ${eq.grupo}` : ""}
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>

                {/* Add food button */}
                <div className="px-3 pb-3 pt-2">
                  <button
                    onClick={() => setAddTo(ri)}
                    className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border border-dashed border-white/[0.1] text-xs text-gray-600 hover:border-[#0081FD]/40 hover:text-[#3DA0FF] hover:bg-[#0081FD]/[0.04] transition-all duration-200"
                  >
                    <Plus className="w-3.5 h-3.5" /> Adicionar alimento
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </>
    );
  }

  // — LIST MODE —
  return (
    <div className="grid lg:grid-cols-5 gap-5">
      <div className="lg:col-span-2 space-y-4">
        <button onClick={newDraft} className="evo-btn-primary w-full">
          <Plus className="w-4 h-4" /> Novo Plano
        </button>
        <div className="evo-card p-4">
          <h3 className="text-sm font-bold text-white mb-3">Planos salvos</h3>
          {planos.length === 0 ? (
            <p className="text-sm text-gray-600 text-center py-6">Nenhum plano criado.</p>
          ) : (
            <div className="space-y-2">
              {planos.map(p => (
                <button key={p.id} onClick={() => setSel(p)}
                  className={`w-full text-left p-3 rounded-xl border transition-all ${sel?.id===p.id ? "border-[#0081FD]/40 bg-[#0081FD]/[0.07]" : "border-white/[0.06] hover:border-white/[0.14] bg-white/[0.02] hover:bg-white/[0.04]"}`}
                >
                  <div className="font-bold text-sm truncate">{p.titulo}</div>
                  <div className="text-[11px] text-gray-500 mt-0.5">{p.criado_em ? new Date(p.criado_em).toLocaleDateString("pt-BR") : "—"}</div>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="evo-card p-4">
          <h3 className="text-sm font-bold text-white mb-3">Templates</h3>
          {templates.length === 0 ? (
            <p className="text-sm text-gray-600 text-center py-4">Nenhum template salvo.</p>
          ) : (
            <div className="space-y-2">
              {templates.slice(0, 8).map((template) => (
                <div key={template.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <div className="font-bold text-sm truncate text-white">{template.nome}</div>
                  <div className="text-[11px] text-gray-500 mt-1">
                    {template.categoria || "Sem categoria"} · {(template.refeicoes || []).length} refeições
                  </div>
                  <button onClick={() => applyTemplate(template.id)} className="evo-btn-secondary text-xs px-3 py-1.5 mt-3 w-full">
                    Aplicar neste paciente
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="evo-card p-5">
          <h3 className="evo-h3 mb-3">Histórico</h3>
          <div className="space-y-2">
            {evaluations.map((evaluation) => (
              <div key={evaluation.id} className="flex items-center gap-2 p-3 rounded-lg bg-evo-bg border border-white/[0.05]">
                <div className="flex-1"><div className="text-sm font-semibold">{evaluation.created_at?.split("T")[0] || "Sem data"}</div><div className="text-xs text-gray-500">{evaluation.peso} kg · IMC {evaluation.composicao?.imc ?? "—"}</div></div>
                <button onClick={() => editEvaluation(evaluation)} className="evo-btn-ghost p-2" title="Editar"><Edit2 className="w-4 h-4" /></button>
                <button onClick={() => deleteEvaluation(evaluation)} className="evo-btn-ghost p-2 text-evo-coral" title="Excluir"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="lg:col-span-3">
        {!sel ? (
          <div className="evo-card p-14 flex flex-col items-center gap-3 text-gray-600">
            <Utensils className="w-8 h-8 opacity-25" />
            <p className="text-sm">Selecione ou crie um plano.</p>
          </div>
        ) : (
          <PlanoDetail plano={sel}
            onEdit={async () => { setDraft(await hydrateDraftFromPlano(sel)); setEditMode(true); }}
            onDelete={() => deletePlano(sel.id)}
            onPdf={() => downloadPdf(sel.id, sel.titulo)}
            onDuplicate={() => duplicatePlano(sel.id)}
            onSaveTemplate={() => saveAsTemplate(sel.id, sel.titulo)}
          />
        )}
      </div>
    </div>
  );
}

function PlanoDetail({ plano, onEdit, onDelete, onPdf, onDuplicate, onSaveTemplate }) {
  const t = plano.totais_dia || {};
  const saldo = plano.saldos_dia || {};
  const [history, setHistory] = useState([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadHistory = async () => {
    setHistoryLoading(true);
    try {
      const { data } = await api.get(`/patients/${plano.paciente_id}/planos-manuais/${plano.id}/historico`);
      setHistory(data || []);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Erro ao carregar histórico");
    } finally {
      setHistoryLoading(false);
    }
  };

  const toggleHistory = async () => {
    const next = !historyOpen;
    setHistoryOpen(next);
    if (next && history.length === 0 && !historyLoading) await loadHistory();
  };

  return (
    <div className="evo-card p-5 space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="font-bold text-base text-white">{plano.titulo}</h3>
          {plano.objetivo && <p className="text-xs text-gray-500 mt-0.5">{plano.objetivo}</p>}
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            {plano.versao != null && <span className="text-[11px] px-2 py-1 rounded-full border border-white/[0.08] text-gray-400">Versão {plano.versao}</span>}
            {plano.origem_plano_id && <span className="text-[11px] px-2 py-1 rounded-full border border-[#0081FD]/20 text-[#3DA0FF]">Duplicado</span>}
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={onPdf} className="evo-btn-secondary text-xs px-3 py-1.5"><Download className="w-3.5 h-3.5" /> PDF</button>
          <button onClick={toggleHistory} className="evo-btn-secondary text-xs px-3 py-1.5">{historyOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />} Histórico</button>
          <button onClick={onSaveTemplate} className="evo-btn-secondary text-xs px-3 py-1.5"><Save className="w-3.5 h-3.5" /> Salvar template</button>
          <button onClick={onDuplicate} className="evo-btn-secondary text-xs px-3 py-1.5"><Plus className="w-3.5 h-3.5" /> Duplicar</button>
          <button onClick={onEdit} className="evo-btn-secondary text-xs px-3 py-1.5"><Edit2 className="w-3.5 h-3.5" /> Editar</button>
          <button onClick={onDelete} className="evo-btn-ghost text-xs text-red-400 hover:text-red-300 px-2"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      </div>

      {historyOpen && (
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="text-[10px] uppercase tracking-widest text-gray-500 font-bold">Histórico do plano</div>
            {historyLoading && <div className="text-xs text-gray-500">Carregando...</div>}
          </div>
          {!historyLoading && history.length === 0 && (
            <p className="text-sm text-gray-500">Nenhum snapshot disponível.</p>
          )}
          {!historyLoading && history.length > 0 && (
            <div className="space-y-3">
              {history.map((row, idx) => {
                const current = summarizeSnapshot(row.snapshot || {});
                const previous = summarizeSnapshot(history[idx + 1]?.snapshot || {});
                const changes = idx < history.length - 1 ? compareSnapshots(current, previous) : [];
                const mealDiffs = idx < history.length - 1 ? compareMealSnapshots(row.snapshot || {}, history[idx + 1]?.snapshot || {}) : [];
                return (
                  <div key={row.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <div className="text-sm font-semibold text-white">{current.titulo}</div>
                        <div className="text-[11px] text-gray-500 mt-1">
                          {row.motivo || "snapshot"} · {row.criado_em ? new Date(row.criado_em).toLocaleString("pt-BR") : "—"}
                        </div>
                      </div>
                      <div className="text-[11px] text-gray-500">
                        {current.refeicoes} refeições · {current.alimentos} alimentos · {current.orientacoes} orientações
                      </div>
                    </div>
                    {changes.length > 0 ? (
                      <div className="mt-3 grid gap-2">
                        {changes.map((change, changeIdx) => (
                          <div key={`${row.id}-${change.field}-${changeIdx}`} className="rounded-lg border border-white/[0.05] bg-black/10 px-3 py-2">
                            <div className="text-[11px] uppercase tracking-wider text-gray-500">{change.field}</div>
                            <div className="text-xs text-white mt-1">Atual: {change.current}</div>
                            <div className="text-xs text-gray-500 mt-1">Anterior: {change.previous}</div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-500 mt-3">Snapshot base deste plano.</p>
                    )}
                    {mealDiffs.length > 0 && (
                      <div className="mt-3 space-y-2">
                        <div className="text-[11px] uppercase tracking-wider text-gray-500">Mudanças por refeição</div>
                        {mealDiffs.map((mealDiff, mealIdx) => (
                          <div key={`${row.id}-meal-${mealIdx}`} className="rounded-lg border border-white/[0.05] bg-black/10 px-3 py-2">
                            <div className="text-xs font-semibold text-white">{mealDiff.meal}</div>
                            <div className="mt-2 space-y-1.5">
                              {mealDiff.changes.map((change, changeIdx) => (
                                <div key={`${row.id}-meal-${mealIdx}-change-${changeIdx}`} className="text-xs">
                                  <span className={`font-semibold ${change.type === "added" ? "text-emerald-400" : change.type === "removed" || change.type === "removed_meal" ? "text-red-400" : "text-amber-300"}`}>
                                    {change.type === "added" ? "Incluído" : change.type === "removed" ? "Removido" : change.type === "removed_meal" ? "Refeição removida" : "Alterado"}
                                  </span>
                                  <span className="text-gray-300"> · {change.label}</span>
                                  {change.current && <div className="text-gray-400 mt-1">Atual: {change.current}</div>}
                                  {change.previous && <div className="text-gray-500 mt-1">Anterior: {change.previous}</div>}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Macro summary */}
      {(t.energia_kcal || plano.meta_kcal) && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          <MacroPill label="Energia" value={t.energia_kcal ?? "—"} unit="kcal" accent="blue" colSpan2 />
          <MacroPill label="Proteína" value={t.proteinas_g ?? t.proteina_g ?? "—"} unit="g" accent="green" />
          <MacroPill label="Carbo" value={t.carboidratos_g ?? t.carboidrato_g ?? "—"} unit="g" accent="amber" />
          <MacroPill label="Lipídios" value={t.lipidios_g ?? t.lipideos_g ?? "—"} unit="g" accent="orange" />
          <MacroPill label="Fibras" value={t.fibras_g ?? t.fibra_g ?? "—"} unit="g" accent="purple" />
          <MacroPill label="Sódio" value={t.sodio_mg ?? "—"} unit="mg" accent="slate" />
        </div>
      )}
      {(saldo.energia_kcal != null || saldo.proteinas_g != null || saldo.carboidratos_g != null || saldo.lipidios_g != null) && (
        <div className="grid sm:grid-cols-4 gap-2">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs text-gray-400">Saldo kcal: <span className="text-white font-semibold">{saldo.energia_kcal ?? "—"}</span></div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs text-gray-400">Saldo PTN: <span className="text-white font-semibold">{saldo.proteinas_g ?? "—"}</span></div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs text-gray-400">Saldo CHO: <span className="text-white font-semibold">{saldo.carboidratos_g ?? "—"}</span></div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs text-gray-400">Saldo LIP: <span className="text-white font-semibold">{saldo.lipidios_g ?? "—"}</span></div>
        </div>
      )}

      {!!plano.orientacoes?.length && (
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-3">
          <div className="text-[10px] uppercase tracking-widest text-gray-500 font-bold">Orientações anexadas</div>
          {plano.orientacoes.map((item) => (
            <div key={item.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="text-sm font-semibold text-white">{item.titulo}</div>
                <div className="text-[11px] text-gray-500">{item.categoria || "Sem categoria"}</div>
              </div>
              {!!item.objetivos?.length && <div className="text-[11px] text-gray-500 mt-1">Objetivos: {item.objetivos.join(", ")}</div>}
              <p className="text-xs text-gray-400 mt-2 whitespace-pre-wrap">{item.conteudo}</p>
            </div>
          ))}
        </div>
      )}

      {/* Meals */}
      <div className="space-y-3">
        {(plano.refeicoes || []).map((ref, ri) => (
          <div key={ri} className="border border-white/[0.06] rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 bg-white/[0.025] border-b border-white/[0.04]">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-[#0081FD]/15 border border-[#0081FD]/20 flex items-center justify-center text-[10px] font-bold text-[#3DA0FF]">{ri+1}</span>
                <span className="font-bold text-sm">{ref.nome}</span>
                {ref.horario && <span className="text-xs text-gray-600">· {ref.horario}</span>}
              </div>
              <div className="text-right">
                <span className="text-xs text-gray-600 tabular-nums block">{ref.totais?.energia_kcal ?? 0} kcal</span>
                {ref.meta_kcal ? <span className="text-[10px] text-gray-500">meta {ref.meta_kcal} · saldo {ref.saldo_kcal ?? "—"}</span> : null}
              </div>
            </div>
            {(ref.alimentos || []).length > 0 ? (
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-600 border-b border-white/[0.04] bg-white/[0.01]">
                    <th className="text-left px-4 py-2 font-medium">Alimento</th>
                    <th className="px-3 py-2 font-medium text-right whitespace-nowrap">Qtd</th>
                    <th className="px-3 py-2 font-medium text-right whitespace-nowrap">kcal</th>
                    <th className="px-3 py-2 font-medium text-right whitespace-nowrap hidden sm:table-cell">PTN</th>
                    <th className="px-3 py-2 font-medium text-right whitespace-nowrap hidden sm:table-cell">CHO</th>
                    <th className="px-3 py-2 font-medium text-right whitespace-nowrap hidden sm:table-cell">LIP</th>
                  </tr>
                </thead>
                <tbody>
                  {(ref.alimentos || []).map((a, ai) => (
                    <tr key={ai} className="border-b border-white/[0.02] hover:bg-white/[0.025] transition-colors">
                      <td className="px-4 py-2.5 text-gray-200 max-w-[160px] sm:max-w-none truncate">
                        {a.alimento_nome || a._nome || a.alimento_id}
                        {a.medida_nome && (
                          <div className="text-[10px] text-gray-600 mt-0.5">
                            {a.quantidade ?? "—"} {a.medida_nome}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right text-gray-500 tabular-nums whitespace-nowrap">{a.quantidade_g}g</td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-medium">{a.nutrientes?.energia_kcal != null ? Math.round(a.nutrientes.energia_kcal) : "—"}</td>
                      <td className="px-3 py-2.5 text-right text-gray-500 tabular-nums hidden sm:table-cell">{a.nutrientes?.proteinas_g ?? a.nutrientes?.proteina_g ?? "—"}</td>
                      <td className="px-3 py-2.5 text-right text-gray-500 tabular-nums hidden sm:table-cell">{a.nutrientes?.carboidratos_g ?? a.nutrientes?.carboidrato_g ?? "—"}</td>
                      <td className="px-3 py-2.5 text-right text-gray-500 tabular-nums hidden sm:table-cell">{a.nutrientes?.lipidios_g ?? a.nutrientes?.lipideos_g ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-xs text-gray-700 px-4 py-4 text-center">Sem alimentos nesta refeição.</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function MacroPill({ label, value, unit, accent, colSpan2 }) {
  const styles = {
    blue:   "text-[#3DA0FF]  bg-[#0081FD]/[0.09]  border-[#0081FD]/[0.18]",
    green:  "text-emerald-400 bg-emerald-500/[0.09] border-emerald-500/[0.18]",
    amber:  "text-amber-400  bg-amber-500/[0.09]  border-amber-500/[0.18]",
    orange: "text-orange-400 bg-orange-500/[0.09] border-orange-500/[0.18]",
    purple: "text-purple-400 bg-purple-500/[0.09] border-purple-500/[0.18]",
    slate:  "text-gray-400  bg-white/[0.04]      border-white/[0.08]",
  };
  return (
    <div className={`rounded-xl border p-3 text-center ${styles[accent] ?? styles.slate} ${colSpan2 ? "col-span-3 sm:col-span-2" : ""}`}>
      <div className="text-[9px] uppercase tracking-widest font-bold opacity-50 mb-1">{label}</div>
      <div className="font-bold text-sm sm:text-base tabular-nums leading-none">{value}</div>
      <div className="text-[9px] opacity-40 mt-1">{unit}</div>
    </div>
  );
}

// ── Gasto Energético ─────────────────────────────────────────────

const PROTOCOLOS_TMB = [
  ["mifflin_st_jeor","Mifflin St Jeor"],
  ["harris_benedict_1984","Harris-Benedict (1984)"],
  ["harris_benedict_1919","Harris-Benedict (1919)"],
  ["fao_who_1985","FAO/WHO (1985)"],
  ["fao_who_2004","FAO/WHO (2004)"],
  ["cunningham","Cunningham (requer MLG)"],
  ["tinsley_peso","Tinsley (por Peso)"],
  ["tinsley_mlg","Tinsley (por MLG)"],
];

function GastoEnergeticoLegado({ d }) {
  const p = d.patient;
  const lastEval = (d.evaluations || [])[0];
  const comp = lastEval?.composicao || {};
  const bio = comp.bioimpedancia || {};

  const [form, setForm] = useState({
    protocolo: "mifflin_st_jeor",
    peso: p.peso || lastEval?.peso || "",
    altura_cm: p.altura || lastEval?.altura || "",
    idade: 30,
    sexo_num: p.sexo === "M" ? 1 : 2,
    mlg_kg: comp.massa_magra || "",
    naf_codigo: 2,
    naf_manual: "",
    fi_codigo: "",
    fi_manual: "",
    usar_mets: false,
  });
  const set = (k, v) => setForm(s => ({ ...s, [k]: v }));
  const [atividadesMets, setAtividadesMets] = useState([{ nome: "Treino", met: "6", duracao_min: "60" }]);

  const [nafOpts, setNafOpts] = useState([]);
  const [fiOpts, setFiOpts] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  // Venta
  const [venta, setVenta] = useState({ peso_desejado: "", prazo_dias: 30 });
  const [ventaResult, setVentaResult] = useState(null);

  useEffect(() => {
    api.get(`/referencias/naf?protocolo=${form.protocolo}&sexo=${form.sexo_num}`)
      .then(r => setNafOpts(r.data)).catch(() => {});
    api.get("/referencias/fatores-injuria")
      .then(r => setFiOpts(r.data)).catch(() => {});
  }, [form.protocolo, form.sexo_num]);

  const calcular = async () => {
    setLoading(true);
    try {
      const tmbRes = await api.post("/calculos/tmb", {
        protocolo: form.protocolo,
        peso: parseFloat(form.peso),
        altura_cm: parseFloat(form.altura_cm),
        idade: parseInt(form.idade),
        sexo_num: parseInt(form.sexo_num),
        mlg_kg: form.mlg_kg ? parseFloat(form.mlg_kg) : null,
      });
      const tmb = tmbRes.data.tmb;

      const getRes = await api.post("/calculos/get", {
        tmb,
        naf_codigo: form.naf_manual ? null : parseInt(form.naf_codigo),
        naf_manual: form.naf_manual ? parseFloat(form.naf_manual) : null,
        fi_codigo: form.fi_codigo ? parseInt(form.fi_codigo) : null,
        fi_manual: form.fi_manual ? parseFloat(form.fi_manual) : null,
        protocolo_tmb: form.protocolo,
        sexo_num: parseInt(form.sexo_num),
        peso_kg: parseFloat(form.peso),
        usar_mets: !!form.usar_mets,
        atividades_mets: form.usar_mets
          ? atividadesMets
              .filter(a => a.nome && a.met && a.duracao_min)
              .map(a => ({ nome: a.nome, met: parseFloat(a.met), duracao_min: parseInt(a.duracao_min) }))
          : [],
      });
      setResult({ ...tmbRes.data, ...getRes.data });
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally { setLoading(false); }
  };

  const calcVenta = async () => {
    if (!venta.peso_desejado || !form.peso) return;
    try {
      const r = await api.post("/calculos/venta", {
        peso_atual: parseFloat(form.peso),
        peso_desejado: parseFloat(venta.peso_desejado),
        prazo_dias: parseInt(venta.prazo_dias),
      });
      setVentaResult(r.data);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    }
  };

  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <div className="space-y-4">
        <div className="evo-card p-5">
          <h3 className="evo-h3 mb-4">Cálculo de TMB / GET</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="evo-label">Protocolo TMB</label>
              <select className="evo-input" value={form.protocolo} onChange={e => set("protocolo", e.target.value)}>
                {PROTOCOLOS_TMB.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <Inp l="Peso (kg)" v={form.peso} onChange={v => set("peso", v)} t="number" />
            <Inp l="Altura (cm)" v={form.altura_cm} onChange={v => set("altura_cm", v)} t="number" />
            <Inp l="Idade" v={form.idade} onChange={v => set("idade", v)} t="number" />
            <div>
              <label className="evo-label">Sexo</label>
              <select className="evo-input" value={form.sexo_num} onChange={e => set("sexo_num", e.target.value)}>
                <option value={1}>Masculino</option>
                <option value={2}>Feminino</option>
              </select>
            </div>
            {(form.protocolo === "cunningham" || form.protocolo === "tinsley_mlg") && (
              <div className="col-span-2">
                <Inp l="MLG — Massa Livre de Gordura (kg)" v={form.mlg_kg} onChange={v => set("mlg_kg", v)} t="number" />
              </div>
            )}
          </div>

          <div className="mt-4 space-y-3">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={!!form.usar_mets} onChange={(e) => set("usar_mets", e.target.checked)} className="w-4 h-4" />
              Calcular GET por METs
            </label>
            <div>
              <label className="evo-label">NAF — Nível de Atividade Física</label>
              <select className="evo-input" value={form.naf_codigo} onChange={e => set("naf_codigo", e.target.value)}>
                {nafOpts.map(o => <option key={o.codigo} value={o.codigo}>{o.codigo} — {o.descricao} (NAF {o.naf})</option>)}
              </select>
            </div>
            <Inp l="NAF manual (sobrescreve a tabela)" v={form.naf_manual} onChange={v => set("naf_manual", v)} t="number" />
            <div>
              <label className="evo-label">Fator de Injúria (opcional)</label>
              <select className="evo-input" value={form.fi_codigo} onChange={e => set("fi_codigo", e.target.value)}>
                <option value="">Sem fator de injúria</option>
                {fiOpts.map(o => <option key={o.codigo} value={o.codigo}>{o.descricao} (FI {o.fator})</option>)}
              </select>
            </div>
            <Inp l="FI manual (sobrescreve a tabela)" v={form.fi_manual} onChange={v => set("fi_manual", v)} t="number" />
            {form.usar_mets && (
              <div className="rounded-lg border border-white/[0.06] bg-evo-bg p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">Atividades por MET</div>
                  <button onClick={() => setAtividadesMets(prev => [...prev, { nome: "", met: "", duracao_min: "" }])} className="text-xs text-evo-purple">Adicionar</button>
                </div>
                {atividadesMets.map((atividade, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                    <div className="col-span-5"><Inp l="Atividade" v={atividade.nome} onChange={v => setAtividadesMets(prev => prev.map((a, i) => i === idx ? { ...a, nome: v } : a))} /></div>
                    <div className="col-span-3"><Inp l="MET" v={atividade.met} onChange={v => setAtividadesMets(prev => prev.map((a, i) => i === idx ? { ...a, met: v } : a))} t="number" /></div>
                    <div className="col-span-3"><Inp l="Min" v={atividade.duracao_min} onChange={v => setAtividadesMets(prev => prev.map((a, i) => i === idx ? { ...a, duracao_min: v } : a))} t="number" /></div>
                    <div className="col-span-1">
                      <button onClick={() => setAtividadesMets(prev => prev.length === 1 ? prev : prev.filter((_, i) => i !== idx))} className="w-9 h-10 rounded-lg border border-white/[0.08] text-gray-400 hover:text-red-400">×</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button onClick={calcular} disabled={loading || !form.peso || !form.altura_cm} className="evo-btn-primary w-full mt-4">
            <Zap className="w-4 h-4" /> {loading ? "Calculando..." : "Calcular TMB / GET"}
          </button>
        </div>

        <div className="evo-card p-5">
          <h3 className="evo-h3 mb-4">Planejamento de Meta (Venta)</h3>
          <div className="grid grid-cols-2 gap-3">
            <Inp l="Peso desejado (kg)" v={venta.peso_desejado} onChange={v => setVenta(s => ({...s, peso_desejado: v}))} t="number" />
            <Inp l="Prazo (dias)" v={venta.prazo_dias} onChange={v => setVenta(s => ({...s, prazo_dias: v}))} t="number" />
          </div>
          <button onClick={calcVenta} disabled={!venta.peso_desejado || !form.peso} className="evo-btn-primary w-full mt-3">
            <Scale className="w-4 h-4" /> Calcular venta
          </button>
          {ventaResult && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Metric l="Diferença" v={`${Math.abs(ventaResult.diferenca_kg)} kg`} tag={ventaResult.objetivo} />
              <Metric l="Total kcal" v={`${Math.abs(ventaResult.total_kcal).toLocaleString("pt-BR")} kcal`} />
              <Metric l="Saldo diário" v={`${ventaResult.saldo_diario_kcal > 0 ? "-" : "+"}${Math.abs(ventaResult.saldo_diario_kcal)} kcal/dia`} />
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {result ? (
          <div className="evo-card p-5">
            <h3 className="evo-h3 mb-4">Resultados</h3>
            <div className="grid grid-cols-2 gap-3">
              <Metric l="TMB" v={`${result.tmb} kcal`} tag={PROTOCOLOS_TMB.find(p => p[0] === result.protocolo)?.[1]} />
              <Metric l="GET" v={`${result.get} kcal`} />
              <Metric l="NAF" v={result.naf} />
              <Metric l="FI" v={result.fi} />
              {bio.agua_corporal_pct != null && <Metric l="% Água" v={`${bio.agua_corporal_pct}%`} />}
              {bio.gordura_visceral != null && <Metric l="Gordura Visceral" v={bio.gordura_visceral} />}
            </div>
            <div className="mt-4 p-3 rounded-lg bg-evo-purple/10 border border-evo-purple/20 text-sm">
              <div className="text-evo-purple font-semibold text-xs uppercase tracking-wider mb-1">VET estimado</div>
              <div className="text-2xl font-display font-bold">{result.get} <span className="text-sm text-gray-400">kcal/dia</span></div>
            </div>
          </div>
        ) : (
          <div className="evo-card p-12 text-center text-gray-500">
            <Zap className="w-7 h-7 mx-auto text-gray-600 mb-3" />
            <div className="text-sm">Preencha os dados e clique em <strong>Calcular</strong>.</div>
            {lastEval && (
              <div className="mt-4 text-xs text-gray-600">
                Última avaliação: TMB={comp.tmb_mifflin} kcal · GET={comp.get_kcal} kcal
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Recordatório ─────────────────────────────────────────────────

function Exames({ d, reload }) {
  const [subTab, setSubTab] = useState("pdf");
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {[["pdf","Exames PDF (IA)"],["manual","Entrada Manual"]].map(([k,l]) => (
          <button key={k} onClick={() => setSubTab(k)}
            className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-all ${subTab===k?"bg-evo-purple/15 text-white border-evo-purple/40":"border-white/[0.06] text-gray-400 hover:text-white"}`}>
            {l}
          </button>
        ))}
      </div>
      {subTab === "pdf" && <ExamesPDF d={d} reload={reload} />}
      {subTab === "manual" && <ExamesManuais d={d} />}
    </div>
  );
}

function ExamesPDF({ d, reload }) {
  const [exams, setExams] = useState(d.exams || []);
  const [uploading, setUploading] = useState(false);
  const [open, setOpen] = useState(null);
  const fileRef = React.useRef(null);

  React.useEffect(() => { setExams(d.exams || []); }, [d.exams]);

  const upload = async (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      toast.error("Envie um arquivo PDF");
      return;
    }
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const { data } = await api.post(`/patients/${d.patient.id}/exams`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Exame analisado pela IA!");
      setExams((e) => [data, ...e]);
      reload();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Falha ao processar PDF");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const remove = async (eid) => {
    if (!window.confirm("Remover este exame?")) return;
    try {
      await api.delete(`/patients/${d.patient.id}/exams/${eid}`);
      setExams((e) => e.filter((x) => x.id !== eid));
      if (open?.id === eid) setOpen(null);
      toast.success("Exame removido");
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    }
  };

  const statusStyles = {
    normal: "bg-evo-teal/15 text-evo-teal border-evo-teal/30",
    atencao: "bg-evo-amber/15 text-evo-amber border-evo-amber/30",
    prioridade: "bg-evo-coral/15 text-evo-coral border-evo-coral/30",
  };
  const statusLabel = { normal: "Normal", atencao: "Atenção", prioridade: "Prioridade" };

  return (
    <div className="grid lg:grid-cols-5 gap-5">
      <div className="lg:col-span-2 space-y-4">
        <div className="evo-card p-5">
          <h3 className="evo-h3">Enviar exame</h3>
          <p className="text-xs text-gray-400 mt-1">PDF de até 10 MB. A IA identifica marcadores e classifica em Normal/Atenção/Prioridade.</p>
          <input
            ref={fileRef}
            data-testid="exam-file-input"
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => upload(e.target.files?.[0])}
          />
          <button
            data-testid="upload-exam"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="evo-btn-primary w-full mt-4"
          >
            <Upload className="w-4 h-4" /> {uploading ? "Analisando exame..." : "Selecionar PDF"}
          </button>
        </div>

        <div className="evo-card p-5">
          <h3 className="evo-h3 mb-4">Histórico</h3>
          {exams.length === 0 ? (
            <div className="text-sm text-gray-500">Nenhum exame enviado ainda.</div>
          ) : (
            <div className="space-y-2">
              {exams.map((ex) => (
                <button
                  key={ex.id}
                  data-testid={`exam-item-${ex.id}`}
                  onClick={() => setOpen(ex)}
                  className={`w-full text-left p-3 rounded-lg border transition-all ${
                    open?.id === ex.id ? "border-evo-purple/50 bg-evo-purple/10" : "border-white/[0.06] hover:border-white/[0.15] bg-evo-bg"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-sm truncate">{ex.file_name}</div>
                      <div className="text-[11px] text-gray-500 mt-0.5">
                        {new Date(ex.created_at).toLocaleString("pt-BR")}
                        <span className={`ml-1.5 ${ex.origem === "app" ? "text-rc-amber" : ex.origem === "pre_consulta" ? "text-rc-blue" : ""}`}>
                          · {ex.origem === "pre_consulta" ? "Avaliação inicial (formulário)" : ex.origem === "app" ? "Exame novo · enviado pelo app" : "Enviado por você"}
                        </span>
                      </div>
                      {ex.anexo_id && (
                        <span role="link" tabIndex={0} onClick={(e) => { e.stopPropagation(); abrirAnexo(d.patient.id, ex.anexo_id).catch(() => toast.error("Não foi possível abrir o arquivo.")); }}
                          onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); abrirAnexo(d.patient.id, ex.anexo_id); } }}
                          className="mt-1 inline-block text-[11.5px] text-rc-blueLight underline">Abrir arquivo</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(ex.markers || []).slice(0, 3).map((m, i) => (
                        <span key={i} className={`text-[9px] px-1.5 py-0.5 rounded-full border ${statusStyles[m.status] || "bg-white/5 text-gray-300 border-white/10"}`}>
                          {(m.nome || "").slice(0, 8)}
                        </span>
                      ))}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="lg:col-span-3">
        {!open ? (
          <div className="evo-card p-12 text-center text-gray-500">
            <FlaskConical className="w-7 h-7 mx-auto text-gray-600 mb-3" />
            <div className="text-sm">Selecione um exame para visualizar a análise.</div>
          </div>
        ) : (
          <div className="evo-card p-6">
            <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
              <div className="min-w-0">
                <div className="text-xs text-gray-500">{new Date(open.created_at).toLocaleString("pt-BR")}</div>
                <h3 className="evo-h3 mt-1 truncate">{open.file_name}</h3>
              </div>
              <div className="flex items-center gap-1">
                {open.anexo_id && (
                  <button type="button" data-testid={`abrir-exame-${open.id}`} className="evo-btn-ghost"
                    onClick={() => abrirAnexo(d.patient.id, open.anexo_id).catch(() => toast.error("Não foi possível abrir o arquivo."))}>
                    <FileText className="w-4 h-4" /> Abrir arquivo
                  </button>
                )}
                <button data-testid={`delete-exam-${open.id}`} onClick={() => remove(open.id)} className="evo-btn-ghost text-evo-coral">
                  <Trash2 className="w-4 h-4" /> Remover
                </button>
              </div>
            </div>

            {open.resumo && (
              <div className="evo-glass rounded-lg p-4 mb-4">
                <div className="text-[10px] uppercase tracking-widest text-evo-purple font-semibold mb-1">Resumo IA</div>
                <div className="text-sm text-gray-200">{open.resumo}</div>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[11px] uppercase tracking-widest text-gray-500 font-semibold">Marcadores</div>
              {(open.markers || []).length === 0 ? (
                <div className="text-sm text-gray-500">Nenhum marcador identificado neste PDF.</div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2">
                  {open.markers.map((m, i) => (
                    <div key={i} className="p-3 rounded-lg bg-evo-bg border border-white/[0.04]">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-sm capitalize">{m.nome}</div>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold uppercase ${statusStyles[m.status] || "bg-white/5 text-gray-300 border-white/10"}`}>
                          {statusLabel[m.status] || m.status}
                        </span>
                      </div>
                      <div className="text-sm mt-1">
                        <span className="font-semibold text-white">{m.valor}</span>
                        {m.unidade && <span className="text-gray-400"> {m.unidade}</span>}
                      </div>
                      {m.referencia && <div className="text-[11px] text-gray-500 mt-1">Ref.: {m.referencia}</div>}
                      {m.observacao && <div className="text-[11px] text-gray-400 mt-1 italic">{m.observacao}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {open.conduta_sugerida && (
              <div className="mt-4 p-4 rounded-lg bg-gradient-to-br from-evo-purple/10 to-evo-teal/10 border border-evo-purple/20">
                <div className="text-[10px] uppercase tracking-widest text-evo-teal font-semibold mb-1">Conduta sugerida</div>
                <div className="text-sm text-gray-200 whitespace-pre-wrap">{open.conduta_sugerida}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Exames Manuais ────────────────────────────────────────────────

const BADGE = { normal: "bg-evo-teal/15 text-evo-teal border-evo-teal/30", baixo: "bg-blue-500/15 text-blue-400 border-blue-500/30", alto: "bg-evo-coral/15 text-evo-coral border-evo-coral/30", sem_referencia: "bg-white/5 text-gray-400 border-white/10" };
const BADGE_LABEL = { normal: "Normal", baixo: "Abaixo", alto: "Elevado", sem_referencia: "—" };
const TREND_LABEL = { subiu: "Subiu", caiu: "Caiu", estavel: "Estável" };

function examReferenceText(ref) {
  if (!ref) return "—";
  return [ref.ref_m_min != null && `≥${ref.ref_m_min}`, ref.ref_m_max != null && `≤${ref.ref_m_max}`].filter(Boolean).join(" — ") || "—";
}

function examDeltaText(marker) {
  if (marker?.delta_abs == null) return "Sem comparação";
  const sign = marker.delta_abs > 0 ? "+" : "";
  const pct = marker.delta_pct != null ? ` (${sign}${marker.delta_pct}%)` : "";
  return `${sign}${marker.delta_abs}${pct}`;
}

function ExamesManuais({ d }) {
  const pid = d.patient.id;
  const [lotes, setLotes] = useState([]);
  const [grupos, setGrupos] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [longitudinal, setLongitudinal] = useState({ resumo: {}, grupos: [], marcadores: [], timeline: [] });
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [grupoFiltro, setGrupoFiltro] = useState("");
  const [dataColeta, setDataColeta] = useState(new Date().toISOString().split("T")[0]);
  const [laboratorio, setLaboratorio] = useState("");
  const [itens, setItens] = useState([]);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(null);
  const [markerOpen, setMarkerOpen] = useState(null);
  const [houseAnalysis, setHouseAnalysis] = useState(null);
  const [analyzingHouse, setAnalyzingHouse] = useState(false);
  const [housePergunta, setHousePergunta] = useState("");

  const load = async () => {
    try {
      const [{ data: ls }, { data: gs }, { data: cat }, { data: long }] = await Promise.all([
        api.get(`/patients/${pid}/exames-manuais`),
        api.get("/referencias/exames-grupos"),
        api.get("/referencias/exames-catalog"),
        api.get(`/patients/${pid}/exames-manuais/longitudinal`),
      ]);
      setLotes(ls);
      setGrupos(gs);
      setCatalog(cat);
      setLongitudinal(long || { resumo: {}, grupos: [], marcadores: [], timeline: [] });
      setMarkerOpen((current) => current || long?.marcadores?.[0] || null);
    } catch {}
  };
  useEffect(() => {
    let active = true;
    Promise.all([
      api.get(`/patients/${pid}/exames-manuais`),
      api.get("/referencias/exames-grupos"),
      api.get("/referencias/exames-catalog"),
      api.get(`/patients/${pid}/exames-manuais/longitudinal`),
    ])
      .then(([{ data: ls }, { data: gs }, { data: cat }, { data: long }]) => {
        if (!active) return;
        setLotes(ls);
        setGrupos(gs);
        setCatalog(cat);
        setLongitudinal(long || { resumo: {}, grupos: [], marcadores: [], timeline: [] });
        setMarkerOpen((current) => current || long?.marcadores?.[0] || null);
      })
      .catch(() => {});
    api.get(`/patients/${pid}/exames-manuais/drhouse-analysis`)
      .then(({ data }) => { if (active && data?.length) setHouseAnalysis(data[0]); })
      .catch(() => {});
    return () => { active = false; };
  }, [pid]);

  const filteredCat = grupoFiltro ? catalog.filter(e => e.grupo === grupoFiltro) : catalog;

  const toggleItem = (exame) => {
    setItens(prev => {
      const exists = prev.find(i => i.codigo === exame.codigo);
      if (exists) return prev.filter(i => i.codigo !== exame.codigo);
      return [...prev, { codigo: exame.codigo, nome: exame.nome, unidade: exame.unidade, grupo: exame.grupo, valor: "" }];
    });
  };

  const setValor = (codigo, val) => {
    setItens(prev => prev.map(i => i.codigo === codigo ? { ...i, valor: val } : i));
  };

  const submitExames = async () => {
    const valid = itens.filter(i => i.valor !== "" && !isNaN(parseFloat(i.valor)));
    if (!valid.length) { toast.error("Preencha ao menos um valor"); return; }
    setSaving(true);
    try {
      const payload = {
        data_coleta: dataColeta,
        laboratorio: laboratorio || null,
        exames: valid.map(i => ({ ...i, valor: parseFloat(i.valor) })),
      };
      if (editingId) await api.put(`/patients/${pid}/exames-manuais/${editingId}`, payload);
      else await api.post(`/patients/${pid}/exames-manuais`, payload);
      toast.success(editingId ? "Exames atualizados!" : "Exames registrados!");
      setShowForm(false); setItens([]); setEditingId(null);
      await load();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail) || "Erro ao salvar"); }
    finally { setSaving(false); }
  };

  const deleteLote = async (emid) => {
    if (!window.confirm("Excluir este registro?")) return;
    await api.delete(`/patients/${pid}/exames-manuais/${emid}`);
    toast.success("Excluído"); await load();
    if (open?.id === emid) setOpen(null);
  };

  const startNewExam = () => {
    setEditingId(null); setDataColeta(new Date().toISOString().split("T")[0]); setLaboratorio(""); setItens([]); setShowForm(true);
  };

  const startEditExam = (batch) => {
    setEditingId(batch.id); setDataColeta(batch.data_coleta); setLaboratorio(batch.laboratorio || "");
    setItens((batch.exames || []).map(({ codigo, nome, unidade, grupo, valor }) => ({ codigo, nome, unidade, grupo, valor })));
    setShowForm(true);
  };

  const downloadPdf = async () => {
    try {
      const r = await api.get(`/patients/${pid}/relatorios/exames`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([r.data], { type: "application/pdf" }));
      const a = document.createElement("a"); a.href = url; a.download = "exames.pdf";
      document.body.appendChild(a); a.click(); a.remove(); window.URL.revokeObjectURL(url);
    } catch { toast.error("Erro ao gerar PDF"); }
  };

  const runDrHouse = async () => {
    setAnalyzingHouse(true);
    try {
      const { data } = await api.post(`/patients/${pid}/exames-manuais/drhouse-analysis`, {
        lote_id: open?.id || null,
        pergunta: housePergunta.trim() || null,
      });
      setHouseAnalysis(data);
      toast.success("Dr. House analisou os exames");
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Erro no Dr. House");
    } finally {
      setAnalyzingHouse(false);
    }
  };

  const resumo = longitudinal?.resumo || {};
  const markerDetail = markerOpen
    ? (longitudinal?.marcadores || []).find((item) => item.codigo === markerOpen.codigo) || markerOpen
    : null;

  return (
    <div className="grid lg:grid-cols-5 gap-5">
      <div className="lg:col-span-2 space-y-4">
        <div className="evo-card p-4 space-y-2">
          <button onClick={() => showForm ? (setShowForm(false), setEditingId(null)) : startNewExam()} className="evo-btn-primary w-full"><Plus className="w-4 h-4" /> {showForm ? "Cancelar" : "Registrar exames"}</button>
          {lotes.length > 0 && <button onClick={downloadPdf} className="evo-btn-secondary w-full"><Download className="w-4 h-4" /> PDF completo</button>}
          {lotes.length > 0 && (
            <>
              <textarea
                value={housePergunta}
                onChange={(e) => setHousePergunta(e.target.value)}
                rows={2}
                placeholder="Pergunta para o Dr. House (opcional)"
                className="evo-input w-full text-sm resize-none"
              />
              <button onClick={runDrHouse} disabled={analyzingHouse} className="evo-btn-secondary w-full">
                {analyzingHouse ? <Loader2 className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}
                {analyzingHouse ? "Dr. House analisando..." : open ? "Dr. House (coleta selecionada)" : "Dr. House (todas as coletas)"}
              </button>
            </>
          )}
        </div>
        <div className="evo-card p-4">
          <h3 className="evo-h3 mb-3">Histórico</h3>
          {lotes.length === 0 ? <div className="text-sm text-gray-500">Nenhum exame manual registrado.</div> : (
            <div className="space-y-2">
              {lotes.map(l => (
                <button key={l.id} onClick={() => setOpen(l)} className={`w-full text-left p-3 rounded-lg border transition-all ${open?.id===l.id?"border-evo-purple/50 bg-evo-purple/10":"border-white/[0.06] hover:border-white/20 bg-evo-bg"}`}>
                  <div className="font-semibold text-sm">{l.data_coleta}</div>
                  <div className="text-[11px] text-gray-500">{l.laboratorio || "—"} · {(l.exames||[]).length} exames</div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {(l.exames||[]).filter(e => e.classificacao !== "normal").slice(0,3).map((e,i) => (
                      <span key={i} className={`text-[9px] px-1.5 py-0.5 rounded-full border ${BADGE[e.classificacao]||BADGE.sem_referencia}`}>{(e.nome||"").slice(0,12)}</span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="lg:col-span-3">
        {showForm ? (
          <div className="evo-card p-5 space-y-4">
            <h3 className="evo-h3">{editingId ? "Editar Registro de Exames" : "Novo Registro de Exames"}</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div><label className="evo-label">Data da coleta</label><input type="date" className="evo-input" value={dataColeta} onChange={e => setDataColeta(e.target.value)} /></div>
              <div><label className="evo-label">Laboratório</label><input className="evo-input" value={laboratorio} onChange={e => setLaboratorio(e.target.value)} placeholder="Opcional" /></div>
            </div>
            <div>
              <label className="evo-label">Filtrar por grupo</label>
              <select className="evo-input" value={grupoFiltro} onChange={e => setGrupoFiltro(e.target.value)}>
                <option value="">Todos os grupos</option>
                {grupos.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div className="max-h-64 overflow-y-auto space-y-1 border border-white/[0.06] rounded-lg p-2">
              {filteredCat.map(exame => {
                const sel = itens.find(i => i.codigo === exame.codigo);
                return (
                  <div key={exame.codigo} className={`flex items-center gap-2 p-2 rounded ${sel ? "bg-evo-purple/10" : "hover:bg-white/[0.02]"}`}>
                    <input type="checkbox" checked={!!sel} onChange={() => toggleItem(exame)} className="accent-evo-purple" />
                    <span className="flex-1 text-sm">{exame.nome}</span>
                    <span className="text-xs text-gray-500">{exame.unidade}</span>
                    {sel && <input type="number" step="0.01" className="evo-input w-24 text-xs" placeholder="Valor" value={sel.valor} onChange={e => setValor(exame.codigo, e.target.value)} />}
                  </div>
                );
              })}
            </div>
            {itens.length > 0 && (
              <div className="bg-evo-bg rounded-lg p-3">
                <div className="text-xs text-gray-500 mb-2">Selecionados com valor: {itens.filter(i=>i.valor).length}/{itens.length}</div>
                <div className="space-y-1">
                  {itens.map(i => (
                    <div key={i.codigo} className="flex items-center gap-2 text-sm">
                      <span className="flex-1">{i.nome}</span>
                      <input type="number" step="0.01" className="evo-input w-24 text-xs" placeholder="Valor" value={i.valor} onChange={e => setValor(i.codigo, e.target.value)} />
                      <span className="text-xs text-gray-500 w-12">{i.unidade}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <button onClick={submitExames} disabled={saving} className="evo-btn-primary w-full">{saving ? "Salvando..." : editingId ? "Atualizar Exames" : "Salvar Exames"}</button>
          </div>
        ) : (
          <div className="space-y-4">
            {lotes.length > 0 && (
              <>
                {houseAnalysis?.content && (
                  <DrHouseResultado key={houseAnalysis.id} pid={pid} sexo={d.patient.sexo} analise={houseAnalysis}
                    lotes={[...lotes].sort((a, b) => String(a.data_coleta).localeCompare(String(b.data_coleta)))} longitudinal={longitudinal} />
                )}

                <div className="grid sm:grid-cols-4 gap-3">
                  <div className="evo-card p-4">
                    <div className="text-[10px] uppercase tracking-wider text-gray-500">Coletas</div>
                    <div className="font-display text-2xl mt-1">{resumo.total_coletas || 0}</div>
                  </div>
                  <div className="evo-card p-4">
                    <div className="text-[10px] uppercase tracking-wider text-gray-500">Marcadores</div>
                    <div className="font-display text-2xl mt-1">{resumo.total_marcadores || 0}</div>
                  </div>
                  <div className="evo-card p-4">
                    <div className="text-[10px] uppercase tracking-wider text-gray-500">Alterados na última</div>
                    <div className="font-display text-2xl mt-1">{resumo.marcadores_alterados_ultima_coleta || 0}</div>
                  </div>
                  <div className="evo-card p-4">
                    <div className="text-[10px] uppercase tracking-wider text-gray-500">Grupos com alteração</div>
                    <div className="font-display text-2xl mt-1">{resumo.grupos_com_alteracao || 0}</div>
                  </div>
                </div>

                <div className="grid xl:grid-cols-5 gap-4">
                  <div className="xl:col-span-2 evo-card p-4 space-y-3">
                    <div>
                      <h3 className="evo-h3">Leitura por grupo</h3>
                      <p className="text-xs text-gray-500 mt-1">Resumo clínico acumulado das coletas manuais.</p>
                    </div>
                    <div className="space-y-2">
                      {(longitudinal.grupos || []).map((grupo) => (
                        <div key={grupo.grupo} className="rounded-lg border border-white/[0.06] bg-evo-bg p-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-sm font-semibold">{grupo.grupo}</div>
                            <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold uppercase ${grupo.alterados ? BADGE.alto : BADGE.normal}`}>
                              {grupo.alterados ? `${grupo.alterados} alterado(s)` : "Sem alteração"}
                            </span>
                          </div>
                          <div className="text-[11px] text-gray-500 mt-1">
                            {grupo.total_exames} medições · última coleta {grupo.ultima_data || "—"}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="xl:col-span-3 evo-card p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <h3 className="evo-h3">Comparativo longitudinal</h3>
                        <p className="text-xs text-gray-500 mt-1">Variação entre as duas coletas mais recentes de cada marcador.</p>
                      </div>
                      {resumo.ultima_data_coleta && <div className="text-[11px] text-gray-500">Última coleta: {resumo.ultima_data_coleta}</div>}
                    </div>
                    <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                      {(longitudinal.marcadores || []).map((marker) => (
                        <button
                          key={marker.codigo}
                          onClick={() => setMarkerOpen(marker)}
                          className={`w-full text-left rounded-lg border p-3 transition-all ${markerDetail?.codigo === marker.codigo ? "border-evo-purple/40 bg-evo-purple/10" : "border-white/[0.06] bg-evo-bg hover:border-white/20"}`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="text-sm font-semibold">{marker.nome}</div>
                              <div className="text-[11px] text-gray-500">{marker.grupo}</div>
                            </div>
                            <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold uppercase ${BADGE[marker.ultima_classificacao] || BADGE.sem_referencia}`}>
                              {BADGE_LABEL[marker.ultima_classificacao] || "—"}
                            </span>
                          </div>
                          <div className="grid sm:grid-cols-3 gap-2 mt-3 text-xs">
                            <div>
                              <div className="text-gray-500">Atual</div>
                              <div className="font-semibold text-white">{marker.ultima_coleta?.valor ?? "—"} {marker.unidade}</div>
                            </div>
                            <div>
                              <div className="text-gray-500">Anterior</div>
                              <div className="font-semibold text-white">{marker.coleta_anterior?.valor ?? "—"} {marker.unidade}</div>
                            </div>
                            <div>
                              <div className="text-gray-500">{TREND_LABEL[marker.trend] || "Variação"}</div>
                              <div className="font-semibold text-white">{examDeltaText(marker)}</div>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                    {markerDetail && (
                      <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-4">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="text-sm font-semibold">{markerDetail.nome}</div>
                            <div className="text-[11px] text-gray-500">{markerDetail.grupo} · {markerDetail.unidade}</div>
                          </div>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold uppercase ${BADGE[markerDetail.ultima_classificacao] || BADGE.sem_referencia}`}>
                            {BADGE_LABEL[markerDetail.ultima_classificacao] || "—"}
                          </span>
                        </div>
                        <div className="mt-3 space-y-2">
                          {(markerDetail.coletas || []).slice().reverse().map((coleta, idx) => (
                            <div key={`${markerDetail.codigo}-${idx}`} className="flex items-center justify-between gap-3 text-sm border-b border-white/[0.05] pb-2 last:border-b-0 last:pb-0">
                              <div>
                                <div className="font-medium">{coleta.data_coleta}</div>
                                <div className="text-[11px] text-gray-500">{coleta.laboratorio || "Laboratório não informado"}</div>
                              </div>
                              <div className="text-right">
                                <div className="font-semibold text-white">{coleta.valor} {markerDetail.unidade}</div>
                                <div className={`text-[11px] ${coleta.classificacao === "normal" ? "text-evo-teal" : coleta.classificacao === "baixo" ? "text-blue-400" : "text-evo-coral"}`}>
                                  {BADGE_LABEL[coleta.classificacao] || "—"}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {!open ? (
              <div className="evo-card p-12 text-center text-gray-500 text-sm"><FlaskConical className="w-7 h-7 mx-auto mb-3 text-gray-600" />Selecione um registro ou registre novos exames.</div>
            ) : (
              <div className="evo-card p-5 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="evo-h3">{open.data_coleta}</h3>
                    <div className="text-xs text-gray-500">{open.laboratorio || "Laboratório não informado"}</div>
                  </div>
                  <div className="flex gap-2"><button onClick={() => startEditExam(open)} className="evo-btn-ghost text-xs"><Edit2 className="w-3.5 h-3.5" /> Editar</button><button onClick={() => deleteLote(open.id)} className="evo-btn-ghost text-evo-coral text-xs"><Trash2 className="w-3.5 h-3.5" /> Excluir</button></div>
                </div>
                {Object.entries(
                  (open.exames||[]).reduce((acc, e) => { (acc[e.grupo] = acc[e.grupo] || []).push(e); return acc; }, {})
                ).map(([grupo, exs]) => (
                  <div key={grupo}>
                    <div className="text-[10px] uppercase tracking-widest text-gray-500 font-semibold mb-2">{grupo}</div>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {exs.map((e, i) => (
                        <div key={i} className="p-3 rounded-lg bg-evo-bg border border-white/[0.04]">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-sm font-semibold">{e.nome}</div>
                            <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold uppercase ${BADGE[e.classificacao]||BADGE.sem_referencia}`}>{BADGE_LABEL[e.classificacao]||"—"}</span>
                          </div>
                          <div className="text-sm mt-1"><span className="font-bold text-white">{e.valor}</span> <span className="text-gray-400">{e.unidade}</span></div>
                          <div className="text-[10px] text-gray-500 mt-1">Ref: {examReferenceText(e.referencia)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
