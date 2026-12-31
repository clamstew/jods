// So that the page itself opens without a connection
const files = ["/", "/plan.js", "/plan.css"];
addEventListener("install", e => e.waitUntil(caches.open("plan").then(c => c.addAll(files)).then(() => skipWaiting())));
addEventListener("activate", e => e.waitUntil(clients.claim()));
addEventListener("fetch", e => {
  if (e.request.method === "GET") e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit ?? fetch(e.request)));
});
