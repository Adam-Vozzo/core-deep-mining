// localStorage persistence (including the carved terrain).
(function (G) {
  "use strict";

  function b64encode(u8) {
    let s = "";
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      s += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return btoa(s);
  }
  function b64decode(str) {
    const bin = atob(str);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }

  const Save = { status: "" };
  const cfg = G.CFG.save;
  const backupKey = cfg.key + ".backup";
  let protectedSlot = false;
  let lastGood = null;

  function status(message) {
    Save.status = message;
    if (G.UI && G.UI.el) G.UI.showSaveStatus(message);
  }

  const record = (v) => v && typeof v === "object" && !Array.isArray(v);
  const amount = (v) => Number.isFinite(v) && v >= 0;
  const count = (v) => Number.isSafeInteger(v) && v >= 0;
  const position = (v) => record(v) && Number.isFinite(v.x) && Number.isFinite(v.y);
  const cargo = (v) => record(v) && amount(v.m) && amount(v.c) && amount(v.k);
  const levels = (v) => record(v) && Object.values(v).every(count);

  // v3 stores the full original square. v4 keeps the seeded disc and records
  // only changed blocks, leaving room for the recovery copy and rim campaign.
  const { radius, outwardRadius, cell } = G.CFG.world;
  const oldSide = 2 * radius / cell + 1;
  const newCells = (2 * outwardRadius / cell + 1) ** 2;
  const block = 16;
  const header = Math.ceil(newCells / (8 * block));
  const encodedLength = size => 4 * Math.ceil(size / 3);

  function packDensity(world) {
    const d = world.density, seed = world.initialDensity;
    if (world.generator !== 35) {
      const bytes = new Uint8Array(d.length);
      for (let i = 0; i < d.length; i++) bytes[i] = Math.round(d[i] * 255);
      return b64encode(bytes);
    }
    const bytes = new Uint8Array(header + d.length);
    let pos = header;
    for (let i = 0, b = 0; i < d.length; i += block, b++) {
      const n = Math.min(block, d.length - i);
      let changed = false;
      for (let j = 0; j < n; j++) {
        const value = Math.round(d[i + j] * 255);
        bytes[pos + j] = value;
        if (value !== seed[i + j]) changed = true;
      }
      if (changed) {
        bytes[b >> 3] |= 1 << (b & 7);
        pos += n;
      }
    }
    return b64encode(bytes.subarray(0, pos));
  }

  // Validate every occupied block before allowing a load or backup rotation.
  function validBlocks(bytes) {
    if (bytes.length < header) return false;
    let expected = header;
    for (let b = 0; b < header * 8; b++) {
      if (!(bytes[b >> 3] & (1 << (b & 7)))) continue;
      if (b * block >= newCells) return false;
      expected += Math.min(block, newCells - b * block);
    }
    return expected === bytes.length;
  }

  // Validate before touching the live economy or generating a replacement world.
  function valid(d) {
    if (!record(d) || (d.v !== 3 && d.v !== 4) || !count(d.seed) || d.seed > 0xffffffff) return false;
    if (!compatible(d)) return false;
    if (d.generator === 35 && !G.Expedition.valid(d.mission)) return false;
    if (d.mission?.caches != null && (!record(d.mission.caches) || Object.keys(d.mission.caches).length > 64 ||
        !Object.values(d.mission.caches).every(cargo))) return false;
    const s = d.econ;
    if (!record(s) || !levels(s.levels) || !amount(s.minerals) || !amount(s.crystals) ||
        !amount(s.catalyst) || !record(s.augments) || !record(s.unlocked)) return false;
    if (!position(d.player) || !Number.isFinite(d.player.angle) || !amount(d.energy) ||
        !cargo(d.cargo) || !amount(d.removed) || (d.shipyard && !position(d.shipyard))) return false;
    if (!Array.isArray(d.factories) || !d.factories.every(f =>
      position(f) && count(f.seed) && levels(f.levels) && count(f.bots) &&
      f.bots <= 1 + (f.levels.botBay || 0) && f.bots < 10000 &&
      (!f.carry || (Array.isArray(f.carry) && f.carry.every(cargo))))) return false;
    if (!Array.isArray(d.structures) || !d.structures.every(st =>
      position(st) && Object.hasOwn(G.CFG.structures, st.kind))) return false;
    if (!Array.isArray(d.wrecksSalvaged) || !d.wrecksSalvaged.every(v => typeof v === "boolean")) return false;
    if (d.salvagedIds && !(Array.isArray(d.salvagedIds) && d.salvagedIds.every(id => typeof id === "string"))) return false;
    if (d.pickups != null && !(Array.isArray(d.pickups) && d.pickups.every(p =>
      position(p) && cargo(p) && Number.isFinite(p.cd) && Number.isFinite(p.ph)))) return false;
    if (d.dev && d.dev.biome != null && !Object.hasOwn(G.BIOMES, d.dev.biome)) return false;
    if (typeof d.density !== "string") return false;
    return d.v === 4 ? d.density.length >= encodedLength(header) &&
      d.density.length <= encodedLength(header + newCells) : d.density.length === encodedLength(oldSide ** 2);
  }

  function parse(raw) {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function compatible(d) {
    if (!record(d)) return true;
    if (d.v === 4) return G.outward && d.generator === 35;
    if (d.v != null && d.v !== 3) return false;
    return G.outward ? d.generator === 35 :
      d.generator == null || d.generator === 31 || d.generator === 32;
  }

  function readable(d) {
    if (!valid(d)) return false;
    try {
      if (d.v === 4) return validBlocks(b64decode(d.density));
      return atob(d.density).length === oldSide ** 2;
    } catch {
      return false;
    }
  }

  function encode(g) {
    const data = {
      v: g.world.generator === 35 ? 4 : 3,
      generator: g.world.generator,
      glassSeam: g.world.reflectCells ? true : undefined,
      mission: g.mission || undefined,
      chart: g.mission ? G.Chart?.save(g) : undefined,
      chartTrack: g.mission ? G.Chart?.track(g) : undefined,
      returnPath: g.mission ? G.Route.snapshot(g) : undefined,
      t: Date.now(),
      seed: g.world.seed,
      econ: g.state,
      removed: g.world.removedTotal,
      botIncome: g.botIncomeEMA || 0,
      energy: g.player.energy,
      cargo: g.player.cargo,
      dev: G.DEV,
      player: { x: g.player.x, y: g.player.y, angle: g.player.angle },
      factories: g.factories.map((f) => ({
        x: f.x, y: f.y, seed: f.seed, bots: f.bots.length, levels: f.levels, carry: f.bots.map(b => b.carry),
        jobs: g.mission ? G.Jobs?.save(f) : undefined,
      })),
      pickups: g.pickups,
      shipyard: g.shipyard ? { x: g.shipyard.x, y: g.shipyard.y } : null,
      structures: (g.structures || []).map((s) => ({ x: s.x, y: s.y, kind: s.kind })),
      wrecksSalvaged: g.wrecks.map((w) => w.salvaged),
      salvagedIds: g.wrecks.filter(w => w.salvaged).map(w => w.id),
      density: packDensity(g.world),
    };
    if (!valid(data)) throw new Error("Invalid game state");
    return JSON.stringify(data);
  }

  Save.save = function (game) {
    if (G.practice || G.DEV.godMode || protectedSlot) return false;
    try {
      const raw = encode(game);
      // Only rotate a known-good snapshot. A failed write leaves the prior save intact.
      if (lastGood) localStorage.setItem(backupKey, lastGood);
      localStorage.setItem(cfg.key, raw);
      lastGood = raw;
      if (Save.status) status("");
      return true;
    } catch {
      status("Save failed · Check available storage. Retrying automatically.");
      return false;
    }
  };

  // Snapshot the real flight once, before unlocking anything. Keep a
  // detached copy so a trial can also be undone when storage is blocked.
  Save.checkpoint = function (game) {
    if (G.practice || G.DEV.godMode) return null;
    if (Save.save(game)) return parse(lastGood);
    try {
      return parse(encode(game));
    } catch {
      return null;
    }
  };

  Save.load = function () {
    if (G.practice) return null;
    protectedSlot = false;
    lastGood = null;
    status("");
    try {
      const raw = localStorage.getItem(cfg.key);
      const data = parse(raw);
      // A rollback must never replace a newer world with an older backup.
      if (!compatible(data)) {
        protectedSlot = true;
        status("Different save version · Original protected. This session will not save.");
        return null;
      }
      if (readable(data)) {
        lastGood = raw;
        return data;
      }
      const backup = localStorage.getItem(backupKey);
      if (raw == null && backup == null) return null;
      const recovered = parse(backup);
      if (readable(recovered)) {
        lastGood = backup;
        status("Recovered previous save · Recent changes may be missing.");
        return recovered;
      }
      status("Save unreadable · Original protected. This session will not save.");
    } catch {
      status("Storage unavailable · This session will not save.");
    }
    protectedSlot = true;
    return null;
  };

  Save.clear = function () {
    if (G.practice || G.DEV.godMode) return false;
    try {
      localStorage.removeItem(backupKey);
      localStorage.removeItem(cfg.key);
      protectedSlot = false;
      lastGood = null;
      status("");
      return true;
    } catch {
      status("Could not reset · Check access to storage.");
      return false;
    }
  };

  // Restore the carved density grid into a freshly-generated world.
  Save.applyDensity = function (world, b64, version = 3) {
    try {
      const u8 = b64decode(b64);
      if (version === 4) {
        if (world.density.length !== newCells || !validBlocks(u8)) return false;
        let pos = header;
        for (let i = 0, b = 0; i < newCells; i += block, b++) {
          if (!(u8[b >> 3] & (1 << (b & 7)))) continue;
          const n = Math.min(block, newCells - i);
          for (let j = 0; j < n; j++) world.density[i + j] = u8[pos++] / 255;
        }
        return true;
      }
      if (world.generator === 35 && u8.length === oldSide ** 2) {
        // The old square's corners were off-world padding. Copy only the
        // playable circle into the middle of the larger generated terrain.
        const mid = (oldSide - 1) / 2, centre = world.NX / 2;
        for (let y = -mid; y <= mid; y++) {
          const reach = Math.floor(Math.sqrt(mid * mid - y * y));
          const from = (mid + y) * oldSide + mid, to = world.idx(centre, centre + y);
          for (let x = -reach; x <= reach; x++) world.density[to + x] = u8[from + x] / 255;
        }
        return true;
      }
      if (u8.length !== world.density.length) return false;
      for (let i = 0; i < u8.length; i++) world.density[i] = u8[i] / 255;
      return true;
    } catch (e) {
      return false;
    }
  };

  Save.b64encode = b64encode;
  Save.b64decode = b64decode;
  G.Save = Save;
})(window.G);
