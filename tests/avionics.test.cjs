const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
global.location = { search: "" };
const { G } = require("./helpers.cjs");
require("../js/avionics.js");
for (const key of ["toast", "setBuildEnabled", "setPrompt", "updateHUD"]) G.UI[key] = () => {};
G.DEV.reducedMotion = false;

// Records what reaches the canvas, with the ink used for each mark.
function recorder() {
  const log = [];
  const stack = [];
  const ctx = { log, depth: () => stack.length, strokeStyle: "", fillStyle: "", globalAlpha: 1,
    save() { stack.push([this.strokeStyle, this.fillStyle, this.globalAlpha]); },
    restore() {
      assert.ok(stack.length, "restore without save");
      [this.strokeStyle, this.fillStyle, this.globalAlpha] = stack.pop();
    } };
  for (const name of ["beginPath", "closePath", "moveTo", "lineTo", "arc", "rect", "clip", "stroke", "fillRect",
    "fillText", "translate", "rotate", "scale"]) {
    ctx[name] = function (...args) {
      for (const n of args) if (typeof n === "number") assert.ok(Number.isFinite(n), name + " " + args);
      assert.ok(this.globalAlpha >= 0 && this.globalAlpha <= 1);
      const ink = name === "stroke" ? this.strokeStyle : name.startsWith("fill") ? this.fillStyle : "";
      log.push([name, ...args, ink, this.globalAlpha].join(" "));
    };
  }
  return ctx; // no pixel or layout reads exist here, so any attempt throws
}

function start(iw = 480, ih = 320) {
  const game = new G.Game();
  game.cam = new G.Camera();
  game.input = new G.Input();
  game.iw = iw;
  game.ih = ih;
  game.startNew(42);
  aim(game);
  return game;
}
function aim(game) {
  game.cam.snap(game.player.x, game.player.y, 1, game.iw, game.ih);
}
function frame(game, dt = 0) {
  game.time += dt;
  const ctx = recorder();
  G.Avionics.draw(game, ctx, game.iw, game.ih);
  assert.equal(ctx.depth(), 0);
  return ctx.log;
}
const count = (log, name, ink = "") => log.filter(s => s.startsWith(name + " ") && s.includes(ink)).length;
const teal = "#79e7ce";

function away(game, x = 900, y = 0) {
  Object.assign(game.player, { x, y, nearBase: false, rechargeSource: null, angle: 0 });
  aim(game);
}

test("only the central campaign gets the symbology", () => {
  const game = start();
  game.mission = null;
  assert.deepEqual(frame(game), []);
  G.Avionics.update(game);
});

test("a settled view draws the same frame at any later time and never changes the game", () => {
  for (const [w, h] of [[480, 320], [200, 433]]) {
    const game = start(w, h);
    game.shipyard = new G.Shipyard(-64, 0);
    game.factories.push(new G.Factory(120, 70, 1));
    game.mission.rescued = true;
    frame(game);
    const before = JSON.stringify([game.player, game.mission, game.state]);
    const still = frame(game, 3);
    assert.ok(still.length > 20);
    assert.deepEqual(frame(game, 7.31), still);
    assert.equal(JSON.stringify([game.player, game.mission, game.state]), before);
    if (w < 300) assert.equal(count(still, "fillText"), 0);
  }
});

test("a new yard, factory or berth draws itself once, while a loaded one is already finished", () => {
  for (const build of [
    g => { g.shipyard = new G.Shipyard(-130, 20); },
    g => { g.factories.push(new G.Factory(130, -20, 1)); },
    g => { g.mission.rescued = true; },
    g => { g.mission.outposts = [{ id: "a", x: 90, y: -70 }, { id: "b", x: -90, y: 80 }]; },
  ]) {
    const loaded = start();
    build(loaded);
    const done = frame(loaded);
    const game = start(), empty = frame(game);
    assert.ok(done.length > empty.length);
    build(game);
    assert.notDeepEqual(frame(game, .2), done);
    assert.notDeepEqual(frame(game, .2), done);
    assert.deepEqual(frame(game, 2), done);
  }
});

test("a purchase waits for its panel to close, and reduced motion shows the result at once", t => {
  t.after(() => { G.UI.open = false; G.DEV.reducedMotion = false; });
  const game = start(), empty = frame(game);
  G.UI.open = true;
  game.shipyard = new G.Shipyard(-130, 20);
  assert.deepEqual(frame(game, 5), empty);
  G.UI.open = false;
  assert.notDeepEqual(frame(game, .2), empty);
  G.DEV.reducedMotion = true;
  const quiet = frame(game, .05);
  assert.deepEqual(frame(game, 4), quiet);
});

test("brackets wait for contact and a clear salvage line, so nothing hidden is revealed", () => {
  const game = start(), m = game.mission;
  away(game, m.bot.x + 60, m.bot.y);
  frame(game);
  assert.equal(count(frame(game, 1), "stroke", teal), 0);
  m.heard = true;
  frame(game, 1);
  assert.equal(count(frame(game, 1), "stroke", teal), 1);

  // Expedition already frames a new caller and a tracked target.
  game.acquired = { source: m.bot, at: game.time };
  assert.equal(count(frame(game, 1), "stroke", teal), 0);
  game.acquired = null;
  m.pin = "rescue";
  frame(game, 1);
  assert.equal(count(frame(game, 1), "stroke", teal), 0);
  m.pin = null;

  const wreck = game.wrecks[0];
  away(game, wreck.x + 30, wreck.y);
  frame(game, 1);
  assert.equal(count(frame(game, 1), "stroke", G.CFG.COL.crystal), 0);
  game.world.obsidian.fill(0);
  game.world.clearCircle(wreck.x, wreck.y, 20);
  frame(game, 1);
  assert.equal(count(frame(game, 1), "stroke", G.CFG.COL.crystal), 1);
  wreck.salvaged = true;
  assert.equal(count(frame(game, .01), "stroke", G.CFG.COL.crystal), 0);
});

test("the slip mark appears only when travel leaves the nose at a normal flying speed", () => {
  const game = start(), p = game.player;
  away(game);
  p.vx = 46;
  assert.equal(count(frame(game, 1), "fillRect", teal), 0);
  p.angle = .8;
  assert.ok(count(frame(game, 1), "fillRect", teal) === 4);
  p.vx = 5;
  assert.equal(count(frame(game, 1), "fillRect", teal), 0);
});

test("cruise rails follow the drive, hold still at speed and clear after it cuts out", () => {
  const game = start(), p = game.player;
  away(game);
  const rails = log => count(log, "fillRect", teal);
  assert.equal(rails(frame(game, 1)), 0);
  p.cruise = .5;
  assert.equal(rails(frame(game, .1)), 10);
  p.cruise = 1;
  frame(game, .1);
  const locked = frame(game, 2);
  assert.equal(rails(locked), 12);
  assert.deepEqual(frame(game, 3), locked);
  p.cruise = 0;
  assert.equal(rails(frame(game, .05)), 10);
  assert.equal(rails(frame(game, 1)), 0);
});

test("the home mark meets the charge exactly when the written warning does", () => {
  const game = start(), p = game.player;
  // An open shaft from home, so the direct estimate is valid.
  for (let x = 0; x < 700; x += 8) game.world.clearCircle(x, 0, 20);
  game.world.obsidian.fill(0);
  away(game, 640);
  const warm = "#ff986e";
  assert.equal(count(frame(game, 1), "fillRect", warm), 0);
  game.state.levels.homeNav = 1;
  p.maxEnergy = game.stats.energyMax;
  const { seconds, blocked } = G.UI.homeEstimate(game);
  assert.equal(blocked, false);
  const limit = seconds * G.CFG.player.energyMove * 1.3;
  for (const energy of [limit + .1, limit - .1]) {
    p.energy = energy;
    const danger = G.UI.homeEstimate(game).danger;
    assert.equal(count(frame(game, 1), "fillRect", warm) > 0, danger);
  }
});

test("each live beam and the hull are cut out of the drawing area", () => {
  const game = start();
  assert.equal(count(frame(game), "clip"), 1);
  const beam = { x1: 6, y1: 0, x2: 70, y2: 0 };
  game.player.beams = [beam, { ...beam, x1: 70, x2: 20, y2: 40, reflected: true }];
  assert.equal(count(frame(game), "clip"), 3);
});

test("a new instruction is acknowledged once, but a falling count is not", t => {
  const game = start(), played = [];
  const objective = { textContent: "Mine ◆ · 18 more", animate: () => played.push(1) };
  G.UI.el = { objective };
  t.after(() => { delete G.UI.el; G.DEV.reducedMotion = false; });
  const say = text => { objective.textContent = text; G.Avionics.update(game); };
  say("Mine ◆ · 18 more");
  say("Mine ◆ · 9.5 more");
  assert.equal(played.length, 0);
  say("Return to BASE");
  say("Return to BASE");
  assert.equal(played.length, 1);
  G.DEV.reducedMotion = true;
  say("Shipyard");
  assert.equal(played.length, 1);
});

test("the stylesheet is scoped to this campaign and leaves layout and hit areas alone", () => {
  const css = fs.readFileSync(path.join(__dirname, "../styles.css"), "utf8").split("/* b41 avionics */")[1].replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal(css.split("{").length, css.split("}").length);
  for (const [, selector] of css.matchAll(/([^{};]+)\{/g)) {
    const s = selector.trim();
    if (!/^(@|from$|to$|[\d%, ]+$)/.test(s)) assert.ok(s.startsWith("body:has(#btn-map) "), s);
  }
  assert.doesNotMatch(css, /[{;]\s*(display|position|inset|top|right|bottom|left|width|height|min-|max-width:|max-height:|padding|margin|font-size|pointer-events)[\w-]*\s*:/);
  assert.doesNotMatch(css, /infinite/);
});
