// Visual geology only. No material, collision or survey data belongs here.
(function (G) {
  "use strict";
  const { hash2, TAU } = G.util;
  // Basin, Galleries, Freight, Fault, Outer Workings. Only scanner glyphs
  // and actual mining events use the brighter deposit colours.
  const palette = {
    rock: [0x190d05, 0x05202b, 0x171c0a, 0x1f0908, 0x0c132f],
    lip:  [0xffb757, 0x7cf9ed, 0xe2ed83, 0xff8154, 0xabbaff],
    glow: [0xff790e, 0x13d9ee, 0xb5d043, 0xff4524, 0x6984ff],
    air:  [0x0e0905, 0x030d16, 0x090f08, 0x100608, 0x05091a],
    // The small survey plot needs more contrast than a full-size wall.
    mapRock: [0xb96820, 0x1196ac, 0x889d2e, 0xc54324, 0x525bc0],
    mapAir: [0x45230c, 0x053d50, 0x2c3913, 0x4a1011, 0x171e54],
    ore: [0xffaa39, 0x43ffec, 0xe1ff56, 0xff6641, 0x869dff],
    crystal: [0xffdf96, 0x9dfff4, 0xeaff99, 0xffae79, 0xb7d9ff],
    catalyst: [0xfff6d8, 0xd7ffff, 0xf7ffd0, 0xffe2c2, 0xe6eeff],
  };
  function mix(colors, weights) {
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < colors.length; i++) {
      const c = colors[i], w = weights[i];
      r += (c >> 16) * w;
      g += ((c >> 8) & 255) * w;
      b += (c & 255) * w;
    }
    return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
  }
  const hex = c => "#" + c.toString(16).padStart(6, "0");

  function light(world, x, y) {
    const weights = world.regionWeights(x, y);
    const glow = hex(mix(palette.glow, weights));
    return { air: hex(mix(palette.air, weights)), glow, dust: glow + "73" };
  }

  // Small colour maps stay fixed to the rock as the ship flies. The
  // contour paths still come from the current, destructible density grid.
  const cache = new WeakMap(), mapCache = new WeakMap();
  const pitch = 20;
  function makePatterns(world, ctx, chart) {
    const n = 1 + Math.ceil(2 * world.radius / pitch);
    const weights = [], layers = {};
    const keys = chart ? { rock: "mapRock", lip: "lip", air: "mapAir" } : { rock: "rock", lip: "lip", glow: "glow" };
    for (const [key, color] of Object.entries(keys)) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = n;
      const brush = canvas.getContext("2d");
      layers[key] = { brush, pixels: brush.createImageData(n, n), colors: palette[color] };
    }
    const inks = Object.values(layers);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        world.regionWeights(i * pitch - world.radius, j * pitch - world.radius, weights);
        const at = (j * n + i) * 4;
        for (const layer of inks) {
          const c = mix(layer.colors, weights);
          const data = layer.pixels.data;
          data[at] = c >> 16;
          data[at + 1] = c >> 8 & 255;
          data[at + 2] = c & 255;
          data[at + 3] = 255;
        }
      }
    }
    const patterns = {};
    for (const [key, { brush, pixels }] of Object.entries(layers)) {
      brush.putImageData(pixels, 0, 0);
      patterns[key] = ctx.createPattern(brush.canvas, "no-repeat");
    }
    (chart ? mapCache : cache).set(world, patterns);
    return patterns;
  }

  function inks(world, ctx, cam, vw, vh, chart = false) {
    const p = (chart ? mapCache : cache).get(world) || makePatterns(world, ctx, chart);
    const s = cam.scale, corner = world.radius + pitch / 2;
    const matrix = { a: s * pitch, d: s * pitch, e: vw / 2 - (cam.x + corner) * s, f: vh / 2 - (cam.y + corner) * s };
    p.rock.setTransform(matrix);
    p.lip.setTransform(matrix);
    if (chart) p.air.setTransform(matrix);
    else p.glow.setTransform(matrix);
    return p;
  }

  function chartInks(world, ctx, cam, vw, vh) {
    return inks(world, ctx, cam, vw, vh, true);
  }

  // Canvas shadows take a single colour. Blur the air once for its alpha,
  // then tint it with the same world coordinates as the contour. The caller
  // clips the result to solid rock, including newly cut and very thin faces.
  const masks = new WeakMap();
  function innerGlow(world, ctx, air, tint, vw, vh, blur) {
    let mask = masks.get(world);
    if (!mask) {
      mask = document.createElement("canvas").getContext("2d");
      masks.set(world, mask);
    }
    const pad = Math.ceil(blur * 1.6);
    const w = vw + pad * 2, h = vh + pad * 2;
    if (mask.canvas.width !== w) mask.canvas.width = w;
    if (mask.canvas.height !== h) mask.canvas.height = h;
    mask.clearRect(0, 0, w, h);
    mask.save();
    mask.translate(pad, pad);
    mask.shadowColor = G.DEV.bloom ? "#000000c4" : "#00000086";
    mask.shadowBlur = blur;
    mask.fill(air, "evenodd");
    mask.shadowBlur = 0;
    mask.shadowColor = "transparent";
    mask.globalCompositeOperation = "source-in";
    mask.fillStyle = tint;
    mask.fillRect(0, 0, vw, vh);
    mask.restore();
    ctx.drawImage(mask.canvas, -pad, -pad);
  }

  // Rock is a continuous material in world space. Sample only the patches
  // near the camera, with a one-pixel gutter for filtering across boundaries.
  // None of this uses the density or ore grids. Live contours clip each cut.
  const { noise2, lerp } = G.util;
  const tiles = new WeakMap();
  const size = 128, texel = 1.25, span = size * texel;
  const fract = v => v - Math.floor(v);
  const ridge = (d, width) => Math.max(0, 1 - Math.abs(d) / width);

  // Perspective changes on adjacent cleavage planes give the cyan rock
  // faceted edges without placing free-standing crystals in the tunnels.
  function facet(x, y, seed) {
    const u = (x + y * .42) / 29, v = (y - x * .3) / 56;
    const i = Math.floor(u), j = Math.floor(v);
    let best = 10, second = 10, slope = 0;
    for (let a = i - 1; a <= i + 1; a++) {
      for (let b = j - 1; b <= j + 1; b++) {
        const dx = u - a - hash2(a, b, seed), dy = v - b - hash2(a, b, seed + 1);
        const d = dx * dx + dy * dy;
        if (d < best) {
          second = best;
          best = d;
          slope = Math.abs(dx + .4 * dy) * .7 + dy * .35 + .35 * hash2(a, b, seed + 9);
        } else if (d < second) second = d;
      }
    }
    return Math.max(0, slope + .42 * ridge(second - best, .035));
  }

  function rockTile(world, col, row) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size + 2;
    const ctx = canvas.getContext("2d");
    const pixels = ctx.createImageData(size + 2, size + 2), data = pixels.data;
    const seed = world.seed + 2917;
    const left = col * span, top = row * span;
    // Geology varies on a much larger scale than the texture. Interpolate
    // sixteen-pixel blocks, keeping a shared sample on every tile edge.
    const block = 16, side = size / block + 3, samples = [];
    for (let y = -1; y < side - 1; y++) {
      for (let x = -1; x < side - 1; x++) {
        samples.push(world.regionWeights(left + x * block * texel, top + y * block * texel));
      }
    }
    let at = 0;
    const weights = [];
    for (let j = -1; j <= size; j++) {
      const y = top + j * texel, v = j / block, fy = fract(v);
      for (let i = -1; i <= size; i++) {
        const x = left + i * texel, u = i / block, fx = fract(u);
        const index = (Math.floor(v) + 1) * side + Math.floor(u) + 1;
        const a = samples[index], b = samples[index + 1], c = samples[index + side], d = samples[index + side + 1];
        for (let k = 0; k < 5; k++) weights[k] = lerp(lerp(a[k], b[k], fx), lerp(c[k], d[k], fx), fy);
        const low = noise2(x / 86, y / 86, seed);
        const mid = noise2(x / 28, y / 28, seed + 1);
        const high = noise2(x / 8, y / 8, seed + 2);
        const grain = hash2(col * size + i, row * size + j, seed + 3);
        const field = low * .64 + mid * .25 + high * .11;
        const fleck = (grain - .5) * 3.5;
        let r = 0, g = 0, blue = 0;
        if (weights[0]) {
          // Folded ochre and fine sediment bands around the home pocket.
          const z = field * 7 + y / 112;
          const seam = ridge(fract(z) - .5, .055) * mid;
          const t = field * field + .14 * fract(z) + .20 * seam;
          r += weights[0] * (13 + 50 * t);
          g += weights[0] * (6 + 25 * t);
          blue += weights[0] * (3 + 8 * t);
        }
        if (weights[1]) {
          const face = facet(x, y, seed + 11);
          const t = face * (.16 + field * field);
          r += weights[1] * (3 + 9 * t);
          g += weights[1] * (12 + 88 * t);
          blue += weights[1] * (23 + 31 * mid + 62 * t);
        }
        if (weights[2]) {
          // Tilted beds of oxidised metal track the parallel haulways.
          const z = (x + .48 * y) / 37 + field * 1.85;
          const layers = fract(z) * .24 + .12 * fract(z * 3.7);
          const veins = ridge(fract(z * .5) - .38, .046) * (mid + .1);
          const t = (field * .45 + layers) * low;
          r += weights[2] * (11 + 60 * t + 57 * veins);
          g += weights[2] * (18 + 64 * t + 47 * veins);
          blue += weights[2] * (10 + 24 * t + 5 * veins);
        }
        if (weights[3]) {
          // A branching hot seam widens into pools and cools to dark basalt.
          const line = Math.abs(field - .49 + (grain - .5) * .007);
          const hot = ridge(line, .021) * (.17 + mid * .83);
          const heat = ridge(line, .084) ** 2;
          r += weights[3] * (17 + 15 * mid + 51 * heat + 125 * hot);
          g += weights[3] * (7 + 6 * high + 6 * heat + 55 * hot * hot);
          blue += weights[3] * (9 + 6 * low + 4 * hot);
        }
        if (weights[4]) {
          // Radiating indigo strata follow the shell, warped by local pressure.
          const z = Math.hypot(x, y) / 76 + 1.62 * low + .44 * mid + .09 * high;
          const seam = ridge(fract(z) - .38, .032) + .42 * ridge(fract(z) - .48, .04);
          const t = (.17 + .56 * fract(z) + .12 * fract(z * 4)) * field;
          r += weights[4] * (7 + 33 * t + 8 * seam);
          g += weights[4] * (11 + 34 * t + 28 * seam * mid);
          blue += weights[4] * (26 + 93 * t + 48 * seam * mid);
        }
        data[at++] = r + fleck;
        data[at++] = g + fleck;
        data[at++] = blue + fleck;
        data[at++] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    return canvas;
  }

  function strata(world, ctx, cam, vw, vh) {
    let bank = tiles.get(world);
    if (!bank) tiles.set(world, bank = new Map());
    const s = cam.scale, w = vw / (2 * s), h = vh / (2 * s);
    const extent = (size + 2) * texel * s;
    ctx.imageSmoothingEnabled = true;
    for (let j = Math.floor((cam.y - h) / span); j * span < cam.y + h; j++) {
      for (let i = Math.floor((cam.x - w) / span); i * span < cam.x + w; i++) {
        const key = j * 1024 + i;
        const tile = bank.get(key) || rockTile(world, i, j);
        bank.delete(key);
        bank.set(key, tile);
        const x = vw / 2 + (i * span - cam.x - texel * 1.5) * s;
        const y = vh / 2 + (j * span - cam.y - texel * 1.5) * s;
        ctx.drawImage(tile, x, y, extent, extent);
      }
    }
    // Keep at least one visible screen cached, including the widest dev zoom.
    const capacity = Math.max(96, (Math.ceil(2 * w / span) + 1) * (Math.ceil(2 * h / span) + 1));
    while (bank.size > capacity) bank.delete(bank.keys().next().value);
  }

  // Preserve material shapes while shifting their light into the local palette.
  function ore(world, x, y, kind = "ore") {
    if (!world?.sites) {
      const c = G.CFG.COL;
      return kind === "ore" ? c.mineralDot : kind === "crystal" ? c.crystalDot : c.catalystDot;
    }
    return hex(mix(palette[kind], world.regionWeights(x, y)));
  }

  function rim(world, ctx, cam, vw, vh) {
    const radius = world.radius * cam.scale;
    if (Math.hypot(Math.abs(cam.x * cam.scale) + vw / 2, Math.abs(cam.y * cam.scale) + vh / 2) < radius - 12) return;
    const centre = cam.worldToScreen(0, 0, vw, vh);
    ctx.save();
    ctx.fillStyle = "#03050b";
    ctx.beginPath();
    ctx.rect(-4, -4, vw + 8, vh + 8);
    ctx.moveTo(centre.x + radius, centre.y);
    ctx.arc(centre.x, centre.y, radius, 0, TAU);
    ctx.fill("evenodd");
    ctx.translate(centre.x, centre.y);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.strokeStyle = "#b2d6ff";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.setLineDash([3, 9]);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#8abcff91";
    ctx.beginPath();
    ctx.arc(0, 0, radius - 6, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  G.Regions = { light, inks, chartInks, innerGlow, ore, strata, rim };
})(window.G);
