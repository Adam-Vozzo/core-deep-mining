// Drive the real dock against the real campaign, with only enough DOM to hold it.
const { test } = require("node:test");
const assert = require("node:assert/strict");
global.location = { search: "" };
const { G } = require("./helpers.cjs");
for (const name of ["chart", "jobs", "dock"]) require("../js/" + name + ".js");
const { Dock, UI, Economy: Eco } = G;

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

test("every building opens the same dock at its own page, with a way back", () => {
  const g = start();
  heard(g);
  bank(g, 900, 40);
  UI.openPanel("base", g.base, g);
  assert.deepEqual([UI.tab, UI.page], ["expedition", null]);
  assert.deepEqual(UI.el.tabs.children.map(n => n.textContent), ["Expedition", "Ship", "Station"]);
  assert.equal(document.activeElement, UI.el.close);
  assert.ok(g.buyUpgrade("shipyard") && g.buyUpgrade("factory") && g.buyUpgrade("factory"));

  UI.openPanel("shipyard", g.shipyard, g);
  assert.deepEqual([UI.tab, UI.page], ["ship", "equipment"]);
  assert.match(text("veinScanner"), /Vein Scanner/);
  press("page:");
  assert.equal(UI.page, null);
  assert.equal(document.activeElement.dataset.do, "page:equipment");

  UI.openPanel("factory", g.factories[1], g);
  assert.deepEqual([UI.tab, UI.page], ["station", "factory:1"]);
  assert.match(list().innerHTML, /Factory 2</);
  press("buy:botRange:1");
  assert.deepEqual(g.factories.map(f => f.levels.botRange), [0, 1]);
  press("page:");
  assert.equal(document.activeElement.dataset.do, "page:factory:1");
  // The tab itself is also a way out of a deeper page.
  press("page:factory:0");
  UI.el.tabs.children[2].listeners.click[0]();
  assert.equal(UI.page, null);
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
  assert.match(text("cargo"), /Leaves 360 ◈ · 12 ✦\. Drill stays funded/);
  assert.match(text("cruiseDrive"), /Leaves 308 ◈ · 12 ✦\. Drill then needs 52 ◈ more/);
  assert.match(text("cargo"), /Hold 300 → to 480/);
  const cargo = Eco.cost("cargo", 0).minerals;
  press("buy:cargo");
  assert.equal(g.state.minerals, 388 - cargo);
  assert.equal(document.activeElement.dataset.do, "buy:cargo");
  // A gap that existed before the purchase still counts.
  bank(g, 100, 0);
  UI.refresh(g);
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
  for (const [tab, page] of [["expedition", null], ["ship", null], ["ship", "equipment"], ["station", null], ["station", "factory:0"]]) {
    UI.openPanel("base", g.base, g);
    Object.assign(UI, { tab, page });
    UI.refresh(g);
    for (const node of list().parse()) if (node.dataset.offer) seen.add(node.dataset.offer);
  }
  const expected = [...Eco.UPGRADES.ship, ...Eco.UPGRADES.factory, ...Eco.UPGRADES.structures.filter(d => !d.dev), ...Eco.AUGMENTS].map(d => d.id);
  assert.deepEqual(expected.filter(id => !seen.has(id)), []);
});

test("equipment needs a yard, and an unheard survey bot has no position", () => {
  const g = start();
  bank(g, 5000, 200);
  UI.openPanel("base", g.base, g);
  assert.match(list().innerHTML, /last seen south(west|east)/i);
  assert.equal(list().querySelector('[data-do="pin:rescue"]'), null);
  assert.ok(!list().innerHTML.includes("Bot 04"));
  Object.assign(UI, { tab: "ship", page: "equipment" });
  UI.refresh(g);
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
  press("pin:search:" + b.id);
  assert.equal(g.mission.pin, "search");
  assert.equal(G.Expedition.searchTarget(g).id, b.id);
  press("pin:search:" + b.id);
  assert.equal(g.mission.pin, null);
  UI.el.tabs.children[2].listeners.click[0]();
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
