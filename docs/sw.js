// Gerado por ferramentas/gerar-sw.mjs a partir de ferramentas/sw-modelo.js. Não edite docs/sw.js à mão.
const VERSAO = "45c984582d2a";
const CACHE = "mapa-vice-city-" + VERSAO;
const ARQUIVOS = [
  "./",
  "app.js",
  "camadas.js",
  "capa.svg",
  "carimbos.js",
  "dados/carimbos.json",
  "dados/icones.json",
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
// A imagem do mapa tem cache próprio, que continua valendo quando só o app muda.
// Os blocos leves vêm na instalação; os detalhados, em segundo plano depois que o app abre.
const CACHE_MAPA = "leonida-mapa-08d3f72412d1";
const MAPA_LEVE = [
  "mapa/4/0-0.webp",
  "mapa/4/0-1.webp",
  "mapa/4/1-0.webp",
  "mapa/4/1-1.webp",
  "mapa/8/0-0.webp"
];
const MAPA_DETALHE = [
  "mapa/1/0-0.webp",
  "mapa/1/0-1.webp",
  "mapa/1/0-2.webp",
  "mapa/1/0-3.webp",
  "mapa/1/0-4.webp",
  "mapa/1/0-5.webp",
  "mapa/1/0-6.webp",
  "mapa/1/0-7.webp",
  "mapa/1/1-0.webp",
  "mapa/1/1-1.webp",
  "mapa/1/1-2.webp",
  "mapa/1/1-3.webp",
  "mapa/1/1-4.webp",
  "mapa/1/1-5.webp",
  "mapa/1/1-6.webp",
  "mapa/1/1-7.webp",
  "mapa/1/2-0.webp",
  "mapa/1/2-1.webp",
  "mapa/1/2-2.webp",
  "mapa/1/2-3.webp",
  "mapa/1/2-4.webp",
  "mapa/1/2-5.webp",
  "mapa/1/2-6.webp",
  "mapa/1/2-7.webp",
  "mapa/1/3-0.webp",
  "mapa/1/3-1.webp",
  "mapa/1/3-2.webp",
  "mapa/1/3-3.webp",
  "mapa/1/3-4.webp",
  "mapa/1/3-5.webp",
  "mapa/1/3-6.webp",
  "mapa/1/3-7.webp",
  "mapa/1/4-0.webp",
  "mapa/1/4-1.webp",
  "mapa/1/4-2.webp",
  "mapa/1/4-3.webp",
  "mapa/1/4-4.webp",
  "mapa/1/4-5.webp",
  "mapa/1/4-6.webp",
  "mapa/1/4-7.webp",
  "mapa/1/5-0.webp",
  "mapa/1/5-1.webp",
  "mapa/1/5-2.webp",
  "mapa/1/5-3.webp",
  "mapa/1/5-4.webp",
  "mapa/1/5-5.webp",
  "mapa/1/5-6.webp",
  "mapa/1/5-7.webp",
  "mapa/2/0-0.webp",
  "mapa/2/0-1.webp",
  "mapa/2/0-2.webp",
  "mapa/2/0-3.webp",
  "mapa/2/1-0.webp",
  "mapa/2/1-1.webp",
  "mapa/2/1-2.webp",
  "mapa/2/1-3.webp",
  "mapa/2/2-0.webp",
  "mapa/2/2-1.webp",
  "mapa/2/2-2.webp",
  "mapa/2/2-3.webp"
];

/** Baixa o que falta, de seis em seis. */
async function guardarMapa(lista) {
  const c = await caches.open(CACHE_MAPA);
  const tem = new Set((await c.keys()).map((r) => r.url));
  const fila = lista.filter((a) => !tem.has(new URL(a, self.registration.scope).href));
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let a; (a = fila.shift());) await c.add(new Request(a, { cache: "reload" }));
  }));
}

// Baixa tudo de uma vez: ou a versão nova fica completa, ou a antiga continua valendo.
self.addEventListener("install", (e) => {
  e.waitUntil(Promise.all([
    caches.open(CACHE).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: "reload" })))),
    guardarMapa(MAPA_LEVE),
  ]));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const n of await caches.keys()) if ((n.startsWith("mapa-vice-city-") || n.startsWith("leonida-mapa-")) && n !== CACHE && n !== CACHE_MAPA) await caches.delete(n);
    await self.clients.claim();
  })());
});
// A versão nova espera a pessoa tocar em "Atualizar", para não trocar o app no meio do uso.
self.addEventListener("message", (e) => { 
  if (e.data === "atualizar") self.skipWaiting();
  // Sem rede no meio do caminho, continua na próxima abertura.
  if (e.data === "guardar-mapa") e.waitUntil(guardarMapa(MAPA_DETALHE).catch(() => {}));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    if (/\/mapa\/\d+\//.test(url.pathname)) return (await (await caches.open(CACHE_MAPA)).match(e.request)) ?? fetch(e.request);
    const c = await caches.open(CACHE);
    const pedido = e.request.mode === "navigate" ? "./" : e.request;
    return (await c.match(pedido, { ignoreSearch: true })) ?? fetch(e.request);
  })());
});
