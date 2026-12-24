const { test } = require("node:test");
const assert = require("node:assert/strict");
global.window = globalThis;
window.G = {};
require("../js/util.js");
require("../js/config.js");
require("../js/camera.js");
require("../js/regions.js");
require("../js/chart.js");
const { Chart } = window.G;

function expedition(radius = 2600) {
  const P = 2 * radius / 8 + 1;
  const world = { generator: 35, radius, cell: 8, P, NX: P - 1, NY: P - 1, density: new Float32Array(P ** 2) };
  const player = { x: 0, y: 0 };
  const stats = { playerRadius: 6, laserRange: 74, carveR: 9, scannerRange: 60 };
  world.sites = { crystal: { x: -320, y: 320 }, rescue: { x: 290, y: 410 } };
  world.regionAt = () => "Core Basin";
  world.crystalTarget = () => world.sites.crystal;
  return {
    world, player, stats, base: { x: 0, y: 0 }, state: { levels: { laserPower: 1 } },
    mission: { pin: null, linked: false, heard: false, bot: { ...world.sites.rescue } }, firstTrip: () => null,
  };
}

test("local centres the ship and whole disc centres home even far from the starting signals", () => {
  const g = expedition();
  for (const [w, h] of [[780, 610], [293, 218], [380, 507]]) {
    for (const [x, y] of [[0, 105], [1920, -1100]]) {
      Object.assign(g.player, { x, y });
      const local = Chart.camera(g, w, h, false);
      const disc = Chart.camera(g, w, h, true);
      assert.deepEqual(local.worldToScreen(x, y, w, h), { x: w / 2, y: h / 2 });
      assert.deepEqual(disc.worldToScreen(0, 0, w, h), { x: w / 2, y: h / 2 });
      assert.ok(disc.scale * g.world.radius < Math.min(w, h) / 2);
      assert.ok(local.scale > disc.scale);
    }
  }
});

test("both survey scales use flight rim colours and a distinct rock and air tint for each region", t => {
  // Sample the source texel at a projected world location, without a browser.
  const oldDocument = global.document;
  t.after(() => { global.document = oldDocument; });
  global.document = {
    createElement() {
      return {
        getContext() {
          return {
            canvas: this,
            createImageData(w, h) { return { data: new Uint8Array(w * h * 4) }; },
            putImageData(pixels) { this.canvas.data = pixels.data; },
          };
        },
      };
    },
  };
  const ctx = {
    createPattern(canvas) {
      return {
        setTransform(m) { this.m = m; },
        sample({ x, y }) {
          const { a, d, e, f } = this.m;
          const i = Math.floor((x - e) / a), j = Math.floor((y - f) / d);
          assert.ok(i >= 0 && j >= 0 && i < canvas.width && j < canvas.height);
          return Array.from(canvas.data.slice((i + canvas.width * j) * 4, (i + canvas.width * j) * 4 + 3));
        },
      };
    },
  };
  const g = expedition(4000);
  // Five known strips with no dependence on any ore flags or the live terrain.
  g.world.regionWeights = (x, y, weights) => {
    for (let i = 0; i < 5; i++) weights[i] = Number(i === Math.round(x / 125) + 2);
  };
  g.player.x = 95;
  g.player.y = -36;
  const regions = [-250, -125, 0, 125, 250];
  const { Regions } = window.G;
  const local = Chart.camera(g, 620, 550, false);
  const flight = Regions.inks(g.world, ctx, local, 620, 550);
  const sample = (p, cam, x) => p.sample(cam.worldToScreen(x, 0, 620, 550));
  const glow = regions.map(x => sample(flight.glow, local, x));
  assert.equal(new Set(glow.map(String)).size, 5);
  assert.ok(glow[0][0] > glow[0][2] && glow[1][2] > glow[1][0], "warm Basin, cool Galleries");
  for (const disc of [true, false]) {
    const cam = Chart.camera(g, 620, 550, disc);
    const inks = Regions.chartInks(g.world, ctx, cam, 620, 550);
    for (const layer of [inks.air, inks.rock, inks.lip]) {
      assert.equal(new Set(regions.map(x => String(sample(layer, cam, x)))).size, 5);
    }
    for (const x of regions) {
      assert.deepEqual(sample(inks.lip, cam, x), sample(flight.lip, local, x));
      assert.notDeepEqual(sample(inks.air, cam, x), sample(inks.rock, cam, x));
    }
  }
  for (const x of [-250, -125]) {
    g.player.x = x;
    const cam = Chart.camera(g, 620, 550, false);
    const moved = Regions.inks(g.world, ctx, cam, 620, 550);
    assert.deepEqual(moved.glow.m, moved.lip.m);
    assert.deepEqual(regions.map(wx => sample(moved.glow, cam, wx)), glow);
  }
});

test("the heading names the region, distances keep their units and tracking has an explicit undo", () => {
  const g = expedition();
  g.player.y = 105;
  const info = Chart.describe(g);
  assert.equal(info.title, "Core Basin");
  assert.equal(info.location, "105u from home");
  assert.ok(info.points.every(t => /^\d+u$/.test(t.distance)));
  assert.equal(info.points.find(t => t.id === "crystal").distance, "386u");
  g.mission.pin = "crystal";
  const crystal = Chart.describe(g).points.find(t => t.id === "crystal");
  assert.ok(crystal.tracked && !crystal.disabled);
  assert.equal(crystal.detail, "Stop tracking");

  g.mission = { heard: true, linked: true, pin: null };
  g.player.y = 490;
  const [home, ...other] = Chart.describe(g).points;
  assert.equal(home.id, "home");
  assert.ok(!home.tracked && !home.disabled);
  assert.ok(other.every(t => t.disabled && !t.tracked));
  g.mission.pin = "home";
  const tracked = Chart.describe(g).points[0];
  assert.ok(tracked.tracked && !tracked.disabled);
  assert.equal(tracked.detail, "Stop tracking");
});

test("04 is a destination only after contact and the fix follows a waiting ship", () => {
  const g = expedition(4000);
  const points = () => Chart.describe(g).points;
  const rescue = () => points().find(t => t.id === "rescue");
  // An obsolete relay flag or a fitted drill cannot disclose a stranded ship.
  g.mission.powered = true;
  g.stats.plasmaDrill = true;
  assert.deepEqual(points().map(t => t.id), ["home", "crystal"]);
  g.mission.heard = true;
  g.mission.bot = { x: 300, y: 400 };
  assert.equal(rescue().point, g.mission.bot);
  assert.equal(rescue().distance, "500u");
  g.stats.plasmaDrill = false;
  assert.equal(rescue().detail, "Needs Plasma Drill");
  g.mission.linked = true;
  assert.equal(rescue(), undefined);
  Object.assign(g.mission, { linked: false, heard: false, waiting: true, bot: { x: 0, y: 185 } });
  assert.equal(rescue().distance, "185u");
  assert.equal(rescue().detail, "Resume rescue");
  Object.assign(g.mission, { waiting: false, heard: true, rescued: true });
  assert.equal(rescue(), undefined);
});

// Check a few positions directly from the saved run lengths.
function read(data, x, y, radius = 2600) {
  let index = ((y + radius) / 8) * (2 * radius / 8 + 1) + (x + radius) / 8;
  for (const byte of Buffer.from(data, "base64")) {
    index -= (byte & 63) + 1;
    if (index < 0) return byte >> 6;
  }
  assert.fail("Missing cell");
}

test("expanding the disc preserves local and remote surveys with darkness beyond the old rim", () => {
  const old = expedition();
  Chart.reset(old);
  for (const [x, y] of [[808, -2384], [0, -2584], [-1840, 1680], [2592, 8]]) {
    Object.assign(old.player, { x, y });
    Chart.record(old);
  }
  const game = expedition(4000);
  Object.assign(game.player, old.player);
  Chart.reset(game, Chart.save(old), Chart.track(old));
  assert.deepEqual(Chart.track(game), Chart.track(old));
  const data = Chart.save(game);
  for (const [x, y, state] of [[0, 0, 2], [808, -2384, 2], [0, -2600, 1], [-1840, 1680, 2],
    [2592, 8, 2], [0, -2608, 0], [-1000, 0, 0], [3000, 8, 0], [-3992, 0, 0]]) {
    assert.equal(read(data, x, y, 4000), state);
  }
  Chart.reset(game, data, Chart.track(game));
  assert.equal(Chart.save(game), data);
  const disc = Chart.camera(game, 650, 480, true);
  assert.ok(2 * disc.scale * 4000 <= 480);
  assert.deepEqual(disc.worldToScreen(0, 0, 650, 480), { x: 325, y: 240 });
});

test("the map keeps known terrain separate from flown cells, with no trail across a tow", () => {
  const game = expedition();
  Chart.reset(game);
  const start = Chart.save(game);
  assert.equal(read(start, 0, 0), 2);
  assert.equal(read(start, 80, 0), 1);
  assert.equal(read(start, 80, 80), 0);
  game.player.x = 800;
  Chart.record(game);
  const trip = Chart.save(game);
  assert.equal(read(trip, 800, 0), 2);
  assert.equal(read(trip, 400, 0), 0);
  assert.equal(read(trip, 0, 0), 2);
  assert.ok(trip.length < 12000);
  const resumed = expedition();
  Chart.reset(resumed, trip);
  assert.equal(Chart.save(resumed), trip);
  resumed.stats.scannerRange = 200;
  Chart.record(resumed);
  assert.equal(read(Chart.save(resumed), 184, 0), 1);
  assert.equal(read(trip, 184, 0), 0);
});

test("the chart keeps parallel flights in order and limits trace size independently of coverage", () => {
  const g = expedition();
  Chart.reset(g);
  for (const [x, y] of [[1, 1], [6, 6], [12, 12], [18, 6], [12, 0], [6, -6]]) {
    Object.assign(g.player, { x, y });
    Chart.record(g);
  }
  assert.deepEqual(Chart.track(g), [0, 0, 6, 6, 12, 12, 18, 6, 12, 0, 6, -6]);
  const coverage = Chart.save(g);
  Chart.reset(g, coverage, [null, 7]);
  assert.deepEqual(Chart.track(g), [6, -6]);
  assert.equal(Chart.save(g), coverage);
  for (let i = 0; i < 9000; i++) {
    g.player.x = 8 * (i % 2);
    Chart.record(g);
  }
  assert.ok(Chart.track(g).length <= 8192 * 2);
  assert.equal(read(Chart.save(g), 16, 8), 2);
});

test("a new slot or malformed survey loses only old coverage and leaves rim worlds alone", () => {
  const game = expedition();
  Chart.reset(game);
  const start = Chart.save(game);
  game.player.x = 1000;
  Chart.record(game);
  const old = Chart.save(game);
  assert.notEqual(old, start);
  game.player.x = 0;
  for (const invalid of [undefined, {}, "???", btoa("\xff"), old.slice(0, -8), old + "AAAA"]) {
    Chart.reset(game, invalid);
    assert.equal(Chart.save(game), start);
  }
  game.world.generator = 32;
  Chart.reset(game, old);
  Chart.record(game);
  assert.equal(Chart.save(game), undefined);
});
