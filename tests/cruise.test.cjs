const { test } = require("node:test");
const assert = require("node:assert/strict");
const { G } = require("./helpers.cjs");

const tunnel = new G.World(42, 35);
tunnel.density.fill(1);
tunnel.obsidian.fill(0);
for (let x = 0; x <= 945; x += 8) tunnel.clearCircle(x, 0, 18);

function flight(installed = true, afterburners = false) {
  const game = new G.Game();
  game.world = Object.create(tunnel);
  game.world.density = tunnel.density.slice();
  game.world.obsidian = tunnel.obsidian.slice();
  game.mission = { rescued: false };
  game.state.levels.cruiseDrive = Number(installed);
  game.state.augments.speed = afterburners;
  game.base = new G.Base(0, 0);
  game.player = new G.Player(900, 0);
  game.player.angle = Math.PI;
  game.input = new G.Input();
  game.input.keyThrust = 1;
  game.recomputeStats();
  game.player.energy = game.stats.energyMax;
  game.noteObsidianHit = () => {};
  return game;
}

function advance(g, hz, frames = 1) {
  for (let i = 0; i < frames; i++) g.player.update(1 / hz, g.input, g.stats, g.world, g);
}

function travel(g, hz) {
  let frames = 0;
  while (!g.player.rechargeSource) {
    assert.ok(++frames < 25 * hz);
    advance(g, hz);
  }
  assert.equal(g.player.cruise, 0);
  assert.equal(g.player.cargoLoad, 0);
  return frames / hz;
}

test("the fitted drive shortens an open return at 30, 60 and 120 Hz, with or without Afterburners", () => {
  for (const hz of [30, 60, 120]) {
    const regular = travel(flight(false), hz);
    const cruise = travel(flight(), hz);
    const boosted = travel(flight(true, true), hz);
    assert.ok(cruise > regular * .53 && cruise < regular * .62);
    assert.ok(boosted < cruise * .83);
  }
});

test("04's rescue alone does not accelerate the ship", () => {
  const g = flight(false);
  g.mission.rescued = true;
  assert.equal(travel(g, 60), travel(flight(false), 60));
});

test("holding a straight course ramps cruise without steering the ship or granting charge", () => {
  const g = flight(), p = g.player;
  Object.assign(g.input, { joyActive: true, joyDir: -Math.PI, joyMag: 1 });
  advance(g, 60, 36);
  assert.ok(p.cruise > .45 && p.cruise < .55);
  advance(g, 60, 54);
  assert.equal(p.cruise, 1);
  assert.equal(p.angle, Math.PI);
  assert.ok(Math.abs(p.y) < 1e-8);
  assert.ok(Math.abs(p.energy - (g.stats.energyMax - 1.5 * G.CFG.player.energyMove)) < 1e-8);
  g.input.joyDir += .2;
  advance(g, 60);
  assert.equal(p.cruise, 0);
  assert.ok(p.angle > Math.PI);
});

test("release, keyboard turning and brownout remove cruise momentum immediately", () => {
  for (const cancel of [
    g => { g.input.keyThrust = 0; },
    g => { g.input.keyTurn = 1; },
    g => { g.player.energy = 0; },
  ]) {
    const g = flight(), regular = flight(false);
    for (const ship of [g, regular]) {
      advance(ship, 60, 90);
      cancel(ship);
      advance(ship, 60);
      assert.equal(ship.player.cruise, 0);
    }
    assert.ok(Math.abs(regular.player.vx - g.player.vx) < 1e-8);
    assert.ok(Math.abs(regular.player.vy - g.player.vy) < 1e-8);
  }
});

test("cruise brakes before a single-cell obstruction and leaves the seal intact", () => {
  for (const glass of [false, true]) {
    const g = flight(), { world, player } = g;
    const x = 640, id = world.idx((world.radius + x) / world.cell, world.radius / world.cell);
    world.density[id] = 1;
    world.obsidian[id] = Number(glass);
    advance(g, 60, 90);
    assert.equal(player.cruise, 1);
    let remaining = 120;
    while (player.cruise && --remaining) advance(g, 30);
    assert.equal(player.cruise, 0);
    assert.ok(player.x - x > g.stats.laserRange);
    assert.equal(world.density[id], 1);
    advance(g, 30, 9);
    assert.equal(player.cruise, 0);
    assert.equal(player.beam.active, true);
    if (glass) {
      advance(g, 30, 120);
      assert.ok(player.x - x >= g.stats.playerRadius);
      assert.equal(world.density[id], 1);
    } else {
      assert.ok(world.density[id] < 1);
    }
  }
});

test("the drive leaves mining time and yield unchanged, then accelerates through the pilot's own cut", () => {
  function roundTrip(installed) {
    const g = flight(installed), { player, world } = g;
    world.density.fill(1);
    world.clearCircle(0, 0, 70);
    player.x = player.angle = 0;
    let outward = 0, home = 0;
    while (player.x < 480) {
      assert.ok(++outward < 1500);
      advance(g, 60);
      assert.equal(player.cruise, 0);
    }
    player.angle = Math.PI;
    while (player.x > g.stats.baseRange) {
      assert.ok(++home < 750);
      advance(g, 60);
    }
    assert.ok(player.energy > 0);
    return { outward, home, cargo: player.cargo, removed: world.removedTotal };
  }
  const before = roundTrip(false), after = roundTrip(true);
  assert.equal(after.outward, before.outward);
  assert.equal(after.removed, before.removed);
  assert.deepEqual(after.cargo, before.cargo);
  assert.ok(after.home < before.home * .70);
});
