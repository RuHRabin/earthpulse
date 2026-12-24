// sw.js -- service worker: opens the dashboard without a connection, and shows
// notifications on Android. It must stay in the site's top folder.
//
// The site's own files and data always come from the network when there is one,
// so nobody is ever left on an old version. The saved copy is only for when
// the network fails.
const CACHE = "earthpulse-1"; // raise the number to throw away every saved copy

// These addresses contain an exact version, so a saved copy never goes stale.
const FIXED_HOSTS = ["unpkg.com", "cdn.jsdelivr.net", "fonts.gstatic.com"];

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith("earthpulse-") && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// null: not something to save (map tiles, other sites).
function strategyFor(url) {
  if (url.href.startsWith(self.registration.scope)) return networkFirst;
  return FIXED_HOSTS.includes(url.hostname) ? savedFirst : null;
}

// Data files are requested with ?t=<now>, and pages with ?lang= and filters:
// one saved copy serves them all.
function keyFor(url) {
  return url.href.startsWith(self.registration.scope) ? url.origin + url.pathname : url.href;
}

async function save(url, response) {
  if (response.ok) {
    const copy = response.clone();
    await (await caches.open(CACHE)).put(keyFor(url), copy);
  }
  return response;
}

async function networkFirst(request, url) {
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    const saved = await caches.match(keyFor(url));
    if (saved) return saved;
    throw error;
  }
  // A full disk must not get in the way of a page that loaded fine.
  return save(url, response).catch(() => response);
}

async function savedFirst(request, url) {
  const saved = await caches.match(keyFor(url));
  if (saved) return saved;
  const response = await fetch(request);
  return save(url, response).catch(() => response);
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  const strategy = event.request.method === "GET" && strategyFor(url);
  if (strategy) event.respondWith(strategy(event.request, url));
});

self.addEventListener("message", (event) => {
  const urls = (event.data?.save || []).map((href) => new URL(href)).filter(strategyFor);
  event.waitUntil(Promise.allSettled(urls.map(async (url) => save(url, await fetch(url)))));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then((windows) => (windows[0] ? windows[0].focus() : self.clients.openWindow("./")))
  );
});
