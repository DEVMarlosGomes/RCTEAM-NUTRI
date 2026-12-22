import React, { useEffect, useState } from "react";
import { Loader2, Share2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/evo-api";
import { fmtData, fmtKg } from "@/lib/treino";
import { Eyebrow } from "./ui";

const num = (v) => Math.round(Number(v) || 0).toLocaleString("pt-BR");

/** Linhas do resumo (as mesmas no cartão e na imagem). */
function linhas(r) {
  const out = [];
  if (r.treino) out.push([`${r.treino.feitos} de ${r.treino.meta}`, "treinos na semana"]);
  if (r.treino?.volume_kg) out.push([`${num(r.treino.volume_kg)} kg`, "levantados no total"]);
  if (r.dieta?.aderencia != null) out.push([`${r.dieta.aderencia}%`, "da dieta seguida"]);
  if (r.agua?.media_ml) out.push([`${(r.agua.media_ml / 1000).toFixed(1).replace(".", ",")} L`, `de água por dia (meta ${(r.agua.meta / 1000).toFixed(1).replace(".", ",")} L)`]);
  return out;
}

/**
 * Resumo da semana (sábado a segunda no Hoje): treinos, volume, dieta, água e recordes de carga, com imagem pronta
 * para compartilhar (1080 × 1350, formato do feed do Instagram).
 */
export default function ResumoSemana() {
  const [r, setR] = useState(null);
  const [gerando, setGerando] = useState(false);
  useEffect(() => { api.get("/patient/resumo-semana").then((x) => setR(x.data)).catch(() => {}); }, []);
  if (!r || !r.mostrar_no_hoje) return null;
  const ls = linhas(r);
  const recs = r.treino?.recordes || [];

  const compartilhar = async () => {
    setGerando(true);
    try {
      const blob = await imagem(r, ls, recs);
      const arq = new File([blob], "minha-semana.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [arq] })) {
        await navigator.share({ files: [arq], title: "Minha semana", text: "Minha semana com o Rogério Costa" });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a"); a.href = url; a.download = "minha-semana.png"; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
    } catch (e) { if (e?.name !== "AbortError") toast.error("Não foi possível gerar a imagem."); } finally { setGerando(false); }
  };

  return (
    <section className="rc-card p-4" data-testid="resumo-semana">
      <div className="flex items-start justify-between gap-2">
        <div><Eyebrow className="text-rc-blue">{r.fechada ? "Sua semana" : "Sua semana até agora"}</Eyebrow>
          <div className="mt-0.5 text-[12.5px] text-gray-400">{fmtData(r.de)} a {fmtData(r.ate)}</div></div>
        <button type="button" onClick={compartilhar} disabled={gerando} className="rc-btn-ghost h-9 text-[12.5px]" data-testid="compartilhar-semana">
          {gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />} Compartilhar</button>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2">
        {ls.map(([v, rot]) => (
          <div key={rot} className="border border-[#1A1F26] p-3"><dt className="sr-only">{rot}</dt>
            <dd className="text-[20px] font-semibold tabular text-white">{v}</dd><div className="text-[12px] text-gray-400">{rot}</div></div>
        ))}
      </dl>
      {recs.length > 0 && (
        <ul className="mt-3 space-y-1" data-testid="recordes-semana">
          {recs.slice(0, 3).map((x) => (
            <li key={x.exercicio_nome} className="flex items-center gap-2 text-[13.5px] text-gray-100">
              <Trophy className="h-4 w-4 shrink-0 text-rc-amber" /><span className="min-w-0 flex-1 truncate">Recorde no {x.exercicio_nome}</span>
              <span className="shrink-0 tabular text-gray-400">{fmtKg(x.anterior)} → <b className="text-white">{fmtKg(x.carga)}</b></span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function imagem(r, ls, recs) {
  const W = 1080, H = 1350;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  await document.fonts?.ready;
  g.fillStyle = "#090C10"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#0081FD"; g.fillRect(0, 0, W, 14);
  const logo = await new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = "/brand/icon-192.png"; });
  if (logo) g.drawImage(logo, 80, 90, 96, 96);
  g.fillStyle = "#FFFFFF"; g.font = "600 34px Michroma, Barlow, sans-serif"; g.fillText("ROGÉRIO COSTA", 200, 150);
  g.fillStyle = "#8B95A3"; g.font = "500 34px Barlow, sans-serif"; g.fillText(`Semana de ${fmtData(r.de)} a ${fmtData(r.ate)}`, 80, 280);
  g.fillStyle = "#FFFFFF"; g.font = "700 88px Barlow, sans-serif"; g.fillText(`A semana do ${r.nome}`.slice(0, 22), 80, 380);
  let y = 500;
  ls.slice(0, 4).forEach(([v, rot]) => {
    g.fillStyle = "#11151B"; g.fillRect(80, y - 70, W - 160, 130);
    g.fillStyle = "#0081FD"; g.fillRect(80, y - 70, 8, 130);
    g.fillStyle = "#FFFFFF"; g.font = "700 64px Barlow, sans-serif"; g.fillText(v, 120, y + 18);
    const larg = g.measureText(v).width;
    g.fillStyle = "#AEB6C1"; g.font = "500 34px Barlow, sans-serif"; g.fillText(rot, 140 + larg, y + 14);
    y += 160;
  });
  recs.slice(0, 2).forEach((x) => {
    g.fillStyle = "#FFA53B"; g.font = "700 40px Barlow, sans-serif";
    g.fillText(`🏆 Recorde: ${x.exercicio_nome} ${fmtKg(x.carga)}`.slice(0, 44), 80, y + 10);
    y += 64;
  });
  g.fillStyle = "#5C6672"; g.font = "500 30px Barlow, sans-serif"; g.fillText("Nutrição e treino com o Rogério Costa", 80, H - 80);
  return new Promise((ok) => c.toBlob(ok, "image/png"));
}
