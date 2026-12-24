// Run from the repo root with node docs/research/outward-study.cjs (b34).
// A simulation in this Node process only. No browser, storage, or game-file writes.
"use strict";
const { G } = require("../../tests/helpers.cjs");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInThisContext } = require("node:vm");
const assert = require("node:assert/strict");

for (const name of ["toast", "updateHUD", "setBuildEnabled", "setPrompt"]) G.UI[name] = () => {};
G.Save.save = () => false;
const N = 100, TAU = Math.PI * 2;
const median = values => {
  const a = values.slice().sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return (a[m] + a[a.length - 1 - m]) / 2;
};

// Keep b34's terrain, boundary hardening, prices and wreck sampling. Change
// both ore placement and runtime depth. Fail loudly if the generator changes.
function useCentredWorld() {
  const source = readFileSync(join(__dirname, "../../js/world.js"), "utf8");
  const old = "const depth = 1 - edge;";
  assert.equal(source.split(old).length, 2, "Recheck the b34 generation assumption");
  runInThisContext(source.replace(old, "const depth = edge;"), { filename: "centred-world.js" });
  G.World.prototype.basePos = () => ({ x: 0, y: 0 });
  G.World.prototype.depthAt = function (x, y) { return Math.min(1, Math.hypot(x, y) / this.radius); };
}

function start(seed) {
  const game = new G.Game();
  game.cam = new G.Camera();
  game.input = new G.Input();
  game.iw = 240;
  game.ih = 519;
  game.startNew(seed);
  game.cam.snap(game.base.x, game.base.y, game.stats.influence, game.iw);
  return game;
}

function opening(game, hz) {
  const { x, y } = game.base, p = game.player, mark = game.starterTarget();
  p.angle = Math.atan2(mark.y - y, mark.x - x);
  Object.assign(game.input, { joyActive: true, joyMag: 1, joyDir: p.angle });
  let away = false, returning = false, low = p.energy;
  for (let frame = 0; frame < hz * 25; frame++) {
    if (game.firstTrip() === "home") returning = true;
    if (returning) game.input.joyDir = Math.atan2(y - p.y, x - p.x);
    game.simulate(1 / hz, false);
    low = Math.min(low, p.energy);
    if (!p.nearBase) away = true;
    if (away && p.nearBase) break;
  }
  assert.ok(away && returning && game.lastHaul && game.firstTrip() === "fit" && low > 0);
  return low;
}

// Start on an untouched grid with Laser Power I. Turn at the requested distance
// and aim back at BASE until the ship crosses its recharge radius or runs dry.
// A relay proxy uses the existing factory recharge code without a bot or a pad.
function probe(game, angle, target, relay, chamber = false) {
  const { x, y } = game.base, p = game.player;
  game.state.levels.laserPower = 1;
  if (chamber) {
    game.state.augments.plasmaDrill = true;
    const cx = x + Math.cos(angle) * target, cy = y + Math.sin(angle) * target;
    const { sealR, sealW } = game.world.cfg.obsidian;
    game.world.clearCircle(cx, cy, sealR);
    game.world.sealAnnulus(cx, cy, sealR, sealR + sealW);
  }
  game.recomputeStats();
  if (relay) game.factories = [{ x: x + Math.cos(angle) * 390, y: y + Math.sin(angle) * 390 }];
  Object.assign(game.input, { joyActive: true, joyMag: 1, joyDir: angle });
  p.angle = angle;
  let returning = false, low = p.energy;
  for (let i = 0; i < 60 * 60; i++) {
    const distance = Math.hypot(p.x - x, p.y - y);
    if (distance >= target) returning = true;
    if (returning && distance <= game.stats.baseRange) return { low, crystals: p.cargo.c };
    if (returning) game.input.joyDir = Math.atan2(y - p.y, x - p.x);
    p.update(1 / 60, game.input, game.stats, game.world, game);
    low = Math.min(low, p.energy);
    if (low <= 0) break;
  }
  return null;
}

function study(centred) {
  const report = { maps: N, noOpenWreck: 0, surveyBand: 0, anyWithin650: 0, wrongHeading: 0 };
  const nearest = [], charges = [], flights = {};
  for (let seed = 1; seed <= N; seed++) {
    const initial = start(seed);
    const { base, world, wrecks } = initial, mark = initial.starterTarget();
    // b35 now aims at the seam explicitly. Reproduce the b34 heading formula.
    if (Math.atan2(-base.y, -base.x) !== Math.atan2(mark.y - base.y, mark.x - base.x)) report.wrongHeading++;
    const dist = w => Math.hypot(w.x - base.x, w.y - base.y);
    const open = wrecks.filter(w => !w.sealed);
    if (!open.length) report.noOpenWreck++;
    if (open.some(w => dist(w) >= 350 && dist(w) <= 420)) report.surveyBand++;
    if (wrecks.some(w => dist(w) <= 650)) report.anyWithin650++;
    nearest.push(Math.min(...wrecks.map(dist)));
    const density = world.density.slice(), removed = world.removedTotal;
    function reset() {
      world.density.set(density);
      world.removedTotal = removed;
      const game = new G.Game();
      Object.assign(game, { base, world, wrecks, iw: 240, ih: 519,
        cam: new G.Camera(), input: new G.Input(), player: new G.Player(base.x, base.y) });
      game.player.energy = game.stats.energyMax;
      game.cam.snap(base.x, base.y, game.stats.influence, game.iw);
      return game;
    }
    for (const hz of [30, 60, 120]) charges.push(opening(reset(), hz));
    if (!centred) continue;
    // The sealed runs change masks as well as density, so restore all masks too.
    const masks = ["obsidian", "crystal", "vein", "special"].map(name => world[name].slice());
    const solid = world.solidTotal;
    for (const target of [420, 570, 650, 780, 910]) {
      for (const relay of target < 650 ? [false] : [false, true]) {
        for (const chamber of target === 650 ? [false, true] : [false]) {
          const trials = flights[target + (chamber ? "+seal" : "") + (relay ? "+relay" : "")] ||= [];
          for (let i = 0; i < 4; i++) {
            trials.push(probe(reset(), i * TAU / 4, target, relay, chamber));
            if (chamber) {
              [world.obsidian, world.crystal, world.vein, world.special].forEach((m, j) => m.set(masks[j]));
              world.solidTotal = solid;
            }
          }
        }
      }
    }
  }
  console.log(centred ? "Centred" : "Rim", { ...report, nearestMedian: median(nearest),
    funded: charges.length, lowestCharge: Math.min(...charges) });
  for (const [test, trials] of Object.entries(flights)) {
    const ok = trials.filter(Boolean), low = ok.map(x => x.low);
    console.log(test, { attempts: trials.length, returns: ok.length,
      minimum: ok.length ? Math.min(...low) : null, medianLow: ok.length ? median(low) : null,
      eightCrystals: ok.filter(x => x.crystals >= 8).length,
      mostCrystals: ok.length ? Math.max(...ok.map(x => x.crystals)) : null });
  }
}
study(false);
useCentredWorld();
study(true);
