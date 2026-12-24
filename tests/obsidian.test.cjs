const { test } = require("node:test");
const assert = require("node:assert/strict");
const { G, makeGame } = require("./helpers.cjs");

function approach(augments) {
  const game = makeGame(42);
  const wreck = game.wrecks.find((w) => w.sealed);
  const ship = game.player = new G.Player(wreck.x, wreck.y - 234);
  ship.angle = Math.PI / 2;
  game.state.levels.energyCap = 4;
  game.state.augments = { reserveCells: true, recharger: true, ...augments };
  game.recomputeStats();
  ship.energy = game.stats.energyMax;
  game.noteObsidianHit = () => {};
  game.input.keyThrust = 1;
  return { game, ship, wreck };
}

function tick(game) {
  game.player.update(1 / 60, game.input, game.stats, game.world, game);
  game.updateParticles(1 / 60);
}

// A flat face at x = 28. A beam aimed along (2, 1) hits it at (28, 14)
// and a mirror reflection along (-2, 1) reaches (-8, 32).
function mirror() {
  const game = makeGame(42);
  const world = game.world;
  game.base = new G.Base(-500, -500);
  game.noteObsidianHit = () => {};
  const ship = game.player = new G.Player(0, 0);
  ship.angle = Math.atan2(1, 2);
  for (const layer of [world.density, world.vein, world.richness, world.crystal, world.special, world.obsidian]) layer.fill(0);
  function place(x, y, glass = false) {
    const id = world.idx((x + world.radius) / world.cell, (y + world.radius) / world.cell);
    world.density[id] = 1;
    world.obsidian[id] = +glass;
    world.vein[id] = world.richness[id] = +!glass;
    return id;
  }
  return { game, world, ship, place };
}

test("an angled reflection mines the visible side once at reduced strength and costs one laser tick", t => {
  const { game, world, ship, place } = mirror();
  const glass = place(32, 16, true), vein = place(-8, 32), behind = place(48, 24);
  const carve = t.mock.method(world, "carve");
  tick(game);
  assert.equal(ship.beams.length, 2);
  const [first, second] = ship.beams;
  assert.ok(first.glass && second.reflected && second.hit);
  assert.deepEqual([first.x2, first.y2, second.x1, second.y1], [28, 14, 28, 14]);
  assert.ok(Math.abs((second.y2 - 14) / (second.x2 - 28) + 0.5) < 1e-9);
  assert.equal(carve.mock.callCount(), 1);
  const cut = carve.mock.calls[0];
  assert.ok(Math.abs(cut.arguments[3] - game.stats.laserPower * 0.7 / 60) < 1e-9);
  assert.equal(world.density[glass], 1);
  assert.equal(world.density[behind], 1);
  assert.ok(world.density[vein] < 1 && ship.cargo.m > 0);
  assert.equal(ship.cargo.m, cut.result.minerals * game.stats.yield);
  assert.equal(ship.energy, game.stats.energyMax - G.CFG.player.energyLaser / 60);
});

test("a head-on strike deflects into nearby rock and drops excess ore at the reflected hit", () => {
  const { game, world, ship, place } = mirror();
  ship.angle = 0;
  ship.cargo.m = game.stats.cargoCapacity;
  place(32, 0, true);
  const side = place(16, 32);
  tick(game);
  assert.ok(world.density[side] < 1);
  assert.equal(ship.cargo.m, game.stats.cargoCapacity);
  assert.equal(game.pickups.length, 1);
  const drop = game.pickups[0], bounce = ship.beams[1];
  assert.ok(drop.m > 0 && drop.x === bounce.x2 && drop.y === bounce.y2);
});

test("another obsidian face stops the reflection and the Plasma Drill cuts the first face directly", () => {
  const { game, world, ship, place } = mirror();
  const a = place(32, 16, true), b = place(8, 24, true), vein = place(-8, 32);
  tick(game);
  assert.equal(ship.beams.length, 2);
  assert.ok(ship.beams[1].glass);
  assert.deepEqual([world.density[a], world.density[b], world.density[vein]], [1, 1, 1]);
  assert.equal(ship.cargo.m, 0);
  game.state.augments.plasmaDrill = true;
  game.recomputeStats();
  tick(game);
  assert.equal(ship.beams.length, 1);
  assert.ok(world.density[a] < 1);
  assert.deepEqual([world.density[b], world.density[vein]], [1, 1]);
});

test("an empty reflected path fades within range and leaves distant ore alone", () => {
  const { game, world, ship, place } = mirror();
  place(32, 16, true);
  const far = place(-56, 56);
  tick(game);
  const bounce = ship.beams[1];
  assert.ok(bounce.reflected && !bounce.hit);
  assert.ok(Math.hypot(bounce.x2 - bounce.x1, bounce.y2 - bounce.y1) < game.stats.laserRange);
  assert.equal(world.density[far], 1);
  assert.equal(ship.cargo.m, 0);
});

test("twin emitters each reflect once and brownout removes both paths", () => {
  const { game, world, ship, place } = mirror();
  ship.angle = 0;
  game.state.augments.twinBeams = true;
  game.recomputeStats();
  for (let y = -16; y <= 16; y += 8) place(32, y, true);
  const left = place(-8, -16), right = place(-8, 16);
  tick(game);
  assert.equal(ship.beams.length, 4);
  assert.equal(ship.beams.filter(b => b.reflected).length, 2);
  assert.ok(world.density[left] < 1 && world.density[right] < 1);
  ship.energy = 0;
  tick(game);
  assert.equal(ship.beams.length, 0);
});

test("seed 42 blocks a minute of thrust with and without Phase Drive", () => {
  for (const phaseDrive of [false, true]) {
    const { game, ship, wreck } = approach({ phaseDrive });
    for (let i = 0; i < 60 * 60; i++) tick(game);
    assert.ok(ship.energy > 0, "test must keep the laser firing");
    assert.ok(ship.y + game.stats.playerRadius < wreck.y - G.CFG.world.obsidian.sealR);
    assert.equal(game.world.obsidianAt(ship.x, ship.y), false);
    assert.equal(game.wreckExposed(wreck), false);
    assert.equal(game._nearestWreck(ship.x, ship.y), null);
  }
});

test("a drill opens a flyable path that remains open on reload", () => {
  const { game, ship, wreck } = approach({ plasmaDrill: true });
  for (let i = 0; i < 60 * 15 && ship.y < wreck.y; i++) tick(game);
  assert.ok(ship.y >= wreck.y);
  assert.equal(game._nearestWreck(ship.x, ship.y), wreck);
  const saved = {
    seed: game.world.seed,
    econ: game.state,
    player: { x: ship.x, y: ship.y, angle: ship.angle },
    density: G.Save.b64encode(Uint8Array.from(game.world.density, (d) => Math.round(d * 255))),
  };
  const resumed = new G.Game();
  resumed.loadFrom(saved);
  assert.equal(resumed.world.obsidianBetween(wreck.x, wreck.y - 100, wreck.x, wreck.y), false);
  assert.equal(resumed._nearestWreck(resumed.player.x, resumed.player.y).id, wreck.id);
});

// A single corner of glass intersects the segment before the nose of either
// laser. Point samples from the nose onward would hit only the rock behind it.
function corner() {
  const game = makeGame();
  const world = game.world;
  world.density.fill(0);
  world.obsidian.fill(0);
  const mid = world.NX / 2;
  const glass = world.idx(mid, mid);
  const rock = world.idx(mid + 2, mid + 2);
  world.obsidian[glass] = world.density[glass] = world.density[rock] = 1;
  const ship = game.player = new G.Player(-5, 2);
  ship.angle = Math.atan2(14, 21);
  game.noteObsidianHit = () => {};
  return { game, world, ship, rock };
}

test("neither a laser nose, a bot nor a wide blast reaches behind glass", () => {
  const { game, world, ship, rock } = corner();
  const factory = new G.Factory(ship.x, ship.y, 1);
  const bot = new G.Bot(ship.x, ship.y, factory, 1);
  const zap = () => {
    bot.phase = "mine";
    bot.heading = ship.angle;
    bot.pulseT = 0;
    bot.update(1 / 60, factory.botStats, 1, world, game);
  };
  tick(game);
  zap();
  world.carve(-5, 2, 30, 2, false);
  assert.equal(world.density[rock], 1);
  world.carve(0, 0, 2, 2, true);
  tick(game);
  assert.ok(world.density[rock] < 1);
  world.density[rock] = 1;
  zap();
  assert.ok(world.density[rock] < 1);
});

test("a fast hull and an outbound or coasting bot cannot skip a single glass cell", () => {
  const { game, world, ship } = corner();
  Object.assign(ship, { x: -15, y: 0, angle: 0, vx: 500 });
  ship.update(0.25, game.input, game.stats, world, game);
  assert.ok(ship.x <= -world.cell / 2 - game.stats.playerRadius);

  const factory = new G.Factory(-28, 0, 1);
  const bot = new G.Bot(-28, 0, factory, 1);
  bot.heading = 0;
  bot.target = { x: 50, y: 0 };
  bot.retarget = 1;
  bot.update(0.25, { ...factory.botStats, botSpeed: 260 }, 1, world, game);
  assert.equal(bot.x, -28);
  Object.assign(bot, { x: -5, vx: 130, phase: "mine" });
  bot.update(0.1, factory.botStats, 1, world, game);
  assert.equal(bot.x, -5);
});

test("a b31 save embedded in the wall returns to BASE with its cargo", (t) => {
  t.mock.method(G.UI, "toast", () => {});
  const { game, wreck } = approach({});
  const player = { x: wreck.x, y: wreck.y - 52, angle: 0 };
  assert.ok(game.world.obsidianAt(player.x, player.y));
  game.loadFrom({ seed: 42, econ: game.state, player, cargo: { m: 37, c: 1, k: 0 } });
  assert.equal(game.player.x, game.base.x);
  assert.equal(game.player.y, game.base.y);
  assert.deepEqual(game.player.cargo, { m: 37, c: 1, k: 0 });
});

test("tap and E require a clear path even if the wreck centre is exposed", (t) => {
  t.mock.method(G.UI, "toast", () => {});
  t.mock.method(G.UI, "updateHUD", () => {});
  const { game, world, ship, rock } = corner();
  world.density[rock] = 0;
  const wreck = new G.Wreck(16, 16, 0);
  game.wrecks = [wreck];
  game.cssW = game.iw;
  game.cssH = game.ih;
  game.cam.snap(ship.x, ship.y, game.stats.influence, game.iw);
  const tap = game.cam.worldToScreen(wreck.x, wreck.y, game.iw, game.ih);
  game.input._taps.push(tap);
  game.input.interactEdge = true;
  game.handleInput();
  assert.equal(wreck.salvaged, false);
  world.carve(0, 0, 2, 2, true);
  assert.equal(game._nearestWreck(ship.x, ship.y), wreck);
  game.input._taps.push(tap);
  game.handleInput();
  assert.equal(wreck.salvaged, true);
});

test("a Recharger wakes a stationary ship with dark sensors", () => {
  const { game, ship } = approach({ veinScanner: 3, flashlight: true, compass: true, siphon: true });
  game.input.keyThrust = 0;
  ship.energy = 0;
  tick(game);
  assert.equal(ship.brownout, true);
  assert.equal(ship._augDrain, 0);
  assert.ok(ship.energy > 0);
  for (let i = 0; i < 60 * 30 && ship.brownout; i++) tick(game);
  assert.equal(ship.brownout, false);
  assert.ok(ship._augDrain > 0);
});
