// Bump with index.html and G.BUILD. Each release gets a complete, immutable shell.
const BUILD = "b44";
const SCOPE = self.registration.scope;
const PREFIX = `core-deep-mining:${SCOPE}:`;
const CACHE = PREFIX + BUILD;
const INDEX = new URL("index.html", SCOPE).href;
const VERSIONED = [
  "manifest.webmanifest", "styles.css",
  "js/dock-paint.js", "js/hangar-mesh.js", "js/cutter-mesh.js", "js/station-mesh.js", "js/hangar.js",
  "js/ship-model.js", "js/station-model.js", "js/dock-display.js", "js/dock.js",
  "js/avionics.js", "js/jobs.js", "js/salvage.js",
  "js/expedition.js", "js/chart.js", "js/regions.js",
  "js/util.js", "js/config.js", "js/audio.js", "js/effects.js", "js/route.js",
  "js/world.js", "js/camera.js", "js/input.js",
  "js/economy.js", "js/entities.js", "js/save.js", "js/ui.js", "js/game.js", "js/main.js",
].map((path) => `${path}?v=${BUILD}`);
const SHELL = new Set([
  INDEX, ...VERSIONED, "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png",
].map((path) => new URL(path, SCOPE).href));

async function install() {
  const cache = await caches.open(CACHE);
  // addAll is atomic. A failed fetch rejects install and leaves the active worker in charge.
  await cache.addAll(Array.from(SHELL, (url) => new Request(url, { cache: "reload" })));
  const html = await (await cache.match(INDEX)).text();
  if (!VERSIONED.every((path) => html.includes(`"${path}"`))) {
    throw new Error("CORE shell and worker builds differ");
  }
  await self.skipWaiting();
}

async function activate() {
  // Several games can share an origin. Only retire releases owned by this exact scope.
  const old = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE);
  await Promise.all(old.map((key) => caches.delete(key)));
  await self.clients.claim();
}

self.addEventListener("install", (event) => event.waitUntil(install()));
self.addEventListener("activate", (event) => event.waitUntil(activate()));
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  let key = req.url;
  if (req.mode === "navigate") {
    const page = new URL(req.url);
    page.search = "";
    page.hash = "";
    if (page.href === SCOPE || page.href === INDEX) key = INDEX;
  }
  if (!SHELL.has(key)) return;
  // Keep HTML and scripts on one build even if a newer deployment is incomplete.
  event.respondWith(caches.match(key, { cacheName: CACHE }).then((hit) => hit || fetch(req)));
});
