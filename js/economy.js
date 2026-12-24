// Resources, upgrade definitions, derived stats, and purchasing.
// Global upgrades live on state.levels; bot upgrades live per-factory.
(function (G) {
  "use strict";
  const CFG = G.CFG;

  const Economy = {};

  Economy.defaultState = function () {
    return {
      minerals: 0,
      crystals: 0,
      catalyst: 0,
      yieldMult: 1,
      ascends: 0,
      augments: {}, // owned levels
      active: {}, // refits below the owned level. Missing means fully active (including b40 saves).
      unlocked: {}, // special augments discovered by salvaging wrecks
      levels: {
        laserPower: 0,
        cargo: 0,
        energyCap: 0,
        homeNav: 0,
        cruiseDrive: 0,
        influence: 0,
        factory: 0, // number of factories built (drives factory build cost)
        shipyard: 0, // 0 or 1
        beaconTower: 0,
        refinery: 0,
        depot: 0,
        scannerArray: 0,
      },
    };
  };

  // List of structure ids that are user-buildable (incl. dev-toggled try-it
  // ideas). Lets the menu/rendering iterate uniformly without per-kind branches.
  Economy.STRUCTURE_IDS = ["factory", "shipyard", "beaconTower", "refinery", "depot", "scannerArray"];

  Economy.factoryDefaultLevels = function () {
    return { botBay: 0, botRange: 0, botPower: 0, botCapacity: 0 };
  };

  // Ship Class scale: capped at 4 upgrades, scale 1.0 -> 4.0.
  Economy.influenceValue = function (level) {
    return 1 + 0.75 * Math.min(level, 4);
  };

  // Highest purchasable level for an upgrade id (Infinity if uncapped).
  Economy.maxLevel = function (id) {
    for (const panel in Economy.UPGRADES) {
      const d = Economy.UPGRADES[panel].find((u) => u.id === id);
      if (d && d.max != null) return d.max;
    }
    return Infinity;
  };

  // Global stats: player, laser, influence, base, energy.
  Economy.derive = function (state) {
    const L = state.levels;
    const D = G.DEV;
    const owns = (id) => Economy.ownsAugment(state, id);
    // Ship Class is descoped from normal play; a dev-only override drives it.
    const I = Economy.influenceValue(D.shipClass | 0);
    const sI = Math.sqrt(I);
    const inf = CFG.influence;
    const spd = owns("speed") ? 1.3 : 1;
    let laserPower = CFG.laser.power0 * (1 + 0.14 * L.laserPower) * D.mining;
    if (owns("laserStrength")) laserPower *= 1.5;
    if (owns("overdrive")) laserPower *= 2;
    const scanLvl = Economy.activeLevel(state, "veinScanner");
    return {
      influence: I,
      sqrtI: sI,
      playerRadius: CFG.player.radius0 * sI,
      accel: CFG.player.accel * sI * D.shipAccel * spd,
      maxSpeed: CFG.player.maxSpeed * sI * D.shipSpeed * spd,
      cruiseDrive: L.cruiseDrive > 0,
      turnRate: CFG.player.turnRate * D.turn,
      laserPower: laserPower,
      laserRange: CFG.laser.range0 * Math.pow(I, inf.rangeExp),
      carveR: CFG.laser.carveR0 * Math.pow(I, inf.carveExp),
      yield: CFG.laser.yield0 * (state.yieldMult || 1),
      cargoCapacity: D.godMode ? Infinity : CFG.player.cargo0 * sI * (1 + 0.6 * L.cargo),
      baseRange: CFG.base.range0 * sI,
      energyMax: CFG.player.maxEnergy0 * sI * (1 + 0.25 * L.energyCap) * (owns("reserveCells") ? 1.4 : 1),
      recharge: CFG.player.energyRecharge * (1 + 0.35 * L.energyCap),
      scannerLevel: scanLvl,
      // Everyone starts with a weak built-in scope (base0). Each augment level
      // widens it, but the per-level gain is modest now.
      scannerRange: (scanLvl > 0 ? CFG.scanner.range0 + CFG.scanner.rangePerLevel * (scanLvl - 1) : CFG.scanner.base0) * sI,
      flashlight: owns("flashlight"),
      flashRange: CFG.flashlight.range0 * sI,
      plasmaDrill: owns("plasmaDrill"),
    };
  };

  // Per-factory bot stats.
  Economy.deriveBotStats = function (levels, influence) {
    const I = influence;
    const sI = Math.sqrt(I);
    const inf = CFG.influence;
    return {
      botSpeed: CFG.bot.speed0 * sI * G.DEV.botSpeed,
      botReach: CFG.bot.reachLen * (1 + 0.5 * (levels.botRange || 0)) * sI,
      botCarveR: CFG.bot.carveR0 * Math.pow(I, inf.carveExp * 0.85),
      botPower: CFG.bot.power0 * (1 + 0.5 * levels.botPower),
      botCapacity: CFG.bot.capacity0 * (1 + 0.6 * levels.botCapacity) * sI,
      botBay: 1 + levels.botBay,
      sqrtI: sI,
    };
  };

  Economy.cost = function (id, level) {
    const c = CFG.cost[id];
    return {
      minerals: c.minerals ? Math.ceil(c.minerals * Math.pow(c.growth, level)) : 0,
      crystals: c.crystals ? Math.ceil(c.crystals * Math.pow(c.crystalGrowth || c.growth, level)) : 0,
      catalyst: c.catalyst ? Math.ceil(c.catalyst * Math.pow(c.catalystGrowth || c.growth, level)) : 0,
    };
  };

  Economy.canPay = function (state, cost) {
    if (G.DEV.godMode) return true;
    return state.minerals >= cost.minerals && state.crystals >= cost.crystals && state.catalyst >= (cost.catalyst || 0);
  };

  Economy.pay = function (state, cost) {
    if (G.DEV.godMode) return;
    state.minerals -= cost.minerals;
    state.crystals -= cost.crystals;
    state.catalyst -= cost.catalyst || 0;
  };

  // All valid per-factory levels, including retired ones kept in older saves.
  Economy.FACTORY_UPGRADES = ["botBay", "botRange", "botPower", "botCapacity"];
  // No longer sold. The stock pulse already clears any cell it hits.
  Economy.SUSPENDED_UPGRADES = ["botPower"];

  // Display order for equipment. Ship upgrades and augments both name a group.
  Economy.EQUIPMENT_GROUPS = [
    { id: "cutter", name: "Cutter" },
    { id: "cargo", name: "Cargo" },
    { id: "power", name: "Power" },
    { id: "flight", name: "Flight" },
    { id: "survey", name: "Survey" },
  ];

  const draw = CFG.augmentDrain;
  const trickle = CFG.player.energyRecharge * CFG.player.rechargerFrac;

  // One-time, non-scaling augments researched & installed at the Shipyard.
  // `special` augments stay hidden until their wreck is salvaged (unlocked).
  // `switchable` equipment changes control or draws power, so it can be stored.
  Economy.AUGMENTS = [
    { id: "compass", group: "survey", switchable: true, name: "Wreck Compass", desc: (G.outward ? "Points to the nearest wreck whose distress call you have heard." : "Points to the nearest unsalvaged wreck.") + " Draws " + draw.compass + " power/s.", cost: { minerals: 120, crystals: 4 } },
    { id: "resonance", group: "survey", switchable: true, name: "Resonance Scanner", desc: "Adds a needle toward the nearest Catalyst vein. Draws " + draw.resonance + " power/s.", cost: { minerals: 300, crystals: 10, catalyst: 3 } },
    { id: "reserveCells", group: "power", name: "Reserve Cells", desc: "+40% energy capacity.", cost: { minerals: 220, crystals: 8 } },
    { id: "hullPlating", group: "flight", name: "Hull Plating", desc: "Back out of ordinary rubble with 3.5× the thrust. Rock still slows the ship.", cost: { minerals: 260, crystals: 6 } },
    { id: "tractor", group: "cargo", name: "Tractor Beam", desc: "Pull loose ore into your hold from twice the usual distance.", cost: { minerals: 180, crystals: 5 } },
    { id: "recharger", group: "power", name: "Recharger", desc: "Recovers " + trickle.toFixed(1) + " charge/s anywhere. Thrust, cutting and active equipment use it first.", cost: { minerals: 280, crystals: 8 } },
    { id: "speed", group: "flight", name: "Afterburners", desc: "+30% ship speed and acceleration.", cost: { minerals: 200, crystals: 6 } },
    { id: "laserStrength", group: "cutter", name: "Beam Amplifier", desc: "A thicker, stronger mining beam (+50% laser power).", cost: { minerals: 240, crystals: 7 } },
    {
      id: "veinScanner",
      group: "survey",
      switchable: true,
      name: "Vein Scanner",
      desc: "See ore and glass farther away. Each active level draws " + draw.scanner + " power/s. The basic scan is free.",
      leveled: 3,
      tiers: [{ cost: { minerals: 150, crystals: 4 } }, { cost: { minerals: 320, crystals: 9 } }, { cost: { minerals: 560, crystals: 16 } }],
    },
    { id: "flashlight", group: "survey", switchable: true, name: "Floodlight", desc: "Lights dark rock as you explore farther. Draws up to " + draw.flashlight + " power/s at full brightness.", cost: { minerals: 200, crystals: 6 } },
    {
      id: "plasmaDrill",
      group: "cutter",
      switchable: true,
      name: "Plasma Drill",
      desc: "Cut straight through violet obsidian. Without the drill active, your beam reflects off it.",
      cost: G.outward ? { minerals: 240, crystals: 8 } : { minerals: 480, crystals: 16 },
    },
    // special — recovered from wrecks
    { id: "phaseDrive", group: "flight", name: "Phase Drive", desc: "Keep full thrust inside ordinary rock. Rock still slows the ship, and glass still blocks it.", cost: { minerals: 600, crystals: 20, catalyst: 5 }, special: true },
    { id: "siphon", group: "cargo", switchable: true, name: "Siphon Array", desc: (G.outward ? "Pull loose ore along clear passages up to 420u away." : "Pull loose ore to your ship from anywhere.") + " Draws " + draw.siphon + " power/s.", cost: { minerals: 500, crystals: 18, catalyst: 4 }, special: true },
    { id: "overdrive", group: "cutter", name: "Overdrive Core", desc: "+100% mining power.", cost: { minerals: 700, crystals: 24, catalyst: 6 }, special: true },
    // special laser mods — stack & combine (e.g. Targeting Array + Twin locks two veins)
    { id: "autoTarget", group: "cutter", switchable: true, name: "Targeting Array", desc: "Aims at the nearest rock. With Cruise Drive, holds fire while you fly down an open lane. Adds " + draw.auto + " power/s while firing.", cost: { minerals: 520, crystals: 18, catalyst: 4 }, special: true },
    { id: "twinBeams", group: "cutter", switchable: true, name: "Twin Emitters", desc: "Split the cutter into two beams at 60% power each for a wider cut. Adds " + draw.twin + " power/s while firing.", cost: { minerals: 620, crystals: 20, catalyst: 5 }, special: true },
    { id: "burstFire", group: "cutter", switchable: true, name: "Pulse Driver", desc: "Cut in timed bursts at 2.2× power. Adds " + draw.burst + " power/s during each burst and nothing between them.", cost: { minerals: 680, crystals: 22, catalyst: 6 }, special: true },
  ];
  // Special augment ids in wreck-type order (each wreck unlocks one).
  Economy.SPECIAL_AUGMENTS = ["phaseDrive", "siphon", "overdrive", "autoTarget", "twinBeams", "burstFire"];

  // True while the augment is owned AND active. Use augmentLevel for ownership.
  Economy.ownsAugment = function (state, id) {
    return Economy.activeLevel(state, id) > 0;
  };
  Economy.augmentDef = function (id) {
    return Economy.AUGMENTS.find((a) => a.id === id);
  };
  Economy.augmentUnlocked = function (state, a) {
    return G.DEV.godMode || G.DEV.allAugments || !a.special || !!(state.unlocked && state.unlocked[a.id]);
  };
  // Owned level of an augment (0 = none). Boolean augments read as 0/1; leveled
  // augments store a count (old `true` saves coerce to level 1). The Unlock-All
  // cheat reads every augment at its max level.
  Economy.augmentLevel = function (state, id) {
    if (G.DEV.allAugments) {
      const a = Economy.augmentDef(id);
      return a ? Economy.augmentMax(a) : 1;
    }
    const v = state.augments && state.augments[id];
    if (!v) return 0;
    return v === true ? 1 : v | 0;
  };
  // Level that affects the ship. A missing or damaged entry means everything
  // owned is active, which keeps b40 combinations. Unlock-All forces effects on.
  Economy.activeLevel = function (state, id) {
    const owned = Economy.augmentLevel(state, id);
    if (G.DEV.allAugments || !Economy.augmentDef(id)?.switchable) return owned;
    const level = state.active?.[id];
    return Number.isInteger(level) && level >= 0 ? Math.min(level, owned) : owned;
  };
  // Whether this pilot can store or reactivate the augment right now.
  Economy.canRefit = function (state, id) {
    return !G.DEV.allAugments && !!Economy.augmentDef(id)?.switchable && Economy.augmentLevel(state, id) > 0;
  };
  // Free refit. Returns false and changes nothing for an invalid request.
  // The caller checks that the ship is docked, then recomputes its stats.
  Economy.setActive = function (state, id, level) {
    const owned = Economy.augmentLevel(state, id);
    if (!Economy.canRefit(state, id) || !Number.isInteger(level) || level < 0 || level > owned) return false;
    if (!state.active || typeof state.active !== "object" || Array.isArray(state.active)) state.active = {};
    if (level === owned) delete state.active[id];
    else state.active[id] = level;
    return true;
  };

  // Active laser modes, including the ones forced on by developer toggles.
  Economy.laserMods = function (state) {
    const D = G.DEV;
    return {
      auto: Economy.ownsAugment(state, "autoTarget") || D.autoAim || D.laserAuto,
      twin: Economy.ownsAugment(state, "twinBeams") || D.laserTwin,
      burst: Economy.ownsAugment(state, "burstFire") || D.laserBurst,
    };
  };
  // Pulse Driver rhythm, in seconds.
  Economy.PULSE = { on: 0.5, period: 0.72 };

  // Power/s for equipment that runs even while coasting. `lit` is the lamp's 0..1 brightness.
  Economy.sensorDraw = function (state, lit) {
    const on = (id) => Economy.ownsAugment(state, id);
    return Economy.activeLevel(state, "veinScanner") * draw.scanner +
      (on("flashlight") ? draw.flashlight * lit : 0) +
      (on("compass") ? draw.compass : 0) +
      (on("resonance") ? draw.resonance : 0) +
      (on("siphon") ? draw.siphon : 0);
  };
  // Extra power/s while the beam is firing.
  Economy.laserDraw = function (mods) {
    return (mods.twin ? draw.twin : 0) + (mods.burst ? draw.burst : 0) + (mods.auto ? draw.auto : 0);
  };
  Economy.passiveRecharge = function (state) {
    return Economy.ownsAugment(state, "recharger") ? trickle * G.DEV.recharge : 0;
  };

  // Free-space endurance on a full battery, away from a charger.
  // thrust: whole seconds at full thrust. cut: the same while also cutting.
  // drain: net charge/s spent while coasting; negative means recovering.
  // The lamp counts at full brightness. Endurance is Infinity when power never runs out.
  Economy.powerPreview = function (state) {
    if (G.DEV.godMode || G.DEV.infiniteEnergy) return { thrust: Infinity, cut: Infinity, drain: 0 };
    const P = CFG.player, mods = Economy.laserMods(state);
    const energy = Economy.derive(state).energyMax;
    const passive = Economy.sensorDraw(state, 1) - Economy.passiveRecharge(state);
    const laser = P.energyLaser + Economy.laserDraw(mods);
    const duty = mods.burst ? Economy.PULSE.on / Economy.PULSE.period : 1;
    // A pulse can start on its active phase, so set aside that extra charge.
    const reserve = mods.burst ? laser * Economy.PULSE.on * (1 - duty) : 0;
    const seconds = (charge, rate) => rate > 1e-9 ? Math.floor(charge / rate + 1e-9) : Infinity;
    return {
      thrust: seconds(energy, P.energyMove + passive),
      cut: seconds(energy - reserve, P.energyMove + passive + laser * duty),
      drain: Math.round(passive * 100) / 100 || 0,
    };
  };
  Economy.augmentMax = function (a) {
    return a.leveled || 1;
  };
  // Cost to buy the next level given the currently-owned level.
  Economy.augmentTierCost = function (a, level) {
    if (a.tiers) return a.tiers[Math.min(level, a.tiers.length - 1)].cost;
    return a.cost;
  };

  // Dev slider metadata (gameplay tab). Multipliers stored on G.DEV.
  Economy.DEV_SLIDERS = [
    { key: "shipClass", name: "Ship Class (descoped)", min: 0, max: 4, step: 1, suffix: "" },
    { key: "gameSpeed", name: "Game Speed", min: 0.25, max: 4, step: 0.25, suffix: "x" },
    { key: "shipSpeed", name: "Ship Speed", min: 0.3, max: 2.5, step: 0.05 },
    { key: "shipAccel", name: "Ship Acceleration", min: 0.3, max: 3, step: 0.05 },
    { key: "turn", name: "Turn Rate", min: 0.4, max: 2.5, step: 0.05 },
    { key: "mining", name: "Mining Power", min: 0.3, max: 4, step: 0.1 },
    { key: "botSpeed", name: "Bot Speed", min: 0.3, max: 3, step: 0.05 },
    { key: "recharge", name: "Recharge Rate", min: 0.3, max: 3, step: 0.05 },
    { key: "pickupRange", name: "Pickup Range", min: 0.5, max: 4, step: 0.1 },
    { key: "glide", name: "Glide / Momentum", min: 0.8, max: 0.985, step: 0.005, suffix: "" },
    { key: "glow", name: "Glow Intensity", min: 0, max: 2.5, step: 0.1 },
  ];

  Economy.UPGRADES = {
    ship: [
      { id: "laserPower", group: "cutter", name: "Laser Power", desc: "Add 14% of the starter beam’s power. Cut through rock faster." },
      { id: "cargo", group: "cargo", name: "Cargo Hold", desc: "Carry more ore before you must return to deposit it." },
      { id: "energyCap", group: "power", name: "Energy Capacity", desc: "Add 25% of the starting battery and recharge 35% faster per level. Stay out longer between stops." },
      { id: "homeNav", group: "flight", name: "Home Navigator", desc: "Adds a return bearing, travel time and low-power warning." + (G.outward ? " Finds clear routes to power. Pin Home for BASE." : " Follows your open tunnels back to BASE."), max: 1 },
      { id: "cruiseDrive", group: "flight", name: "Cruise Drive", desc: "Hold straight in clear tunnels to reach 1.8× speed. Turn or release to slow down.", max: 1 },
    ],
    structures: [
      { id: "factory", name: "Build Factory", desc: G.outward ? "Send a bot down a tunnel you cut. With 04 home, each charger you bring back powers its wreck." : "Deploy a factory here that assembles autonomous mining bots." },
      { id: "shipyard", name: "Build Shipyard", desc: "Research and install new equipment here or from the Shipyard tab at BASE.", max: 1 },
      // try-it ideas (dev): each appears in the Structures menu when its
      // gameplay toggle is on, so you can prototype + tune before committing.
      { id: "beaconTower", name: "Build Beacon Tower", desc: "A small recharge beacon. Acts like a mini base — your ship recharges (slowly) within its range.", dev: "structBeacon" },
      { id: "refinery", name: "Build Refinery", desc: "Mining within its range pays much more — process veins on-site instead of hauling raw.", dev: "structRefinery" },
      { id: "depot", name: "Build Ore Depot", desc: "Transfers nearby cargo and loose ore directly to storage.", dev: "structDepot" },
      { id: "scannerArray", name: "Build Scanner Array", desc: "A wide-area ping that lights up nearby veins on its own, even when you're far away.", dev: "structScanner" },
    ],
    factory: [
      { id: "botBay", name: "Expand Bay", desc: "House more bots at this factory." },
      { id: "botRange", name: "Bot Travel Range", desc: G.outward ? "Reach jobs farther along your tunnels from home or an outpost." : "Bots at this factory roam farther to find and mine rock." },
      { id: "botCapacity", name: "Bot Hoppers", desc: "Bots at this factory carry more before returning." },
    ],
  };

  // HUD glossary entries.
  Economy.GLOSSARY = [
    { glyph: "◈", cls: "c-min", name: "Minerals", desc: "Look for glowing diamonds. Their colour follows the local rock. Bring the ore to BASE." },
    { glyph: "✦", cls: "c-cry", name: "Crystals", desc: "Mined from glittering crystal veins. Needed for advanced upgrades." },
    { glyph: "✷", cls: "c-cat", name: "Catalyst", desc: "Rare material for advanced and salvaged augments." },
    { glyph: "▴", cls: "c-bot", name: "Bots", desc: G.outward ? "Assign a seam or bend from Station or the local map while docked. Each bot follows your tunnel and returns with what it cuts." : "Helpers that mine and return ore to their factory." },
    { glyph: "⬡", cls: "c-fac", name: "Factories", desc: "Deployed factories. Each assembles and upgrades its own bots." },
    ...(G.outward ? [
      { glyph: "◎", cls: "c-core", name: "Distance", desc: "Home is at the centre. The rim is " + CFG.world.outwardRadius.toLocaleString("en-US") + "u away. Open MAP to see explored tunnels and choose a destination." },
      { glyph: "✚", cls: "c-cat", name: "Survey bot 04", desc: "Listen for two short notes and one long one. Your map records 04 on first contact. Drill through the glass, fly close and lead 04 home." },
      { glyph: "⊙", cls: "c-cry", name: "Flight path", desc: "During a slide, the small teal mark shows where you're moving. The nose shows where you're aiming." },
      { glyph: "◉", cls: "c-core", name: "Outpost", desc: "Tow a charger's parts home from a wreck. With 04 and a Factory at CORE, that wreck can recharge you. Bring cargo back to CORE to spend it." },
    ] : [{ glyph: "◌", cls: "c-core", name: "Distance", desc: "Your ship starts near the rim. The number ending in u measures how far you are from BASE." }]),
    { glyph: "➤", cls: "c-min", name: "Home Navigator", desc: "Fit it in the Ship tab at BASE to see a return bearing and estimated flight time. A blocked route has no estimate." },
    { glyph: "▮", cls: "c-en", name: "Energy", desc: "The white bar right of your ship. Drains when acting outside recharge range; refill at BASE (fast) or a factory/beacon (slow). At zero you brown out — and can call an emergency tow for half your cargo." },
    { glyph: "▤", cls: "c-cargo", name: "Cargo", desc: "The amber bar left of your ship. Mined ore loads here; return to BASE to deposit it — factories only recharge you." },
    { glyph: "⌖", cls: "c-cry", name: "Wreck", desc: G.outward ? "Expose the hull and salvage it. A pattern unlocks, your battery fills once and spare cargo waits at the wreck." : "Expose a buried ship and salvage it to unlock a special augment. Sealed wrecks pay more." },
    { glyph: "⬢", cls: "c-cry", name: "Obsidian", desc: "Violet glass reflects your laser onto nearby rock. Turn to aim the bounce or fit the Plasma Drill to cut through." },
  ];

  Economy.PLAYER_SETTINGS = ["sound", "fog", "sweep", "grid", "bloom", "scanlines", "vignette", "invertTerrain", "parallaxStars", "shipTrail", "reducedMotion"];

  // Developer experiment toggles (Settings menu). kind: style | play.
  Economy.DEV_DEFS = [
    { key: "sound", name: "Sound effects", desc: "Hear thrust, cutting, ore collection and docking.", kind: "visual" },
    { key: "fog", name: "Light haze", desc: "Dim distant terrain by up to 5%. The scanner still controls when ore appears.", kind: "visual" },
    { key: "shipTrail", name: "Ship Trail", desc: "Replace the engine flame with a glowing wake that traces your turns.", kind: "visual" },
    { key: "reducedMotion", name: "Reduced motion", desc: "Steady warnings, no screen shake or light sweep.", kind: "visual" },
    { key: "sweep", name: "Light Sweep", desc: "Slow top-to-bottom light band.", kind: "visual" },
    { key: "grid", name: "Grid", desc: "Fixed world grid the ship flies over.", kind: "visual" },
    { key: "bloom", name: "Extra Bloom", desc: "Stronger glow on everything.", kind: "visual" },
    { key: "scanlines", name: "CRT Scanlines", desc: "Horizontal scanline overlay.", kind: "visual" },
    { key: "vignette", name: "Chromatic aberration", desc: "Split colours at the corners of the flight view. The centre stays clear.", kind: "visual" },
    { key: "invertTerrain", name: "Invert Terrain Shade", desc: "Flip to light rock / dark space.", kind: "visual" },
    { key: "veinScanner", name: "Vein Scanner (force)", desc: "Force the vein scanner on at full range, even without the augment.", kind: "visual" },
    { key: "parallaxStars", name: "Parallax Stars", desc: "Distant points of light behind open tunnels.", kind: "visual" },
    { key: "showFps", name: "Show FPS", desc: "Frame rate and trip timing.", kind: "visual" },
    { key: "botTargets", name: "Bot Targets", desc: "Draw a line from each bot to what it's mining.", kind: "visual" },
    { key: "depthHaze", name: "Depth Haze", desc: "Darken toward the crust so the core reads as deep.", kind: "visual" },
    { key: "veinOnly", name: "Vein-Only Mining", desc: "Regular rock yields nothing — only veins pay.", kind: "gameplay" },
    { key: "laserAuto", name: "Laser: Targeting Array", desc: "Force auto-targeting on (try it with the other laser mods).", kind: "gameplay" },
    { key: "laserTwin", name: "Laser: Twin Emitters", desc: "Force twin beams on. With Targeting Array, locks two veins at once.", kind: "gameplay" },
    { key: "laserBurst", name: "Laser: Pulse Driver", desc: "Force burst fire on — punchy rhythmic pulses, stronger per hit.", kind: "gameplay" },
    { key: "laserHeat", name: "Laser Heat", desc: "Sustained firing overheats the laser; it cools down before firing again.", kind: "gameplay" },
    { key: "corePulse", name: "Core Pulses", desc: "Periodic core pulses that briefly double all yield.", kind: "gameplay" },
    // try-it structures: unlock build options in the BASE > Structures menu
    { key: "structBeacon", name: "Try: Beacon Tower", desc: "Unlock a buildable mini-base — gives a small recharge zone away from base.", kind: "gameplay" },
    { key: "structRefinery", name: "Try: Refinery", desc: "Unlock a buildable refinery that boosts ore yield from veins you mine nearby.", kind: "gameplay" },
    { key: "structDepot", name: "Try: Ore Depot", desc: "Unlock a passive collector that vacuums loose pickups into permanent ore.", kind: "gameplay" },
    { key: "structScanner", name: "Try: Scanner Array", desc: "Unlock a wide-area ping that reveals veins around it on its own.", kind: "gameplay" },
    { key: "screenShake", name: "Screen Shake", desc: "Subtle camera shake while mining.", kind: "gameplay" },
    { key: "infiniteEnergy", name: "Infinite Energy", desc: "Never run out of energy.", kind: "cheat" },
    { key: "magnet", name: "Ore Magnet", desc: "Deposit mined ore instantly, anywhere.", kind: "cheat" },
    { key: "autoAim", name: "Auto-Aim Laser", desc: "Laser targets the nearest rock automatically.", kind: "cheat" },
    { key: "instantBots", name: "Instant Bots", desc: "Factories assemble bots almost instantly.", kind: "cheat" },
    { key: "noCargoLimit", name: "No Cargo Limit", desc: "Carry unlimited ore.", kind: "cheat" },
    { key: "allAugments", name: "Unlock All Augments", desc: "Every augment (including salvaged laser mods) reads as installed — effects on, shipyard shows them owned. Turn off to revert to what you've really earned.", kind: "cheat" },
  ];

  G.Economy = Economy;
})(window.G);
