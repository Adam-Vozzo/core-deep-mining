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
  if (!g.buyDrillProject()) {
    mine();
    result.trips++;
    if (!g.buyDrillProject()) throw Error("Drill unaffordable");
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
  if (row.scannerCharge !== "unaffordable") {
    const stored = opening(seed, false);
    if (!stored.g.buyAugment("veinScanner") || !stored.g.setEquipment("veinScanner", 0)) throw Error("Refit failed");
    row.storedCharge = stored.rescue();
    if (row.storedCharge !== row.charge) throw Error("Stored scanner changed the return on " + seed);
  }
  return row;
}));

console.log("First suggested job after rescue, including assembly and the return leg.");
console.table([42, 101, 1755].map(seed => {
  const { g, rescue } = opening(seed, false);
  rescue();
  g.input.reset();
  for (let i = 0; i < 180; i++) g.simulate(dt, false);
  if (!g.mission.rescued || !g.buyUpgrade("factory")) throw Error("Factory unavailable on " + seed);
  const f = g.factories[0], options = G.Jobs.describe(g, f);
  const job = options.available[0];
  if (!job) return { seed, reason: options.detail };
  if (!G.Jobs.assign(g, f, job.id)) throw Error("Could not assign " + job.id);
  const before = g.state.minerals;
  for (let s = 1; s <= 180; s++) {
    for (let frame = 0; frame < 60; frame++) g.simulate(dt, false);
    const status = G.Jobs.describe(g, f);
    if (status.active) continue;
    const receipt = status.last;
    if (Math.abs(g.state.minerals - before - receipt.m) > .001) throw Error("Receipt mismatch on " + seed);
    return { seed, job: job.name, seconds: s, loads: receipt.loads, minerals: Math.round(receipt.m), reason: receipt.note };
  }
  throw Error("Job did not finish within 180 seconds on " + seed);
}));
