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

  // Every hull keeps one registry name for the life of a world. The order comes
  // from generation, so a name never hints at a position.
  const names = ("KESTREL ORIOLE HERON PETREL MARTIN SHRIKE PLOVER GANNET CURLEW MERLIN OSPREY DUNLIN WHIMBREL TERN " +
    "SKUA FULMAR AVOCET LINNET BITTERN SISKIN HARRIER GODWIT GREBE REDWING SWIFT TEAL ROOK LAPWING").split(" ");
  const limit = 64; // far above the 28 hulls in the outward disc
  const hull = h => inDisc(h) && typeof h.id === "string";
  const unique = ids => new Set(ids).size === ids.length;
  const hulls = list => list == null || (Array.isArray(list) && list.length <= limit &&
    list.every(hull) && unique(list.map(h => h.id)));

  function valid(m) {
    return !!m && pins.includes(m.pin) &&
      (typeof m.heard === "boolean" || typeof m.powered === "boolean") &&
      [m.linked, m.rescued, m.waiting].every(v => typeof v === "boolean") &&
      [m.linked, m.rescued, m.waiting].filter(Boolean).length <= 1 && inDisc(m.bot) &&
      (m.contact == null || typeof m.contact === "boolean") &&
      (m.wreckId == null || typeof m.wreckId === "string") &&
      (m.heardIds == null || (Array.isArray(m.heardIds) && m.heardIds.length <= limit &&
        m.heardIds.every(id => typeof id === "string") && unique(m.heardIds))) &&
      (m.outpostId == null || typeof m.outpostId === "string") &&
      hulls(m.outposts) && hulls(m.pendingHulls) && (m.towedHull == null || hull(m.towedHull)) &&
      (m.outpost == null || inDisc(m.outpost)) && (m.pendingHull == null || inDisc(m.pendingHull)) &&
      Array.isArray(m.path) && m.path.length <= 80 && m.path.every(inDisc);
  }

  function reset(game, data) {
    game.mission = null;
    game.signal = null;
    game.acquired = null;
    silence(game);
    if (game.world.generator !== 35) return;
    const m = game.mission = data?.mission || {
      heard: false, contact: false, linked: false, rescued: false, waiting: false, pin: null,
      heardIds: [], bot: point(game.world.sites.rescue), path: [],
    };
    // b38 pilots already knew 04's coordinates after powering the old mast.
    // Keep their discovery, purchases and paid cache. Retire only the mast.
    if ("powered" in m) {
      m.heard = m.powered || m.waiting || m.rescued || m.linked;
      m.contact = m.linked || m.rescued || m.waiting;
      if (m.pin === "search") m.wreckId = nearest(game, game.base)?.id;
      delete m.powered;
    }
    // Earlier builds remembered a single call. It opens the pilot's log.
    m.heardIds = (m.heardIds || []).filter(id => game.wrecks.some(wr => wr.id === id));
    if (m.wreckId && !m.heardIds.includes(m.wreckId) && game.wrecks.some(wr => wr.id === m.wreckId)) m.heardIds.push(m.wreckId);
    if (m.pin === "relay" || (m.pin === "rescue" && !m.heard)) m.pin = null;
    if (m.pin === "search" && !searchTarget(game)) m.pin = null;
    if (m.pin === "outpost" && !outpostTarget(game)) m.pin = null;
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
      const online = powerHulls(game);
      transmit(game, "04 HOME  /  SURVEY 04", online.length ? list(online) + " can recharge you now. I'm logging every distress call I hear." :
        "I can pick up distress calls farther out. Let’s find 09.", game.base, true);
    }
  }

  // The radio runs on simulation time. Heard IDs and first contact persist.
  // No ship position is published before its call has been received.
  function silence(game) {
    if (game.radio) G.Audio?.quietRadio?.();
    game.radio = null;
    if (game.signal?.radio) game.signal = null;
  }

  // One full call, then the gap that shortens as the pilot closes in.
  const callLength = 1.75, gap = strength => 5.2 - 2.85 * strength;

  // Several ships can be in range. Give each new caller a clear transmission,
  // then return to the tracked hull or the closest one between calls.
  function tune(game, dt) {
    const { mission: m, player: p, radio } = game;
    const near = open(game).filter(wr => dist(wr, p) <= C.wreckRange).sort((a, b) => dist(a, p) - dist(b, p));
    const current = radio && near.includes(radio.source) ? radio.source : null;
    if (current && radio.age < callLength) return current;
    const fresh = near.find(wr => !m.heardIds.includes(wr.id));
    if (fresh) return fresh;
    if (current && radio.age + dt < gap(radio.strength)) return current;
    return near.find(wr => m.pin === "search" && wr.id === m.wreckId) || near[0] || null;
  }

  function hear(game, wr) {
    const m = game.mission;
    m.heardIds.push(wr.id);
    // A new call joins the log without taking over the course the pilot chose.
    if (m.pin !== "search" || !searchTarget(game)) m.wreckId = wr.id;
    const count = contacts(game).length;
    game.signal = { at: game.time, radio: true, from: "DISTRESS CALL  /  " + name(game, wr.id),
      line: "04 logged the transmission. " + (count > 1 ? count + " hulls are on your map." : "The hull is on your map.") };
  }

  function receive(game, source, range, dt) {
    const m = game.mission, p = game.player;
    const d = source ? dist(source, p) : Infinity;
    if (d > range) return silence(game);
    const strength = 1 - d / range;
    const survey = source === m.bot;
    if (survey ? !m.heard : !m.heardIds.includes(source.id)) {
      if (survey) {
        m.heard = true;
        game.signal = { at: game.time, radio: true, from: "04  /  WEAK SIGNAL", line: "…04 here… can anyone hear me?" };
      } else hear(game, source);
      game.acquired = { source, at: game.time };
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
    if (radio.age >= gap(strength)) {
      radio.age = 0;
      G.Audio?.distress?.(strength, (source.x - p.x) / Math.max(1, d));
    }
  }

  function update(game, dt) {
    const { player: p, mission: m, world: w } = game;
    if (!m.rescued && !m.linked && !m.towedHull && (game.stats.plasmaDrill || m.waiting) && dist(p, m.bot) <= C.linkRange &&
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
    else receive(game, tune(game, dt), C.wreckRange, dt);
    if ((m.pin === "home" || (m.pin === "crystal" && game._lastNearBase === false)) && p.nearBase) m.pin = null;
    if (m.pin === "outpost" && dist(p, outpostTarget(game) || p) < C.linkRange) m.pin = null;
    if (game.signal && game.time - game.signal.at > (m.rescued ? 10 : 8)) game.signal = null;
  }

  function nearest(game, origin, list = open(game)) {
    let best = null;
    for (const wr of list) {
      if (!best || dist(wr, origin) < dist(best, origin)) best = wr;
    }
    return best;
  }

  function name(game, id) {
    const i = game.wrecks.findIndex(wr => wr.id === id);
    return i < 0 ? "HULL" : names[(i + game.world.seed) % names.length];
  }
  const list = found => found.map(h => h.name).join(" + ");

  // b40 saved one anonymous {x, y}. Read it alongside the hulls recorded by ID
  // so an earned charger keeps its site and the next delivery joins it.
  function records(game, many, one) {
    const m = game.mission, found = (m?.[many] || []).map(h => ({ id: h.id, ...point(h) }));
    const old = m?.[one];
    if (old && !found.some(h => dist(h, old) < 1)) {
      const wr = game.wrecks.find(w => dist(w, old) < 1);
      found.unshift({ id: wr ? wr.id : "site/" + Math.round(old.x) + "/" + Math.round(old.y), ...point(old) });
    }
    return found;
  }
  const outposts = game => records(game, "outposts", "outpost");
  const pending = game => records(game, "pendingHulls", "pendingHull");

  // Delivered and towed hulls stop calling. An abandoned tow calls again as
  // soon as its wreck is no longer marked as salvaged.
  function open(game) {
    const done = new Set([...outposts(game), ...pending(game)].map(h => h.id));
    if (game.mission?.towedHull) done.add(game.mission.towedHull.id);
    return game.wrecks.filter(wr => !wr.salvaged && !done.has(wr.id));
  }

  function contacts(game) {
    const m = game.mission;
    return m?.rescued && m.heardIds?.length ? open(game).filter(wr => m.heardIds.includes(wr.id)) : [];
  }

  function searchTarget(game) {
    const id = game.mission?.wreckId;
    return id && contacts(game).find(wr => wr.id === id) || null;
  }

  function outpostTarget(game) {
    const all = outposts(game);
    return all.find(o => o.id === game.mission.outpostId) || all[0] || null;
  }

  // Choose one destination, or choose it again to clear the course. A rescue
  // link only leads home. A tow can also stop at a charger on the way.
  function track(game, kind, id) {
    const m = game.mission;
    if (!m) return false;
    const current = kind === "search" ? searchTarget(game) : kind === "outpost" ? outpostTarget(game) : null;
    if (m.pin === kind && (id == null || current?.id === id)) {
      game.pinSite(null);
      return false;
    }
    if (kind !== "home" && (m.linked || (m.towedHull && kind !== "outpost"))) return false;
    if (kind === "search" || kind === "outpost") {
      const target = id == null ? current : (kind === "search" ? contacts : outposts)(game).find(h => h.id === id);
      if (!target) return false;
      m[kind === "search" ? "wreckId" : "outpostId"] = target.id;
    }
    game.pinSite(kind);
    return m.pin === kind;
  }

  // The hull leaves the pilot's list when its part leaves the site. Its ID
  // stays in the log, so dropping the tow never loses a found ship.
  function claimHull(game, wreck) {
    const m = game.mission;
    if (!m) return;
    if (!m.heardIds.includes(wreck.id)) m.heardIds.push(wreck.id);
    if (game.radio?.source === wreck) silence(game);
    if (game.acquired?.source === wreck) game.acquired = null;
    if (m.wreckId !== wreck.id) return;
    delete m.wreckId;
    if (m.pin === "search") m.pin = null;
  }

  // A repair needs 04 to guide it and a Factory to build it. Either can come
  // first. Each stored part becomes a charger at the hull it came from.
  function powerHulls(game) {
    const m = game.mission, parts = pending(game);
    if (!m.rescued || !game.factories.length || !parts.length) return [];
    m.outposts = [...outposts(game), ...parts];
    m.outpost ||= point(m.outposts[0]);
    delete m.pendingHull;
    delete m.pendingHulls;
    for (const { x, y } of parts) {
      if (!game.structures.some(st => st.kind === "beaconTower" && dist(st, { x, y }) < 1)) {
        game.structures.push(new G.Structure(x, y, "beaconTower"));
      }
    }
    return parts.map(h => ({ ...h, name: name(game, h.id) }));
  }

  function announce(game, online, origin) {
    transmit(game, list(online) + "  /  " + (online.length > 1 ? "OUTPOSTS" : "OUTPOST") + " ONLINE",
      (online.length > 1 ? "The chargers are" : "The charger is") + " running back at the wreck. The crew left in escape pods. Keep listening.", origin);
  }

  // Deliver this wreck's part. Calling again for the same hull does nothing.
  function recoverSignal(game, wreck) {
    const m = game.mission;
    if (!m || [...outposts(game), ...pending(game)].some(h => h.id === wreck.id || dist(h, wreck) < 1)) return false;
    claimHull(game, wreck);
    m.pendingHulls = [...pending(game), { id: wreck.id, ...point(wreck) }];
    delete m.pendingHull;
    const origin = game.player.nearBase ? game.base : wreck, online = powerHulls(game);
    if (online.length) announce(game, online, origin);
    else transmit(game, name(game, wreck.id) + "  /  CHARGER RECOVERED", !m.rescued ?
      "Stored at BASE. Bring 04 home to guide the repair." :
      "Stored at BASE. Open Station and build a Factory to power it.", origin);
    return true;
  }

  // Every hull brought in, by name. Newest work first.
  function hullLog(game) {
    const m = game.mission, tow = m?.towedHull;
    const entry = state => h => ({ id: h.id, name: name(game, h.id), ...point(h), state });
    return [...(tow ? [tow].map(entry("tow")) : []),
      ...pending(game).map(entry("stored")).reverse(), ...outposts(game).map(entry("online")).reverse()];
  }

  // A last known sector is enough to set out. It must never act as a map pin.
  function sector(game) {
    return game.mission.bot.x < 0 ? "southwest" : "southeast";
  }

  function searchHint(game) {
    const wr = nearest(game, game.base, open(game).filter(w => !game.mission.heardIds.includes(w.id)));
    if (!wr) return "Explore the outer belt";
    const hour = (Math.round(Math.atan2(wr.x, -wr.y) * 6 / Math.PI) + 12) % 12 || 12;
    return "Search near " + hour + " o’clock from home";
  }

  function brief(game) {
    const m = game.mission;
    if (m.towedHull) return "The charger from " + name(game, m.towedHull.id) + " is in tow. Bring it inside the home ring.";
    if (m.rescued) {
      const online = outposts(game).length, stored = pending(game).length, calls = contacts(game).length;
      if (!game.factories.length) return stored ?
        stored + (stored > 1 ? " recovered chargers are" : " recovered charger is") + " stored here. Build a Factory in Station to power " + (stored > 1 ? "them." : "it.") :
        "04 can hear distant wrecks. Build a Factory in Station to power a charger at a salvaged hull.";
      if (!online && !game.state.levels.energyCap) return "Energy Capacity in Ship adds 75 power for the longer search.";
      const network = online ? online + (online > 1 ? " outposts" : " outpost") + " online. " : "";
      if (calls) return network + (calls > 1 ? calls + " calls logged. Choose a hull in Expedition or on the map." :
        "Track the call and tow the charger home to restore power at the hull.");
      if (online && !game.stats.cruiseDrive) return network + "Fit Cruise Drive in Ship for faster return trips.";
      return network + searchHint(game) + ". Listen for a distress call.";
    }
    if (m.linked) return "Bring 04 inside the home ring.";
    if (m.waiting) return "04 is waiting where you left it. Find its signal on the map.";
    if (!game.state.levels.laserPower) return "Fit Laser Power to cut a path beyond the dock.";
    const clue = m.heard ? "04 is on your map." : "Last sighting " + sector(game) + " of home.";
    if (game.stats.plasmaDrill) return clue + (game.state.levels.energyCap ?
      " Cut through the glass and fly close to 04." : " Energy Capacity gives you more room for the return.");
    if (drillStored(game)) return "Your Plasma Drill is stored. Refit it for free in Expedition.";
    const cost = rescueCost(game);
    return clue + " " + (game.shipyard ? "Plasma Drill" : "Shipyard + drill") +
      " costs " + cost.minerals + " ◈ and " + cost.crystals + " ✦.";
  }

  function onPurchase(game, id) {
    const m = game.mission;
    if (!m.rescued && ["shipyard", "laserPower", "plasmaDrill"].includes(id)) m.pin = null;
    if (id === "laserPower" && game.state.levels.laserPower === 1 && !m.heard) {
      transmit(game, "TUG 09", "Last saw 04 " + sector(game) + " of home. Listen for two short notes and one long one.", game.base);
      return;
    }
    const online = id === "factory" ? powerHulls(game) : [];
    if (online.length) announce(game, online, game.base);
    else if (m.rescued && (id === "factory" && game.factories.length === 1 ||
        id === "energyCap" && game.state.levels.energyCap === 1 && game.factories.length)) {
      transmit(game, "SURVEY 04  /  CORE ONLINE", brief(game), game.base);
    }
  }

  function rescueCost(game) {
    const yard = game.shipyard ? null : G.CFG.cost.shipyard;
    const drill = G.Economy.augmentDef("plasmaDrill").cost;
    return { minerals: (yard?.minerals || 0) + drill.minerals, crystals: (yard?.crystals || 0) + drill.crystals };
  }

  function drillStored(game) {
    return !game.stats.plasmaDrill && G.Economy.augmentLevel(game.state, "plasmaDrill") > 0;
  }

  function purchase(game) {
    return game.stats.plasmaDrill || drillStored(game) ? null :
      { name: game.shipyard ? "Plasma Drill" : "Yard + drill", cost: rescueCost(game) };
  }

  function ready(game, item, withCargo = false) {
    if (G.DEV.godMode) return true;
    const s = game.state, c = game.player.cargo;
    return s.minerals + (withCargo ? c.m : 0) >= item.cost.minerals &&
      s.crystals + (withCargo ? c.c : 0) >= (item.cost.crystals || 0);
  }

  function recommend(game) {
    const m = game.mission;
    if (!m) return null;
    if (m.rescued && !game.factories.length && !outposts(game).length) return "factory";
    if (!m.rescued) {
      if (!game.state.levels.laserPower) return "laserPower";
      if (drillStored(game)) return null;
      if (!game.stats.plasmaDrill) return "plasmaDrill";
    }
    return game.state.levels.energyCap ? null : "energyCap";
  }

  function tab(game) {
    if (!game.mission) return "ship";
    if (game.mission.rescued) return game.factories.length ? "ship" : "station";
    return "expedition";
  }

  function guidance(game) {
    const { mission: m, player: p, world: w } = game;
    const item = purchase(game);
    if (m.linked) return { text: "04 linked · Lead it home", targets: [] };
    if (m.pin === "outpost" && outpostTarget(game)) return { text: name(game, outpostTarget(game).id) + " outpost · Recharge", targets: ["outpost"] };
    if (m.towedHull) return { text: name(game, m.towedHull.id) + " charger in tow · Return to BASE", targets: ["home"] };
    if (m.pin === "home") return { text: "Tracking home", targets: ["home"] };
    if (m.pin === "search" && searchTarget(game)) return { text: name(game, m.wreckId) + " · Uncover it and salvage the charger", targets: ["search"] };
    if (m.waiting) return { text: "Relink with 04", targets: ["rescue"] };
    if (!m.rescued && drillStored(game) && m.pin !== "crystal") {
      return { text: p.nearBase ? "Expedition · Refit Plasma Drill for free" : "Drill stored · Refit at home", targets: [] };
    }
    if (item && m.contact && dist(p, m.bot) <= C.contactRange) {
      if (w.reflectCells && !ready(game, item, true) && p.cargoRoom() >= 1 &&
          [...w.reflectCells].some(id => w.density[id] > w.cfg.threshold)) {
        return { text: "Bounce your beam off the glass to mine the side seam", targets: [] };
      }
      return { text: "04 behind glass · Fit a Plasma Drill at home", targets: [] };
    }
    if (m.pin === "rescue" && m.heard) return { text: game.stats.plasmaDrill ? "Reach 04 · Fly close to link" : "Signal 04 · Scout the chamber", targets: ["rescue"] };
    if (m.pin === "crystal") return w.crystalTarget() ? { text: "Follow the crystal seam", targets: ["crystal"] } :
      { text: "Seam spent · Scan nearby galleries", targets: [] };
    if (m.rescued) {
      if (p.rechargeSource?.kind === "beaconTower" && p.energy < game.stats.energyMax) {
        return { text: "Outpost online · Recharge before leaving", targets: [] };
      }
      const online = outposts(game).length, factory = !game.factories.length && !online;
      const upgrade = factory ? "factory" : !online && !game.state.levels.energyCap ? "energyCap" : null;
      const calls = contacts(game).length;
      if (!upgrade) return { text: calls ? (calls > 1 ? calls + " distress calls" : "Distress call") + " logged · Open MAP" : searchHint(game), targets: [] };
      const cost = G.CFG.cost[upgrade];
      const label = factory ? "Build a Factory" : "Fit Energy Capacity";
      if (ready(game, { cost }, true)) return { text: p.nearBase ? (factory ? "Station" : "Ship") + " · " + label :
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
      "Expedition · Fit Plasma Drill" :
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
  // Four fine corners. The same mark frames a new call and a chosen target.
  function brackets(ctx, half, leg) {
    ctx.beginPath();
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.moveTo(x * half, y * (half - leg));
      ctx.lineTo(x * half, y * half);
      ctx.lineTo(x * (half - leg), y * half);
    }
    ctx.stroke();
  }

  // Lock on to a new caller in three beats: close the corners, set the range
  // ticks, name the ship. Then clear the view.
  function drawAcquired(game, ctx) {
    const call = game.acquired;
    if (!call) return;
    const t = game.time - call.at, hold = 2.8;
    if (t < 0 || t >= hold) {
      game.acquired = null;
      return;
    }
    const at = screen(game, call.source), still = G.DEV.reducedMotion;
    const close = still ? 1 : 1 - (1 - Math.min(1, t / .45)) ** 3;
    ctx.save();
    ctx.translate(Math.round(G.util.clamp(at.x, 32, game.iw - 32)), Math.round(G.util.clamp(at.y, 72, game.ih - 72)));
    glow(ctx, teal, 2);
    ctx.lineWidth = 1;
    ctx.globalAlpha = Math.min(1, (hold - t) / .5) * (.35 + .6 * close);
    brackets(ctx, 30 - 17 * close, 5);
    if (still || t > .45) {
      for (const [x, y] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) ctx.fillRect(x * 17 - (x ? 2 : .5), y * 17 - (y ? 2 : .5), x ? 4 : 1, y ? 4 : 1);
    }
    if (still || t > .62) {
      ctx.shadowBlur = 0;
      ctx.font = "bold 9px monospace";
      ctx.textAlign = "center";
      const label = call.source === game.mission.bot ? "04" : name(game, call.source.id);
      const width = label.length * 5.5 + 7;
      ctx.fillStyle = "rgba(12,8,4,.86)";
      ctx.fillRect(-width / 2, 22, width, 12);
      ctx.fillStyle = teal;
      ctx.fillText(label, 0, 31);
    }
    ctx.restore();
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
    drawAcquired(game, ctx);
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
        id === "rescue" ? game.mission.bot : id === "outpost" ? outpostTarget(game) : id === "crystal" ? game.world.crystalTarget() : game.world.sites[id];
      if (!target) continue;
      const pos = screen(game, target);
      const dx = pos.x - pilot.x, dy = pos.y - pilot.y;
      const d = Math.hypot(dx, dy);
      if (d < 26) continue;
      const color = id === "home" ? gold : id === "crystal" ? paper : teal;
      const label = { home: "HOME", crystal: "CRYSTAL", rescue: "04" }[id] || name(game, target.id);
      const width = label.length * 5.5 + 9;
      const margin = width / 2 + 4;
      const reach = Math.min(1, 127 / d,
        (dx > 0 ? game.iw - pilot.x - margin : pilot.x - margin) / Math.max(.01, Math.abs(dx)),
        (dy > 0 ? game.ih - pilot.y - 52 : pilot.y - 54) / Math.max(.01, Math.abs(dy)));
      ctx.save();
      ctx.translate(Math.round(pilot.x + dx * reach), Math.round(pilot.y + dy * reach));
      glow(ctx, color, 3);
      if (reach === 1) {
        ctx.lineWidth = 1;
        brackets(ctx, 9, 4);
      } else {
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
      }
      if (d > 60) {
        const y = dy > 0 ? 18 : -18;
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(12,8,4,.92)";
        ctx.fillRect(-width / 2, y - 7, width, 13);
        ctx.fillStyle = color;
        for (const side of [-1, 1]) ctx.fillRect(side * width / 2 - .5, y - 3, 1, 5);
        ctx.font = "bold 9px monospace";
        ctx.textAlign = "center";
        ctx.fillText(label, 0, y + 3);
      }
      ctx.restore();
    }
  }
  G.Expedition = { valid, reset, update, detach, tab, recommend, guidance, brief, rescueCost, onPurchase, searchTarget,
    outposts, contacts, hullLog, hullName: name, track, claimHull, recoverSignal, drawStation, drawSites, drawBearings };
})(window.G);
