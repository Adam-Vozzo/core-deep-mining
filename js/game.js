// Game orchestration: state, loop, low-res rendering, interaction, economy glue.
(function (G) {
  "use strict";
  const U = G.util;
  const CFG = G.CFG;
  const COL = CFG.COL;
  const Eco = G.Economy;
  const TAU = U.TAU;
  const gb = (b) => (G.DEV.bloom ? b * 1.9 : b) * G.DEV.glow; // glow-blur w/ bloom + slider

  function Game() {
    this.state = Eco.defaultState();
    this.stats = Eco.derive(this.state);
    this.factories = [];
    this.shipyard = null;
    this.structures = []; // try-it built structures (beacon/refinery/depot/scanner)
    this.wrecks = [];
    this.particles = [];
    this.haul = null;
    this.pickups = [];
    this.cable = new G.Rope(16);
    this.botIncomeEMA = 0;
    this._botAccum = 0;
    this._secTimer = 0;
    this._hudTimer = 0;
    this._saveTimer = 0;
    this._hintTimer = 0;
    this.time = 0;
    this._pulseT = 20; // seconds to next core pulse
    this._pulseActive = 0; // seconds of pulse remaining
    this.fps = 60;
  }

  Game.prototype.init = function (canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.cam = new G.Camera();
    this.input = new G.Input();
    this.input.attach(canvas);
    G.UI.init(this);

    const data = G.Save.load();
    if (data) this.loadFrom(data);
    else this.startNew();
    G.UI.showSaveStatus(G.Save.status);

    this.resize();
    if (this.mission) {
      G.Chart?.init(this);
      G.UI.el.build.textContent = "☰ DOCK";
      G.UI.el.build.setAttribute("aria-label", "Open dock");
    }
    window.addEventListener("resize", () => this.resize());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.input.reset();
        G.Audio?.suspend();
        G.Save.save(this);
      }
      this._last = U.now();
    });

    this.cam.snap(this.player.x, this.player.y, this.stats.influence, this.iw, this.ih);
    G.UI.updateHUD(this);
    this._last = U.now();
    const self = this;
    requestAnimationFrame(function loop(t) {
      self.loop(t);
      requestAnimationFrame(loop);
    });
  };

  Game.prototype.startNew = function (seed = (Math.random() * 1e9) >>> 0) {
    this._towTrail = null;
    this.haul = null;
    G.Route?.reset(this);
    this.world = new G.World(G.practice ? 404 : seed, G.outward && !G.practice ? 35 : 31);
    const bp = this.world.basePos();
    this.base = new G.Base(bp.x, bp.y);
    this.player = new G.Player(bp.x, bp.y);
    this._collector = this.base;
    this._intake = null;
    this.player.angle = Math.PI / 2;
    this.factories = [];
    this.structures = [];
    this.shipyard = null;
    if (G.practice) {
      this.wrecks = [];
      this.world.practiceChamber();
    } else {
      this.genWrecks();
      this.world.placeStarterSeam();
      const mark = this.starterTarget();
      if (mark) this.player.angle = Math.atan2(mark.y - bp.y, mark.x - bp.x);
    }
    this.recomputeStats();
    this.player.energy = this.stats.energyMax;
    G.Expedition.reset(this);
  };

  // Deterministic wreck placement from the world seed (buried in rock, away
  // from the starting base). Deep wrecks get sealed inside an obsidian shell —
  // their beacons still pulse, but only the Plasma Drill gets you in.
  Game.prototype.genWrecks = function (salvagedFlags, salvagedIds) {
    this.wrecks = [];
    const w = this.world,
      rng = U.mulberry32((w.seed ^ 0x9e3779b9) >>> 0);
    // Preserve the established random sequence and IDs in the original disc.
    // The new annulus gets the same density of wrecks, safely clear of old cuts.
    const R = CFG.world.radius;
    const count = Math.round(CFG.wreck.count * (w.radius / R) ** 2);
    const bp = w.basePos();
    const ob = w.cfg.obsidian;
    let i = 0;
    let guard = 0;
    while (i < count && guard++ < 4000) {
      const a = rng() * U.TAU;
      const r = i < CFG.wreck.count ? (0.12 + 0.8 * Math.sqrt(rng())) * R :
        Math.sqrt(U.lerp((R + 96) ** 2, (w.radius - 128) ** 2, rng()));
      if (w.generator === 35 && r < 710) continue;
      const x = Math.cos(a) * r,
        y = Math.sin(a) * r;
      if (w.densityAt(x, y) < w.cfg.threshold) continue; // want it buried in rock
      if (U.dist(x, y, bp.x, bp.y) < 300) continue; // not on the base's doorstep
      if (w.generator === 35 && this.wrecks.some(other => U.dist(x, y, other.x, other.y) < 140)) continue;
      const wr = new G.Wreck(x, y, i % G.Economy.SPECIAL_AUGMENTS.length);
      wr.id = w.seed + "/" + Math.round(x) + "/" + Math.round(y);
      wr.salvaged = salvagedIds ? salvagedIds.includes(wr.id) : !!(salvagedFlags && salvagedFlags[i]);
      if (w.depthAt(x, y) >= ob.sealMinDepth) {
        w.sealAnnulus(x, y, ob.sealR, ob.sealR + ob.sealW);
        wr.sealed = true;
      }
      this.wrecks.push(wr);
      i++;
    }
  };

  Game.prototype.loadFrom = function (data) {
    this._towTrail = null;
    this.haul = null;
    G.Route?.reset(this);
    if (data.dev) {
      // The biome is part of b31 world generation, even on an old test save.
      for (const k in G.DEV) {
        if (k === "godMode") continue;
        if (typeof data.dev[k] !== typeof G.DEV[k]) continue;
        if (G.devMode || k === "biome" || Eco.PLAYER_SETTINGS.includes(k)) G.DEV[k] = data.dev[k];
      }
    }
    this.state = data.econ;
    const def = Eco.defaultState();
    if (this.state.catalyst == null) this.state.catalyst = 0;
    if (this.state.yieldMult == null) this.state.yieldMult = 1;
    if (this.state.ascends == null) this.state.ascends = 0;
    if (this.state.augments == null) this.state.augments = {};
    if (this.state.unlocked == null) this.state.unlocked = {};
    // In b39 a completed rescue included cruise. Older missions still had
    // the relay flag. An explicit zero always means the drive is unowned.
    if (this.state.levels.cruiseDrive == null && data.mission?.rescued && !("powered" in data.mission)) {
      this.state.levels.cruiseDrive = 1;
    }
    for (const k in def.levels) if (this.state.levels[k] == null) this.state.levels[k] = 0;
    this.world = new G.World(data.seed >>> 0, data.generator === 35 ? 35 : 31);
    // Wrecks (and their obsidian seals) are re-derived from the seed on the
    // fresh terrain BEFORE the saved density overwrites it, so seal shells
    // the player has already drilled stay drilled.
    this.genWrecks(data.wrecksSalvaged, data.salvagedIds);
    if (data.generator === 32 || data.generator === 35) this.world.placeStarterSeam(data.glassSeam === true);
    if (data.density) G.Save.applyDensity(this.world, data.density, data.v);
    if (typeof data.removed === "number") this.world.removedTotal = data.removed;
    const bp = this.world.basePos();
    this.base = new G.Base(bp.x, bp.y);
    this.player = new G.Player(data.player ? data.player.x : bp.x, data.player ? data.player.y : bp.y);
    if (data.player) this.player.angle = data.player.angle;
    if (this.world.obsidianAt(this.player.x, this.player.y)) {
      // Older builds allowed the hull to get embedded in a sealed wall.
      this.player.x = bp.x;
      this.player.y = bp.y;
      G.UI.toast("Hull freed from obsidian · Returned to BASE with cargo intact.", 4200);
    }
    this.factories = [];
    this.structures = [];
    this.recomputeStats();
    if (data.factories) {
      for (const f of data.factories) {
        const fac = new G.Factory(f.x, f.y, f.seed >>> 0);
        fac.levels = Object.assign(Eco.factoryDefaultLevels(), f.levels || {});
        fac.recompute(this.stats.influence);
        const n = Math.min(f.bots || 0, Math.floor(fac.botStats.botBay));
        for (let i = 0; i < n; i++) {
          const bot = new G.Bot(fac.x, fac.y, fac, (fac.seed + i * 7919) >>> 0);
          if (f.carry && f.carry[i]) bot.carry = f.carry[i];
          fac.bots.push(bot);
        }
        this.factories.push(fac);
      }
    }
    if (data.structures) {
      for (const st of data.structures) this.structures.push(new G.Structure(st.x, st.y, st.kind));
    }
    this.shipyard = data.shipyard ? new G.Shipyard(data.shipyard.x, data.shipyard.y) : null;
    this.player.energy = data.energy != null ? data.energy : this.stats.energyMax;
    if (data.cargo) this.player.cargo = data.cargo;
    this.pickups = data.pickups || [];
    this.player.nearBase = U.dist(this.player.x, this.player.y, bp.x, bp.y) <= this.stats.baseRange;
    const { m, c, k } = this.player.cargo;
    this.player.cargoLoad = m + c + k;
    this._collector = this.player.nearBase && !this.player.cargoLoad ? this.base : null;
    this._intake = null;
    this.botIncomeEMA = data.botIncome || 0;
    G.Expedition.reset(this, data);
    if (this.mission) {
      this.factories.forEach((f, i) => {
        // Retire each ineffective drill level exactly once, at its original cost.
        const levels = f.levels.botPower;
        for (let n = 0; n < levels; n++) {
          const paid = Eco.cost("botPower", n);
          if (!Number.isFinite(this.state.minerals + paid.minerals)) break;
          this.addResources(paid.minerals, paid.crystals, paid.catalyst, false);
        }
        f.levels.botPower = 0;
        f.recompute(this.stats.influence);
        G.Jobs?.restore(this, f, data.factories[i].jobs);
      });
    }
    // (Offline/idle income was cut — wrong genre. The world waits for you.)
  };

  Game.prototype.recomputeStats = function () {
    this.stats = Eco.derive(this.state);
    if (this.cam) {
      this.cam.dock = { x: this.base.x, y: this.base.y, range: this.stats.baseRange };
    }
    for (const f of this.factories) f.recompute(this.stats.influence);
  };

  Game.prototype.addResources = function (m, c, k, fromBot) {
    this.state.minerals += m;
    this.state.crystals += c;
    this.state.catalyst += k || 0;
    if (fromBot) this._botAccum += m;
  };

  // Prefer the pilot's chosen spot. Find a nearby free pad before charging
  // anything, including when the ship is directly on top of BASE.
  Game.prototype.buildPad = function (kind) {
    const p = this.player, b = this.base, scale = this.stats.sqrtI;
    const occupied = this.buildings().concat(this.structures);
    // Preserve one usable socket until the rescue project has a yard.
    // Never move a structure inherited from an older save.
    if (this.mission && !this.shipyard && kind !== "shipyard") {
      const reserved = this.buildPad("shipyard");
      if (reserved) occupied.push(reserved);
    }
    const free = (x, y) => occupied.every((item) => U.dist(x, y, item.x, item.y) >= 58 * scale);
    if (U.dist(p.x, p.y, b.x, b.y) <= this.stats.baseRange && free(p.x, p.y)) return p;
    for (const radius of [64, 132]) {
      const count = radius === 64 ? 6 : 12;
      for (let n = 0; n < count; n++) {
        const a = n * TAU / count + (kind === "shipyard" ? Math.PI : 0);
        const x = b.x + Math.cos(a) * radius * scale, y = b.y + Math.sin(a) * radius * scale;
        if (free(x, y)) return { x, y };
      }
    }
    return null;
  };

  Game.prototype.buyUpgrade = function (id, building) {
    if (Eco.SUSPENDED_UPGRADES.includes(id)) return false;
    const before = this.stats.energyMax;
    const pad = Eco.STRUCTURE_IDS.includes(id) ? this.buildPad(id) : undefined;
    if (pad === null) {
      G.UI.toast("No free pad. Move to an open spot in BASE range.", 3000);
      return false;
    }
    if (Eco.FACTORY_UPGRADES.indexOf(id) >= 0) {
      if (!building || !building.levels) return false;
      const cost = Eco.cost(id, building.levels[id]);
      if (!Eco.canPay(this.state, cost)) return false;
      Eco.pay(this.state, cost);
      building.levels[id]++;
      building.recompute(this.stats.influence);
    } else if (id === "factory") {
      const cost = Eco.cost("factory", this.state.levels.factory);
      if (!Eco.canPay(this.state, cost)) return false;
      Eco.pay(this.state, cost);
      this.state.levels.factory++;
      this.spawnFactory(pad.x, pad.y);
    } else if (id === "shipyard") {
      if (this.shipyard) return false; // build once
      const cost = Eco.cost("shipyard", 0);
      if (!Eco.canPay(this.state, cost)) return false;
      Eco.pay(this.state, cost);
      this.state.levels.shipyard = 1;
      this.world.clearCircle(pad.x, pad.y, 22 * this.stats.sqrtI);
      this.shipyard = new G.Shipyard(pad.x, pad.y);
      G.UI.toast("Shipyard built · Equipment available at BASE", 3200);
    } else if (id === "beaconTower" || id === "refinery" || id === "depot" || id === "scannerArray") {
      const lvl = this.state.levels[id] || 0;
      const cost = Eco.cost(id, lvl);
      if (!Eco.canPay(this.state, cost)) return false;
      Eco.pay(this.state, cost);
      this.state.levels[id] = lvl + 1;
      this.world.clearCircle(pad.x, pad.y, 20 * this.stats.sqrtI);
      this.structures.push(new G.Structure(pad.x, pad.y, id));
      const names = { beaconTower: "Beacon Tower", refinery: "Refinery", depot: "Ore Depot", scannerArray: "Scanner Array" };
      G.UI.toast(names[id] + " deployed.", 2600);
    } else {
      if ((this.state.levels[id] || 0) >= Eco.maxLevel(id)) return false; // capped (e.g. Ship Class)
      const cost = Eco.cost(id, this.state.levels[id]);
      if (!Eco.canPay(this.state, cost)) return false;
      Eco.pay(this.state, cost);
      this.state.levels[id]++;
    }
    this.recomputeStats();
    if (this.mission && this.player.nearBase && id === "energyCap") this.player.energy += this.stats.energyMax - before;
    if (this.haul) this.haul.spent = true;
    if (this.mission) G.Expedition.onPurchase(this, id);
    G.Audio?.upgrade();
    if (id === "influence") {
      const cls = ["I", "II", "III", "IV", "V"][Math.min(this.state.levels.influence, 4)];
      G.UI.toast("Refit complete — Ship Class " + cls + " (scale ◎" + U.formatNum(this.stats.influence) + ")", 2800);
    }
    G.UI.updateHUD(this);
    return true;
  };

  Game.prototype.setEquipment = function (id, level) {
    if (!this.player.nearBase || !Eco.setActive(this.state, id, level)) return false;
    this.recomputeStats();
    G.Audio?.upgrade();
    G.UI.updateHUD(this);
    return true;
  };

  // One checkout, one receipt. Validate the combined price and pad before
  // placing the arm so a failed attempt can never strand half a project.
  Game.prototype.buyDrillProject = function () {
    if (!this.mission || !this.player.nearBase || Eco.augmentLevel(this.state, "plasmaDrill")) return false;
    const cost = G.Expedition.rescueCost(this);
    if (!Eco.canPay(this.state, cost)) return false;
    if (!this.shipyard) {
      const pad = this.buildPad("shipyard");
      if (!pad) {
        G.UI.toast("No free shipyard pad in BASE range.", 3000);
        return false;
      }
      this.world.clearCircle(pad.x, pad.y, 22 * this.stats.sqrtI);
      this.shipyard = new G.Shipyard(pad.x, pad.y);
      this.state.levels.shipyard = 1;
    }
    Eco.pay(this.state, cost);
    this.state.augments.plasmaDrill = true;
    if (this.haul) this.haul.spent = true;
    this.recomputeStats();
    G.Expedition.onPurchase(this, "plasmaDrill");
    G.Audio?.upgrade();
    G.UI.updateHUD(this);
    G.UI.toast("Plasma Drill fitted · Cut through violet glass", 2800);
    return true;
  };

  Game.prototype.buyAugment = function (id) {
    if (this.mission && !this.player.nearBase) return false;
    if (this.mission && !G.DEV.godMode && (!this.shipyard || (id === "compass" && !this.mission.rescued))) return false;
    const before = this.stats.energyMax;
    const def = Eco.augmentDef(id);
    if (!def || !Eco.augmentUnlocked(this.state, def)) return false; // special must be salvaged first
    const max = Eco.augmentMax(def);
    const level = Eco.augmentLevel(this.state, id);
    if (level >= max) return false; // already owned / fully upgraded
    const cost = Eco.augmentTierCost(def, level);
    if (!Eco.canPay(this.state, cost)) return false;
    Eco.pay(this.state, cost);
    this.state.augments[id] = max > 1 ? level + 1 : true;
    Eco.setActive(this.state, id, level + 1);
    if (this.haul) this.haul.spent = true;
    if (this.mission) G.Expedition.onPurchase(this, id);
    this.recomputeStats();
    if (this.mission && this.player.nearBase && id === "reserveCells") this.player.energy += this.stats.energyMax - before;
    G.Audio?.upgrade();
    G.UI.updateHUD(this);
    const ROM = ["I", "II", "III", "IV", "V"];
    G.UI.toast("Augment installed: " + def.name + (max > 1 ? " · Lv " + ROM[Math.min(level, 4)] : ""), 2600);
    return true;
  };

  // Salvage a wreck that's been dug free -> unlock its special augment.
  // Salvage value scales with depth: the deep, sealed wrecks pay the most.
  Game.prototype.salvageWreck = function (wr) {
    if (!this.canSalvage(wr, this.player.x, this.player.y)) return;
    if (this.mission) return G.Salvage.hook(this, wr);
    wr.salvaged = true;
    const r = CFG.wreck.reward;
    const mult = 0.6 + 1.6 * this.world.depthAt(wr.x, wr.y);
    this.addResources(Math.round(r.minerals * mult), Math.round(r.crystals * mult), Math.round(r.catalyst * mult), false);
    const augId = G.Economy.SPECIAL_AUGMENTS[wr.type];
    const def = G.Economy.augmentDef(augId);
    const first = !this.state.unlocked[augId];
    this.state.unlocked[augId] = true;
    for (let i = 0; i < 14; i++) this.spawnDeposit(wr.x, wr.y);
    G.UI.updateHUD(this);
    if (first) G.UI.toast("Wreck salvaged! Unlocked augment: " + def.name + " — research it at the Shipyard.", 5000);
    else G.UI.toast("Wreck salvaged — bonus resources recovered.", 3000);
  };

  // Out of charge in the deep: a tow drone hauls you home, but it jettisons
  // a share of your cargo to manage the load. The risk side of expeditions.
  Game.prototype.emergencyTow = function () {
    if (!this.towAvailable()) return;
    if (this.mission?.linked) G.Expedition.detach(this);
    const dropped = this.mission?.towedHull;
    if (dropped) G.Salvage.drop(this);
    const p = this.player,
      c = p.cargo;
    const loss = CFG.player.towCargoLoss;
    c.m *= 1 - loss;
    c.c *= 1 - loss;
    c.k *= 1 - loss;
    p.x = this.base.x;
    p.y = this.base.y + 24;
    p.vx = p.vy = 0;
    p.energy = this.stats.energyMax * CFG.player.towEnergyFrac;
    p.brownout = false;
    p._trail.length = 0;
    G.Route?.reset(this);
    if (this.mission) G.Chart?.record(this);
    this.settleCargo();
    this.cam.snap(p.x, p.y, this.stats.influence, this.iw, this.ih);
    G.UI.toast("Towed to BASE · " + Math.round(loss * 100) + "% of carried ore lost" +
      (dropped ? " · Charger left at " + G.Expedition.hullName(this, dropped.id) : ""), 4000);
  };

  // Throttled hint when the laser glances off obsidian without the drill.
  Game.prototype.noteObsidianHit = function () {
    // Don't cover 04's first words with a toast about the seal.
    if (this.signal?.radio && this.mission && !this.mission.rescued) return;
    if (this._obsHintT != null && this.time - this._obsHintT < 18) return;
    this._obsHintT = this.time;
    if (G.practice) return G.UI.toast("Glass reflects your beam · Turn to aim the bounce", 3000);
    const stored = Eco.augmentLevel(this.state, "plasmaDrill");
    G.UI.toast("Glass reflects the beam · " + (stored ? "Refit your stored drill for free" : "Fit the Plasma Drill at home to cut through"), 3800);
  };

  // Nearest unmined Catalyst vein to a point (cell scan, capped). For the
  // Resonance Scanner augment; refreshed periodically, not every frame.
  Game.prototype.findNearestSpecial = function (x, y) {
    const w = this.world,
      T = G.CFG.world.threshold;
    const gi = Math.round((x + w.radius) / w.cell);
    const gj = Math.round((y + w.radius) / w.cell);
    const RAD = this.mission ? Math.ceil(this.stats.scannerRange / w.cell) : 80;
    let best = null,
      bd = Infinity;
    for (let dj = -RAD; dj <= RAD; dj++) {
      const j = gj + dj;
      if (j < 0 || j > w.NY) continue;
      for (let di = -RAD; di <= RAD; di++) {
        const i = gi + di;
        if (i < 0 || i > w.NX) continue;
        const id = j * w.P + i;
        if (w.special[id] && w.density[id] > T) {
          const d = di * di + dj * dj;
          if (d < bd && (!this.mission || U.dist(x, y, w.worldX(i), w.worldY(j)) <= this.stats.scannerRange)) {
            bd = d;
            best = { x: w.worldX(i), y: w.worldY(j) };
          }
        }
      }
    }
    return best;
  };

  Game.prototype.spawnFactory = function (x, y) {
    const fac = new G.Factory(x, y, (Math.random() * 1e9) >>> 0);
    fac.recompute(this.stats.influence);
    this.world.clearCircle(x, y, 22 * this.stats.sqrtI);
    this.factories.push(fac);
    G.UI.toast(this.mission ? "Factory online · Assign a job in Station" : "Factory deployed.", 3000);
  };

  // (Ascend/prestige was cut — wrong genre fit. The world persists.)

  Game.prototype.resetGame = function () {
    if (!G.Save.clear()) return;
    this.state = Eco.defaultState();
    this.time = 0;
    this._obsHintT = null;
    if (!G.devMode) G.DEV.biome = "default";
    this.startNew();
    this.particles = [];
    this.pickups = [];
    this.cable.active = false;
    this.botIncomeEMA = 0;
    this._botAccum = 0;
    this._lastNearBase = undefined;
    this._tripT = this.tripCount = this.lastTripT = 0;
    this.cam.snap(this.player.x, this.player.y, this.stats.influence, this.iw, this.ih);
    G.UI.close();
    G.UI.updateHUD(this);
    if (!this.mission) G.UI.toast("Progress reset. New core seeded.", 4000);
  };

  // A test flight shares the current seed and purchases, but never writes
  // its equipment, terrain edits, crew jobs or deliveries to either save slot.
  Game.prototype.toggleGodMode = function () {
    if (G.practice || G.devMode) return false;
    if (!G.DEV.godMode) {
      const checkpoint = G.Save.checkpoint(this);
      if (!checkpoint) return false;
      this._beforeTrial = checkpoint;
      G.DEV.godMode = true;
      this.recomputeStats();
      this.player.energy = this.stats.energyMax;
      this.player.brownout = false;
      this.player.drainRate = 0;
    } else {
      if (!this._beforeTrial) return false;
      // Leave current sound, motion and display preferences in place.
      G.DEV.godMode = false;
      try {
        this.loadFrom({ ...this._beforeTrial, dev: undefined });
      } catch {
        // Never let a partial restoration reach the next autosave.
        G.DEV.godMode = true;
        return false;
      }
      this._beforeTrial = null;
      this._lastNearBase = undefined;
      this._botAccum = 0;
      this.compassCatalyst = null;
      this.particles = [];
      this.cable.active = false;
      this.cam?.snap(this.player.x, this.player.y, this.stats.influence, this.iw, this.ih);
    }
    this.player.maxEnergy = this.stats.energyMax;
    this.player.maxCargo = this.stats.cargoCapacity;
    this._saveTimer = 0;
    this.input?.reset();
    return true;
  };

  Game.prototype.toggleDev = function (key) {
    if (key === "godMode") return this.toggleGodMode();
    if (!G.devMode && !Eco.PLAYER_SETTINGS.includes(key)) return;
    G.DEV[key] = !G.DEV[key];
    if (key === "sound") {
      if (G.DEV.sound) G.Audio?.unlock();
      else G.Audio?.suspend();
    }
    G.Save.save(this);
  };

  Game.prototype.setDevValue = function (key, val) {
    if (!G.devMode) return;
    G.DEV[key] = val;
    this.recomputeStats();
    // Debounce the save: dragging a slider fires many input events, and a full
    // save base64-encodes the whole density grid — doing that per event made the
    // sliders janky. Apply the value live; persist shortly after dragging stops.
    clearTimeout(this._devSaveT);
    this._devSaveT = setTimeout(() => G.Save.save(this), 400);
  };

  // Developer slot only. Reroll terrain while keeping equipment.
  Game.prototype.setBiome = function (id) {
    if (!G.devMode || !G.BIOMES || !G.BIOMES[id]) return;
    G.DEV.biome = id;
    this.world = new G.World((Math.random() * 1e9) >>> 0);
    this.genWrecks();
    const bp = this.world.basePos();
    this.base.x = bp.x;
    this.base.y = bp.y;
    this.player.x = bp.x;
    this.player.y = bp.y;
    this.player.vx = this.player.vy = 0;
    this.player._trail.length = 0;
    this.haul = null;
    G.Route?.reset(this);
    this.recomputeStats();
    this.cam.snap(bp.x, bp.y, this.stats.influence, this.iw, this.ih);
    G.Save.save(this);
    G.UI.updateHUD(this);
    if (G.UI.open) G.UI.refresh(this);
    G.UI.toast("Biome: " + id, 2200);
  };

  // Build menu (base) — works anywhere as long as you're within base range.
  Game.prototype.openBuild = function () {
    if (this.player.nearBase) {
      G.UI.openPanel("base", this.base, this);
      if (this.mission || this.firstTrip() === "fit") return;
      G.UI.tab = "structures";
      G.UI.refresh(this);
    } else {
      G.UI.toast("Return to base range to build & upgrade.", 2200);
    }
  };

  Game.prototype.pinSite = function (id) {
    if (!this.mission) return;
    if (id === "rescue" && !this.mission.heard && !this.mission.waiting) return;
    if (id === "search" && !G.Expedition.searchTarget(this)) return;
    this.mission.pin = id;
    G.UI.updateHUD(this);
  };

  // The lesson follows the real bank and hold, including detours, reloads and tows.
  Game.prototype.firstTrip = function () {
    if (!this.world.starter || this.state.levels.laserPower || this.player.brownout ||
        this.mission?.linked || this.mission?.waiting || this.mission?.rescued) return null;
    if (G.DEV.godMode || this.state.minerals + this.player.cargo.m >= CFG.cost.laserPower.minerals) {
      return this.player.nearBase ? "fit" : "home";
    }
    return "mine";
  };

  Game.prototype.starterTarget = function () {
    const w = this.world, seam = w.starter;
    let best = null, distance = Infinity;
    for (const id of seam.cells) {
      if (w.density[id] <= w.cfg.threshold) continue;
      const x = w.worldX(id % w.P), y = w.worldY(Math.floor(id / w.P));
      const d = U.dist2(x, y, seam.x, seam.y);
      if (d < distance) {
        best = { x, y };
        distance = d;
      }
    }
    return best;
  };

  // ---- particles ----
  Game.prototype.spawnSpark = function (x, y) {
    if (this.particles.length > 240) return;
    if (Math.random() > 0.45) return;
    const a = Math.random() * TAU;
    const s = 20 + Math.random() * 40;
    const c = this.world.sites ? G.Regions.ore(this.world, x, y, "crystal") : COL.beam;
    this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.3, max: 0.7, c });
  };
  Game.prototype.spawnDeposit = function (x, y) {
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5);
      this.particles.push({ x, y, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30, life: 0.6, max: 0.6, c: COL.crystal });
    }
  };
  // Ore mote that arcs into a mining bot as it receives minerals.
  Game.prototype.spawnBotCollect = function (x, y, bot) {
    if (this.particles.length > 320) return;
    if (Math.random() > 0.85) return;
    this._mote(x + (Math.random() - 0.5) * 4, y + (Math.random() - 0.5) * 4, bot, 0, 0, G.Regions.ore(this.world, x, y));
  };
  // A depot collecting stray ore uses a single mote. Player hauls have a separate effect.
  Game.prototype.spawnDepositMote = function (sx, sy, tx, ty) {
    if (this.particles.length > 320) return;
    if (Math.random() > 0.55) return;
    this._mote(sx + (Math.random() - 0.5) * 6, sy + (Math.random() - 0.5) * 6, null, tx, ty, COL.charge);
  };
  // Visual only. Never let the particle budget or a reload change a payout.
  Game.prototype.spawnCargoMote = function (x, y, m, c, k) {
    if (this.particles.length > 320) return;
    const col = G.Regions.ore(this.world, x, y, k > 0 ? "catalyst" : c > 0 ? "crystal" : "ore");
    this._intake = this._mote(x + (Math.random() - 0.5) * 5, y + (Math.random() - 0.5) * 5, this.player, 0, 0, col);
  };
  // target: a live entity (homes to target.x/target.y) or null for fixed (tx,ty).
  Game.prototype._mote = function (x0, y0, target, tx, ty, c) {
    const pellet = {
      mote: true,
      x: x0,
      y: y0,
      x0: x0,
      y0: y0,
      target: target,
      tx: tx,
      ty: ty,
      t: 0,
      dur: target === this.player ? 0.18 + Math.random() * 0.12 : 0.55 + Math.random() * 0.4,
      arc: (Math.random() * 2 - 1) * 0.22, // random narrow arc
      c: c,
    };
    this.particles.push(pellet);
    return pellet;
  };
  Game.prototype.updateParticles = function (dt) {
    const p = this.particles;
    const drag = Math.pow(0.92, dt * 60);
    for (let i = p.length - 1; i >= 0; i--) {
      const q = p[i];
      if (q.mote) {
        q.t += dt / q.dur;
        const tx = q.target ? q.target.x : q.tx;
        const ty = q.target ? q.target.y : q.ty;
        const u = q.t < 1 ? q.t : 1;
        const dx = tx - q.x0,
          dy = ty - q.y0;
        const dist = Math.hypot(dx, dy) || 1;
        const cx = (q.x0 + tx) / 2 + (-dy / dist) * q.arc * dist;
        const cy = (q.y0 + ty) / 2 + (dx / dist) * q.arc * dist;
        const o = 1 - u;
        q.x = o * o * q.x0 + 2 * o * u * cx + u * u * tx;
        q.y = o * o * q.y0 + 2 * o * u * cy + u * u * ty;
        if (q.t >= 1 && q.collector) {
          // Reuse the same pellet and colour. Its second leg starts precisely
          // where it met the moving ship. Settlement already happened once.
          q.x0 = q.x = tx;
          q.y0 = q.y = ty;
          q.target = q.collector;
          q.collector = null;
          q.arc = -q.arc * 1.6;
          q.dur = G.DEV.reducedMotion ? .16 : .42 + Math.min(.26, U.dist(tx, ty, q.target.x, q.target.y) / 550);
          q.t = 0;
        } else if (q.t >= 1) p.splice(i, 1);
        continue;
      }
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vx *= drag;
      q.vy *= drag;
      q.life -= dt;
      if (q.life <= 0) p.splice(i, 1);
    }
  };

  // ---- loose ore pickups (overflow when cargo is full) ----
  Game.prototype.addPickup = function (x, y, m, c, k) {
    const mr = CFG.pickup.mergeRange;
    for (const pk of this.pickups) {
      if (U.dist(pk.x, pk.y, x, y) < mr) {
        pk.m += m;
        pk.c += c;
        pk.k += k;
        return;
      }
    }
    if (this.pickups.length >= CFG.pickup.maxCount) {
      let sm = this.pickups[0];
      for (const pk of this.pickups) if (pk.m + pk.c + pk.k < sm.m + sm.c + sm.k) sm = pk;
      sm.m += m;
      sm.c += c;
      sm.k += k;
      return;
    }
    this.pickups.push({ x: x, y: y, m: m, c: c, k: k, cd: 0, ph: Math.random() * TAU });
  };

  Game.prototype.updatePickups = function (dt) {
    const pl = this.player;
    const siphon = !pl.brownout && Eco.ownsAugment(this.state, "siphon");
    const tractor = !pl.brownout && Eco.ownsAugment(this.state, "tractor");
    const range = CFG.pickup.pullRange * this.stats.sqrtI * G.DEV.pickupRange * (tractor ? 2 : 1);
    const r2 = siphon ? (this.mission ? Math.max(range, 420) ** 2 : Infinity) : range * range;
    // Ore Depot (try-it structure): collects loose pickups within a wide radius
    // and banks them directly to state (skips the cargo path).
    const dcfg = CFG.structures && CFG.structures.depot;
    const depots = dcfg && this.structures ? this.structures.filter((s) => s.kind === "depot") : [];
    const dr2 = dcfg ? dcfg.pullRange * this.stats.sqrtI * dcfg.pullRange * this.stats.sqrtI : 0;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      const tot = pk.m + pk.c + pk.k;
      if (tot <= 0.0001) {
        this.pickups.splice(i, 1);
        continue;
      }
      // Depot vacuum: drain a slice of the pickup straight into resources
      if (depots.length) {
        for (const dp of depots) {
          if (U.dist2(pk.x, pk.y, dp.x, dp.y) <= dr2) {
            const take = Math.min(tot, tot * 0.6 * dt + 0.5 * dt);
            const f = take / tot;
            const dm = pk.m * f,
              dc = pk.c * f,
              dk = pk.k * f;
            pk.m -= dm;
            pk.c -= dc;
            pk.k -= dk;
            this.addResources(dm, dc, dk, false);
            this.spawnDepositMote(pk.x, pk.y, dp.x, dp.y);
            break;
          }
        }
      }
      pk.cd -= dt;
      const room = pl.cargoRoom();
      if (room > 0.01 && pk.cd <= 0 && U.dist2(pk.x, pk.y, pl.x, pl.y) <= r2) {
        if (siphon && this.mission && !G.Route.direct(this, pk, 0)) continue;
        const chunk = Math.min(tot, room, this.stats.cargoCapacity * CFG.pickup.chunk);
        const f = chunk / tot;
        const m = pk.m * f,
          c = pk.c * f,
          k = pk.k * f;
        pk.m -= m;
        pk.c -= c;
        pk.k -= k;
        pl.collect(this, pk.x, pk.y, m, c, k);
        pk.cd = 0.12;
      }
    }
  };

  // Settle after movement AND pickups, including the frame a menu is opened.
  Game.prototype.settleCargo = function () {
    const p = this.player, c = p.cargo;
    p.nearBase = p.inBase = U.dist(p.x, p.y, this.base.x, this.base.y) <= this.stats.baseRange;
    const collector = p.nearBase ? this.base : this.structures.find(s => s.kind === "depot" &&
      U.dist(p.x, p.y, s.x, s.y) <= CFG.structures.depot.pullRange * this.stats.sqrtI);
    const arrived = collector && collector !== this._collector;
    this._collector = collector;
    const intake = this._intake;
    this._intake = null;
    const carrying = p.cargoLoad > 0;
    p.cargoLoad = c.m + c.c + c.k;
    if (p.cargoLoad <= 0 || (!collector && !G.DEV.magnet)) return;
    this.addResources(c.m, c.c, c.k, false);
    if (arrived && (carrying || !intake)) {
      this.haul = G.Effects.startHaul(this, c, collector);
    } else if (intake && collector) intake.collector = collector;
    p.cargoLoad = c.m = c.c = c.k = 0;
  };

  // ---- interaction ----
  Game.prototype.buildings = function () {
    if (G.practice) return [];
    const b = [this.base].concat(this.factories);
    if (this.shipyard) b.push(this.shipyard);
    return b;
  };
  Game.prototype.interactRadius = function (b) {
    return b.panel === "base" ? this.stats.baseRange : CFG.interactRange * this.stats.sqrtI;
  };
  Game.prototype.wreckExposed = function (wr) {
    return !wr.salvaged && this.world.densityAt(wr.x, wr.y) <= this.world.cfg.threshold;
  };
  function towConflict(mission) {
    if (mission?.towedHull) return "One tow at a time. Deliver the charger to BASE first.";
    if (mission?.linked) return "Tow line in use. Bring 04 home first.";
    return null;
  }
  Game.prototype._wreckInReach = function (wr, x, y) {
    return U.dist(x, y, wr.x, wr.y) <= CFG.wreck.salvageRange * this.stats.sqrtI &&
      this.wreckExposed(wr) && !this.world.obsidianBetween(x, y, wr.x, wr.y);
  };
  Game.prototype.canSalvage = function (wr, x, y) {
    return !towConflict(this.mission) && this._wreckInReach(wr, x, y);
  };
  Game.prototype._nearestBuilding = function (x, y) {
    if (this.mission) return U.dist(x, y, this.base.x, this.base.y) <= this.stats.baseRange ? this.base : null;
    let best = null,
      bd = Infinity;
    for (const b of this.buildings()) {
      const d = U.dist(x, y, b.x, b.y);
      if (d <= this.interactRadius(b) && d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  };
  Game.prototype._nearestWreck = function (x, y) {
    // Keep prompts and targeting brackets off wrecks we can't hook.
    if (towConflict(this.mission)) return null;
    return this._nearestReachableWreck(x, y);
  };
  Game.prototype._nearestReachableWreck = function (x, y) {
    const rng = CFG.wreck.salvageRange * this.stats.sqrtI;
    let best = null,
      bd = rng;
    for (const wr of this.wrecks) {
      if (!this._wreckInReach(wr, x, y)) continue;
      const d = U.dist(x, y, wr.x, wr.y);
      if (d <= bd) {
        bd = d;
        best = wr;
      }
    }
    return best;
  };

  // Tow is offered while browned out with no recharge source in reach.
  Game.prototype.towAvailable = function () {
    return this.player.brownout && !this.player.nearBase && !this.player.rechargeSource;
  };

  Game.prototype.handleInput = function () {
    if (this.input.consumeInteract()) {
      const wr = this._nearestReachableWreck(this.player.x, this.player.y);
      const busy = towConflict(this.mission);
      const near = this._nearestBuilding(this.player.x, this.player.y);
      if (wr && !busy) this.salvageWreck(wr);
      else if (near) {
        if (G.UI.open && G.UI.building === near) G.UI.close();
        else G.UI.openPanel(near.panel, near, this);
      } else if (this.towAvailable()) {
        G.UI.openPanel("tow", null, this);
        return;
      } else if (wr) {
        G.UI.toast(busy, 3000);
      } else if (!G.practice) {
        G.UI.toast("Move within range of a structure to access its controls.", 2200);
      }
    }
    const taps = this.input.consumeTaps();
    const PANEL_NAME = { base: "base", factory: "factory", shipyard: "shipyard" };
    for (const tap of taps) {
      const ix = (tap.x / this.cssW) * this.iw;
      const iy = (tap.y / this.cssH) * this.ih;
      // Show the loss before committing. A steering gesture can never accept.
      if (this.towAvailable()) {
        const ps = this.cam.worldToScreen(this.player.x, this.player.y, this.iw, this.ih);
        if (U.dist(ix, iy, ps.x, ps.y) < 20) {
          G.UI.openPanel("tow", null, this);
          return;
        }
      }
      // tap an exposed wreck to salvage
      let wreck = null;
      for (const wr of this.wrecks) {
        if (!this.wreckExposed(wr)) continue;
        const sp = this.cam.worldToScreen(wr.x, wr.y, this.iw, this.ih);
        if (U.dist(ix, iy, sp.x, sp.y) < 16) {
          wreck = wr;
          break;
        }
      }
      if (wreck) {
        const busy = towConflict(this.mission);
        if (busy) G.UI.toast(busy, 3000);
        else if (this._wreckInReach(wreck, this.player.x, this.player.y)) this.salvageWreck(wreck);
        else G.UI.toast("Move closer with a clear path to the wreck.", 2200);
        continue;
      }
      let hit = null;
      for (const b of this.buildings()) {
        const sp = this.cam.worldToScreen(b.x, b.y, this.iw, this.ih);
        const hitRadius = b === this.base && this.mission ? 35 : b.r;
        const rPix = Math.max(hitRadius * this.cam.scale, 10) + 12;
        if (U.dist(ix, iy, sp.x, sp.y) < rPix) {
          hit = b;
          break;
        }
      }
      if (hit) {
        if (this.mission && !this.player.nearBase) {
          G.UI.toast("Enter the home ring to open the dock.", 2200);
          continue;
        }
        if (U.dist(this.player.x, this.player.y, hit.x, hit.y) <= this.interactRadius(hit)) {
          G.UI.openPanel(hit.panel, hit, this);
        } else {
          G.UI.toast("Move closer to the " + (PANEL_NAME[hit.panel] || "structure") + " to access controls.", 2200);
        }
      }
    }
  };

  Game.prototype.pulseMult = function () {
    return G.DEV.corePulse && this._pulseActive > 0 ? 2 : 1;
  };

  // ---- main update ----
  Game.prototype.simulate = function (dt, frozen) {
    this.time += dt;
    if (frozen && this.signal) this.signal.at += dt;
    // core pulse events (dev): periodic ×2 yield windows
    if (G.DEV.corePulse) {
      if (this._pulseActive > 0) {
        this._pulseActive -= dt;
      } else {
        this._pulseT -= dt;
        if (this._pulseT <= 0) {
          this._pulseActive = 8;
          this._pulseT = 30;
          G.UI.toast("CORE PULSE — yield ×2 for 8s", 3000);
        }
      }
    } else {
      this._pulseActive = 0;
    }
    this.base.update(dt);
    if (!frozen) for (const f of this.factories) {
      if (this.mission && G.Jobs) G.Jobs.update(this, f, dt);
      else f.update(dt, this);
    }
    if (this.structures) for (const st of this.structures) st.update(dt);
    if (!frozen) {
      this.player.update(dt, this.input, this.stats, this.world, this);
      this.updatePickups(dt);
      if (this.mission) {
        G.Salvage.update(this);
        G.Expedition.update(this, dt);
        G.Chart?.record(this);
      }
    } else if (this.player.nearBase) {
      this.player.energy = Math.min(this.stats.energyMax, this.player.energy + this.stats.recharge * G.DEV.recharge * dt);
    }
    this.settleCargo();
    if (!frozen) {
      G.Route?.record(this);
      if (this.mission) G.Jobs?.record(this);
    }
    G.Audio?.update(dt, this, frozen);
    G.Effects.updateHaul(this, dt);
    this.updateParticles(dt);

    // recharge cable -> attaches to whichever source is recharging us
    const src = this.player.rechargeSource;
    if (src) {
      if (!this.cable.active) this.cable.reset(src.x, src.y, this.player.x, this.player.y);
      this.cable.update(src.x, src.y, this.player.x, this.player.y, Math.min(dt, 0.05));
    } else {
      this.cable.active = false;
    }

    const vx = frozen ? 0 : this.player.vx,
      vy = frozen ? 0 : this.player.vy;
    this.cam.update(dt, this.player.x, this.player.y, vx, vy, this.stats.influence, this.iw, this.ih);

    const goal = this.firstTrip();
    this._hudTimer += dt;
    if (this._lastNearBase !== this.player.nearBase || this._lastGoal !== goal || this._lastMode !== this.input.mode ||
        this._hudTimer >= (this.haul ? 1 / 30 : frozen ? 0.5 : 0.12)) {
      this._hudTimer = 0;
      this._lastMode = this.input.mode;
      this._lastGoal = goal;
      this._lastNearBase = this.player.nearBase;
      G.UI.setBuildEnabled(this.player.nearBase && !G.practice);
      G.UI.updateHUD(this);
      if (this.mission) G.Avionics?.update?.(this);
    }
    // Trip clock (for tuning the expedition rhythm): time spent away from base
    // per round trip. Surfaced in the dev FPS readout.
    if (!frozen) {
      if (!this.player.nearBase) {
        this._tripT = (this._tripT || 0) + dt;
      } else {
        if (this._tripT > 0) {
          this.lastTripT = this._tripT;
          this.tripCount = (this.tripCount || 0) + 1;
        }
        this._tripT = 0;
      }
    }

    this._secTimer += dt;
    if (this._secTimer >= 1) {
      this.botIncomeEMA = U.lerp(this.botIncomeEMA, this._botAccum / this._secTimer, 0.4);
      this._botAccum = 0;
      this._secTimer = 0;
      this.compassCatalyst = Eco.ownsAugment(this.state, "resonance") ? this.findNearestSpecial(this.player.x, this.player.y) : null;
    }
    this._saveTimer += dt;
    if (this._saveTimer >= CFG.save.interval) {
      this._saveTimer = 0;
      G.Save.save(this);
    }

    if (!frozen) {
      const wr = this._nearestWreck(this.player.x, this.player.y);
      const near = this._nearestBuilding(this.player.x, this.player.y);
      const action = this.input.mode === "keyboard" ? "E · " : this.input.mode === "touch" ? "Tap " : "Click ";
      const object = wr ? "wreck to salvage" : near ? near.panel === "base" ? "BASE" : near.panel === "factory" ? "Factory" : "Shipyard" :
        this.towAvailable() ? "ship to review tow" : null;
      const keyLabel = wr ? "Salvage wreck" : near ? "Open " + object : "Review tow cost";
      G.UI.setPrompt(object ? action + (this.input.mode === "keyboard" ? keyLabel : object) : null);
    } else {
      G.UI.setPrompt(null);
    }
  };

  // ---- rendering ----
  Game.prototype.resize = function () {
    const cssW = this.canvas.clientWidth || window.innerWidth;
    const cssH = this.canvas.clientHeight || window.innerHeight;
    this.cssW = cssW;
    this.cssH = cssH;
    // Internal resolution scales with the screen (consistent pixel size), then
    // CSS upscales the canvas (pixelated). Bigger screens = crisper + more world.
    const r = CFG.render;
    this.iw = Math.max(1, U.clamp(Math.round(cssW / r.pixelCss), r.minInternalW, r.maxInternalW));
    this.ih = Math.max(1, Math.round(this.iw * (cssH / cssW)));
    this.canvas.width = this.iw;
    this.canvas.height = this.ih;
  };

  Game.prototype.render = function () {
    const ctx = this.ctx,
      iw = this.iw,
      ih = this.ih;
    const inv = G.DEV.invertTerrain;
    const light = this.world.sites ? G.Regions.light(this.world, this.cam.x, this.cam.y) : null;
    ctx.fillStyle = inv ? COL.bgCenterAlt : light?.air || COL.bgCenter;
    ctx.fillRect(0, 0, iw, ih);

    // screen shake (dev): jitter the world layers while mining
    let shx = 0,
      shy = 0;
    if (G.DEV.screenShake && !G.DEV.reducedMotion && this.player.beam.active) {
      shx = (Math.random() * 2 - 1) * 1.6;
      shy = (Math.random() * 2 - 1) * 1.6;
    }
    // vein scanner reveal: everyone has a weak built-in scope; the augment widens
    // it (dev force = full range). Powers down during a brownout (go blind).
    let scan = null;
    if (G.DEV.veinScanner) {
      scan = { px: this.player.x, py: this.player.y, range: Infinity };
    } else if (!this.player.brownout && this.stats.scannerRange > 0) {
      scan = { px: this.player.x, py: this.player.y, range: this.stats.scannerRange };
    }

    ctx.save();
    ctx.translate(shx, shy);
    // Scanner Array (try-it structure): each one adds a passive reveal around it.
    const sa = CFG.structures && CFG.structures.scannerArray;
    if (sa && this.structures && this.structures.length) {
      const extras = [];
      const r = sa.range * this.stats.sqrtI;
      for (const st of this.structures) {
        if (st.kind === "scannerArray") extras.push({ px: st.x, py: st.y, range: r });
      }
      this.world._extraScans = extras.length ? extras : null;
    } else {
      this.world._extraScans = null;
    }
    // The solid rock itself occludes the distant lights.
    if (G.DEV.parallaxStars) this.drawParallax(ctx, iw, ih);
    this.world.render(ctx, this.cam, iw, ih, this.time, scan, false, light);
    this.drawWrecks(ctx, iw, ih);
    if (this.mission) G.Salvage.draw(this, ctx, iw, ih);
    this.drawPickups(ctx, iw, ih);
    if (G.DEV.grid) this.drawGrid(ctx, iw, ih, light); // over terrain, under the ship
    if (light) G.Regions.rim(this.world, ctx, this.cam, iw, ih);
    this.drawPulse(ctx, iw, ih);
    this.drawEntities(ctx, iw, ih);
    if (this.mission) G.Expedition.drawSites(this, ctx);
    this.drawParticles(ctx, iw, ih);
    if (G.DEV.fog) this.world.drawFog(ctx, this.cam, iw, ih, this.player, this.stats.scannerRange);
    if (G.DEV.vignette) this.drawPeriphery(ctx, iw, ih);
    if (this.firstTrip() === "mine") this.drawStarter(ctx, iw, ih);
    this.drawCable(ctx, iw, ih);
    G.Effects.drawHaul(ctx, this);
    this.drawBeam(ctx, iw, ih);
    this.drawShip(ctx, iw, ih);
    if (this.mission) G.Expedition.drawBearings(this, ctx);
    if (this.mission) G.Avionics?.draw(this, ctx, iw, ih);
    ctx.restore();

    // depth haze (dev): world-anchored radial darkening toward the planet's
    // heart — the deeper you dig (inward), the darker it gets.
    if (G.DEV.depthHaze) {
      const cc = this.cam.worldToScreen(0, 0, iw, ih);
      const rad = Math.max(8, this.world.radius * this.cam.scale);
      const grd = ctx.createRadialGradient(cc.x, cc.y, 0, cc.x, cc.y, rad);
      grd.addColorStop(0, "rgba(0,0,0,0.92)");
      grd.addColorStop(0.45, "rgba(0,0,0,0.4)");
      grd.addColorStop(0.85, "rgba(0,0,0,0)");
      ctx.save();
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, iw, ih);
      ctx.restore();
    }

    // floodlight augment: warm pool of light around the ship, ramping in as you
    // descend toward the heart (so the dark depths stay readable). Drawn after
    // the haze so it lights back through it. Goes dark during a brownout.
    if (this.stats.flashlight && !this.player.brownout) {
      const t = this.player._flashLit; // ramps in with distance from core (see Player.update)
      if (t > 0.01) {
        const sp = this.cam.worldToScreen(this.player.x, this.player.y, iw, ih);
        const rad = Math.max(24, this.stats.flashRange * this.cam.scale);
        const grd = ctx.createRadialGradient(sp.x, sp.y, rad * 0.05, sp.x, sp.y, rad);
        grd.addColorStop(0, "rgba(255,214,150," + (0.4 * t).toFixed(3) + ")");
        grd.addColorStop(0.5, "rgba(255,184,112," + (0.18 * t).toFixed(3) + ")");
        grd.addColorStop(1, "rgba(255,170,100,0)");
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, iw, ih);
        ctx.restore();
      }
    }

    this.drawOverlay(ctx, iw, ih);
  };

  // Keep a single survey mark visible before the short-range scanner reaches it.
  Game.prototype.drawStarter = function (ctx, iw, ih) {
    const target = this.starterTarget();
    if (!target) return;
    const at = this.cam.worldToScreen(target.x, target.y, iw, ih);
    const x = U.clamp(at.x, 14, iw - 14), y = U.clamp(at.y, 32, ih - 40);
    const pulse = G.DEV.reducedMotion ? 0 : Math.sin(this.time * 3);
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.strokeStyle = COL.crystal;
    ctx.fillStyle = COL.mineralDot;
    ctx.shadowBlur = gb(4);
    ctx.shadowColor = COL.bright;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-9, -3);
    ctx.lineTo(-9, 3);
    ctx.lineTo(-6, 3);
    ctx.moveTo(9, -3);
    ctx.lineTo(9, 3);
    ctx.lineTo(6, 3);
    ctx.stroke();
    ctx.beginPath();
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-2.5, -2.5, 5, 5);
    ctx.rotate(-Math.PI / 4);
    if (x !== at.x || y !== at.y) ctx.rotate(Math.atan2(at.y - y, at.x - x) - Math.PI / 2);
    const dy = -8 + pulse;
    ctx.moveTo(-4, dy - 3);
    ctx.lineTo(0, dy);
    ctx.lineTo(4, dy - 3);
    ctx.stroke();
    ctx.restore();
  };

  // Buried wrecks: a faint hint when buried, a clear ship + ring when dug free.
  Game.prototype.drawWrecks = function (ctx, iw, ih) {
    const cam = this.cam;
    for (const wr of this.wrecks) {
      if (wr.salvaged) continue;
      const sp = cam.worldToScreen(wr.x, wr.y, iw, ih);
      if (sp.x < -10 || sp.y < -10 || sp.x > iw + 10 || sp.y > ih + 10) continue;
      const exposed = this.world.densityAt(wr.x, wr.y) <= this.world.cfg.threshold;
      if (!exposed && this.mission && U.dist(this.player.x, this.player.y, wr.x, wr.y) >
          CFG.wreck.beaconRange * this.stats.sqrtI) continue;
      ctx.save();
      if (!exposed) {
        // buried hint dot — barely visible unless you're close
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = COL.crystal;
        ctx.fillRect((sp.x | 0) - 1, sp.y | 0, 3, 1);
        ctx.fillRect(sp.x | 0, (sp.y | 0) - 1, 1, 3);
        // short-range beacon pulse: an expanding ring that signals a buried
        // wreck nearby. Fades with distance so it gives a heading without
        // giving the exact position away.
        const dp = U.dist(this.player.x, this.player.y, wr.x, wr.y);
        const bRange = CFG.wreck.beaconRange * this.stats.sqrtI;
        if (dp <= bRange && this.radio?.source !== wr && !G.DEV.reducedMotion) {
          const period = CFG.wreck.beaconPeriod;
          // each wreck pulses on its own phase so multiple don't sync
          const phase = this.time / period + wr.x * 0.013 + wr.y * 0.029;
          const t = phase - Math.floor(phase); // always [0, 1), including negative coordinates
          const ringR = t * bRange * cam.scale;
          const prox = 1 - dp / bRange; // closer = brighter
          ctx.globalAlpha = (1 - t) * 0.65 * prox;
          ctx.strokeStyle = COL.crystal;
          ctx.lineWidth = 1;
          ctx.shadowColor = COL.crystal;
          ctx.shadowBlur = gb(4);
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, ringR, 0, TAU);
          ctx.stroke();
        }
      } else {
        const r = Math.max(this.stats.playerRadius * cam.scale * 1.1, 4);
        const pulse = 0.6 + 0.4 * Math.sin(this.time * 4);
        ctx.strokeStyle = COL.crystal;
        ctx.globalAlpha = pulse;
        ctx.lineWidth = 1;
        ctx.shadowColor = COL.crystal;
        ctx.shadowBlur = gb(3);
        // broken-hull glyph: a hexagon-ish ship with a gap
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0.5, Math.PI * 2 - 0.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(sp.x - r * 0.7, sp.y - r * 0.2);
        ctx.lineTo(sp.x + r * 0.7, sp.y - r * 0.2);
        ctx.stroke();
        // interaction ring when the player is in salvage range
        if (this.canSalvage(wr, this.player.x, this.player.y)) {
          ctx.globalAlpha = 0.5;
          ctx.setLineDash([2, 3]);
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, r * 1.8, 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      ctx.restore();
    }
  };

  // Hash absolute tiles on each plane. Wrapping a screen-sized pattern would
  // replace every star at once when the camera crossed a tile boundary.
  const starPlanes = [
    { pitch: 45, depth: 0.34, salt: 71, size: 1, color: COL.crystal },
    { pitch: 65, depth: 0.59, salt: 97, size: 1.35, color: COL.bright },
  ];
  Game.prototype.drawParallax = function (ctx, iw, ih) {
    if (G.DEV.reducedMotion) return;
    const cam = this.cam, scale = cam.scale;
    const density = 0.65 * Math.min(1, scale * scale);
    ctx.save();
    for (const plane of starPlanes) {
      const seed = this.world.seed + plane.salt, tile = plane.pitch * scale;
      const ox = iw / 2 - cam.x * plane.depth * scale;
      const oy = ih / 2 - cam.y * plane.depth * scale;
      const x0 = Math.floor((-2 - ox) / tile), y0 = Math.floor((-2 - oy) / tile);
      const x1 = Math.floor((iw + 2 - ox) / tile), y1 = Math.floor((ih + 2 - oy) / tile);
      ctx.fillStyle = plane.color;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const h = U.hash2(x, y, seed) / density;
          if (h >= 1) continue;
          // Subpixel movement and a gradual fade avoid stepping as the camera
          // eases to a stop or the pilot fits equipment that changes zoom.
          const sx = ox + (x + U.hash2(x, y, seed + 1)) * tile;
          const sy = oy + (y + U.hash2(x, y, seed + 2)) * tile;
          ctx.globalAlpha = 0.54 * (1 - h * h);
          ctx.fillRect(sx - plane.size / 2, sy - plane.size / 2, plane.size, plane.size);
        }
      }
    }
    ctx.restore();
  };

  // Lens dispersion. Blue stays registered to the rock while green and
  // red spread outwards. Complementary masks keep flat colours unchanged.
  // Work in normalized coordinates so portrait and landscape match.
  Game.prototype.drawPeriphery = function (ctx, w, h) {
    let lens = this._lens;
    if (!lens || lens.w !== w || lens.h !== h) {
      const mask = (d, channel) => {
        const g = d.createRadialGradient(0, 0, .64, 0, 0, 1.34);
        for (const [t, value] of [[0, 0], [.3, 22], [.65, 153], [1, 255]]) {
          g.addColorStop(t, channel === "r" ? "rgb(" + value + ",0,0)" :
            channel === "g" ? "rgb(0," + value + ",0)" :
              "rgb(" + (255 - value) + "," + (255 - value) + ",255)");
        }
        return g;
      };
      const split = (channel, shift) => {
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const d = canvas.getContext("2d", { alpha: false });
        d.setTransform(w / 2, 0, 0, h / 2, w / 2, h / 2);
        d.fillStyle = mask(d, channel);
        return { d, x: 1 + shift / w, y: 1 + shift / h };
      };
      const spread = Math.min(8, Math.min(w, h) * .022);
      lens = this._lens = { w, h, keep: mask(ctx), layers: [split("r", spread * 2), split("g", spread)] };
    }
    // Take both samples before changing the original. No pixel readback,
    // downsampling or blur. Draw the pilot, cutter and instruments afterwards.
    for (const { d, x, y } of lens.layers) {
      d.globalCompositeOperation = "copy";
      d.drawImage(ctx.canvas, -x, -y, 2 * x, 2 * y);
      d.globalCompositeOperation = "multiply";
      d.fillRect(-1, -1, 2, 2);
    }
    ctx.save();
    ctx.setTransform(w / 2, 0, 0, h / 2, w / 2, h / 2);
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = lens.keep;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.globalCompositeOperation = "lighter";
    for (const { d } of lens.layers) ctx.drawImage(d.canvas, -1, -1, 2, 2);
    ctx.restore();
  };

  // Core-pulse shockwave ring (dev), expanding from base at pulse start.
  Game.prototype.drawPulse = function (ctx, iw, ih) {
    if (!G.DEV.corePulse || this._pulseActive <= 5.5) return;
    const elapsed = 8 - this._pulseActive; // 0..2.5
    const bp = this.cam.worldToScreen(this.base.x, this.base.y, iw, ih);
    ctx.save();
    ctx.strokeStyle = COL.bright;
    ctx.globalAlpha = Math.max(0, 1 - elapsed / 2.5) * 0.8;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = COL.bright;
    ctx.shadowBlur = gb(4);
    ctx.beginPath();
    ctx.arc(bp.x, bp.y, elapsed * 220 * this.stats.sqrtI * this.cam.scale, 0, TAU);
    ctx.stroke();
    ctx.restore();
  };

  // Fixed grid anchored in world space (the ship flies over it). Spacing
  // adapts in powers of two so on-screen density stays sensible at any zoom.
  Game.prototype.drawGrid = function (ctx, iw, ih, light) {
    const gr = CFG.render.grid;
    const cam = this.cam;
    let ws = gr.world;
    let ss = ws * cam.scale;
    while (ss < 28) {
      ws *= 2;
      ss = ws * cam.scale;
    }
    while (ss > 110) {
      ws /= 2;
      ss = ws * cam.scale;
    }
    const tl = cam.screenToWorld(0, 0, iw, ih);
    const br = cam.screenToWorld(iw, ih, iw, ih);
    const minWX = Math.min(tl.x, br.x),
      maxWX = Math.max(tl.x, br.x);
    const minWY = Math.min(tl.y, br.y),
      maxWY = Math.max(tl.y, br.y);
    const hw = iw / 2,
      hh = ih / 2;
    ctx.save();
    ctx.globalAlpha = light ? gr.alpha * .72 : gr.alpha;
    ctx.strokeStyle = light?.glow || COL.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let wx = Math.ceil(minWX / ws) * ws; wx <= maxWX; wx += ws) {
      const sx = Math.round(hw + (wx - cam.x) * cam.scale) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, ih);
    }
    for (let wy = Math.ceil(minWY / ws) * ws; wy <= maxWY; wy += ws) {
      const sy = Math.round(hh + (wy - cam.y) * cam.scale) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(iw, sy);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  };

  Game.prototype.drawPickups = function (ctx, iw, ih) {
    const cam = this.cam;
    for (const pk of this.pickups) {
      const sp = cam.worldToScreen(pk.x, pk.y, iw, ih);
      if (sp.x < -8 || sp.y < -8 || sp.x > iw + 8 || sp.y > ih + 8) continue;
      const tot = pk.m + pk.c + pk.k;
      const col = G.Regions.ore(this.world, pk.x, pk.y, pk.k > 0.01 ? "catalyst" : pk.c > 0.01 ? "crystal" : "ore");
      const bob = Math.sin(this.time * 3 + pk.ph) * 1.3;
      const sz = U.clamp(1 + Math.sqrt(tot) * 0.5, 1.5, 4);
      const x = sp.x,
        y = sp.y + bob;
      ctx.save();
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(this.time * 4 + pk.ph);
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = gb(3);
      // small diamond so it reads as loose ore
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.moveTo(0, -sz);
      ctx.lineTo(sz, 0);
      ctx.lineTo(0, sz);
      ctx.lineTo(-sz, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };

  Game.prototype.drawEntities = function (ctx, iw, ih) {
    const cam = this.cam;
    const bp = cam.worldToScreen(this.base.x, this.base.y, iw, ih);

    // base range field
    const rr = this.stats.baseRange * cam.scale;
    if (rr > 6 && rr < Math.max(iw, ih) * 1.5) {
      ctx.save();
      ctx.strokeStyle = COL.dim;
      ctx.globalAlpha = 0.5;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, rr, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    const assembleT = G.DEV.instantBots ? 0.15 : CFG.bot.assembleTime;
    for (const f of this.factories) {
      const sp = cam.worldToScreen(f.x, f.y, iw, ih);
      const producing = f.bots.length < Math.floor(f.botStats.botBay);
      const prog = producing ? U.clamp(f.assemble / assembleT, 0, 1) : 0;
      this.drawFactory(ctx, sp.x, sp.y, Math.max(f.r * cam.scale, 6), f.spin, prog);
      for (const b of f.bots) this.drawBot(ctx, b, iw, ih);
    }

    if (this.shipyard) {
      const sp = cam.worldToScreen(this.shipyard.x, this.shipyard.y, iw, ih);
      this.drawShipyard(ctx, sp.x, sp.y, Math.max(this.shipyard.r * cam.scale, 7), this.shipyard.spin);
    }
    // try-it structures
    if (this.structures && this.structures.length) {
      for (const st of this.structures) {
        const sp = cam.worldToScreen(st.x, st.y, iw, ih);
        this.drawStructure(ctx, st, sp.x, sp.y, Math.max(st.r * cam.scale, 6), iw, ih);
      }
    }

    if (this.mission) G.Expedition.drawStation(this, ctx, bp);
    else this.drawBase(ctx, bp.x, bp.y, Math.max(this.base.r * cam.scale, 9));
  };

  Game.prototype.drawShipyard = function (ctx, x, y, r, spin) {
    ctx.save();
    ctx.strokeStyle = COL.crystal;
    ctx.lineWidth = 1;
    if (CFG.render.glow) {
      ctx.shadowColor = COL.crystal;
      ctx.shadowBlur = gb(3);
    }
    ctx.translate(x, y);
    ctx.rotate(spin);
    // a docking-bay diamond with bracket arms
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.rotate(-spin);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i / 4) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1);
      ctx.lineTo(Math.cos(a) * r * 1.5, Math.sin(a) * r * 1.5);
      ctx.stroke();
    }
    ctx.fillStyle = COL.crystal;
    ctx.fillRect(-1.5, -1.5, 3, 3);
    ctx.restore();
  };

  // Try-it structures (beacon / refinery / depot / scanner). Each gets a small
  // distinct glyph + a faint range ring so its effect area reads visually.
  Game.prototype.drawStructure = function (ctx, st, x, y, r, iw, ih) {
    const sa = CFG.structures;
    let color = COL.bright,
      ringR = 0;
    if (st.kind === "beaconTower") {
      color = COL.charge;
      ringR = sa.beaconTower.range * this.stats.sqrtI * this.cam.scale;
    } else if (st.kind === "refinery") {
      color = COL.mineralDot;
      ringR = sa.refinery.range * this.stats.sqrtI * this.cam.scale;
    } else if (st.kind === "depot") {
      color = COL.bright;
      ringR = sa.depot.pullRange * this.stats.sqrtI * this.cam.scale;
    } else if (st.kind === "scannerArray") {
      color = COL.crystalDot;
      ringR = sa.scannerArray.range * this.stats.sqrtI * this.cam.scale;
    }
    // faint dashed range ring
    if (ringR > 6 && ringR < Math.max(iw, ih) * 1.5) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.18;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      ctx.arc(x, y, ringR, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(st.spin);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    if (CFG.render.glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = gb(3);
    }
    if (st.kind === "beaconTower") {
      // tall antenna + pulsing top
      ctx.beginPath();
      ctx.moveTo(0, r);
      ctx.lineTo(0, -r);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, r);
      ctx.lineTo(r * 0.6, r);
      ctx.stroke();
      const pulse = 0.5 + 0.5 * Math.sin(st._t * 4);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.4 + 0.6 * pulse;
      ctx.beginPath();
      ctx.arc(0, -r, Math.max(1.5, r * 0.34), 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (st.kind === "refinery") {
      // smelter: trapezoid with a glowing core dot
      ctx.beginPath();
      ctx.moveTo(-r, r);
      ctx.lineTo(r, r);
      ctx.lineTo(r * 0.7, -r);
      ctx.lineTo(-r * 0.7, -r);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1.5, r * 0.3), 0, TAU);
      ctx.fill();
    } else if (st.kind === "depot") {
      // funnel: chevron pointing in, with a small pellet stack
      ctx.beginPath();
      ctx.moveTo(-r, -r);
      ctx.lineTo(0, r * 0.3);
      ctx.lineTo(r, -r);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fillRect(-1, r * 0.3, 2, r * 0.6);
      ctx.fillRect(-r * 0.5, r * 0.9, r, 1);
    } else if (st.kind === "scannerArray") {
      // dish with rotating sweep line
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
      const sa2 = sa.scannerArray;
      const sweep = (st._t * (2 * Math.PI / sa2.period)) % (2 * Math.PI);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(sweep) * r, Math.sin(sweep) * r);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1.5, r * 0.22), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  };

  Game.prototype.drawCable = function (ctx, iw, ih) {
    if (!this.cable.active) return;
    const cam = this.cam;
    const segs = this.cable.segs;
    const pts = this._cablePts || (this._cablePts = []);
    for (let i = 0; i < segs; i++) {
      const p = this.cable.pts[i];
      const s = cam.worldToScreen(p.x, p.y, iw, ih);
      if (!pts[i]) pts[i] = { x: 0, y: 0 };
      pts[i].x = s.x;
      pts[i].y = s.y;
    }
    ctx.save();
    ctx.strokeStyle = COL.cable;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.7;
    if (CFG.render.glow) {
      ctx.shadowColor = COL.bright;
      ctx.shadowBlur = gb(2);
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < segs; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();

    // charge pulses flowing source -> ship while actually recharging
    if (this.player.rechargeSource && this.player.energy < this.player.maxEnergy - 0.5) {
      const segLen = this._cableLen || (this._cableLen = []);
      let total = 0;
      for (let i = 0; i < segs - 1; i++) {
        const dx = pts[i + 1].x - pts[i].x,
          dy = pts[i + 1].y - pts[i].y;
        segLen[i] = Math.hypot(dx, dy);
        total += segLen[i];
      }
      const spacing = 9;
      const phase = (this.time * 26) % spacing;
      ctx.fillStyle = COL.charge;
      ctx.shadowColor = COL.charge;
      ctx.shadowBlur = gb(3);
      for (let off = phase; off < total; off += spacing) {
        let dleft = off,
          k = 0;
        while (k < segs - 1 && dleft > segLen[k]) {
          dleft -= segLen[k];
          k++;
        }
        if (k >= segs - 1) break;
        const t = segLen[k] > 0 ? dleft / segLen[k] : 0;
        const x = pts[k].x + (pts[k + 1].x - pts[k].x) * t;
        const y = pts[k].y + (pts[k + 1].y - pts[k].y) * t;
        ctx.fillRect(x | 0, y | 0, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.restore();
  };

  Game.prototype.drawBeam = function (ctx, iw, ih) {
    const beams = this.player.beams;
    if (!beams || !beams.length) return;
    const cam = this.cam;
    const thick = Eco.ownsAugment(this.state, "laserStrength");
    const pr = (this.state.levels.laserPower ? 3 : 2) + (G.DEV.reducedMotion ? 0 : Math.abs(Math.sin(this.time * 30)) * 0.8);
    ctx.save();
    for (const beam of beams) {
      const a = cam.worldToScreen(beam.x1, beam.y1, iw, ih);
      const c = cam.worldToScreen(beam.x2, beam.y2, iw, ih);
      ctx.lineWidth = thick ? (beam.reflected ? 2 : 3) : 1;
      ctx.shadowColor = beam.reflected ? COL.obsidian : COL.beam;
      ctx.shadowBlur = gb(thick || beam.reflected ? 5 : 3);
      if (beam.reflected && !beam.hit) {
        const fade = ctx.createLinearGradient(a.x, a.y, c.x, c.y);
        fade.addColorStop(0, "#eadbff");
        fade.addColorStop(1, "#bc91ff00");
        ctx.strokeStyle = fade;
      } else {
        ctx.strokeStyle = beam.reflected ? "#eadbff" : COL.beam;
      }
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();
    }
    for (const beam of beams) {
      if (!beam.hit) continue;
      const c = cam.worldToScreen(beam.x2, beam.y2, iw, ih);
      ctx.shadowColor = beam.glass || beam.reflected ? COL.obsidian : COL.beam;
      ctx.fillStyle = beam.glass ? COL.obsidian : COL.player;
      ctx.beginPath();
      ctx.arc(c.x, c.y, pr, 0, TAU);
      ctx.fill();
      if (beam.bounce) {
        ctx.fillStyle = "#fff6ff";
        ctx.beginPath();
        ctx.moveTo(c.x, c.y - pr * 2.2);
        ctx.lineTo(c.x + pr * 0.6, c.y);
        ctx.lineTo(c.x, c.y + pr * 2.2);
        ctx.lineTo(c.x - pr * 0.6, c.y);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  Game.prototype.drawShip = function (ctx, iw, ih) {
    const p = this.player;
    const cam = this.cam;
    const sp = cam.worldToScreen(p.x, p.y, iw, ih);
    const r = Math.max(this.stats.playerRadius * cam.scale, 3.5);
    G.Effects.drawWake(ctx, this);

    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(p.angle);
    ctx.strokeStyle = COL.player;
    ctx.fillStyle = COL.bg;
    ctx.lineWidth = 1;
    if (CFG.render.glow) {
      ctx.shadowColor = COL.player;
      ctx.shadowBlur = gb(3);
    }
    ctx.beginPath();
    ctx.moveTo(r * 1.4, 0);
    ctx.lineTo(-r, r * 0.85);
    ctx.lineTo(-r * 0.5, 0);
    ctx.lineTo(-r, -r * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!G.DEV.shipTrail && p.thrusting > 0.05 && p.energy > 0) {
      ctx.strokeStyle = COL.bright;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, 0);
      ctx.lineTo(-r - r * 1.3 * p.thrusting * (0.7 + Math.random() * 0.6), 0);
      ctx.stroke();
    }
    // equipped laser-mod emitters, shown on the hull (owned or dev-forced)
    if (!p.brownout) {
      const eTwin = Eco.ownsAugment(this.state, "twinBeams") || G.DEV.laserTwin;
      const eAuto = Eco.ownsAugment(this.state, "autoTarget") || G.DEV.autoAim || G.DEV.laserAuto;
      const eBurst = Eco.ownsAugment(this.state, "burstFire") || G.DEV.laserBurst;
      if (eTwin || eAuto || eBurst) {
        ctx.shadowColor = COL.beam;
        ctx.shadowBlur = CFG.render.glow ? gb(2) : 0;
        ctx.fillStyle = COL.beam;
        ctx.strokeStyle = COL.beam;
        ctx.lineWidth = 1;
        if (eTwin) {
          const s = Math.max(1, r * 0.22);
          ctx.fillRect(r * 0.2 - s / 2, r * 0.5 - s / 2, s, s);
          ctx.fillRect(r * 0.2 - s / 2, -r * 0.5 - s / 2, s, s);
        }
        if (eBurst) {
          ctx.globalAlpha = 0.55 + 0.45 * Math.sin(this.time * 12);
          ctx.beginPath();
          ctx.arc(-r * 0.1, 0, Math.max(1, r * 0.18), 0, TAU);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        if (eAuto) {
          ctx.beginPath();
          ctx.arc(r * 0.95, 0, Math.max(1.5, r * 0.34), 0, TAU);
          ctx.stroke();
        }
      }
    }
    ctx.restore();

    // laser heat ring (dev): a red arc that fills with heat, flashes on overheat
    if (G.DEV.laserHeat && (p.heat > 0.02 || p.overheated)) {
      ctx.save();
      const hot = p.overheated ? COL.danger : p.heat > 0.7 ? COL.danger : COL.bright;
      ctx.strokeStyle = hot;
      ctx.globalAlpha = p.overheated ? 0.6 + 0.4 * Math.sin(this.time * 12) : 0.7;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r * 2.1, -Math.PI / 2, -Math.PI / 2 + p.heat * TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    // energy bar (white vertical, to the screen-right of the ship)
    const frac = U.clamp(p.maxEnergy > 0 ? p.energy / p.maxEnergy : 0, 0, 1);
    const bh = Math.max(r * 2.6, 11);
    const bw = Math.max(r * 0.34, 2);
    const bx = sp.x + r * 1.9;
    const by = sp.y - bh / 2;
    ctx.save();
    const low = frac <= CFG.player.energyLow || p.brownout;
    ctx.fillStyle = low ? "rgba(255,134,96,0.32)" : "rgba(255,255,255,0.16)";
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = low ? "#ff986e" : COL.energy;
    const fh = bh * frac;
    ctx.fillRect(bx, by + (bh - fh), bw, fh);
    ctx.restore();

    // cargo bar (amber vertical, to the screen-left of the ship)
    const cargo = this.haul && !this.haul.spent ? p.cargoLoad + this.haul.remaining.reduce((a, b) => a + b, 0) : p.cargoLoad;
    const cfrac = U.clamp(p.maxCargo > 0 ? cargo / p.maxCargo : 0, 0, 1);
    const cbx = sp.x - r * 1.9 - bw;
    ctx.save();
    ctx.fillStyle = "rgba(255,154,54,0.16)";
    ctx.fillRect(cbx, by, bw, bh);
    const cfull = cfrac > 0.985;
    ctx.fillStyle = cfull ? COL.bright : COL.mineralDot;
    if (cfull) {
      ctx.shadowColor = COL.bright;
      ctx.shadowBlur = gb(3);
    }
    const cfh = bh * cfrac;
    ctx.fillRect(cbx, by + (bh - cfh), bw, cfh);
    ctx.restore();

    // A single purchased needle points down the verified return route.
    const owns = (id) => Eco.ownsAugment(this.state, id);
    const rc = r * 3.5; // pushed out so the arc clears the energy/cargo bars
    if (!p.nearBase && this.state.levels.homeNav && (this.homeTurn || this.mission?.pin !== "home")) {
      const target = this.homeTurn || this.base;
      this._compass(ctx, sp.x, sp.y, rc, Math.atan2(target.y - p.y, target.x - p.x), COL.bright);
    }
    if (owns("compass") && !p.brownout) {
      const bearing = this.wreckBearing();
      if (bearing != null) this._compass(ctx, sp.x, sp.y, rc * 1.35, bearing, COL.crystal);
    }
    if (owns("resonance") && !p.brownout && this.compassCatalyst &&
        (!this.mission || U.dist(p.x, p.y, this.compassCatalyst.x, this.compassCatalyst.y) <= this.stats.scannerRange)) {
      const cs = cam.worldToScreen(this.compassCatalyst.x, this.compassCatalyst.y, iw, ih);
      this._compass(ctx, sp.x, sp.y, rc * 0.82, Math.atan2(cs.y - sp.y, cs.x - sp.x), COL.catalyst);
    }
  };

  // One bearing for the flight needle and the dock's physical compass.
  Game.prototype.wreckBearing = function () {
    const p = this.player;
    let closest = null, distance = Infinity;
    for (const wreck of this.mission ? G.Expedition.contacts(this) : this.wrecks) {
      if (wreck.salvaged) continue;
      const d = U.dist2(p.x, p.y, wreck.x, wreck.y);
      if (d < distance) {
        closest = wreck;
        distance = d;
      }
    }
    return closest && Math.atan2(closest.y - p.y, closest.x - p.x);
  };

  // A subtle arc on the hull with a small triangle pointing along `ang`.
  Game.prototype._compass = function (ctx, cx, cy, r, ang, color) {
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.shadowColor = color;
    ctx.shadowBlur = gb(2);
    ctx.beginPath();
    ctx.arc(cx, cy, r, ang - 0.5, ang + 0.5);
    ctx.stroke();
    ctx.translate(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    ctx.rotate(ang);
    const s = Math.max(r * 0.16, 2.2);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(-s * 0.7, s * 0.7);
    ctx.lineTo(-s * 0.7, -s * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  Game.prototype.drawBot = function (ctx, b, iw, ih) {
    const sp = this.cam.worldToScreen(b.x, b.y, iw, ih);
    const r = Math.max(this.stats.playerRadius * this.cam.scale * 0.6, 2);
    if (G.DEV.botTargets) {
      const tx = b.mode === "return" ? b.factory.x : b.target ? b.target.x : b.mineX;
      const ty = b.mode === "return" ? b.factory.y : b.target ? b.target.y : b.mineY;
      const tp = this.cam.worldToScreen(tx, ty, iw, ih);
      ctx.save();
      ctx.strokeStyle = b.mode === "return" ? COL.crystal : COL.dim;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(tp.x, tp.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(b.angle);
    ctx.fillStyle = COL.bot;
    if (CFG.render.glow) {
      ctx.shadowColor = COL.bot;
      ctx.shadowBlur = gb(2);
    }
    ctx.beginPath();
    ctx.moveTo(r * 1.3, 0);
    ctx.lineTo(-r, r * 0.8);
    ctx.lineTo(-r, -r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (b.beam) {
      const m = this.cam.worldToScreen(b.mineX, b.mineY, iw, ih);
      ctx.save();
      ctx.strokeStyle = COL.beam;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  };

  Game.prototype.drawBase = function (ctx, x, y, r) {
    ctx.save();
    ctx.strokeStyle = COL.bright;
    ctx.lineWidth = 1;
    if (CFG.render.glow) {
      ctx.shadowColor = COL.bright;
      ctx.shadowBlur = gb(4);
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    const pr = r * (0.32 + 0.06 * Math.sin(this.time * 2));
    ctx.fillStyle = COL.bright;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(pr, 1.5), 0, TAU);
    ctx.fill();
    const nx = x - r * 1.5,
      ny = y - r * 0.15;
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(nx + r * 0.4, ny);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(nx, ny, r * 0.4, 0, TAU);
    ctx.stroke();
    ctx.restore();
  };

  Game.prototype.drawFactory = function (ctx, x, y, r, spin, prog) {
    ctx.save();
    ctx.strokeStyle = COL.line;
    ctx.fillStyle = COL.bright;
    ctx.lineWidth = 1;
    if (CFG.render.glow) {
      ctx.shadowColor = COL.bright;
      ctx.shadowBlur = gb(3);
    }
    ctx.translate(x, y);
    ctx.rotate(spin);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.lineTo(Math.cos(a) * r * 1.4, Math.sin(a) * r * 1.4);
      ctx.stroke();
    }
    ctx.rotate(-spin);
    ctx.fillRect(-1.5, -1.5, 3, 3);
    // bot production progress: an arc just inside the border, filling clockwise
    if (prog > 0) {
      ctx.strokeStyle = COL.bright;
      ctx.lineWidth = Math.max(1, r * 0.16);
      ctx.shadowColor = COL.bright;
      ctx.shadowBlur = gb(2);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.76, -Math.PI / 2, -Math.PI / 2 + prog * TAU);
      ctx.stroke();
    }
    ctx.restore();
  };

  Game.prototype.drawParticles = function (ctx, iw, ih) {
    const cam = this.cam;
    ctx.save();
    for (const q of this.particles) {
      const sp = cam.worldToScreen(q.x, q.y, iw, ih);
      if (q.mote) {
        // brighter near the ends of the arc; chunky + glowing so it reads
        const u = q.t < 1 ? q.t : 1;
        ctx.globalAlpha = 0.55 + 0.45 * Math.sin(u * Math.PI);
        ctx.fillStyle = q.c;
        ctx.shadowColor = q.c;
        ctx.shadowBlur = gb(3);
        const r = q.target === this.player || q.target === this.base ? 1.75 : 1.2;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, TAU);
        ctx.fill();
      } else {
        ctx.globalAlpha = U.clamp(q.life / q.max, 0, 1);
        ctx.shadowBlur = 0;
        ctx.fillStyle = q.c;
        ctx.fillRect(sp.x | 0, sp.y | 0, q.size || 1, q.size || 1);
      }
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.restore();
  };

  Game.prototype.drawOverlay = function (d, W, H) {
    // FPS readout (dev) — crisp DOM element, top-left
    const fpsEl = G.UI.el && G.UI.el.fps;
    if (fpsEl) {
      if (G.DEV.showFps) {
        // trip clocks ride along for tuning the expedition rhythm
        let txt = Math.round(this.fps) + " fps";
        if (this._tripT > 1) txt += " · out " + Math.round(this._tripT) + "s";
        if (this.lastTripT) txt += " · trip " + Math.round(this.lastTripT) + "s ×" + (this.tripCount || 0);
        fpsEl.textContent = txt;
        fpsEl.style.display = "block";
      } else if (fpsEl.style.display !== "none") {
        fpsEl.style.display = "none";
      }
    }
    // slow top->bottom light sweep
    if (G.DEV.sweep && !G.DEV.reducedMotion) {
      const sw = CFG.render.sweep;
      const bandH = H * sw.band;
      const t = (this.time % sw.period) / sw.period;
      const cy = t * (H + bandH) - bandH / 2;
      const grad = d.createLinearGradient(0, cy - bandH / 2, 0, cy + bandH / 2);
      grad.addColorStop(0, "rgba(255,166,77,0)");
      grad.addColorStop(0.5, "rgba(255,166,77," + sw.alpha + ")");
      grad.addColorStop(1, "rgba(255,166,77,0)");
      d.save();
      d.globalCompositeOperation = "lighter";
      d.fillStyle = grad;
      d.fillRect(0, cy - bandH / 2, W, bandH);
      d.restore();
    }

    // CRT scanlines
    if (G.DEV.scanlines) {
      d.save();
      d.fillStyle = "rgba(0,0,0,0.22)";
      for (let y = 0; y < H; y += 2) d.fillRect(0, y, W, 1);
      d.restore();
    }

    // virtual joystick (input is in CSS px -> map to internal resolution)
    if (this.input.joyActive) {
      const scl = this.iw / this.cssW;
      const bx = this.input.joyBase.x * scl,
        by = this.input.joyBase.y * scl;
      const kx = this.input.joyKnob.x * scl,
        ky = this.input.joyKnob.y * scl;
      d.save();
      d.strokeStyle = "rgba(255,154,54,0.4)";
      d.lineWidth = Math.max(1, 2 * scl);
      d.beginPath();
      d.arc(bx, by, this.input.maxRadius * scl, 0, TAU);
      d.stroke();
      d.strokeStyle = this.input.aiming ? COL.crystal : "rgba(255,185,80,0.6)";
      d.beginPath();
      d.arc(bx, by, CFG.flight.aimBand * scl, 0, TAU);
      d.stroke();
      d.fillStyle = "rgba(255,154,54,0.5)";
      d.beginPath();
      d.arc(kx, ky, 22 * scl, 0, TAU);
      d.fill();
      d.restore();
    }
  };

  Game.prototype.loop = function (t) {
    if (document.hidden) return;
    let dt = (t - this._last) / 1000;
    this._last = t;
    if (!isFinite(dt) || dt <= 0) {
      this.render();
      return;
    }
    if (dt > 0.1) dt = 0.1;
    this.fps += (1 / dt - this.fps) * 0.1;
    const sdt = Math.min(dt * G.DEV.gameSpeed, 0.25); // dev "Game Speed"
    if (G.Chart?.open) {
      G.Audio?.update(0, this, true);
      return;
    }
    this.handleInput();
    this.simulate(sdt, G.UI.open);
    this.render();
  };

  G.Game = Game;
})(window.G);
