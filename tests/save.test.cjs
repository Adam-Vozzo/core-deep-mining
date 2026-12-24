const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { G, makeGame } = require("./helpers.cjs");

const key = G.CFG.save.key;
const backup = key + ".backup";
const defaults = { ...G.DEV };
let slots;

beforeEach((t) => {
  Object.assign(G.DEV, defaults);
  t.mock.method(G.UI, "toast", () => {});
  slots = new Map();
  global.localStorage = {
    getItem: (k) => slots.get(k) ?? null,
    setItem: (k, v) => slots.set(k, v),
    removeItem: (k) => slots.delete(k),
  };
  assert.equal(G.Save.load(), null);
  assert.equal(G.Save.status, "");
});

test("a mid-haul reload keeps player ore, bot ore, overflow and salvaged identities", () => {
  const game = makeGame(42);
  game.player.y += 240;
  game.player.collect(game, 0, 0, 21.5, 3, 0);
  game.addPickup(10, 15, 33, 2, 1);
  game.spawnFactory(0, game.base.y + 80);
  const f = game.factories[0];
  const bot = new G.Bot(f.x, f.y, f, f.seed);
  bot.carry = { m: 8, c: 1, k: 0 };
  f.bots.push(bot);
  game.wrecks[2].salvaged = true;
  assert.ok(G.Save.save(game));
  const data = G.Save.load();
  data.wrecksSalvaged.fill(false); // IDs must take precedence over old array positions.
  const next = new G.Game();
  next.loadFrom(data);
  assert.equal(next.world.seed, 42);
  assert.equal(next.player.nearBase, false);
  assert.deepEqual(next.player.cargo, game.player.cargo);
  assert.deepEqual(next.pickups, game.pickups);
  assert.deepEqual(next.factories[0].bots[0].carry, bot.carry);
  assert.deepEqual(next.wrecks.filter(w => w.salvaged).map(w => w.id), [game.wrecks[2].id]);
  assert.equal(next.state.minerals, 0);
});

test("b31 v3 keeps a drilled world, purchases and wreck flags without enabling cheats", () => {
  const game = makeGame();
  game.world.density[400] = 0;
  game.state.augments.plasmaDrill = true;
  game.player.angle = -0.4;
  game.wrecks[0].salvaged = true;
  assert.ok(G.Save.save(game));
  const old = JSON.parse(slots.get(key));
  for (const name of ["generator", "salvagedIds", "pickups"]) delete old[name];
  old.dev.infiniteEnergy = true;
  old.dev.allAugments = true;
  slots.set(key, JSON.stringify(old));
  const restored = new G.Game();
  restored.loadFrom(G.Save.load());
  assert.equal(restored.player.angle, -0.4);
  assert.equal(restored.world.density[400], 0);
  assert.ok(restored.stats.plasmaDrill && restored.wrecks[0].salvaged);
  restored.toggleDev("infiniteEnergy");
  restored.setBiome("dense");
  assert.ok(!G.DEV.infiniteEnergy && !G.DEV.allAugments);
  assert.equal(restored.world.seed, 1);
  assert.ok(G.Save.save(restored));
  assert.equal(JSON.parse(slots.get(backup)).v, 3);
  assert.equal(JSON.parse(slots.get(key)).generator, 31);
  assert.equal(restored.world.starter, undefined);
});

test("an interrupted primary recovers the previous full snapshot and never rotates corrupt data", () => {
  const game = makeGame();
  game.state.minerals = 22;
  assert.ok(G.Save.save(game));
  const first = slots.get(key);
  game.state.minerals = 31;
  assert.ok(G.Save.save(game));
  slots.set(key, slots.get(key).slice(0, 120));
  const recovered = G.Save.load();
  assert.equal(recovered.econ.minerals, 22);
  assert.match(G.Save.status, /Recovered/);
  const next = new G.Game();
  next.loadFrom(recovered);
  assert.ok(G.Save.save(next));
  assert.ok(slots.get(backup) === first);
  assert.equal(G.Save.load().econ.minerals, 22);
});

test("loading a b32 opening restores its marker and mined cells without paying twice", () => {
  const game = new G.Game();
  game.startNew(1);
  const mark = game.starterTarget();
  const got = game.world.carve(mark.x, mark.y, 10, 5);
  game.player.y = mark.y - 70;
  game.player.cargo.m = got.minerals * game.stats.yield;
  game.settleCargo();
  assert.equal(game.firstTrip(), "home");
  assert.ok(game.player.cargo.m > 0);
  assert.ok(G.Save.save(game));
  const restored = new G.Game();
  restored.loadFrom(G.Save.load());
  assert.equal(restored.world.generator, 32);
  assert.deepEqual(restored.starterTarget(), game.starterTarget());
  assert.notDeepEqual(restored.starterTarget(), mark);
  assert.equal(restored.world.carve(mark.x, mark.y, 10, 5).minerals, 0);
  assert.equal(restored.player.cargo.m, game.player.cargo.m);
  assert.equal(restored.firstTrip(), game.firstTrip());
});

test("an unrecognised schema or generator is preserved even with a readable older backup", () => {
  const game = makeGame();
  assert.ok(G.Save.save(game));
  slots.set(backup, slots.get(key));
  for (const newer of [{ v: 4 }, { v: 3, generator: G.CFG.save.generator + 1 }]) {
    const raw = JSON.stringify(newer);
    slots.set(key, raw);
    assert.equal(G.Save.load(), null);
    assert.match(G.Save.status, /version/);
    assert.equal(G.Save.save(game), false);
    assert.equal(slots.get(key), raw);
  }
});

test("an unreadable grid cannot be overwritten by an autosave before reset", () => {
  const game = makeGame();
  assert.ok(G.Save.save(game));
  const data = JSON.parse(slots.get(key));
  const raw = JSON.stringify({ ...data, density: "!".repeat(data.density.length) });
  slots.set(key, raw);
  assert.equal(G.Save.load(), null);
  assert.match(G.Save.status, /protected/);
  assert.equal(G.Save.save(game), false);
  assert.ok(slots.get(key) === raw);
  assert.ok(G.Save.clear());
  assert.equal(slots.size, 0);
  assert.ok(G.Save.save(game));
});

test("a failed primary write leaves the last save intact and can be retried", (t) => {
  const game = makeGame();
  assert.ok(G.Save.save(game));
  const first = slots.get(key);
  const fail = t.mock.method(localStorage, "setItem", (k, v) => {
    if (k === key) throw Error("quota");
    slots.set(k, v);
  });
  game.state.minerals = 57;
  assert.equal(G.Save.save(game), false);
  assert.ok(slots.get(key) === first && slots.get(backup) === first);
  assert.match(G.Save.status, /Save failed/);
  fail.mock.restore();
  assert.ok(G.Save.save(game));
  assert.equal(G.Save.status, "");
  assert.equal(G.Save.load().econ.minerals, 57);
});

test("denied reads disable writes for the session even if access returns", (t) => {
  const fail = t.mock.method(localStorage, "getItem", () => { throw Error("denied"); });
  assert.equal(G.Save.load(), null);
  assert.match(G.Save.status, /unavailable/);
  fail.mock.restore();
  assert.equal(G.Save.save(makeGame()), false);
  assert.equal(slots.size, 0);
});
