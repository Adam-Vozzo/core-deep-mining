const { test } = require("node:test");
const assert = require("node:assert/strict");
global.location = { search: "" };
const { G } = require("./helpers.cjs");

function basin(seed) {
  const world = new G.World(seed, 35);
  world.placeStarterSeam();
  return world;
}

test("the central start and its geology are deterministic and independent from the rim", () => {
  const w = basin(42), other = basin(42), old = new G.World(42);
  assert.deepEqual(w.basePos(), { x: 0, y: 0 });
  assert.equal(w.depthAt(0, 0), 0);
  assert.equal(w.depthAt(-w.radius, 0), 1);
  assert.equal(w.radius, 4000);
  assert.equal(w.depthAt(1300, 0), 0.5);
  assert.equal(old.radius, 2600);
  assert.ok(w.radius ** 2 > 2 * old.radius ** 2);
  assert.equal(w.generator, 35);
  assert.equal(w.starter.x, 0);
  assert.ok(w.starter.y > 250 && w.starter.y < 280);
  assert.deepEqual(w.sites, other.sites);
  assert.deepEqual(w.density, other.density);
  assert.deepEqual(w.crystalTarget(), other.crystalTarget());
  assert.equal(old.generator, 31);
  old.placeStarterSeam();
  assert.equal(old.generator, 32);
  assert.equal(old.depthAt(0, 0), 1);
  assert.equal(old.basePos().y, -2236);
  assert.equal(old.sites, undefined);
  assert.equal(old.crystalTarget(), null);

  const regions = new Set();
  for (let n = 0; n < 72; n++) {
    const a = G.util.TAU * n / 72;
    for (let r = 0; r < w.radius; r += 100) regions.add(w.regionAt(Math.cos(a) * r, Math.sin(a) * r));
  }
  assert.deepEqual(regions, new Set(["Core Basin", "Freight Tunnels", "Crystal Galleries", "Thermal Fault", "Outer Workings"]));

  const belt = new Set();
  let crossings = 0;
  for (let n = 0; n < 72; n++) {
    const a = G.util.TAU * n / 72, flight = new Set();
    for (let r = old.radius; r <= w.radius; r += 50) {
      const here = w.regionAt(Math.cos(a) * r, Math.sin(a) * r);
      flight.add(here);
      belt.add(here);
    }
    if (flight.size > 1) crossings++;
  }
  assert.ok(crossings > 60, "most bearings should enter another formation past the old rim");
  assert.deepEqual(belt, new Set(["Freight Tunnels", "Crystal Galleries", "Thermal Fault", "Outer Workings"]));
});

test("the empty approach pocket and crystal fork are open to starter equipment, but 04 is sealed on all sides", () => {
  const sides = new Set();
  for (const seed of [1, 2, 42, 225]) {
    const w = basin(seed);
    const { pocket, crystal, rescue } = w.sites;
    const range = p => Math.hypot(p.x, p.y);
    sides.add(Math.sign(pocket.x));
    assert.ok(pocket.x * crystal.x < 0);
    assert.ok(range(pocket) >= 350 && range(pocket) <= 420);
    assert.ok(range(crystal) >= 375 && range(crystal) <= 455);
    assert.ok(range(rescue) >= 570 && range(rescue) <= 650);
    const fromLine = Math.abs(pocket.x * rescue.y - pocket.y * rescue.x) / range(rescue);
    assert.ok(fromLine < 48);
    assert.ok(Math.hypot(rescue.x - pocket.x, rescue.y - pocket.y) < G.CFG.expedition.radioRange);
    for (const p of [w.starter, pocket, crystal]) {
      assert.equal(w.firstObsidian(0, 0, p.x, p.y, G.CFG.player.radius0), null);
    }
    assert.equal(w.regionAt(crystal.x, crystal.y), "Crystal Galleries");
    assert.equal(w.densityAt(pocket.x, pocket.y), 0);
    assert.equal(w.densityAt(rescue.x, rescue.y), 0);
    for (let i = 0; i < 360; i++) {
      const a = i * Math.PI / 180;
      assert.ok(w.obsidianBetween(rescue.x, rescue.y, rescue.x + 75 * Math.cos(a), rescue.y + 75 * Math.sin(a)));
    }
  }
  assert.equal(sides.size, 2);
});

test("the crystal signal follows finite, pilot-only deposits", () => {
  const w = basin(7), first = w.crystalTarget();
  assert.ok(w.densityAt(first.x, first.y) > w.cfg.threshold);
  const { x, y } = w.sites.crystal;
  w.carve(x, y, 165, 20, false, true);
  assert.deepEqual(w.crystalTarget(), first);
  assert.ok(w.densityAt(first.x, first.y) > w.cfg.threshold);
  const haul = w.carve(first.x, first.y, 24, 5, false);
  assert.ok(haul.minerals > 0 && haul.crystals > 0);
  assert.notDeepEqual(w.crystalTarget(), first);
  w.carve(x, y, 165, 20, false);
  assert.equal(w.crystalTarget(), null);
});
