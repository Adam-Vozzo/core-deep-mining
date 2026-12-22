// The first outward expedition. Site geometry belongs to World. Everything that
// can be claimed, pinned or towed lives in the save, independent of the HUD.
(function (G) {
  "use strict";
  const { TAU } = G.util;
  const C = G.CFG.expedition;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const point = p => ({ x: p.x, y: p.y });
  const inDisc = p => p && Number.isFinite(p.x) && Number.isFinite(p.y) &&
    Math.hypot(p.x, p.y) <= G.CFG.world.outwardRadius;
  const pins = [null, "home", "relay", "crystal", "rescue", "search", "outpost"];
  const teal = "#79e7ce", gold = "#ffa743", paper = "#ffe8b8";

  function valid(m) {
    return !!m && pins.includes(m.pin) &&
      (typeof m.heard === "boolean" || typeof m.powered === "boolean") &&
      [m.linked, m.rescued, m.waiting].every(v => typeof v === "boolean") &&
      [m.linked, m.rescued, m.waiting].filter(Boolean).length <= 1 && inDisc(m.bot) &&
      (m.contact == null || typeof m.contact === "boolean") &&
      (m.wreckId == null || typeof m.wreckId === "string") &&
      (m.outpost == null || inDisc(m.outpost)) && (m.pendingHull == null || inDisc(m.pendingHull)) &&
      Array.isArray(m.path) && m.path.length <= 80 && m.path.every(inDisc);
  }

  function reset(game, data) {
    game.mission = null;
    game.signal = null;
    silence(game);
    if (game.world.generator !== 35) return;
    const m = game.mission = data?.mission || {
      heard: false, contact: false, linked: false, rescued: false, waiting: false, pin: null,
      bot: point(game.world.sites.rescue), path: [],
    };
    // b38 pilots already knew 04's coordinates after powering the old mast.
    // Keep their discovery, purchases and paid cache. Retire only the mast.
    if ("powered" in m) {
      m.heard = m.powered || m.waiting || m.rescued || m.linked;
      m.contact = m.linked || m.rescued || m.waiting;
      if (m.pin === "search") m.wreckId = nearest(game, game.base)?.id;
      delete m.powered;
    }
    if (m.pin === "relay" || (m.pin === "rescue" && !m.heard)) m.pin = null;
    if (m.pin === "search" && !searchTarget(game)) m.pin = null;
    if (m.waiting) game.world.sites.rescue = point(m.bot);
    G.Route.restore(game, data?.returnPath);
    G.Chart?.reset(game, data?.chart, data?.chartTrack);
    if (!data) game.signal = { at: game.time, from: "TUG 09", line: "I got you home. Survey bot 04 is still missing. Fit a stronger laser while I look." };
  }

  function transmit(game, from, line, origin, resolved = false) {
    game.signal = { at: game.time, from, line, origin: point(origin) };
    game._hudTimer = 1;
    G.Audio?.signal(resolved);
    if (G.DEV.reducedMotion) return;
    for (let i = 0; i < 32; i++) {
      const angle = i * TAU / 32, speed = 42 + (i % 4) * 15;
      game.particles.push({ ...point(origin), vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life: 0.72, max: 0.72, size: i % 3 ? 1 : 2, c: i % 2 ? teal : paper });
    }
  }

  function detach(game) {
    const m = game.mission;
    m.linked = false;
    m.waiting = true;
    m.pin = "rescue";
    m.path.length = 0;
    game.world.sites.rescue = point(m.bot);
    transmit(game, "SURVEY 04", "Holding here. My position is on your map.", m.bot);
  }

  // A small survey bot fits anywhere the pilot just flew. Consume the actual
  // flight trace by arc length so a sharp turn never pulls it across a wall.
  function follow(game, dt) {
    const { player: p, mission: m } = game;
    const q = m.path, last = q[q.length - 1] || m.bot;
    if (dist(p, last) > 32) return detach(game);
    if (dist(p, last) > 0.75) q.push(point(p));
    let length = 0, start = m.bot;
    for (const node of q) {
      length += dist(start, node);
      start = node;
    }
    // Winch in the last few metres when the pilot stops in the recharge ring.
    let advance = Math.max(0, length - C.slack, p.nearBase ? 65 * dt : 0);
    while (advance > 0 && q.length) {
      const node = q[0], d = dist(node, m.bot);
      if (advance >= d) {
        advance -= d;
        m.bot = q.shift();
      } else {
        m.bot.x += (node.x - m.bot.x) * advance / d;
        m.bot.y += (node.y - m.bot.y) * advance / d;
        break;
      }
    }
    if (p.nearBase && dist(m.bot, game.base) <= game.stats.baseRange) {
      m.linked = false;
      m.rescued = true;
      m.pin = null;
      q.length = 0;
      transmit(game, "04 HOME  /  SURVEY 04", "I can pick up distress calls farther out. Let’s find 09.", game.base, true);
    }
  }

  // The radio runs on simulation time. Only the location and first contact
  // persist. No ship position is published before a reception in this run.
  function silence(game) {
    if (game.radio) G.Audio?.quietRadio?.();
    game.radio = null;
    if (game.signal?.radio) game.signal = null;
  }

  function receive(game, source, range, dt) {
    const m = game.mission, p = game.player;
    const d = source ? dist(source, p) : Infinity;
    if (d > range) return silence(game);
    const strength = 1 - d / range;
    const survey = source === m.bot;
    const first = survey ? !m.heard : m.wreckId !== source.id;
    if (first) {
      if (survey) m.heard = true;
      else m.wreckId = source.id;
      game.signal = { at: game.time, radio: true, from: survey ? "04  /  WEAK SIGNAL" : "DISTRESS CALL",
        line: survey ? "…04 here… can anyone hear me?" : "04 logged the transmission. The hull is on your map." };
      game._hudTimer = 1;
    }
    if (survey && !m.contact && d <= C.contactRange) {
      m.contact = true;
      game.signal = { at: game.time, radio: true, from: "SURVEY 04",
        line: "I can see your cutter. You're the first light I've seen in days." };
      game._hudTimer = 1;
    }
    if (game.radio?.source !== source) game.radio = { source, age: Infinity };
    const radio = game.radio;
    radio.strength = strength;
    radio.age += dt;
    if (radio.age >= 5.2 - 2.85 * strength) {
      radio.age = 0;
      G.Audio?.distress?.(strength, (source.x - p.x) / Math.max(1, d));
    }
  }

  function update(game, dt) {
    const { player: p, mission: m, world: w } = game;
    if (!m.rescued && !m.linked && game.stats.plasmaDrill && dist(p, m.bot) <= C.linkRange &&
        !w.firstObsidian(p.x, p.y, m.bot.x, m.bot.y, 3)) {
      silence(game);
      m.heard = m.contact = m.linked = true;
      m.waiting = false;
      m.pin = null;
      m.path = [point(p)];
      transmit(game, "SURVEY 04  /  LINKED", "I've got your line. Take us home.", m.bot, true);
    }
    if (m.linked) follow(game, dt);
    else if (!m.rescued) receive(game, m.bot, C.radioRange, dt);
    else if (!m.outpost && !m.pendingHull) {
      const known = searchTarget(game);
      const source = known || nearest(game, p);
      receive(game, source, C.wreckRange, dt);
    }
    if ((m.pin === "home" || (m.pin === "crystal" && game._lastNearBase === false)) && p.nearBase) m.pin = null;
    if (m.pin === "outpost" && m.outpost && dist(p, m.outpost) < C.linkRange) m.pin = null;
    if (game.signal && game.time - game.signal.at > (m.rescued ? 10 : 8)) game.signal = null;
  }

  function nearest(game, origin) {
    let best = null;
    for (const wr of game.wrecks) {
      if (!wr.salvaged && (!best || dist(wr, origin) < dist(best, origin))) best = wr;
    }
    return best;
  }

  function searchTarget(game) {
    const m = game.mission;
    if (!m?.rescued || !m.wreckId || m.outpost || m.pendingHull) return null;
    return game.wrecks.find(wr => wr.id === m.wreckId && !wr.salvaged) || null;
  }

  function powerHull(game) {
    const m = game.mission;
    m.outpost = m.pendingHull;
    delete m.pendingHull;
    game.structures.push(new G.Structure(m.outpost.x, m.outpost.y, "beaconTower"));
    transmit(game, "SURVEY 04  /  OUTPOST ONLINE",
      "Your factory got the charger working. The crew left in escape pods. Keep listening.", m.outpost);
  }

  function recoverSignal(game, wreck) {
    const m = game.mission;
    if (!m.rescued || m.outpost || m.pendingHull) return;
    silence(game);
    m.pin = null;
    m.pendingHull = point(wreck);
    if (game.factories.length) powerHull(game);
    else transmit(game, "SURVEY 04", "Charger salvaged. Build a Factory at home to power it.", wreck);
  }

  // A last known sector is enough to set out. It must never act as a map pin.
  function sector(game) {
    return game.mission.bot.x < 0 ? "southwest" : "southeast";
  }

  function searchHint(game) {
    const wr = nearest(game, game.base);
    if (!wr) return "Explore the outer belt";
    const hour = (Math.round(Math.atan2(wr.x, -wr.y) * 6 / Math.PI) + 12) % 12 || 12;
    return "Search near " + hour + " o’clock from home";
  }

  function brief(game) {
    const m = game.mission;
    if (m.rescued) {
      if (m.outpost) return game.stats.cruiseDrive ?
        "The outpost is online. Hold straight in clear tunnels to cruise." :
        "The outpost is online. Fit Cruise Drive in the Ship tab for faster return trips.";
      if (!game.factories.length) return "04 can hear distant wrecks. Build a Factory to power a charger at a salvaged hull.";
      if (!game.state.levels.energyCap) return "Energy Capacity adds 75 power for the longer search.";
      return searchTarget(game) ? "Open MAP to track the distress call. Salvage the hull to restore a charger." :
        searchHint(game) + ". Listen for a distress call.";
    }
    if (m.linked) return "Bring 04 inside the home ring.";
    if (m.waiting) return "04 is waiting where you left it. Find its signal on the map.";
    if (!game.state.levels.laserPower) return "Fit Laser Power to cut a path beyond the dock.";
    const clue = m.heard ? "04 is on your map." : "Last sighting " + sector(game) + " of home.";
    if (game.stats.plasmaDrill) return clue + (game.state.levels.energyCap ?
      " Cut through the glass and fly close to 04." : " Energy Capacity gives you more room for the return.");
    const cost = rescueCost(game);
    return clue + " " + (game.shipyard ? "Plasma Drill" : "Shipyard + drill") +
      " costs " + cost.minerals + " ◈ and " + cost.crystals + " ✦.";
  }

  function onPurchase(game, id) {
    const m = game.mission;
    if (["shipyard", "laserPower", "plasmaDrill"].includes(id)) m.pin = null;
    if (id === "laserPower" && game.state.levels.laserPower === 1 && !m.heard) {
      transmit(game, "TUG 09", "Last saw 04 " + sector(game) + " of home. Listen for two short notes and one long one.", game.base);
    } else if (m.rescued && id === "factory" && m.pendingHull) {
      powerHull(game);
    } else if (m.rescued && (id === "factory" && game.factories.length === 1 ||
        id === "energyCap" && game.state.levels.energyCap === 1 && game.factories.length)) {
      transmit(game, "SURVEY 04  /  CORE ONLINE", brief(game), game.base);
    }
  }

  function rescueCost(game) {
    const yard = game.shipyard ? null : G.CFG.cost.shipyard;
    const drill = G.Economy.augmentDef("plasmaDrill").cost;
    return { minerals: (yard?.minerals || 0) + drill.minerals, crystals: (yard?.crystals || 0) + drill.crystals };
  }

  function purchase(game) {
    if (!game.shipyard) return { name: "Shipyard", cost: G.CFG.cost.shipyard, tab: "structures" };
    if (!game.stats.plasmaDrill) return { name: "Plasma Drill", cost: rescueCost(game), tab: "yard" };
    return null;
  }

  function ready(game, item, withCargo = false) {
    const s = game.state, c = game.player.cargo;
    return s.minerals + (withCargo ? c.m : 0) >= item.cost.minerals &&
      s.crystals + (withCargo ? c.c : 0) >= (item.cost.crystals || 0);
  }

  function recommend(game) {
    const m = game.mission;
    if (!m) return null;
    if (m.rescued && !game.factories.length && !m.outpost) return "factory";
    if (!m.rescued) {
      if (!game.state.levels.laserPower) return "laserPower";
      if (!game.shipyard) return "shipyard";
      if (!game.stats.plasmaDrill) return "plasmaDrill";
    }
    return game.state.levels.energyCap ? null : "energyCap";
  }

  function tab(game) {
    if (!game.mission || game.firstTrip()) return "ship";
    if (game.mission.rescued) return game.factories.length ? "ship" : "structures";
    const item = purchase(game);
    return item && (game.mission.heard || ready(game, item) || game.shipyard) ? item.tab : "ship";
  }

  function guidance(game) {
    const { mission: m, player: p, world: w } = game;
    const item = purchase(game);
    if (m.linked) return { text: "04 linked · Lead it home", targets: [] };
    if (m.pin === "home") return { text: "Tracking home", targets: ["home"] };
    if (m.pin === "search" && searchTarget(game)) return { text: "Uncover the wreck · Salvage its charger", targets: ["search"] };
    if (m.pin === "outpost" && m.outpost) return { text: "Outpost · Recharge", targets: ["outpost"] };
    if (m.pin === "rescue" && m.heard) return { text: game.stats.plasmaDrill ? "Reach 04 · Fly close to link" : "Signal 04 · Scout the chamber", targets: ["rescue"] };
    if (m.waiting) return { text: "Relink with 04", targets: ["rescue"] };
    if (item && m.contact && dist(p, m.bot) <= C.contactRange) {
      return { text: "04 behind glass · Fit a Plasma Drill at home", targets: [] };
    }
    if (m.pin === "crystal") return w.crystalTarget() ? { text: "Follow the crystal seam", targets: ["crystal"] } :
      { text: "Seam spent · Scan nearby galleries", targets: [] };
    if (m.rescued) {
      if (m.outpost) return { text: p.rechargeSource?.kind === "beaconTower" && p.energy < game.stats.energyMax ?
        "Outpost online · Recharge before leaving" : "", targets: [] };
      const factory = !game.factories.length;
      const upgrade = factory ? "factory" : !game.state.levels.energyCap ? "energyCap" : null;
      if (!upgrade) return { text: searchTarget(game) ? "Distress call logged · Open MAP" : searchHint(game), targets: [] };
      const cost = G.CFG.cost[upgrade];
      const label = factory ? "Build a Factory" : "Fit Energy Capacity";
      if (ready(game, { cost }, true)) return { text: p.nearBase ? (factory ? "Structures" : "Ship") + " · " + label :
        "Return home · " + label, targets: [] };
      const shortage = Math.max(0, Math.ceil((cost.crystals || 0) - game.state.crystals - p.cargo.c));
      const need = shortage ? shortage + " ✦" : Math.ceil(cost.minerals - game.state.minerals - p.cargo.m) + " ◈";
      return { text: label + " · Need " + need, targets: shortage && w.crystalTarget() ? ["crystal"] : [] };
    }
    if (m.heard && !m.contact && game.radio) return G.DEV.reducedMotion ?
      { text: "Signal 04 · Follow the bearing", targets: ["rescue"] } :
      { text: "Signal 04 · Follow the pulses", targets: [] };
    if (item && !p.nearBase && (p.cargoRoom() < 1 || (ready(game, item, true) && !ready(game, item)))) {
      return { text: "Return to BASE · Bank your haul", targets: [] };
    }
    if (item && ready(game, item)) return { text: p.nearBase ?
      (game.shipyard ? "Shipyard · Install Plasma Drill" : "Structures · Build Shipyard") :
      "Return to BASE · " + item.name + " ready", targets: [] };
    if (!m.heard) return { text: "Listen " + sector(game) + " of home" + (item ? " · Crystals on MAP" : " for 04"), targets: [] };
    if (!item) return { text: "Drill through · Fly close to 04", targets: ["rescue"] };
    const ore = Math.max(0, Math.ceil(item.cost.minerals - game.state.minerals - p.cargo.m));
    const cry = Math.max(0, Math.ceil((item.cost.crystals || 0) - game.state.crystals - p.cargo.c));
    const need = [ore ? ore + " ◈" : "", cry ? cry + " ✦" : ""].filter(Boolean).join("  ");
    return { text: item.name + " · Need " + need, targets: w.crystalTarget() ? ["crystal"] : [] };
  }

  const screen = (g, p) => g.cam.worldToScreen(p.x, p.y, g.iw, g.ih);
  function arc(ctx, radius, from = 0, to = TAU) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, from, to);
    ctx.stroke();
  }
  function glow(ctx, color, blur = 3) {
    ctx.strokeStyle = ctx.fillStyle = ctx.shadowColor = color;
    ctx.shadowBlur = G.CFG.render.glow ? blur * G.DEV.glow : 0;
  }
  function drawBot(ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    glow(ctx, teal);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-5, -4, 10, 8);
    ctx.fillRect(-8, -2, 2, 5);
    ctx.fillRect(6, -2, 2, 5);
    ctx.fillStyle = paper;
    ctx.fillRect(-2, -1, 4, 2);
    ctx.restore();
  }

  function drawStation(game, ctx, at) {
    const s = game.cam.scale;
    const margin = 65 * s + 12;
    if (at.x < -margin || at.y < -margin || at.x > game.iw + margin || at.y > game.ih + margin) return;
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(s, s);
    ctx.lineWidth = 1.1;
    glow(ctx, gold);
    // Leave the departure lane open. The two upper sockets belong to 04 and 09.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      arc(ctx, 32, -1.19, 1.01);
      arc(ctx, 28, -0.76, 0.55);
      ctx.strokeRect(32, -4, 9, 8);
      ctx.fillRect(35, -1, 3, 2);
      ctx.beginPath();
      ctx.moveTo(14, -29);
      ctx.lineTo(19, -37);
      ctx.lineTo(35, -37);
      ctx.lineTo(35, -49);
      ctx.stroke();
      for (let i = 0; i < 3; i++) ctx.fillRect(14, 30 + i * 7, 2, 2);
      ctx.restore();
    }
    glow(ctx, "#ad6126", 1);
    for (let i = 0; i < 24; i++) {
      ctx.rotate(TAU / 24);
      if (Math.abs(Math.cos((i + 1) * TAU / 24)) > .38) ctx.fillRect(24, -.5, 1.6, 1);
    }
    if (game.mission.rescued) drawBot(ctx, -26, -44, .92);
    ctx.font = "bold 8px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = game.mission.rescued ? teal : paper;
    ctx.fillText("04", -26, -54);
    ctx.fillStyle = paper;
    ctx.fillText("09", 26, -54);
    if (dist(game.base, game.player) > 42) {
      glow(ctx, gold);
      arc(ctx, 12);
      ctx.fillRect(-2, -2, 4, 4);
    }
    ctx.restore();
  }

  // The flash at the emitter and the three wavefronts share the audio clock.
  // A wave can reach the pilot while the source is still outside the view.
  function drawRadio(game, ctx) {
    const radio = game.radio;
    if (!radio) return;
    const s = game.cam.scale, at = screen(game, radio.source);
    const pilot = screen(game, game.player);
    const gap = Math.hypot(pilot.x - at.x, pilot.y - at.y);
    const bearing = Math.atan2(pilot.y - at.y, pilot.x - at.x);
    ctx.save();
    ctx.translate(at.x, at.y);
    glow(ctx, teal, 3);
    if (G.DEV.reducedMotion) {
      ctx.globalAlpha = .7;
      ctx.lineWidth = 1;
      arc(ctx, Math.max(14 * s, gap - 34 * s), bearing - .25, bearing + .25);
    } else {
      for (const start of [0, .19, .41]) {
        const t = radio.age - start;
        if (t < 0 || t >= 1.75) continue;
        const long = start > .4;
        const duration = long ? .41 : .103;
        if (t < duration) {
          ctx.globalAlpha = .8;
          ctx.fillRect(-3 * s, -1.5 * s, 6 * s, 3 * s);
        }
        const r = 10 * s + t * Math.max(100 * s, gap * .97);
        const fade = Math.min(1, (1.75 - t) * 1.6);
        ctx.globalAlpha = fade * (long ? .55 : .31) * (.72 + .28 * radio.strength);
        ctx.lineWidth = long ? 1.3 : .8;
        const half = Math.min(Math.PI, 70 * s / r);
        arc(ctx, r, bearing - half, bearing + half);
      }
    }
    ctx.restore();
  }

  function drawSites(game, ctx) {
    const m = game.mission, s = game.cam.scale;
    const bot = screen(game, m.bot);
    drawRadio(game, ctx);
    if (!m.rescued && (m.linked || (m.heard && dist(game.player, m.bot) <= C.contactRange))) {
      if (m.linked) {
        ctx.save();
        glow(ctx, teal, 2);
        ctx.beginPath();
        ctx.moveTo(bot.x, bot.y);
        for (const node of m.path) {
          const at = screen(game, node);
          ctx.lineTo(at.x, at.y);
        }
        ctx.stroke();
        ctx.restore();
      }
      drawBot(ctx, bot.x, bot.y, s);
    }
    const call = game.signal;
    if (call?.origin && !G.DEV.reducedMotion) {
      const t = (game.time - call.at) / 1.25;
      if (t < 1) {
        const at = screen(game, call.origin);
        ctx.save();
        ctx.translate(at.x, at.y);
        glow(ctx, teal);
        ctx.globalAlpha = 1 - t;
        arc(ctx, (8 + 86 * (2 * t - t * t)) * s);
        ctx.restore();
      }
    }
  }

  function drawBearings(game, ctx) {
    const home = game.mission.pin === "home";
    if ((game.firstTrip() || game.player.brownout) && !home) return;
    const pilot = screen(game, game.player);
    for (const id of home ? ["home"] : guidance(game).targets) {
      const target = id === "home" ? game.base : id === "search" ? searchTarget(game) :
        id === "rescue" ? game.mission.bot : id === "outpost" ? game.mission.outpost : id === "crystal" ? game.world.crystalTarget() : game.world.sites[id];
      if (!target) continue;
      const pos = screen(game, target);
      const dx = pos.x - pilot.x, dy = pos.y - pilot.y;
      const d = Math.hypot(dx, dy);
      if (d < 26) continue;
      const color = id === "home" ? gold : id === "crystal" ? paper : teal;
      const name = { home: "HOME", crystal: "CRYSTAL", rescue: "04", search: "SIGNAL", outpost: "OUTPOST" }[id];
      const width = name.length * 5.5 + 9;
      const margin = width / 2 + 4;
      const reach = Math.min(1, 127 / d,
        (dx > 0 ? game.iw - pilot.x - margin : pilot.x - margin) / Math.max(.01, Math.abs(dx)),
        (dy > 0 ? game.ih - pilot.y - 52 : pilot.y - 54) / Math.max(.01, Math.abs(dy)));
      ctx.save();
      ctx.translate(Math.round(pilot.x + dx * reach), Math.round(pilot.y + dy * reach));
      glow(ctx, color, 3);
      ctx.save();
      ctx.rotate(Math.atan2(dy, dx));
      ctx.beginPath();
      ctx.moveTo(-5, -4);
      ctx.lineTo(6, 0);
      ctx.lineTo(-5, 4);
      ctx.lineTo(-2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      if (d > 60) {
        const y = dy > 0 ? 15 : -15;
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(12,8,4,.92)";
        ctx.fillRect(-width / 2, y - 7, width, 13);
        ctx.fillStyle = color;
        ctx.font = "bold 9px monospace";
        ctx.textAlign = "center";
        ctx.fillText(name, 0, y + 3);
      }
      ctx.restore();
    }
  }
  G.Expedition = { valid, reset, update, detach, tab, recommend, guidance, brief, rescueCost, onPurchase, searchTarget, recoverSignal, drawStation, drawSites, drawBearings };
})(window.G);
