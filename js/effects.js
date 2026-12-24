// Presentation only. Cargo changes hands in Game.settleCargo before any of this runs.
(function (G) {
  "use strict";
  const { clamp, lerp, mulberry32, TAU } = G.util;
  const { COL, haul, flight } = G.CFG;

  function startHaul(game, cargo, destination = game.base) {
    const { m, c, k } = cargo;
    const total = m + c + k;
    if (!total) return null;
    const weight = Math.sqrt(Math.min(1, total / haul.limit));
    const quiet = G.DEV.reducedMotion;
    const random = mulberry32(game.world.seed ^ Math.floor(total * 31) ^ (game.tripCount || 0));
    const amounts = [m, c, k];
    const types = amounts.map((v, i) => v > 0 ? i : -1).filter(i => i >= 0);
    const count = Math.max(types.length, Math.min(quiet ? 5 : haul.limit, Math.round(total)));
    const duration = quiet ? 0.42 : lerp(haul.smallSeconds, haul.largeSeconds, weight);
    const flightTime = Math.min(duration, .48 + weight * .34);
    const shards = [];
    // Keep the colours in proportion. Deal one piece to each resource first,
    // then give each remaining piece to the most under-represented material.
    const counts = amounts.map(v => v > 0 ? 1 : 0);
    const shares = amounts.map(v => v / total * count);
    for (let i = types.length; i < count; i++) {
      counts[types.reduce((a, b) => shares[a] - counts[a] >= shares[b] - counts[b] ? a : b)]++;
    }
    const unused = counts.slice();
    for (let i = 0; i < count; i++) {
      const roll = random() * (count - i);
      const type = roll < unused[0] ? 0 : roll < unused[0] + unused[1] ? 1 : 2;
      unused[type]--;
      const delay = (duration - flightTime) * i / Math.max(1, count - 1);
      const travel = count === 1 ? duration : flightTime * (i === count - 1 ? 1 : .72 + random() * .28);
      const side = i % 2 ? 1 : -1;
      shards.push({
        type, delay, travel, radius: (i % 5 ? 1.2 : 2.2) + random() * .9,
        bow: side * (quiet ? 3 : (7 + random() * 29) * (1 + weight * .72)),
        spread: (random() - .5) * 22, x: null, y: null,
      });
    }
    G.Audio?.dock(m, c, k, duration);
    return { shards, age: 0, duration, weight, quiet, destination,
      remaining: amounts, counts, perPiece: amounts.map((n, i) => n / (counts[i] || 1)) };
  }

  function updateHaul(game, dt) {
    const h = game.haul;
    if (!h) return;
    h.age += dt;
    for (const shard of h.shards) {
      if (shard.x === null && h.age >= shard.delay) {
        // Emit from the moving hull, then keep the path fixed in world space.
        shard.x = game.player.x;
        shard.y = game.player.y;
      }
      if (!shard.landed && h.age >= shard.delay + shard.travel) {
        shard.landed = true;
        const i = shard.type;
        h.counts[i]--;
        h.remaining[i] = h.perPiece[i] * h.counts[i];
      }
    }
    if (h.age > h.duration + 0.42) game.haul = null;
  }

  const colours = [COL.mineralDot, COL.crystalDot, COL.catalystDot];
  function drawHaul(ctx, game) {
    const h = game.haul;
    if (!h) return;
    const { cam, iw, ih } = game, base = h.destination;
    const end = cam.worldToScreen(base.x, base.y, iw, ih);
    const scale = clamp(cam.scale, 0.86, 1.36);
    const quiet = h.quiet || G.DEV.reducedMotion;
    const glow = G.DEV.bloom ? 1.65 : 1;
    ctx.save();
    ctx.translate(end.x, end.y);
    ctx.globalCompositeOperation = "lighter";
    for (const s of h.shards) {
      if (s.x === null || s.landed) continue;
      const t = (h.age - s.delay) / s.travel;
      if (t < 0 || t > 1) continue;
      const dx = (s.x - base.x) * cam.scale, dy = (s.y - base.y) * cam.scale;
      const length = Math.hypot(dx, dy);
      const nx = length > 1 ? dx / length : 1, ny = length > 1 ? dy / length : 0;
      const colour = colours[s.type];
      const bow = s.bow * scale;
      // Tangent-aligned comet tails fan out, then accelerate into the dock.
      function path(u) {
        const arc = u * (1 - u) * 4;
        const along = length * (1 - u * u) + arc * (s.spread * scale + (length < 30 ? 18 : 0));
        const across = bow * arc + s.spread * (1 - u) * .3;
        return { x: nx * along - ny * across, y: ny * along + nx * across };
      }
      const p = path(t);
      if (!quiet) {
        const tail = path(Math.max(0, t - 0.075));
        ctx.globalAlpha = 0.44;
        ctx.shadowBlur = 0;
        ctx.strokeStyle = colour;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      ctx.fillStyle = ctx.shadowColor = colour;
      ctx.shadowBlur = 4 * glow;
      ctx.globalAlpha = quiet ? 0.66 : 0.94;
      const r = s.radius * scale;
      if (s.type === 2) {
        ctx.fillRect(p.x - r * 1.5, p.y - 0.8, r * 3, 1.6);
        ctx.fillRect(p.x - 0.8, p.y - r * 1.5, 1.6, r * 3);
      } else {
        const tall = s.type === 1 ? 1.65 : 1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - r * tall);
        ctx.lineTo(p.x + r, p.y);
        ctx.lineTo(p.x, p.y + r * tall);
        ctx.lineTo(p.x - r, p.y);
        ctx.fill();
      }
    }
    const finish = (h.age - h.duration) / 0.42;
    const light = clamp((h.age / h.duration - 0.32) * 6, 0, 1) * (1 - Math.max(0, finish));
    if (light > 0) {
      const r = Math.max((base.r || 10) * cam.scale, 9);
      ctx.globalAlpha = light * (quiet ? 0.18 : .25 + .48 * h.weight);
      ctx.shadowBlur = 8 * glow;
      ctx.shadowColor = COL.bright;
      ctx.fillStyle = COL.beam;
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.48 + h.weight * 0.2), 0, TAU);
      ctx.fill();
      if (!quiet && finish >= 0 && h.shards.length >= 8) {
        const wave = r + (1 - (1 - finish) ** 3) * (15 + 30 * h.weight) * scale;
        ctx.strokeStyle = COL.bright;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, wave, 0, TAU);
        ctx.stroke();
        for (let i = 0; i < 12; i++) {
          const angle = TAU * i / 12, d = wave + 5 + (i % 2) * 4;
          ctx.fillRect(Math.cos(angle) * d - 1, Math.sin(angle) * d - 1, 2, 2);
        }
      }
    }
    ctx.restore();
  }

  function drawWake(ctx, game) {
    const trail = game.player._trail;
    if (!G.DEV.shipTrail || G.DEV.reducedMotion || trail.length < 2) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.globalCompositeOperation = "lighter";
    // The drive tints the wake as cruise takes over.
    const cruise = game.player.cruise || 0;
    ctx.strokeStyle = ctx.shadowColor = cruise > 0 ?
      "rgb(" + Math.round(255 - 134 * cruise) + "," + Math.round(154 + 77 * cruise) + "," + Math.round(54 + 152 * cruise) + ")" :
      COL.bright;
    ctx.shadowBlur = G.DEV.bloom ? 6 : 3;
    const project = p => game.cam.worldToScreen(p.x, p.y, game.iw, game.ih);
    let a = project(trail[0]);
    for (let i = 1; i < trail.length; i++) {
      const b = project(trail[i]);
      const u = 1 - trail[i].age / flight.trailSeconds;
      ctx.lineWidth = 0.6 + u * 2.3;
      ctx.globalAlpha = 0.76 * u * u;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      a = b;
    }
    ctx.restore();
  }

  // Group sustained and twin-beam contacts by material. Each response starts at
  // the actual hit and fans back towards the cutter, away from the struck face.
  function impact(game, x, y, angle, kind) {
    const p = game.player;
    if (G.DEV.reducedMotion || game.particles.length >= 240 || p._chipDelay[kind] > 0) return;
    p._chipDelay[kind] = kind === "glass" ? 0.18 : 0.095;
    const random = game._fxRandom || (game._fxRandom = mulberry32(game.world.seed ^ 0x43a113));
    const colour = kind === "glass" ? COL.obsidian :
      game.world.sites ? G.Regions.ore(game.world, x, y, kind === "ore" ? "crystal" : "ore") :
        kind === "ore" ? COL.beam : COL.line;
    const count = kind === "rock" ? 2 : 4;
    for (let i = 0; i < count; i++) {
      const direction = angle + Math.PI + (i % 2 ? 1 : -1) * (0.35 + random());
      const speed = (kind === "rock" ? 36 : 76) + random() * 55;
      const life = 0.13 + random() * 0.16;
      game.particles.push({ x, y, vx: Math.cos(direction) * speed, vy: Math.sin(direction) * speed,
        life, max: life, c: colour, size: i ? 1 : 2 });
    }
  }

  G.Effects = { startHaul, updateHaul, drawHaul, drawWake, impact };
})(window.G);
