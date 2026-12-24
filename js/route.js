// Guidance along a known open tunnel. Centre saves also keep the trip in progress.
(function (G) {
  "use strict";
  const trails = new WeakMap();
  const limit = 128;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // The ship slows in rock at its centre, but glass blocks the full hull.
  // Sweep short sections so diagonal lines never scan a planet-sized rectangle.
  function clear(game, from, to) {
    const w = game.world;
    const steps = Math.max(1, Math.ceil(distance(from, to) / (w.cell * 0.25)));
    const dx = (to.x - from.x) / steps, dy = (to.y - from.y) / steps;
    let ax = from.x, ay = from.y;
    for (let i = 0; i <= steps; i++) {
      const x = from.x + dx * i, y = from.y + dy * i;
      if (w.densityAt(x, y) > w.cfg.threshold) return false;
      if (i && (i % 16 === 0 || i === steps)) {
        if (w.firstObsidian(ax, ay, x, y, game.stats.playerRadius)) return false;
        ax = x;
        ay = y;
      }
    }
    return true;
  }

  function reset(game) {
    trails.delete(game);
  }

  function record(game) {
    const p = game.player, w = game.world;
    let route = trails.get(game);
    if (distance(p, game.base) <= game.stats.baseRange) {
      // The last position inside the ring is enough to finish a return.
      if (!route || route.world !== w) {
        route = { world: w, points: [{}] };
        trails.set(game, route);
      }
      route.points.length = 1;
      route.points[0].x = p.x;
      route.points[0].y = p.y;
      return;
    }
    if (!route || route.world !== w) return;
    const points = route.points, last = points[points.length - 1];
    const step = distance(p, last);
    // Never bridge a teleport or a long section crossed with Phase Drive.
    if (step > w.cell * 4) return reset(game);
    if (step < w.cell / 2 || !clear(game, p, last)) return;
    const prev = points[points.length - 2];
    if (prev) {
      const span = distance(p, prev);
      // Collapse straight runs, including retracing a leg, only with line of sight.
      const cross = (last.x - prev.x) * (p.y - last.y) - (last.y - prev.y) * (p.x - last.x);
      if (span < w.cell * 12 && Math.abs(cross) <= 0.2 * step * distance(last, prev) && clear(game, p, prev)) {
        points.pop();
        if (span < w.cell / 2) return;
      }
    }
    if (points.length >= limit) return reset(game);
    points.push({ x: p.x, y: p.y });
  }

  // Only the trip to the edge of recharge range must be clear.
  function direct(game, base = game.base, radius = game.stats.baseRange) {
    const p = game.player;
    const dist = distance(p, base);
    if (dist <= radius) return true;
    const k = radius / dist;
    return clear(game, p, { x: base.x + (p.x - base.x) * k, y: base.y + (p.y - base.y) * k });
  }

  // Price only the straight part of a verified leg for cruise. Leave room
  // for the ramp, the beam's look-ahead and settling after a change of heading.
  function flightSeconds(game, length, clearLane = true) {
    const s = game.stats, keep = G.DEV.glide ** 2;
    const speed = Math.max(1, Math.min(s.maxSpeed, s.accel * keep / (30 * (1 - keep))));
    if (!clearLane || !s.cruiseDrive) return length / speed;
    const slow = Math.min(length, 2 * speed + s.laserRange + s.playerRadius);
    return slow / speed + (length - slow) / Math.min(s.maxSpeed, speed * 1.65);
  }

  function home(game) {
    const route = trails.get(game), p = game.player, base = game.base, s = game.stats;
    if (!route || route.world !== game.world || direct(game)) return null;
    const points = route.points;
    if (distance(points[0], base) > s.baseRange || distance(p, points[points.length - 1]) > game.world.cell * 4) return null;

    // Search from the dock. On the return leg the most recent samples can
    // lead back out of a bend the pilot has already passed.
    let i = points.findIndex(point => clear(game, p, point));
    const target = points[i];
    if (!target || distance(p, target) < 0.01) return null;
    let flight = flightSeconds(game, distance(p, target)), turns = Math.PI;
    let angle = Math.atan2(target.y - p.y, target.x - p.x);
    for (; i > 0; i--) {
      const a = points[i], b = points[i - 1];
      if (!clear(game, a, b)) return null;
      flight += flightSeconds(game, distance(a, b));
      const next = Math.atan2(b.y - a.y, b.x - a.x);
      turns += Math.abs(Math.atan2(Math.sin(next - angle), Math.cos(next - angle)));
      angle = next;
    }
    // Match the 30 Hz direct-flight estimate, allowing a full initial reversal
    // and a little settling time at each right angle.
    const seconds = Math.ceil(flight + turns / s.turnRate + 0.25 * turns / Math.PI);
    return { x: target.x, y: target.y, seconds };
  }

  function snapshot(game) {
    return trails.get(game)?.points;
  }

  function restore(game, points) {
    reset(game);
    if (!Array.isArray(points) || !points.length || points.length > limit) return;
    if (!points.every(p => p && Number.isFinite(p.x) && Number.isFinite(p.y) &&
        Math.hypot(p.x, p.y) <= game.world.radius)) return;
    if (distance(points[0], game.base) > game.stats.baseRange ||
        distance(points[points.length - 1], game.player) > game.world.cell * 4) return;
    // home() checks each leg against the restored terrain before suggesting it.
    trails.set(game, { world: game.world, points });
  }

  G.Route = { record, home, direct, flightSeconds, reset, snapshot, restore };
})(window.G);
