const { test } = require("node:test");
const assert = require("node:assert/strict");
const { G, makeGame } = require("./helpers.cjs");

function tunnel(record = true) {
  const game = makeGame(42);
  const { player, world, base } = game;
  world.density.fill(1);
  world.obsidian.fill(0);
  // Two blind bends. End 500 units deeper and 200 to the right of BASE.
  for (const [dx, dy, length] of [[0, 1, 300], [1, 0, 200], [0, 1, 200]]) {
    for (let i = 0; i < length; i++) {
      player.x += dx;
      player.y += dy;
      world.clearCircle(player.x, player.y, 24);
      if (record) G.Route.record(game);
    }
  }
  player.angle = Math.PI / 2;
  assert.equal(player.y, base.y + 500);
  return game;
}

test("following the indicated bends gets home before the estimate at 30, 60 and 120 Hz", () => {
  for (const hz of [30, 60, 120]) {
    const game = tunnel();
    const { base, player, world, stats } = game;
    assert.equal(G.Route.direct(game), false);
    const estimate = G.Route.home(game);
    assert.ok(Math.abs(estimate.x - 200) < 24 && estimate.y === base.y + 300);
    assert.ok(estimate.seconds >= 10 && estimate.seconds <= 17);
    game.input.joyActive = true;
    game.input.joyMag = 1;
    let frames = 0;
    while (Math.hypot(player.x - base.x, player.y - base.y) > stats.baseRange) {
      assert.ok(++frames <= hz * estimate.seconds, "late return at " + hz + " Hz");
      const target = G.Route.home(game) || base;
      game.input.joyDir = Math.atan2(target.y - player.y, target.x - player.x);
      player.update(1 / hz, game.input, stats, world, game);
      G.Route.record(game);
      assert.ok(world.densityAt(player.x, player.y) <= world.cfg.threshold);
    }
    assert.ok(player.energy > 0);
    assert.equal(G.Route.home(game), null);
  }
});

test("a newly open shortcut takes precedence and a blocked earlier leg invalidates guidance", () => {
  const game = tunnel();
  const { world, base, player } = game;
  const i = world.NX / 2, j = Math.round((base.y + 225 + world.radius) / world.cell);
  const centre = world.idx(i, j), side = world.idx(i + 1, j);
  world.density[centre] = 1;
  assert.equal(G.Route.home(game), null);
  world.density[centre] = 0;
  assert.ok(G.Route.home(game));
  // Clear centreline, but the hull would clip intact glass.
  world.density[side] = world.obsidian[side] = 1;
  assert.equal(G.Route.home(game), null);
  world.obsidian[side] = 0;
  assert.ok(G.Route.home(game));
  world.density.fill(0);
  assert.equal(G.Route.direct(game), true);
  assert.equal(G.Route.home(game), null);
  // A wall in the inner dock cannot prevent re-entering the recharge ring.
  world.density[world.idx(i, Math.round((base.y + world.radius) / world.cell))] = 1;
  assert.equal(G.Route.direct(game), true);
  assert.equal(player.y, base.y + 500);
});

test("the return warning includes the detour and the draw of powered equipment", () => {
  const game = tunnel();
  const route = G.Route.home(game);
  game.player.energy = route.seconds * G.CFG.player.energyMove * 1.3 + 1;
  const estimate = G.UI.homeEstimate(game);
  assert.deepEqual(estimate.waypoint, route);
  assert.ok(!estimate.blocked && !estimate.danger);
  game.player._augDrain = 2;
  assert.equal(G.UI.homeEstimate(game).danger, true);
  G.Route.reset(game);
  assert.equal(G.UI.homeEstimate(game).blocked, true);
});

test("no path is inferred after reload, reset, a teleport or changing planets", () => {
  const fresh = tunnel(false);
  G.Route.record(fresh);
  assert.equal(G.Route.home(fresh), null);
  const game = tunnel();
  assert.ok(G.Route.home(game));
  const original = game.world;
  game.world = fresh.world;
  assert.equal(G.Route.home(game), null);
  game.world = original;
  G.Route.reset(game);
  assert.equal(G.Route.home(game), null);
  const gap = tunnel();
  gap.player.y -= 80;
  G.Route.record(gap);
  assert.equal(G.Route.home(gap), null);
  assert.equal(G.Route.direct(gap), false);
});
