// Finite Factory jobs along tunnels the pilot has already flown. The log of
// known workings lives in the mission. Each Factory owns its own assignments.
(function (G) {
  "use strict";
  const U = G.util;
  const T = G.CFG.world.threshold;
  const LOADS = 4;       // the most a single seam assignment can bring home
  const FACE = 48;       // rock around the face the pilot was paid at
  const CORNER = 44;     // tunnel either side of a bend
  const LOG = 8;         // remembered workings
  const NEAR_PAD = 3;    // a bot's own half width against glass
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const round = v => Math.round(v * 100) / 100;
  const spot = p => ({ x: round(p.x), y: round(p.y) });
  const pay = o => o.m + o.c + o.k;

  const flights = new WeakMap(); // game -> recent payments and dropped cruises
  const crews = new WeakMap();   // factory -> { slots, last, list }
  const checked = new WeakSet(); // missions whose saved log has been validated

  // ---- geometry ----
  // A hair of tolerance: density is stored in 255 steps, so a tunnel the pilot
  // flew must not close by rounding when it comes back from a save.
  function open(w, a, b, slack = 0) {
    const n = Math.max(1, Math.ceil(dist(a, b) / (w.cell * 0.25)));
    const dx = (b.x - a.x) / n, dy = (b.y - a.y) / n;
    for (let i = 0; i <= n; i++) if (w.densityAt(a.x + dx * i, a.y + dy * i) > T + slack) return false;
    for (let i = 0; i < n; i += 16) {
      const j = Math.min(n, i + 16);
      if (w.firstObsidian(a.x + dx * i, a.y + dy * i, a.x + dx * j, a.y + dy * j, NEAR_PAD)) return false;
    }
    return true;
  }
  const passable = (w, path) => path.every((p, i) => !i || open(w, path[i - 1], p, 0.02));

  // Drop detours and retraced legs without ever leaving the open tunnel.
  function tighten(w, points) {
    const path = [points[0]];
    for (let i = 0; i < points.length - 1;) {
      let j = points.length - 1;
      while (j > i + 1 && (dist(points[i], points[j]) > 420 || !open(w, points[i], points[j]))) j--;
      path.push(points[i = j]);
    }
    return path;
  }

  const lengthOf = path => path.reduce((sum, p, i) => sum + (i ? dist(path[i - 1], p) : 0), 0);

  function along(path, at) {
    for (let i = 1; i < path.length; i++) {
      const d = dist(path[i - 1], path[i]);
      if (at <= d || i === path.length - 1) {
        const t = d ? Math.min(1, at / d) : 0;
        return { x: U.lerp(path[i - 1].x, path[i].x, t), y: U.lerp(path[i - 1].y, path[i].y, t), i };
      }
      at -= d;
    }
    return { ...path[0], i: 1 };
  }

  // How far the station lies from the nearest power, following the tunnel.
  function beyondPower(game, route) {
    const range = G.CFG.structures.beaconTower.range * game.stats.sqrtI;
    const lit = p => dist(p, game.base) <= game.stats.baseRange ||
      game.structures.some(s => s.kind === "beaconTower" && dist(p, s) <= range);
    const total = lengthOf(route);
    for (let d = 0; d < total; d += 8) if (lit(along(route, total - d))) return d;
    return total;
  }

  // The last stretch inside the home ring, from the cradle to the recorded cut.
  function dockPath(game, from, to) {
    const w = game.world, base = game.base;
    if (open(w, from, to)) return [spot(from), spot(to)];
    const limit = game.stats.baseRange + w.cell * 2;
    const at = id => ({ x: w.worldX(id % w.P), y: w.worldY(Math.floor(id / w.P)) });
    const free = id => w.density[id] <= T && dist(at(id), base) <= limit;
    const around = p => {
      const i = Math.floor((p.x + w.radius) / w.cell), j = Math.floor((p.y + w.radius) / w.cell);
      return [w.idx(i, j), w.idx(i + 1, j), w.idx(i, j + 1), w.idx(i + 1, j + 1)]
        .filter(id => free(id) && open(w, p, at(id)));
    };
    const goals = new Set(around(to)), came = new Map(around(from).map(id => [id, null]));
    const queue = [...came.keys()];
    for (let n = 0; n < queue.length; n++) {
      const id = queue[n];
      if (goals.has(id)) {
        const path = [spot(to)];
        for (let k = id; k !== null; k = came.get(k)) path.push(at(k));
        path.push(spot(from));
        return tighten(w, path.reverse());
      }
      for (const step of [1, -1, w.P, -w.P, w.P + 1, w.P - 1, 1 - w.P, -1 - w.P]) {
        const next = id + step;
        if (!came.has(next) && free(next) && open(w, at(id), at(next))) {
          came.set(next, id);
          queue.push(next);
        }
      }
    }
    return null;
  }

  // ---- rock a helper may touch ----
  function keepOut(game) {
    const w = game.world, m = game.mission, seal = w.cfg.obsidian;
    const zone = seal.sealR + seal.sealW + 24;
    const sites = game.wrecks.filter(wr => !wr.salvaged);
    if (!m.rescued) sites.push(m.bot, w.sites.rescue);
    return (id, x, y) => w.starter?.cells.has(id) || w.crystalCells?.has(id) || w.reflectCells?.has(id) ||
      (w.obsidian[id] && w.density[id] > 0) || sites.some(s => dist(s, { x, y }) < zone);
  }

  function eachCell(w, x, y, r, visit) {
    const lo = v => Math.max(0, Math.ceil((v + w.radius - r) / w.cell));
    const hi = v => Math.min(w.NX, Math.floor((v + w.radius + r) / w.cell));
    for (let j = lo(y); j <= hi(y); j++) {
      for (let i = lo(x); i <= hi(x); i++) {
        const cx = w.worldX(i), cy = w.worldY(j), d = Math.hypot(cx - x, cy - y);
        if (d <= r && Math.hypot(cx, cy) <= w.radius) visit(w.idx(i, j), cx, cy, d);
      }
    }
  }

  function safeShot(w, keep, x, y, r) {
    let safe = true;
    eachCell(w, x, y, r, (id, cx, cy) => { if (safe && keep(id, cx, cy)) safe = false; });
    return safe;
  }

  // Everything a cut would pay before it is made. Matches World.carve, so a
  // nearly full hopper can leave the excess in the seam.
  function assay(w, x, y, r, power) {
    const dep = w.cfg.depthOre, rate = U.lerp(dep.payRim, dep.payDeep, w.depthAt(x, y));
    let sum = 0;
    eachCell(w, x, y, r, (id, cx, cy, d) => {
      const take = Math.min(w.density[id], power * (0.4 + 0.6 * (1 - d / r)));
      sum += take * worth(w, id) * rate;
    });
    return sum;
  }
  function worth(w, id) {
    const c = w.cfg, rich = w.richness[id];
    return c.massPerCell * ((G.DEV.veinOnly ? 0 : 0.015) + (w.vein[id] ? rich * rich * c.mineralValue : 0)) +
      (w.crystal[id] ? c.crystalPerCell * (0.4 + rich) : 0) + (w.special[id] ? c.catalystPerCell * (0.5 + rich) : 0);
  }

  // The fixed list of rock for a job. It can only shrink.
  function survey(game, site, carveR) {
    const w = game.world, keep = keepOut(game), cells = [];
    const rate = game.stats.yield, dep = w.cfg.depthOre;
    let ore = 0, refused = false;
    const add = (id, x, y) => {
      if (w.density[id] <= T) return;
      if (!safeShot(w, keep, x, y, carveR)) {
        refused = true;
        return;
      }
      cells.push({ id, x, y });
      ore += w.density[id] * worth(w, id) * rate * U.lerp(dep.payRim, dep.payDeep, w.depthAt(x, y));
    };
    if (site.kind === "seam") {
      eachCell(w, site.x, site.y, FACE, (id, x, y) => {
        if (w.vein[id] || w.crystal[id] || w.special[id]) add(id, x, y);
      });
    } else {
      const { a, b } = site.lane, len = dist(a, b), half = game.stats.playerRadius + 4;
      eachCell(w, site.x, site.y, len / 2 + half, (id, x, y) => {
        const t = U.clamp(((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / (len * len), 0, 1);
        if (Math.hypot(x - U.lerp(a.x, b.x, t), y - U.lerp(a.y, b.y, t)) <= half) add(id, x, y);
      });
      if (refused) cells.length = 0; // never leave a bend half open against a seal
    }
    return { cells, ore, refused };
  }

  // ---- the pilot's log ----
  const inDisc = p => p && Number.isFinite(p.x) && Number.isFinite(p.y) &&
    Math.hypot(p.x, p.y) <= G.CFG.world.outwardRadius;
  const validRoute = r => Array.isArray(r) && r.length >= 2 && r.length <= 260 && r.every(inDisc);
  const validSite = s => s && typeof s.id === "string" && inDisc(s) && typeof s.name === "string" &&
    (s.kind === "seam" || (s.kind === "bend" && s.lane && inDisc(s.lane.a) && inDisc(s.lane.b) &&
      dist(s.lane.a, s.lane.b) > 1 && dist(s.lane.a, s.lane.b) <= CORNER * 2 + 1));

  function workings(game) {
    const m = game.mission;
    if (!m) return [];
    if (!checked.has(m)) {
      checked.add(m);
      const log = m.workings;
      if (log && !(Number.isSafeInteger(log.next) && log.next >= 0 && Array.isArray(log.list) &&
          log.list.length <= LOG && log.list.every(s => validSite(s) && validRoute(s.route)) &&
          new Set(log.list.map(s => s.id)).size === log.list.length)) delete m.workings;
    }
    return m.workings?.list || [];
  }

  function remember(game, site) {
    const m = game.mission, list = workings(game), carveR = G.CFG.bot.carveR0;
    const log = m.workings || (m.workings = { next: 0, list });
    if (list.length >= LOG) {
      const spent = list.findIndex(s => !survey(game, s, carveR).cells.length);
      list.splice(Math.max(0, spent), 1);
    }
    list.push({ id: site.kind + "-" + log.next++, name: game.world.regionAt(site.x, site.y) + " " + site.kind, ...site });
  }

  // Match a payment to the route that reached it.
  function pilotRoute(game) {
    const points = G.Route.snapshot(game), p = game.player, w = game.world;
    if (!points || points.length < 2 || dist(p, points[points.length - 1]) > w.cell * 4) return null;
    const last = points[points.length - 1];
    return dist(p, last) > 0.5 && open(w, last, p) ? points.concat(p) : points;
  }

  function notePay(game, flight, amount) {
    const beams = game.player.beams;
    let hit = null;
    for (const b of beams) if (b.hit && !b.glass) hit = { x: b.x2, y: b.y2 };
    if (!hit) return;
    let find = flight.finds.find(f => dist(f, hit) < FACE);
    if (!find) {
      if (flight.finds.length >= 12) flight.finds.shift();
      flight.finds.push(find = { ...hit, sum: 0, due: 0 });
    }
    find.sum += amount;
    if (find.sum < 3 || game.time < find.due) return;
    find.due = game.time + 1;
    const points = pilotRoute(game);
    if (!points) return;
    const list = workings(game), known = list.find(s => s.kind === "seam" && dist(s, find) < FACE);
    // Refresh the order. Keep the first route unless the pilot found a shorter one.
    if (known) {
      list.push(...list.splice(list.indexOf(known), 1));
      if (lengthOf(points) > lengthOf(known.route) * 0.9) return;
    }
    const route = tighten(game.world, points.map(spot));
    if (!passable(game.world, route)) return;
    if (known) known.route = route;
    else if (survey(game, { kind: "seam", ...find }, G.CFG.bot.carveR0).cells.length) {
      remember(game, { kind: "seam", ...spot(find), route });
    }
  }

  function noteSnag(game, flight) {
    const p = game.player;
    let snag = flight.snags.find(s => dist(s, p) < CORNER);
    if (!snag) {
      if (flight.snags.length >= 24) flight.snags.shift();
      flight.snags.push(snag = { x: p.x, y: p.y, count: 0, at: -Infinity });
    }
    // Several drops while working through one corner are still one passage.
    if (game.time - snag.at > 2.5) snag.count++;
    snag.at = game.time;
    if (snag.count > 1) snag.due = true;
  }

  // Wait until the pilot is through, then compare the real cut to its chord.
  function noteBend(game, snag) {
    const w = game.world, points = pilotRoute(game);
    if (!points) return;
    snag.due = false;
    if (workings(game).some(s => s.kind === "bend" && dist(s, snag) < CORNER * 1.5)) return;
    const total = lengthOf(points);
    let best = null;
    for (let t = CORNER; t <= total - CORNER; t += 8) {
      if (dist(along(points, t), snag) > CORNER) continue;
      const a = along(points, t - CORNER), b = along(points, t + CORNER), span = dist(a, b);
      // A tight U-turn or a retraced leg is not a corner.
      if (span < CORNER * 0.7 || span > CORNER * 1.92 || (best && span >= best.span) || open(w, a, b)) continue;
      best = { a, b, span };
    }
    if (!best) return;
    const a = spot(best.a), b = spot(best.b);
    const site = { kind: "bend", x: round((a.x + b.x) / 2), y: round((a.y + b.y) / 2), lane: { a, b } };
    site.route = tighten(w, points.slice(0, best.a.i).map(spot).concat(a));
    if (site.route.length > 1 && passable(w, site.route) && survey(game, site, G.CFG.bot.carveR0).cells.length) {
      remember(game, site);
    }
  }

  function record(game) {
    if (!game.mission) return;
    const p = game.player, cargo = pay(p.cargo);
    let f = flights.get(game);
    if (!f || f.world !== game.world || f.mission !== game.mission) {
      f = { world: game.world, mission: game.mission, finds: [], snags: [], cargo, cruise: 0, scrape: false };
      flights.set(game, f);
    }
    const scrape = game.world.densityAt(p.x, p.y) > T;
    if (!p.nearBase) {
      if (p.beam.active && cargo > f.cargo + 1e-6) notePay(game, f, cargo - f.cargo);
      if (!p.brownout && ((f.cruise > 0.3 && !p.cruise) || (scrape && !f.scrape))) noteSnag(game, f);
      for (const s of f.snags) if (s.due && dist(s, p) > CORNER + 16) noteBend(game, s);
    }
    f.cargo = cargo;
    f.cruise = p.cruise;
    f.scrape = scrape;
  }

  // ---- assignments ----
  function crew(factory) {
    let c = crews.get(factory);
    if (!c) crews.set(factory, c = { slots: [], last: null, list: null });
    return c;
  }
  const berths = f => Math.max(Math.floor(f.botStats.botBay), f.bots.length);
  const taken = game => new Set(game.factories.flatMap(f => crew(f).slots.filter(Boolean).map(j => j.id)));

  function bearing(game, p) {
    const names = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const n = Math.round(Math.atan2(p.x - game.base.x, game.base.y - p.y) * 4 / Math.PI);
    return Math.round(dist(p, game.base)) + "u " + names[(n + 8) % 8];
  }

  // Every known working that still has rock, with the reason it can't be used.
  function options(game, factory) {
    const c = crew(factory), list = workings(game), stats = factory.botStats;
    const key = [game.world.removedTotal, game.structures.length, game.mission?.rescued, game.stats.yield,
      stats.botReach, stats.botCapacity, stats.botCarveR, game.wrecks.filter(w => w.salvaged).length,
      ...list.map(s => s.id + ":" + lengthOf(s.route))].join();
    if (c.list?.key === key && c.list.world === game.world) return c.list.items;
    const items = [];
    for (const site of list) {
      const { cells, ore } = survey(game, site, stats.botCarveR);
      if (!cells.length || (site.kind === "seam" && ore < 4)) continue;
      const item = { site, trips: U.clamp(Math.ceil(ore / stats.botCapacity), 1, LOADS), cuts: cells.length, why: null };
      if (beyondPower(game, site.route) > stats.botReach) item.why = "range";
      else if (!passable(game.world, site.route)) item.why = "route";
      else {
        const dock = dockPath(game, factory, site.route[0]);
        if (dock) item.path = dock.concat(site.route.slice(1));
        else item.why = "dock";
      }
      items.push(item);
    }
    c.list = { key, world: game.world, items: items.reverse() }; // latest workings first
    return c.list.items;
  }

  function assign(game, factory, id) {
    if (!game.mission || !game.factories.includes(factory)) return false;
    const c = crew(factory);
    if (id == null) {
      let any = false;
      c.slots.forEach((job, i) => {
        if (!job || job.end) return;
        any = true;
        if (factory.bots[i]) goHome(job, "recalled", "Recalled");
        else c.slots[i] = null;
      });
      return any;
    }
    let slot = 0;
    while (c.slots[slot]) slot++;
    if (slot >= berths(factory) || taken(game).has(id)) return false;
    const item = options(game, factory).find(o => o.site.id === id && !o.why);
    if (!item) return false;
    const { route, ...site } = item.site;
    c.slots[slot] = { ...JSON.parse(JSON.stringify(site)), path: item.path.map(spot), leg: 0, phase: "out",
      crumbs: [], loads: 0, trips: item.site.kind === "seam" ? item.trips : 0, got: { m: 0, c: 0, k: 0 }, end: null };
    return true;
  }

  function goHome(job, state, note) {
    job.phase = "home";
    job.goal = null;
    if (state) job.end = { state, note };
  }

  // ---- flight ----
  function step(bot, to, budget, dt) {
    const d = dist(bot, to), move = Math.min(d, budget);
    if (d > 1e-6) {
      const a = Math.atan2(to.y - bot.y, to.x - bot.x);
      bot.vx = Math.cos(a) * move / dt;
      bot.vy = Math.sin(a) * move / dt;
      bot.angle = bot.heading = U.lerpAngle(bot.angle, a, Math.min(1, 14 * dt));
      bot.x = move === d ? to.x : bot.x + Math.cos(a) * move;
      bot.y = move === d ? to.y : bot.y + Math.sin(a) * move;
    } else {
      bot.x = to.x; // snap float residue, or the waypoint is never reached
      bot.y = to.y;
    }
    return budget - move;
  }

  function deliver(game, factory, bot, job) {
    const load = bot.carry, c = crew(factory);
    if (pay(load) > 0) {
      game.addResources(load.m, load.c, load.k, true);
      game.spawnDeposit(factory.x, factory.y);
      if (job) {
        for (const k in job.got) job.got[k] += load[k];
        job.loads++;
        c.last = { state: "working", note: "", name: job.name, kind: job.kind, loads: job.loads, x: job.x, y: job.y, ...job.got };
      }
      load.m = load.c = load.k = 0;
    }
  }

  function outbound(game, bot, job, speed, dt) {
    let left = speed * dt;
    while (left > 0) {
      const next = job.path[job.leg + 1];
      if (!next) {
        job.phase = "work";
        job.crumbs = [{ x: bot.x, y: bot.y }];
        return;
      }
      if (bot.x === job.path[job.leg].x && bot.y === job.path[job.leg].y &&
          !open(game.world, job.path[job.leg], next, 0.02)) {
        return goHome(job, "blocked", "Route blocked " + bearing(game, next));
      }
      left = step(bot, next, left, dt);
      if (bot.x === next.x && bot.y === next.y) job.leg++;
    }
  }

  function homeward(game, factory, bot, job, speed, dt) {
    let left = speed * dt;
    while (left > 0) {
      const crumb = job.crumbs[job.crumbs.length - 1];
      const to = crumb || job.path[job.leg];
      left = step(bot, to, left, dt);
      if (bot.x !== to.x || bot.y !== to.y) return false;
      if (crumb) job.crumbs.pop();
      else if (--job.leg < 0) {
        job.leg = 0;
        return true;
      }
    }
    return false;
  }

  // Line up on the nearest remaining rock. Only bare or paying rock on the way
  // is cut, so the bot tunnels like the pilot and never fires past glass.
  function aim(game, factory, bot, job) {
    const w = game.world;
    if (!job.todo) {
      const found = survey(game, job, factory.botStats.botCarveR);
      job.todo = found.cells;
      job.refused = found.refused;
    }
    for (;;) {
      job.todo = job.todo.filter(c => w.density[c.id] > T);
      if (!job.todo.length) return null;
      let cell = job.todo[0];
      for (const c of job.todo) if (dist(c, bot) < dist(cell, bot)) cell = c;
      const d = dist(bot, cell), dx = (cell.x - bot.x) / (d || 1), dy = (cell.y - bot.y) / (d || 1);
      let at = 0;
      while (at < d && w.densityAt(bot.x + dx * at, bot.y + dy * at) <= T) at += 2;
      at = Math.min(at, d);
      const hit = { x: bot.x + dx * at, y: bot.y + dy * at, d: at, dx, dy, cell };
      if (!w.obsidianBetween(bot.x, bot.y, hit.x, hit.y) &&
          safeShot(w, keepOut(game), hit.x, hit.y, factory.botStats.botCarveR)) return hit;
      skip(job, cell);
    }
  }
  function skip(job, cell) {
    job.todo = job.todo.filter(c => c !== cell);
    job.refused = true;
  }

  function work(game, factory, bot, job, dt) {
    const w = game.world, s = factory.botStats, conf = G.CFG.bot;
    const room = s.botCapacity - pay(bot.carry);
    if (room < s.botCapacity * 0.03) return goHome(job);
    bot.vx = bot.vy = 0;
    if (job.goal) {
      step(bot, job.goal, s.botSpeed * 0.7 * dt, dt);
      if (bot.x !== job.goal.x || bot.y !== job.goal.y) return;
      job.goal = null;
      // Keep only the breadcrumbs needed to get back through its own cut.
      const seen = job.crumbs.findIndex(c => open(w, bot, c));
      if (seen >= 0) job.crumbs.length = seen + 1;
      job.crumbs.push({ x: bot.x, y: bot.y });
    }
    bot.pulseT -= dt;
    if (bot.pulseT > 0) return;
    const hit = aim(game, factory, bot, job);
    if (!hit) {
      bot.target = null;
      const none = job.refused && !pay(bot.carry) && !pay(job.got) && !job.cuts;
      if (none || (job.refused && job.kind === "bend")) return goHome(job, "blocked", "Glass or protected rock in the way");
      return goHome(job, "done", job.kind === "bend" ? "Bend opened" : "Seam worked out");
    }
    bot.target = { x: hit.cell.x, y: hit.cell.y };
    const standoff = conf.standoff * s.sqrtI;
    if (hit.d > standoff + conf.mineReach * s.sqrtI) {
      // The ray up to this face was just checked, so the flight there is open.
      const go = hit.d - standoff;
      job.goal = { x: bot.x + hit.dx * go, y: bot.y + hit.dy * go };
      return;
    }
    bot.pulseT = conf.shotGap;
    bot.angle = bot.heading = Math.atan2(hit.dy, hit.dx);
    const factor = game.stats.yield * (game.pulseMult ? game.pulseMult() : 1);
    let power = s.botPower;
    if (assay(w, hit.x, hit.y, s.botCarveR, power) * factor > room) {
      // Take only what fits. The rest stays in the rock.
      let lo = 0, hi = power;
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        if (assay(w, hit.x, hit.y, s.botCarveR, mid) * factor > room) hi = mid;
        else lo = mid;
      }
      power = lo;
    }
    const before = w.removedTotal;
    const got = w.carve(hit.x, hit.y, s.botCarveR, power, false, true);
    if (w.removedTotal === before) return skip(job, hit.cell);
    job.cuts = true;
    bot.carry.m += got.minerals * factor;
    bot.carry.c += got.crystals * factor;
    bot.carry.k += got.catalyst * factor;
    bot.beamT = 0.18;
    bot.mineX = hit.x;
    bot.mineY = hit.y;
    game.spawnSpark(hit.x, hit.y);
    if (got.minerals + got.crystals + got.catalyst > 0.01) game.spawnBotCollect(hit.x, hit.y, bot);
  }

  function drive(game, factory, bot, i, dt) {
    const c = crew(factory), job = c.slots[i], speed = factory.botStats.botSpeed;
    bot.beamT = Math.max(0, bot.beamT - dt);
    if (!job) {
      bot.target = null;
      if (dist(bot, factory) > 40) {
        // Only reached from a job that no longer exists. Use the stock recall.
        bot.mode = "return";
        bot._steerTo(factory.x, factory.y, dt, factory.botStats, game.world, true);
      } else {
        bot.mode = "dig";
        deliver(game, factory, bot, null); // ore already paid for in an earlier session
        const a = factory.spin + i * 2.4;
        step(bot, { x: factory.x + Math.cos(a) * 15, y: factory.y + Math.sin(a) * 15 }, speed * 0.25 * dt, dt);
      }
    } else {
      if (job.phase === "out") {
        // Leave from the cradle, whatever the idle orbit was doing.
        if (!job.leg && !job.away) {
          step(bot, job.path[0], speed * dt, dt);
          if (bot.x === job.path[0].x && bot.y === job.path[0].y) {
            deliver(game, factory, bot, null);
            job.away = true;
          }
        } else outbound(game, bot, job, speed, dt);
      } else if (job.phase === "work") work(game, factory, bot, job, dt);
      else if (homeward(game, factory, bot, job, speed, dt)) {
        const before = job.loads;
        deliver(game, factory, bot, job);
        if (!job.end && job.trips && job.loads >= job.trips) job.end = { state: "done", note: "Assignment finished" };
        if (!job.end && job.loads === before) job.end = { state: "blocked", note: "Nothing left to carry" };
        if (job.end) {
          c.last = { ...job.end, name: job.name, kind: job.kind, loads: job.loads, x: job.x, y: job.y, ...job.got };
          c.slots[i] = null;
          bot.target = null;
        } else job.phase = "out";
      }
      bot.mode = c.slots[i]?.phase === "home" ? "return" : "dig";
    }
    bot.beam = bot.beamT > 0;
  }

  function update(game, factory, dt) {
    if (!(dt > 0)) return;
    factory.spin += dt * 0.6;
    factory.recompute(game.stats.influence);
    if (factory.bots.length < Math.floor(factory.botStats.botBay)) {
      factory.assemble += dt;
      if (factory.assemble >= (G.DEV.instantBots ? 0.15 : G.CFG.bot.assembleTime)) {
        factory.assemble = 0;
        factory.bots.push(new G.Bot(factory.x, factory.y, factory, (factory.seed + factory.bots.length * 7919) >>> 0));
      }
    }
    factory.bots.forEach((bot, i) => drive(game, factory, bot, i, dt));
  }

  // ---- the dock ----
  function amounts(o) {
    const n = v => U.formatNum(v);
    return [[o.m, "◈"], [o.c, "✦"], [o.k, "✷"]].filter(([v]) => v >= 0.05).map(([v, g]) => n(v) + " " + g).join(" ");
  }
  function receipt(last) {
    const ore = amounts(last), loads = last.loads + (last.loads === 1 ? " load" : " loads");
    return "Last delivery " + (ore ? ore + " · " + loads : "no ore") + " · " + last.name;
  }

  function describe(game, factory) {
    const c = crew(factory), jobs = c.slots.filter(Boolean), total = berths(factory);
    const words = { out: "outbound", work: "cutting", home: "returning" };
    const bots = Array.from({ length: total }, (_, i) => {
      const job = c.slots[i];
      return { name: "Bot " + (i + 1), state: !factory.bots[i] ? "assembling" : job ? words[job.phase] : "idle",
        job: job ? job.name : null, x: job?.x, y: job?.y };
    });
    const all = game.mission ? options(game, factory) : [], busy = taken(game);
    const open = all.filter(o => !o.why && !busy.has(o.site.id));
    const lines = [];
    c.slots.forEach((job, i) => {
      if (!job) return;
      const load = !job.trips ? "" : " · load " + Math.min(job.loads + 1, job.trips) + " of " + job.trips;
      lines.push((total > 1 ? bots[i].name + " " : "") + bots[i].state + " · " + bearing(game, job) + load);
    });
    const last = c.last;
    if (last?.note) lines.push(last.note + (last.state === "blocked" ? " · " + last.name + " " + bearing(game, last) : ""));
    if (last && !(last.state === "blocked" && !last.loads)) lines.push(receipt(last));
    if (jobs.length < total && !open.length) {
      const why = k => all.filter(o => o.why === k).length;
      if (why("dock")) lines.push("Cut an open path from the dock to this Factory.");
      else if (why("range")) lines.push(why("range") + " known job" + (why("range") > 1 ? "s" : "") + " beyond Bot Travel Range.");
      else if (why("route")) lines.push("The known route is blocked.");
      else if (!jobs.length) lines.push("Mine a seam beyond the home ring, then return to assign it.");
    }
    if (!lines.length && open.length) lines.push("Pick a place you have already cut a route to.");
    const title = jobs.length > 1 ? jobs.length + " of " + total + " bots working" : jobs.length ? jobs[0].name :
      !factory.bots.length ? "Assembling a bot" : last?.state === "blocked" ? "Blocked" : "Ready for a job";
    return {
      title, detail: lines.join("\n"), active: jobs.length > 0,
      available: jobs.length >= total ? [] : open.map(({ site, trips, cuts }) => ({
        id: site.id, name: site.name,
        detail: bearing(game, site) + (site.kind === "bend" ? " · straighten the corner, " + cuts + " cells" :
          " · up to " + trips + (trips === 1 ? " load" : " loads")),
        x: site.x, y: site.y,
      })),
      bots, last: last && { ...last },
    };
  }

  // ---- persistence. Carried ore is saved once, by the Factory itself. ----
  function save(factory) {
    const c = crew(factory);
    return JSON.parse(JSON.stringify({
      v: 1, last: c.last, assemble: factory.assemble,
      slots: Array.from({ length: c.slots.length }, (_, i) => {
        const job = c.slots[i], bot = factory.bots[i];
        if (!job) return null;
        const { todo, refused, goal, ...kept } = job;
        return { ...kept, at: bot ? { x: bot.x, y: bot.y } : null };
      }),
    }));
  }

  const count = v => Number.isSafeInteger(v) && v >= 0;
  const amount = o => o && [o.m, o.c, o.k].every(v => Number.isFinite(v) && v >= 0);
  const text = v => typeof v === "string" && v.length < 160;
  const validEnd = e => e && text(e.note) && ["done", "blocked", "recalled"].includes(e.state);

  function validJob(game, factory, j) {
    if (!validSite(j) || !validRoute(j.path) || !["out", "work", "home"].includes(j.phase) ||
        !count(j.leg) || j.leg >= j.path.length || !count(j.loads) || !count(j.trips) || j.trips > LOADS ||
        !amount(j.got) || (j.end !== null && !validEnd(j.end)) || (j.at !== null && !inDisc(j.at)) ||
        !Array.isArray(j.crumbs) || j.crumbs.length > 400 || !j.crumbs.every(inDisc)) return false;
    const w = game.world, end = j.path[j.path.length - 1];
    if (dist(j.path[0], factory) > 1 || dist(end, j) > 260 || !passable(w, j.path)) return false;
    if (j.crumbs.length && (!passable(w, j.crumbs) || !open(w, end, j.crumbs[0], 0.02))) return false;
    if (j.phase === "work" && !j.crumbs.length) return false;
    if (!j.at) return j.phase === "out" && !j.leg;
    if (dist(j.at, factory) < 40) return true;
    // The bot must still be in the tunnel it was using.
    const from = j.crumbs.length ? j.crumbs[j.crumbs.length - 1] : j.path[j.leg];
    return open(w, from, j.at, 0.02);
  }

  function restore(game, factory, data) {
    const c = { slots: [], last: null, list: null };
    crews.set(factory, c);
    if (!game.mission || !data || data.v !== 1 || !Array.isArray(data.slots)) return;
    // Finish building the paid bot where it left off.
    if (data.assemble > 0 && data.assemble <= G.CFG.bot.assembleTime) factory.assemble = data.assemble;
    const l = data.last;
    if (l && amount(l) && count(l.loads) && text(l.name) && text(l.note) && inDisc(l) &&
        ["working", "done", "blocked", "recalled"].includes(l.state)) c.last = { ...l };
    const busy = taken(game);
    data.slots.slice(0, berths(factory)).forEach((raw, i) => {
      if (!raw || busy.has(raw.id) || !validJob(game, factory, raw)) return;
      const { at, ...job } = JSON.parse(JSON.stringify(raw)), bot = factory.bots[i];
      if (!bot && (job.leg || job.phase !== "out")) return;
      busy.add(job.id);
      if (at && job.phase === "work") job.crumbs.push({ ...at });
      c.slots[i] = job;
      if (bot && at) {
        bot.x = at.x;
        bot.y = at.y;
        bot.mode = job.phase === "home" ? "return" : "dig";
      }
    });
  }

  G.Jobs = { update, record, save, restore, describe, assign };
})(window.G);
