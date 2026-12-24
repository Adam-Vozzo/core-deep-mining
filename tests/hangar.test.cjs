const { test } = require("node:test");
const assert = require("node:assert/strict");
global.location = { search: "" };
const { G } = require("./helpers.cjs");
for (const name of ["dock-paint", "hangar-mesh", "cutter-mesh", "station-mesh", "hangar"]) {
  require("../js/" + name + ".js");
}
const { Economy: E, HangarMesh: mesh, Hangar: camera, DockPaint: paint } = G;
const permanent = E.UPGRADES.ship.filter(d => d.max === 1);
const fittings = E.AUGMENTS.filter(d => E.augmentMax(d) === 1);
const ids = [...permanent, ...fittings].map(d => d.id).sort();
function berth(full = false) {
  const state = E.defaultState();
  if (full) {
    for (const { id } of permanent) state.levels[id] = 1;
    for (const d of E.AUGMENTS) state.augments[d.id] = E.augmentMax(d);
  }
  return {
    state, mission: full ? { rescued: true, outposts: [{}] } : {},
    shipyard: full ? {} : null, factories: full ? [{ bots: [{}, {}] }] : []
  };
}

test("the dock atlas rebuilds identically with painted detail and separate emission", () => {
  const atlas = paint.atlas(), stride = 64 * 64 * 4;
  assert.equal(atlas.length, stride * paint.names.length);
  assert.deepEqual(paint.atlas(), atlas);
  const channel = (name, k) => {
    const start = paint.names.indexOf(name) * stride;
    return new Set(atlas.slice(start, start + stride).filter((_, i) => i % 4 === k));
  };
  assert.ok(channel("ivory", 0).size > 20);
  assert.deepEqual(channel("ivory", 3), new Set([0]));
  assert.deepEqual(channel("cyan", 3), new Set([255]));
  assert.ok(channel("windows", 3).size > 1);
});

test("the cutter sits on the deck and every pick ID belongs to actual geometry", () => {
  for (const game of [berth(), berth(true)]) {
    const { vertices, lights, parts } = mesh.build(game);
    assert.equal(vertices.length % (3 * mesh.stride), 0);
    assert.equal(lights.length % 8, 0);
    assert.ok(vertices.every(Number.isFinite) && lights.every(Number.isFinite));
    assert.ok(parts.length < 255);
    const seen = new Set();
    let low = Infinity;
    for (let i = 0; i < vertices.length; i += mesh.stride) {
      const material = vertices[i + 8], id = vertices[i + 9], ship = vertices[i + 10];
      seen.add(id);
      assert.ok(paint.names[material]);
      assert.equal(parts[id].tab, ship ? "ship" : "station");
      if (ship) low = Math.min(low, vertices[i + 1]);
    }
    assert.equal(seen.size, parts.length);
    assert.ok(low >= -.74 && low < -.72);
  }
});

test("one-off equipment adds pickable hardware, and storing a tool clears its anchor", () => {
  const game = berth(true);
  const fitted = scene => scene.parts.map(p => p.fitting).filter(Boolean).sort();
  assert.deepEqual(fitted(mesh.build(berth())), []);
  assert.deepEqual(fitted(mesh.build(game)), ids);
  for (const {id} of fittings.filter(d => d.switchable)) {
    assert.ok(E.setActive(game.state, id, 0));
    const restored = mesh.build(JSON.parse(JSON.stringify(game)));
    assert.deepEqual(fitted(restored), ids.filter(name => name !== id));
    assert.equal(restored.anchors[id], undefined);
    assert.ok(E.setActive(game.state, id, 1));
  }
});

test("building a shipyard or factory raises its visible machinery and inspection point", () => {
  const game = berth(), bare = mesh.build(game);
  game.shipyard = {};
  const yard = mesh.build(game);
  game.factories.push({ bots: [] });
  const factory = mesh.build(game);
  assert.ok(yard.vertices.length > bare.vertices.length);
  assert.ok(factory.vertices.length > yard.vertices.length);
  assert.ok(yard.anchors.yard[1] > bare.anchors.yard[1]);
  assert.ok(factory.anchors.factory[1] > yard.anchors.factory[1]);
  assert.deepEqual(factory.anchors.drive, bare.anchors.drive);
});

test("both models stay inside the shot at either end of the slow turn on phone and desktop", () => {
  const { vertices: v, parts, anchors } = mesh.build(berth(true));
  const subjects = [[], []];
  for (let i = 0; i < v.length; i += mesh.stride) {
    subjects[v[i + 10]].push([v[i], v[i + 1], v[i + 2]]);
  }
  for (const [width, height] of [[1394, 480], [840, 550], [372, 465], [302, 323]]) {
    for (const t of [0, 25, 50, 75]) for (const zoom of [0, 1]) {
      const view = camera.camera(zoom, t, width, height);
      for (const point of subjects[zoom]) {
        const [x, y] = camera.project(view, point, width, height);
        assert.ok(x > 0 && x < width && y > 0 && y < height);
      }
      for (const part of parts.filter(p => p.id && p.tab === (zoom ? "ship" : "station"))) {
        const [x, y] = camera.project(view, anchors[part.fitting || part.id], width, height);
        if (width <= 665) assert.ok(y > height * .1 + 27 && y < height * .9 - 27, part.id);
        else assert.ok(x > width * .26 && x < width * .74, part.id);
      }
    }
  }
});

test("changing the instrument panel height preserves framing at the start of a camera move", () => {
  const point = [0, .4, 14];
  for (const zoom of [0, .5, 1]) {
    const start = camera.project(camera.camera(zoom, 2, 1200, 420), point, 1200, 420);
    const next = camera.project(camera.camera(zoom, 2, 1200, 500, 0, 420), point, 1200, 500);
    assert.ok(Math.hypot(start[0] - next[0], start[1] - next[1]) < 1e-6);
  }
});
