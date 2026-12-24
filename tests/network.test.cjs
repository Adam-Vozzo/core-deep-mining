// Post-rescue calls, tows and chargers. Drives the module directly so these
// checks hold however the pilot ends up hauling a part home.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
global.location = { search: "" };
const { G } = require("./helpers.cjs");
require("../js/chart.js");
const X = G.Expedition, tick = 1 / 60;
let slots;

beforeEach(() => {
  for (const key of ["toast", "updateHUD", "setBuildEnabled", "setPrompt"]) G.UI[key] = () => {};
  slots = new Map();
  global.localStorage = {
    getItem: k => slots.get(k) ?? null, setItem: (k, v) => slots.set(k, v), removeItem: k => slots.delete(k),
  };
  G.Save.load();
});

function start(data, seed = 42) {
  const g = new G.Game();
  g.cam = new G.Camera();
  g.input = new G.Input();
  g.iw = 240;
  g.ih = 490;
  if (data) g.loadFrom(data);
  else g.startNew(seed);
  return g;
}

// 04 is home and nothing else has been bought.
function crewed(factory = true) {
  const g = start();
  Object.assign(g.mission, { heard: true, contact: true, rescued: true });
  g.state.levels.laserPower = 1;
  if (factory) g.spawnFactory(64, 0);
  return g;
}

function reload(g) {
  assert.ok(G.Save.save(g));
  const next = start(G.Save.load());
  assert.deepEqual(next.mission, g.mission);
  return next;
}

const at = (g, p, dx = 0) => Object.assign(g.player, { x: p.x + dx, y: p.y, nearBase: p === g.base });
function listen(g, seconds = tick) {
  for (let t = 0; t < seconds; t += tick) {
    g.time += tick;
    X.update(g, tick);
  }
}
// Follow the agreed calls: claim at the wreck, tow, unload, then deliver.
function claim(g, wr) {
  X.claimHull(g, wr);
  wr.salvaged = true;
  g.mission.towedHull = { id: wr.id, x: wr.x, y: wr.y };
}
function deliver(g, wr) {
  at(g, g.base);
  delete g.mission.towedHull;
  return X.recoverSignal(g, wr);
}
const towers = g => g.structures.filter(s => s.kind === "beaconTower").map(({ x, y }) => ({ x, y }));
const sites = (g, id) => G.Chart.describe(g).points.filter(t => t.id === id);

test("each call is logged once by hull and survives a reload with its choice", () => {
  let g = crewed();
  const [a, b] = g.wrecks;
  assert.deepEqual(X.contacts(g), []);
  assert.equal(sites(g, "search").length, 0);
  at(g, a, -300);
  listen(g);
  assert.ok(g.mission.heardIds.includes(a.id));
  listen(g, 12);
  at(g, b, -300);
  listen(g, 12);
  assert.equal(new Set(g.mission.heardIds).size, g.mission.heardIds.length);
  assert.ok(X.contacts(g).includes(a) && X.contacts(g).includes(b));
  assert.deepEqual(new Set(sites(g, "search").map(t => t.hull)), new Set(g.mission.heardIds));
  assert.ok(X.track(g, "search", a.id));
  assert.equal(X.searchTarget(g), a);
  assert.deepEqual(sites(g, "search").filter(t => t.tracked).map(t => t.hull), [a.id]);
  g = reload(g);
  assert.equal(X.searchTarget(g).id, a.id);
  assert.ok(X.track(g, "search", b.id));
  assert.equal(X.searchTarget(g).id, b.id);
  assert.equal(X.track(g, "search", b.id), false);
  assert.equal(g.mission.pin, null);
});

test("an unheard hull cannot be chosen and never appears on the chart", () => {
  const g = crewed(), wr = g.wrecks[3];
  assert.equal(X.track(g, "search", wr.id), false);
  assert.equal(g.mission.pin, null);
  at(g, wr, -G.CFG.expedition.wreckRange - 1);
  listen(g);
  assert.ok(!g.mission.heardIds.includes(wr.id));
  assert.ok(!sites(g, "search").some(t => t.hull === wr.id));
});

test("two ships in range take turns and a new call keeps the pilot's course", () => {
  const g = crewed();
  const [a, b] = g.wrecks;
  Object.assign(b, { x: a.x + 200, y: a.y });
  g.wrecks = [a, b];
  at(g, a, -50);
  listen(g);
  assert.equal(g.radio.source, a);
  assert.deepEqual(g.mission.heardIds, [a.id]);
  X.track(g, "search", a.id);
  listen(g, 1);
  assert.equal(g.radio.source, a, "a transmission is never cut short");
  listen(g, 1);
  assert.equal(g.radio.source, b);
  assert.deepEqual(g.mission.heardIds, [a.id, b.id]);
  assert.match(g.signal.from, new RegExp(X.hullName(g, b.id)));
  assert.equal(X.searchTarget(g), a);
  assert.equal(g.mission.pin, "search");
  at(g, b, 20);
  listen(g, 12);
  assert.equal(g.radio.source, a, "the tracked ship keeps the receiver after new calls end");
  at(g, g.base);
  listen(g);
  assert.equal(g.radio, null);
});

test("three deliveries leave three chargers at their own wrecks", () => {
  let g = crewed();
  for (const i of [0, 4, 9]) {
    const wr = g.wrecks[i];
    claim(g, wr);
    assert.ok(deliver(g, wr));
    assert.equal(X.recoverSignal(g, wr), false, "the same hull never pays twice");
    g = reload(g);
  }
  const expected = [0, 4, 9].map(i => ({ id: g.wrecks[i].id, x: g.wrecks[i].x, y: g.wrecks[i].y }));
  assert.deepEqual(X.outposts(g), expected);
  assert.deepEqual(towers(g), expected.map(({ x, y }) => ({ x, y })));
  assert.deepEqual(new Set(X.hullLog(g).map(h => h.name)).size, 3);
  assert.ok(X.hullLog(g).every(h => h.state === "online"));
  const last = expected[2];
  assert.ok(X.track(g, "outpost", last.id));
  assert.deepEqual(sites(g, "outpost").filter(t => t.tracked).map(t => t.hull), [last.id]);
  assert.deepEqual(X.guidance(g).targets, ["outpost"]);
  // Fly the real update at each site to prove the charger works there.
  for (const site of expected) {
    at(g, site);
    g.player.energy = 40;
    g.simulate(tick, false);
    assert.equal(g.player.rechargeSource.kind, "beaconTower");
    assert.ok(g.player.energy > 40);
  }
  assert.equal(g.mission.pin, null, "reaching the chosen charger clears the course");
});

test("parts stored before a Factory or before 04 all come online later", () => {
  let g = crewed(false);
  for (const wr of g.wrecks.slice(0, 2)) {
    claim(g, wr);
    deliver(g, wr);
  }
  assert.deepEqual(X.outposts(g), []);
  assert.match(X.brief(g), /2 recovered chargers/);
  g = reload(g);
  // Reception carries on with parts waiting in the hold at home.
  at(g, g.wrecks[5], -200);
  listen(g);
  assert.ok(g.mission.heardIds.includes(g.wrecks[5].id));
  g.addResources(500, 20, 0);
  at(g, g.base);
  assert.ok(g.buyUpgrade("factory"));
  assert.equal(X.outposts(g).length, 2);
  assert.equal(towers(g).length, 2);

  g = start();
  g.spawnFactory(64, 0);
  claim(g, g.wrecks[0]);
  deliver(g, g.wrecks[0]);
  assert.deepEqual(X.hullLog(g).map(h => h.state), ["stored"]);
  g.state.augments.plasmaDrill = true;
  g.recomputeStats();
  at(g, g.mission.bot);
  X.update(g, tick);
  assert.ok(g.mission.linked);
  at(g, g.base);
  g.mission.bot = { x: 5, y: 0 };
  g.mission.path = [];
  X.update(g, tick);
  assert.ok(g.mission.rescued);
  assert.equal(X.outposts(g)[0].id, g.wrecks[0].id);
});

test("a tow leads home, can stop at a charger and returns to the log if dropped", () => {
  let g = crewed();
  const [a, b, c] = g.wrecks;
  claim(g, a);
  deliver(g, a);
  g.mission.heardIds.push(c.id);
  g.mission.wreckId = c.id;
  X.track(g, "search", c.id);
  claim(g, b); // found by eye, without a call
  assert.equal(g.mission.pin, "search", "another hull's course survives this salvage");
  g = reload(g);
  assert.deepEqual(X.guidance(g).targets, ["home"]);
  assert.match(X.guidance(g).text, /in tow · Return to BASE/);
  assert.equal(X.hullLog(g)[0].state, "tow");
  assert.ok(sites(g, "search").every(t => t.disabled && !t.tracked));
  assert.ok(X.track(g, "outpost", a.id));
  assert.deepEqual(X.guidance(g).targets, ["outpost"]);
  at(g, b, -100);
  listen(g, 8);
  assert.notEqual(g.radio?.source.id, b.id);
  // The parent game drops a part by clearing the tow and the salvaged mark.
  delete g.mission.towedHull;
  g.wrecks[1].salvaged = false;
  assert.ok(X.contacts(g).some(wr => wr.id === b.id));
  assert.equal(X.outposts(g).length, 1);
});

test("tap and E explain an occupied tow directly over another wreck, then work after delivery", t => {
  const g = crewed();
  const [first, second] = g.wrecks;
  g.cssW = g.iw;
  g.cssH = g.ih;
  const messages = [], panels = [];
  t.mock.method(G.UI, "toast", line => messages.push(line));
  t.mock.method(G.UI, "openPanel", panel => panels.push(panel));
  function interactBoth() {
    g.cam.snap(g.player.x, g.player.y, g.stats.influence, g.iw, g.ih);
    g.input._taps.push(g.cam.worldToScreen(second.x, second.y, g.iw, g.ih));
    g.handleInput();
    g.input.interactEdge = true;
    g.handleInput();
  }
  claim(g, first);
  g.world.clearCircle(second.x, second.y, 22);
  at(g, second);
  assert.equal(g._nearestWreck(second.x, second.y), null);
  interactBoth();
  assert.equal(messages.length, 2);
  for (const line of messages) assert.match(line, /one tow.*charger.*BASE/i);
  assert.equal(g.mission.towedHull.id, first.id);
  assert.equal(second.salvaged, false);
  assert.deepEqual(g.state.unlocked, {});

  // A stranded pilot can still review an emergency tow here.
  g.player.brownout = true;
  interactBoth();
  assert.deepEqual(panels, ["tow", "tow"]);
  g.player.brownout = false;

  at(g, g.base);
  G.Salvage.update(g);
  at(g, second, G.CFG.wreck.salvageRange + 5);
  g.input._taps.push(g.cam.worldToScreen(second.x, second.y, g.iw, g.ih));
  g.handleInput();
  assert.match(messages.at(-1), /closer.*clear path/);
  at(g, second);
  g.input.interactEdge = true;
  g.handleInput();
  assert.equal(g.mission.towedHull.id, second.id);
  assert.ok(second.salvaged);
});

test("an escort names 04 on both wreck interactions and retains the link", t => {
  const g = start(), wr = g.wrecks[0];
  const messages = [];
  t.mock.method(G.UI, "toast", line => messages.push(line));
  g.mission.linked = true;
  g.world.clearCircle(wr.x, wr.y, 22);
  at(g, wr);
  g.cssW = g.iw;
  g.cssH = g.ih;
  g.cam.snap(wr.x, wr.y, g.stats.influence, g.iw, g.ih);
  g.input._taps.push(g.cam.worldToScreen(wr.x, wr.y, g.iw, g.ih));
  g.input.interactEdge = true;
  g.handleInput();
  assert.equal(messages.length, 2);
  for (const line of messages) assert.match(line, /04 home/);
  assert.ok(g.mission.linked);
  assert.ok(!wr.salvaged && !g.mission.towedHull);
});

test("04 cannot link to a ship that already has a tow", () => {
  const g = start();
  g.state.augments.plasmaDrill = true;
  g.recomputeStats();
  claim(g, g.wrecks[0]);
  at(g, g.mission.bot);
  X.update(g, tick);
  assert.equal(g.mission.linked, false);
  delete g.mission.towedHull;
  X.update(g, tick);
  assert.ok(g.mission.linked);
});

test("b40 saves keep their call, charger or stored part and can add more", () => {
  const g = crewed();
  const [a, b, c] = g.wrecks;
  assert.ok(G.Save.save(g));
  const data = G.Save.load();
  delete data.mission.heardIds;
  Object.assign(data.mission, { wreckId: b.id, outpost: { x: a.x, y: a.y } });
  data.salvagedIds = [a.id];
  data.structures = [{ x: a.x, y: a.y, kind: "beaconTower" }];
  assert.ok(X.valid(data.mission));
  let next = start(structuredClone(data));
  assert.deepEqual(X.outposts(next), [{ id: a.id, x: a.x, y: a.y }]);
  assert.equal(X.searchTarget(next).id, b.id);
  claim(next, next.wrecks[2]);
  deliver(next, next.wrecks[2]);
  next = reload(next);
  assert.deepEqual(X.outposts(next).map(o => o.id), [a.id, c.id]);
  assert.equal(towers(next).length, 2);
  assert.deepEqual(next.mission.outpost, { x: a.x, y: a.y });

  delete data.mission.outpost;
  data.mission.pendingHull = { x: a.x, y: a.y };
  data.structures = [];
  data.factories = [];
  next = start(data);
  assert.deepEqual(X.hullLog(next).map(h => [h.id, h.state]), [[a.id, "stored"]]);
  next.addResources(500, 20, 0);
  at(next, next.base);
  assert.ok(next.buyUpgrade("factory"));
  assert.deepEqual(towers(next), [{ x: a.x, y: a.y }]);
  assert.ok(!("pendingHull" in next.mission));
});

test("malformed network fields reject the save and unknown calls are ignored", () => {
  const g = crewed(), good = g.mission, far = { id: "x", x: 9e9, y: 0 }, ok = { id: "x", x: 1, y: 1 };
  for (const [key, bad] of [["heardIds", [4]], ["heardIds", ["x", "x"]], ["heardIds", {}], ["outposts", [far]],
    ["outposts", [ok, ok]], ["pendingHulls", [{ x: 1, y: 1 }]], ["pendingHulls", "x"], ["towedHull", far], ["outpostId", 3]]) {
    assert.equal(X.valid({ ...good, [key]: bad }), false, key);
  }
  assert.ok(X.valid({ ...good, outposts: [ok], pendingHulls: [], towedHull: ok, heardIds: ["x"] }));
  G.Save.save(g);
  const data = G.Save.load();
  data.mission.heardIds = ["another world/1/2"];
  assert.deepEqual(start(data).mission.heardIds, []);
});

test("registry names are unique in a world and stable across reloads", () => {
  const g = crewed(), names = g.wrecks.map(wr => X.hullName(g, wr.id));
  assert.equal(new Set(names).size, g.wrecks.length);
  const next = reload(g);
  assert.deepEqual(next.wrecks.map(wr => X.hullName(next, wr.id)), names);
});
