// Drive the real dock against the real campaign, with only enough DOM to hold it.
const { test } = require("node:test");
const assert = require("node:assert/strict");
global.location = { search: "" };
const { G } = require("./helpers.cjs");
for (const name of ["chart", "jobs", "ship-model", "station-model", "dock-display", "dock"]) require("../js/" + name + ".js");
const { Dock, UI, Economy: Eco } = G;

test("the two possible last sightings stay on opposite sides of the seam without a precise fix", () => {
  const g = start();
  UI.openPanel("base", g.base, g);
  for (const sign of [-1, 1]) {
    g.mission.bot.x = sign * 140;
    UI.refresh(g);
    const side = id => list().querySelector('[data-port="' + id + '"]').attributes.class.split(" ")[1];
    assert.equal(side("signal"), sign < 0 ? "left" : "right");
    assert.notEqual(side("seam"), side("signal"));
    const mark = list().innerHTML.match(/data-link="signal" data-pos="([^"]+)"/)[1];
    g.mission.bot.x *= 2;
    UI.refresh(g);
    assert.ok(list().innerHTML.includes('data-link="signal" data-pos="' + mark + '"'));
    assert.equal(list().querySelector('[data-do="pin:rescue"]'), null);
  }
});

test("the active system and its inspector quote the same purchase, including in God Mode", t => {
  const g = start();
  t.after(() => { G.DEV.godMode = false; });
  UI.openPanel("base", g.base, g);
  UI.el.tabs.children[1].listeners.click[0]();
  press("port:cargo");
  const buttons = () => list().querySelectorAll('button[data-do="buy:cargo"]');
  assert.deepEqual(buttons().map(b => b.disabled), [true, true]);
  bank(g, 28);
  UI.refresh(g);
  assert.deepEqual(buttons().map(b => b.disabled), [false, false]);
  press("buy:cargo");
  assert.equal(g.state.levels.cargo, 1);
  assert.equal(g.state.minerals, 0);
  G.DEV.godMode = true;
  g.recomputeStats();
  UI.refresh(g);
  assert.deepEqual(buttons().map(b => b.disabled), [false, false]);
  assert.doesNotMatch(list().innerHTML, /NaN|Infinity/);
  assert.ok(UI.el.balances.every(el => el.textContent === "∞"));
  press("item:siphon");
  assert.match(text("siphon"), /Free to test/);
  press("buy:siphon");
  assert.equal(Eco.ownsAugment(g.state, "siphon"), true);
  assert.equal(g.state.minerals, 0);
});

class Node {
  constructor(html = "") {
    this._html = html;
    this.dataset = {};
    this.style = {};
    this.attributes = {};
    this.listeners = {};
    this.children = [];
    this.textContent = "";
    this.scrollTop = 0;
    const names = new Set();
    this.classList = { add: n => names.add(n), remove: n => names.delete(n), contains: n => names.has(n),
      toggle: (n, on = !names.has(n)) => on ? names.add(n) : names.delete(n) };
  }
  set innerHTML(html) {
    this._html = html;
    this.children = [];
    this.nodes = null;
  }
  get innerHTML() { return this._html; }
  // Buttons, rows and readouts are the only parts dock.js looks up.
  parse() {
    if (this.nodes) return this.nodes;
    this.nodes = [];
    for (const m of this._html.matchAll(/<(button|article|strong|b|span|div)\b([^>]*)>([^<]*)/g)) {
      const node = new Node();
      node.tag = m[1];
      node.at = m.index;
      node.end = m[1] === "article" ? this._html.indexOf("</article>", m.index) : m.index;
      node.textContent = m[3];
      node.disabled = / disabled\b/.test(m[2]);
      for (const a of m[2].matchAll(/([\w-]+)="([^"]*)"/g)) {
        const value = a[2].replace(/&#(\d+);/g, (_, c) => String.fromCharCode(c));
        node.attributes[a[1]] = value;
        if (a[1].startsWith("data-")) node.dataset[a[1].slice(5)] = value;
      }
      node.list = this;
      this.nodes.push(node);
    }
    return this.nodes;
  }
  querySelectorAll(query) {
    if (query === ".dock-back button") return this.parse().filter(n => n.dataset.do === "page:");
    const [, tag, key, value] = query.match(/^(\w*)(?:\[data-([\w-]+)(?:="(.*)")?\])?$/);
    return this.parse().filter(n => (!tag || n.tag === tag) && (!key || key in n.dataset) && (value == null || n.dataset[key] === value));
  }
  querySelector(query) {
    if (query === ".active") return this.children.find(n => / active/.test(n.className)) || null;
    return this.querySelectorAll(query)[0] || null;
  }
  contains(other) { return this === other || other.list === this || (other.list === this.list && other.at > this.at && other.at < this.end); }
  compareDocumentPosition(other) { return other.at > this.at ? 4 : 2; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  appendChild(node) { this.children.push(node); }
  setAttribute(key, value) { this.attributes[key] = String(value); }
  getAttribute(key) { return this.attributes[key] ?? null; }
  removeAttribute(key) { delete this.attributes[key]; }
  closest() { return this; }
  scrollIntoView() {}
  focus() { document.activeElement = this; }
}

function start(seed = 73) {
  const g = new G.Game(), byId = {};
  global.document = { body: new Node(), createElement: () => new Node(), getElementById: id => byId[id] ||= new Node(), activeElement: null };
  UI.close = close;
  g.cam = new G.Camera();
  g.input = new G.Input();
  g.iw = 240;
  g.ih = 519;
  UI.open = false;
  UI.init(g);
  document.getElementById("signal").firstElementChild = new Node();
  document.getElementById("signal").lastElementChild = new Node();
  g.startNew(seed);
  g.player.nearBase = true;
  G.UI.toast = () => {};
  return g;
}
const close = UI.close;
const bank = (g, minerals, crystals = 0, catalyst = 0) => Object.assign(g.state, { minerals, crystals, catalyst });
const list = () => UI.el.list;
const offers = id => list().parse().filter(n => n.dataset.offer === id);
const text = id => {
  const row = list().querySelector('[data-row="' + id + '"]');
  return row && list().innerHTML.slice(row.at, row.end).replace(/<[^>]+>/g, " ").replace(/&#(\d+);/g, (_, c) => String.fromCharCode(c)).replace(/\s+/g, " ").trim();
};
function press(command) {
  const node = list().querySelector('button[data-do="' + command + '"]');
  assert.ok(node && !node.disabled, command + " is available");
  list().listeners.click[0]({ target: node });
}
function heard(g) {
  g.state.levels.laserPower = 1;
  g.mission.heard = true;
  g.recomputeStats();
}

test("each building selects its system and the dock remembers it across tabs", () => {
  const g = start();
  heard(g);
  bank(g, 900, 40);
  UI.openPanel("base", g.base, g);
  assert.deepEqual([UI.tab, UI.page], ["expedition", null]);
  assert.deepEqual(UI.el.tabs.children.map(n => n.textContent), ["Expedition", "Ship", "Station"]);
  assert.equal(document.activeElement, UI.el.close);
  assert.ok(g.buyUpgrade("shipyard") && g.buyUpgrade("factory") && g.buyUpgrade("factory"));

  UI.openPanel("shipyard", g.shipyard, g);
  assert.deepEqual([UI.tab, UI.page], ["ship", null]);
  assert.match(text("veinScanner"), /Vein Scanner/);
  press("port:drive");
  UI.el.tabs.children[0].listeners.click[0]();
  UI.el.tabs.children[1].listeners.click[0]();
  assert.match(text("cruiseDrive"), /Cruise Drive/);

  UI.openPanel("factory", g.factories[1], g);
  assert.deepEqual([UI.tab, UI.page], ["station", null]);
  assert.match(list().innerHTML, /Factory 2</);
  press("port:factory");
  press("item:botRange");
  press("buy:botRange:1");
  assert.deepEqual(g.factories.map(f => f.levels.botRange), [0, 1]);
  assert.equal(document.activeElement.dataset.do, "buy:botRange:1");
  press("page:factory:0");
  UI.el.tabs.children[0].listeners.click[0]();
  UI.el.tabs.children[2].listeners.click[0]();
  assert.ok(list().querySelector('button[data-do="buy:botRange:0"]'));
  UI.close();
  assert.equal(document.getElementById("modal-card").classList.contains("dock"), false);
});

test("the drill project quotes and charges one combined price", () => {
  const g = start();
  heard(g);
  bank(g, 292, 12);
  UI.openPanel("base", g.base, g);
  assert.match(text("plasmaDrill"), /Shipyard \+ Plasma Drill.*◈ 360.*✦ 8.*Need 68 ◈/);
  assert.equal(offers("plasmaDrill")[0].disabled, true);
  bank(g, 388, 12);
  UI.refresh(g);
  press("buy:plasmaDrill");
  assert.ok(g.shipyard && g.stats.plasmaDrill);
  assert.deepEqual([g.state.minerals, g.state.crystals], [28, 4]);
  assert.match(UI.el.sub.textContent, /28 ◈ · 4 ✦ left/);
  assert.equal(g.buyDrillProject(), false);
  assert.equal(g.state.minerals, 28);
});

test("a yard that already exists is deducted from the project", () => {
  const g = start();
  heard(g);
  bank(g, 400, 8);
  UI.openPanel("base", g.base, g);
  UI.el.tabs.children[2].listeners.click[0]();
  assert.match(text("shipyard"), /Leaves 280 ◈ · 8 ✦\. Drill stays funded/);
  press("buy:shipyard");
  assert.equal(g.state.minerals, 280);
  UI.el.tabs.children[0].listeners.click[0]();
  assert.doesNotMatch(text("plasmaDrill"), /Shipyard \+/);
  assert.match(text("plasmaDrill"), /◈ 240/);
  press("buy:plasmaDrill");
  assert.deepEqual([g.state.minerals, g.state.crystals], [40, 0]);
});

test("optional refits state what is left and the exact drill gap", () => {
  const g = start();
  heard(g);
  bank(g, 388, 12);
  UI.openPanel("base", g.base, g);
  UI.el.tabs.children[1].listeners.click[0]();
  press("port:cargo");
  assert.match(text("cargo"), /Leaves 360 ◈ · 12 ✦\. Drill stays funded/);
  press("port:drive");
  assert.match(text("cruiseDrive"), /Leaves 308 ◈ · 12 ✦\. Drill then needs 52 ◈ more/);
  press("port:cargo");
  assert.match(text("cargo"), /Hold 300 → to 480/);
  const cargo = Eco.cost("cargo", 0).minerals;
  press("buy:cargo");
  assert.equal(g.state.minerals, 388 - cargo);
  assert.equal(document.activeElement.dataset.do, "buy:cargo");
  // A gap that existed before the purchase still counts.
  bank(g, 100, 0);
  UI.refresh(g);
  press("port:survey");
  assert.match(text("homeNav"), /Drill then needs 284 ◈ · 8 ✦ more/);
  bank(g, 23.999, 0);
  UI.refresh(g);
  assert.match(text("homeNav"), /Need 0\.01 ◈/);
  assert.equal(offers("homeNav")[0].disabled, true);
});

test("the power preview shown before payment is the power preview after it", () => {
  const g = start();
  heard(g);
  bank(g, 5000, 200);
  assert.ok(g.buyUpgrade("shipyard"));
  for (const id of ["energyCap", "veinScanner", "flashlight", "recharger", "reserveCells"]) {
    const promised = Dock.preview(g.state, id).filter(r => r.id === "thrust" || r.id === "cut");
    const before = Eco.powerPreview(g.state);
    assert.ok(Eco.augmentDef(id) ? g.buyAugment(id) : g.buyUpgrade(id));
    const after = Eco.powerPreview(g.state);
    for (const key of ["thrust", "cut"]) {
      const row = promised.find(r => r.id === key);
      assert.deepEqual([before[key], after[key]], row ? [row.value, row.next] : [after[key], after[key]], id + " " + key);
    }
  }
});

test("any owned scanner tier can be selected, stored and restored for free", () => {
  const g = start();
  heard(g);
  bank(g, 5000, 200);
  assert.ok(g.buyUpgrade("shipyard") && g.buyAugment("veinScanner") && g.buyAugment("veinScanner"));
  const paid = structuredClone([g.state.minerals, g.state.crystals]);
  UI.openPanel("shipyard", g.shipyard, g);
  assert.equal(list().querySelector('button[data-do="equip:veinScanner:3"]'), null);
  for (const level of [0, 1, 2]) {
    press("equip:veinScanner:" + level);
    assert.equal(Eco.activeLevel(g.state, "veinScanner"), level);
    assert.equal(Eco.augmentLevel(g.state, "veinScanner"), 2);
    const node = document.activeElement;
    assert.equal(node.dataset.do, "equip:veinScanner:" + level);
    assert.equal(node.attributes["aria-pressed"], "true");
    assert.match(node.attributes["aria-label"], new RegExp(Eco.powerPreview(g.state).thrust + "s at full thrust"));
  }
  assert.deepEqual([g.state.minerals, g.state.crystals], paid);
  // The next tier is still for sale beside the switch.
  assert.equal(offers("veinScanner").filter(n => n.tag === "button").length, 1);
});

test("every sellable item keeps its offer ID somewhere in the dock", () => {
  const g = start();
  heard(g);
  bank(g, 0, 0);
  g.state.unlocked = Object.fromEntries(Eco.SPECIAL_AUGMENTS.map(id => [id, true]));
  g.spawnFactory(80, 0);
  const seen = new Set();
  UI.openPanel("base", g.base, g);
  const record = () => {
    for (const node of list().parse()) if (node.dataset.offer) seen.add(node.dataset.offer);
    assert.equal(list().querySelectorAll("[data-row]").length, 1);
    assert.doesNotMatch(list().innerHTML, /data-pos="undefined"|NaN/);
  };
  for (let i = 0; i < 3; i++) {
    UI.el.tabs.children[i].listeners.click[0]();
    for (const n of list().querySelectorAll("[data-port]")) {
      press("port:" + n.dataset.port);
      record();
      for (const item of list().querySelectorAll("button").filter(b => b.dataset.do.startsWith("item:"))) {
        press(item.dataset.do);
        record();
      }
    }
  }
  const expected = [...Eco.UPGRADES.ship, ...Eco.UPGRADES.factory, ...Eco.UPGRADES.structures.filter(d => !d.dev), ...Eco.AUGMENTS].map(d => d.id);
  assert.deepEqual(expected.filter(id => !seen.has(id)), []);
});

test("equipment needs a yard, and an unheard survey bot has no position", () => {
  const g = start();
  bank(g, 5000, 200);
  UI.openPanel("base", g.base, g);
  press("port:signal");
  assert.match(list().innerHTML, /last seen south(west|east)/i);
  assert.equal(list().querySelector('[data-do="pin:rescue"]'), null);
  assert.ok(!list().innerHTML.includes("Bot 04"));
  UI.el.tabs.children[1].listeners.click[0]();
  press("port:cargo");
  press("item:tractor");
  assert.match(text("tractor"), /Needs Shipyard/);
  assert.equal(list().querySelector('[data-do="buy:tractor"]'), null);
  Dock.act(g, "buy:tractor");
  assert.equal(g.state.minerals, 5000);
});

test("calls and outposts are tracked by hull from the dock", () => {
  const g = start();
  heard(g);
  g.mission.rescued = true;
  const [a, b, c] = g.wrecks;
  g.mission.heardIds = [a.id, b.id];
  g.mission.outposts = [{ id: c.id, x: c.x, y: c.y }];
  UI.openPanel("base", g.base, g);
  press("port:signal");
  press("item:" + b.id);
  press("pin:search:" + b.id);
  assert.equal(g.mission.pin, "search");
  assert.equal(G.Expedition.searchTarget(g).id, b.id);
  press("pin:search:" + b.id);
  assert.equal(g.mission.pin, null);
  UI.el.tabs.children[2].listeners.click[0]();
  press("port:network");
  press("pin:outpost:" + c.id);
  assert.equal(g.mission.pin, "outpost");
  assert.match(UI.el.sub.textContent, /^Tracking /);
});

test("jobs are assigned by ID and recalled from the factory page", t => {
  const g = start();
  heard(g);
  g.spawnFactory(80, 0);
  const calls = [], jobs = G.Jobs;
  let active = false;
  G.Jobs = {
    describe: () => ({ title: active ? "Seam" : "Ready <b>", detail: "Line one\nLine two", active, available: active ? [] : [{ id: "seam:4:2", name: "East seam", detail: "2 loads" }] }),
    assign(game, factory, id) { calls.push(id); active = id !== null; return true; },
  };
  t.after(() => { G.Jobs = jobs; });
  UI.openPanel("factory", g.factories[0], g);
  assert.ok(!list().innerHTML.includes("Ready <b>"));
  press("job:0:seam:4:2");
  assert.equal(UI.el.sub.textContent, "Assigned · East seam");
  assert.equal(document.activeElement.dataset.do, "job:0:");
  press("job:0:");
  assert.deepEqual(calls, ["seam:4:2", null]);
});

test("held Enter cannot repeat a purchase", () => {
  const g = start();
  UI.openPanel("base", g.base, g);
  let stopped = 0;
  const send = repeat => list().listeners.keydown[0]({ key: "Enter", repeat, preventDefault: () => stopped++ });
  send(false);
  send(true);
  assert.equal(stopped, 1);
});

test("the battery readout follows charging without rebuilding the page", () => {
  const g = start();
  UI.openPanel("base", g.base, g);
  UI.el.tabs.children[1].listeners.click[0]();
  const node = list().querySelector('[data-value="charge"]');
  g.player.energy = 123.7;
  UI.updateHUD(g);
  assert.equal(node.textContent, "123 / 300");
  assert.equal(list().querySelector('[data-value="charge"]'), node);
});

test("worlds without a campaign keep their separate shops", () => {
  const g = start();
  g.mission = null;
  UI.openPanel("base", g.base, g);
  assert.equal(UI.panel, "base");
  assert.equal(UI.el.title.textContent, "COMMAND BASE");
  assert.deepEqual(UI.el.tabs.children.map(n => n.textContent), ["Ship", "Structures"]);
  assert.ok(list().children.some(n => n.dataset.offer === "laserPower"));
  UI.openPanel("shipyard", null, g);
  assert.ok(list().children.some(n => n.dataset.offer === "plasmaDrill"));
});
