const { test } = require("node:test");
const assert = require("node:assert/strict");
const { G } = require("./helpers.cjs");

// Capture the actual terrain passes, including any marks drawn outside the scanner.
function render(world, scan, camera = new G.Camera()) {
  const strokes = [];
  const ctx = {
    save() {}, restore() {}, clip() {},
    fill(path) { strokes.push([this.fillStyle, path]); },
    stroke(path) { strokes.push([this.strokeStyle, path]); },
    fillRect(...rect) { strokes.push([this.fillStyle, ...rect]); },
  };
  world.render(ctx, camera, 320, 240, 1.25, scan);
  return strokes;
}

test("outside a scan, intact obsidian renders exactly like rock and still blocks movement", (t) => {
  global.Path2D = class extends Array {
    rect(...xy) { this.push(xy); }
    moveTo(...xy) { this.push(xy); }
    lineTo(...xy) { this.push(xy); }
    closePath() { this.push("close"); }
  };
  t.after(() => { delete global.Path2D; });
  const w = new G.World(42);
  for (const layer of [w.obsidian, w.density, w.vein, w.crystal, w.special]) layer.fill(0);
  // A solid row centred on x=80, between the starter and final scanner ranges.
  const i = w.NX / 2 + 10, j = w.NY / 2;
  const ids = [-2, -1, 0, 1, 2].map(offset => w.idx(i, j + offset));
  for (const id of ids) w.density[id] = 1;
  const bareRock = render(w, null);
  for (const id of ids) w.obsidian[id] = 1;
  const scan = { px: 0, py: 0, range: G.CFG.scanner.base0 };
  assert.deepEqual(render(w, null), bareRock);
  assert.deepEqual(render(w, scan), bareRock);
  assert.ok(w.obsidianBetween(0, 0, 100, 0));
  const violet = marks => marks.some(([color]) => color === G.CFG.COL.obsidian);
  assert.ok(violet(render(w, { ...scan, px: 70 })));
  assert.ok(violet(render(w, { ...scan, range: 295 })));
  assert.ok(violet(render(w, { ...scan, range: Infinity })));
  assert.deepEqual(render(w, scan), bareRock);
  w._extraScans = [{ ...scan, px: 80 }];
  assert.ok(violet(render(w, null)));
  w.carve(80, 0, 32, 10, true);
  assert.ok(!violet(render(w, scan)));
});

test("ore and obsidian share the same circular scan and edge fade at each zoom", () => {
  const w = new G.World(3), cam = new G.Camera();
  w.density.fill(1);
  w.crystal.fill(0);
  w.special.fill(0);
  w.vein.fill(1);
  // Each material stamp has three pixels or spans. Use the middle span to
  // recover the centre of each glyph regardless of the glyph shape.
  function centres(scan, glass) {
    w.obsidian.fill(glass ? 1 : 0);
    const points = [];
    const ctx = {
      save() {}, restore() {},
      fillRect(x, y, width) { points.push([x + (width - 1) / 2, y]); },
    };
    w._scanner(ctx, scan, cam, 320, 240, 1);
    return points.filter((_, index) => index % 3 === 1);
  }
  for (const scale of [0.5, 1, 1.75]) {
    cam.scale = scale;
    const scan = { px: 29, py: -17, range: 60 };
    const marks = centres(scan, true);
    assert.ok(marks.length > 0);
    assert.deepEqual(marks, centres(scan, false));
    for (const [x, y] of marks) {
      const p = cam.screenToWorld(x, y, 320, 240);
      assert.ok(Math.hypot(p.x - scan.px, p.y - scan.py) <= scan.range);
    }
  }
});

test("haze leaves the scan clear and dims the far field by at most five percent", () => {
  const w = new G.World(1), cam = new G.Camera();
  const ship = { x: 36, y: -20 };
  for (const scale of [0.75, 1.5]) {
    cam.scale = scale;
    for (const range of [0, 60, 295]) {
      let fills = 0, depth = 0;
      const stops = [];
      const ctx = {
        save() { depth++; }, restore() { depth--; },
        createRadialGradient(x, y, clear, x2, y2, edge) {
          const centre = cam.worldToScreen(ship.x, ship.y, 900, 562);
          assert.deepEqual([x, y, x2, y2], [centre.x, centre.y, centre.x, centre.y]);
          assert.ok(clear > range * scale && edge > clear);
          return { addColorStop(t, c) { stops.push([t, c]); } };
        },
        fillRect(x, y, width, height) {
          fills++;
          assert.ok(x <= 0 && y <= 0 && x + width >= 900 && y + height >= 562);
          assert.equal(this.globalAlpha, 0.05);
        },
      };
      w.drawFog(ctx, cam, 900, 562, ship, range);
      assert.equal(fills, 1);
      assert.equal(depth, 0);
      assert.match(stops[0][1], /,0\)$/);
      assert.match(stops.at(-1)[1], /^#[0-9a-f]{6}$/i);
    }
  }
});
