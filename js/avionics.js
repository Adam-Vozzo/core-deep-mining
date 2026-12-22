// Flight symbology for the centre-out campaign. Presentation only: this reads
// the game, never writes to it. Every mark answers a real state or event, then
// settles or leaves. Nothing here loops.
(function (G) {
  "use strict";
  const { TAU, clamp, lerp, wrapAngle } = G.util;
  const { COL } = G.CFG;
  const teal = "#79e7ce", paper = "#ffe8b8";
  const REST = 0.42; // settled station linework stays quieter than the station
  const HULL = ["laserPower", "cargo", "energyCap", "homeNav", "cruiseDrive"];

  // One set of transition clocks per mission. A reload or reset brings a new
  // mission object, so work that was already finished never replays.
  const decks = new WeakMap();

  function campaign(game) {
    return !!game.mission && game.world.generator === 35;
  }

  // Keyed by hull ID, so each outpost comes online on its own.
  const site = hull => "outpost/" + hull.id;

  function modules(game, d) {
    const m = game.mission, list = game.factories.slice();
    if (game.shipyard) list.push(game.shipyard);
    if (m.rescued) list.push("04");
    d.outposts = G.Expedition.outposts(game);
    return list.concat(d.outposts.map(site));
  }

  function fittings(game) {
    const { levels, augments } = game.state;
    let n = 0;
    for (const id of HULL) n += levels[id] || 0;
    for (const id in augments) n += Number(augments[id]) || 0;
    return n;
  }

  function quarter(game, p = game.player) {
    return clamp(Math.floor(p.energy / game.stats.energyMax * 4), 0, 4);
  }

  function deckFor(game) {
    let d = decks.get(game.mission);
    if (d) return d;
    const p = game.player;
    d = {
      online: new Map(), outposts: [],
      fitted: fittings(game), refit: -Infinity,
      docked: p.nearBase, capture: -Infinity,
      quarter: quarter(game), tick: 0, tickAt: -Infinity,
      brownout: p.brownout, boot: -Infinity,
      cruise: 0, lockAt: -Infinity, dropAt: -Infinity, dropped: 0,
      full: false, fullAt: -Infinity,
      target: null, targetAt: -Infinity,
      reserve: null, sampled: -Infinity, estimated: -Infinity,
      phase: null,
    };
    for (const key of modules(game, d)) d.online.set(key, -Infinity);
    decks.set(game.mission, d);
    return d;
  }

  // 0..1 through a one-shot. Reduced motion lands on the final frame.
  function played(game, start, seconds) {
    return G.DEV.reducedMotion ? 1 : clamp((game.time - start) / seconds, 0, 1);
  }
  const ease = t => 1 - (1 - t) ** 3;

  // Only confirmed contacts get a bracket. An unheard 04 or a wreck still in
  // rock must stay the pilot's discovery. Expedition frames the tracked target
  // itself, so leave that one alone.
  function acquire(game) {
    const { player: p, mission: m } = game;
    if (p.brownout) return null;
    const wreck = game._nearestWreck(p.x, p.y);
    if (wreck) return m.pin === "search" && G.Expedition.searchTarget(game) === wreck ? null : { body: wreck, kind: "wreck" };
    if (m.rescued || !m.heard) return null;
    if (m.linked) return { body: m.bot, kind: "tow" };
    return Math.hypot(p.x - m.bot.x, p.y - m.bot.y) <= G.CFG.expedition.contactRange &&
      !G.Expedition.guidance(game).targets.includes("rescue") ?
      { body: m.bot, kind: "survey" } : null;
  }

  // Charge needed to get home, as a fraction of the tank. Same margin as the
  // written warning, so the fill meets the mark as "Turn back" appears.
  function homeReserve(game) {
    const p = game.player;
    if (!game.state.levels.homeNav || p.nearBase || p.rechargeSource || p.brownout) return null;
    const route = G.UI.homeEstimate(game);
    if (route.blocked) return null;
    return clamp(route.reserve / game.stats.energyMax, 0, 1);
  }

  function sample(game, d) {
    const now = game.time;
    if (now - d.sampled < 0.09) return;
    d.sampled = now;
    if (G.UI?.open) return; // hold purchases until the pilot can see them land
    for (const key of modules(game, d)) if (!d.online.has(key)) d.online.set(key, now);
    const fitted = fittings(game);
    if (fitted > d.fitted) d.refit = now;
    d.fitted = fitted;

    const next = acquire(game);
    if (next?.kind !== d.target?.kind || (next?.kind === "wreck" && next.body !== d.target.body)) d.targetAt = now;
    d.target = next;
    if (now - d.estimated >= 0.5 || game.player.rechargeSource) {
      d.estimated = now;
      d.reserve = homeReserve(game);
    }
  }

  function watchShip(game, d) {
    const p = game.player, now = game.time;
    if (p.nearBase && !d.docked) d.capture = now;
    d.docked = p.nearBase;
    if (d.brownout && !p.brownout) d.boot = now;
    d.brownout = p.brownout;
    const q = quarter(game);
    if (q !== d.quarter) {
      d.tick = Math.max(q, d.quarter); // the graduation the fill just crossed
      d.tickAt = now;
      d.quarter = q;
    }
    const full = p.cargoLoad >= game.stats.cargoCapacity * 0.985;
    if (full && !d.full) d.fullAt = now;
    d.full = full;
    if (p.cruise >= 1 && d.cruise < 1) d.lockAt = now;
    if (!p.cruise && d.cruise) {
      d.dropAt = now;
      d.dropped = d.cruise;
    }
    d.cruise = p.cruise;
  }

  // ---- drawing ----
  function lines(ctx, points) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 4) {
      ctx.moveTo(points[i], points[i + 1]);
      ctx.lineTo(points[i + 2], points[i + 3]);
    }
    ctx.stroke();
  }

  // Corner brackets leave the middle of every side open. `clear` drops any
  // corner that would land on the station itself.
  function brackets(ctx, x, y, half, arm, clear = 0) {
    ctx.beginPath();
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const cx = x + sx * half, cy = y + sy * half;
        if (clear && Math.hypot(cx, cy) < clear) continue;
        ctx.moveTo(cx - sx * arm, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy - sy * arm);
      }
    }
    ctx.stroke();
  }

  // Everything outside a shape stays drawable. Successive cut-outs intersect.
  function cutOut(ctx, game, shape) {
    ctx.beginPath();
    ctx.rect(-4, -4, game.iw + 8, game.ih + 8);
    shape();
    ctx.clip("evenodd");
  }

  function protectBeams(ctx, game) {
    for (const beam of game.player.beams) {
      const a = game.cam.worldToScreen(beam.x1, beam.y1, game.iw, game.ih);
      const b = game.cam.worldToScreen(beam.x2, beam.y2, game.iw, game.ih);
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const ux = (b.x - a.x) / length * 6, uy = (b.y - a.y) / length * 6;
      cutOut(ctx, game, () => {
        ctx.moveTo(a.x - uy, a.y + ux);
        ctx.lineTo(b.x + ux - uy, b.y + uy + ux);
        ctx.lineTo(b.x + ux + uy, b.y + uy - ux);
        ctx.lineTo(a.x + uy, a.y - ux);
        ctx.closePath();
      });
    }
  }

  // Service run from the station to a distant module: one straight leg and one
  // 45 degree leg, like a drawing. Runs to the south leave the lane open.
  function serviceRun(x, y) {
    const side = x < 0 ? -1 : 1;
    const steep = Math.abs(y) > Math.abs(x) * 1.5;
    const sx = !steep ? side * 44 : y > 0 ? side * 24 : 0;
    const sy = !steep ? 0 : y > 0 ? 36 : -38;
    const dx = x - sx, dy = y - sy;
    const flat = Math.abs(dx) > Math.abs(dy);
    return [[sx, sy],
      flat ? [x - Math.sign(dx) * Math.abs(dy), sy] : [sx, y - Math.sign(dy) * Math.abs(dx)],
      [x, y]];
  }

  function drawRun(ctx, points, pad, amount) {
    let total = -pad;
    for (let i = 1; i < points.length; i++) {
      total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    }
    if (total < 6) return; // docked right alongside
    let left = total * amount;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length && left > 0; i++) {
      const [ax, ay] = points[i - 1], [bx, by] = points[i];
      const length = Math.hypot(bx - ax, by - ay);
      if (!length) continue;
      const t = Math.min(1, left / length);
      ctx.lineTo(ax + (bx - ax) * t, ay + (by - ay) * t);
      left -= length;
    }
    ctx.stroke();
    ctx.fillRect(points[0][0] - 1.5, points[0][1] - 1.5, 3, 3);
  }

  // A module first gets its line, then its brackets close, then it goes quiet.
  function commission(game, d, key) {
    const start = d.online.get(key);
    if (start === undefined) return null;
    const settle = played(game, start + 0.9, 0.7);
    return {
      line: ease(played(game, start, 0.55)),
      lock: ease(played(game, start + 0.4, 0.4)),
      alpha: lerp(1, REST, settle),
    };
  }

  function drawModule(game, ctx, d, module, color, half, arm, name) {
    const on = commission(game, d, module);
    if (!on) return;
    const x = module.x - game.base.x, y = module.y - game.base.y;
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.globalAlpha = on.alpha;
    drawRun(ctx, serviceRun(x, y), half, on.line);
    if (!on.lock) return;
    ctx.globalAlpha = on.alpha * on.lock;
    brackets(ctx, x, y, half + (1 - on.lock) * 14, arm, 48);
    if (name === "FACTORY") {
      for (let i = -1; i <= 1; i++) ctx.fillRect(x + i * 6 - 1.5, y + half - 1, 3, 1);
    }
    if (on.lock === 1 && game.player.nearBase && game.iw >= 300) {
      ctx.globalAlpha = Math.max(0.72, on.alpha);
      ctx.fillText(name, x, y + half + 9);
    }
  }

  function drawStation(game, ctx, d) {
    const s = game.cam.scale, range = game.stats.baseRange;
    const at = game.cam.worldToScreen(game.base.x, game.base.y, game.iw, game.ih);
    const reach = (range + 48) * s;
    if (at.x < -reach || at.y < -reach || at.x > game.iw + reach || at.y > game.ih + reach) return;
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(s, s);
    ctx.lineWidth = 1;
    ctx.font = "bold 8px monospace";
    ctx.textAlign = "center";

    // Range datum. The marks reach inwards once as the ring captures the ship.
    const capture = 1 - ease(played(game, d.capture, 0.7));
    ctx.strokeStyle = ctx.fillStyle = COL.bright;
    ctx.globalAlpha = 0.34 + 0.6 * capture;
    const inner = range - 3 - 9 * capture, outer = range + 5;
    lines(ctx, [inner, 0, outer, 0, -inner, 0, -outer, 0, 0, inner, 0, outer, 0, -inner, 0, -outer]);
    const diagonal = range * Math.SQRT1_2;
    for (const x of [-diagonal, diagonal]) {
      for (const y of [-diagonal, diagonal]) ctx.fillRect(x - 1, y - 1, 2, 2);
    }
    // Two gate marks finish the approach lane without closing it.
    lines(ctx, [-15, 53, -15, 60, -15, 60, -21, 60, 15, 53, 15, 60, 15, 60, 21, 60]);

    for (const f of game.factories) drawModule(game, ctx, d, f, COL.bright, 24, 5, "FACTORY");
    if (game.shipyard) drawModule(game, ctx, d, game.shipyard, COL.crystal, 28, 9, "YARD");

    const berth = commission(game, d, "04");
    if (berth) {
      // 04 brings a receiver mast with it. The empty berth stays a dotted plan.
      ctx.strokeStyle = teal;
      ctx.globalAlpha = berth.alpha;
      const rise = 22 * berth.line;
      lines(ctx, [-40, -51, -40, -38, -40, -51, -36, -51, -40, -38, -37, -38,
        -40, -44, -40 - Math.min(rise, 12), -44 - Math.min(rise, 12),
        -52, -56, -52, -56 - Math.max(0, rise - 12)]);
      if (berth.lock) {
        const w = 7 * berth.lock;
        lines(ctx, [-52 - w, -66, -52 + w, -66, -52 - w * 0.55, -62, -52 + w * 0.55, -62]);
      }
      ctx.fillStyle = paper;
      ctx.globalAlpha = 0.34 * berth.lock;
      for (let i = 0; i < 5; i++) ctx.fillRect(40, -51 + i * 3.2, 1, 1);
      for (let i = 1; i < 4; i++) ctx.fillRect(40 + i * 4, -44 - i * 4, 1, 1);
    }
    ctx.restore();
  }

  function drawOutposts(game, ctx, d) {
    for (const hull of d.outposts) {
      const on = commission(game, d, site(hull));
      if (!on || !on.lock) continue;
      const at = game.cam.worldToScreen(hull.x, hull.y, game.iw, game.ih);
      const half = 22 * game.cam.scale;
      if (at.x < -half || at.y < -half || at.x > game.iw + half || at.y > game.ih + half) continue;
      ctx.strokeStyle = teal;
      ctx.lineWidth = 1;
      ctx.globalAlpha = on.alpha * on.lock;
      const edge = half + (1 - on.lock) * 14;
      brackets(ctx, at.x, at.y, edge, 6);
      lines(ctx, [at.x, at.y + edge, at.x, at.y + edge + 5]);
    }
  }

  function drawAcquisition(game, ctx, d) {
    const target = d.target;
    if (!target) return;
    const wreck = target.kind === "wreck";
    // Salvage and tow both retire a target between two samples.
    if (wreck ? target.body.salvaged : game.mission.rescued) return;
    const body = wreck ? target.body : game.mission.bot;
    if (game.acquired?.source === body) return; // the call's own frame is still up
    const lock = ease(played(game, d.targetAt, 0.32));
    // The line itself says 04 is under tow. Confirm it once, then let go.
    const fade = target.kind === "tow" ? 1 - played(game, d.targetAt + 0.35, 0.5) : 1;
    if (fade <= 0) return;
    const at = game.cam.worldToScreen(body.x, body.y, game.iw, game.ih);
    ctx.strokeStyle = wreck ? COL.crystal : teal;
    ctx.lineWidth = 1;
    ctx.globalAlpha = fade * (0.3 + 0.5 * lock);
    brackets(ctx, Math.round(at.x) + 0.5, Math.round(at.y) + 0.5,
      Math.round((wreck ? 16 : 14) * game.cam.scale + (1 - lock) * 18), 5);
  }

  // Graduations sit on the outside edge of the existing gauges.
  function drawTapes(game, ctx, d, x, y, r) {
    const p = game.player;
    const height = Math.max(r * 2.6, 11), width = Math.max(r * 0.34, 2);
    const right = x + r * 1.9 + width + 1, bottom = y + height / 2;
    if (!p.brownout && (!p.nearBase || p.energy < game.stats.energyMax * 0.98)) {
      const cross = 1 - ease(played(game, d.tickAt, 0.5));
      ctx.fillStyle = COL.player;
      for (let i = 1; i < 4; i++) {
        if (!G.DEV.reducedMotion && game.time - d.boot < i * 0.09) continue;
        const hit = i === d.tick ? cross : 0;
        ctx.globalAlpha = 0.5 + 0.5 * hit;
        ctx.fillRect(right, bottom - height * i / 4 - 0.5, (i === 2 ? 3 : 2) + 3 * hit, 1);
      }
      if (d.reserve !== null && !p.rechargeSource) {
        const level = bottom - height * d.reserve;
        ctx.fillStyle = p.energy <= d.reserve * game.stats.energyMax ? "#ff986e" : COL.bright;
        ctx.globalAlpha = 1;
        ctx.fillRect(right, level - 0.5, 5, 1);
        ctx.fillRect(right + 4, level - 1.5, 1, 3);
      }
    }
    if (d.full) {
      const shut = ease(played(game, d.fullAt, 0.25));
      const left = Math.round(x - r * 1.9 - width) - 2, top = Math.round(bottom - height - 3 - (1 - shut) * 5);
      ctx.fillStyle = COL.bright;
      ctx.globalAlpha = 0.9 * shut;
      ctx.fillRect(left, top, Math.ceil(width) + 4, 1);
      ctx.fillRect(left, top, 1, 3);
      ctx.fillRect(left + Math.ceil(width) + 3, top, 1, 3);
    }
  }

  // Travel direction, only while it disagrees with the nose. Wings and an open
  // centre keep it distinct from the solid homing needles.
  function drawSlip(game, ctx, x, y, r) {
    const p = game.player, speed = Math.hypot(p.vx, p.vy);
    if (speed < 12 || p.brownout) return;
    const heading = Math.atan2(p.vy, p.vx), drift = wrapAngle(heading - p.angle);
    const amount = clamp((Math.abs(drift) - 0.2) / 0.22, 0, 1) * clamp((speed - 12) / 14, 0, 1);
    if (!amount) return;
    const radius = r * 4.1, side = Math.sign(drift);
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = ctx.fillStyle = teal;
    ctx.lineWidth = 1;
    if (Math.abs(drift) > 0.6) {
      ctx.globalAlpha = 0.28 * amount;
      ctx.beginPath();
      ctx.arc(0, 0, radius, p.angle + side * 0.24, heading - side * 0.3, side < 0);
      ctx.stroke();
    }
    // Upright and on whole pixels. Rotated, a mark this small turns to mush.
    const px = Math.round(x + Math.cos(heading) * radius) - x, py = Math.round(y + Math.sin(heading) * radius) - y;
    ctx.globalAlpha = 0.9 * amount;
    ctx.fillRect(px - 1, py - 1, 2, 2);
    ctx.fillRect(px - 6, py, 3, 1);
    ctx.fillRect(px + 3, py, 3, 1);
    ctx.fillRect(px, py - 5, 1, 2);
    ctx.restore();
  }

  // Two rails fill beside the hull as the drive winds up. They sit clear of the
  // gauges at every heading and never extend behind the ship like exhaust.
  function drawCruise(game, ctx, d, x, y, r) {
    const p = game.player;
    const drop = p.cruise ? 0 : 1 - played(game, d.dropAt, 0.22);
    const level = p.cruise || d.dropped * drop;
    if (!level || p.brownout) return;
    const locked = p.cruise >= 1;
    const flash = locked ? 1 - ease(played(game, d.lockAt, 0.45)) : 0;
    const count = 5, pitch = r * 0.68, rail = r * 2.9, length = pitch - 1.5;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.angle);
    ctx.fillStyle = teal;
    for (const side of [-1, 1]) {
      for (let i = 0; i < count; i++) {
        const lit = level * count >= i + 1 || locked;
        ctx.globalAlpha = (lit ? 0.62 + 0.38 * flash : 0.18) * (p.cruise ? 1 : drop);
        ctx.fillRect((i - count / 2) * pitch, side * rail - 0.5, length, 1);
      }
      if (locked) {
        ctx.globalAlpha = 0.62 + 0.38 * flash;
        ctx.fillRect(count / 2 * pitch - 1.5, side * rail - (side > 0 ? 3 : 0), 1, 3);
      }
    }
    ctx.restore();
  }

  function drawRefit(game, ctx, d, x, y, r) {
    if (G.DEV.reducedMotion) return;
    const age = game.time - d.refit;
    if (age >= 0.9) return;
    const close = ease(clamp(age / 0.4, 0, 1));
    ctx.strokeStyle = COL.crystal;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.9 * clamp((0.9 - age) / 0.4, 0, 1);
    brackets(ctx, Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(r * lerp(6, 3.3, close)), 5);
  }

  function draw(game, ctx, iw, ih) {
    if (!campaign(game)) return;
    const d = deckFor(game), p = game.player;
    watchShip(game, d);
    sample(game, d);
    const at = game.cam.worldToScreen(p.x, p.y, iw, ih);
    const r = Math.max(game.stats.playerRadius * game.cam.scale, 3.5);
    ctx.save();
    ctx.shadowBlur = 0;
    protectBeams(ctx, game);

    // The hull, gauges and needles own their space, even over the station.
    ctx.save();
    cutOut(ctx, game, () => {
      ctx.moveTo(at.x + r * 3.9, at.y);
      ctx.arc(at.x, at.y, r * 3.9, 0, TAU);
    });
    drawStation(game, ctx, d);
    drawOutposts(game, ctx, d);
    if (!G.UI?.open) drawAcquisition(game, ctx, d);
    ctx.restore();

    if (!G.UI?.open) {
      drawTapes(game, ctx, d, at.x, at.y, r);
      drawSlip(game, ctx, at.x, at.y, r);
      drawCruise(game, ctx, d, at.x, at.y, r);
      drawRefit(game, ctx, d, at.x, at.y, r);
    }
    ctx.restore();
  }

  // Optional, after UI.updateHUD. Acknowledge a new objective once. Counting
  // down the same shortage is progress, not a new instruction.
  function update(game) {
    if (!campaign(game)) return;
    const d = deckFor(game);
    sample(game, d);
    const el = G.UI?.el?.objective;
    if (!el || G.UI.open) return;
    const phase = el.textContent.replace(/[\d.,]+/g, "#");
    const changed = d.phase !== null && phase && phase !== d.phase;
    d.phase = phase;
    if (changed && !G.DEV.reducedMotion) {
      el.animate?.([{ boxShadow: "inset 5px 0 #ffe2a6", color: "#fffdf2" }, { boxShadow: "inset 0 0 #ffe2a600" }],
        { duration: 420, easing: "ease-out" });
    }
  }

  G.Avionics = { draw, update };
})(window.G);
