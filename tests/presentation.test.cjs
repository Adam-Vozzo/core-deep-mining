const { test } = require("node:test");
const assert = require("node:assert/strict");
const { G, makeGame } = require("./helpers.cjs");

function settings(t, overrides) {
  const before = Object.fromEntries(Object.keys(overrides).map(key => [key, G.DEV[key]]));
  t.after(() => Object.assign(G.DEV, before));
  Object.assign(G.DEV, overrides);
}

test("camera holds its original close framing across refits, thrust and cruise on either aspect", () => {
  const g = makeGame(42), cam = g.cam;
  for (const [w, h] of [[900, 560], [240, 518]]) {
    cam.snap(0, 0, 1, w, h);
    const start = cam.scale;
    assert.ok(start >= 1.02);
    for (const level of [1, 4, 24]) {
      Object.assign(g.state.levels, { laserPower: level, cargo: level, energyCap: level });
      Object.assign(g.state.augments, { veinScanner: 3, plasmaDrill: true });
      g.recomputeStats();
      for (let i = 0; i < 90; i++) cam.update(1 / 60, 900, 0, 90, 0, 1, w, h);
      assert.equal(cam.scale, start);
      assert.ok(cam.x > 890);
    }
  }
});

test("the wake replaces the thrust flame, including when the trail is just starting", t => {
  settings(t, { shipTrail: true, reducedMotion: false });
  const g = makeGame(42), p = g.player;
  p.thrusting = 1;
  const strokes = [];
  const ctx = {
    save() {}, restore() {}, beginPath() {}, closePath() {}, rotate() {}, translate() {},
    moveTo() {}, lineTo() {}, fill() {}, fillRect() {}, stroke() { strokes.push(this.strokeStyle); },
  };
  function countExhaust() {
    strokes.length = 0;
    g.drawShip(ctx, 320, 480);
    return strokes.filter(color => color === G.CFG.COL.bright).length;
  }
  assert.equal(countExhaust(), 0);
  p._trail.push({ x: 0, y: 0, age: .12 }, { x: 0, y: 5, age: .06 }, { x: 0, y: 10, age: 0 });
  assert.equal(countExhaust(), 2);
  G.DEV.shipTrail = false;
  assert.equal(countExhaust(), 1);
});

test("corner dispersion separates colours, preserves neutral tones and reuses native-size buffers", t => {
  const oldDocument = global.document;
  t.after(() => { global.document = oldDocument; });
  const buffers = [];
  function context(canvas) {
    return {
      canvas, save() {}, restore() {}, setTransform() {},
      drawImage(source, x, y) { this.sample = { source, x, y }; },
      fillRect() { assert.equal(this.globalCompositeOperation, "multiply"); },
      createRadialGradient(x, y, clear, x2, y2, edge) {
        assert.deepEqual([x, y, x2, y2], [0, 0, 0, 0]);
        assert.ok(clear >= .5 && edge > 1 && edge <= Math.SQRT2);
        const stops = new Map();
        return { stops, addColorStop(t, rgb) { stops.set(t, rgb.match(/\d+/g).map(Number)); } };
      },
    };
  }
  global.document = { createElement() {
    const layer = context({});
    buffers.push(layer);
    layer.canvas.getContext = () => layer;
    return layer.canvas;
  } };
  const game = new G.Game(), scene = context({});
  const draw = (w, h) => game.drawPeriphery(scene, w, h);
  draw(720, 420);
  draw(720, 420);
  assert.equal(buffers.length, 2);
  const [red, green] = buffers;
  for (const layer of buffers) {
    assert.equal(layer.canvas.width, 720);
    assert.equal(layer.canvas.height, 420);
    assert.equal(layer.sample.source, scene.canvas);
    assert.ok(layer.sample.x < -1 && layer.sample.y < -1);
  }
  assert.ok(red.sample.x < green.sample.x && red.sample.y < green.sample.y);
  const keep = scene.fillStyle.stops;
  assert.deepEqual(keep.get(0), [255, 255, 255]);
  assert.deepEqual(keep.get(1), [0, 0, 255]);
  let previous = -1;
  for (const [t, base] of keep) {
    const [r, g] = buffers.map(layer => layer.fillStyle.stops.get(t));
    assert.ok(r[0] > previous);
    previous = r[0];
    assert.deepEqual(base.map((v, i) => v + r[i] + g[i]), [255, 255, 255]);
  }
  draw(420, 720);
  assert.equal(buffers.length, 4);
  assert.equal(buffers[2].canvas.height, 720);
  assert.equal(buffers[2].canvas.width, 420);
});

test("scanned material and collected pellets share the local palette while glass stays violet", () => {
  const g = makeGame(42);
  const w = g.world = new G.World(42, 35), cam = g.cam;
  const colours = new Set(), { crystal } = w.sites;
  cam.scale = 1;
  const fills = [];
  const ctx = { save() {}, restore() {}, fillRect() { fills.push(this.fillStyle); } };
  for (const [x, y] of [[0, 0], [crystal.x, crystal.y], [-1100, 640], [w.fault.x * 1560, w.fault.y * 1560], [0, 2140]]) {
    cam.x = Math.round(x / w.cell) * w.cell;
    cam.y = Math.round(y / w.cell) * w.cell;
    const id = w.idx((cam.x + w.radius) / w.cell, (cam.y + w.radius) / w.cell);
    w.density[id] = w.richness[id] = w.vein[id] = 1;
    w.crystal[id] = w.special[id] = w.obsidian[id] = 0;
    const scan = () => {
      fills.length = 0;
      w._scanner(ctx, { px: cam.x, py: cam.y, range: 1 }, cam, 400, 240, 0);
      assert.ok(fills.length);
      return fills[0];
    };
    const ore = scan();
    colours.add(ore);
    g.spawnCargoMote(cam.x, cam.y, 1, 0, 0);
    assert.equal(g.particles.at(-1).c, ore);
    w.crystal[id] = 1;
    assert.notEqual(scan(), ore);
    g.spawnCargoMote(cam.x, cam.y, 0, 1, 0);
    assert.equal(g.particles.at(-1).c, scan());
    w.special[id] = 1;
    g.spawnCargoMote(cam.x, cam.y, 0, 0, 1);
    assert.equal(g.particles.at(-1).c, scan());
    w.obsidian[id] = 1;
    assert.equal(scan(), G.CFG.COL.obsidian);
  }
  assert.equal(colours.size, 5);
});
