// Instalação, uso sem internet e atualização. No artefato do Claude nada disso existe, e o app segue normal.
const $ = (id) => document.getElementById(id);
const DISPENSOU = "mapa-vice-city:sem-convite";
const instalado = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let convite = null;

export const situacao = () => instalado() ? "instalado" : convite ? "pronto" : iphone ? "iphone" : "manual";
export async function instalar() {
  if (!convite) return;
  const c = convite;
  convite = null;
  mostrar();
  await c.prompt();
}
const dispensado = () => { try { return !!localStorage.getItem(DISPENSOU); } catch { return false; } };
function mostrar() { $("convite").hidden = !convite || instalado() || dispensado(); }

export function preparar(aoMudar) {
  if (globalThis.claude || !("serviceWorker" in navigator) || !isSecureContext) return;
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); convite = e; mostrar(); aoMudar(); });
  addEventListener("appinstalled", () => { convite = null; mostrar(); aoMudar(); });
  $("convite-sim").onclick = instalar;
  $("convite-nao").onclick = () => { try { localStorage.setItem(DISPENSOU, "1"); } catch { /* volta na próxima visita */ } mostrar(); };

  // Pede ao navegador para não apagar o progresso quando faltar espaço.
  if (instalado()) navigator.storage?.persist?.().catch(() => {});

  const jaTinha = !!navigator.serviceWorker.controller;
  let pediu = false, recarregou = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!(jaTinha || pediu) || recarregou) return;
    recarregou = true;
    location.reload();
  });
  // Guarda o mapa detalhado para uso sem internet, menos para quem ligou a economia de dados.
  if (!navigator.connection?.saveData) navigator.serviceWorker.ready.then((r) => r.active?.postMessage("guardar-mapa"));
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => {
    const oferecer = () => {
      if (!r.waiting || !navigator.serviceWorker.controller) return;
      $("atualizar").hidden = false;
      $("atualizar-sim").onclick = () => { pediu = true; r.waiting?.postMessage("atualizar"); };
    };
    oferecer();
    r.addEventListener("updatefound", () => r.installing?.addEventListener("statechange", oferecer));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) r.update().catch(() => {}); });
  }).catch(() => {});
}
