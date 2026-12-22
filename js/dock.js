// The CORE dock: Expedition, Ship and Station for the central campaign.
// Every figure comes from the live save or from the same functions checkout uses.
(function (G) {
  "use strict";
  const U = G.util, CFG = G.CFG, Eco = G.Economy, UI = G.UI;
  const { resources, balance } = UI;
  const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const seconds = v => amount.format(v) + "s"; // a Recharger can outrun the drain: ∞s
  const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  const num = v => amount.format(Math.round(v * 100) / 100);
  const esc = v => String(v).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const ROMAN = ["Off", "I", "II", "III", "IV", "V"];
  const TABS = [{ id: "expedition", name: "Expedition" }, { id: "ship", name: "Ship" }, { id: "station", name: "Station" }];
  const amber = "#ffb756", cyan = "#7ceadd", paper = "#ffedd1", quiet = "#b08a5e";

  const Dock = { status: "" };
  let shown = {}; // the values on screen before the last action
  let bound = null;

  // ---------- figures ----------

  // Outstanding cost, item by item. Balances round down, so a gap is never hidden.
  function missing(state, cost) {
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
      '<span class="' + r.cls + (cost[r.key] > state[r.key] ? " insufficient" : "") + '"><i aria-hidden="true">' + r.icon + "</i> " +
      r.amount + '<span class="dock-sr"> ' + r.key + "</span></span>").join("") + "</span>";
  }
  const button = (action, label, o = {}) => '<button type="button" data-do="' + esc(action) + '" class="dock-btn ' + (o.cls || "alt") + '"' +
    (o.offer ? ' data-offer="' + esc(o.offer) + '"' : "") + (o.aria ? ' aria-label="' + esc(o.aria) + '"' : "") +
    (o.pressed == null ? "" : ' aria-pressed="' + o.pressed + '"') + (o.disabled ? " disabled" : "") + ">" + label + "</button>";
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
  const section = (name, note, body) => body ? '<section class="dock-section"><h3><span>' + esc(name) + "</span><i aria-hidden=\"true\"></i>" +
    (note ? "<small>" + esc(note) + "</small>" : "") + "</h3>" + body + "</section>" : "";
  const back = (label, page = "") => '<div class="dock-back">' + button("page:" + page, "‹ " + label) + "</div>";

  function tape(id, name, value, max, text, cls = "") {
    const fill = Math.max(0, Math.min(100, max > 0 ? 100 * value / max : 0));
    return '<div class="dock-tape ' + cls + '"><span>' + esc(name) + '</span><strong data-value="' + id + '">' + text +
      '</strong><i aria-hidden="true"><b data-fill="' + id + '" style="width:' + fill.toFixed(1) + '%"></b></i></div>';
  }

  // Shared purchase row. `game` supplies affordability, `o.cost` is the full price.
  function offer(game, o) {
    const s = game.state;
    if (o.owned) return row({ ...o, cls: "owned", right: o.control ? '<div class="dock-fitted" data-offer="' + esc(o.id) + '">' + o.control + "</div>" : state(o.owned, "on", o.id) });
    if (o.locked) return row({ ...o, cls: "locked", right: (o.cost ? price(o.cost, s) : "") + state(o.locked, "", o.id) });
    const short = missing(s, o.cost);
    const blocked = !!o.noSpace;
    let note = "", warn = false;
    if (blocked) {
      note = "No free pad. Move to open space inside the home ring.";
      warn = true;
    } else if (!short.length) {
      const after = Dock.projection(game, o.id, o.cost);
      const left = resources.filter(r => o.cost[r.key] || s[r.key] >= 0.01).map(r => num(balance(after.bank[r.key])) + " " + r.icon);
      note = "Leaves " + left.join(" · ") + ".";
      if (after.project) {
        warn = after.gap.length > 0;
        note += warn ? " " + after.project.short + " then needs " + symbols(after.gap) + " more." : " " + after.project.short + " stays funded.";
      }
    }
    const label = blocked ? "No pad" : short.length ? "Need " + symbols(short) : o.action;
    const spoken = blocked ? o.name + ", no free pad" : short.length ? "Need " + words(short) + " for " + o.name :
      o.action + " " + o.name + " for " + words(parts(o.cost));
    return row({ ...o, note, warn, cls: (short.length || blocked ? "short " : "ready ") + (o.cls || ""),
      extra: deltas(o.deltas || []) + (o.extra || ""),
      right: (o.control || "") + '<div class="dock-buy">' + price(o.cost, s) + button("buy:" + o.id + (o.factory == null ? "" : ":" + o.factory), label,
        { cls: "primary", offer: o.id, disabled: blocked || short.length > 0, aria: spoken }) + "</div>" });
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

  // ---------- instruments ----------

  // Callouts sit in fixed columns. A bent hairline ties each one to its source.
  function callout(right, y, name, value, from, color, order) {
    const x = right ? 214 : 86, anchor = right ? "start" : "end", dir = right ? 1 : -1;
    return '<g class="lead" style="--n:' + order + '" stroke="' + color + '" fill="none"><path pathLength="1" d="M' + from[0].toFixed(1) + " " + from[1].toFixed(1) +
      "L" + (x - dir * 14) + " " + (y - 5) + "H" + (x - dir * 4) + '"/><path d="M' + (x + dir * 3) + " " + (y - 14) + "h" + -dir * 4 + "v7M" +
      (x + dir * 3) + " " + (y + 19) + "h" + -dir * 4 + 'v-7"/></g><g class="read" style="--n:' + order + '" text-anchor="' + anchor + '"><text x="' + (x + dir * 5) + '" y="' + y +
      '" fill="' + color + '" class="name">' + esc(name) + '</text><text x="' + (x + dir * 5) + '" y="' + (y + 15) + '" fill="' + paper + '">' + esc(value) + "</text></g>";
  }
  const figure = (label, body, height = 158) => '<svg class="dock-scope" viewBox="0 0 300 ' + height + '" role="img" aria-label="' + esc(label) + '">' + body + "</svg>";
  const reticle = (x, y, r, color) => '<g stroke="' + color + '" fill="none"><path d="M' + [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) =>
    (x + a * r).toFixed(1) + " " + (y + b * (r - 4)).toFixed(1) + "V" + (y + b * r).toFixed(1) + "H" + (x + a * (r - 4)).toFixed(1)).join("M") + '"/></g>';
  const ticks = (x, y, r, n) => {
    let d = "";
    for (let i = 0; i < n; i++) {
      const a = i * U.TAU / n, l = i % (n / 4) ? 2.5 : 6;
      d += "M" + (x + Math.cos(a) * r).toFixed(1) + " " + (y + Math.sin(a) * r).toFixed(1) + "L" + (x + Math.cos(a) * (r + l)).toFixed(1) + " " + (y + Math.sin(a) * (r + l)).toFixed(1);
    }
    return '<path d="' + d + '" stroke="' + quiet + '" fill="none"/>';
  };
  // CORE seen from above: a six-sided dock with an open departure lane.
  const core = (x, y, s) => '<g transform="translate(' + x + " " + y + ") scale(" + s + ')" stroke="' + amber + '" fill="#160f09"><path d="M-9-15.6H9L18 0 9 15.6M-9 15.6L-18 0-9-15.6"/><circle r="6"/><circle r="2" fill="' + paper + '" stroke="none"/></g>';

  function compass(game, points) {
    const cx = 150, cy = 79;
    let body = ticks(cx, cy, 64, 48) + '<circle cx="150" cy="79" r="36" stroke="' + quiet + '" stroke-dasharray="1 5" fill="none"/>' + core(cx, cy, .62);
    const m = game.mission, spoken = [];
    if (!m.heard && !m.waiting && !m.linked && !m.rescued) {
      // The last sighting is a quarter of the sky. Never draw a fix here.
      const west = m.bot.x < 0, side = west ? -1 : 1;
      body += '<path class="sweep" d="M' + (cx + side * 11) + " " + (cy + 56) + "A57 57 0 0 " + (west ? 1 : 0) + " " + (cx + side * 56) + " " + (cy + 11) +
        '" stroke="' + cyan + '" stroke-width="5" stroke-opacity=".5" stroke-dasharray="1.5 3" fill="none"/>' +
        callout(!west, 118, "04", "Last sighting", [cx + side * 41, cy + 41], cyan, 0);
      spoken.push("04 last seen " + (west ? "southwest" : "southeast"));
    }
    const first = spoken.length ? 1 : 0;
    const plotted = points.map(t => {
      const b = bearing(game, t.point), r = Math.min(60, 20 + 40 * Math.sqrt(b.distance / 1600));
      return { ...t, b, x: cx + Math.cos(b.angle) * r, y: cy + Math.sin(b.angle) * r };
    });
    const labelled = plotted.slice().sort((a, b) => Number(b.tracked) - Number(a.tracked)).slice(0, 4 - first);
    for (const right of [false, true]) {
      const taken = first && right === (m.bot.x >= 0);
      const column = labelled.filter(t => (t.x >= cx) === right).sort((a, b) => a.y - b.y).slice(0, taken ? 2 : 3);
      column.forEach((t, i) => {
        body += callout(right, 26 + i * 45, t.label, t.b.text, [t.x, t.y], t.id === "crystal" ? amber : cyan, first + i);
        spoken.push(t.label + " " + t.b.text);
      });
    }
    for (const t of plotted) {
      const color = t.id === "crystal" ? amber : cyan;
      body += '<circle cx="' + t.x.toFixed(1) + '" cy="' + t.y.toFixed(1) + '" r="2.6" fill="' + color + '"/>' + reticle(t.x, t.y, t.tracked ? 10 : 7, color);
    }
    return figure("Bearings from CORE. " + (spoken.join(". ") || "No signals logged") + ".", body);
  }

  // The model keeps the pilot's triangular silhouette. Paired geometry
  // shows the actual fit, even while fitting and storing a tool at the dock.
  function cutterFrame(game) {
    const { levels } = game.state;
    const drill = Eco.activeLevel(game.state, "plasmaDrill");
    const rail = drill ? "#dfb4ff" : amber;
    const hull = "M150 42L177 112 150 99 123 112Z";
    const wing =
      '<path d="M150 44L146 75 130 98 150 87M127 105L142 98 150 91M138 75L146 78 150 65" stroke-opacity=".57"/>' +
      '<path d="M142 68L145 72M140 72L144 76M138 76L142 80" stroke-opacity=".62"/>' +
      (levels.cargo ? '<path d="M130 100L140 85 142 86 139 96Z" fill="#ffac40" fill-opacity=".4"/>' : "") +
      (levels.cruiseDrive ? '<path d="M129 91L119 114 125 112" stroke="' + cyan + '"/>' : "") +
      (levels.laserPower ? '<path d="M143 52L147 38V57L142 62Z" fill="#612e13" stroke="' + rail + '"/>' : "");
    return '<defs><clipPath id="cutaway"><path d="' + hull + '"/></clipPath>' +
      '<radialGradient id="motor"><stop stop-color="#fff9d7"/><stop offset=".23" stop-color="#ffba48"/>' +
      '<stop offset="1" stop-color="#ff6900" stop-opacity="0"/></radialGradient></defs>' +
      '<g fill="none" stroke="' + amber + '"><path d="' + hull + '" fill="#281309" stroke-width="1.3"/>' +
      '<g stroke-width=".8">' + wing + '<g transform="translate(300 0) scale(-1 1)">' + wing + '</g></g>' +
      '<path d="M143 103L150 119 157 103 150 106Z" stroke="' + cyan + '" fill="#11534d"/>' +
      '<path d="M150 45V94M146 107H154M148 111H152" stroke="' + paper + '"/>' +
      (drill ? '<path d="M150 35L154 46 150 53 146 46Z" fill="#6d4494" stroke="' + rail + '"/>' : "") +
      '<g class="motor"><circle cx="150" cy="83" r="14" stroke="none" fill="url(#motor)"/>' +
      '<circle cx="150" cy="83" r="6" stroke="' + paper + '"/><circle cx="150" cy="83" r="2" fill="' + paper + '"/></g>' +
      '<g clip-path="url(#cutaway)"><path class="read-head" d="M120 41H180" stroke="' + cyan + '" stroke-width="3"/></g></g>';
  }

  function shipScope(game, values) {
    const v = Object.fromEntries(values.map(r => [r.id, amount.format(r.value) + r.unit]));
    const twin = Eco.activeLevel(game.state, "twinBeams") > 0, scan = Eco.activeLevel(game.state, "veinScanner");
    let body = "";
    for (let i = 0; i <= scan; i++) body += '<circle cx="150" cy="79" r="' + (38 + i * 11) + '" stroke="' + cyan + '" stroke-opacity="' + (.65 - i * .13) + '" stroke-dasharray="2 5" fill="none"/>';
    body += (twin ? '<path d="M143 40V8M157 40V8" stroke="' + paper + '" stroke-width="2"/>' : '<path d="M150 38V6" stroke="' + paper + '" stroke-width="2"/>') +
      cutterFrame(game) +
      reticle(150, 79, 44, quiet) +
      callout(false, 26, "Cutter", v.cutter, [147, 44], amber, 0) + callout(false, 116, "Hold", v.hold, [137, 92], amber, 1) +
      callout(true, 26, "Scan", v.scan, [163, 77], cyan, 2) + callout(true, 116, "Charge", v.charge, [164, 98], amber, 3);
    return figure("Your ship. Cutter " + v.cutter + ", hold " + v.hold + ", scan " + v.scan + ", charge " + v.charge + ".", body);
  }

  function stationScope(game) {
    const m = game.mission, bots = game.factories.reduce((n, f) => n + f.bots.length, 0);
    const busy = game.factories.reduce((n, f) => n + (G.Jobs.describe(game, f).bots || []).filter(b => b.job).length, 0);
    const berths = [
      { x: 121, y: 42, right: false, at: 26, name: "04", value: m.rescued ? "In berth" : m.linked ? "Linked" : m.heard ? "Located" : "Missing", on: m.rescued },
      { x: 179, y: 42, right: true, at: 26, name: "09", value: m.rescued ? "No contact" : "Searching", on: false },
      { x: 113, y: 106, right: false, at: 116, name: "Yard", value: game.shipyard ? "Online" : "Not built", on: !!game.shipyard },
      { x: 187, y: 106, right: true, at: 116, name: "Bots", value: !game.factories.length ? "No factory" : busy ? busy + "/" + bots + " working" : bots ? bots + " idle" : "Assembling", on: game.factories.length > 0 },
    ];
    let body = ticks(150, 79, 58, 36) + core(150, 79, 1.35);
    berths.forEach((b, i) => {
      const color = b.on ? cyan : quiet;
      body += '<path d="M' + (150 + (b.x - 150) * .62) + " " + (79 + (b.y - 79) * .62) + "L" + b.x + " " + b.y + '" stroke="' + color + '"/>' +
        '<rect x="' + (b.x - 6) + '" y="' + (b.y - 5) + '" width="12" height="10" stroke="' + color + '" fill="' + (b.on ? "#174b45" : "#100b07") + '"' + (b.on ? "" : ' stroke-dasharray="2 2"') + "/>" +
        callout(b.right, b.at, b.name, b.value, [b.x + (b.right ? 6 : -6), b.y], b.on ? cyan : amber, i);
    });
    return figure("CORE station. " + berths.map(b => b.name + " " + b.value).join(". ") + ".", body);
  }

  const scene = (scope, tag, title, text) => '<div class="dock-scene">' + scope + '<div><span class="dock-tag">' + esc(tag) + "</span><h2>" +
    esc(title) + "</h2><p>" + esc(text) + "</p></div></div>";

  const endurance = p => seconds(p.thrust) + " flight · " + seconds(p.cut) + " cutting";
  function gauges(game) {
    const p = Eco.powerPreview(game.state), stats = game.stats, ship = game.player;
    const drain = Math.round(p.drain * 10) / 10;
    return '<div class="dock-tapes">' +
      tape("charge", "Charge", ship.energy, stats.energyMax, Math.floor(ship.energy) + " / " + Math.floor(stats.energyMax)) +
      tape("hold", "Hold", ship.cargoLoad || 0, stats.cargoCapacity, Math.floor(ship.cargoLoad || 0) + " / " + Math.floor(stats.cargoCapacity)) +
      tape("thrust", "Full thrust", p.thrust, 60, seconds(p.thrust), "signal") + tape("cut", "Thrust + cutting", p.cut, 60, seconds(p.cut), "signal") + "</div>" +
      '<p class="dock-caption">From a full battery in open space. ' + (drain > 0 ? "Equipment draws " + num(drain) + " charge/s at rest." :
        drain < 0 ? "The Recharger returns " + num(-drain) + " charge/s at rest." : "Nothing draws charge at rest.") + "</p>";
  }

  // ---------- Expedition ----------

  function chapter(game) {
    const m = game.mission, s = game.state, project = Dock.project(game);
    const gap = project ? missing(s, project.cost) : [];
    if (m.towedHull) return ["Salvage", "Bring the charger home", G.Expedition.brief(game)];
    if (!m.rescued) {
      if (m.linked) return ["Rescue / 01", "Bring 04 inside the ring", "04 is on your line. Lead it home along your cut."];
      if (project?.id === "laserPower") {
        const pair = s.levels.cargo ? 0 : project.cost.minerals + Eco.cost("cargo", 0).minerals;
        return ["First cut", "Fit a stronger laser", (gap.length ? "Mine the marked seam and bring back " + words(gap) + "." : "Your first haul covers it.") +
          (pair ? " " + pair + " minerals would add a larger hold too." : "")];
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

  function shipOffer(game, id, extra) {
    const def = Eco.UPGRADES.ship.find(d => d.id === id), level = game.state.levels[id] || 0;
    const single = def.max === 1, maxed = def.max != null && level >= def.max;
    return offer(game, { id, name: def.name, tag: single ? "" : "Lv " + level, desc: def.desc, cost: Eco.cost(id, level),
      action: single ? "Install" : "Upgrade", owned: maxed ? single ? "Installed" : "Max level" : "", deltas: maxed ? [] : Dock.preview(game.state, id), ...extra });
  }

  function structureOffer(game, def, extra) {
    const built = def.id === "shipyard" && !!game.shipyard, level = game.state.levels[def.id] || 0;
    return offer(game, { id: def.id, name: def.name.replace(/^Build /, ""), tag: level && !built ? "Built " + level : "",
      desc: def.id === "shipyard" ? "Opens the equipment bay on the Ship page." : def.desc,
      cost: Eco.cost(def.id, level), action: "Build", noSpace: !built && !game.buildPad(def.id), owned: built ? "Built" : "", ...extra });
  }

  function drillOffer(game, extra) {
    const drill = Eco.augmentDef("plasmaDrill"), yard = !game.shipyard;
    const each = parts(Eco.augmentTierCost(drill, 0));
    return offer(game, { id: drill.id, name: yard ? "Shipyard + Plasma Drill" : drill.name,
      desc: yard ? num(Eco.cost("shipyard", 0).minerals) + " ◈ builds the yard. " + each.map(r => r.amount + " " + r.icon).join(" and ") + " fits the drill. One payment." :
        drill.desc + " The yard is already paid for.",
      cost: drillCost(game), action: yard ? "Build & fit" : "Install", noSpace: yard && !game.buildPad("shipyard"), ...extra });
  }

  function progress(game, cost) {
    if (Eco.canPay(game.state, { minerals: 0, crystals: 0, ...cost })) return "";
    return '<div class="dock-tapes compact">' + parts(cost).map(r => tape("goal-" + r.key, r.key[0].toUpperCase() + r.key.slice(1),
      game.state[r.key], cost[r.key], num(balance(game.state[r.key])) + " / " + r.amount, game.state[r.key] >= cost[r.key] ? "signal" : "")).join("") + "</div>";
  }

  function expedition(game) {
    const project = Dock.project(game), points = Dock.destinations(game);
    const [tag, title, text] = chapter(game);
    let next = "";
    if (project) {
      const extra = { cls: "project", extra: progress(game, project.cost) };
      next = project.id === "plasmaDrill" ? drillOffer(game, extra) : project.id === "factory" ?
        structureOffer(game, Eco.UPGRADES.structures.find(d => d.id === "factory"), extra) : shipOffer(game, project.id, extra);
    }
    const drill = Eco.augmentDef("plasmaDrill");
    if (!game.mission.rescued && Eco.augmentLevel(game.state, "plasmaDrill") && !Eco.activeLevel(game.state, "plasmaDrill")) {
      next = row({ id: drill.id, name: drill.name, desc: "Stored. Refit it for free before you leave.", right: control(game, drill) }) + next;
    }
    const sites = points.map(t => {
      const b = bearing(game, t.point);
      return row({ id: "site-" + (t.hull || t.id), name: t.label, tag: b.text, desc: t.tracked ? "On your flight display" : t.detail,
        right: t.disabled ? state("Unavailable") : button("pin:" + t.id + (t.hull ? ":" + t.hull : ""), t.tracked ? "Tracking" : "Track", { pressed: !!t.tracked, aria: "Track " + t.label }) });
    }).join("");
    const p = Eco.powerPreview(game.state);
    return scene(compass(game, points), tag, title, text) + section("Next refit", "", next) +
      section("Destinations", "From CORE", sites) +
      section("Ready to fly", "", row({ name: endurance(p), desc: "Full battery in open space, with your current equipment.",
        right: button("tab:ship", "Refit") }));
  }

  // ---------- Ship ----------

  function equipmentRow(game, def) {
    const s = game.state, level = Eco.augmentLevel(s, def.id), max = Eco.augmentMax(def);
    if (def.id === "plasmaDrill" && !level) return drillOffer(game);
    const switched = control(game, def), active = Eco.activeLevel(s, def.id);
    const status = !level ? "" : active ? max > 1 ? "Running " + ROMAN[active] : "Fitted" : "Stored";
    const common = { id: def.id, name: def.name, desc: def.desc, control: switched, tag: [def.special ? "Salvaged" : "", max > 1 ? "Lv " + level + "/" + max : "", switched ? status : ""].filter(Boolean).join(" · ") };
    if (level >= max) return offer(game, { ...common, owned: "Fitted" });
    const cost = Eco.augmentTierCost(def, level);
    if (def.id === "compass" && !game.mission.rescued) return offer(game, { ...common, cost, locked: "Bring 04 home", deltas: [] });
    if (!game.shipyard) return offer(game, { ...common, cost, locked: "Needs Shipyard", deltas: [] });
    return offer(game, { ...common, cost, action: level ? "Upgrade to " + ROMAN[level + 1] : "Install", deltas: Dock.preview(s, def.id) });
  }

  function equipment(game) {
    const known = Eco.AUGMENTS.filter(a => Eco.augmentUnlocked(game.state, a));
    const fitted = known.filter(a => Eco.augmentLevel(game.state, a.id)).length;
    let html = back("Ship") + '<h2 class="dock-title">Equipment bay</h2>' + gauges(game);
    if (!game.shipyard) html += section("Yard", "", structureOffer(game, Eco.UPGRADES.structures.find(d => d.id === "shipyard")));
    for (const group of Eco.EQUIPMENT_GROUPS) {
      html += section(group.name, "", known.filter(a => a.group === group.id).map(a => equipmentRow(game, a)).join(""));
    }
    const hidden = Eco.AUGMENTS.length - known.length;
    if (hidden) html += section("Salvage", fitted + " fitted", offer(game, { id: "schematics", name: "Unrecovered designs",
      desc: hidden + (hidden === 1 ? " design is" : " designs are") + " still buried in wrecks.", locked: "Locked" }));
    return html;
  }

  function ship(game) {
    if (UI.page === "equipment") return equipment(game);
    const s = game.state, values = readings(s);
    const known = Eco.AUGMENTS.filter(a => Eco.augmentUnlocked(s, a));
    const owned = known.filter(a => Eco.augmentLevel(s, a.id)), stored = owned.filter(a => !Eco.activeLevel(s, a.id));
    const drilling = !game.mission.rescued && !Eco.augmentLevel(s, "plasmaDrill");
    return '<div class="dock-scene">' + shipScope(game, values) + "<div>" + gauges(game) + "</div></div>" +
      section("Equipment", "", (drilling && s.levels.laserPower ? drillOffer(game) : "") +
        row({ id: "bay", name: "Equipment bay", desc: owned.length ? owned.length + " owned" + (stored.length ? " · " + stored.length + " stored" : " · all fitted") +
          (known.length > owned.length ? " · " + (known.length - owned.length) + " more to fit" : "") : game.shipyard ? known.length + " designs ready to fit" : "Browse what the Shipyard can fit",
          right: button("page:equipment", "Open bay") })) +
      section("Refits", "Kept for good", Eco.UPGRADES.ship.map(d => shipOffer(game, d.id)).join(""));
  }

  // ---------- Station ----------

  function crew(game) {
    const m = game.mission, tracked = m.pin === "rescue";
    const place = m.heard || m.waiting ? bearing(game, m.bot).text : "";
    const line = m.rescued ? "In its berth, listening for calls within " + CFG.expedition.wreckRange + "u of your ship." : m.linked ? "On your line. Lead it inside the home ring." :
      m.waiting ? "Holding position until you relink." : m.heard ? "Sealed behind glass. Its position is on your map." :
      "Last seen " + (m.bot.x < 0 ? "southwest" : "southeast") + " of home.";
    return row({ id: "crew-04", name: "Survey 04", tag: m.rescued ? "Home" : place, desc: line, right: m.rescued ? state("Listening", "on") :
      place && !m.linked ? button("pin:rescue", tracked ? "Tracking" : "Track", { pressed: tracked, aria: "Track Survey 04" }) : state(m.linked ? "Linked" : "Missing") }) +
      row({ id: "crew-09", name: "Tug 09", desc: m.rescued ? "Out past the galleries. No contact since it left." : "Searching for 04.", right: state(m.rescued ? "No contact" : "Out") });
  }

  function jobPanel(game, factory, index, full) {
    const job = G.Jobs.describe(game, factory), options = job.available || [];
    const bots = factory.bots.length + "/" + Math.floor(factory.botStats.botBay) + " bots";
    const manage = full ? "" : button("page:factory:" + index, "Manage", { aria: "Manage Factory " + (index + 1) });
    const recall = job.active ? button("job:" + index + ":", "Recall", { aria: "Recall Factory " + (index + 1) }) : "";
    const next = !full && !job.active && options[0];
    const send = next ? button("job:" + index + ":" + next.id, "Assign", { cls: "primary", aria: "Assign " + next.name }) : "";
    const suggestion = next ? "Suggested · " + next.name + " · " + next.detail : "";
    let html = row({ id: "job-" + index, name: full ? job.title : "Factory " + (index + 1), tag: bots, desc: full ? job.detail : [job.title, job.detail, suggestion].filter(Boolean).join("\n"),
      cls: job.active ? "working" : "", right: '<div class="dock-pair">' + recall + send + manage + (full && !recall ? state("Idle") : "") + "</div>" });
    if (full) html += options.map(o => row({ id: "job-option-" + o.id, name: o.name, desc: o.detail,
      right: button("job:" + index + ":" + o.id, "Assign", { aria: "Assign " + o.name }) })).join("");
    return html;
  }

  function factoryPage(game, index) {
    const factory = game.factories[index];
    return back("Station") + '<h2 class="dock-title">Factory ' + (index + 1) + "</h2>" + section("Assignment", "", jobPanel(game, factory, index, true)) +
      section("Bots", "This factory only", Eco.UPGRADES.factory.map(def => {
        const level = factory.levels[def.id] || 0, maxed = def.max != null && level >= def.max;
        return offer(game, { id: def.id, factory: index, name: def.name, tag: "Lv " + level, desc: def.desc, cost: Eco.cost(def.id, level), action: "Upgrade",
          owned: maxed ? "Max level" : "", deltas: maxed ? [] : botPreview(game, factory, def.id) });
      }).join(""));
  }

  function station(game) {
    if (UI.page?.startsWith("factory:")) {
      const index = Number(UI.page.slice(8));
      if (game.factories[index]) return factoryPage(game, index);
      UI.page = null;
    }
    const m = game.mission, points = Dock.destinations(game), stops = Dock.outposts(game);
    let power = stops.map((stop, i) => {
      const site = points.find(t => t.id === "outpost" && t.hull === stop.id);
      return row({ id: "outpost-" + i, name: G.Expedition.hullName(game, stop.id), tag: bearing(game, stop).text, desc: "Recharges your ship. Cargo still comes home to CORE.",
        right: site && !site.disabled ? button("pin:outpost:" + stop.id, site.tracked ? "Tracking" : "Track", { pressed: !!site.tracked, aria: "Track " + G.Expedition.hullName(game, stop.id) }) : state("Online", "on") });
    }).join("");
    for (const h of G.Expedition.hullLog(game).filter(h => h.state !== "online")) {
      power += row({ id: "hull-" + h.id, name: h.name, tag: bearing(game, h).text, desc: h.state === "tow" ? "Its charger is on your line. Bring it inside the home ring." :
        !m.rescued ? "Charger stored here. Bring 04 home to guide the repair." : "Charger stored here. Build a Factory to connect it.", right: state(h.state === "tow" ? "In tow" : "Stored") });
    }
    const yard = game.shipyard ? row({ id: "shipyard", name: "Shipyard", desc: "Fits and stores your equipment.", cls: "owned",
      right: '<div class="dock-pair">' + state("Built", "on", "shipyard") + button("page:equipment", "Open bay") + "</div>" }) : "";
    const builds = Eco.UPGRADES.structures.filter(d => (!d.dev || G.DEV[d.dev]) && !(d.id === "shipyard" && game.shipyard));
    return '<div class="dock-scene">' + stationScope(game) + '<div><span class="dock-tag">Home / CORE</span><h2>' +
      (m.rescued ? "04 is home" : "Two berths empty") + "</h2><p>" + (m.rescued ? "One berth left to fill." : "Bring your crew back one at a time.") + "</p></div></div>" +
      section("Crew", "", crew(game)) + section("Working", "", yard + game.factories.map((f, i) => jobPanel(game, f, i, false)).join("")) +
      section("Power stops", "From CORE", power) + section("Build", "", builds.map(d => structureOffer(game, d)).join(""));
  }

  // ---------- behaviour ----------

  Dock.html = game => ({ expedition, ship, station })[UI.tab](game);

  Dock.open = function (game, panel, building) {
    UI.panel = "dock";
    UI.tab = panel === "shipyard" ? "ship" : panel === "factory" ? "station" : "expedition";
    UI.page = panel === "shipyard" ? "equipment" : panel === "factory" ? "factory:" + game.factories.indexOf(building) : null;
    const tracked = Dock.destinations(game).find(t => t.tracked);
    Dock.status = "Docked · " + (tracked ? "Tracking " + tracked.label : "No destination tracked");
    const { list, sub } = UI.el;
    document.getElementById("modal-card").classList.add("dock");
    sub.setAttribute("aria-live", "polite");
    if (bound !== list) {
      bound = list;
      list.addEventListener("click", e => {
        const target = UI.panel === "dock" && e.target.closest("button[data-do]");
        if (target && !target.disabled) Dock.act(UI.game, target.dataset.do);
      });
      // Focus stays on the offer after a purchase. A held key must not buy twice.
      list.addEventListener("keydown", e => {
        if (e.repeat && UI.panel === "dock" && (e.key === "Enter" || e.key === " ")) e.preventDefault();
      });
    }
    Dock.arrive(game);
    UI._show("CORE", game);
  };

  Dock.close = function () {
    document.getElementById("modal-card").classList.remove("dock");
    UI.el.sub.removeAttribute("aria-live");
    UI.el.sub.classList.remove("confirm");
    UI.el.list.classList.remove("arrive");
    shown = {};
  };

  // Lead-ins play on navigation. A purchase only marks the figures it changed.
  Dock.arrive = function () {
    const list = UI.el.list;
    shown = {};
    list.classList.remove("arrive");
    void list.offsetWidth;
    list.classList.add("arrive");
  };

  Dock.render = function (game) {
    const { list, sub } = UI.el;
    UI.renderTabs(TABS, game);
    list.innerHTML = Dock.html(game);
    if (sub.textContent !== Dock.status) sub.textContent = Dock.status;
    const next = {};
    for (const node of list.querySelectorAll("[data-value]")) {
      const id = node.dataset.value;
      next[id] = node.textContent;
      if (shown[id] != null && shown[id] !== next[id]) node.classList.add("changed");
    }
    shown = next;
  };

  // The battery keeps charging while the dock is open.
  Dock.tick = function (game) {
    const value = UI.el.list.querySelector('[data-value="charge"]');
    if (!value) return;
    const { energy } = game.player, max = game.stats.energyMax;
    shown.charge = value.textContent = Math.floor(energy) + " / " + Math.floor(max);
    UI.el.list.querySelector('[data-fill="charge"]').style.width = Math.min(100, 100 * energy / max).toFixed(1) + "%";
  };

  function buy(game, id, factory) {
    if (id === "plasmaDrill") return game.buyDrillProject();
    return Eco.augmentDef(id) ? !!game.shipyard && game.buyAugment(id) : game.buyUpgrade(id, factory);
  }
  const bankLeft = game => resources.filter(r => r.key !== "catalyst" || game.state.catalyst >= 0.01)
    .map(r => num(balance(game.state[r.key])) + " " + r.icon).join(" · ") + " left";

  Dock.act = function (game, command) {
    const [verb, id, ...rest] = command.split(":"), arg = rest.join(":"), list = UI.el.list;
    const scroll = list.scrollTop;
    if (verb === "tab" || verb === "page") {
      const from = UI.page;
      if (verb === "tab") UI.tab = id;
      UI.page = verb === "page" && id ? [id, arg].filter(Boolean).join(":") : null;
      if (UI.page === "equipment") UI.tab = "ship";
      Dock.arrive(game);
      UI.refresh(game);
      list.scrollTop = 0;
      // Going back returns to the control that opened the page.
      const origin = verb === "page" && !id && from && list.querySelector('[data-do="page:' + from + '"]');
      const target = origin || list.querySelector(".dock-back button") || UI.el.tabs.querySelector(".active");
      target.focus({ preventScroll: true });
      if (origin) origin.scrollIntoView({ block: "nearest" });
      return;
    }
    list.classList.remove("arrive");
    if (verb === "buy") {
      const name = id === "plasmaDrill" ? game.shipyard ? "Plasma Drill" : "Shipyard and Plasma Drill" :
        (Eco.augmentDef(id) || Object.values(Eco.UPGRADES).flat().find(d => d.id === id)).name.replace(/^Build /, "");
      const structure = Eco.STRUCTURE_IDS.includes(id);
      Dock.status = buy(game, id, arg === "" ? undefined : game.factories[Number(arg)]) ?
        name + (structure ? " built · " : " fitted · ") + bankLeft(game) : name + " unavailable · Nothing spent";
    } else if (verb === "equip") {
      const def = Eco.augmentDef(id), level = Number(arg);
      if (game.setEquipment(id, level)) {
        const p = Eco.powerPreview(game.state);
        Dock.status = def.name + (level ? Eco.augmentMax(def) > 1 ? " " + ROMAN[level] + " on" : " on" : " stored") + " · " + endurance(p);
      }
    } else if (verb === "pin") {
      const site = Dock.destinations(game).find(t => t.id === id && (!arg || t.hull === arg));
      if (site && !site.disabled) {
        const on = G.Expedition.track(game, id, arg || undefined);
        Dock.status = (on ? "Tracking " : "Stopped tracking ") + site.label;
      } else Dock.status = "That destination is unavailable";
    } else if (verb === "job") {
      const factory = game.factories[Number(id)];
      const option = G.Jobs.describe(game, factory).available?.find(o => String(o.id) === arg);
      const done = G.Jobs.assign(game, factory, arg === "" ? null : option ? option.id : arg);
      Dock.status = done === false ? "Job unavailable" : arg === "" ? "Factory " + (Number(id) + 1) + " recalled" : "Assigned · " + (option?.name || "Job");
    }
    UI.refresh(game);
    const sub = UI.el.sub;
    sub.classList.remove("confirm");
    void sub.offsetWidth;
    sub.classList.add("confirm");
    // Save the complete transaction before the next launch. A failed
    // write keeps the prior save and uses the normal retry/status path.
    if (game.canvas) G.Save.save(game);
    list.scrollTop = scroll;
    refocus(list, command, verb === "job" ? "job-" + id : id);
  };

  // Stay on the same control. If it is gone, take the next useful one.
  function refocus(list, command, id) {
    const buttons = [...list.querySelectorAll("button")].filter(b => !b.disabled);
    const line = [...list.querySelectorAll("[data-row]")].find(node => node.dataset.row === id);
    const target = buttons.find(b => b.dataset.do === command) || line && (buttons.find(b => line.contains(b) && b.getAttribute("aria-pressed") === "true") || buttons.find(b => line.contains(b)) ||
      buttons.find(b => line.compareDocumentPosition(b) & 4)) || UI.el.tabs.querySelector(".active") || UI.el.close;
    target.focus({ preventScroll: true });
    const view = line || (list.contains(target) ? target : null);
    if (view) view.scrollIntoView({ block: "nearest" });
  }

  G.Dock = Dock;
})(window.G);
