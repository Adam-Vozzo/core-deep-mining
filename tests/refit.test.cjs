const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { G, makeGame } = require("./helpers.cjs");
const E = G.Economy;
const cheats = { ...G.DEV };
afterEach(() => Object.assign(G.DEV, cheats));

function pilot(augments = {}, active) {
  const state = E.defaultState();
  Object.assign(state.augments, augments);
  if (active) state.active = active;
  return state;
}

// A straight east-west tunnel through solid rock, with the dock at x = 0.
const tunnel = new G.World(42, 35);
tunnel.density.fill(1);
tunnel.obsidian.fill(0);
for (let x = 0; x <= 945; x += 8) tunnel.clearCircle(x, 0, 18);

function flight(augments, { active, cruise = true, open = false } = {}) {
  const game = new G.Game();
  game.world = Object.create(tunnel);
  game.world.density = open ? new Float32Array(tunnel.density.length) : tunnel.density.slice();
  game.world.obsidian = tunnel.obsidian.slice();
  Object.assign(game.state, pilot(augments, active));
  game.state.levels.cruiseDrive = Number(cruise);
  game.base = new G.Base(0, 0);
  game.player = new G.Player(900, 0);
  game.player.angle = Math.PI;
  game.input = new G.Input();
  game.input.keyThrust = 1;
  game.noteObsidianHit = () => {};
  game.recomputeStats();
  game.player.energy = game.stats.energyMax;
  return game;
}
const step = (g, frames = 1, dt = 1 / 60) => {
  for (let i = 0; i < frames; i++) g.player.update(dt, g.input, g.stats, g.world, g);
};

test("b40 saves without activation flags keep every owned combination active", () => {
  const state = pilot({ veinScanner: 2, plasmaDrill: true, autoTarget: true, speed: true });
  delete state.active;
  assert.equal(E.activeLevel(state, "veinScanner"), 2);
  assert.equal(E.activeLevel(state, "compass"), 0);
  for (const id of ["plasmaDrill", "autoTarget", "speed"]) assert.equal(E.activeLevel(state, id), 1);
  assert.ok(E.derive(state).plasmaDrill);
  assert.ok(E.setActive(state, "plasmaDrill", 0));
  assert.equal(E.derive(state).plasmaDrill, false);
});

test("refits are free, reversible and never change ownership", () => {
  const state = pilot({ veinScanner: 3 });
  const bank = [state.minerals, state.crystals, state.catalyst];
  for (const level of [0, 2, 1, 3]) {
    assert.equal(E.setActive(state, "veinScanner", level), true);
    assert.equal(E.activeLevel(state, "veinScanner"), level);
    assert.equal(E.augmentLevel(state, "veinScanner"), 3);
    assert.equal(E.ownsAugment(state, "veinScanner"), level > 0);
    assert.equal(E.derive(state).scannerLevel, level);
  }
  assert.deepEqual([state.minerals, state.crystals, state.catalyst], bank);
  assert.deepEqual(state.active, {});
});

test("invalid refits and damaged flags leave owned equipment active", () => {
  const state = pilot({ veinScanner: 2, reserveCells: true });
  for (const level of [-1, 3, .5, NaN, "1", null, undefined]) {
    assert.equal(E.setActive(state, "veinScanner", level), false);
  }
  assert.equal(E.setActive(state, "plasmaDrill", 0), false, "unowned");
  assert.equal(E.setActive(state, "reserveCells", 0), false, "permanent");
  assert.equal(E.setActive(state, "nothing", 0), false);
  assert.deepEqual(state.active, {});
  for (const active of [null, [], 7, { veinScanner: null }, { veinScanner: -1 }, { veinScanner: 9 }, { veinScanner: "0" }]) {
    state.active = active;
    assert.equal(E.activeLevel(state, "veinScanner"), 2);
    assert.ok(E.setActive(state, "veinScanner", 1));
    assert.equal(E.activeLevel(state, "veinScanner"), 1);
  }
});

test("every power-drawing or control-changing augment can be stored, and permanent refits cannot", () => {
  const switchable = E.AUGMENTS.filter(a => a.switchable).map(a => a.id).sort();
  assert.deepEqual(switchable, ["autoTarget", "burstFire", "compass", "flashlight", "plasmaDrill",
    "resonance", "siphon", "twinBeams", "veinScanner"]);
  const groups = new Set(E.EQUIPMENT_GROUPS.map(g => g.id));
  for (const item of [...E.AUGMENTS, ...E.UPGRADES.ship]) assert.ok(groups.has(item.group), item.id);
});

test("a chosen refit survives a save and load", () => {
  const slots = new Map();
  global.localStorage = {
    getItem: k => slots.get(k) ?? null, setItem: (k, v) => slots.set(k, v), removeItem: k => slots.delete(k),
  };
  try {
    const game = makeGame();
    Object.assign(game.state.augments, { veinScanner: 3, plasmaDrill: true, twinBeams: true });
    E.setActive(game.state, "veinScanner", 1);
    E.setActive(game.state, "plasmaDrill", 0);
    game.recomputeStats();
    assert.ok(G.Save.save(game));
    const next = new G.Game();
    next.loadFrom(G.Save.load());
    assert.equal(next.stats.scannerLevel, 1);
    assert.equal(next.stats.plasmaDrill, false);
    assert.equal(E.augmentLevel(next.state, "veinScanner"), 3);
    assert.equal(E.augmentLevel(next.state, "plasmaDrill"), 1);
    assert.ok(E.ownsAugment(next.state, "twinBeams"));
  } finally {
    delete global.localStorage;
  }
});

test("Unlock All forces effects on without overwriting the pilot's refit", () => {
  const state = pilot({ plasmaDrill: true }, { plasmaDrill: 0 });
  G.DEV.allAugments = true;
  assert.equal(E.activeLevel(state, "plasmaDrill"), 1);
  assert.equal(E.activeLevel(state, "veinScanner"), 3);
  assert.equal(E.canRefit(state, "plasmaDrill"), false);
  assert.equal(E.setActive(state, "veinScanner", 0), false);
  G.DEV.allAugments = false;
  assert.equal(E.activeLevel(state, "plasmaDrill"), 0);
  assert.equal(E.activeLevel(state, "veinScanner"), 0);
});

test("the power preview matches the design's starter and scanner figures", () => {
  assert.deepEqual(E.powerPreview(pilot()), { thrust: 33, cut: 18, drain: 0 });
  assert.deepEqual(E.powerPreview(pilot({ veinScanner: 1 })), { thrust: 27, cut: 16, drain: 2 });
  assert.equal(E.powerPreview(pilot({ veinScanner: 3, recharger: true })).drain, 1.2);
  assert.equal(E.powerPreview(pilot({ recharger: true })).drain, -4.8);
  assert.deepEqual(E.powerPreview(pilot({ veinScanner: 3 }, { veinScanner: 0 })), { thrust: 33, cut: 18, drain: 0 });
  assert.equal(E.powerPreview(pilot({ flashlight: true, compass: true, resonance: true, siphon: true })).drain, 6);
  G.DEV.infiniteEnergy = true;
  assert.deepEqual(E.powerPreview(pilot()), { thrust: Infinity, cut: Infinity, drain: 0 });
});

test("the real ship lasts the previewed time and less than a second more", () => {
  const dt = 1 / 120;
  const fits = [
    {}, { veinScanner: 2 }, { reserveCells: true, recharger: true, compass: true, resonance: true, siphon: true },
    { burstFire: true }, { twinBeams: true, burstFire: true, autoTarget: true, recharger: true },
  ];
  for (const fit of fits) {
    for (const cutting of [false, true]) {
      const g = flight(fit, { cruise: false, open: true }), p = g.player;
      // Hold one hard block in every beam so the laser never loses contact.
      p._castBeam = () => ({ hit: cutting, x1: 0, y1: 0, x2: 0, y2: 0 });
      p._nearestRockDir = () => 0;
      let time = 0;
      while (p.energy > 0) {
        assert.ok(time < 200);
        p.x = 900;
        p.y = 0;
        step(g, 1, dt);
        time += dt;
      }
      const preview = E.powerPreview(g.state)[cutting ? "cut" : "thrust"];
      assert.ok(time >= preview - dt && time < preview + 1 + dt, JSON.stringify({ fit, cutting, time, preview }));
    }
  }
});

test("stored equipment neither draws power nor changes the beam", () => {
  const all = { veinScanner: 3, flashlight: true, compass: true, resonance: true, siphon: true,
    autoTarget: true, twinBeams: true, burstFire: true };
  const stored = Object.fromEntries(Object.keys(all).map(id => [id, 0]));
  const plain = flight({}), fitted = flight(all, { active: stored });
  for (const g of [plain, fitted]) {
    g.player.angle = Math.PI / 2; // cut into the side wall
    step(g, 60);
    assert.equal(g.player.beam.active, true);
    assert.equal(g.player._augDrain, 0);
  }
  assert.equal(fitted.player.energy, plain.player.energy);
  assert.equal(fitted.world.removedTotal, plain.world.removedTotal);
  assert.deepEqual(fitted.player.beams, plain.player.beams);
});

test("a stored drill reflects off glass and a reactivated one cuts it", () => {
  const g = flight({ plasmaDrill: true });
  const { world, player } = g;
  player.x = 640;
  const id = world.idx((world.radius + 600) / world.cell, world.radius / world.cell);
  world.density[id] = 1;
  world.obsidian[id] = 1;
  g.input.keyThrust = 0;
  assert.ok(E.setActive(g.state, "plasmaDrill", 0));
  g.recomputeStats();
  step(g, 60);
  assert.equal(world.density[id], 1);
  assert.ok(player.beams.some(b => b.glass));
  assert.ok(E.setActive(g.state, "plasmaDrill", 1));
  g.recomputeStats();
  step(g, 60);
  assert.ok(world.density[id] < 1);
});

test("cruise down an open lane wins over side targets, alone or with every laser mode", () => {
  for (const mods of [{ autoTarget: true }, { autoTarget: true, twinBeams: true, burstFire: true }]) {
    const g = flight(mods), regular = flight({});
    const before = g.world.removedTotal;
    for (const ship of [g, regular]) step(ship, 90);
    assert.equal(g.player.cruise, 1);
    assert.equal(g.player.beam.active, false);
    assert.equal(g.world.removedTotal, before);
    assert.equal(g.player.x, regular.player.x);
  }
});

test("side targets resume when the pilot slows, turns or aims, and without Cruise Drive", () => {
  for (const change of [
    g => { g.input.keyThrust = 0; },
    g => { g.input.keyTurn = 1; },
    g => { g.input.aiming = true; },
  ]) {
    const g = flight({ autoTarget: true });
    step(g, 90);
    change(g);
    step(g, 2);
    assert.equal(g.player.cruise, 0);
    assert.equal(g.player.beam.active, true);
  }
  const plain = flight({ autoTarget: true }, { cruise: false });
  step(plain, 90);
  assert.equal(plain.player.beam.active, true);
});

test("rock ahead ends cruise and Targeting Array cuts it", () => {
  const g = flight({ autoTarget: true }), { world, player } = g;
  for (let y = -24; y <= 24; y += world.cell) {
    world.density[world.idx(Math.round((world.radius + 640) / world.cell), Math.round((world.radius + y) / world.cell))] = 1;
  }
  step(g, 90);
  assert.equal(player.cruise, 1);
  let frames = 0;
  while (player.cruise && ++frames < 240) step(g);
  assert.equal(player.cruise, 0);
  assert.ok(player.x - 640 > g.stats.laserRange);
  step(g, 2);
  assert.equal(player.beam.active, true);
});

test("Bot Drills leave the shop while recorded levels keep working", () => {
  assert.ok(!Object.values(E.UPGRADES).flat().some(d => d.id === "botPower"));
  assert.deepEqual(E.SUSPENDED_UPGRADES, ["botPower"]);
  assert.ok(E.FACTORY_UPGRADES.includes("botPower"));
  assert.equal(E.cost("botPower", 0).minerals, 45);
  assert.ok(E.deriveBotStats({ ...E.factoryDefaultLevels(), botPower: 2 }, 1).botPower >
    E.deriveBotStats(E.factoryDefaultLevels(), 1).botPower);
});
