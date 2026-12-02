import React, { useEffect, useRef, useState } from "react";
import { Check, FileText, Loader2, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/evo-api";
import { Eyebrow } from "./ui";

const TIPOS_CHAT = new Set([undefined, null, "assistente", "resposta_duvida"]);

/** Assistente (cli0 item 10): responde só com base no plano; fora disso encaminha ao Rogério. Exames novos por aqui. */
export default function Assistente() {
  const [msgs, setMsgs] = useState(null);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [exames, setExames] = useState([]);
  const [subindo, setSubindo] = useState(false);
  const fim = useRef(null);
  const arquivo = useRef(null);
  useEffect(() => {
    api.get("/patient/chat").then((r) => setMsgs((r.data || []).filter((m) => TIPOS_CHAT.has(m.kind)).slice(-40))).catch(() => setMsgs([]));
    api.get("/patient/exams").then((r) => setExames(r.data || [])).catch(() => {});
  }, []);
  useEffect(() => { fim.current?.scrollIntoView({ block: "end" }); }, [msgs]);

  const enviar = async () => {
    const t = texto.trim();
    if (!t || enviando) return;
    setTexto("");
    setMsgs((m) => [...(m || []), { id: `u${Date.now()}`, role: "user", content: t }]);
    setEnviando(true);
    try {
      const { data } = await api.post("/patient/assistente", { message: t });
      setMsgs((m) => [...m, data]);
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setEnviando(false); }
  };
  const enviarExame = async (f) => {
    if (!f) return;
    setSubindo(true);
    try {
      const fd = new FormData(); fd.append("file", f);
      const { data } = await api.post("/patient/exames", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("Exame enviado. O Rogério recebe um aviso.");
      setExames((l) => [{ id: data.id, file_name: data.file_name, created_at: new Date().toISOString(), origem: "app" }, ...l]);
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setSubindo(false); }
  };

  return (
    <div className="space-y-3" data-testid="aba-assistente">
      <section className="rc-card flex min-h-[55dvh] flex-col p-4">
        <Eyebrow>Dúvidas do seu plano</Eyebrow>
        <div className="mt-3 flex-1 space-y-2 overflow-y-auto" aria-live="polite">
          {msgs == null ? <Loader2 className="mx-auto h-5 w-5 animate-spin text-gray-500" /> : msgs.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-gray-500">Pergunte, por exemplo: “Posso trocar o arroz do almoço por batata-doce?”</p>
          ) : msgs.map((m) => (
            <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] whitespace-pre-line px-3 py-2 text-[14px] ${m.role === "user" ? "bg-rc-blue text-black" : "border border-[#1A1F26] bg-black text-gray-100"}`}>
                {m.content}
                {m.encaminhado && <div className="mt-1 text-[12px] font-semibold text-rc-blueLight"><Check className="-mt-0.5 mr-1 inline h-3.5 w-3.5" />Enviado para ele</div>}
              </div>
            </div>
          ))}
          {enviando && <div className="text-[12.5px] text-gray-500"><Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" />respondendo…</div>}
          <div ref={fim} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); enviar(); }} className="mt-3 flex gap-2">
          <input className="rc-input h-12 flex-1" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva sua dúvida" aria-label="Sua dúvida" data-testid="pergunta-assistente" />
          <button type="submit" disabled={!texto.trim() || enviando} className="rc-btn-primary h-12 w-12 p-0" aria-label="Enviar"><Send className="h-4 w-4" /></button>
        </form>
        <p className="mt-2 text-[11.5px] text-gray-500">Responde só com base no seu plano. Fora disso, encaminha ao Rogério.</p>
      </section>
      <section className="rc-card p-4" data-testid="exames-aluno">
        <div className="flex items-center justify-between gap-2">
          <div><Eyebrow>Exames</Eyebrow><div className="text-[13px] text-gray-300">Enviar foto ou PDF</div></div>
          <button type="button" onClick={() => arquivo.current?.click()} disabled={subindo} className="rc-btn-secondary h-11">{subindo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Enviar</button>
          <input ref={arquivo} type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={(e) => { enviarExame(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        {exames.length > 0 && (
          <ul className="mt-2 divide-y divide-[#1A1F26]">
            {exames.slice(0, 8).map((x) => (
              <li key={x.id} className="flex min-h-10 items-center gap-2 text-[13px]"><FileText className="h-4 w-4 shrink-0 text-gray-500" /><span className="min-w-0 flex-1 truncate text-gray-200">{x.file_name}</span>
                <span className="shrink-0 text-[12px] text-gray-500">{new Date(x.created_at).toLocaleDateString("pt-BR")}</span></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
