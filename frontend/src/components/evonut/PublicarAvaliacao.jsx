import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Send, X } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/evo-api";

/**
 * ava1: o Rogério revisa a avaliação, escreve o comentário (aparece no app) e publica. O aluno só vê depois de
 * publicada e recebe a notificação "O Rogério publicou sua Avaliação N".
 */
export default function PublicarAvaliacao({ pid, avaliacao, numero, onFechar, onFeito }) {
  const [comentario, setComentario] = useState(avaliacao.comentario || "");
  const [salvando, setSalvando] = useState(false);
  const publicada = !!avaliacao.publicada;
  const enviar = async (publicar) => {
    setSalvando(true);
    try {
      await api.post(`/patients/${pid}/evaluations/${avaliacao.id}/publicar`, { publicar, comentario });
      toast.success(publicar ? (publicada ? "Comentário atualizado." : `Avaliação ${numero} publicada. O aluno recebeu o aviso no app.`) : "Avaliação escondida do aluno.");
      onFeito?.();
      onFechar();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setSalvando(false); }
  };
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4" role="dialog" aria-label="Publicar avaliação">
      <div className="rc-card w-full max-w-lg p-5 sm:p-6" data-testid="publicar-avaliacao">
        <div className="flex items-start justify-between gap-3">
          <h2 className="rc-h3">{publicada ? "Avaliação publicada" : "Publicar para o aluno"} · {numero}ª</h2>
          <button type="button" onClick={onFechar} className="rc-btn-ghost p-2" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        <p className="mt-2 text-[13px] text-gray-400">O aluno vê esta avaliação em "Evolução", com o resumo, o gráfico, as fotos e o seu comentário. Os números aparecem arredondados.</p>
        <label className="mt-4 block"><span className="rc-label">Comentário para o aluno</span>
          <textarea className="rc-input mt-1 min-h-[96px]" value={comentario} onChange={(e) => setComentario(e.target.value)}
            placeholder="Ex.: Ótima evolução: −3,2 kg de gordura mantendo a massa magra." data-testid="comentario-avaliacao" /></label>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {publicada && <button type="button" onClick={() => enviar(false)} disabled={salvando} className="rc-btn-ghost h-10 mr-auto">Esconder do aluno</button>}
          <button type="button" onClick={onFechar} className="rc-btn-ghost h-10">Cancelar</button>
          <button type="button" onClick={() => enviar(true)} disabled={salvando} className="rc-btn-primary h-10" data-testid="confirmar-publicar">
            <Send className="h-4 w-4" /> {publicada ? "Salvar comentário" : "Publicar para o aluno"}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
