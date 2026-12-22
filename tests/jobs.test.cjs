const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
global.location = { search: "" };
const { G } = require("./helpers.cjs");
require("../js/jobs.js");
require("../js/chart.js");

beforeEach(() => {
  for (const key of ["toast", "updateHUD", "setBuildEnabled", "setPrompt"]) G.UI[key] = () => {};
});
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, a + " is not " + b);
const total = o => o.m + o.c + o.k;
const bank = g => ({ m: g.state.minerals, c: g.state.crystals, k: g.state.catalyst });
const gain = (g, from) => total(bank(g)) - total(from);
const T = G.CFG.world.threshold;

// One solid slab of worthless rock with a real central mission around it.
function slab(seed = 42) {
  const g = new G.Game();
  g.cam = new G.Camera();
  g.input = new G.Input();
  g.iw = 240;
  g.ih = 490;
  g.startNew(seed);
  const w = g.world;
  w.density.fill(1);
  for (const grid of [w.vein, w.crystal, w.special, w.obsidian]) grid.fill(0);
  w.starter.cells.clear();
  w.crystalCells.clear();
  g.wrecks = [];
  g.mission.bot = { x: 3000, y: 0 };
  w.sites.rescue = { x: 3000, y: 0 };
  w.clearCircle(0, 0, 68);
  g.player.x = g.player.y = 0;
  g.player.maxCargo = g.stats.cargoCapacity;
  return g;
}

function cells(w, x0, y0, x1, y1, visit) {
  const g = v => Math.floor((v + w.radius) / w.cell);
  for (let j = g(y0); j <= g(y1) + 1; j++) for (let i = g(x0); i <= g(x1) + 1; i++) {
    const x = w.worldX(i), y = w.worldY(j);
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) visit(w.idx(i, j), x, y);
  }
}
const vein = (w, x0, y0, x1, y1) => cells(w, x0, y0, x1, y1, id => {
  w.vein[id] = 1;
  w.richness[id] = 0.7;
});

// Move the ship through its own cut and log it exactly as the game loop does.
function cut(g, points, width = 14) {
  const p = g.player;
  g.world.clearCircle(p.x, p.y, width);
  for (const to of points) {
    const n = Math.ceil(Math.hypot(to.x - p.x, to.y - p.y) / 3), from = { x: p.x, y: p.y };
    for (let i = 1; i <= n; i++) {
      p.x = from.x + (to.x - from.x) * i / n;
      p.y = from.y + (to.y - from.y) * i / n;
      g.world.clearCircle(p.x, p.y, width);
      tick(g);
    }
  }
}
function tick(g, dt = 1 / 30) {
  g.time += dt;
  g.player.nearBase = Math.hypot(g.player.x, g.player.y) <= g.stats.baseRange;
  G.Route.record(g);
  G.Jobs.record(g);
}
// Actually fire the starter beam at the seam for a while.
function mine(g, seconds, angle) {
  const p = g.player;
  for (let i = 0; i < seconds * 30; i++) {
    p.beams.length = 0;
    const b = p._castBeam(p.x, p.y, angle, g.stats.laserRange, g.stats.laserPower, 1 / 30, g.stats, g.world, g, 1);
    if (b.hit) p.beams.push(b);
    p.beam.active = b.hit;
    tick(g);
  }
  p.beam.active = false;
}

function factory(g, x = 0, y = -40) {
  g.spawnFactory(x, y);
  return g.factories[g.factories.length - 1];
}
function run(g, seconds, done, each) {
  for (let i = 0; i < seconds * 30; i++) {
    for (const f of g.factories) G.Jobs.update(g, f, 1 / 30);
    each?.();
    if (done?.()) return i / 30;
  }
  if (done) assert.fail("still working after " + seconds + "s: " + JSON.stringify(g.factories.map(f => G.Jobs.describe(g, f))));
}
const idle = (g, f) => () => !G.Jobs.describe(g, f).active;

function seamGame() {
  const g = slab();
  vein(g.world, 230, 100, 290, 160);
  cut(g, [{ x: 0, y: 130 }, { x: 190, y: 130 }]);
  mine(g, 3, 0);
  assert.ok(total(g.player.cargo) > 3, "the setup should pay the pilot");
  return g;
}

test("local map offers one reversible job per cut at home and keeps the current bearing", () => {
  const g = seamGame(), f = factory(g);
  factory(g, -40, 0);
  g.mission.pin = "crystal";
  assert.equal(G.Chart.workOrders(g).length, 0);
  cut(g, [{ x: 0, y: 130 }, { x: 0, y: 0 }]);
  const list = G.Chart.workOrders(g);
  assert.equal(list.length, 1);
  assert.equal(list[0].order.factory, f);
  assert.ok(G.Jobs.assign(g, f, list[0].order.id));
  const queued = G.Chart.workOrders(g);
  assert.equal(queued.length, 1);
  assert.ok(queued[0].disabled);
  assert.equal(queued[0].order, undefined);
  assert.equal(g.mission.pin, "crystal");
  assert.ok(G.Jobs.assign(g, f, null));
  assert.equal(G.Chart.workOrders(g)[0].order.id, list[0].order.id);
});

test("a paying face becomes a finite job that follows the cut and pays only for rock removed", () => {
  const g = seamGame(), f = factory(g);
  assert.equal(G.Jobs.describe(g, f).title, "Assembling a bot");
  const offer = G.Jobs.describe(g, f).available;
  assert.equal(offer.length, 1);
  assert.ok(offer[0].id && offer[0].name && /u .*load/.test(offer[0].detail));
  const before = bank(g);
  assert.equal(G.Jobs.assign(g, f, "nonsense"), false);
  assert.equal(G.Jobs.assign(g, f, offer[0].id), true);
  assert.equal(G.Jobs.assign(g, f, offer[0].id), false);
  const w = g.world, carve = w.carve;
  let mined = 0, carried = 0, trips = 0;
  w.carve = function (...args) {
    assert.deepEqual(args.slice(4), [false, true], "helpers never use the drill");
    const got = carve.apply(this, args);
    mined += total({ m: got.minerals, c: got.crystals, k: got.catalyst }) * g.stats.yield;
    return got;
  };
  let bankWas = 0;
  run(g, 120, idle(g, f), () => {
    const b = f.bots[0];
    if (!b) return;
    assert.ok(w.densityAt(b.x, b.y) <= T + 0.02, "the bot flew through rock");
    assert.ok(total(b.carry) <= f.botStats.botCapacity + 1e-3);
    carried = Math.max(carried, total(b.carry));
    if (gain(g, before) > bankWas + 0.01) trips++;
    bankWas = gain(g, before);
  });
  assert.ok(trips > 1 && trips <= 4, trips + " trips");
  assert.ok(carried > 10);
  near(gain(g, before), mined, 1e-3);
  assert.ok(gain(g, before) <= 4 * f.botStats.botCapacity + 0.01, "one assignment is bounded");
  const d = G.Jobs.describe(g, f);
  assert.match(d.detail, /Last delivery .*◈.*loads/);
  near(d.last.m + d.last.c + d.last.k, mined, 1e-3);
  // It waits for a new decision. Nothing accrues while the pilot is away.
  const after = bank(g), removed = w.removedTotal;
  run(g, 30);
  assert.deepEqual(bank(g), after);
  assert.equal(w.removedTotal, removed);
});

test("a seam runs out, stops being offered and says why", () => {
  const g = seamGame(), f = factory(g);
  for (let n = 0; n < 40; n++) {
    const [job] = G.Jobs.describe(g, f).available;
    if (!job) break;
    assert.ok(G.Jobs.assign(g, f, job.id));
    run(g, 120, idle(g, f));
  }
  const d = G.Jobs.describe(g, f);
  assert.deepEqual(d.available, []);
  assert.match(d.detail, /Seam worked out|Assignment finished/);
  // Nothing but the logged face was touched.
  cells(g.world, 0, 200, 600, 600, id => assert.equal(g.world.density[id], 1));
});

test("range, dock access and bays limit assignments, and paid upgrades open them", () => {
  const g = slab(), w = g.world;
  vein(w, 460, -30, 500, 30);
  cut(g, [{ x: 440, y: 0 }]);
  mine(g, 3, 0);
  const f = factory(g);
  let d = G.Jobs.describe(g, f);
  assert.deepEqual(d.available, []);
  assert.match(d.detail, /beyond Bot Travel Range/);
  const id = g.mission.workings.list[0].id;
  assert.equal(G.Jobs.assign(g, f, id), false);
  f.levels.botRange = 1;
  f.recompute(1);
  assert.equal(G.Jobs.describe(g, f).available.length, 1);
  // A restored charger is powered ground too.
  f.levels.botRange = 0;
  f.recompute(1);
  g.structures.push(new G.Structure(440, 0, "beaconTower"));
  assert.equal(G.Jobs.describe(g, f).available.length, 1);

  const walled = factory(g, 0, -120);
  d = G.Jobs.describe(g, walled);
  assert.deepEqual(d.available, []);
  assert.match(d.detail, /Cut an open path/);

  // A second face, but one bay, then two.
  vein(w, 200, 60, 240, 130);
  g.player.x = g.player.y = 0;
  G.Route.reset(g);
  cut(g, [{ x: 220, y: 0 }]);
  mine(g, 4, Math.PI / 2);
  const jobs = G.Jobs.describe(g, f).available;
  assert.equal(jobs.length, 2);
  run(g, 7);
  assert.ok(G.Jobs.assign(g, f, jobs[0].id));
  assert.equal(G.Jobs.assign(g, f, jobs[1].id), false);
  assert.deepEqual(G.Jobs.describe(g, f).available, []);
  f.levels.botBay = 1;
  f.recompute(1);
  assert.ok(G.Jobs.assign(g, f, jobs[1].id));
  assert.match(G.Jobs.describe(g, f).title, /2 of 2 bots/);
  run(g, 200, idle(g, f));
  assert.equal(f.bots.length, 2);
});

test("bigger hoppers bring home more on each trip", () => {
  const haul = level => {
    const g = seamGame(), f = factory(g);
    f.levels.botCapacity = level;
    f.recompute(1);
    const from = bank(g);
    G.Jobs.assign(g, f, G.Jobs.describe(g, f).available[0].id);
    run(g, 60, () => gain(g, from) > 1);
    return gain(g, from);
  };
  const stock = haul(0), fitted = haul(2);
  assert.ok(stock > 14 && stock <= 16.001 && fitted > stock * 1.8, stock + " " + fitted);
});

test("starter, crystal, reflected, sealed and rescue rock is never cut", () => {
  const protectors = {
    starter: (w, id) => w.starter.cells.add(id),
    crystal: (w, id) => w.crystalCells.add(id),
    reflected: (w, id) => (w.reflectCells ??= new Set()).add(id),
    glass: (w, id) => { w.obsidian[id] = 1; },
  };
  for (const [name, protect] of Object.entries(protectors)) {
    // Fully protected: never becomes a job.
    let g = seamGame(), f = factory(g);
    cells(g.world, 180, 60, 340, 200, id => protect(g.world, id));
    assert.deepEqual(G.Jobs.describe(g, f).available, [], name);
    // Half protected: the free half can be worked, the rest is untouched.
    g = seamGame();
    f = factory(g);
    const w = g.world, kept = new Map();
    cells(w, 225, 134, 340, 200, id => {
      protect(w, id);
      kept.set(id, w.density[id]);
    });
    const [job] = G.Jobs.describe(g, f).available;
    assert.ok(job, name);
    G.Jobs.assign(g, f, job.id);
    run(g, 120, idle(g, f));
    for (const [id, density] of kept) assert.equal(w.density[id], density, name);
  }
  const g = seamGame(), f = factory(g);
  g.wrecks = [Object.assign(new G.Wreck(270, 130, 0), { id: "x" })];
  assert.deepEqual(G.Jobs.describe(g, f).available, []);
  g.wrecks = [];
  g.mission.bot = { x: 270, y: 130 };
  assert.deepEqual(G.Jobs.describe(g, f).available, []);
});

test("rock sealed after dispatch sends the bot home with a reason and no payment", () => {
  const g = seamGame(), f = factory(g);
  run(g, 7);
  G.Jobs.assign(g, f, G.Jobs.describe(g, f).available[0].id);
  cells(g.world, 200, 60, 340, 200, id => { if (g.world.density[id] > T) g.world.obsidian[id] = 1; });
  const before = bank(g), removed = g.world.removedTotal;
  run(g, 60, idle(g, f));
  assert.deepEqual(bank(g), before);
  assert.equal(g.world.removedTotal, removed);
  const d = G.Jobs.describe(g, f);
  assert.equal(d.title, "Blocked");
  assert.match(d.detail, /Glass or protected rock.*u /);

  // An unexpected wall across the known tunnel is reported as well.
  const h = seamGame(), e = factory(h);
  run(h, 7);
  G.Jobs.assign(h, e, G.Jobs.describe(h, e).available[0].id);
  cells(h.world, 90, 90, 110, 170, id => { h.world.density[id] = 1; });
  run(h, 60, idle(h, e));
  assert.match(G.Jobs.describe(h, e).detail, /Route blocked/);
});

test("recall brings back the current load once, and cancels an unbuilt bot at once", () => {
  const g = seamGame(), f = factory(g);
  assert.equal(G.Jobs.assign(g, f, null), false);
  const id = G.Jobs.describe(g, f).available[0].id;
  G.Jobs.assign(g, f, id);
  assert.equal(G.Jobs.assign(g, f, null), true);
  assert.equal(G.Jobs.describe(g, f).active, false);
  run(g, 7);
  G.Jobs.assign(g, f, id);
  run(g, 60, () => total(f.bots[0].carry) > 2);
  const load = total(f.bots[0].carry), before = bank(g);
  assert.ok(G.Jobs.assign(g, f, null));
  run(g, 60, idle(g, f));
  near(gain(g, before), load);
  assert.match(G.Jobs.describe(g, f).detail, /Recalled/);
  assert.equal(f.bots.length, 1);
});

test("an idle bot with ore from an older save banks it and never goes mining alone", () => {
  const g = seamGame(), f = factory(g), before = bank(g), removed = g.world.removedTotal;
  const bot = new G.Bot(f.x, f.y, f, 1);
  bot.carry = { m: 9, c: 1, k: 0 };
  f.bots.push(bot);
  G.Jobs.restore(g, f, undefined);
  run(g, 20);
  near(gain(g, before), 10);
  assert.equal(g.world.removedTotal, removed);
});

// Mirror Save and loadFrom for the pieces a Factory owns.
function reload(g) {
  const raw = JSON.parse(JSON.stringify({
    mission: g.mission, econ: g.state,
    factories: g.factories.map(f => ({ x: f.x, y: f.y, seed: f.seed, bots: f.bots.length, levels: f.levels,
      carry: f.bots.map(b => b.carry), jobs: G.Jobs.save(f) })),
  }));
  const n = slab(g.world.seed);
  Object.assign(n.state, raw.econ);
  n.mission = raw.mission;
  n.world.density.set(g.world.density.map(v => Math.round(v * 255) / 255));
  for (const grid of ["vein", "richness", "crystal", "special", "obsidian"]) n.world[grid].set(g.world[grid]);
  for (const r of raw.factories) {
    const f = new G.Factory(r.x, r.y, r.seed);
    Object.assign(f.levels, r.levels);
    f.recompute(1);
    for (let i = 0; i < r.bots; i++) {
      const b = new G.Bot(f.x, f.y, f, r.seed + i);
      b.carry = r.carry[i];
      f.bots.push(b);
    }
    n.factories.push(f);
  }
  n.factories.forEach((f, i) => G.Jobs.restore(n, f, raw.factories[i].jobs));
  return n;
}

test("reloading at any moment resumes the same job without another bot or payment", () => {
  let g = seamGame();
  factory(g);
  const start = bank(g);
  assert.ok(G.Jobs.assign(g, g.factories[0], G.Jobs.describe(g, g.factories[0]).available[0].id));
  const straight = reload(g), f0 = straight.factories[0];
  run(straight, 120, idle(straight, f0));
  let phases = new Set();
  for (let n = 0; n < 40 && G.Jobs.describe(g, g.factories[0]).active; n++) {
    run(g, 1.3);
    const f = g.factories[0], was = { bank: bank(g), at: f.bots.map(b => [b.x, b.y]), d: G.Jobs.describe(g, f) };
    phases.add(was.d.bots[0].state);
    g = reload(g);
    const r = g.factories[0];
    assert.deepEqual(bank(g), was.bank);
    if (was.d.active) assert.deepEqual(r.bots.map(b => [b.x, b.y]), was.at);
    assert.deepEqual(G.Jobs.describe(g, r), was.d);
  }
  assert.ok(["outbound", "cutting", "returning"].every(p => phases.has(p)), [...phases].join());
  assert.equal(g.factories[0].bots.length, 1);
  assert.equal(G.Jobs.describe(g, g.factories[0]).last.loads, G.Jobs.describe(straight, f0).last.loads);
  // Reloading may change rounding and pacing, never the bounded result.
  assert.ok(gain(g, start) <= 4 * 16 + 0.01 && gain(g, start) > 0.7 * gain(straight, start));
});

test("damaged or duplicated job data is dropped, keeping the bot and its ore", () => {
  const g = seamGame(), f = factory(g);
  run(g, 7);
  const id = G.Jobs.describe(g, f).available[0].id;
  G.Jobs.assign(g, f, id);
  run(g, 60, () => total(f.bots[0].carry) > 2);
  const good = G.Jobs.save(f);
  assert.deepEqual(JSON.parse(JSON.stringify(good)), good);
  const damage = [
    j => { j.path = [{ x: NaN, y: 0 }]; }, j => { j.leg = 99; }, j => { j.phase = "pay"; }, j => { j.got.m = -1; },
    j => { j.at = { x: 900, y: 900 }; }, j => { j.path[0].x += 50; }, j => { j.path[1] = { x: 200, y: -300 }; },
    j => { delete j.crumbs; }, j => { j.trips = 9000; },
  ];
  for (const spoil of damage) {
    const data = JSON.parse(JSON.stringify(good));
    spoil(data.slots[0]);
    G.Jobs.restore(g, f, data);
    assert.equal(G.Jobs.describe(g, f).active, false, String(spoil));
    assert.equal(f.bots.length, 1);
  }
  for (const junk of [null, 7, "x", {}, { v: 1, slots: 3 }, { v: 1, slots: [3] }]) G.Jobs.restore(g, f, junk);
  G.Jobs.restore(g, f, good);
  const other = factory(g, 40, 0);
  G.Jobs.restore(g, other, good);
  assert.equal(G.Jobs.describe(g, f).active, true);
  assert.equal(G.Jobs.describe(g, other).active, false);
  // A broken log can't stop a load or offer a job.
  const n = reload(g);
  n.mission = { ...n.mission, workings: { next: 1, list: [{ id: "seam-0" }] } };
  assert.deepEqual(G.Jobs.describe(n, n.factories[0]).available, []);
});

test("a corner that twice stops cruise is opened into a straight lane", () => {
  const g = slab(), w = g.world, p = g.player;
  const drop = () => {
    p.cruise = 1;
    tick(g);
    p.cruise = 0;
    tick(g);
  };
  const lap = () => {
    cut(g, [{ x: 0, y: 260 }]);
    drop();
    cut(g, [{ x: 120, y: 260 }, { x: 0, y: 260 }, { x: 0, y: 0 }]);
  };
  const f = factory(g);
  lap();
  assert.deepEqual(G.Jobs.describe(g, f).available, []);
  lap();
  const jobs = G.Jobs.describe(g, f).available;
  assert.equal(jobs.length, 1);
  assert.match(jobs[0].name, /bend/);
  const { a, b } = g.mission.workings.list[0].lane;
  p.x = a.x;
  p.y = a.y;
  assert.equal(G.Route.direct(g, b, 0), false);
  assert.ok(G.Jobs.assign(g, f, jobs[0].id));
  const before = bank(g);
  run(g, 120, idle(g, f));
  assert.equal(G.Route.direct(g, b, 0), true);
  assert.deepEqual(bank(g), before, "bare rock pays nothing");
  assert.match(G.Jobs.describe(g, f).detail, /Bend opened/);
  assert.deepEqual(G.Jobs.describe(g, f).available, []);
});

test("mining-only corners, dead ends and glass corners are not offered", () => {
  const g = slab(), p = g.player, f = factory(g);
  for (let i = 0; i < 3; i++) {
    cut(g, [{ x: 0, y: 260 }]);
    p.cruise = 1;
    tick(g);
    p.cruise = 0;
    tick(g);
    cut(g, [{ x: 0, y: 0 }]);
  }
  assert.deepEqual(G.Jobs.describe(g, f).available, []);
  cells(g.world, 14, 180, 90, 246, id => { g.world.obsidian[id] = 1; });
  for (let i = 0; i < 3; i++) {
    cut(g, [{ x: 0, y: 260 }]);
    p.cruise = 1;
    tick(g);
    p.cruise = 0;
    tick(g);
    cut(g, [{ x: 120, y: 260 }, { x: 0, y: 260 }, { x: 0, y: 0 }]);
  }
  assert.deepEqual(G.Jobs.describe(g, f).available, []);
});

test("jobs finish on generated terrain after a real flight on several seeds", () => {
  let paid = 0;
  for (const seed of [42, 101, 1755]) {
    const g = new G.Game();
    g.cam = new G.Camera();
    g.input = new G.Input();
    g.iw = 240;
    g.ih = 490;
    g.startNew(seed);
    g.state.levels.cargo = 3;
    g.state.levels.laserPower = 3;
    g.recomputeStats();
    const f = factory(g, 40, 0), w = g.world, p = g.player;
    f.levels.botRange = 2;
    // Fly out on four bearings and back, with the ordinary controls.
    for (const bearing of [0.4, 2, 3.6, 5.2]) {
      for (const home of [false, true]) {
        for (let i = 0; i < 30 * 45; i++) {
          p.energy = g.stats.energyMax;
          const d = Math.hypot(p.x, p.y);
          if (home ? d < 60 : d > 430) break;
          const to = home ? (G.Route.home(g) || g.base) : { x: Math.cos(bearing) * 460, y: Math.sin(bearing) * 460 };
          Object.assign(g.input, { joyActive: true, joyMag: 1, joyDir: Math.atan2(to.y - p.y, to.x - p.x) });
          g.time += 1 / 30;
          p.update(1 / 30, g.input, g.stats, w, g);
          g.settleCargo();
          G.Route.record(g);
          G.Jobs.record(g);
        }
      }
    }
    const kept = [...w.starter.cells, ...w.crystalCells].map(id => [id, w.density[id]]);
    const glass = w.obsidian.reduce((n, o, id) => n + (o ? w.density[id] : 0), 0);
    for (let n = 0; n < 3; n++) {
      const [job] = G.Jobs.describe(g, f).available;
      if (!job) break;
      const before = bank(g);
      assert.ok(G.Jobs.assign(g, f, job.id));
      run(g, 200, idle(g, f));
      const d = G.Jobs.describe(g, f);
      near(gain(g, before), total(d.last), 1e-3);
      if (total(d.last) > 0) paid++;
      else assert.equal(d.last.state === "blocked" || d.last.kind === "bend", true);
    }
    for (const [id, density] of kept) assert.equal(w.density[id], density);
    near(w.obsidian.reduce((n, o, id) => n + (o ? w.density[id] : 0), 0), glass, 1e-3);
    console.log("seed " + seed, G.Jobs.describe(g, f).detail.replace(/\n/g, " | "));
  }
  assert.ok(paid >= 3, paid + " paying jobs");
});
