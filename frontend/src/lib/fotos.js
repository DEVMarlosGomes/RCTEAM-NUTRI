// Fotos de avaliação e do feedback semanal: 4 posições (2ª etapa · ava1/cli0).
// A foto antiga "lado" (quando eram 3 posições) conta como lado direito.
export const POSES_FOTO = [
  ["frente", "Frente"],
  ["costas", "Costas"],
  ["lado_direito", "Lado dir."],
  ["lado_esquerdo", "Lado esq."],
];
export const poseNormal = (pose) => (pose === "lado" ? "lado_direito" : pose);

/** {pose: valor} de uma lista de fotos [{pose, ...}] já com "lado" → "lado_direito". */
export function porPose(lista, valor = (f) => f) {
  const out = {};
  for (const f of lista || []) {
    const p = poseNormal(f.pose);
    if (!out[p] || f.pose !== "lado") out[p] = valor(f);
  }
  return out;
}

/** Reduz a foto (lado maior 1280 px, JPEG 0,82) antes de enviar. Aceita File/Blob ou um canvas. */
export async function reduzirFoto(origem, lado = 1280) {
  const desenhar = (img, w, h) => {
    const k = Math.min(1, lado / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.82);
  };
  if (origem instanceof HTMLCanvasElement) return desenhar(origem, origem.width, origem.height);
  const url = URL.createObjectURL(origem);
  try {
    const img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = url; });
    return desenhar(img, img.naturalWidth, img.naturalHeight);
  } finally { URL.revokeObjectURL(url); }
}
