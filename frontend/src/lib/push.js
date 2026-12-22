// Notificações push e app instalável (PWA). O service worker fica em /sw.js e é registrado no index.js.
import { api } from "@/lib/evo-api";

const b64ParaBytes = (b64) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

export const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const instalado = () => window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
export const pushSuportado = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** "ativo" | "bloqueado" | "inativo" | "precisa_instalar" (iPhone fora do app instalado) | "sem_suporte". */
export async function estadoPush() {
  if (!pushSuportado()) return ehIOS() && !instalado() ? "precisa_instalar" : "sem_suporte";
  if (Notification.permission === "denied") return "bloqueado";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "ativo" : "inativo";
}

/** Pede permissão, inscreve o aparelho e manda a inscrição ao servidor. Devolve o novo estado. */
export async function ativarPush() {
  if (!pushSuportado()) throw new Error(ehIOS() ? "No iPhone, instale o app na tela de início primeiro." : "Este navegador não recebe notificações.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "bloqueado" : "inativo";
  const { data } = await api.get("/push/chave");
  if (!data.disponivel) throw new Error("Os avisos ainda não estão disponíveis no servidor.");
  const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ParaBytes(data.chave) });
  const j = sub.toJSON();
  await api.post("/push/inscrever", { endpoint: j.endpoint, keys: j.keys });
  return "ativo";
}

export async function desativarPush() {
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await api.post("/push/cancelar", { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe();
  }
  return "inativo";
}

/** Android/Chrome: o convite de instalação guardado pelo index.js (null se o navegador não ofereceu). */
export const conviteInstalar = () => window.__rcConviteInstalar || null;
export async function instalarApp() {
  const c = conviteInstalar();
  if (!c) return false;
  c.prompt();
  const r = await c.userChoice;
  window.__rcConviteInstalar = null;
  return r?.outcome === "accepted";
}
