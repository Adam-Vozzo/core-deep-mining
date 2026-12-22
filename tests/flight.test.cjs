const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { G, makeGame } = require("./helpers.cjs");

const dt = 1 / 60;
const bank = ({ state }) => [state.minerals, state.crystals, state.catalyst];
const hasMote = (game) => game.particles.some((p) => p.mote && p.target === game.player);

beforeEach((t) => {
  for (const name of ["toast", "updateHUD", "openPanel", "setBuildEnabled", "setPrompt"]) {
    t.mock.method(G.UI, name, () => {});
  }
});

test("seed 1 renders the northern wreck beacon without a negative arc radius", () => {
  const game = makeGame(1);
  const wreck = game.wrecks[0];
  assert.equal(game.wreckExposed(wreck), false);
  game.player.x = wreck.x;
  game.player.y = wreck.y - 40;
  game.cam.snap(game.player.x, game.player.y, game.stats.influence, game.iw);
  const radii = [];
  const ctx = {
    save() {}, restore() {}, fillRect() {}, beginPath() {}, stroke() {},
    arc(x, y, r) { radii.push(r); },
  };
  for (const time of [0, dt, 0.5, G.CFG.wreck.beaconPeriod]) {
    game.time = time;
    game.drawWrecks(ctx, game.iw, game.ih);
  }
  assert.ok(radii.length >= 4);
  for (const radius of radii) assert.ok(radius >= 0 && radius <= G.CFG.wreck.beaconRange * game.cam.scale);
});

test("building at BASE leaves the Shipyard clear and reachable by tap and E", () => {
  const game = makeGame();
  game.addResources(1000, 100, 0);
  assert.equal(game.buyUpgrade("factory"), true);
  assert.equal(game.buyUpgrade("shipyard"), true);
  const yard = game.shipyard;
  for (const other of [game.base, ...game.factories]) {
    assert.ok(Math.hypot(yard.x - other.x, yard.y - other.y) > yard.r + other.r);
  }
  game.player.x = yard.x;
  game.player.y = yard.y;
  game.cssW = game.iw;
  game.cssH = game.ih;
  game.input._taps.push(game.cam.worldToScreen(yard.x, yard.y, game.iw, game.ih));
  game.handleInput();
  game.input.interactEdge = true;
  game.handleInput();
  assert.deepEqual(G.UI.openPanel.mock.calls.map((call) => call.arguments[0]), ["shipyard", "shipyard"]);
});

test("a full base refuses a Shipyard without spending ore or using its only slot", () => {
  const game = makeGame();
  game.addResources(1000, 100, 0);
  for (let i = 0; i < 50; i++) {
    const pad = game.buildPad("shipyard");
    if (!pad) break;
    game.factories.push(new G.Factory(pad.x, pad.y, i));
  }
  assert.equal(game.buildPad("shipyard"), null);
  assert.equal(game.buyUpgrade("shipyard"), false);
  assert.deepEqual(bank(game), [1000, 100, 0]);
  assert.equal(game.shipyard, null);
  assert.equal(game.state.levels.shipyard, 0);
});

test("opening the shop on arrival banks once, funds a purchase and fully recharges", () => {
  const game = makeGame();
  const ship = game.player;
  ship.energy = 40;
  ship.cargo = { m: 60, c: 4, k: 1 };
  ship.y = game.base.y + game.stats.baseRange + 1;
  game.settleCargo();
  assert.deepEqual(bank(game), [0, 0, 0]);
  game._lastNearBase = false;
  ship.y = game.base.y + game.stats.baseRange - 1;
  game.input.interactEdge = true;
  game.handleInput();
  assert.equal(G.UI.openPanel.mock.calls[0].arguments[0], "base");
  game.simulate(dt, true);
  assert.deepEqual(bank(game), [60, 4, 1]);
  assert.equal(ship.cargoLoad, 0);
  assert.ok(game.haul);
  const price = G.Economy.cost("laserPower", 0);
  assert.equal(game.buyUpgrade("laserPower"), true);
  for (let i = 0; i < 7 * 60; i++) game.simulate(dt, true);
  assert.equal(ship.energy, game.stats.energyMax);
  assert.deepEqual(bank(game), [60 - price.minerals, 4, 1]);
});

test("laser ore is credited on the mining frame even when its mote is discarded", (t) => {
  const game = makeGame();
  const { player, world } = game;
  player.x = player.y = player.angle = 0;
  world.density.fill(0);
  world.obsidian.fill(0);
  const cell = world.idx(world.NX / 2 + 4, world.NY / 2);
  world.density[cell] = world.richness[cell] = world.vein[cell] = world.crystal[cell] = world.special[cell] = 1;
  const carve = t.mock.method(world, "carve");
  game.simulate(dt, false);
  const ore = carve.mock.calls[0].result;
  const expected = { m: ore.minerals * game.stats.yield, c: ore.crystals * game.stats.yield, k: ore.catalyst * game.stats.yield };
  assert.ok(expected.m > 0 && expected.c > 0 && expected.k > 0);
  assert.deepEqual(player.cargo, expected);
  assert.ok(hasMote(game));
  game.particles.length = 0;
  game.updateParticles(1);
  assert.deepEqual(player.cargo, expected);
  assert.deepEqual(bank(game), [0, 0, 0]);
});

test("loose ore pays immediately and never pays again when the mote lands", () => {
  const game = makeGame();
  const ship = game.player;
  ship.y += game.stats.baseRange + 40;
  ship.maxCargo = game.stats.cargoCapacity;
  game.addPickup(ship.x + 15, ship.y, 10, 3, 1);
  game.updatePickups(dt);
  assert.deepEqual(ship.cargo, { m: 10, c: 3, k: 1 });
  assert.ok(hasMote(game));
  game.updateParticles(1);
  game.updatePickups(dt);
  assert.equal(hasMote(game), false);
  assert.equal(game.pickups.length, 0);
  assert.deepEqual(ship.cargo, { m: 10, c: 3, k: 1 });
});

test("tow halves every cargo type including ore whose mote is still flying", () => {
  const game = makeGame();
  const ship = game.player;
  ship.y += game.stats.baseRange + 40;
  ship.energy = 0;
  ship.brownout = true;
  ship.cargo.m = 2;
  ship.collect(game, ship.x + 20, ship.y, 5, 3, 1);
  game.settleCargo();
  assert.ok(game.towAvailable() && hasMote(game));
  game.emergencyTow();
  game.settleCargo();
  assert.deepEqual(bank(game), [3.5, 1.5, 0.5]);
  game.updateParticles(1);
  game.settleCargo();
  assert.deepEqual(bank(game), [3.5, 1.5, 0.5]);
  assert.deepEqual(ship.cargo, { m: 0, c: 0, k: 0 });
});

test("tap and E on a stranded ship offer a tow without losing ore or moving the ship", () => {
  const game = makeGame();
  game.cssW = game.iw;
  game.cssH = game.ih;
  const ship = game.player;
  const stranded = ship.y = game.base.y + 340;
  ship.brownout = true;
  ship.energy = 0;
  ship.cargo.m = 50;
  game.settleCargo();
  game.cam.snap(ship.x, ship.y, game.stats.influence, game.iw);
  game.input._taps.push(game.cam.worldToScreen(ship.x, ship.y, game.iw, game.ih));
  game.handleInput();
  game.input.interactEdge = true;
  game.handleInput();
  assert.deepEqual(G.UI.openPanel.mock.calls.map(c => c.arguments[0]), ["tow", "tow"]);
  assert.equal(ship.cargo.m, 50);
  assert.equal(ship.y, stranded);
  game.emergencyTow();
  game.emergencyTow();
  assert.equal(game.state.minerals, 25);
  assert.equal(ship.nearBase, true);
});

test("HOME covers measured clear flights at 30, 60 and 120 Hz and flags blocked routes", () => {
  const game = makeGame();
  const ship = game.player;
  game.world.density.fill(0);
  game.world.obsidian.fill(0);
  for (const hz of [30, 60, 120]) {
    for (const distance of [285, 420, 650]) {
      ship.y = game.base.y + distance;
      ship.energy = game.stats.energyMax;
      ship.angle = -Math.PI / 2;
      ship.vx = ship.vy = 0;
      game.input.keyThrust = 1;
      const estimate = G.UI.homeEstimate(game);
      assert.equal(estimate.blocked, false);
      assert.equal(estimate.danger, false);
      let frames = 0;
      while (ship.y > game.base.y + game.stats.baseRange && frames < hz * 20) {
        ship.update(1 / hz, game.input, game.stats, game.world, game);
        frames++;
      }
      assert.ok(frames / hz <= estimate.seconds, "late return from " + distance + " at " + hz + " Hz");
    }
  }
  ship.y = game.base.y + 420;
  ship.energy = 90;
  assert.equal(G.UI.homeEstimate(game).danger, false);
  ship._augDrain = 4;
  assert.equal(G.UI.homeEstimate(game).danger, true);
  game.world.density.fill(1);
  game.world.clearCircle(ship.x, ship.y, 40);
  assert.equal(G.UI.homeEstimate(game).blocked, true);
});
