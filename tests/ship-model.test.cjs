// Check the hardware inventory independently of the selected dock system.
// Selecting, discovering, or simply having enough money never fits anything.
const { test } = require("node:test");
const assert = require("node:assert/strict");
global.location = { search: "" };
const { G } = require("./helpers.cjs");
require("../js/ship-model.js");
const { Economy: E, ShipModel: model } = G;
const permanent = E.UPGRADES.ship.filter(d => d.max === 1);
const gear = E.AUGMENTS.filter(d => E.augmentMax(d) === 1);
const ids = [...permanent, ...gear].map(d => d.id);
const fitted = html => [...new Set(Array.from(html.matchAll(/data-fitting="(\w+)"/g), m => m[1]))].sort();
function full() {
  const s = E.defaultState();
  for (const d of permanent) s.levels[d.id] = 1;
  for (const d of gear) s.augments[d.id] = true;
  return s;
}

test("each one-off purchase installs its own hardware, alone and in combination", () => {
  const state = E.defaultState();
  for (const id of E.SPECIAL_AUGMENTS) state.unlocked[id] = true;
  assert.deepEqual(fitted(model.draw({ state }, "drive", "cruiseDrive")), []);
  for (const id of ids) {
    const slot = E.augmentDef(id) ? state.augments : state.levels;
    assert.equal(model.anchor(state, id), null);
    slot[id] = 1;
    const html = model.draw({ state }, "drive", id);
    assert.deepEqual(fitted(html), [id]);
    assert.match(html, /class="inspected"/);
    const anchor = model.anchor(state, id);
    assert.ok(anchor.length === 2 && anchor.every(x => x > 0 && x < 360), id);
    slot[id] = 0;
  }
  assert.deepEqual(fitted(model.draw({ state: full() }, "cargo")), ids.slice().sort());
});

test("storing a tool removes only that part, including after restoring a save", () => {
  const state = full();
  for (const { id, switchable } of gear) {
    if (!switchable) continue;
    assert.ok(E.setActive(state, id, 0));
    const saved = JSON.parse(JSON.stringify(state));
    assert.equal(model.anchor(saved, id), null);
    assert.deepEqual(fitted(model.draw({ state: saved }, "survey", id)), ids.filter(k => k !== id).sort());
    assert.ok(E.setActive(state, id, 1));
  }
  assert.deepEqual(fitted(model.draw({ state }, "hull")), ids.slice().sort());
});

test("the shop compass shares the flight bearing and ignores unheard or recovered wrecks", () => {
  const g = new G.Game();
  g.state = full();
  g.player = { x: 0, y: 0 };
  g.mission = { rescued: true, heardIds: ["east", "south"] };
  g.wrecks = [{ id: "hidden", x: 0, y: -1 }, { id: "east", x: 120, y: 0 }, { id: "south", x: 0, y: 200 }];
  const needle = () => model.draw(g, "survey", "compass").match(/class="wreck-needle" transform="rotate\(([^)]+)\)"/)[1];
  assert.equal(g.wreckBearing(), 0);
  assert.equal(needle(), "90");
  g.wrecks[1].salvaged = true;
  assert.equal(needle(), "180");
  g.mission.towedHull = g.wrecks[2];
  assert.equal(g.wreckBearing(), null);
  const parked = needle();
  g.wrecks[0].x = 200;
  assert.equal(needle(), parked);
});
