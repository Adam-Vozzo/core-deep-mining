const { test } = require("node:test");
const assert = require("node:assert/strict");
const { G } = require("./helpers.cjs");

const world = new G.World(42, 35);

test("the five regions have distinct lighting on the same landforms the chart names", () => {
  const { crystal } = world.sites;
  const points = [
    ["Core Basin", 0, 0],
    ["Crystal Galleries", crystal.x, crystal.y],
    ["Freight Tunnels", -1100, 640],
    ["Thermal Fault", 1560 * world.fault.x, 1560 * world.fault.y],
    ["Outer Workings", 0, 2140],
  ];
  const glows = new Set(), skies = new Set();
  points.forEach(([name, x, y], index) => {
    assert.equal(world.regionAt(x, y), name);
    assert.equal(world.regionWeights(x, y)[index], 1);
    const light = G.Regions.light(world, x, y);
    glows.add(light.glow);
    skies.add(light.air);
  });
  assert.equal(glows.size, 5);
  assert.equal(skies.size, 5);
});

test("terrain colours blend continuously along and across the fault all the way to the rim", () => {
  const { x, y } = world.fault;
  for (const [dx, dy] of [[x, y], [-y, x], [0, 1]]) {
    let previous = world.regionWeights(0, 0);
    for (let r = 1; r <= world.radius; r++) {
      const weights = world.regionWeights(r * dx, r * dy);
      assert.ok(Math.abs(weights.reduce((a, b) => a + b, 0) - 1) < 1e-9);
      assert.ok(weights.every((w, i) => w >= 0 && Math.abs(w - previous[i]) < 0.04));
      previous = weights;
    }
  }
});

test("a flat battery never adds a screen overlay, even with normal motion", t => {
  const { sweep, scanlines, reducedMotion } = G.DEV;
  t.after(() => Object.assign(G.DEV, { sweep, scanlines, reducedMotion }));
  Object.assign(G.DEV, { sweep: false, scanlines: false, reducedMotion: false });
  const game = { player: { brownout: true, energy: 0 }, input: { joyActive: false } };
  const ctx = { save() {}, restore() {}, fillRect() { assert.fail("screen fill at zero battery"); } };
  for (let frame = 0; frame < 60; frame++) {
    game.time = frame / 60;
    G.Game.prototype.drawOverlay.call(game, ctx, 640, 360);
  }
});

test("rock textures match across patches, follow the camera and never depend on hidden ore", t => {
  const original = global.document;
  t.after(() => { global.document = original; });
  global.document = {
    createElement: () => ({
      getContext() {
        return {
          createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
          putImageData: image => { this.data = image.data; },
        };
      },
    }),
  };
  // The renderer only needs the seed and broad geology, even for the full
  // surface texture. Do not expose a density, ore or glass grid to this test.
  const geology = { seed: world.seed, regionWeights: world.regionWeights.bind(world) };
  const cam = new G.Camera();
  const tiles = [];
  const ctx = { drawImage(tile, x, y) { tiles.push({ tile, x, y }); } };
  G.Regions.strata(geology, ctx, cam, 96, 96);
  assert.equal(tiles.length, 4);
  const left = tiles[0].tile, right = tiles[1].tile;
  const stride = left.width * 4;
  for (let i = 0; i < left.height; i++) {
    const edge = stride * (i + 1);
    assert.deepEqual(left.data.slice(edge - 8, edge), right.data.slice(i * stride, i * stride + 8));
  }
  cam.x += .25;
  G.Regions.strata(geology, ctx, cam, 96, 96);
  assert.equal(tiles[4].tile, left);
  assert.equal(tiles[4].x, tiles[0].x - .25);
  assert.equal(tiles[4].y, tiles[0].y);
});
