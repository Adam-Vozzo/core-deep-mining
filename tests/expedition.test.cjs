const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
global.location = { search: "" };
const { G } = require("./helpers.cjs");
require("../js/chart.js");
const legacy = "coreforge.save.v3";
let slots;

beforeEach(() => {
  for (const key of ["toast", "updateHUD", "setBuildEnabled", "setPrompt"]) G.UI[key] = () => {};
  slots = new Map([[legacy, "legacy"], [legacy + ".backup", "backup"]]);
  global.localStorage = {
    getItem: k => slots.get(k) ?? null,
    setItem: (k, value) => slots.set(k, value),
    removeItem: k => slots.delete(k),
  };
  assert.equal(G.Save.load(), null);
});

function start(seed, data) {
  const game = new G.Game();
  game.cam = new G.Camera();
  game.input = new G.Input();
  game.iw = 240;
  game.ih = 490;
  if (data) game.loadFrom(data);
  else game.startNew(seed);
  game.cam.snap(game.player.x, game.player.y, game.stats.influence, game.iw, game.ih);
  return game;
}

function reload(game) {
  assert.ok(G.Save.save(game));
  const next = start(null, G.Save.load());
  assert.deepEqual(next.mission, game.mission);
  assert.deepEqual(next.world.sites, game.world.sites);
  assert.ok(G.Chart.save(next) === G.Chart.save(game), "survey changed on reload");
  assert.deepEqual(G.Chart.track(next), G.Chart.track(game));
  return next;
}

function fly(g, hz, target, done) {
  const p = g.player;
  for (let i = 0; i < 35 * hz; i++) {
    if (done()) return;
    const angle = Math.atan2(target.y - p.y, target.x - p.x);
    Object.assign(g.input, { joyActive: true, joyMag: 1, joyDir: angle });
    g.simulate(1 / hz, false);
    assert.ok(p.energy > 0, "ran dry on seed " + g.world.seed + " heading to " + JSON.stringify(target));
    if (g.mission.linked) {
      assert.ok(!g.world.obsidianAt(g.mission.bot.x, g.mission.bot.y));
      assert.ok(Math.hypot(g.mission.bot.x - p.x, g.mission.bot.y - p.y) <= 26);
    }
  }
  assert.fail("missed target on seed " + g.world.seed + " " + JSON.stringify(target));
}

function dock(g, hz) {
  fly(g, hz, g.base, () => Math.hypot(g.player.x, g.player.y) <= 13);
  g.input.reset();
  for (let i = 0; i < 10 * hz && (i < hz || g.player.energy < g.stats.energyMax); i++) g.simulate(1 / hz, false);
  assert.ok(g.player.nearBase);
}

// Play both orders without a free cache, an interim recharge or granted gear.
test("scouting or mining first both fund the rescue and survive a mid-escort reload", () => {
  for (const [seed, hz, scout] of [[42, 60, true], [73, 30, false], [18, 120, true], [1, 60, false]]) {
    let g = start(seed);
    const { rescue } = g.world.sites;
    const gap = () => Math.hypot(g.player.x - rescue.x, g.player.y - rescue.y);
    fly(g, hz, g.starterTarget(), () => g.firstTrip() === "home");
    dock(g, hz);
    assert.ok(g.buyUpgrade("laserPower"));
    assert.equal(g.mission.heard, false);
    assert.deepEqual(G.Expedition.guidance(g).targets, []);
    assert.match(G.Expedition.guidance(g).text, /south(east|west)/);
    assert.equal(G.Expedition.recommend(g), "shipyard");
    assert.deepEqual(G.Expedition.rescueCost(g), { minerals: 360, crystals: 8 });
    if (scout) {
      fly(g, hz, rescue, () => g.mission.heard);
      assert.ok(gap() <= G.CFG.expedition.radioRange);
      assert.equal(g.radio.source, g.mission.bot);
      assert.ok(!g.player.rechargeSource);
      assert.equal(g.mission.contact, false);
      assert.equal(G.Chart.describe(g).points.find(t => t.id === "rescue").point, g.mission.bot);
      fly(g, hz, rescue, () => g.mission.contact);
      assert.match(g.signal.line, /first light/);
      dock(g, hz);
      assert.equal(g.radio, null);
      assert.ok(g.mission.heard);
    }
    function mine() {
      const target = g.world.crystalTarget();
      const end = { x: target.x * 1.45, y: target.y * 1.45 };
      fly(g, hz, end, () => g.player.cargoRoom() < 1 || Math.hypot(g.player.x, g.player.y) >= 521);
      dock(g, hz);
    }
    mine();
    assert.ok(g.buyUpgrade("shipyard"));
    assert.equal(G.Expedition.recommend(g), "plasmaDrill");
    if (!g.buyAugment("plasmaDrill")) {
      mine();
      assert.ok(g.buyAugment("plasmaDrill"));
    }
    assert.equal(G.Expedition.recommend(g), "energyCap");
    if (!scout) assert.equal(g.mission.heard, false);
    fly(g, hz, rescue, () => g.mission.linked);
    assert.equal(g.radio, null);
    fly(g, hz, g.base, () => gap() > 100);
    g = reload(g);
    assert.ok(g.mission.linked);
    dock(g, hz);
    assert.ok(g.mission.rescued && !g.mission.linked);
    const returned = reload(g);
    assert.ok(returned.mission.rescued);
    assert.equal(returned.stats.cruiseDrive, false);
    if (seed === 42) {
      assert.ok(g.buyUpgrade("factory"));
      assert.ok(g.buyUpgrade("energyCap"));
      for (let i = 0; i < 2 * hz; i++) g.simulate(1 / hz, false);
      const wreck = closest(g);
      assert.equal(G.Expedition.searchTarget(g), null);
      fly(g, hz, wreck, () => !!G.Expedition.searchTarget(g));
      assert.equal(G.Expedition.searchTarget(g), wreck);
      g.pinSite("search");
      fly(g, hz, wreck, () => g.canSalvage(wreck, g.player.x, g.player.y));
      g.salvageWreck(wreck);
      assert.ok(g.mission.outpost);
      g.input.reset();
      for (let i = 0; i < 20 * hz && g.player.energy < g.stats.energyMax; i++) g.simulate(1 / hz, false);
      assert.equal(g.player.energy, g.stats.energyMax);
      g = reload(g);
      dock(g, hz);
      assert.ok(g.mission.outpost);
    }
  }
});

function closest(g) {
  return g.wrecks.slice().sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
}

test("the old mast site is empty and reception never pays, banks or charges", () => {
  const g = start(21);
  assert.ok(!g.world.sites.relay);
  Object.assign(g.player, g.world.sites.pocket);
  g.player.cargo.m = 3;
  g.player.energy = 12;
  for (let i = 0; i < 60; i++) g.simulate(1 / 60, false);
  assert.equal(g.state.minerals, 0);
  assert.equal(g.state.crystals, 0);
  assert.ok(g.player.energy <= 12 && g.player.cargo.m >= 3);
  assert.equal(g.mission.heard, true);
  const next = reload(g);
  next.simulate(1 / 60, false);
  assert.equal(next.state.minerals, 0);
  assert.equal(next.mission.heard, true);
  assert.ok(G.Save.clear());
  assert.deepEqual([...slots], [[legacy, "legacy"], [legacy + ".backup", "backup"]]);
});

test("old saves keep confirmed coordinates and funds without a second cache or a phantom pin", () => {
  for (const powered of [false, true]) {
    const g = start(42);
    if (powered) g.addResources(250, 8, 0);
    assert.ok(G.Save.save(g));
    const data = G.Save.load();
    delete data.mission.heard;
    delete data.mission.contact;
    data.mission.pin = "relay";
    data.mission.powered = powered;
    assert.ok(G.Expedition.valid(data.mission));
    const next = start(null, data);
    assert.equal(next.mission.heard, powered);
    assert.equal(next.mission.pin, null);
    assert.equal(next.state.minerals, powered ? 250 : 0);
    assert.ok(!("powered" in next.mission));
  }
});

test("emergency tow leaves the linked bot in the tunnel and the pilot can return to relink", () => {
  const g = start(7);
  g.state.augments.plasmaDrill = true;
  g.recomputeStats();
  Object.assign(g.player, g.world.sites.rescue);
  g.simulate(1 / 60, false);
  assert.ok(g.mission.linked);
  g.player.brownout = true;
  g.player.energy = 0;
  g.emergencyTow();
  const next = reload(g);
  assert.ok(next.mission.waiting && !next.mission.rescued);
  assert.deepEqual(next.world.sites.rescue, next.mission.bot);
  Object.assign(next.player, next.mission.bot);
  next.simulate(1 / 60, false);
  assert.ok(next.mission.linked);
});

test("04 is the emitter, repeats faster as you approach and stays on the map after losing reception", t => {
  const g = start(42), oldAudio = G.Audio;
  const tones = [];
  let stops = 0;
  G.Audio = { distress(strength, pan) { tones.push({ strength, pan }); }, quietRadio() { stops++; } };
  t.after(() => { G.Audio = oldAudio; });
  const bot = g.mission.bot, limit = G.CFG.expedition.radioRange;
  const step = (distance, dt = 1 / 60) => {
    g.player.x = bot.x - distance;
    g.player.y = bot.y;
    G.Expedition.update(g, dt);
  };
  step(limit + 1);
  g.pinSite("rescue");
  assert.equal(g.mission.pin, null);
  assert.equal(tones.length, 0);
  assert.ok(!G.Chart.describe(g).points.some(t => t.id === "rescue"));
  step(limit - 1);
  assert.equal(g.radio.source, bot);
  assert.equal(tones.length, 1);
  assert.ok(tones[0].pan > 0);
  step(limit - 1, 3.8);
  assert.equal(tones.length, 1);
  step(90);
  assert.equal(tones.length, 2);
  assert.ok(tones[1].strength > tones[0].strength);
  assert.equal(g.signal.from, "SURVEY 04");
  step(limit + 1);
  assert.equal(stops, 1);
  assert.equal(g.radio, null);
  assert.equal(g.signal, null);
  assert.equal(G.Chart.describe(g).points.find(t => t.id === "rescue").point, bot);
});

test("the post-rescue briefing respects existing upgrades and tracks an actual wreck on reload", () => {
  let g = start(42);
  g.mission.rescued = true;
  g.mission.heard = true;
  g.state.levels.laserPower = 1;
  g.addResources(152, 2, 0);
  assert.equal(G.Expedition.tab(g), "structures");
  assert.match(G.Expedition.guidance(g).text, /Factory/);
  assert.ok(g.buyUpgrade("factory"));
  assert.equal(G.Expedition.tab(g), "ship");
  assert.match(G.Expedition.guidance(g).text, /Energy Capacity/);
  assert.ok(g.buyUpgrade("energyCap"));
  assert.equal(g.stats.energyMax, 375);
  assert.match(G.Expedition.guidance(g).text, /Search/);
  assert.equal(G.Expedition.searchTarget(g), null);
  assert.ok(!G.Chart.describe(g).points.some(t => t.id === "search"));
  const wreck = closest(g);
  Object.assign(g.player, { x: wreck.x, y: wreck.y - 190 });
  G.Expedition.update(g, 1 / 60);
  G.Chart.record(g);
  assert.equal(G.Expedition.searchTarget(g), wreck);
  assert.equal(G.Chart.describe(g).points.find(t => t.id === "search").point, wreck);
  g.pinSite("search");
  g = reload(g);
  assert.equal(G.Expedition.searchTarget(g).id, wreck.id);
  assert.deepEqual(G.Expedition.guidance(g).targets, ["search"]);
  const target = G.Expedition.searchTarget(g);
  g.world.clearCircle(target.x, target.y, 22);
  Object.assign(g.player, { x: target.x, y: target.y });
  g.simulate(1 / 60, false);
  g.salvageWreck(target);
  assert.equal(g.mission.pin, null);
  assert.equal(G.Expedition.searchTarget(g), null);
  assert.ok(!G.Chart.describe(g).points.some(t => t.id === "search"));
  g.salvageWreck(target);
  g = reload(g);
  assert.deepEqual(g.mission.outpost, { x: target.x, y: target.y });
  assert.equal(g.structures.filter(s => s.kind === "beaconTower").length, 1);
  assert.ok(G.Chart.describe(g).points.some(t => t.id === "outpost"));
  g.player.energy = 40;
  g.player.cargo.m = 4;
  g.simulate(1 / 60, false);
  assert.ok(g.player.energy > 40);
  assert.equal(g.player.rechargeSource.kind, "beaconTower");
  assert.equal(g.player.cargo.m, 4);
});

test("Cruise Drive is an optional one-time purchase before the rescue and persists", () => {
  const g = start(21);
  assert.equal(g.stats.cruiseDrive, false);
  assert.equal(g.mission.rescued, false);
  g.addResources(79, 0, 0);
  assert.equal(g.buyUpgrade("cruiseDrive"), false);
  assert.equal(g.state.minerals, 79);
  g.addResources(1, 0, 0);
  assert.ok(g.buyUpgrade("cruiseDrive"));
  assert.equal(g.state.minerals, 0);
  assert.equal(g.stats.cruiseDrive, true);
  g.addResources(80, 0, 0);
  const next = reload(g);
  assert.equal(next.stats.cruiseDrive, true);
  assert.equal(next.buyUpgrade("cruiseDrive"), false);
  assert.equal(next.state.minerals, 80);
});

test("only b39 pilots who already earned cruise keep it free on migration", () => {
  const g = start(21);
  assert.ok(G.Save.save(g));
  const legacy = G.Save.load();
  delete legacy.econ.levels.cruiseDrive;
  assert.equal(start(null, structuredClone(legacy)).stats.cruiseDrive, false);
  legacy.mission.heard = legacy.mission.rescued = true;
  const next = start(null, structuredClone(legacy));
  assert.equal(next.stats.cruiseDrive, true);
  assert.equal(reload(next).state.levels.cruiseDrive, 1);
  legacy.mission.powered = true;
  assert.equal(start(null, legacy).stats.cruiseDrive, false);
});

test("b35 saves start with manual navigation and the optional upgrade survives reload", () => {
  const g = start(21);
  assert.ok(G.Save.save(g));
  const previous = G.Save.load();
  delete previous.econ.levels.homeNav;
  const next = start(null, previous);
  assert.equal(next.state.levels.homeNav, 0);
  next.addResources(48, 0, 0);
  assert.ok(next.buyUpgrade("homeNav"));
  assert.equal(next.buyUpgrade("homeNav"), false);
  const withNav = reload(next);
  assert.equal(withNav.state.levels.homeNav, 1);
  assert.equal(withNav.state.minerals, 24);
});

test("b37 saves retain cuts, wrecks and cargo when the disc expands, without copying square padding", () => {
  const key = G.CFG.save.key, fresh = start(42);
  const w = fresh.world, cell = (x, y) => w.idx((x + w.radius) / 8, (y + w.radius) / 8);
  assert.ok(G.Save.save(fresh));
  const data = G.Save.load();
  const old = new Uint8Array(651 ** 2).fill(255);
  for (let y = -325; y <= 325; y++) {
    for (let x = -325; x <= 325; x++) {
      if (x * x + y * y > 325 ** 2) continue;
      old[(y + 325) * 651 + x + 325] = Math.round(w.density[cell(x * 8, y * 8)] * 255);
    }
  }
  old[325 * 651 + 648] = 0;
  old[325 * 651 + 650] = 57;
  data.v = 3;
  data.density = G.Save.b64encode(old);
  data.player = { x: 2584, y: 0, angle: 0.95 };
  data.cargo.m = 17;
  data.econ.minerals = 127;
  data.salvagedIds = ["42/-2360/278", "42/-856/1008"];
  data.wrecksSalvaged.length = 12;
  delete data.chart;
  const previous = JSON.stringify(data);
  slots.set(key, previous);
  const g = start(null, G.Save.load());
  assert.equal(g.player.x, 2584);
  assert.equal(g.player.cargo.m, 17);
  assert.equal(g.state.minerals, 127);
  assert.equal(g.world.density[cell(2584, 0)], 0);
  assert.equal(Math.round(g.world.density[cell(2600, 0)] * 255), 57);
  assert.ok(w.density[cell(-2400, -2400)] < 1);
  assert.equal(g.world.density[cell(-2400, -2400)], w.density[cell(-2400, -2400)]);
  assert.deepEqual(g.wrecks.filter(w => w.salvaged).map(w => w.id), data.salvagedIds);
  assert.equal(g.wrecks.length, 28);
  assert.ok(g.wrecks.slice(12).every(wr => wr.sealed && Math.hypot(wr.x, wr.y) > 2600));

  const { x, y } = g.wrecks[12];
  g.mission.outpost = { x, y };
  g.wrecks[12].salvaged = true;
  g.world.carve(x, y, 26, 5, true);
  const next = reload(g);
  assert.equal(next.world.densityAt(x, y), 0);
  assert.equal(next.wrecks[12].salvaged, true);
  assert.equal(next.world.density[cell(2584, 0)], 0);
  assert.equal(slots.get(key + ".backup"), previous);
  assert.equal(G.Save.load().v, 4);
  assert.ok(slots.get(key).length < previous.length / 4);
});

test("a truncated expansion block falls back to the last complete world", () => {
  const key = G.CFG.save.key, g = start(1);
  assert.ok(G.Save.save(g));
  g.state.minerals = 42;
  g.world.carve(3050, 250, 24, 5, true);
  assert.ok(G.Save.save(g));
  const damaged = JSON.parse(slots.get(key));
  damaged.density = damaged.density.slice(0, -4);
  slots.set(key, JSON.stringify(damaged));
  assert.equal(G.Save.load().econ.minerals, 0);
  assert.match(G.Save.status, /Recovered/);
});
