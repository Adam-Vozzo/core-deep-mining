const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
global.location = { search: "" };
const { G } = require("./helpers.cjs");
require("../js/chart.js");
const defaults = { ...G.DEV }, key = G.CFG.save.key;
let slots;

beforeEach(t => {
  Object.assign(G.DEV, defaults);
  slots = new Map();
  global.localStorage = {
    getItem: k => slots.get(k) ?? null,
    setItem: (k, value) => slots.set(k, value),
    removeItem: k => slots.delete(k),
  };
  for (const name of ["toast", "updateHUD", "setBuildEnabled", "setPrompt"]) t.mock.method(G.UI, name, () => {});
  assert.equal(G.Save.load(), null);
});

function start() {
  const g = new G.Game();
  g.cam = new G.Camera();
  g.input = new G.Input();
  g.iw = 240;
  g.ih = 490;
  g.startNew(42);
  return g;
}

test("the normal Settings switch shows the scope, keeps focus and hides reset during a trial", t => {
  const g = start(), original = { document: global.document, el: G.UI.el };
  t.after(() => {
    global.document = original.document;
    G.UI.el = original.el;
    G.UI._confirmReset = false;
  });
  const rows = [];
  global.document = { createElement: () => ({
    dataset: {},
    setAttribute(k, v) { this[k] = String(v); },
    addEventListener(k, listener) { this[k] = listener; },
    focus() { global.document.activeElement = this; },
  }) };
  const list = {
    appendChild: row => rows.push(row),
    querySelector: s => s === '[data-setting="godMode"]' ? rows[0] : null,
  };
  G.UI.el = { list, sub: {} };
  t.mock.method(G.UI, "refresh", () => {
    rows.length = 0;
    G.UI._renderSettings(g, list);
  });
  G.UI.refresh(g);
  assert.equal(rows[0].dataset.setting, "godMode");
  assert.equal(rows[0]["aria-pressed"], "false");
  assert.match(rows[0].innerHTML, /temporary/);
  G.UI._confirmReset = true;
  rows[0].click();
  assert.equal(rows[0]["aria-pressed"], "true");
  assert.equal(global.document.activeElement, rows[0]);
  assert.match(rows[0].innerHTML, /Turn off or reload/);
  assert.ok(!rows.some(row => /Reset/.test(row.innerHTML)));
  rows[0].click();
  assert.equal(rows[0]["aria-pressed"], "false");
  assert.equal(global.document.activeElement, rows[0]);
  assert.match(rows.at(-1).innerHTML, /Reset Progress/);
});

test("God Mode makes each fitting free without installing it, including recovered patterns", () => {
  const g = start();
  assert.equal(G.DEV.godMode, false);
  assert.equal(g.buyUpgrade("laserPower"), false);
  assert.ok(g.toggleDev("godMode"));
  assert.equal(g.firstTrip(), "fit");
  assert.ok(g.buyAugment("compass"));
  assert.equal(g.shipyard, null);
  assert.ok(g.buyUpgrade("laserPower"));
  assert.ok(g.buyDrillProject());
  assert.ok(g.shipyard && g.stats.plasmaDrill);
  assert.ok(g.buyUpgrade("factory"));
  assert.ok(g.buyUpgrade("botBay", g.factories[0]));
  assert.ok(g.buyUpgrade("cruiseDrive"));
  assert.equal(g.buyUpgrade("cruiseDrive"), false);
  assert.equal(G.Economy.augmentLevel(g.state, "siphon"), 0);
  assert.ok(g.buyAugment("siphon"));
  assert.ok(g.setEquipment("siphon", 0));
  assert.equal(G.Economy.ownsAugment(g.state, "siphon"), false);
  assert.ok(g.setEquipment("siphon", 1));
  assert.ok(G.Economy.AUGMENTS.every(a => G.Economy.augmentUnlocked(g.state, a)));
  assert.ok(g.buyAugment("veinScanner") && g.buyAugment("veinScanner") && g.buyAugment("veinScanner"));
  assert.ok(g.setEquipment("veinScanner", 1));
  assert.equal(g.stats.scannerLevel, 1);
  assert.deepEqual([g.state.minerals, g.state.crystals, g.state.catalyst], [0, 0, 0]);
  assert.deepEqual(G.UI.resourceTotals(g).stored, [Infinity, Infinity, Infinity]);
});

test("a stranded test pilot can keep cutting and collecting beyond the stock hold", () => {
  const g = start(), p = g.player;
  Object.assign(p, { y: 240, nearBase: false, energy: 0, brownout: true });
  const limit = g.stats.cargoCapacity;
  p.cargo.m = limit;
  g.toggleDev("godMode");
  assert.equal(p.energy, g.stats.energyMax);
  assert.equal(p.cargoRoom(), Infinity);
  assert.deepEqual(G.Economy.powerPreview(g.state), { thrust: Infinity, cut: Infinity, drain: 0 });
  g.input.keyThrust = 1;
  for (let i = 0; i < 100; i++) g.simulate(1 / 60, false);
  assert.ok(p.cargo.m > limit);
  assert.equal(p.energy, g.stats.energyMax);
  assert.equal(p.brownout, false);
  assert.equal(p.drainRate, 0);
  assert.equal(G.UI.homeEstimate(g).reserve, 0);
  assert.equal(g.buyAugment("siphon"), false, "the dock is still required for fitting");
});

test("turning off restores the checkpoint and testing never writes a save or its backup", () => {
  const g = start();
  assert.ok(G.Save.save(g));
  g.addResources(10, 2, 1);
  g.player.energy = 93;
  g.mission.heard = true;
  g.player.cargo.m = 7;
  const before = structuredClone(g.state);
  const mark = g.world.starter.cells.values().next().value;
  const density = g.world.density[mark];
  assert.ok(g.toggleDev("godMode"));
  const checkpoint = new Map(slots);
  assert.equal(JSON.parse(slots.get(key)).dev.godMode, false);
  assert.equal(JSON.parse(slots.get(key + ".backup")).econ.minerals, 0);
  g.mission.rescued = true;
  g.world.density[mark] = 0;
  g.addResources(200, 200, 200);
  assert.ok(g.buyDrillProject() && g.buyUpgrade("factory"));
  g.toggleDev("reducedMotion");
  assert.equal(G.Save.save(g), false);
  assert.equal(G.Save.clear(), false);
  assert.deepEqual(slots, checkpoint);
  const reloaded = G.Save.load();
  assert.deepEqual(reloaded.econ, before);
  assert.equal(reloaded.mission.rescued, false);
  assert.ok(g.toggleDev("godMode"));
  assert.equal(G.DEV.godMode, false);
  assert.equal(G.DEV.reducedMotion, !defaults.reducedMotion);
  assert.equal(g.mission.rescued, false);
  assert.equal(g.mission.heard, true);
  assert.equal(g.player.energy, 93);
  assert.equal(g.player.cargo.m, 7);
  assert.equal(g.shipyard, null);
  assert.equal(g.factories.length, 0);
  assert.ok(Math.abs(g.world.density[mark] - density) < .005);
  assert.deepEqual(g.state, before);
  assert.equal(g.buyUpgrade("laserPower"), false);
  assert.ok(G.Save.save(g));
  assert.deepEqual(G.Save.load().econ, before);
});

test("a protected save remains untouched when an in-memory test flight ends", () => {
  const g = start();
  slots.set(key, '{"v":999}');
  assert.equal(G.Save.load(), null);
  assert.ok(g.toggleDev("godMode"));
  assert.ok(g.buyUpgrade("laserPower"));
  assert.ok(g.toggleDev("godMode"));
  assert.equal(g.state.levels.laserPower, 0);
  assert.equal(G.Save.save(g), false);
  assert.equal(slots.get(key), '{"v":999}');
});
