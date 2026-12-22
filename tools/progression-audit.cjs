// Run with node tools/progression-audit.cjs. Uses isolated worlds, no save storage.
// Direct, full-thrust steering gives comparable routes, not player completion times.
"use strict";
global.location = { search: "" };
const { G } = require("../tests/helpers.cjs");
for (const key of ["toast", "updateHUD", "setBuildEnabled", "setPrompt"]) G.UI[key] = () => {};
const dt = 1 / 60;
const seeds = [42, 73, 18, 1, 2, 3, 4, 5, 101, 1755];

function fresh(seed) {
  const g = new G.Game();
  g.cam = new G.Camera();
  g.input = new G.Input();
  g.startNew(seed);
  return g;
}

function opening(seed, cargo) {
  const g = fresh(seed), p = g.player, s = g.state;
  const radius = () => Math.hypot(p.x, p.y);
  const step = () => g.simulate(dt, false);
  function fly(target, done, allowEmpty = false) {
    for (let i = 0; i < 2400; i++) {
      if (done()) return;
      if (!p.energy) {
        if (allowEmpty) return;
        throw new Error("Empty before rescue on seed " + seed);
      }
      Object.assign(g.input, { joyActive: true, joyMag: 1, joyDir: Math.atan2(target.y - p.y, target.x - p.x) });
      step();
    }
    throw new Error("Missed target on seed " + seed);
  }
  function dock() {
    fly(g.base, () => radius() < 13);
    g.input.reset();
    for (let i = 0; i < 420; i++) step();
  }
  function mine() {
    const t = g.world.crystalTarget();
    fly({ x: 1.45 * t.x, y: 1.45 * t.y }, () => p.cargoRoom() < 1 || radius() >= 521);
    dock();
  }
  const target = G.CFG.cost.laserPower.minerals + (cargo ? G.CFG.cost.cargo.minerals : 0);
  fly(g.starterTarget(), () => p.cargo.m >= target);
  dock();
  if (!g.buyUpgrade("laserPower") || (cargo && !g.buyUpgrade("cargo"))) throw Error("Starter purchase failed");
  mine();
  const result = { bank: Math.floor(s.minerals), crystals: Math.floor(s.crystals), trips: 1 };
  if (!g.buyUpgrade("shipyard")) throw Error("Shipyard unaffordable");
  if (!g.buyAugment("plasmaDrill")) {
    mine();
    result.trips++;
    if (!g.buyAugment("plasmaDrill")) throw Error("Drill unaffordable");
  }
  result.spare = Math.floor(s.minerals);
  function rescue() {
    fly(g.world.sites.rescue, () => g.mission.linked, true);
    fly(g.base, () => radius() <= g.stats.baseRange, true);
    return p.energy ? Math.round(p.energy) : "empty at " + Math.round(radius()) + "u";
  }
  return { g, result, rescue };
}

console.log("Bank at first crystal return, trips until drill, and remaining charge entering the home ring.");
console.table(seeds.map(seed => {
  const standard = opening(seed, false), expanded = opening(seed, true);
  const row = { seed, ...standard.result, biggerBank: expanded.result.bank,
    biggerCrystals: expanded.result.crystals, biggerTrips: expanded.result.trips, charge: standard.rescue() };
  if (standard.g.mission.linked) {
    // Enter the ring with 04 and collect any remaining cargo.
    standard.g.input.reset();
    for (let i = 0; i < 180; i++) standard.g.simulate(dt, false);
    row.afterRescue = Math.floor(standard.g.state.minerals);
  }
  const scanner = opening(seed, false);
  row.scannerCharge = scanner.g.buyAugment("veinScanner") ? scanner.rescue() : "unaffordable";
  return row;
}));

// Same terrain, pad, factory RNG and simulation time. Compare production
// without charging either fixture for the test configuration.
function factory(seed, level) {
  const g = fresh(seed);
  const f = new G.Factory(64, 0, 555);
  g.world.clearCircle(f.x, f.y, 22);
  f.levels.botPower = level;
  let last = 0;
  for (let i = 0; i < 600 * 60; i++) {
    const before = g.state.minerals;
    f.update(dt, g);
    if (before !== g.state.minerals) last = Math.round((i + 1) * dt);
  }
  const { minerals, crystals, catalyst } = g.state;
  return { minerals, crystals, catalyst, last, rock: Buffer.from(g.world.density.buffer) };
}
console.log("Ten active minutes per factory. Last mineral delivery in seconds.");
console.table([42, 101, 1755].map(seed => {
  const base = factory(seed, 0), max = factory(seed, 5);
  const sameBank = ["minerals", "crystals", "catalyst"].every(key => base[key] === max[key]);
  return { seed, stock: Math.floor(base.minerals), drillsV: Math.floor(max.minerals),
    last: base.last, sameBank, sameRock: base.rock.equals(max.rock) };
}));
