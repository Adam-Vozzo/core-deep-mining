// HUD + modal upgrade menus + glossary (DOM overlay for crisp tappable UI).
(function (G) {
  "use strict";
  const U = G.util;
  const Eco = G.Economy;
  const resources = [
    { key: "minerals", icon: "◈", cls: "c-min", name: "mineral" },
    { key: "crystals", icon: "✦", cls: "c-cry", name: "crystal" },
    { key: "catalyst", icon: "✷", cls: "c-cat", name: "catalyst" },
  ];
  const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

  // Round the bank down to the displayed hundredth. A balance of 17.999 must
  // never look like enough to buy an 18-mineral fitting.
  function balance(amount) {
    const cents = Math.round(amount * 100);
    return (cents / 100 > amount ? cents - 1 : cents) / 100;
  }

  function readout(amount, compact = true) {
    if (amount === Infinity) return "∞";
    if (amount > 0 && amount < 0.01) return "<0.01";
    return !compact || amount < 1000 ? number.format(balance(amount)) : U.formatNum(amount);
  }

  const UI = {
    open: false,
    panel: null,
    building: null,
    page: null, // a dock tab can hold one deeper page, such as a single factory
    _toastTimer: 0,
    resources,
    balance,
  };

  // Funds are spendable on arrival. The two flight rows move the same amount
  // in opposite directions as each visible pellet reaches home.
  UI.resourceTotals = function (game) {
    const { player, state, haul } = game;
    const carried = [player.cargo.m, player.cargo.c, player.cargo.k];
    const stored = resources.map(r => state[r.key]);
    if (haul && !haul.spent) {
      for (let i = 0; i < 3; i++) {
        const due = Math.min(stored[i], haul.remaining[i]);
        carried[i] += due;
        stored[i] -= due;
      }
    }
    if (G.DEV.godMode) stored.fill(Infinity);
    return { carried, stored };
  };

  function updateResources(game, el, details) {
    const p = game.player, { carried, stored } = UI.resourceTotals(game);
    const distance = Math.round(U.dist(p.x, p.y, game.base.x, game.base.y)) + "u";
    el.distance.hidden = p.nearBase || !!game.haul;
    el.distance.textContent = distance;
    el.storedRow.hidden = !p.nearBase && !game.haul && !game._collector;
    for (let i = 0; i < 3; i++) {
      el.carried[i].textContent = readout(carried[i]);
      el.stored[i].textContent = readout(stored[i]);
    }
    if (!details) return;
    el.sub.textContent = (game.mission ? game.world.regionAt(p.x, p.y) + " · " : "") + distance + " from home";
    for (const [key, values] of [["ship", carried], ["base", stored]]) {
      const nodes = el.list.querySelectorAll("[data-store=" + key + "]");
      nodes.forEach((node, i) => { node.textContent = readout(values[i], false); });
    }
    const fill = el.list.querySelector("#manifest-fill");
    if (fill) {
      fill.textContent = readout(carried.reduce((sum, value) => sum + value, 0)) + " / " + readout(game.stats.cargoCapacity);
      el.list.querySelector("#manifest-power").textContent = G.DEV.godMode ? "∞" : Math.floor(p.energy) + " / " + Math.floor(game.stats.energyMax);
    }
  }

  UI.init = function (game) {
    this.game = game;
    this.el = {
      instruments: document.getElementById("instruments"),
      carried: resources.map(r => document.getElementById("hud-" + r.key)),
      stored: resources.map(r => document.getElementById("stored-" + r.key)),
      storedRow: document.getElementById("hud-bank"),
      distance: document.getElementById("distance"),
      objective: document.getElementById("objective"),
      saveStatus: document.getElementById("save-status"),
      modal: document.getElementById("modal"),
      title: document.getElementById("modal-title"),
      list: document.getElementById("modal-list"),
      tabs: document.getElementById("modal-tabs"),
      sub: document.getElementById("modal-sub"),
      bank: document.getElementById("modal-bank"),
      balances: resources.map(r => document.getElementById("bank-" + r.key)),
      close: document.getElementById("modal-close"),
      toast: document.getElementById("toast"),
      prompt: document.getElementById("prompt"),
      range: document.getElementById("range"),
      signal: document.getElementById("signal"),
      rangeText: document.getElementById("range-text"),
      help: document.getElementById("btn-help"),
      settings: document.getElementById("btn-settings"),
      build: document.getElementById("btn-build"),
      hud: document.getElementById("hud"),
      fps: document.getElementById("fps"),
    };
    const self = this;
    this.el.close.addEventListener("click", () => self.close());
    this.el.modal.addEventListener("click", (e) => {
      if (e.target === self.el.modal) self.close();
    });
    this.el.instruments.addEventListener("click", () => self.openPanel("cargo", null, game));
    this.el.help.addEventListener("click", () => self.openGlossary(game));
    this.el.settings.addEventListener("click", () => self.openSettings(game));
    this.el.build.addEventListener("click", () => game.openBuild());
  };

  UI.setBuildEnabled = function (ready) {
    if (this.el.build) this.el.build.classList.toggle("ready", !!ready);
  };

  UI.showSaveStatus = function (message) {
    this.el.saveStatus.textContent = message;
    this.el.saveStatus.hidden = !message;
  };

  // The configured speed is a cap. Actual cruise speed depends on drag.
  // Use 30 Hz for a conservative estimate and never claim a clear route through rock.
  UI.homeEstimate = function (game) {
    const p = game.player, stats = game.stats;
    const dx = game.base.x - p.x, dy = game.base.y - p.y;
    const dist = Math.hypot(dx, dy), flight = Math.max(0, dist - stats.baseRange);
    const direct = G.Route.direct(game);
    let waypoint = direct ? null : G.Route.home(game);
    let blocked = !direct && !waypoint;
    const time = (distance, verified) => Math.ceil(G.Route.flightSeconds(game, distance, verified) + Math.PI / stats.turnRate + .25);
    let seconds = waypoint?.seconds ?? time(flight, direct);
    // A selected home course and a tow always lead to the bank. Otherwise
    // offer an earlier recharge only over a verified, unobstructed passage.
    const m = game.mission;
    let stop = null;
    if (m?.rescued && m.pin !== "home" && (!m.towedHull || m.pin === "outpost")) {
      const radius = G.CFG.structures.beaconTower.range * stats.sqrtI;
      const stops = G.Expedition.outposts(game);
      for (const site of stops) {
        const pinned = m.pin === "outpost";
        if (pinned && site.id !== (m.outpostId || stops[0].id)) continue;
        const travel = time(Math.max(0, Math.hypot(site.x - p.x, site.y - p.y) - radius), true);
        if (!pinned && !blocked && travel >= seconds) continue;
        if (!G.Route.direct(game, site, radius)) continue;
        waypoint = stop = site;
        seconds = travel;
        blocked = false;
      }
    }
    const power = G.CFG.player.energyMove + p._augDrain + (blocked ? G.CFG.player.energyLaser : 0)
      - G.Economy.passiveRecharge(game.state);
    const reserve = G.DEV.godMode || G.DEV.infiniteEnergy ? 0 : seconds * Math.max(0, power) * 1.3;
    return { waypoint, stop, blocked, seconds, reserve, danger: p.energy <= reserve };
  };

  UI.updateHUD = function (game) {
    const p = game.player, s = game.state, el = this.el;
    updateResources(game, el, this.panel === "cargo");
    if (this.panel === "dock") G.Dock.tick(game);
    if (game.mission) {
      el.signal.hidden = !game.signal || this.open;
      if (game.signal) {
        if (game.signal !== this._lastSignal && game.signal.radio) el.toast.classList.remove("show");
        el.signal.firstElementChild.textContent = game.signal.from;
        el.signal.lastElementChild.textContent = game.signal.line;
      }
      this._lastSignal = game.signal;
    }
    document.body.classList.toggle("reduced-motion", G.DEV.reducedMotion);
    const goal = this.open ? null : game.firstTrip();
    const price = G.CFG.cost.laserPower.minerals;
    let objective = "";
    if (goal === "mine") {
      const remaining = Math.ceil(price - s.minerals - p.cargo.m);
      if (!game.starterTarget()) objective = "Find a glowing vein · " + remaining + " to go";
      else if (p.nearBase && s.minerals === 0) objective = game.input.mode === "keyboard" ? "Hold W to mine towards ◆" : "Drag towards ◆ to mine";
      else objective = "Mine ◆ · " + remaining + " more for Laser Power";
    } else if (goal === "home") objective = game.mission && !s.levels.homeNav ?
      "Laser Power ready · Choose Home on MAP" : "Return to BASE · Laser Power ready";
    else if (goal === "fit") objective = (game.input.mode === "keyboard" ? "Press E" : game.mission ? "Open DOCK" : "Open BUILD") +
      (G.DEV.godMode ? " · Fit equipment" : " · Fit Laser Power for " + price);
    else if (game.mission && !this.open && !p.brownout) objective = G.Expedition.guidance(game).text;
    if (G.practice && !this.open) {
      objective = game.input.mode === "keyboard" ? "PRACTICE · W to fly · A/D to cut" : "PRACTICE · Short drag to cut · Extend to fly";
    }
    if (game.mission?.pin === "home" && !this.open && !p.nearBase) {
      objective = game.mission.linked ? "Bring 04 home" : "Tracking home";
    }
    el.objective.textContent = G.DEV.godMode && !this.open ? "GOD MODE" + (objective ? " · " + objective : "") : objective;
    let message = "", danger = false;
    game.homeTurn = null;
    if (!p.nearBase && !this.open) {
      if (p.brownout) {
        danger = true;
        message = p.rechargeSource ? "Recharging" : "Out of charge · Call a tow";
      } else if (game.state.levels.homeNav) {
        if (p.rechargeSource) {
          message = "Recharging";
        } else {
          const estimate = this.homeEstimate(game);
          game.homeTurn = estimate.waypoint || null;
          danger = estimate.danger;
          const via = estimate.stop ? G.Expedition.hullName(game, estimate.stop.id) + " · Recharge" :
            estimate.waypoint ? "Home via tunnel" : "Home";
          message = (danger ? "Turn back · " : "") +
            (estimate.blocked ? "Home · Route unclear" : via + " ~" + estimate.seconds + "s");
        }
      }
    }
    el.range.hidden = !message;
    el.rangeText.textContent = message;
    el.range.classList.toggle("danger", danger);
    el.hud.classList.toggle("deposit", !!game.haul);
  };

  UI._show = function (title, game) {
    const el = this.el;
    el.modal.classList.add("show");
    el.title.textContent = title;
    el.bank.hidden = !["dock", "base", "shipyard", "factory"].includes(this.panel);
    for (const node of [el.help, el.settings, el.build, el.instruments]) node.inert = true;
    el.close.focus({ preventScroll: true });
    this.updateHUD(game);
    this.refresh(game);
    el.list.scrollTop = 0;
  };

  UI.openPanel = function (panel, building, game) {
    game.input.reset();
    game.settleCargo();
    this.open = true;
    this.building = building;
    // The central campaign has one dock. Every building opens its own part of it.
    if (game.mission && ["base", "shipyard", "factory"].includes(panel)) return G.Dock.open(game, panel, building);
    this.panel = panel;
    this.tab = panel === "base" ? "ship" : null;
    this._show({ cargo: "CARGO & STORAGE", base: "COMMAND BASE", shipyard: "SHIPYARD", factory: "FACTORY", tow: "EMERGENCY TOW" }[panel], game);
  };

  UI.openGlossary = function (game) {
    game.input.reset();
    if (this.open && this.panel === "glossary") {
      this.close();
      return;
    }
    this.open = true;
    this.panel = "glossary";
    this.building = null;
    this.tab = null;
    this._show("GLOSSARY", game);
  };

  UI.openSettings = function (game) {
    game.input.reset();
    if (this.open && this.panel === "settings") {
      this.close();
      return;
    }
    this.open = true;
    this.panel = "settings";
    this.building = null;
    this.tab = G.devMode ? "gameplay" : "visual";
    this._confirmReset = false;
    this._show("SETTINGS", game);
  };

  UI.close = function () {
    if (this.panel === "dock") G.Dock.close();
    this.open = false;
    this.page = null;
    this.panel = null;
    this.building = null;
    this._confirmReset = false;
    this.el.tabs.style.display = "none";
    this.el.tabs.innerHTML = "";
    this.el.modal.classList.remove("show");
    for (const node of [this.el.help, this.el.settings, this.el.build, this.el.instruments]) node.inert = false;
    this.updateHUD(this.game);
  };

  UI.renderTabs = function (tabs, game) {
    const el = this.el.tabs;
    el.innerHTML = "";
    if (!tabs) {
      el.style.display = "none";
      return;
    }
    el.style.display = "flex";
    for (const t of tabs) {
      const b = document.createElement("button");
      b.className = "tab" + (this.tab === t.id ? " active" : "");
      b.setAttribute("aria-pressed", this.tab === t.id);
      b.textContent = t.name;
      const id = t.id;
      b.addEventListener("click", () => {
        if (this.panel === "dock") return G.Dock.act(game, "tab:" + id);
        this.tab = id;
        this.page = null;
        this.refresh(game);
        this.el.list.scrollTop = 0;
        this.el.tabs.querySelector(".active").focus({ preventScroll: true });
      });
      el.appendChild(b);
    }
  };

  UI.refresh = function (game) {
    if (!this.open) return;
    const list = this.el.list;
    list.innerHTML = "";
    if (!this.el.bank.hidden) {
      resources.forEach(({ key }, index) => {
        const node = this.el.balances[index];
        const value = G.DEV.godMode ? "∞" : readout(game.state[key], false);
        if (node.textContent !== value) node.textContent = value;
      });
      this.el.bank.classList.toggle("deposit", !!game.haul);
    }

    if (this.panel === "dock") return G.Dock.render(game);

    if (this.panel === "cargo") {
      this.renderTabs(null);
      list.innerHTML = '<table class="manifest"><thead><tr><th>Resource</th><th>On ship</th><th>At base</th></tr></thead><tbody>' +
        resources.map(({ key, cls, icon }) => '<tr class="' + cls + '"><th scope="row">' + icon + ' ' +
          key[0].toUpperCase() + key.slice(1) + '</th><td data-store="ship"></td><td data-store="base"></td></tr>').join("") +
        '</tbody></table><div class="ship-stat">Cargo space used <b id="manifest-fill"></b></div>' +
        '<div class="ship-stat">Battery <b id="manifest-power"></b></div>';
      updateResources(game, this.el, true);
      return;
    }

    if (this.panel === "tow") {
      this.renderTabs(null);
      const loss = G.CFG.player.towCargoLoss;
      this.el.sub.textContent = "Lose " + Math.round(loss * 100) + "% of carried ore. " +
        (game.mission?.linked ? "04 will wait here. Return to its signal to relink." :
          game.mission?.towedHull ? "The charger stays at its wreck. Reconnect there to try again." : "Your bank and equipment stay safe.");
      const cost = document.createElement("div");
      cost.className = "tow-cost";
      const cargo = game.player.cargo;
      for (const [key, name] of [["m", "Minerals"], ["c", "Crystals"], ["k", "Catalyst"]]) {
        if (!cargo[key]) continue;
        const line = document.createElement("div");
        const lost = cargo[key] * loss;
        line.textContent = name + (lost < 0.01 ? "  less than 0.01 lost" : "  −" + Number(lost.toFixed(2)));
        cost.appendChild(line);
      }
      if (!cost.childElementCount) cost.textContent = "Empty hold · No ore lost";
      const cancel = document.createElement("button");
      cancel.className = "upg upg-name";
      cancel.textContent = "Cancel";
      cancel.addEventListener("click", () => this.close());
      const confirm = document.createElement("button");
      confirm.className = "upg upg-name danger";
      confirm.textContent = "Tow home";
      confirm.addEventListener("click", () => {
        game.emergencyTow();
        this.close();
        G.Save.save(game);
      });
      list.append(cost, cancel, confirm);
      cancel.focus();
      return;
    }

    if (this.panel === "settings") {
      this.renderTabs(G.devMode ? [{ id: "gameplay", name: "Gameplay" }, { id: "visual", name: "Visual" }, { id: "cheats", name: "Cheats" }] : null, game);
      this._renderSettings(game, list);
      return;
    }

    if (this.panel === "glossary") {
      this.renderTabs(null);
      this.el.sub.textContent = {
        touch: "Small drag to turn and cut · Drag further to fly · Tap to interact",
        mouse: "Small drag to turn and cut · Drag further to fly · Click to interact",
        keyboard: "W to fly · A/D to turn and mine · E to interact",
      }[game.input.mode] || "Steer to mine";
      for (const e of Eco.GLOSSARY) {
        const row = document.createElement("div");
        row.className = "gloss";
        row.innerHTML =
          '<div class="gloss-ic ' + e.cls + '">' + e.glyph + "</div>" +
          '<div class="gloss-main"><div class="gloss-name">' + e.name + "</div>" +
          '<div class="gloss-desc">' + e.desc + "</div></div>";
        list.appendChild(row);
      }
      return;
    }

    const s = game.state;
    const isFactory = this.panel === "factory";

    if (this.panel === "shipyard") {
      this.renderTabs(null);
      this.el.sub.textContent = "Research & install ship augments";
      this._renderAugments(game, list);
      return;
    }

    let defsKey;
    if (this.panel === "base") {
      const tabs = [{ id: "ship", name: "Ship" }, { id: "structures", name: "Structures" }];
      if (game.shipyard) tabs.push({ id: "yard", name: "Shipyard" });
      this.renderTabs(tabs, game);
      const bots = game.factories.reduce((n, f) => n + f.bots.length, 0);
      this.el.sub.textContent = "Mining bots · " + bots;
      if (this.tab === "yard") {
        this._renderAugments(game, list);
        return;
      }
      defsKey = this.tab === "structures" ? "structures" : "ship";
    } else {
      this.renderTabs(null);
      const bs = this.building.botStats;
      this.el.sub.textContent = "This factory · " + this.building.bots.length + "/" + Math.floor(bs.botBay) + " bots";
      defsKey = "factory";
    }

    for (const def of Eco.UPGRADES[defsKey]) {
      if (def.dev && !G.DEV[def.dev]) continue;
      const level = (isFactory ? this.building.levels : s.levels)[def.id] || 0;
      const structure = defsKey === "structures";
      const built = def.id === "shipyard" && !!game.shipyard;
      const maxed = def.max != null && level >= def.max;
      const fitting = defsKey === "ship" && def.max === 1;
      this._addOffer(game, list, {
        id: def.id,
        name: built ? "Shipyard" : def.name,
        description: built ? "Choose the Shipyard tab to install equipment." : def.desc,
        details: structure ? (level && !built ? "Built " + level : "") : fitting ? "" : "Lv " + level,
        action: structure ? "Build" : fitting ? "Install" : "Upgrade",
        owned: built ? "Built" : maxed ? (fitting ? "Installed" : "Max level") : "",
        noSpace: structure && !built && !game.buildPad(def.id),
        cost: Eco.cost(def.id, level),
        buy: () => game.buyUpgrade(def.id, this.building),
      });
    }
    // Older saves may have several factories occupying exactly the same pad.
    if (defsKey === "structures") {
      game.factories.forEach((factory, i) => {
        const button = document.createElement("button");
        button.className = "upg";
        button.textContent = "Manage Factory " + (i + 1) + " · " + factory.bots.length + " bots";
        button.addEventListener("click", () => this.openPanel("factory", factory, game));
        list.appendChild(button);
      });
    }
  };

  UI._renderSettings = function (game, list) {
    this.el.sub.textContent = G.devMode ? "Developer world · Separate save" : "Sound and display";
    if (!G.devMode && !G.practice) {
      this.el.sub.textContent = G.DEV.godMode ? "God Mode active · Progress will revert" : "Test flight, sound and display";
      const exit = G.Save.status ? "Turn off before leaving to resume. Storage is unavailable." :
        "Turn off or reload to return to your saved flight.";
      list.appendChild(this._toggleRow(game, {
        key: "godMode", name: "God Mode",
        desc: G.DEV.godMode ? "Free upgrades, unlimited power and cargo. " + exit :
          "Try every fitting with unlimited resources, power and cargo. Test progress is temporary.",
      }));
    }
    if (G.practice) {
      this.el.sub.textContent = "Practice · This room resets when you leave";
      const back = document.createElement("button");
      back.className = "upg upg-name";
      back.textContent = "Return to my game";
      back.addEventListener("click", () => location.assign(location.search.includes("rim=1") ? "?rim=1" : "?outward=1"));
      list.appendChild(back);
      const restart = document.createElement("button");
      restart.className = "upg upg-name";
      restart.textContent = "Restart practice";
      restart.addEventListener("click", () => location.reload());
      list.appendChild(restart);
    }
    if (G.devMode && this.tab === "gameplay") {
      list.appendChild(this._biomeRow(game));
      for (const sl of Eco.DEV_SLIDERS) list.appendChild(this._slider(game, sl));
    }
    const kind = this.tab === "gameplay" ? "gameplay" : this.tab === "visual" ? "visual" : "cheat";
    for (const def of Eco.DEV_DEFS) {
      if (G.devMode ? def.kind !== kind : !Eco.PLAYER_SETTINGS.includes(def.key)) continue;
      list.appendChild(this._toggleRow(game, def));
    }

    if (G.practice || G.DEV.godMode) return;
    if (!G.devMode) {
      const practice = document.createElement("button");
      practice.className = "upg upg-name";
      practice.textContent = "Save and enter the practice chamber";
      practice.addEventListener("click", () => {
        if (G.Save.save(game)) location.assign(G.outward ? "?practice=1" : "?practice=1&rim=1");
        else this.el.sub.textContent = "Cannot enter practice until your game saves.";
      });
      list.appendChild(practice);
      const profile = document.createElement("button");
      profile.className = "upg upg-name";
      profile.textContent = G.outward ? "Save and open the rim world" : "Save and open the centre world";
      profile.addEventListener("click", () => {
        if (G.Save.save(game)) location.assign(G.outward ? "?rim=1" : "?outward=1");
        else this.el.sub.textContent = "Could not save this world. Check storage.";
      });
      list.appendChild(profile);
    }
    // Keep the destructive action below all the reversible settings.
    if (this._confirmReset) {
      const warn = document.createElement("div");
      warn.className = "settings-warn";
      warn.textContent = "Erase this world's progress? This cannot be undone.";
      list.appendChild(warn);
      const conf = document.createElement("button");
      conf.className = "upg danger";
      conf.innerHTML = '<div class="upg-main"><div class="upg-name">Confirm Reset</div></div><div class="upg-cost">✕</div>';
      conf.addEventListener("click", () => game.resetGame());
      list.appendChild(conf);
      const cancel = document.createElement("button");
      cancel.className = "upg";
      cancel.innerHTML = '<div class="upg-main"><div class="upg-name">Cancel</div></div>';
      cancel.addEventListener("click", () => {
        this._confirmReset = false;
        this.refresh(game);
        this.el.list.lastElementChild.focus();
      });
      list.appendChild(cancel);
    } else {
      const reset = document.createElement("button");
      reset.className = "upg danger-outline";
      reset.innerHTML = '<div class="upg-main"><div class="upg-name">Reset Progress</div><div class="upg-desc">Wipe your save and start a fresh core.</div></div><div class="upg-cost">↺</div>';
      reset.addEventListener("click", () => {
        this._confirmReset = true;
        this.refresh(game);
        this.el.list.lastElementChild.focus();
      });
      list.appendChild(reset);
    }
  };

  // Biome picker (dev): chips that re-roll the terrain. Re-rolls the core, so
  // it's labelled as wiping the current dig.
  UI._BIOMES = [
    { id: "default", name: "Default" },
    { id: "caverns", name: "Caverns" },
    { id: "dense", name: "Dense Rock" },
    { id: "rich", name: "Rich Fields" },
    { id: "barren", name: "Barren" },
    { id: "catalystRush", name: "Catalyst Rush" },
  ];
  UI._biomeRow = function (game) {
    const row = document.createElement("div");
    row.className = "slider";
    row.innerHTML = '<div class="slider-top"><span class="slider-name">Terrain Biome</span><span class="slider-val">re-rolls the core</span></div>';
    const wrap = document.createElement("div");
    wrap.className = "biome-chips";
    for (const b of UI._BIOMES) {
      const chip = document.createElement("button");
      chip.className = "biome-chip" + (G.DEV.biome === b.id ? " active" : "");
      chip.textContent = b.name;
      const id = b.id;
      chip.addEventListener("click", () => {
        game.setBiome(id);
        this.refresh(game);
      });
      wrap.appendChild(chip);
    }
    row.appendChild(wrap);
    return row;
  };

  UI._toggleRow = function (game, def) {
    const on = !!G.DEV[def.key];
    const row = document.createElement("button");
    row.className = "toggle" + (on ? " on" : "");
    row.setAttribute("aria-pressed", on);
    row.dataset.setting = def.key;
    row.innerHTML =
      '<div class="upg-main"><div class="upg-name">' + def.name + "</div>" +
      '<div class="upg-desc">' + def.desc + "</div></div>" +
      '<div class="tgl">' + (on ? "ON" : "OFF") + "</div>";
    row.addEventListener("click", () => {
      const result = game.toggleDev(def.key);
      if (def.key === "godMode") {
        if (!result) {
          this.el.sub.textContent = on ? "Could not restore the flight. Saving remains paused." :
            "Could not start a test flight. Your progress is unchanged.";
          return;
        }
        this._confirmReset = false;
        this.refresh(game);
        this.el.list.querySelector('[data-setting="godMode"]').focus({ preventScroll: true });
        this.updateHUD(game);
        return;
      }
      this.updateHUD(game);
      const enabled = !!G.DEV[def.key];
      row.classList.toggle("on", enabled);
      row.setAttribute("aria-pressed", enabled);
      row.querySelector(".tgl").textContent = enabled ? "ON" : "OFF";
    });
    return row;
  };

  UI._slider = function (game, sl) {
    const sfx = sl.suffix != null ? sl.suffix : "×";
    const dec = sl.step >= 1 ? 0 : 2;
    const val = G.DEV[sl.key];
    const row = document.createElement("div");
    row.className = "slider";
    row.innerHTML = '<div class="slider-top"><span class="slider-name">' + sl.name + '</span><span class="slider-val">' + val.toFixed(dec) + sfx + "</span></div>";
    const inp = document.createElement("input");
    inp.type = "range";
    inp.min = sl.min;
    inp.max = sl.max;
    inp.step = sl.step;
    inp.value = val;
    const valEl = row.querySelector(".slider-val");
    inp.addEventListener("input", () => {
      const v = parseFloat(inp.value);
      game.setDevValue(sl.key, v);
      valEl.textContent = v.toFixed(dec) + sfx;
    });
    row.appendChild(inp);
    return row;
  };

  // Every shop uses the same states and the same bank check as the purchase.
  UI.shopOffer = function (state, offer) {
    if (offer.locked) return { kind: "locked", label: "Locked" };
    if (offer.owned) return { kind: "owned", label: offer.owned };
    if (offer.noSpace) return { kind: "locked", label: "No pad", reason: "Move to open space inside BASE range." };
    if (Eco.canPay(state, offer.cost)) return { kind: "ready", label: offer.action };
    const missing = [];
    for (const { key, name } of resources) {
      if (!(offer.cost[key] > state[key])) continue;
      const amount = number.format(offer.cost[key] - balance(state[key]));
      missing.push(amount + " " + name + (amount === "1" || key === "catalyst" ? "" : "s"));
    }
    return { kind: "short", label: "Can't afford", reason: "Missing " + missing.join(" · ") };
  };

  UI._addOffer = function (game, list, offer) {
    const status = this.shopOffer(game.state, offer);
    const row = document.createElement("button");
    row.className = "upg offer " + status.kind;
    row.dataset.offer = offer.id;
    row.disabled = status.kind !== "ready";
    const prices = [];
    if (!offer.owned && !offer.locked) {
      for (const { key, icon, cls } of resources) {
        if (!offer.cost[key]) continue;
        const amount = number.format(offer.cost[key]);
        const shortage = offer.cost[key] > game.state[key] ? " insufficient" : "";
        prices.push('<span class="' + cls + shortage + '" aria-label="' + amount + ' ' + key + '">' + icon + " " + amount + "</span>");
      }
    }
    const details = offer.details ? ' <span class="upg-lvl">' + offer.details + "</span>" : "";
    const reason = status.reason ? '<span class="offer-reason">' + status.reason + "</span>" : "";
    row.innerHTML =
      '<span class="upg-main"><span class="upg-name">' + offer.name + details + "</span>" +
      '<span class="upg-desc">' + offer.description + "</span>" + reason + "</span>" +
      '<span class="upg-cost">' + (prices.length ? '<span class="prices">' + prices.join("") + "</span>" : "") +
      '<span class="offer-action">' + status.label + "</span></span>";
    if (!row.disabled) {
      row.addEventListener("click", () => {
        const scroll = list.scrollTop;
        if (!offer.buy()) return;
        this.refresh(game);
        list.scrollTop = scroll;
        const next = list.querySelector('[data-offer="' + offer.id + '"]:enabled');
        (next || this.el.tabs.querySelector(".active") || this.el.close).focus({ preventScroll: true });
      });
    }
    list.appendChild(row);
  };

  UI._renderAugments = function (game, list) {
    let missingSchematics = false;
    for (const a of Eco.AUGMENTS) {
      if (!Eco.augmentUnlocked(game.state, a)) {
        missingSchematics = true;
        continue;
      }
      const max = Eco.augmentMax(a);
      const level = Eco.augmentLevel(game.state, a.id);
      this._addOffer(game, list, {
        id: a.id,
        name: a.name,
        description: a.desc,
        details: max > 1 ? "Lv " + level + "/" + max : a.special ? "Salvaged" : "",
        action: level ? "Upgrade" : "Install",
        owned: level >= max ? (max > 1 ? "Max level" : "Installed") : "",
        cost: Eco.augmentTierCost(a, level),
        buy: () => game.buyAugment(a.id),
      });
    }
    if (missingSchematics) this._addOffer(game, list, {
      id: "schematics", name: "Salvage research", description: "Recover more equipment designs from buried wrecks.", locked: true,
    });
  };

  UI.toast = function (msg, ms) {
    // Purchases already have an inline receipt. Never let a hidden dock
    // toast obscure the first radio message after launch.
    if (this.panel === "dock" && this.open) return;
    this.el.toast.textContent = msg;
    this.el.toast.classList.add("show");
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.el.toast.classList.remove("show"), ms || 3500);
  };

  UI.setPrompt = function (text) {
    if (text) {
      this.el.prompt.textContent = text;
      this.el.prompt.classList.add("show");
    } else {
      this.el.prompt.classList.remove("show");
    }
  };

  G.UI = UI;
})(window.G);
