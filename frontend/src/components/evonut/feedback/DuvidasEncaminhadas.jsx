import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/evo-api";

/** Painel: dúvidas que o Assistente do app encaminhou (fora do plano). A resposta chega no app do aluno. */
export default function DuvidasEncaminhadas() {
  const [lista, setLista] = useState([]);
  const [resp, setResp] = useState({});
  const carregar = useCallback(() => api.get("/duvidas").then((r) => setLista(r.data || [])).catch(() => {}), []);
  useEffect(() => { carregar(); }, [carregar]);
  if (!lista.length) return null;
  const responder = async (d) => {
    try {
      await api.post(`/duvidas/${d.id}/responder`, { texto: resp[d.id] });
      toast.success("Resposta enviada no app.");
      carregar();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };
  return (
    <section className="rc-card p-4 sm:p-5" data-testid="duvidas-encaminhadas">
      <h2 className="rc-h3">Dúvidas do app <span className="text-rc-amber">{lista.length}</span></h2>
      <p className="mt-1 text-[12px] text-gray-500">O assistente só responde com base no plano; estas ele passou para você.</p>
      <ul className="mt-3 space-y-3">
        {lista.map((d) => (
          <li key={d.id} className="border border-[#1A1F26] bg-black p-3">
            <div className="flex items-baseline justify-between gap-2 text-[12px]"><Link to={`/pacientes/${d.paciente_id}`} className="font-semibold text-white hover:underline">{d.nome}</Link>
              <span className="text-gray-500">{new Date(d.criado_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span></div>
            <p className="mt-1 text-[13.5px] text-gray-100">“{d.pergunta}”</p>
            <div className="mt-2 flex gap-2">
              <input className="rc-input h-10 flex-1 text-[13px]" value={resp[d.id] || ""} onChange={(e) => setResp((r) => ({ ...r, [d.id]: e.target.value }))} placeholder="Responder no app" aria-label={`Resposta para ${d.nome}`} />
              <button type="button" onClick={() => responder(d)} disabled={!(resp[d.id] || "").trim()} className="rc-btn-primary h-10 w-10 p-0" aria-label="Enviar resposta"><Send className="h-4 w-4" /></button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
