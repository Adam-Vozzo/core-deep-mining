// Wreck salvage in the central campaign. A pattern survives even a failed
// expedition. A physical part only powers its own site after reaching home.
(function (G) {
  "use strict";
  const { dist, clamp } = G.util;
  const total = c => c.m + c.c + c.k;

  function collect(g, wr) {
    const c = g.mission.caches[wr.id], p = g.player;
    const amount = total(c);
    if (amount < .001 || dist(p.x, p.y, wr.x, wr.y) > G.CFG.wreck.salvageRange ||
        g.world.obsidianBetween(p.x, p.y, wr.x, wr.y)) return;
    const f = clamp((g.stats.cargoCapacity - total(p.cargo)) / amount, 0, 1);
    if (f <= 0) return;
    p.collect(g, wr.x, wr.y, c.m * f, c.c * f, c.k * f);
    c.m *= 1 - f;
    c.c *= 1 - f;
    c.k *= 1 - f;
    p.cargoLoad = total(p.cargo);
  }

  function hook(g, wr) {
    const m = g.mission, p = g.player;
    const id = G.Economy.SPECIAL_AUGMENTS[wr.type];
    const first = !g.state.unlocked[id];
    g.state.unlocked[id] = true;
    m.caches ||= {};
    // A spent cache is a receipt. A lost part may be reconnected, but
    // neither the emergency battery nor the ore can be claimed twice.
    if (!m.caches[wr.id]) {
      const depth = g.world.depthAt(wr.x, wr.y);
      const mass = Math.round(G.CFG.player.cargo0 * (.48 + .52 * depth));
      const c = Math.round(5 + 17 * depth), k = Math.round(2 + 4 * depth);
      m.caches[wr.id] = { m: mass - c - k, c, k };
      p.energy = g.stats.energyMax;
      p.brownout = false;
    }
    collect(g, wr);
    wr.salvaged = true;
    m.towedHull = { id: wr.id, x: wr.x, y: wr.y };
    G.Expedition.claimHull(g, wr);
    g._towTrail = null;
    for (let i = 0; i < 10; i++) g.spawnDeposit(wr.x, wr.y);
    const spare = Math.floor(total(m.caches[wr.id]));
    const pattern = first ? G.Economy.augmentDef(id).name + " unlocked · " : "";
    G.UI.toast(pattern + "Charger linked" + (spare ? " · " + spare + " cargo left at hull" : ""), 4000);
    G.UI.updateHUD(g);
  }

  function drop(g) {
    const m = g.mission;
    const wr = g.wrecks.find(w => w.id === m.towedHull.id);
    if (wr) {
      wr.salvaged = false;
      m.wreckId = wr.id;
    }
    delete m.towedHull;
    g._towTrail = null;
  }

  function update(g) {
    const p = g.player, m = g.mission;
    if (m.caches) {
      for (const wr of g.wrecks) {
        if (m.caches[wr.id]) collect(g, wr);
      }
    }
    if (!m.towedHull) return;
    if (dist(p.x, p.y, g.base.x, g.base.y) <= g.stats.baseRange) {
      const part = m.towedHull;
      delete m.towedHull;
      g._towTrail = null;
      G.Expedition.recoverSignal(g, part);
      return;
    }
    // Trace the last ship-length of the real cut, including turns. Rebuild
    // this cosmetic trail on reload without moving the saved repair site.
    const path = g._towTrail ||= [{ x: p.x, y: p.y }];
    const prev = path[path.length - 1];
    if (dist(prev.x, prev.y, p.x, p.y) >= 1) path.push({ x: p.x, y: p.y });
    let length = 0;
    for (let i = path.length - 1; i > 0; i--) {
      length += dist(path[i].x, path[i].y, path[i - 1].x, path[i - 1].y);
      if (length >= 20) {
        if (i > 1) path.splice(0, i - 1);
        break;
      }
    }
  }

  function draw(g, ctx, w, h) {
    const m = g.mission, cam = g.cam;
    if (!m?.caches) return;
    ctx.save();
    ctx.strokeStyle = "#85eee0";
    ctx.lineWidth = 1;
    for (const wr of g.wrecks) {
      const cache = m.caches[wr.id];
      if (!cache || total(cache) < .001) continue;
      const pt = cam.worldToScreen(wr.x, wr.y, w, h);
      if (pt.x < 0 || pt.x > w || pt.y < 0 || pt.y > h) continue;
      ctx.strokeRect(pt.x + 7, pt.y - 8, 7, 7);
      ctx.fillStyle = "#ffc766";
      ctx.fillRect(pt.x + 9, pt.y - 6, 3, 3);
    }
    const trail = g._towTrail;
    if (m.towedHull && trail?.length > 1) {
      const at = cam.worldToScreen(trail[0].x, trail[0].y, w, h);
      ctx.beginPath();
      ctx.moveTo(at.x, at.y);
      for (const point of trail) {
        const q = cam.worldToScreen(point.x, point.y, w, h);
        ctx.lineTo(q.x, q.y);
      }
      ctx.globalAlpha = .55;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.translate(at.x, at.y);
      ctx.rotate(Math.atan2(trail[1].y - trail[0].y, trail[1].x - trail[0].x));
      ctx.fillStyle = "#10211f";
      ctx.fillRect(-5, -4, 10, 8);
      ctx.strokeRect(-5, -4, 10, 8);
      ctx.fillStyle = "#9affed";
      for (const x of [-3, 0, 3]) ctx.fillRect(x - .5, -2, 1, 4);
    }
    ctx.restore();
  }

  G.Salvage = { hook, drop, update, draw };
})(window.G);
