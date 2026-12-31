// Gerado por ferramentas/gerar-sw.mjs a partir de ferramentas/sw-modelo.js. Não edite docs/sw.js à mão.
const VERSAO = "__VERSAO__";
const CACHE = "mapa-vice-city-" + VERSAO;
const ARQUIVOS = __ARQUIVOS__;
// A imagem do mapa tem cache próprio, que continua valendo quando só o app muda.
// Os blocos leves vêm na instalação; os detalhados, em segundo plano depois que o app abre.
const CACHE_MAPA = "leonida-mapa-__VERSAO_MAPA__";
const MAPA_LEVE = __MAPA_LEVE__;
const MAPA_DETALHE = __MAPA_DETALHE__;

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
