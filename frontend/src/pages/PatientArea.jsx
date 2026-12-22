import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, ClipboardCheck, Dumbbell, LineChart, LogOut, MessageCircle, Salad, Sun } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/evo-api";
import RCLogo from "@/components/evonut/RCLogo";
import Hoje from "@/components/evonut/paciente/Hoje";
import Dieta from "@/components/evonut/paciente/Dieta";
import TreinoTab, { EmbedTreino } from "@/components/evonut/paciente/TreinoEmbutido";
import Feedback from "@/components/evonut/paciente/Feedback";
import Assistente from "@/components/evonut/paciente/Assistente";
import MinhasAvaliacoes from "@/components/evonut/paciente/MinhasAvaliacoes";
import { Folha } from "@/components/evonut/paciente/ui";
import { PreferenciasAvisos } from "@/components/evonut/paciente/AvisosCelular";

const ABAS = [
  { k: "hoje", label: "Hoje", icon: Sun },
  { k: "dieta", label: "Dieta", icon: Salad, modulo: "dieta" },
  { k: "treino", label: "Treino", icon: Dumbbell, modulo: "treino" },
  { k: "evolucao", label: "Evolução", icon: LineChart },
  { k: "feedback", label: "Feedback", icon: ClipboardCheck, modulo: "feedback" },
  { k: "assistente", label: "Assistente", icon: MessageCircle },
];
const CHAVE_VISTO = "rc_avisos_vistos_em";
const lerVisto = () => { try { return localStorage.getItem(CHAVE_VISTO) || ""; } catch { return ""; } };

/**
 * App do aluno (2ª etapa · cli0): menu de baixo Hoje · Dieta · Treino · Evolução · Feedback · Assistente. A área mostra só os
 * módulos ligados no CRM (Nutrição, Gold, Training ou ligados à mão). Avisos: plano atualizado, avaliação publicada, retorno do feedback.
 */
export default function PatientArea() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [aba, setAba] = useState(() => new URLSearchParams(window.location.search).get("aba") || "hoje");
  const [modulos, setModulos] = useState(null);
  const [horario, setHorario] = useState(null);
  const [treinoHash, setTreinoHash] = useState(null);
  const [avisos, setAvisos] = useState([]);
  const [visto, setVisto] = useState(lerVisto);
  const [avisosAbertos, setAvisosAbertos] = useState(false);

  useEffect(() => {
    api.get("/patient/me").then((r) => { setModulos(r.data?.modulos || ["dieta", "feedback_nutricional"]); setHorario(r.data?.treino_horario || null); })
      .catch(() => setModulos(["dieta", "feedback_nutricional"]));
    api.get("/patient/avisos").then((r) => setAvisos(r.data || [])).catch(() => {});
  }, []);
  // treino: abrir numa tela do app de treino (hash) e num treino da rotina (tal = índice: 0 = A, 1 = B…)
  const ir = useCallback((k, hash, tal) => {
    if (k === "treino") setTreinoHash(hash || tal != null ? { hash: hash || "aluno-treinos", tal } : null);
    setAba(k); window.scrollTo({ top: 0 });
  }, []);
  // telas de treino do Rogério (iframe do mesmo site) pedem para trocar de aba: "abrir o treino", "responder o relatório"...
  useEffect(() => {
    const ouvir = (e) => {
      if (e.origin !== window.location.origin || !e.data?.rcIr) return;
      const destino = { hoje: "hoje", feedback: "feedback", evolucao: "evolucao", treino: "treino" }[e.data.rcIr];
      if (destino) ir(destino, e.data.hash ? e.data.hash.replace(/^#/, "") : null, Number.isInteger(e.data.tal) ? e.data.tal : null);
    };
    window.addEventListener("message", ouvir);
    return () => window.removeEventListener("message", ouvir);
  }, [ir]);
  const abas = ABAS.filter((t) => !t.modulo || !modulos || (t.modulo === "feedback" ? modulos.some((m) => m.startsWith("feedback")) : modulos.includes(t.modulo)));
  const novos = avisos.filter((a) => String(a.created_at) > visto).length;
  const abrirAvisos = () => {
    setAvisosAbertos(true);
    const agora = new Date().toISOString();
    try { localStorage.setItem(CHAVE_VISTO, agora); } catch { /* sem armazenamento */ }
    setTimeout(() => setVisto(agora), 400);
  };
  const destinoDoAviso = (a) => ({ treino_atualizado: "treino", correcao_video: "treino", conquista: "hoje", avaliacao_publicada: "evolucao", retorno_feedback: "feedback", lembrete_feedback: "feedback", resposta_duvida: "assistente" }[a.kind] || "hoje");

  const sair = async () => { navigate("/", { replace: true }); await logout(); };

  return (
    <div className="relative min-h-[100dvh] pb-[calc(5.5rem+env(safe-area-inset-bottom))] text-gray-100 sm:pb-12">
      <header className="sticky top-0 z-30 border-b border-[#1A1F26] bg-black/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5"><RCLogo size={28} variant="blue" /><span className="rc-display text-[14px] text-white">Rogério Costa</span></div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={abrirAvisos} className="relative p-2.5 text-gray-300 hover:text-white" aria-label={`Avisos${novos ? ` (${novos} novos)` : ""}`} data-testid="avisos">
              <Bell className="h-5 w-5" />{novos > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center bg-rc-blue px-1 text-[10px] font-bold text-black">{novos}</span>}
            </button>
            <button type="button" data-testid="patient-logout" onClick={sair} className="p-2.5 text-gray-400 hover:text-white" title="Sair" aria-label="Sair"><LogOut className="h-4 w-4" /></button>
          </div>
        </div>
        {/* computador e tablet: abas no topo */}
        <nav className="mx-auto hidden max-w-3xl gap-1 px-4 pb-2 sm:flex sm:px-6" aria-label="Seções">
          {abas.map((t) => (
            <button key={t.k} type="button" onClick={() => ir(t.k)} aria-current={aba === t.k ? "page" : undefined} data-testid={`tab-${t.k}`}
              className={`flex h-10 items-center gap-2 px-3.5 text-[13.5px] ${aba === t.k ? "bg-white/[0.08] font-semibold text-white" : "text-gray-400 hover:text-white"}`}>
              <t.icon className={`h-4 w-4 ${aba === t.k ? "text-rc-blue" : ""}`} strokeWidth={1.75} />{t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-4 sm:px-6 sm:pt-6" data-testid="app-aluno">
        <div key={aba} className="animate-fade-up">
          {aba === "hoje" && <Hoje onIr={ir} usuario={user} />}
          {aba === "dieta" && <Dieta />}
          {aba === "treino" && <TreinoTab hash={treinoHash?.hash} tal={treinoHash?.tal} horario={horario} />}
          {aba === "evolucao" && <Evolucao comTreino={(modulos || []).includes("treino")} />}
          {aba === "feedback" && <Feedback onIr={ir} />}
          {aba === "assistente" && <Assistente />}
        </div>
      </main>

      {/* celular: menu de baixo */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-[#1A1F26] bg-black/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl sm:hidden" aria-label="Seções" data-testid="patient-tabs">
        <div className="grid" style={{ gridTemplateColumns: `repeat(${abas.length}, minmax(0, 1fr))` }}>
          {abas.map((t) => (
            <button key={t.k} type="button" onClick={() => ir(t.k)} aria-current={aba === t.k ? "page" : undefined} data-testid={`tab-m-${t.k}`}
              className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] ${aba === t.k ? "font-semibold text-rc-blue" : "text-gray-500"}`}>
              <t.icon className="h-5 w-5" strokeWidth={1.75} />{t.label}
            </button>
          ))}
        </div>
      </nav>

      {avisosAbertos && (
        <Folha titulo="Avisos" onFechar={() => setAvisosAbertos(false)} testid="lista-avisos">
          {!avisos.length ? <p className="text-[13px] text-gray-500">Nenhum aviso por enquanto.</p> : (
            <ul className="divide-y divide-[#1A1F26]">
              {avisos.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => { setAvisosAbertos(false); ir(destinoDoAviso(a)); }} className="w-full py-3 text-left">
                    <span className={`block text-[14px] ${String(a.created_at) > visto ? "font-semibold text-white" : "text-gray-300"}`}>{a.content}</span>
                    <span className="text-[11.5px] text-gray-500">{new Date(a.created_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <PreferenciasAvisos modulos={modulos} />
        </Folha>
      )}
    </div>
  );
}

/** Evolução: medidas e avaliações (Corpo) e, para quem treina, a evolução das cargas do app de treino (Cargas). */
function Evolucao({ comTreino }) {
  const [vista, setVista] = useState("corpo");
  return (
    <div className="space-y-3">
      {comTreino && (
        <div className="inline-flex border border-[#1A1F26]" role="tablist" aria-label="Evolução" data-testid="evolucao-vistas">
          {[["corpo", "Corpo"], ["cargas", "Cargas"]].map(([k, rot]) => (
            <button key={k} type="button" role="tab" aria-selected={vista === k} onClick={() => setVista(k)}
              className={`h-10 px-5 text-[13.5px] ${vista === k ? "bg-white/[0.08] font-semibold text-white" : "text-gray-400"}`}>{rot}</button>
          ))}
        </div>
      )}
      {vista === "cargas" && comTreino ? <EmbedTreino modo="evolucao" /> : <MinhasAvaliacoes />}
    </div>
  );
}

