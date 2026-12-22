import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "@/App";

// App instalável + notificações push: service worker (só no build de produção) e convite de instalação do Android
if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
  window.addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(() => {}); });
}
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  window.__rcConviteInstalar = e;
  window.dispatchEvent(new Event("rc-convite-instalar"));
});

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
