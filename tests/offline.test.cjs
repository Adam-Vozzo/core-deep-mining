const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const source = read("sw.js");
const html = read("index.html");
const scope = "https://example.test/games/core/";
const url = (file) => new URL(file, scope).href;

// Run the real worker with in-memory CacheStorage. Only install has network access.
function worker(storage, { script = source, page = html, fail = false, root = scope } = {}) {
  const listeners = {};
  const lifecycle = [];
  const caches = {
    keys: async () => [...storage.keys()],
    delete: async (name) => storage.delete(name),
    match: async (key, { cacheName }) => storage.get(cacheName)?.get(key),
    async open(name) {
      if (!storage.has(name)) storage.set(name, new Map());
      const cache = storage.get(name);
      return {
        async addAll(requests) {
          if (fail) throw new Error("asset unavailable");
          for (const request of requests) {
            assert.equal(request.cache, "reload");
            cache.set(request.url, new Response(request.url.endsWith("/index.html") ? page : request.url));
          }
        },
        match: async (key) => cache.get(key)?.clone(),
      };
    },
  };
  const self = {
    registration: { scope: root },
    addEventListener: (name, handler) => { listeners[name] = handler; },
    skipWaiting: async () => lifecycle.push("skipWaiting"),
    clients: { claim: async () => lifecycle.push("claim") },
  };
  const fetch = async () => { throw new Error("offline"); };
  vm.runInNewContext(script, { self, caches, fetch, Request, URL });
  return {
    lifecycle,
    run(name) {
      let work;
      listeners[name]({ waitUntil(p) { work = p; } });
      assert.ok(work, name + " must wait for completion");
      return work;
    },
    request(file, mode = "cors", method = "GET") {
      let response;
      listeners.fetch({ request: { url: url(file), method, mode }, respondWith(p) { response = p; } });
      return response;
    },
  };
}

test("one install covers all entry URLs and assets referenced by HTML and manifest", async () => {
  const storage = new Map();
  const app = worker(storage);
  await app.run("install");
  await app.run("activate");
  assert.deepEqual(app.lifecycle, ["skipWaiting", "claim"]);
  for (const entry of ["./", "./?from=home", "index.html", "index.html?seed=42"]) {
    const response = await app.request(entry, "navigate");
    assert.equal(await response.clone().text(), html);
  }
  const assets = Array.from(html.matchAll(/(?:src|href)="([^"]+)"/g), (match) => match[1]);
  assets.push(...JSON.parse(read("manifest.webmanifest")).icons.map((icon) => icon.src));
  for (const asset of new Set(assets)) {
    assert.ok(fs.existsSync(path.join(__dirname, "..", asset.split("?")[0])), asset);
    const response = await app.request(asset);
    assert.equal(await response.clone().text(), url(asset));
  }
  const [cache] = storage.values();
  assert.deepEqual(new Set(cache.keys()), new Set(["index.html", ...assets].map(url)));
});

test("leave unrelated requests, different versions and non-GET methods alone", () => {
  const app = worker(new Map());
  assert.equal(app.request("../index.html", "navigate"), undefined);
  assert.equal(app.request("https://elsewhere.test/games/core/", "navigate"), undefined);
  assert.equal(app.request("unrelated.json"), undefined);
  assert.equal(app.request("js/main.js?v=unknown"), undefined);
  assert.equal(app.request("index.html", "navigate", "POST"), undefined);
});

test("a failed update keeps the previous offline game, activation retires only its own old release", async () => {
  const storage = new Map([["unrelated", new Map()], ["core-b31", new Map()]]);
  const sibling = worker(storage, { root: url("other/") });
  await sibling.run("install");
  await sibling.run("activate");
  const preserved = [...storage.keys()];
  const app = worker(storage);
  await app.run("install");
  await app.run("activate");
  const script = source.replace(/const BUILD = "b\d+"/, 'const BUILD = "b9999"');
  const page = html.replaceAll(/\?v=b\d+/g, "?v=b9999");
  for (const [options, expected] of [[{ page, fail: true }, /asset unavailable/], [{ page: html }, /builds differ/]]) {
    const candidate = worker(storage, { ...options, script });
    await assert.rejects(candidate.run("install"), expected);
    assert.deepEqual(candidate.lifecycle, []);
    assert.equal(await (await app.request("./", "navigate")).clone().text(), html);
  }
  const updated = worker(storage, { script, page });
  await updated.run("install");
  await updated.run("activate");
  assert.equal(await (await updated.request("./", "navigate")).text(), page);
  for (const key of preserved) assert.ok(storage.has(key), key);
  assert.equal(storage.size, preserved.length + 1);
});
