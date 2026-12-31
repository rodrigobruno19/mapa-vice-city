// Gerado por ferramentas/gerar-sw.mjs a partir de ferramentas/sw-modelo.js. Não edite docs/sw.js à mão.
const VERSAO = "cb745787d100";
const CACHE = "mapa-vice-city-" + VERSAO;
const ARQUIVOS = [
  "./",
  "app.js",
  "camadas.js",
  "capa.svg",
  "carimbos.js",
  "dados/carimbos.json",
  "dados/icones.json",
  "dados/mapa.json",
  "dados/metas.json",
  "dados/pontos.json",
  "dados/trofeus.json",
  "estado.js",
  "estilo.css",
  "fontes/outfit.woff2",
  "fontes/shrikhand.woff2",
  "icones/icone-180.png",
  "icones/icone-192.png",
  "icones/icone-512.png",
  "icones/recortavel-512.png",
  "instalar.js",
  "manifest.webmanifest",
  "mapa.js",
  "rota.js"
];

// Baixa tudo de uma vez: ou a versão nova fica completa, ou a antiga continua valendo.
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: "reload" })))));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const n of await caches.keys()) if (n.startsWith("mapa-vice-city-") && n !== CACHE) await caches.delete(n);
    await self.clients.claim();
  })());
});
// A versão nova espera a pessoa tocar em "Atualizar", para não trocar o app no meio do uso.
self.addEventListener("message", (e) => { if (e.data === "atualizar") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const pedido = e.request.mode === "navigate" ? "./" : e.request;
    return (await c.match(pedido, { ignoreSearch: true })) ?? fetch(e.request);
  })());
});
