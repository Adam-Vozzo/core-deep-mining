const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { G } = require("./helpers.cjs");

beforeEach((t) => {
  for (const name of ["toast", "updateHUD", "setBuildEnabled", "setPrompt"]) {
    // Avoid retaining one mock call per simulation frame across the seed sweep.
    const original = G.UI[name];
    G.UI[name] = () => {};
    t.after(() => { G.UI[name] = original; });
  }
  t.mock.method(G.Save, "save", () => true);
});

function opening(seed) {
  const game = new G.Game();
  game.cam = new G.Camera();
  game.input = new G.Input();
  game.iw = 240;
  game.ih = 519;
  game.startNew(seed);
  game.cam.snap(game.player.x, game.player.y, game.stats.influence, game.iw);
  return game;
}

test("first trip funds Laser Power on seeds 1–100 without a tow, gift or helper", (t) => {
  const price = G.CFG.cost.laserPower.minerals;
  let minCharge = Infinity, slowest = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const game = opening(seed);
    const world = game.world;
    const density = world.density.slice();
    const removed = world.removedTotal;
    const { x, y } = game.base;
    const mark = game.starterTarget();
    const heading = Math.atan2(mark.y - y, mark.x - x);
    assert.equal(game.player.angle, heading);
    for (const hz of [60, 30, 120]) {
      // Repeat the same route on the original grid without regenerating the planet.
      if (hz !== 60) {
        world.density.set(density);
        world.removedTotal = removed;
        game.state = G.Economy.defaultState();
        game.recomputeStats();
        game.player = new G.Player(x, y);
        game.player.angle = heading;
        game.player.energy = game.stats.energyMax;
        game.particles = [];
        game.pickups = [];
        game.haul = null;
      }
      const ship = game.player;
      const run = "seed " + seed + " at " + hz + " Hz";
      assert.equal(game.firstTrip(), "mine", run);
      Object.assign(game.input, { joyActive: true, joyMag: 1, joyDir: heading });
      let away = false, returning = false;
      for (let frame = 0; frame < 25 * hz; frame++) {
        if (game.firstTrip() === "home") returning = true;
        if (returning) game.input.joyDir = Math.atan2(y - ship.y, x - ship.x);
        game.simulate(1 / hz, false);
        minCharge = Math.min(minCharge, ship.energy);
        assert.ok(!ship.brownout && ship.energy > 0, run);
        if (!ship.nearBase) away = true;
        if (!away) assert.equal(game.state.minerals, 0, run);
        if (away && ship.nearBase) {
          slowest = Math.max(slowest, (frame + 1) / hz);
          break;
        }
      }
      assert.ok(away && returning && game.haul && game.state.minerals >= price, run);
      assert.equal(game.firstTrip(), "fit", run);
      const power = game.stats.laserPower;
      assert.ok(game.buyUpgrade("laserPower"), run);
      assert.ok(game.stats.laserPower > power, run);
      assert.equal(game.firstTrip(), null, run);
    }
  }
  t.diagnostic("300 scripted returns. Lowest charge " + minCharge.toFixed(1) +
    ", longest launch to deposit " + slowest.toFixed(2) + " s");
});

test("the marked seam is beyond the ring, immune to helper mining and finite", () => {
  const game = opening(42);
  const { world, base, stats } = game;
  const mark = game.starterTarget();
  const reach = stats.baseRange + stats.playerRadius + stats.laserRange + stats.carveR;
  assert.ok(mark.y - base.y > reach);
  const cells = [...world.starter.cells];
  const before = cells.map(id => world.density[id]);
  world.carve(mark.x, mark.y, 60, 10, false, true);
  assert.deepEqual(cells.map(id => world.density[id]), before);
  assert.ok(world.carve(mark.x, mark.y, 60, 10).minerals > 0);
  assert.equal(game.starterTarget(), null);
  assert.equal(world.carve(mark.x, mark.y, 60, 10).minerals, 0);
});
