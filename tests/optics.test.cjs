const { test } = require("node:test");
const assert = require("node:assert/strict");
const { G } = require("./helpers.cjs");

function stars(x, y, scale = 1) {
  const points = [];
  const ctx = {
    save() {}, restore() {},
    fillRect(px, py, w, h) {
      points.push({ x: px + w / 2, y: py + h / 2, color: this.fillStyle, alpha: this.globalAlpha });
    },
  };
  const game = { cam: { x, y, scale }, world: { seed: 35 }, time: 0 };
  G.Game.prototype.drawParallax.call(game, ctx, 640, 480);
  return points.filter(p => p.x > 0 && p.x < 640 && p.y > 0 && p.y < 480);
}

test("stars move smoothly across tile boundaries in the same direction as terrain, at separate depths", () => {
  for (const start of [-460, -0.1, 460]) {
    const before = stars(start, -start).filter(p => p.x > 1 && p.y < 479);
    const after = stars(start + 0.25, -start - 0.25);
    const depths = new Map();
    assert.ok(before.length > 20);
    for (const p of before) {
      const q = after.find(q => q.color === p.color && q.alpha === p.alpha);
      assert.ok(q, "a visible star changed or vanished");
      const depth = (p.x - q.x) / 0.25;
      assert.ok(depth > 0 && depth < 1);
      assert.ok(Math.abs(depth - (q.y - p.y) / 0.25) < 1e-9);
      if (depths.has(p.color)) assert.ok(Math.abs(depths.get(p.color) - depth) < 1e-9);
      depths.set(p.color, depth);
    }
    assert.equal(new Set([...depths.values()].map(d => d.toFixed(3))).size, 2);
  }
});

test("zoom preserves star positions relative to the camera centre and reduced motion suppresses parallax", t => {
  const before = stars(-817, 100), zoomed = stars(-817, 100, 1.5);
  assert.ok(zoomed.length);
  for (const p of zoomed) {
    const old = before.find(q => q.color === p.color && q.alpha === p.alpha);
    assert.ok(old);
    assert.ok(Math.abs((old.x - 320) * 1.5 - (p.x - 320)) < 1e-9);
    assert.ok(Math.abs((old.y - 240) * 1.5 - (p.y - 240)) < 1e-9);
  }
  const previous = G.DEV.reducedMotion;
  t.after(() => { G.DEV.reducedMotion = previous; });
  G.DEV.reducedMotion = true;
  assert.deepEqual(stars(0, 0), []);
});
