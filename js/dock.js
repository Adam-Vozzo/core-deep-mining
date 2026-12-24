// The CORE dock: Expedition, Ship and Station for the central campaign.
// Every figure comes from the live save or from the same functions checkout uses.
(function (G) {
  "use strict";
  const CFG = G.CFG, Eco = G.Economy, UI = G.UI;
  const { resources, balance } = UI;
  const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const seconds = v => Number.isFinite(v) ? amount.format(v) + "s" : "∞";
  const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  const num = v => amount.format(Math.round(v * 100) / 100);
  const esc = v => String(v).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const ROMAN = ["Off", "I", "II", "III", "IV", "V"];
  const TABS = [{ id: "expedition", name: "Expedition" }, { id: "ship", name: "Ship" }, { id: "station", name: "Station" }];
  const Dock = { status: "" };
  let shown = {}; // the values on screen before the last action
  let bound = null;

  // ---------- figures ----------

  // Outstanding cost, item by item. Balances round down, so a gap is never hidden.
  function missing(state, cost) {
    if (G.DEV.godMode) return [];
    return resources.filter(r => (cost[r.key] || 0) > state[r.key])
      .map(r => ({ ...r, amount: num(cost[r.key] - balance(state[r.key])) }));
  }
  const symbols = list => list.map(r => r.amount + " " + r.icon).join(" · ");
  const words = list => list.map(r => r.amount + " " + (r.amount === "1" || r.key === "catalyst" ? r.name : r.name + "s")).join(" and ");
  const parts = cost => resources.filter(r => cost[r.key]).map(r => ({ ...r, amount: num(cost[r.key]) }));

  // The checkout price: the yard drops out once it is built.
  const drillCost = game => G.Expedition.rescueCost(game);

  Dock.outposts = game => G.Expedition.outposts(game);

  // The one thing worth saving for. Destinations can be tracked alongside it.
  Dock.project = function (game) {
    const s = game.state, m = game.mission;
    if (!m.rescued) {
      if (!s.levels.laserPower) return { id: "laserPower", name: "Laser Power", short: "Laser", cost: Eco.cost("laserPower", 0) };
      if (!Eco.augmentLevel(s, "plasmaDrill")) {
        return { id: "plasmaDrill", name: game.shipyard ? "Plasma Drill" : "Shipyard + Plasma Drill", short: "Drill", cost: drillCost(game) };
      }
    } else if (!game.factories.length && !Dock.outposts(game).length) {
      return { id: "factory", name: "Factory", short: "Factory", cost: Eco.cost("factory", s.levels.factory) };
    }
    return s.levels.energyCap ? null : { id: "energyCap", name: "Energy Capacity", short: "Battery", cost: Eco.cost("energyCap", 0) };
  };

  // What is left, and what the project will still need, after buying one offer.
  Dock.projection = function (game, id, cost) {
    const bank = {};
    for (const { key } of resources) bank[key] = game.state[key] - (cost[key] || 0);
    const project = Dock.project(game);
    if (!project || project.id === id) return { bank, project: null, gap: [] };
    let target = project.cost;
    // A yard built on its own is already paid for when the drill is fitted.
    if (project.id === "plasmaDrill" && id === "shipyard") target = Eco.augmentTierCost(Eco.augmentDef("plasmaDrill"), 0);
    return { bank, project, gap: missing(bank, target) };
  };

  function readings(state) {
    const stats = Eco.derive(state), power = Eco.powerPreview(state);
    return [
      { id: "cutter", name: "Cutter", value: Math.round(100 * stats.laserPower / (CFG.laser.power0 * G.DEV.mining)), unit: "%" },
      { id: "hold", name: "Hold", value: Math.round(stats.cargoCapacity), unit: "" },
      { id: "charge", name: "Charge", value: Math.round(stats.energyMax), unit: "" },
      { id: "recharge", name: "Dock charge", value: Math.round(stats.recharge), unit: "/s" },
      { id: "scan", name: "Scan", value: Math.round(stats.scannerRange), unit: "u" },
      { id: "thrust", name: "Flight", value: power.thrust, unit: "s" },
      { id: "cut", name: "Cutting", value: power.cut, unit: "s" },
      { id: "speed", name: "Thrust", value: Math.round(100 * stats.accel / (CFG.player.accel * stats.sqrtI * G.DEV.shipAccel)), unit: "%" },
      { id: "cruise", name: "Cruise", value: stats.cruiseDrive ? 1.8 : 1, unit: "×" },
    ];
  }

  function changes(before, after) {
    return before.map((b, i) => ({ ...b, next: after[i].value })).filter(r => r.value !== r.next);
  }

  // Read the purchase through the same derivation the flight model uses.
  Dock.preview = function (state, id) {
    const next = { ...state, levels: { ...state.levels }, augments: { ...state.augments }, active: { ...state.active } };
    const def = Eco.augmentDef(id);
    if (def) {
      next.augments[id] = Eco.augmentMax(def) > 1 ? Eco.augmentLevel(state, id) + 1 : true;
      delete next.active[id]; // checkout switches a new fitting on
    } else next.levels[id] = (next.levels[id] || 0) + 1;
    return changes(readings(state), readings(next));
  };

  function botReadings(levels, influence) {
    const b = Eco.deriveBotStats(levels, influence);
    return [["Bots", b.botBay, ""], ["Range", b.botReach, "u"], ["Drill", 100 * b.botPower / CFG.bot.power0, "%"], ["Hopper", b.botCapacity, ""]]
      .map(([name, value, unit]) => ({ name, value: Math.round(value * 10) / 10, unit }));
  }
  function botPreview(game, factory, id) {
    const next = { ...factory.levels, [id]: (factory.levels[id] || 0) + 1 };
    return changes(botReadings(factory.levels, game.stats.influence), botReadings(next, game.stats.influence));
  }

  function bearing(game, p) {
    const dx = p.x - game.base.x, dy = p.y - game.base.y;
    const degrees = (Math.round(Math.atan2(dx, -dy) * 180 / Math.PI) + 360) % 360;
    return { angle: Math.atan2(dy, dx), distance: Math.hypot(dx, dy),
      text: whole.format(Math.hypot(dx, dy)) + "u " + String(degrees).padStart(3, "0") + "°" };
  }

  // The survey map already decides what a pilot has earned the right to know.
  Dock.destinations = game => (G.Chart?.describe ? G.Chart.describe(game).points : [])
    .filter(t => t.id !== "home" && t.id !== "starter");

  // ---------- pieces ----------

  function price(cost, state) {
    return '<span class="dock-price">' + parts(cost).map(r =>
      '<span class="' + r.cls + (!G.DEV.godMode && cost[r.key] > state[r.key] ? " insufficient" : "") + '"><i aria-hidden="true">' + r.icon + "</i> " +
      r.amount + '<span class="dock-sr"> ' + r.key + "</span></span>").join("") + "</span>";
  }
  const button = (action, label, o = {}) => '<button type="button" data-do="' + esc(action) + '" class="dock-btn ' + (o.cls || "alt") + '"' +
    (o.offer ? ' data-offer="' + esc(o.offer) + '"' : "") + (o.aria ? ' aria-label="' + esc(o.aria) + '"' : "") +
    (o.title ? ' title="' + esc(o.title) + '"' : "") + (o.pressed == null ? "" : ' aria-pressed="' + o.pressed + '"') + (o.disabled ? " disabled" : "") + ">" + label + "</button>";
  const state = (label, cls = "", offer = "") => '<span class="dock-state ' + cls + '"' +
    (offer ? ' data-offer="' + esc(offer) + '"' : "") + ">" + esc(label) + "</span>";
  const deltas = list => !list.length ? "" : '<span class="dock-deltas">' + list.map(r => "<span><b>" + r.name + "</b> " +
    amount.format(r.value) + r.unit + ' <i aria-hidden="true">→</i><span class="dock-sr"> to </span> <em>' + amount.format(r.next) + r.unit + "</em></span>").join("") + "</span>";

  function row(o) {
    return '<article class="dock-row ' + (o.cls || "") + '"' + (o.id ? ' data-row="' + esc(o.id) + '"' : "") + '><div class="dock-main"><h4>' +
      esc(o.name) + (o.tag ? " <small>" + esc(o.tag) + "</small>" : "") + "</h4>" +
      (o.desc ? "<p>" + esc(o.desc) + "</p>" : "") + (o.extra || "") +
      (o.note ? '<p class="dock-note ' + (o.warn ? "warn" : "") + '">' + esc(o.note) + "</p>" : "") + "</div>" +
      (o.right ? '<div class="dock-side">' + o.right + "</div>" : "") + "</article>";
  }
  function tape(id, name, value, max, text, cls = "") {
    const fill = Math.max(0, Math.min(100, max > 0 ? 100 * value / max : 0));
    return '<div class="dock-tape ' + cls + '"><span>' + esc(name) + '</span><strong data-value="' + id + '">' + text +
      '</strong><i aria-hidden="true"><b data-fill="' + id + '" style="width:' + fill.toFixed(1) + '%"></b></i></div>';
  }

  // Only the chosen fitting has an open inspector. It and the quick action
  // at the end of the leader use exactly the same transaction and price.
  function quote(game, o) {
    if (!o.cost || o.owned || o.locked || o.noSpace) return null;
    const short = missing(game.state, o.cost);
    const command = "buy:" + o.id + (o.factory == null ? "" : ":" + o.factory);
    return { command, short, spoken: short.length ? "Need " + words(short) + " for " + o.name :
      o.action + " " + o.name + (G.DEV.godMode ? " for free" : " for " + words(parts(o.cost))) };
  }

  function inspector(game, o) {
    const s = game.state, q = quote(game, o);
    const info = o.owned ? state(o.owned, "on", o.id) : o.locked || o.noSpace ?
      (o.cost ? price(o.cost, s) : "") + state(o.locked || "No free pad in range", "", o.id) : "";
    if (!q) return row({ ...o, right: o.control ? '<div class="dock-fitted" data-offer="' + esc(o.id) + '">' + o.control + '</div>' : o.right || info });
    const short = q.short.length;
    let note = "", warn = false;
    if (G.DEV.godMode) note = "God Mode · Free to test";
    else if (!short) {
      const after = Dock.projection(game, o.id, o.cost);
      const left = resources.filter(r => o.cost[r.key] || s[r.key] >= 0.01).map(r => num(balance(after.bank[r.key])) + " " + r.icon);
      note = "Leaves " + left.join(" · ") + ".";
      if (after.project) {
        warn = after.gap.length > 0;
        note += warn ? " " + after.project.short + " then needs " + symbols(after.gap) + " more." : " " + after.project.short + " stays funded.";
      }
    }
    return row({ ...o, note, warn, cls: short ? "short" : "ready",
      extra: deltas(o.deltas || []) + (o.extra || ""),
      right: (o.control || "") + '<div class="dock-buy">' + (G.DEV.godMode ? "" : price(o.cost, s)) + button(q.command, short ? "Need " + symbols(q.short) : o.action,
        { cls: "primary", offer: o.id, disabled: short, aria: q.spoken }) + "</div>" });
  }

  // Free, reversible settings. Each one states its own endurance before a tap.
  function control(game, def) {
    const s = game.state;
    if (!Eco.canRefit(s, def.id)) return "";
    const owned = Eco.augmentLevel(s, def.id), active = Eco.activeLevel(s, def.id), tiers = Eco.augmentMax(def) > 1;
    const settings = Array.from({ length: owned + 1 }, (_, level) => {
      const next = { ...s, active: { ...s.active } };
      Eco.setActive(next, def.id, level);
      return { level, ...Eco.powerPreview(next) };
    });
    const measure = ["thrust", "cut"].find(key => settings.some(p => p[key] !== settings[0][key]));
    const meaning = measure === "thrust" ? "at full thrust" : "thrusting and cutting";
    return '<div class="dock-switch" role="group" aria-label="' + esc(def.name) + '">' + settings.map(p =>
      button("equip:" + def.id + ":" + p.level, (tiers ? ROMAN[p.level] : p.level ? "On" : "Off") + (measure ? "<small>" + seconds(p[measure]) + "</small>" : ""), {
        pressed: active === p.level,
        aria: def.name + (p.level ? tiers ? " tier " + p.level : " on" : " off") + (measure ? ", " + seconds(p[measure]) + " " + meaning : ""),
      })).join("") + "</div>" + (measure ? '<p class="dock-caption">Battery life ' + meaning + "</p>" : "");
  }

  function gauges(game) {
    const p = Eco.powerPreview(game.state), stats = game.stats, ship = game.player;
    const drain = Math.round(p.drain * 10) / 10;
    return '<div class="dock-tapes">' +
      tape("charge", "Charge", ship.energy, stats.energyMax, G.DEV.godMode ? "∞" : Math.floor(ship.energy) + " / " + Math.floor(stats.energyMax)) +
      tape("hold", "Hold", ship.cargoLoad || 0, stats.cargoCapacity, Math.floor(ship.cargoLoad || 0) + " / " + whole.format(Math.floor(stats.cargoCapacity))) +
      tape("thrust", "Full thrust", p.thrust, 60, seconds(p.thrust), "signal") + tape("cut", "Thrust + cutting", p.cut, 60, seconds(p.cut), "signal") + "</div>" +
      '<p class="dock-caption">From a full battery in open space. ' + (drain > 0 ? "Equipment draws " + num(drain) + " charge/s at rest." :
        drain < 0 ? "The Recharger returns " + num(-drain) + " charge/s at rest." : "Nothing draws charge at rest.") + "</p>";
  }

  function chapter(game) {
    const m = game.mission, s = game.state, project = Dock.project(game);
    const gap = project ? missing(s, project.cost) : [];
    if (m.towedHull) return ["Salvage", "Bring the charger home", G.Expedition.brief(game)];
    if (!m.rescued) {
      if (m.linked) return ["Rescue / 01", "Bring 04 inside the ring", "04 is on your line. Lead it home along your cut."];
      if (project?.id === "laserPower") {
        const pair = s.levels.cargo ? 0 : project.cost.minerals + Eco.cost("cargo", 0).minerals;
        return ["First cut", "Fit a stronger laser", (G.DEV.godMode ? "Fit a laser to speed up mining." : gap.length ? "Mine the marked seam and bring back " + words(gap) + "." : "Your first haul covers it.") +
          (pair && !G.DEV.godMode ? " " + pair + " minerals would add a larger hold too." : "")];
      }
      const clue = m.heard || m.waiting ? "" : "Last seen " + (m.bot.x < 0 ? "southwest" : "southeast") + " of home. Listen for two short notes and one long one.";
      if (project?.id === "plasmaDrill") {
        const seam = game.world.reflectCells && [...game.world.reflectCells].some(id => game.world.density[id] > game.world.cfg.threshold);
        const hint = seam && gap.some(r => r.key === "minerals") ? "Bounce a shot off 04’s glass to mine the seam beside it." : "04 is sealed behind violet glass.";
        return ["Rescue / 01", m.heard ? "Reach Survey 04" : "Find Survey 04",
          clue || (gap.length ? hint : "You can fit the drill now and cut through 04’s glass.")];
      }
      if (!Eco.activeLevel(s, "plasmaDrill")) return ["Rescue / 01", "Refit the Plasma Drill", "The drill is in storage. Your beam will bounce off 04’s glass until you switch it on."];
      return ["Rescue / 01", "Bring 04 home", clue || (m.waiting ? "04 is holding where you left it. Fly close to relink." : "Cut through the glass, fly close and lead 04 back along your tunnel.")];
    }
    const calls = G.Expedition.contacts(game).length, online = Dock.outposts(game).length;
    const stored = G.Expedition.hullLog(game).some(h => h.state === "stored");
    const title = !game.factories.length ? stored ? "Power the salvaged charger" : "Put a bot to work" :
      calls ? calls > 1 ? "Choose a distress call" : "Answer the distress call" : online ? "Push past the outpost" : "Listen for another ship";
    return ["Survey 04 / 0" + Math.min(9, 2 + online), title, G.Expedition.brief(game)];
  }

  function shipOffer(game, id) {
    const def = Eco.UPGRADES.ship.find(d => d.id === id), level = game.state.levels[id] || 0;
    const single = def.max === 1, maxed = def.max != null && level >= def.max;
    return { id, name: def.name, tag: single ? "" : "Lv " + level, desc: def.desc, cost: Eco.cost(id, level),
      action: single ? "Install" : "Upgrade", owned: maxed ? single ? "Installed" : "Max level" : "", deltas: maxed ? [] : Dock.preview(game.state, id) };
  }

  function structureOffer(game, def) {
    const built = def.id === "shipyard" && !!game.shipyard, level = game.state.levels[def.id] || 0;
    return { id: def.id, name: def.name.replace(/^Build /, ""), tag: level && !built ? "Built " + level : "",
      desc: def.id === "shipyard" ? "Unlock equipment for the six systems on your ship." : def.desc,
      cost: Eco.cost(def.id, level), action: "Build", noSpace: !built && !game.buildPad(def.id), owned: built ? "Built" : "" };
  }

  function drillOffer(game) {
    const drill = Eco.augmentDef("plasmaDrill"), yard = !game.shipyard;
    const each = parts(Eco.augmentTierCost(drill, 0));
    return { id: drill.id, name: yard ? "Shipyard + Plasma Drill" : drill.name,
      desc: yard ? num(Eco.cost("shipyard", 0).minerals) + " ◈ builds the yard. " + each.map(r => r.amount + " " + r.icon).join(" and ") + " fits the drill. One payment." :
        drill.desc + " The yard is already paid for.",
      cost: drillCost(game), action: yard ? "Build & fit" : "Install", noSpace: yard && !game.buildPad("shipyard") };
  }

  function equipmentOffer(game, def) {
    const s = game.state, level = Eco.augmentLevel(s, def.id), max = Eco.augmentMax(def);
    if (def.id === "plasmaDrill" && !level) return drillOffer(game);
    const switched = control(game, def), active = Eco.activeLevel(s, def.id);
    const status = !level ? "" : active ? max > 1 ? "Running " + ROMAN[active] : "Fitted" : "Stored";
    const common = { id: def.id, name: def.name, desc: def.desc, control: switched, tag: [def.special && s.unlocked?.[def.id] ? "Salvaged" : "", max > 1 ? "Lv " + level + "/" + max : "", switched ? status : ""].filter(Boolean).join(" · ") };
    if (level >= max) return { ...common, owned: "Fitted" };
    const cost = Eco.augmentTierCost(def, level);
    if (!G.DEV.godMode && def.id === "compass" && !game.mission.rescued) return { ...common, cost, locked: "Bring 04 home", deltas: [] };
    if (!G.DEV.godMode && !game.shipyard) return { ...common, cost, locked: "Needs Shipyard", deltas: [] };
    return { ...common, cost, action: level ? "Upgrade to " + ROMAN[level + 1] : "Install", deltas: Dock.preview(s, def.id) };
  }

  // Each socket owns a small set of related fittings. Only the selected
  // socket's options are expanded, and its last selection survives tab changes.
  const loadout = [
    ["cutter", "Cutter", ["laserPower", "plasmaDrill", "laserStrength", "overdrive", "autoTarget", "twinBeams", "burstFire"]],
    ["survey", "Survey", ["homeNav", "veinScanner", "flashlight", "compass", "resonance"]],
    ["cargo", "Cargo", ["cargo", "tractor", "siphon"]],
    ["power", "Power", ["energyCap", "reserveCells", "recharger"]],
    ["hull", "Hull", ["hullPlating", "phaseDrive"]],
    ["drive", "Drive", ["cruiseDrive", "speed"]],
  ];
  const display = G.DockDisplay;
  const endurance = p => seconds(p.thrust) + " flight · " + seconds(p.cut) + " cutting";
  const structure = (game, id) => structureOffer(game, Eco.UPGRADES.structures.find(d => d.id === id));
  const choice = (id, name, desc, right, tag) => ({ id, name, desc, right, tag });
  const slot = (id, name, info, items, extra) => ({ id, name, info, items, ...extra });
  const selectedItem = n => n.items.find(o => String(o.id) === choices[UI.tab][n.id]) || n.items[0];
  const nav = (command, label) => button(command, label, { cls: "primary" });
  const money = cost => G.DEV.godMode ? "Free" : symbols(parts(cost));
  let sockets, active, choices, focusByTab, factoryIndex, enter, direction, confirmed;

  function ship(game) {
    const s = game.state, stats = game.stats;
    const info = {
      cutter: readings(s)[0].value + "% power", survey: Math.round(stats.scannerRange) + "u scan",
      cargo: G.DEV.godMode ? "∞ capacity" : Math.round(stats.cargoCapacity) + " capacity",
      power: G.DEV.godMode ? "∞ charge" : Math.round(stats.energyMax) + " charge",
      hull: Eco.ownsAugment(s, "phaseDrive") ? "Phase" : Eco.ownsAugment(s, "hullPlating") ? "Plated" : "Standard",
      drive: stats.cruiseDrive ? "1.8× cruise" : Eco.ownsAugment(s, "speed") ? "Afterburners" : "Standard",
    };
    return loadout.map(([id, label, ids], i) => {
      const items = ids.flatMap(key => {
        const def = Eco.augmentDef(key);
        if (!def) return [shipOffer(game, key)];
        if (!Eco.augmentUnlocked(s, def)) return [];
        return [equipmentOffer(game, def)];
      });
      return slot(id, label, info[id], items, { side: i % 2, band: Math.floor(i / 2) });
    });
  }

  function track(t) {
    return t.disabled ? state(t.detail, "") : button("pin:" + t.id + (t.hull ? ":" + t.hull : ""), t.tracked ? "Stop tracking" : "Track",
      { pressed: !!t.tracked, cls: "primary", aria: (t.tracked ? "Stop tracking " : "Track ") + t.label });
  }
  const site = (game, t) => choice(t.hull || t.id, t.label, t.tracked ? "On your flight display" : t.detail, track(t), bearing(game, t.point).text);

  function expedition(game) {
    const project = Dock.project(game), m = game.mission, s = game.state;
    const [phase, title, text] = chapter(game);
    const points = Dock.destinations(game);
    const drill = Eco.augmentDef("plasmaDrill");
    const stored = !m.rescued && Eco.augmentLevel(s, drill.id) && !Eco.activeLevel(s, drill.id);
    const refit = stored ? equipmentOffer(game, drill) : !project ? choice("flight-plan", title, text, nav("map", "Open map")) :
      project.id === drill.id ? drillOffer(game) : project.id === "factory" ? structure(game, "factory") : shipOffer(game, project.id);
    const nodes = [slot("project", "Objective", project && !stored ? project.name.replace("Shipyard + ", "") : stored ? "Refit drill" : "Explore",
      [refit], { side: 0, band: 0 })];
    refit.desc = text + (project?.id === drill.id && !stored ? " " + refit.desc : "");
    refit.tag = project || stored ? title : phase;
    const power = Eco.powerPreview(game.state);
    nodes.push(slot("flight", "Flight", seconds(power.thrust) + " thrust", [choice("endurance", "Flight endurance",
      "From full charge in open space. Active equipment is included.", nav("tab:ship", "Refit ship"), endurance(power))], { side: 1, band: 0 }));
    const resource = points.find(t => t.id === "crystal");
    const starter = !resource && !s.levels.laserPower && game.starterTarget();
    const calls = points.filter(t => t.id === "search" || t.id === "rescue");
    const stops = points.filter(t => t.id === "outpost");
    // A recorded contact keeps its real bearing. Only the broad quadrant
    // from 09's report is drawn before the pilot actually hears 04.
    const groups = [];
    if (resource || starter) {
      const point = resource?.point || starter;
      groups.push(slot("seam", resource ? "Crystal" : "Minerals", bearing(game, point).text,
        [resource ? site(game, resource) : choice("starter", "Starter seam", "Follow the diamond out of the home ring. Your cutter fires on contact.", nav("map", "Open map"))], { point }));
    }
    for (const [key, group] of [["signal", calls], ["network", stops]]) {
      if (!group.length) continue;
      const items = group.map(t => site(game, t));
      const t = group.find(t => (t.hull || t.id) === choices.expedition[key]) || group.find(t => t.tracked) || group[0];
      choices.expedition[key] = t.hull || t.id;
      groups.push(slot(key, t.label, bearing(game, t.point).text, items, { point: t.point, tracked: t.tracked }));
    }
    if (!calls.length && !m.linked && !m.rescued) {
      const dir = m.bot.x < 0 ? "southwest" : "southeast";
      const sector = m.bot.x < 0 ? "SW" : "SE";
      groups.push(slot("signal", "Survey 04", sector + " · Lost", [choice("search", "Missing survey ship",
        "Last seen " + dir + " of home. Listen for two short notes and one long one. The map logs the ship when you hear it.", nav("map", "Open map"))], { sector }));
    }
    // A pair of targets shares a row in the same left-to-right order as
    // its fixes. The centreline seam changes sides to accommodate either
    // reported sector without crossing the other leader.
    const xOf = n => n.point?.x ?? (n.sector === "SW" ? -Infinity : Infinity);
    const rows = [[], []];
    for (const n of groups) {
      const row = n.point?.y < 0 ? 0 : 1;
      rows[rows[row].length < 2 ? row : 1 - row].push(n);
    }
    rows.forEach((row, i) => {
      row.sort((a, b) => xOf(a) - xOf(b));
      row.forEach((n, j) => nodes.push({ ...n, side: row.length > 1 ? j : +(xOf(n) >= 0), band: i + 1 }));
    });
    return nodes;
  }

  function station(game) {
    const m = game.mission, fac = game.factories, f = fac[factoryIndex] || fac[0];
    const points = Dock.destinations(game);
    const visitor = points.find(t => t.id === "rescue");
    const crew = [
      choice("crew-04", "Survey 04", m.rescued ? "Listening for calls within " + CFG.expedition.wreckRange + "u of your ship." :
        m.linked ? "Lead 04 inside the ring." : m.waiting ? "Return to the signal to relink." : m.heard ? "Follow the signal and drill through the glass." : "Listen for two short notes and one long one.",
        visitor ? track(visitor) : nav("tab:expedition", "Expedition"), m.rescued ? "Home" : m.heard ? "Located" : "Missing"),
      choice("crew-09", "Tug 09", m.rescued ? "Out past the galleries. No contact since the tug left." : "Searching for 04 beyond the galleries.", state(m.rescued ? "No contact" : "Away")),
    ];
    const hulls = G.Expedition.hullLog(game);
    const network = hulls.map(h => {
      const t = points.find(t => t.id === "outpost" && t.hull === h.id);
      return choice(h.id, h.name, t ? "Recharge here. Cargo still comes home to CORE." : h.state === "tow" ?
        "Bring the charger inside the home ring." : !m.rescued ? "Charger stored. Bring 04 home to guide the repair." : "Charger stored. Build a Factory to connect it.",
        t ? track(t) : state(h.state === "tow" ? "In tow" : "Stored"), bearing(game, h).text);
    });
    if (!network.length) network.push(choice("network", "Remote chargers", "Salvage a wreck and tow its charger home. A Factory and 04 restore power at the wreck.", nav("tab:expedition", "Expedition")));
    const yard = game.shipyard ? choice("shipyard", "Shipyard", "Select a ship system to fit equipment or switch a tool off for free.", nav("page:equipment", "Refit ship"), "Online") : structure(game, "shipyard");
    const builds = Eco.UPGRADES.structures.filter(d => d.id !== "shipyard" && (!d.dev || G.DEV[d.dev])).map(d => structureOffer(game, d));
    const upgrades = [], work = [];
    let summary = "No factory";
    if (f) {
      const job = G.Jobs.describe(game, f);
      summary = job.active ? "Working" : (job.available?.length || 0) + " jobs";
      for (const d of Eco.UPGRADES.factory) {
        const level = f.levels[d.id] || 0;
        upgrades.push({id: d.id, factory: factoryIndex, name: d.name, tag: "Lv " + level, desc: d.desc,
          cost: Eco.cost(d.id, level), action: "Upgrade", deltas: botPreview(game, f, d.id),
          owned: level >= (d.max ?? Infinity) ? "Max level" : ""});
      }
      if (job.active) work.push(choice("current", job.title, job.detail, button("job:" + factoryIndex + ":", "Recall")));
      for (const o of job.available || []) work.push(choice(o.id, o.name, o.detail, nav("job:" + factoryIndex + ":" + o.id, "Assign")));
      if (!work.length || job.last) work.push(choice("report", job.title, job.detail, nav("port:factory", "Upgrade bots")));
    } else {
      upgrades.push(structure(game, "factory"));
      work.push(choice("jobs", "Mining assignments", "Build a Factory and cut a path to a working seam. Send a bot to mine it or straighten a bend.", nav("port:build", "Construction")));
    }
    return [
      slot("crew", "Crew", m.rescued ? "04 home" : "04 away", crew, { side: 0, band: 0 }),
      slot("network", "Outposts", Dock.outposts(game).length + " online", network, { side: 1, band: 0 }),
      slot("yard", "Shipyard", game.shipyard ? "Online" : money(yard.cost), [yard], { side: 0, band: 1 }),
      slot("factory", "Factory", f ? f.bots.length + " / " + Math.floor(f.botStats.botBay) + " bots" : "Offline", upgrades, { side: 1, band: 1 }),
      slot("works", "Jobs", summary, work, { side: 0, band: 2 }),
      slot("build", "Build", fac.length ? "Factory " + (fac.length + 1) : "Factory", builds, { side: 1, band: 2 }),
    ];
  }

  function port(game, n, i) {
    const hot = n.id === active, o = selectedItem(n);
    const q = hot && quote(game, o);
    const detail = !q ? n.info : q.short.length ? "Need " + q.short.map(r => r.amount + r.icon).join(" ") : money(o.cost);
    const label = n.id === "project" && q ? n.info.replace("Energy Capacity", "Battery") : n.name;
    const cls = "port " + (n.side ? "right" : "left") + " band-" + n.band + (hot ? " hot" : "") + (q && q.short.length ? " short" : "");
    const quick = q ? button(q.command, "+", { cls: "quick", aria: q.spoken, title: q.spoken, disabled: q.short.length > 0 }) : "";
    return '<div class="' + cls + '" data-port="' + n.id + '" style="--i:' + i + '">' +
      button("port:" + n.id, display.icon(n.id) + '<span><b class="decode">' + esc(label) + '</b><small>' +
        esc(detail) + '</small></span>', { cls: "socket", pressed: hot, aria: label + ", " + detail }) + quick + "</div>";
  }

  function consolePanel(game, n) {
    const o = selectedItem(n);
    const factories = (n.id === "works" || n.id === "factory") && game.factories.length > 1 ?
      game.factories.map((_, i) => button("page:factory:" + i, "Factory " + (i + 1), { pressed: factoryIndex === i })).join("") : "";
    const options = n.items.length <= 1 ? "" : n.items.map(item => {
      const label = item.name.replace("Shipyard + Plasma Drill", "Plasma Drill");
      return button("item:" + item.id, esc(label), { pressed: item === o });
    }).join("");
    return '<div class="console"><div class="picker"><b class="decode">' + esc(n.name) + '</b>' +
      factories + options + '</div>' + inspector(game, o) + '</div>';
  }

  const tabIndex = () => TABS.findIndex(t => t.id === UI.tab);
  const status = game => {
    const tracked = Dock.destinations(game).find(t => t.tracked);
    return G.DEV.godMode ? "God Mode · Temporary session" : tracked ? "Tracking " + tracked.label : "Docked at home";
  };
  Dock.html = game => {
    sockets = ({ expedition, ship, station })[UI.tab](game);
    const current = sockets.find(n => n.id === focusByTab[UI.tab]) || sockets[0];
    active = focusByTab[UI.tab] = current.id;
    return '<div class="deck">' + display.board(game, sockets, active, sockets.map((n, i) => port(game, n, i)).join(""), selectedItem(current).id) +
      (UI.tab === "ship" ? gauges(game) : "") + consolePanel(game, current) + '</div>';
  };

  Dock.open = function (game, panel, building) {
    UI.panel = "dock";
    UI.tab = panel === "shipyard" ? "ship" : panel === "factory" ? "station" : "expedition";
    UI.page = null;
    factoryIndex = Math.max(0, game.factories.indexOf(building));
    focusByTab = { expedition: "project", ship: panel === "shipyard" ? "survey" : "cutter", station: panel === "factory" ? "works" : "yard" };
    choices = { expedition: {}, station: {}, ship: panel === "shipyard" ? { survey: "veinScanner" } : {} };
    direction = 0;
    confirmed = false;
    enter = true;
    Dock.status = status(game);
    const { list, sub } = UI.el;
    document.getElementById("modal-card").classList.add("dock");
    sub.setAttribute("aria-live", "polite");
    if (bound !== list) {
      bound = list;
      list.addEventListener("click", e => {
        if (UI.panel !== "dock") return;
        const target = e.target.closest("button[data-do]");
        if (target) {
          if (!target.disabled) Dock.act(UI.game, target.dataset.do);
          return;
        }
        const hit = G.Hangar?.hit(e);
        if (hit) {
          if (hit.fitting) choices.ship[hit.id] = hit.fitting;
          if (UI.tab === hit.tab) {
            if (hit.id) Dock.act(UI.game, "port:" + hit.id);
          } else if (hit.tab === "ship" || hit.id) {
            // The parked cutter and the surrounding workshops are reachable
            // from each other's view. Bare deck is deliberately inert.
            if (hit.id) focusByTab[hit.tab] = hit.id;
            Dock.act(UI.game, "tab:" + hit.tab);
          }
          return;
        }
        const part = e.target.closest("[data-part]");
        if (!part) return;
        const fitting = e.target.closest("[data-fitting]")?.dataset.fitting;
        if (fitting && UI.tab === "ship") choices.ship[part.dataset.part] = fitting;
        Dock.act(UI.game, "port:" + part.dataset.part);
      });
      list.addEventListener("keydown", e => {
        if (e.repeat && UI.panel === "dock" && (e.key === "Enter" || e.key === " ")) e.preventDefault();
      });
      display.gestures(list, step => {
        const next = TABS[tabIndex() + step];
        if (next) Dock.act(UI.game, "tab:" + next.id);
      });
    }
    display.stop();
    UI._show("CORE", game);
  };

  Dock.close = function () {
    display.stop();
    document.getElementById("modal-card").classList.remove("dock");
    UI.el.sub.removeAttribute("aria-live");
    UI.el.sub.classList.remove("confirm");
    shown = {};
  };

  Dock.render = function (game) {
    const { list, sub, tabs } = UI.el;
    UI.renderTabs(TABS, game);
    tabs.style.setProperty?.("--tab", tabIndex());
    list.innerHTML = Dock.html(game);
    if (sub.textContent !== Dock.status) sub.textContent = Dock.status;
    const next = {};
    for (const node of list.querySelectorAll("[data-value]")) {
      const id = node.dataset.value;
      next[id] = node.textContent;
      if (shown[id] != null && shown[id] !== next[id]) node.classList.add("changed");
    }
    shown = next;
    display.mount(list, enter, direction, confirmed, game, active, selectedItem(sockets.find(n => n.id === active)).id);
    enter = confirmed = false;
    direction = 0;
  };

  // The battery keeps charging while the dock is open.
  Dock.tick = function (game) {
    const value = UI.el.list.querySelector('[data-value="charge"]');
    if (!value) return;
    const { energy } = game.player, max = game.stats.energyMax;
    shown.charge = value.textContent = G.DEV.godMode ? "∞" : Math.floor(energy) + " / " + Math.floor(max);
    UI.el.list.querySelector('[data-fill="charge"]').style.width = Math.min(100, 100 * energy / max).toFixed(1) + "%";
  };

  function buy(game, id, factory) {
    if (id === "plasmaDrill") return game.buyDrillProject();
    return Eco.augmentDef(id) ? (G.DEV.godMode || !!game.shipyard) && game.buyAugment(id) : game.buyUpgrade(id, factory);
  }
  const bankLeft = game => G.DEV.godMode ? "God Mode" : resources.filter(r => r.key !== "catalyst" || game.state.catalyst >= 0.01)
    .map(r => num(balance(game.state[r.key])) + " " + r.icon).join(" · ") + " left";

  Dock.act = function (game, command) {
    const [verb, id, ...rest] = command.split(":"), arg = rest.join(":"), list = UI.el.list;
    const scroll = list.scrollTop;
    if (verb === "map") {
      UI.close();
      G.Chart.toggle(game);
      return;
    }
    if (verb === "tab" || verb === "page" || verb === "port" || verb === "item") {
      const from = tabIndex();
      if (verb === "tab") {
        if (UI.tab === id || !TABS.some(t => t.id === id)) return;
        UI.tab = id;
      } else if (verb === "page" && id === "equipment") {
        UI.tab = "ship";
        focusByTab.ship = "survey";
        choices.ship.survey = "veinScanner";
      } else if (verb === "page" && id === "factory") {
        factoryIndex = Number(arg);
        delete choices.station.works;
      } else if (verb === "port") {
        if (!sockets.some(n => n.id === id)) return;
        focusByTab[UI.tab] = id;
      } else if (verb === "item") {
        choices[UI.tab][active] = command.slice(5);
      }
      direction = Math.sign(tabIndex() - from);
      enter = !!direction;
      const changedTab = enter;
      display.prepare(direction);
      Dock.status = status(game);
      UI.refresh(game);
      list.scrollTop = changedTab ? 0 : scroll;
      if (changedTab) UI.el.tabs.querySelector(".active").focus({ preventScroll: true });
      else refocus(list, command);
      return;
    }
    display.prepare(0);
    confirmed = false;
    if (verb === "buy") {
      const name = id === "plasmaDrill" ? game.shipyard ? "Plasma Drill" : "Shipyard and Plasma Drill" :
        (Eco.augmentDef(id) || Object.values(Eco.UPGRADES).flat().find(d => d.id === id)).name.replace(/^Build /, "");
      const structure = Eco.STRUCTURE_IDS.includes(id);
      confirmed = buy(game, id, arg === "" ? undefined : game.factories[Number(arg)]);
      Dock.status = confirmed ?
        name + (structure ? " built · " : " fitted · ") + bankLeft(game) : name + " unavailable · Nothing spent";
    } else if (verb === "equip") {
      const def = Eco.augmentDef(id), level = Number(arg);
      confirmed = game.setEquipment(id, level);
      if (confirmed) {
        const p = Eco.powerPreview(game.state);
        Dock.status = def.name + (level ? Eco.augmentMax(def) > 1 ? " " + ROMAN[level] + " on" : " on" : " stored") + " · " + endurance(p);
      }
    } else if (verb === "pin") {
      const site = Dock.destinations(game).find(t => t.id === id && (!arg || t.hull === arg));
      if (site && !site.disabled) {
        confirmed = true;
        const on = G.Expedition.track(game, id, arg || undefined);
        Dock.status = (on ? "Tracking " : "Stopped tracking ") + site.label;
      } else Dock.status = "That destination is unavailable";
    } else if (verb === "job") {
      const factory = game.factories[Number(id)];
      const option = G.Jobs.describe(game, factory).available?.find(o => String(o.id) === arg);
      const done = G.Jobs.assign(game, factory, arg === "" ? null : option ? option.id : arg);
      confirmed = done !== false;
      if (confirmed) choices.station.works = arg ? "current" : undefined;
      Dock.status = done === false ? "Job unavailable" : arg === "" ? "Factory " + (Number(id) + 1) + " recalled" : "Assigned · " + (option?.name || "Job");
    }
    UI.refresh(game);
    const sub = UI.el.sub;
    sub.classList.remove("confirm");
    void sub.offsetWidth;
    sub.classList.add("confirm");
    if (game.canvas && !G.DEV.godMode) G.Save.save(game);
    list.scrollTop = scroll;
    refocus(list, command);
  };

  function refocus(list, command) {
    const buttons = [...list.querySelectorAll("button")].filter(b => !b.disabled);
    const target = buttons.find(b => b.dataset.do === command && b.dataset.offer) ||
      buttons.find(b => b.dataset.do === command) ||
      (command.startsWith("job:") && buttons.find(b => b.dataset.do.startsWith("job:"))) ||
      buttons.find(b => b.dataset.do === "port:" + active);
    target?.focus({ preventScroll: true });
    // On short screens reveal the controls for a newly selected system.
    const card = list.querySelector("[data-row]");
    if (card && list.scrollHeight > list.clientHeight) card.scrollIntoView({ block: "nearest" });
  }

  G.Dock = Dock;
})(window.G);
