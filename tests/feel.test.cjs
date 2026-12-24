const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { G, makeGame } = require("./helpers.cjs");

beforeEach((t) => {
  const settings = { ...G.DEV };
  const practice = G.practice;
  t.after(() => { Object.assign(G.DEV, settings); G.practice = practice; });
  for (const key of ["toast", "updateHUD", "setBuildEnabled", "setPrompt"]) {
    t.mock.method(G.UI, key, () => {});
  }
});

function dock(game, cargo) {
  const p = game.player;
  p.y = game.base.y + game.stats.baseRange + 30;
  game.simulate(1 / 60, false);
  p.cargo = { ...cargo };
  p.y = game.base.y + game.stats.baseRange - 1;
  game.settleCargo();
  game.simulate(1 / 60, true);
  return game.haul;
}

test("arrival animates small and large mixed loads, once, even with no particle budget", () => {
  const game = makeGame();
  game.world.density.fill(0);
  game.particles = Array.from({ length: 330 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 3 }));
  assert.equal(dock(game, { m: 0, c: 0, k: 0 }), null);
  const small = dock(game, { m: 0.25, c: 0, k: 0 });
  assert.equal(small.shards.length, 1);
  assert.equal(game.state.minerals, 0.25);
  const full = dock(game, { m: 275, c: 22, k: 3 });
  assert.equal(full.shards.length, 300);
  assert.ok(full.duration >= 2.8);
  assert.deepEqual(new Set(full.shards.map(s => s.type)), new Set([0, 1, 2]));
  assert.ok(full.duration > small.duration);
  assert.ok(full.shards.some(s => s.x === null));
  assert.ok(full.shards.some(s => s.x !== null));
  game.settleCargo();
  assert.equal(game.haul, full);
  game.simulate(0.1, true);
  assert.equal(game.state.minerals, 275.25);
  assert.equal(game.state.crystals, 22);
  assert.equal(game.state.catalyst, 3);
  for (let i = 0; i < 240; i++) game.simulate(1 / 60, true);
  assert.equal(game.haul, null);
  assert.equal(game.state.minerals, 275.25);
  assert.equal(game.player.cargo.m, 0);
  G.DEV.reducedMotion = true;
  const reduced = dock(game, { m: 275, c: 22, k: 3 });
  assert.ok(reduced.shards.length < full.shards.length && reduced.duration < small.duration);
  assert.equal(game.state.minerals, 550.25);
});

test("pellets land into matching storage totals with no second credit or purchase delay", () => {
  const game = makeGame();
  const small = dock(game, { m: 2, c: 0, k: 0 });
  assert.equal(small.shards.length, 2);
  const h = dock(game, { m: 20, c: 2, k: 1 });
  assert.deepEqual(G.UI.resourceTotals(game), { carried: [20, 2, 1], stored: [2, 0, 0] });
  let last = 20, falling = false;
  for (let i = 0; i < 180; i++) {
    G.Effects.updateHaul(game, 1 / 60);
    const { carried, stored } = G.UI.resourceTotals(game);
    for (let j = 0; j < 3; j++) assert.ok(Math.abs(carried[j] + stored[j] - [22, 2, 1][j]) < 1e-8);
    if (carried[0] < last && carried[0] > 0) falling = true;
    assert.ok(carried[0] <= last);
    last = carried[0];
  }
  assert.ok(falling);
  assert.ok(h.shards.every(s => s.landed));
  assert.deepEqual(G.UI.resourceTotals(game), { carried: [0, 0, 0], stored: [22, 2, 1] });
  dock(game, { m: 2, c: 0, k: 0 });
  assert.equal(game.buyUpgrade("homeNav"), true);
  assert.equal(game.buyUpgrade("homeNav"), false);
  assert.deepEqual(G.UI.resourceTotals(game), { carried: [0, 0, 0], stored: [0, 2, 1] });
});

test("a local mining pellet visits the hull then the collector, with no double credit", () => {
  for (const depot of [false, true]) {
    const game = makeGame();
    const p = game.player;
    p.y += depot ? 320 : 88;
    const sink = depot ? { kind: "depot", x: p.x + 50, y: p.y } : game.base;
    if (depot) game.structures.push(sink);
    game.settleCargo();
    p.collect(game, p.x + 39, p.y, 3, 1, 0);
    game.settleCargo();
    const q = game.particles[0];
    assert.equal(q.target, p);
    assert.equal(q.collector, sink);
    p.x += 6;
    game.updateParticles(q.dur);
    assert.equal(q.target, sink);
    assert.equal(q.x0, p.x);
    assert.equal(q.y0, p.y);
    game.updateParticles(q.dur);
    assert.equal(game.particles.length, 0);
    assert.deepEqual([game.state.minerals, game.state.crystals, p.cargoLoad], [3, 1, 0]);
  }
});

test("a short drag cuts in place, the same drag flies, and releasing never interacts", () => {
  const game = makeGame();
  const { input, player } = game;
  input._begin(1, 80, 80);
  input._move(1, 80, 100);
  assert.ok(input.aiming && input.joyActive);
  assert.equal(input.joyMag, 0);
  game.world.density.fill(1);
  game.world.clearCircle(player.x, player.y, 35);
  player.angle = Math.PI / 2;
  game.simulate(1 / 60, false);
  assert.ok(player.beam.active);
  assert.equal(player.y, game.base.y);
  input._move(1, 80, 170);
  assert.equal(input.joyMag, 1);
  game.simulate(1 / 60, false);
  assert.ok(player.y > game.base.y);
  input._end(1, 80, 170);
  assert.ok(!input.joyActive && !input.aiming);
  assert.deepEqual(input.consumeTaps(), []);
  input._keys = { a: true };
  input._syncKeys();
  game.simulate(1 / 60, false);
  assert.ok(player.angle < Math.PI / 2 && player.beam.active && !player.thrusting);
});

test("the wake has a bounded time span across refresh rates and vanishes on tow", () => {
  const game = makeGame();
  game.world.density.fill(0);
  const { player, input } = game;
  player.angle = Math.PI / 2;
  input.keyThrust = 1;
  for (const hz of [30, 60, 120]) {
    player._trail.length = 0;
    for (let step = 0; step < hz * 2; step++) game.simulate(1 / hz, false);
    assert.ok(player._trail[0].age >= 0.78 && player._trail[0].age < 0.9);
    assert.ok(player._trail.length <= 36);
  }
  player.brownout = true;
  game.emergencyTow();
  assert.equal(player._trail.length, 0);
});

test("zoom holds through equipment changes and the legacy thick beam toggle cannot grant an upgrade", () => {
  const g = makeGame();
  const initial = g.cam.zoom(1, 840, 540);
  g.state.levels.laserPower = 3;
  g.state.augments.veinScanner = 2;
  g.recomputeStats();
  assert.equal(g.cam.zoom(1, 840, 540), initial);
  assert.ok(!G.Economy.PLAYER_SETTINGS.includes("closeCamera"));
  assert.ok(!G.Economy.PLAYER_SETTINGS.includes("thickBeam"));
  assert.ok(!G.Economy.ownsAugment(g.state, "laserStrength"));
  assert.equal(g.stats.playerRadius, G.CFG.player.radius0);
});

test("practice has a reproducible drill room and no access to campaign storage", () => {
  G.practice = true;
  const g = new G.Game();
  g.startNew();
  assert.equal(g.world.seed, 404);
  assert.equal(g.firstTrip(), null);
  assert.deepEqual(g.buildings(), []);
  assert.equal(g.world.obsidianAt(0, g.base.y + 290), true);
  assert.ok(g.world.carve(0, g.base.y + 249, 10, 3).minerals > 0);
  assert.equal(G.Save.load(), null);
  assert.equal(G.Save.save(g), false);
  assert.equal(G.Save.clear(), false);
  assert.equal(G.Save.status, "");
});
