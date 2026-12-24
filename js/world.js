// The planet core: a destructible density field rendered as glowing contours
// via marching squares. Carving rock yields minerals, crystals, and (rarely)
// catalyst from special veins.
(function (G) {
  "use strict";
  const U = G.util;

  function World(seed, generator = 31) {
    const w = G.CFG.world;
    this.cfg = w;
    this.seed = seed >>> 0;
    this.generator = generator;
    this.radius = generator === 35 ? w.outwardRadius : w.radius;
    this.cell = w.cell;
    this.NX = Math.round((2 * this.radius) / w.cell);
    this.NY = this.NX;
    this.P = this.NX + 1;
    this.density = new Float32Array(this.P * this.P);
    this.richness = new Float32Array(this.P * this.P);
    this.crystal = new Uint8Array(this.P * this.P);
    this.special = new Uint8Array(this.P * this.P);
    this.vein = new Uint8Array(this.P * this.P); // paying mineral vein (depth-graded cut)
    this.obsidian = new Uint8Array(this.P * this.P); // gear-gate glassrock (Plasma Drill)
    this.solidTotal = 0;
    this.removedTotal = 0;
    this.generate();
  }

  World.prototype.idx = function (i, j) {
    return j * this.P + i;
  };
  // The progression gradient runs outward in the central campaign. Old saves
  // keep their original rim start, inward rewards and seal positions.
  World.prototype.depthAt = function (wx, wy) {
    // The extended shelf pays full yield. Keep every earlier seam and
    // wreck on its old depth curve so an expansion can't move a seal.
    const edge = Math.hypot(wx, wy) / G.CFG.world.radius;
    return U.clamp(this.generator === 35 ? edge : 1 - edge, 0, 1);
  };
  // Where the base sits (carved out as the start pocket during generate).
  World.prototype.basePos = function () {
    if (this.generator === 35) return { x: 0, y: 0 };
    const d = this.cfg.baseDepth != null ? this.cfg.baseDepth : 0.86;
    return { x: 0, y: -this.radius * d };
  };
  World.prototype.worldX = function (i) {
    return i * this.cell - this.radius;
  };
  World.prototype.worldY = function (j) {
    return j * this.cell - this.radius;
  };

  // Site positions have a separate stream from ore, geology and incidental
  // wrecks. Preserve the natural pocket on the route and the original seed stream.
  function planBasin(world) {
    const rng = U.mulberry32(world.seed ^ 0x7c3a98df);
    const side = rng() < 0.5 ? -1 : 1;
    const heading = side * (0.45 + rng() * 0.19);
    const point = (angle, distance) => ({ x: Math.sin(angle) * distance, y: Math.cos(angle) * distance });
    world.sites = {
      pocket: point(heading, 376 + rng() * 28),
      crystal: point(-side * (0.55 + rng() * 0.25), 414 + rng() * 14),
      rescue: point(heading + (rng() - 0.5) * 0.15, 590 + rng() * 44),
    };
    world.fault = point(U.hash2(0, 0, world.seed + 499) * U.TAU, 1);
  }

  const fade = t => U.smoothstep(U.clamp(t, 0, 1));

  // Large fields choose where a region can appear. Blend their effects on
  // the rock so the player never cuts along a circular change in difficulty.
  function geology(world, x, y, r, rock, weights) {
    const warp = U.fbm(x / 455, y / 455, world.seed + 419, 2) - 0.5;
    const distance = r + warp * 510;
    const middle = fade((r - 280) / 180) * fade((distance - 310) / 300);
    let outer = fade((distance - 1280) / 540);
    const shelf = U.noise2(x / 355, y / 355, world.seed + 457);
    const { crystal } = world.sites;
    const branch = 1 - fade((U.dist2(x, y, crystal.x, crystal.y) - 130 ** 2) / (245 ** 2 - 130 ** 2));
    let gallery = Math.max(branch, middle * fade((1210 - distance) / 430 + shelf - 0.5));
    const along = x * world.fault.x + y * world.fault.y;
    const across = x * world.fault.y - y * world.fault.x + warp * 570;
    let fracture = across;
    let fault = fade((along - 870) / 430) * (1 - fade((Math.abs(across) - 140) / 300));
    // On the far side of the old boundary, isolated crystal shelves and
    // freight corridors break up the dense outer rock. A second fracture
    // intersects this belt on two other bearings. Ease back to the blue
    // strata near the new edge, except where the main fault reaches it.
    const oldRim = G.CFG.world.radius;
    if (r > oldRim) {
      const reach = fade((r - oldRim) / 220) * fade((world.radius - r) / 240);
      const field = U.fbm(x / 680, y / 680, world.seed + 863, 2) - 0.5;
      outer = 1 - reach * fade((Math.abs(field) - 0.035) / 0.15);
      gallery = field > 0 ? 1 : 0;
      const split = along + 0.4 * across - 930 + warp * 460;
      const spur = reach * (1 - fade((Math.abs(split) - 75) / 240));
      if (spur > fault) {
        fault = spur;
        fracture = split;
      }
    }
    const freight = middle * (1 - gallery) * (1 - outer);
    const crystalRock = r > oldRim ? gallery * (1 - outer) : gallery;
    // Wider voids at home, crystalline shelves, long parallel haulways,
    // and a fractured fault cutting across the more compact outer workings.
    const track = Math.cos((x + 0.48 * y) / 22 + warp * 5);
    rock.bias = -0.05 + 0.09 * crystalRock + (0.17 * track - 0.04) * freight + 0.09 * outer;
    rock.bias = U.lerp(rock.bias, 0.05 - 0.27 * Math.cos(fracture / 14), fault);
    rock.crystals = 0.12 * crystalRock;
    if (weights) {
      // Colour and surface detail follow the very same warped formations as
      // the density grid. A fault can cut across several other regions.
      const bed = (1 - fault) * (1 - outer);
      weights[0] = bed * (1 - gallery) * (1 - middle);
      weights[1] = bed * gallery;
      weights[2] = bed * (1 - gallery) * middle;
      weights[3] = fault;
      weights[4] = (1 - fault) * outer;
    }
    if (fault > 0.5) return "Thermal Fault";
    if (outer > 0.5) return "Outer Workings";
    if (gallery > 0.5) return "Crystal Galleries";
    return middle > 0.5 ? "Freight Tunnels" : "Core Basin";
  }

  World.prototype.regionAt = function (x, y) {
    return this.sites ? geology(this, x, y, Math.hypot(x, y), {}) : "Crust";
  };

  World.prototype.regionWeights = function (x, y, weights = []) {
    geology(this, x, y, Math.hypot(x, y), {}, weights);
    return weights;
  };

  World.prototype.generate = function () {
    // Resolve biome overrides once and keep them as this.cfg, so carve() and the
    // scanner read the same veinRichCut / mineralValue the terrain was built with.
    this.cfg = { ...(G.biomeCfg ? G.biomeCfg() : this.cfg), radius: this.radius };
    const w = this.cfg,
      P = this.P,
      R = this.radius;
    const bias = w.densityBias != null ? w.densityBias : 0.62;
    const dep = w.depthOre,
      ob = w.obsidian;
    const rock = this.generator === 35 ? {} : null;
    if (rock) planBasin(this);
    let solid = 0;
    for (let j = 0; j < P; j++) {
      const wy = this.worldY(j);
      for (let i = 0; i < P; i++) {
        const wx = this.worldX(i);
        const id = j * P + i;
        const r = Math.hypot(wx, wy);
        if (r > R) {
          this.density[id] = 1;
          this.richness[id] = 0;
          this.crystal[id] = 0;
          this.special[id] = 0;
          this.vein[id] = 0;
          this.obsidian[id] = 0;
          continue;
        }
        const n = U.fbm(wx * w.noiseScale, wy * w.noiseScale, this.seed, w.octaves);
        let d = bias + (n - 0.5) * 0.95;
        const edge = r / R;
        if (rock) {
          geology(this, wx, wy, r, rock);
          d += rock.bias;
          if (edge > 0.98) d = U.lerp(d, 1, (edge - 0.98) / 0.02);
        } else if (edge > 0.82) d = U.lerp(d, 1, (edge - 0.82) / 0.18);
        d = U.clamp(d, 0, 1);
        const depth = 1 - edge;
        const progress = rock ? Math.min(1, r / G.CFG.world.radius) : depth;
        const rn = U.fbm(wx * w.richScale + 99, wy * w.richScale - 33, this.seed + 7, 3);
        const rich = Math.pow(U.clamp(rn, 0, 1), 1.5);
        this.richness[id] = rich;
        // Vein frequency and yield rise farther along the campaign.
        this.vein[id] = rich >= w.veinRichCut + U.lerp(dep.richRim, dep.richDeep, progress) ? 1 : 0;
        const vn = U.fbm(wx * w.veinScale, wy * w.veinScale, this.seed + 21, 2);
        this.crystal[id] = vn > w.crystalVeinCut + U.lerp(dep.crystalRim, dep.crystalDeep, progress) - (rock ? rock.crystals : 0) ? 1 : 0;
        const sn = U.fbm(wx * w.specialScale + 7, wy * w.specialScale + 51, this.seed + 41, 2);
        this.special[id] = sn > w.specialVeinCut + U.lerp(dep.specialRim, dep.specialDeep, progress) ? 1 : 0;
        // Obsidian patches (deep only): solid glassrock that overrides ore.
        if (progress >= ob.minDepth) {
          const on = U.fbm(wx * ob.scale - 71, wy * ob.scale + 17, this.seed + 67, 2);
          if (on > U.lerp(ob.cutRim, ob.cutDeep, progress)) {
            this.obsidian[id] = 1;
            this.crystal[id] = 0;
            this.special[id] = 0;
            this.vein[id] = 0;
            if (d < 0.85) d = 0.85; // obsidian is always solid
          } else {
            this.obsidian[id] = 0;
          }
        } else {
          this.obsidian[id] = 0;
        }
        this.density[id] = d;
        solid += d;
      }
    }
    this.solidTotal = solid;
    this.removedTotal = 0;
    const bp = this.basePos();
    this.clearCircle(bp.x, bp.y, w.startPocket);
    if (rock) this.placeBasinSites();
  };

  World.prototype.placeBasinSites = function () {
    const { pocket, rescue, crystal } = this.sites;
    const { sealR, sealW } = this.cfg.obsidian;
    this.clearCircle(pocket.x, pocket.y, 48);
    this.clearCircle(rescue.x, rescue.y, sealR);
    this.sealAnnulus(rescue.x, rescue.y, sealR, sealR + sealW);

    // Three tapered crystal spines point back towards the dock. Their tips
    // start beyond idle laser reach and the far end opens into a turning bay.
    const length = Math.hypot(crystal.x, crystal.y);
    const dx = crystal.x / length, dy = crystal.y / length;
    this.clearCircle(crystal.x + dx * 151, crystal.y + dy * 151, 47);
    const cx = Math.round((crystal.x + this.radius) / this.cell);
    const cy = Math.round((crystal.y + this.radius) / this.cell);
    const span = Math.ceil(135 / this.cell);
    this.crystalCells = new Set();
    this.crystalAims = [];
    for (let j = cy - span; j <= cy + span; j++) {
      for (let i = cx - span; i <= cx + span; i++) {
        const x = this.worldX(i), y = this.worldY(j);
        const along = x * dx + y * dy;
        const across = (x * dy - y * dx) * length / along;
        const lane = Math.round(across / 38);
        if (Math.abs(lane) > 1) continue;
        const side = Math.abs(across - lane * 38);
        const offset = Math.abs(along - length - 15 * lane);
        if (side / 22 + offset / 115 > 1) continue;
        const id = this.idx(i, j);
        this.solidTotal += 0.94 - this.density[id];
        this.density[id] = 0.94;
        this.richness[id] = 0.70;
        this.vein[id] = this.crystal[id] = 1;
        this.special[id] = 0;
        this.crystalCells.add(id);
        // Prefer fresh, straight cuts through the middle of each spine,
        // then guide pilots to remaining fragments after a messy pass.
        this.crystalAims.push({ x, y, id, score: side * 1.5 + offset * 0.35 + Math.abs(lane) * 5 });
      }
    }
    this.crystalAims.sort((a, b) => a.score - b.score);
  };

  World.prototype.crystalTarget = function () {
    const aim = this.crystalAims?.find(p => this.density[p.id] > this.cfg.threshold);
    return aim ? { x: aim.x, y: aim.y } : null;
  };

  // Apply after wreck placement so the new opening never changes wreck identities.
  // On reload, the saved density replaces these cells, preserving every previous cut.
  World.prototype.placeStarterSeam = function (glassSeam = true) {
    const bp = this.basePos(), spec = this.cfg.starter;
    const mid = Math.round((bp.x + this.radius) / this.cell);
    const start = Math.round((bp.y + this.radius) / this.cell);
    const face = Math.round((bp.y + spec.distance + this.radius) / this.cell);
    if (this.generator === 31) this.generator = 32;
    this.starter = { x: this.worldX(mid), y: this.worldY(face), cells: new Set() };
    for (let offset = -spec.halfWidth; offset <= spec.halfWidth; offset++) {
      const first = face + Math.floor(Math.abs(offset) / 2);
      for (let j = start; j < first + spec.rows; j++) {
        const id = this.idx(mid + offset, j);
        if (this.obsidian[id]) continue;
        // Keep the first marked payout beyond laser reach from the charging ring.
        this.crystal[id] = this.special[id] = 0;
        this.vein[id] = j < first ? 0 : 1;
        if (j < first) continue;
        this.starter.cells.add(id);
        this.solidTotal += spec.density - this.density[id];
        this.density[id] = spec.density;
        this.richness[id] = spec.richness;
      }
    }
    // This is the final generation step, after placing every wreck and seal.
    // Save only blocks that differ from this reproducible unmined world.
    if (this.generator === 35) {
      if (glassSeam) this.placeGlassSeam();
      this.initialDensity = new Uint8Array(this.density.length);
      for (let i = 0; i < this.density.length; i++) this.initialDensity[i] = Math.round(this.density[i] * 255);
    }
  };

  // A slanted seam on the lip of 04's chamber catches a bank shot. It is
  // normal ore, paid only when actually cut. Keep the approach and the
  // glass annulus distinct, even on seeds where a facet faces sideways.
  World.prototype.placeGlassSeam = function () {
    const { x, y } = this.sites.rescue;
    const length = Math.hypot(x, y), ux = x / length, uy = y / length;
    const glass = this.firstObsidian(x - 132 * ux, y - 132 * uy, x, y);
    if (!glass) return;
    const sign = Math.sign(ux);
    const cx = Math.round((glass.x + this.radius) / this.cell);
    const cy = Math.round((glass.y + this.radius) / this.cell);
    const candidates = [];
    for (let j = cy - 8; j <= cy + 8; j++) {
      for (let i = cx - 8; i <= cx + 8; i++) {
        const id = this.idx(i, j);
        if (this.obsidian[id]) continue;
        const dx = this.worldX(i) - glass.x, dy = this.worldY(j) - glass.y;
        const back = -dx * ux - dy * uy, side = sign * (dx * uy - dy * ux);
        if (back < 0 || back > 48 || Math.abs(side) > 47) continue;
        // Open the near face enough for a reflected ray to travel sideways.
        if (Math.abs(side) < 26 && back < 32) {
          this.solidTotal -= this.density[id];
          this.density[id] = 0;
        }
        if (side > 14 && Math.hypot(back, side) < 51) {
          candidates.push({ id, score: Math.abs(side - (22 + back * .42)) + .42 * Math.abs(back - 20) });
        }
      }
    }
    this.reflectCells = new Set();
    for (const { id } of candidates.sort((a, b) => a.score - b.score).slice(0, 10)) {
      this.reflectCells.add(id);
      this.solidTotal += .94 - this.density[id];
      this.density[id] = .94;
      this.richness[id] = .658;
      this.vein[id] = 1;
      this.crystal[id] = this.special[id] = 0;
    }
  };

  // Repeatable cutter room. Use the normal grid and physics, with a bare face,
  // a diagonal vein, crystal clusters, and a lateral exit around a glass wall.
  World.prototype.practiceChamber = function () {
    const b = this.basePos();
    for (let j = 0; j <= this.NY; j++) {
      const y = this.worldY(j) - b.y;
      if (Math.abs(y) > 355) continue;
      for (let i = 0; i <= this.NX; i++) {
        const x = this.worldX(i) - b.x;
        const r = Math.hypot(x, y);
        if (r > 355) continue;
        const id = this.idx(i, j);
        const pocket = r < 88 || (y > 68 && y < 190 && Math.abs(x) < 20) ||
          (y > 280 && Math.abs(x) < 132 && r < 318);
        const glass = r > 328 || (Math.abs(x) < 54 && y > 276 && y < 302);
        const ore = Math.abs(y - 249 - x * 0.34) < 15 && Math.abs(x) < 92;
        const crystal = Math.hypot(x + 76, y - 259) < 17 || Math.hypot(x - 80, y - 214) < 19;
        this.density[id] = glass ? 1 : pocket ? 0 : 0.85;
        this.richness[id] = ore || crystal ? 0.82 : 0;
        this.vein[id] = +ore;
        this.crystal[id] = +crystal;
        this.obsidian[id] = +glass;
        this.special[id] = 0;
      }
    }
  };

  // Mark an obsidian shell (annulus) around a point — used to seal deep wrecks.
  // Densifies the shell so it's solid, and strips ore from it.
  World.prototype.sealAnnulus = function (cx, cy, r0, r1) {
    const P = this.P,
      cell = this.cell,
      R = this.radius;
    const gi0 = Math.max(0, Math.floor((cx - r1 + R) / cell));
    const gi1 = Math.min(this.NX, Math.ceil((cx + r1 + R) / cell));
    const gj0 = Math.max(0, Math.floor((cy - r1 + R) / cell));
    const gj1 = Math.min(this.NY, Math.ceil((cy + r1 + R) / cell));
    const r02 = r0 * r0,
      r12 = r1 * r1;
    for (let j = gj0; j <= gj1; j++) {
      const wy = this.worldY(j);
      for (let i = gi0; i <= gi1; i++) {
        const wx = this.worldX(i);
        if (wx * wx + wy * wy > R * R) continue;
        const dd = U.dist2(wx, wy, cx, cy);
        if (dd < r02 || dd > r12) continue;
        const id = j * P + i;
        this.obsidian[id] = 1;
        this.crystal[id] = 0;
        this.special[id] = 0;
        this.vein[id] = 0;
        if (this.density[id] < 0.9) {
          this.solidTotal += 0.9 - this.density[id];
          this.density[id] = 0.9;
        }
      }
    }
  };

  World.prototype.clearCircle = function (cx, cy, r) {
    const P = this.P,
      cell = this.cell,
      R = this.radius;
    const gi0 = Math.max(0, Math.floor((cx - r + R) / cell));
    const gi1 = Math.min(this.NX, Math.ceil((cx + r + R) / cell));
    const gj0 = Math.max(0, Math.floor((cy - r + R) / cell));
    const gj1 = Math.min(this.NY, Math.ceil((cy + r + R) / cell));
    const r2 = r * r;
    for (let j = gj0; j <= gj1; j++) {
      const wy = this.worldY(j);
      for (let i = gi0; i <= gi1; i++) {
        const wx = this.worldX(i);
        if (wx * wx + wy * wy > R * R) continue;
        if (U.dist2(wx, wy, cx, cy) <= r2) {
          const id = j * P + i;
          if (this.obsidian[id]) continue; // construction never substitutes for a drill
          this.removedTotal += this.density[id];
          this.density[id] = 0;
        }
      }
    }
  };

  // Returns {minerals, crystals, catalyst, blocked} (base amounts; caller
  // applies yield). Obsidian cells only carve when `drill` is true (Plasma
  // Drill); without it they're untouched and `blocked` is set so the caller
  // can hint at the gate. All payouts scale with depth (deeper = richer).
  World.prototype.carve = function (cx, cy, r, amount, drill, helper = false) {
    const w = this.cfg,
      P = this.P,
      cell = this.cell,
      R = this.radius;
    const gi0 = Math.max(0, Math.floor((cx - r + R) / cell));
    const gi1 = Math.min(this.NX, Math.ceil((cx + r + R) / cell));
    const gj0 = Math.max(0, Math.floor((cy - r + R) / cell));
    const gj1 = Math.min(this.NY, Math.ceil((cy + r + R) / cell));
    const r2 = r * r;
    const dep = w.depthOre;
    const pay = U.lerp(dep.payRim, dep.payDeep, this.depthAt(cx, cy));
    let minerals = 0,
      crystals = 0,
      catalyst = 0,
      blocked = false;
    for (let j = gj0; j <= gj1; j++) {
      const wy = this.worldY(j);
      for (let i = gi0; i <= gi1; i++) {
        const wx = this.worldX(i);
        if (wx * wx + wy * wy > R * R) continue;
        const dd = U.dist2(wx, wy, cx, cy);
        if (dd > r2) continue;
        const id = j * P + i;
        if (helper && (this.starter?.cells.has(id) || this.crystalCells?.has(id) || this.reflectCells?.has(id))) continue;
        const cur = this.density[id];
        if (cur <= 0) continue;
        const isObs = this.obsidian[id] === 1;
        if (isObs && !drill) {
          blocked = true;
          continue; // glassrock shrugs the beam off
        }
        // Even a wide blast on the near side cannot collect ore through glass.
        if (!drill && this.obsidianBetween(cx, cy, wx, wy)) continue;
        const falloff = 1 - Math.sqrt(dd) / r;
        const take = Math.min(cur, amount * (0.4 + 0.6 * falloff));
        if (take <= 0) continue;
        this.density[id] = cur - take;
        this.removedTotal += take;
        if (isObs) {
          minerals += take * w.massPerCell * w.obsidian.yield * pay;
          continue;
        }
        const rich = this.richness[id];
        // only mineral veins pay; bare rock below the vein cut yields nothing
        // (vein-only mode). The vein mask bakes in the depth-graded cut.
        if (G.DEV.veinOnly) {
          if (this.vein[id]) minerals += take * w.massPerCell * rich * rich * w.mineralValue * pay;
        } else {
          minerals += take * w.massPerCell * (0.015 + (this.vein[id] ? rich * rich * w.mineralValue : 0)) * pay;
        }
        if (this.crystal[id]) crystals += take * w.crystalPerCell * (0.4 + rich) * pay;
        if (this.special[id]) catalyst += take * w.catalystPerCell * (0.5 + rich) * pay;
      }
    }
    return { minerals, crystals, catalyst, blocked };
  };

  // Is the nearest cell to a world point obsidian (and still solid)?
  World.prototype.obsidianAt = function (wx, wy) {
    const gi = U.clamp(Math.round((wx + this.radius) / this.cell), 0, this.NX);
    const gj = U.clamp(Math.round((wy + this.radius) / this.cell), 0, this.NY);
    const id = gj * this.P + gi;
    return this.obsidian[id] === 1 && this.density[id] > this.cfg.threshold;
  };

  // Sweep a segment against intact glass, using the same half-cell boundary
  // as obsidianAt. Expand each cell by the hull radius for movement or drilling.
  // Only inspect the small grid rectangle crossed by this frame's step or beam.
  World.prototype.firstObsidian = function (x0, y0, x1, y1, padding = 0) {
    const dx = x1 - x0, dy = y1 - y0;
    const half = this.cell / 2, extent = half + padding;
    const i0 = Math.max(0, Math.ceil((Math.min(x0, x1) + this.radius - extent) / this.cell));
    const i1 = Math.min(this.NX, Math.floor((Math.max(x0, x1) + this.radius + extent) / this.cell));
    const j0 = Math.max(0, Math.ceil((Math.min(y0, y1) + this.radius - extent) / this.cell));
    const j1 = Math.min(this.NY, Math.floor((Math.max(y0, y1) + this.radius + extent) / this.cell));
    let first = Infinity, hit = null;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const id = j * this.P + i;
        if (!this.obsidian[id] || this.density[id] <= this.cfg.threshold) continue;
        const x = this.worldX(i), y = this.worldY(j);
        // An older save may overlap the new hull margin. Allow backing out.
        if (padding && Math.abs(x - x0) <= extent && Math.abs(y - y0) <= extent &&
            (x - x0) * dx + (y - y0) * dy <= 0) continue;
        // Clip the segment to the cell on both axes. The grid bounds above
        // already guarantee overlap on an axis with no motion.
        const tx = dx ? (x - x0) / dx : 0, ty = dy ? (y - y0) / dy : 0;
        const rx = dx ? extent / Math.abs(dx) : Infinity;
        const ry = dy ? extent / Math.abs(dy) : Infinity;
        const enterX = tx - rx, enterY = ty - ry;
        const enter = Math.max(0, enterX, enterY);
        if (enter >= first || enter > Math.min(1, tx + rx, ty + ry)) continue;
        first = enter;
        // The last slab entered gives the glass face normal. A corner hit
        // uses the bisector so the reflected ray leaves both faces.
        const corner = Math.abs(enterX - enterY) < 1e-9;
        const unit = corner ? Math.SQRT1_2 : 1;
        hit = {
          x: U.clamp(x0 + dx * enter, x - half, x + half),
          y: U.clamp(y0 + dy * enter, y - half, y + half),
          nx: corner || enterX > enterY ? -Math.sign(dx) * unit : 0,
          ny: corner || enterY > enterX ? -Math.sign(dy) * unit : 0,
        };
      }
    }
    return hit;
  };

  World.prototype.obsidianBetween = function (x0, y0, x1, y1) {
    return this.firstObsidian(x0, y0, x1, y1) !== null;
  };

  World.prototype.densityAt = function (wx, wy) {
    if (wx * wx + wy * wy > this.radius * this.radius) return 1;
    const cell = this.cell,
      R = this.radius,
      P = this.P;
    const gx = (wx + R) / cell,
      gy = (wy + R) / cell;
    let i0 = Math.floor(gx),
      j0 = Math.floor(gy);
    if (i0 < 0 || j0 < 0 || i0 >= this.NX || j0 >= this.NY) return 1;
    const fx = gx - i0,
      fy = gy - j0;
    const d = this.density;
    const a = d[j0 * P + i0],
      b = d[j0 * P + i0 + 1];
    const c = d[(j0 + 1) * P + i0],
      e = d[(j0 + 1) * P + i0 + 1];
    return U.lerp(U.lerp(a, b, fx), U.lerp(c, e, fx), fy);
  };

  // Cell richness at a world point (nearest cell).
  World.prototype.richnessAt = function (wx, wy) {
    const gi = U.clamp(Math.round((wx + this.radius) / this.cell), 0, this.NX);
    const gj = U.clamp(Math.round((wy + this.radius) / this.cell), 0, this.NY);
    return this.richness[gj * this.P + gi];
  };

  World.prototype.carvedFraction = function () {
    return this.solidTotal > 0 ? U.clamp(this.removedTotal / this.solidTotal, 0, 1) : 0;
  };

  // ---- rendering: marching-squares contours + textured dots ----
  // Precompute the clockwise polygon for each corner mask. Vertices 0..3 are
  // corners starting at top left, 4..7 are crossings on the following edges.
  const cellPolygons = Array.from({ length: 16 }, (_, mask) => {
    const polygon = [];
    for (let i = 0; i < 4; i++) {
      const solid = !!(mask & (1 << i));
      const next = !!(mask & (1 << ((i + 1) % 4)));
      if (solid) polygon.push(i);
      if (solid !== next) polygon.push(4 + i);
    }
    return polygon;
  });

  function addRockPolygon(fill, contour, polygon, xs, ys) {
    let prev = polygon[polygon.length - 1];
    fill.moveTo(xs[polygon[0]], ys[polygon[0]]);
    for (let k = 0; k < polygon.length; k++) {
      const v = polygon[k];
      if (k) fill.lineTo(xs[v], ys[v]);
      // Only the spans between crossings are exposed rock, including the
      // closing edge when the first and last vertices are both crossings.
      if (prev >= 4 && v >= 4) {
        contour.moveTo(xs[prev], ys[prev]);
        contour.lineTo(xs[v], ys[v]);
      }
      prev = v;
    }
    fill.closePath();
  }

  // The light haze begins beyond both the cutter and the scanner.
  function fogRadii(cell, scannerRange) {
    const cfg = G.CFG;
    const range = Math.max(cfg.scanner.base0, scannerRange || 0);
    const reach = cfg.player.radius0 + cfg.laser.range0 + cfg.laser.carveR0;
    const clear = Math.max(reach, range + cell * 2);
    return { clear, edge: clear + Math.max(cfg.base.range0 * 0.72, range * 0.5) };
  }

  World.prototype.render = function (ctx, cam, vw, vh, time, scan, chart = false, light = null, chartInks = null) {
    const T = this.cfg.threshold,
      cell = this.cell,
      R = this.radius,
      P = this.P,
      d = this.density;
    const tl = cam.screenToWorld(0, 0, vw, vh);
    const br = cam.screenToWorld(vw, vh, vw, vh);
    const minWX = Math.min(tl.x, br.x),
      maxWX = Math.max(tl.x, br.x);
    const minWY = Math.min(tl.y, br.y),
      maxWY = Math.max(tl.y, br.y);
    // Haze is translucent. Always draw the full viewport, even at low charge.
    const left = U.clamp(Math.floor((minWX + R) / cell) - 1, 0, this.NX);
    const right = U.clamp(Math.ceil((maxWX + R) / cell) + 1, 0, this.NX);
    const step = Math.max(1, Math.ceil((right - left) / this.cfg.maxRenderCells));
    // Keep the falloff fixed to the rock as the camera moves. Include enough
    // offscreen samples to keep the viewport edges from casting a false glow.
    // The chart has artificial edges where survey coverage ends.
    const blur = chart || !G.CFG.render.glow ? 0 :
      Math.min(32, cell * cam.scale * (G.DEV.bloom ? 1.8 : 1.1) * G.DEV.glow);
    const pad = 1 + Math.ceil(1.6 * blur / (cell * cam.scale));
    const i0 = Math.max(0, Math.floor((minWX + R) / cell) - pad);
    const i1 = Math.min(this.NX, Math.ceil((maxWX + R) / cell) + pad);
    const j0 = Math.max(0, Math.floor((minWY + R) / cell) - pad);
    const j1 = Math.min(this.NY, Math.ceil((maxWY + R) / cell) + pad);
    // Anchor the sample lattice to fixed step multiples so the terrain doesn't
    // shimmer / re-fragment as the camera pans. Fill and contour share this same
    // lattice so the dark fill and the glowing edge always trace the same cells
    // (otherwise the fill drifts out of sync with the outline on wide screens).
    const ci0 = Math.floor(i0 / step) * step, ci1 = Math.min(this.NX, Math.ceil(i1 / step) * step);
    const cj0 = Math.floor(j0 / step) * step, cj1 = Math.min(this.NY, Math.ceil(j1 / step) * step);
    const COL = G.CFG.COL;
    const camx = cam.x,
      camy = cam.y,
      scale = cam.scale,
      hw = vw * 0.5,
      hh = vh * 0.5;

    // Merge only solid interiors. Every boundary uses the same vertices for
    // fill and outline, even when a wide view uses a coarser sampling step.
    const xs = new Float64Array(8), ys = new Float64Array(8);
    const rockPath = new Path2D();
    const cont = new Path2D();
    let hasEdge = false;
    for (let j = cj0; j < cj1; j += step) {
      const jj = Math.min(j + step, this.NY);
      const sj0 = hh + (this.worldY(j) - camy) * scale;
      const sj1 = hh + (this.worldY(jj) - camy) * scale;
      const rowH = sj1 - sj0;
      let runX0 = null,
        runX1 = -1; // horizontal run of filled cells -> one merged rect
      for (let i = ci0; i < ci1; i += step) {
        const ii = Math.min(i + step, this.NX);
        const va = d[j * P + i],
          vb = d[j * P + ii],
          vc = d[jj * P + ii],
          vd = d[jj * P + i];
        const c0 = va > T,
          c1 = vb > T,
          c2 = vc > T,
          c3 = vd > T;
        const mask = (c0 ? 1 : 0) | (c1 ? 2 : 0) | (c2 ? 4 : 0) | (c3 ? 8 : 0);
        const si0 = hw + (this.worldX(i) - camx) * scale;
        const si1 = hw + (this.worldX(ii) - camx) * scale;
        // fully-solid interior: extend the merged run, no edge to draw here
        if (mask === 15) {
          if (runX0 === null) runX0 = si0;
          runX1 = si1;
          continue;
        }
        if (runX0 !== null) {
          rockPath.rect(runX0, sj0, runX1 - runX0, rowH);
          runX0 = null;
        }
        if (mask === 0) continue;
        hasEdge = true;

        // Interpolate shared edges in the same direction in adjacent cells.
        xs[0] = xs[3] = xs[7] = si0;
        xs[1] = xs[2] = xs[5] = si1;
        ys[0] = ys[1] = ys[4] = sj0;
        ys[2] = ys[3] = ys[6] = sj1;
        if (c0 !== c1) xs[4] = si0 + (si1 - si0) * ((T - va) / (vb - va));
        if (c1 !== c2) ys[5] = sj0 + (sj1 - sj0) * ((T - vb) / (vc - vb));
        if (c2 !== c3) xs[6] = si0 + (si1 - si0) * ((T - vd) / (vc - vd));
        if (c3 !== c0) ys[7] = sj0 + (sj1 - sj0) * ((T - va) / (vd - va));

        // Opposite solid corners form two separate rocks if the centre is open.
        if ((mask === 5 || mask === 10) && (va + vb + vc + vd) / 4 <= T) {
          const first = mask === 5 ? 1 : 2;
          addRockPolygon(rockPath, cont, cellPolygons[first], xs, ys);
          addRockPolygon(rockPath, cont, cellPolygons[first << 2], xs, ys);
        } else {
          addRockPolygon(rockPath, cont, cellPolygons[mask], xs, ys);
        }
      }
      if (runX0 !== null) rockPath.rect(runX0, sj0, runX1 - runX0, rowH);
    }

    // Paint the dark interior. The shadow of the air mask falls only inside
    // rock, giving a continuous hot edge even on the smallest fractured faces.
    // One blur per frame, before the scanner so the pellets stay crisp.
    const inks = chart ? chartInks : light ? G.Regions.inks(this, ctx, cam, vw, vh) : null;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = G.DEV.invertTerrain && !chart ? COL.rockAlt : inks ? inks.rock : COL.rock;
    ctx.fill(rockPath);
    if ((inks && !chart) || (hasEdge && blur > 0.1)) ctx.clip(rockPath);
    if (inks && !chart && !G.DEV.invertTerrain) G.Regions.strata(this, ctx, cam, vw, vh);
    if (hasEdge && blur > 0.1) {
      const air = new Path2D(rockPath);
      air.rect(hw + (this.worldX(ci0) - camx) * scale, hh + (this.worldY(cj0) - camy) * scale,
        (ci1 - ci0) * cell * scale, (cj1 - cj0) * cell * scale);
      if (inks) {
        G.Regions.innerGlow(this, ctx, air, inks.glow, vw, vh, blur);
      } else {
        ctx.fillStyle = COL.line;
        ctx.shadowColor = "#ff7107" + (G.DEV.bloom ? "c4" : "86");
        ctx.shadowBlur = blur;
        ctx.fill(air, "evenodd");
      }
    }
    ctx.restore();

    // Material identity, including obsidian, comes only from an active scan.
    if (scan) this._scanner(ctx, scan, cam, vw, vh, time);
    // Additional scanner reveals from try-it Scanner Array structures (drawn on
    // top so they layer cleanly with the player's own scope).
    if (this._extraScans) for (const s of this._extraScans) this._scanner(ctx, s, cam, vw, vh, time);

    // Textured dots in open caverns only.
    this._renderDots(ctx, cam, vw, vh, minWX, maxWX, minWY, maxWY, time, light);

    // Round the ends of adjacent segments so diagonal joints stay closed.
    ctx.save();
    ctx.lineWidth = 1;
    ctx.lineCap = "round";
    ctx.strokeStyle = inks ? inks.lip : blur > 0.1 ? COL.bright : COL.line;
    ctx.shadowBlur = 0;
    ctx.stroke(cont);
    ctx.restore();
  };

  // A single low-opacity pass leaves the working end of the cutter clear.
  World.prototype.drawFog = function (ctx, cam, vw, vh, player, scannerRange) {
    const at = cam.worldToScreen(player.x, player.y, vw, vh);
    const { clear, edge } = fogRadii(this.cell, scannerRange);
    if (edge === Infinity) return;
    const fog = ctx.createRadialGradient(at.x, at.y, clear * cam.scale,
      at.x, at.y, edge * cam.scale);
    fog.addColorStop(0, "rgba(65,31,8,0)");
    fog.addColorStop(0.22, "rgba(65,31,8,0.12)");
    fog.addColorStop(0.48, "rgba(32,16,5,0.42)");
    fog.addColorStop(0.76, "rgba(14,9,5,0.87)");
    fog.addColorStop(1, "#0b0704");
    ctx.save();
    ctx.globalAlpha = G.CFG.render.fogOpacity;
    ctx.globalCompositeOperation = "source-over";
    ctx.shadowBlur = 0;
    ctx.fillStyle = fog;
    ctx.fillRect(-3, -3, vw + 6, vh + 6); // include any small camera kick
    ctx.restore();
  };

  // Vein scanner: mark each vein cell within scan range around the ship with a
  // type-distinct glyph — tinted diamond (minerals), pale shard (crystal), white
  // sparkle (catalyst), violet slash (obsidian). Sampling tracks zoom to keep
  // dot density consistent across screen sizes.
  // scan = { px, py, range } in world units (range Infinity = whole view).
  World.prototype._scanner = function (ctx, scan, cam, vw, vh, time) {
    if (!(scan.range > 0)) return;
    const P = this.P,
      d = this.density,
      th = this.cfg.threshold,
      cell = this.cell,
      R = this.radius;
    const COL = G.CFG.COL;
    const camx = cam.x,
      camy = cam.y,
      scale = cam.scale,
      hw = vw * 0.5,
      hh = vh * 0.5;
    const tl = cam.screenToWorld(0, 0, vw, vh),
      br = cam.screenToWorld(vw, vh, vw, vh);
    const { px, py, range: rng } = scan, rng2 = rng * rng;
    // Only visit the intersection of the viewport and the active scanner.
    let i0 = U.clamp(Math.floor((Math.max(tl.x, px - rng) + R) / cell), 0, this.NX);
    const i1 = U.clamp(Math.floor((Math.min(br.x, px + rng) + R) / cell) + 1, 0, this.NX + 1);
    let j0 = U.clamp(Math.floor((Math.max(tl.y, py - rng) + R) / cell), 0, this.NY);
    const j1 = U.clamp(Math.floor((Math.min(br.y, py + rng) + R) / cell) + 1, 0, this.NY + 1);
    const sStep = Math.max(1, Math.round(G.CFG.scanner.samplepx / (cell * scale)));
    i0 = Math.floor(i0 / sStep) * sStep; // snap lattice -> stable while panning
    j0 = Math.floor(j0 / sStep) * sStep;
    ctx.save();
    ctx.shadowBlur = 0;
    for (let j = j0; j < j1; j += sStep) {
      const wy = this.worldY(j);
      const sy = (hh + (wy - camy) * scale) | 0;
      if (sy < -4 || sy > vh + 4) continue;
      for (let i = i0; i < i1; i += sStep) {
        const id = j * P + i;
        if (d[id] <= th) continue;
        const rich = this.richness[id];
        const isCry = this.crystal[id],
          isCat = this.special[id];
        if (!this.vein[id] && !isCry && !isCat && !this.obsidian[id]) continue;
        const wx = this.worldX(i);
        // Soft edge: solid near the ship, then thin out (spotty) and dim toward
        // the rim, like the scan struggles to read deeper rock farther out.
        let fade = 1;
        if (rng2 !== Infinity) {
          const dx = wx - px,
            dy = wy - py;
          const dd2 = dx * dx + dy * dy;
          if (dd2 > rng2) continue;
          const t = Math.sqrt(dd2) / rng; // 0 at ship .. 1 at the rim
          if (t > 0.45) {
            fade = 1 - (t - 0.45) / 0.55; // 1 -> 0 across the outer band
            // drop more dots the closer to the rim (per-cell stable -> no flicker)
            if (U.hash2(i, j, this.seed + 23) > 0.12 + 0.88 * fade) continue;
          }
        }
        const dim = 0.3 + 0.7 * fade;
        const sx = (hw + (wx - camx) * scale) | 0;
        if (sx < -4 || sx > vw + 4) continue;
        if (this.obsidian[id]) {
          // Diagonal facets distinguish glass from the upright crystal glyph.
          const glint = G.DEV.reducedMotion ? 0 : 0.16 * Math.sin(time * 2.2 + i * 1.7 + j * 2.3);
          ctx.globalAlpha = (0.78 + glint) * dim;
          ctx.fillStyle = COL.obsidian;
          ctx.fillRect(sx - 1, sy + 1, 1, 1);
          ctx.fillRect(sx, sy, 1, 1);
          ctx.fillRect(sx + 1, sy - 1, 1, 1);
        } else if (isCat) {
          // catalyst: bright white sparkle that twinkles
          const tw = 0.55 + 0.45 * Math.sin(time * 5 + i * 2.3 + j * 1.7);
          ctx.globalAlpha = (0.4 + 0.6 * tw) * dim;
          ctx.fillStyle = G.Regions.ore(this, wx, wy, "catalyst");
          ctx.fillRect(sx, sy - 1, 1, 3);
          ctx.fillRect(sx - 1, sy, 3, 1);
          if (tw > 0.45) {
            ctx.fillRect(sx - 1, sy - 1, 1, 1);
            ctx.fillRect(sx + 1, sy - 1, 1, 1);
            ctx.fillRect(sx - 1, sy + 1, 1, 1);
            ctx.fillRect(sx + 1, sy + 1, 1, 1);
          }
        } else if (isCry) {
          // crystal: pale vertical shard
          ctx.globalAlpha = (0.5 + 0.4 * Math.min(1, rich + 0.3)) * dim;
          ctx.fillStyle = G.Regions.ore(this, wx, wy, "crystal");
          ctx.fillRect(sx, sy - 2, 1, 5);
          ctx.fillRect(sx - 1, sy, 1, 1);
          ctx.fillRect(sx + 1, sy, 1, 1);
        } else {
          // mineral: local diamond, brighter with richness
          ctx.globalAlpha = Math.min(0.9, 0.32 + rich * rich * 0.9) * dim;
          ctx.fillStyle = G.Regions.ore(this, wx, wy);
          ctx.fillRect(sx, sy - 1, 1, 1);
          ctx.fillRect(sx - 1, sy, 3, 1);
          ctx.fillRect(sx, sy + 1, 1, 1);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  };

  // World-anchored dust and stars in cleared caverns only.
  World.prototype._renderDots = function (ctx, cam, vw, vh, minWX, maxWX, minWY, maxWY, time, light) {
    const sc = cam.scale;
    if (sc < 0.25) return; // zoomed too far out; dots would be clutter
    const COL = G.CFG.COL;
    const T = this.cfg.threshold;
    const sp = 14; // world-unit spacing between dot anchors
    const R2 = this.radius * this.radius;
    const seed = this.seed;
    const ax0 = Math.floor(minWX / sp) - 1,
      ax1 = Math.ceil(maxWX / sp) + 1;
    const ay0 = Math.floor(minWY / sp) - 1,
      ay1 = Math.ceil(maxWY / sp) + 1;
    for (let ay = ay0; ay <= ay1; ay++) {
      for (let ax = ax0; ax <= ax1; ax++) {
        const h = U.hash2(ax, ay, seed + 5);
        if (h > 0.5) continue;
        const wx = (ax + U.hash2(ax, ay, seed + 11)) * sp;
        const wy = (ay + U.hash2(ax, ay, seed + 13)) * sp;
        if (wx * wx + wy * wy > R2) continue;
        const dens = this.densityAt(wx, wy);
        const { x: sx, y: sy } = cam.worldToScreen(wx, wy, vw, vh);
        if (sx <= -1 || sy <= -1 || sx >= vw || sy >= vh) continue;
        // Only the open caverns are textured: faint drifting dust + a few stars.
        // What's buried in the rock is hidden unless the Vein Scanner reveals it.
        if (dens <= T) {
          if (h < 0.06) {
            ctx.fillStyle = light?.glow || COL.bright;
            ctx.globalAlpha = G.DEV.reducedMotion ? 0.6 : 0.6 + 0.3 * Math.sin(time * 1.3 + ax * 3.1 + ay);
            ctx.fillRect(sx, sy, 1, 1);
            ctx.globalAlpha = 1;
          } else if (h < 0.28) {
            ctx.fillStyle = light?.dust || COL.dim;
            ctx.fillRect(sx, sy, 1, 1);
          }
        }
      }
    }
  };

  G.World = World;
})(window.G);
