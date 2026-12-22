const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { G } = require("./helpers.cjs");

// Sample the real fill geometry without Canvas, glare or antialiasing.
class Path {
  constructor(copy) { this.polygons = copy ? copy.polygons.slice() : []; }
  moveTo(x, y) { this.polygons.push([[x, y]]); }
  lineTo(x, y) { this.polygons.at(-1).push([x, y]); }
  closePath() {}
  rect(x, y, w, h) {
    this.polygons.push([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  }
  covers(x, y, rule) {
    let winding = 0;
    for (const polygon of this.polygons) {
      let [ax, ay] = polygon.at(-1);
      for (const [bx, by] of polygon) {
        if ((ay > y) !== (by > y) && ax + (bx - ax) * (y - ay) / (by - ay) > x) {
          winding += by > ay ? 1 : -1;
        }
        ax = bx;
        ay = by;
      }
    }
    return rule === "evenodd" ? (winding & 1) !== 0 : winding !== 0;
  }
}

const world = new G.World(42);
const oldPath = global.Path2D;
before(() => { global.Path2D = Path; });
after(() => { global.Path2D = oldPath; });

function render(width, height) {
  let rock, contour, clip, air;
  const ctx = {
    save() {}, restore() {}, fillRect() {},
    clip(path) { clip = path; },
    fill(path, rule) {
      if (rule === "evenodd") {
        assert.equal(clip, rock);
        assert.ok(this.shadowBlur > 0);
        air = path;
      } else rock = path;
    },
    stroke(path) {
      assert.equal(this.shadowBlur, 0, "light must not spill into open caverns");
      contour = path;
    },
  };
  world.render(ctx, new G.Camera(), width, height, 0, null);
  // Probe just to either side of every contour segment, including both
  // diagonals of a saddle. Exactly one side should be filled.
  for (const line of contour.polygons) {
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1], [bx, by] = line[i];
      const x = (ax + bx) / 2, y = (ay + by) / 2;
      const dx = (by - ay) * 0.01, dy = (ax - bx) * 0.01;
      assert.notEqual(rock.covers(x + dx, y + dy), rock.covers(x - dx, y - dy),
        `fill misses the outline at (${x}, ${y}) in ${width}×${height}`);
      for (const side of [-1, 1]) {
        const px = x + side * dx, py = y + side * dy;
        assert.equal(air.covers(px, py, "evenodd"), !rock.covers(px, py));
      }
    }
  }
  return (x, y) => rock.covers(width / 2 + x, height / 2 + y);
}

test("a thin mined remnant keeps its diamond outline on a wide viewport", () => {
  world.density.fill(0);
  world.density[world.idx(world.NX / 2, world.NY / 2)] = 0.625;
  // The threshold crosses each axis 1/5 of a cell from the solid sample.
  for (const [width, height] of [[320, 240], [900, 560]]) {
    const solid = render(width, height);
    assert.ok(solid(0.05 * world.cell, 0.05 * world.cell));
    assert.ok(!solid(0.15 * world.cell, 0.15 * world.cell), "square fill outside the contour");
  }
});

test("opposite solid corners only join when the cell centre is solid", () => {
  const i = world.NX / 2, j = world.NY / 2;
  for (const side of [0, 1]) {
    for (const background of [0, 0.4]) {
      world.density.fill(background);
      world.density[world.idx(i + side, j)] = 0.75;
      world.density[world.idx(i + 1 - side, j + 1)] = 0.75;
      const solid = render(320, 240);
      assert.equal(solid(world.cell / 2, world.cell / 2), background > 0);
      const near = world.cell * 0.1, far = world.cell * 0.9;
      assert.equal(solid(near, near), side === 0);
      assert.equal(solid(far, far), side === 0);
      assert.equal(solid(far, near), side === 1);
      assert.equal(solid(near, far), side === 1);
    }
  }
});

test("a solid run beginning offscreen fills the leftmost visible pixels", () => {
  world.density.fill(1);
  const solid = render(318, 240);
  assert.ok(solid(-158.5, 2.5));
});

test("the wall glow follows zoom, skips the chart and never starts at a viewport edge", () => {
  world.density.fill(1);
  world.density[world.idx(world.NX / 2, world.NY / 2)] = 0;
  function draw(scale, chart) {
    const cam = new G.Camera();
    cam.scale = scale;
    let glow;
    const ctx = {
      save() {}, restore() {}, clip() {}, fillRect() {}, stroke() {},
      fill(path, rule) {
        if (rule !== "evenodd") return;
        assert.equal(glow, undefined, "only one blur pass");
        glow = this.shadowBlur;
        const [[x, y], , [x1, y1]] = path.polygons.at(-1);
        assert.ok(x < -glow && y < -glow && x1 > 900 + glow && y1 > 560 + glow);
      },
    };
    world.render(ctx, cam, 900, 560, 0, null, chart);
    return glow;
  }
  assert.equal(draw(1.5, true), undefined);
  assert.equal(draw(0.75, false) * 2, draw(1.5, false));
});

test("translucent haze keeps distant terrain and the full glow pass on wide screens", t => {
  const old = G.DEV.fog;
  t.after(() => { G.DEV.fog = old; });
  world.density.fill(1);
  const mid = world.NX / 2;
  world.density[world.idx(mid - 1, mid - 1)] = 0;
  world.density[world.idx(mid + 1, mid + 1)] = 0;
  // Hit the even sample lattice used at this zoom, well beyond the haze.
  world.density[world.idx(mid + 81, mid + 1)] = 0;
  const cam = new G.Camera();
  cam.scale = 0.5;
  const ship = { x: 32, y: -16 };
  for (const range of [60, 295]) {
    const scan = { px: ship.x, py: ship.y, range };
    let edge, contour, bounds, blur;
    const ctx = {
      save() {}, restore() {}, clip() {}, fillRect() {},
      createRadialGradient(x, y, r, x2, y2, outer) {
        edge = outer;
        return { addColorStop() {} };
      },
      fill(path, rule) {
        if (rule !== "evenodd") return;
        bounds = path.polygons.at(-1);
        blur = this.shadowBlur;
      },
      stroke(path) { contour = path.polygons; },
    };
    world.drawFog(ctx, cam, 900, 560, ship, range);
    G.DEV.fog = false;
    world.render(ctx, cam, 900, 560, 0, scan);
    const full = contour;
    G.DEV.fog = true;
    world.render(ctx, cam, 900, 560, 0, scan);
    assert.deepEqual(contour, full);
    const [[x, y], , [x1, y1]] = bounds;
    assert.ok(contour.some(path => path[0][0] > 450 + edge + 30));
    assert.ok(x < -blur && y < -blur && x1 > 900 + blur && y1 > 560 + blur);
  }
});

test("new cuts use the wall's glow pattern even when the camera changes region", t => {
  const old = { inks: G.Regions.inks, strata: G.Regions.strata };
  const oldDocument = global.document;
  t.after(() => { Object.assign(G.Regions, old); global.document = oldDocument; });
  const glow = {}, lip = {};
  G.Regions.inks = () => ({ glow, lip, rock: {} });
  G.Regions.strata = () => {};
  let allocations = 0, passes = 0, air, rock;
  const mask = {
    canvas: {}, clearRect() {}, save() {}, translate() {}, restore() {},
    fill(path, rule) {
      assert.equal(rule, "evenodd");
      assert.ok(this.shadowBlur > 0);
      air = path;
    },
    fillRect() {
      assert.equal(this.globalCompositeOperation, "source-in");
      assert.equal(this.fillStyle, glow);
      passes++;
    },
  };
  global.document = { createElement() { allocations++; return { getContext: () => mask }; } };
  const ctx = {
    save() {}, restore() {}, fillRect() {},
    fill(path) { rock = path; },
    clip(path) { assert.equal(path, rock); },
    drawImage(canvas) { assert.equal(canvas, mask.canvas); },
    stroke() { assert.equal(this.strokeStyle, lip); },
  };
  const cam = new G.Camera();
  world.density.fill(1);
  world.carve(0, 0, 24, 3, true);
  world.render(ctx, cam, 320, 240, 0, null, false, { glow: "#ff790e" });
  assert.equal(air.covers(208, 120, "evenodd"), false);
  world.carve(48, 0, 24, 3, true);
  cam.x = 48;
  world.render(ctx, cam, 320, 240, 0, null, false, { glow: "#13d9ee" });
  assert.equal(air.covers(160, 120, "evenodd"), true);
  assert.equal(passes, 2);
  assert.equal(allocations, 1);
});

test("open cavern dust follows subpixel camera motion and reduced motion stops the twinkle", t => {
  const old = G.DEV.reducedMotion;
  t.after(() => { G.DEV.reducedMotion = old; });
  G.DEV.reducedMotion = true;
  world.density.fill(0);
  function dots(x, time) {
    const cam = new G.Camera();
    cam.x = x;
    const marks = [];
    const ctx = { globalAlpha: 1, fillRect(sx, sy) { marks.push([sx, sy, this.globalAlpha]); } };
    world._renderDots(ctx, cam, 320, 240, -75, 75, -75, 75, time);
    return marks;
  }
  const initial = dots(0, 0);
  assert.ok(initial.some(p => p[2] < 1));
  assert.deepEqual(dots(0, 2), initial);
  assert.deepEqual(dots(0.25, 2), initial.map(([x, y, a]) => [x - 0.25, y, a]));
});
