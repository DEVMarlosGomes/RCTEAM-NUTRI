// Treino (integração FitMaster): utilidades compartilhadas entre a ficha do paciente, a biblioteca e o app do aluno.

/** Link assinado que o backend devolve ("/api/treino/arquivos/...?t=") → URL completa (vídeo e PDF não mandam token). */
export const urlArquivo = (caminho) => (caminho ? `${process.env.REACT_APP_BACKEND_URL || ""}${caminho}` : null);

/** "90" → "1:30"; "45" → "45 s". */
export const fmtDescanso = (s) => {
  const n = Number(s) || 0;
  if (n < 60) return `${n} s`;
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
};

export const fmtKg = (v) => (v == null || v === "" ? "—" : `${String(Math.round(Number(v) * 10) / 10).replace(".", ",")} kg`);

export const fmtData = (iso) => (iso ? `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}` : "—");

/** Bipe curto no fim do descanso (sem arquivo de áudio) + vibração no celular. */
export function avisoFimDescanso() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.2);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch { /* sem áudio */ }
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* sem vibração */ }
}

/** Primeiro número da carga prescrita ("30", "30-35 kg", "12,5") → número para pré-preencher. */
export const cargaPrescrita = (txt) => {
  const m = String(txt || "").replace(",", ".").match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : "";
};
