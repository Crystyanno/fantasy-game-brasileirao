/*
 * Só mostra um aviso quando falta internet.
 *
 * Guarda no aparelho apenas a página do aviso. Páginas do jogo, respostas do
 * servidor e dados da conta nunca são guardados: tudo vem sempre da rede.
 * Ao mudar o aviso, mude também o número em CACHE.
 */
const CACHE = "sem-internet-1";
const PAGE = "/sem-internet.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(PAGE, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  // Só a abertura de páginas; o resto segue direto para a rede.
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(async () => (await caches.match(PAGE)) ?? Response.error()),
  );
});
