// Tiene in memoria la pagina e l'ultima analisi, così l'app si apre anche senza rete.
// Radar, stazioni e webcam (altri siti) passano sempre dalla rete.
const CACHE = "neve-pdl-v18";
const BASE = ["./", "./index.html", "./manifest.webmanifest", "./stile.css", "./app.js", "./valle.js", "./verifica.js", "./notte.js", "./conferma.js", "./fresche.js", "./valle.json", "./valle-a3.webp", "./valle-b3.webp", "./icona.svg", "./icona-192.png"];
// dati orari: bundle.json (analisi) e verifica.json (voti), qui o sul ramo dei dati
const DATI = /\/(bundle|verifica)\.json$/;
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE))); self.skipWaiting(); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || (u.origin !== location.origin && !/\/claude\/dati\/(bundle|verifica)\.json$/.test(u.pathname))) return;
  e.respondWith(fetch(u.href, {cache: "no-cache"}).then((r) => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(DATI.test(u.pathname) ? u.origin + u.pathname : e.request, copia)); }
    return r;
  }).catch(() => caches.match(DATI.test(u.pathname) ? u.origin + u.pathname : e.request, {ignoreSearch: true})));
});
