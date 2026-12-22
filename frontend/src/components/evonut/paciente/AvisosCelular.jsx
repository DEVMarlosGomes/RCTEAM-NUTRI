import React, { useEffect, useState } from "react";
import { BellRing, Download, Loader2, Share, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/evo-api";
import { ativarPush, conviteInstalar, desativarPush, ehIOS, estadoPush, instalado, instalarApp } from "@/lib/push";

const CHAVE_DISPENSA = "rc_avisos_dispensado_em";
const dispensadoRecente = () => {
  try { return Date.now() - Number(localStorage.getItem(CHAVE_DISPENSA) || 0) < 14 * 86400000; } catch { return false; }
};

/**
 * Cartão do Hoje: instalar o app na tela de início e ligar os avisos no celular (hora da refeição, hora do treino,
 * plano ou treino novo, resposta do Rogério). Some quando já está tudo ligado ou se o aluno dispensar (volta em 14 dias).
 */
export default function AvisosCelular() {
  const [estado, setEstado] = useState(null);
  const [podeInstalar, setPodeInstalar] = useState(!!conviteInstalar());
  const [ocupado, setOcupado] = useState(false);
  const [dispensado, setDispensado] = useState(dispensadoRecente);

  useEffect(() => {
    estadoPush().then(setEstado).catch(() => setEstado("sem_suporte"));
    const f = () => setPodeInstalar(true);
    window.addEventListener("rc-convite-instalar", f);
    return () => window.removeEventListener("rc-convite-instalar", f);
  }, []);

  if (dispensado || !estado || estado === "ativo" || (estado === "sem_suporte" && !podeInstalar)) return null;
  const dispensar = () => { try { localStorage.setItem(CHAVE_DISPENSA, String(Date.now())); } catch { /* sem armazenamento */ } setDispensado(true); };
  const ativar = async () => {
    setOcupado(true);
    try {
      const novo = await ativarPush();
      setEstado(novo);
      if (novo === "ativo") toast.success("Pronto! Você vai receber os avisos no celular.");
      else if (novo === "bloqueado") toast.error("As notificações estão bloqueadas. Libere nas configurações do navegador.");
    } catch (e) { toast.error(e.message || "Não foi possível ativar agora."); } finally { setOcupado(false); }
  };

  return (
    <section className="rc-card relative border-l-2 border-rc-blue p-4 pr-10" data-testid="avisos-celular">
      <button type="button" onClick={dispensar} className="absolute right-2 top-2 p-2 text-gray-500 hover:text-white" aria-label="Agora não"><X className="h-4 w-4" /></button>
      <div className="flex items-start gap-3">
        <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-rc-blue" />
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-white">Avisos no celular</p>
          <p className="mt-0.5 text-[13px] text-gray-400">Hora de cada refeição, hora do treino, plano ou treino novo e as respostas do Rogério.</p>
          {estado === "precisa_instalar" ? (
            <p className="mt-2 text-[13px] text-gray-200" data-testid="instrucao-ios">
              No iPhone: toque em <Share className="-mt-0.5 inline h-4 w-4" /> <b>Compartilhar</b> › <b>Adicionar à Tela de Início</b>. Depois abra pelo ícone e ative aqui.
            </p>
          ) : estado === "bloqueado" ? (
            <p className="mt-2 text-[13px] text-rc-amber">As notificações estão bloqueadas neste navegador. Libere nas configurações do site para receber os avisos.</p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {estado === "inativo" && <button type="button" onClick={ativar} disabled={ocupado} className="rc-btn-primary h-10" data-testid="ativar-avisos">
                {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />} Ativar avisos</button>}
              {podeInstalar && !instalado() && <button type="button" onClick={async () => { if (await instalarApp()) setPodeInstalar(false); }} className="rc-btn-secondary h-10" data-testid="instalar-app">
                <Download className="h-4 w-4" /> Instalar o app</button>}
            </div>
          )}
          {ehIOS() && estado === "inativo" && !instalado() && <p className="mt-2 text-[12px] text-gray-500">Dica: com o app na tela de início ele abre em tela cheia.</p>}
        </div>
      </div>
    </section>
  );
}

/** Dentro da folha de Avisos: liga/desliga os lembretes de refeição e de treino neste aparelho. */
export function PreferenciasAvisos({ modulos }) {
  const [estado, setEstado] = useState(null);
  const [prefs, setPrefs] = useState(null);
  useEffect(() => {
    estadoPush().then(setEstado).catch(() => setEstado("sem_suporte"));
    api.get("/push/preferencias").then((r) => setPrefs(r.data)).catch(() => {});
  }, []);
  if (!estado || estado === "sem_suporte") return null;
  const salvar = async (k) => {
    const novo = { refeicoes: prefs.refeicoes, treino: prefs.treino, [k]: !prefs[k] };
    setPrefs((c) => ({ ...c, ...novo }));
    await api.put("/push/preferencias", novo).catch(() => toast.error("Não foi possível salvar."));
  };
  const alternarAparelho = async () => {
    try { setEstado(estado === "ativo" ? await desativarPush() : await ativarPush()); } catch (e) { toast.error(e.message || "Não foi possível agora."); }
  };
  const Chave = ({ k, rot }) => (
    <button type="button" onClick={() => salvar(k)} aria-pressed={!!prefs?.[k]} className="flex w-full items-center justify-between py-2.5 text-left text-[14px] text-gray-200">
      {rot}<span className={`h-6 w-11 rounded-full p-0.5 transition-colors ${prefs?.[k] ? "bg-rc-blue" : "bg-white/[0.12]"}`}>
        <span className={`block h-5 w-5 rounded-full bg-white transition-transform ${prefs?.[k] ? "translate-x-5" : ""}`} /></span>
    </button>
  );
  return (
    <div className="mt-4 border-t border-[#1A1F26] pt-3" data-testid="preferencias-avisos">
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">Avisos no celular</div>
      {estado === "ativo" && prefs ? (
        <div className="divide-y divide-[#1A1F26]">
          {(modulos || []).includes("dieta") && <Chave k="refeicoes" rot="Hora das refeições" />}
          {(modulos || []).includes("treino") && <Chave k="treino" rot="Hora do treino" />}
        </div>
      ) : <p className="mt-1 text-[13px] text-gray-400">{estado === "bloqueado" ? "Bloqueados nas configurações do navegador." : estado === "precisa_instalar" ? "No iPhone, instale o app na tela de início para receber." : "Desligados neste aparelho."}</p>}
      {estado !== "bloqueado" && estado !== "precisa_instalar" && (
        <button type="button" onClick={alternarAparelho} className="mt-1 text-[13px] text-rc-blueLight underline">{estado === "ativo" ? "Desligar neste aparelho" : "Ligar neste aparelho"}</button>
      )}
    </div>
  );
}
