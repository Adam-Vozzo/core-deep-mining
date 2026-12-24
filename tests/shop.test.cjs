const { test } = require("node:test");
const assert = require("node:assert/strict");
const { G } = require("./helpers.cjs");

test("the shop names only missing resources and never rounds a purchase up to affordable", () => {
  const state = G.Economy.defaultState();
  const offer = { cost: G.Economy.cost("shipyard", 0), action: "Build" };
  state.minerals = 249.999;
  state.crystals = 6.75;
  assert.equal(G.UI.shopOffer(state, offer).reason, "Missing 0.01 minerals · 1.25 crystals");
  state.minerals = 250;
  state.crystals = 7;
  assert.equal(G.UI.shopOffer(state, offer).reason, "Missing 1 crystal");
  state.crystals = 8;
  assert.deepEqual(G.UI.shopOffer(state, offer), { kind: "ready", label: "Build" });
  G.Economy.pay(state, offer.cost);
  assert.equal(G.UI.shopOffer(state, offer).kind, "short");
});

test("salvage, installed equipment and full pads have distinct reasons independent of funds", () => {
  const state = G.Economy.defaultState();
  const offer = { cost: G.Economy.augmentDef("phaseDrive").cost, action: "Install" };
  Object.assign(state, offer.cost);
  assert.equal(G.UI.shopOffer(state, { ...offer, locked: true }).label, "Locked");
  assert.equal(G.UI.shopOffer(state, { ...offer, owned: "Installed" }).label, "Installed");
  assert.match(G.UI.shopOffer(state, { ...offer, noSpace: true }).reason, /BASE range/);
  state.catalyst = 2.5;
  assert.equal(G.UI.shopOffer(state, offer).reason, "Missing 2.5 catalyst");
});

test("every ship, structure, factory and augment tier uses the same affordability as checkout", () => {
  const prices = Object.values(G.Economy.UPGRADES).flat().map(d => G.Economy.cost(d.id, 0));
  for (const def of G.Economy.AUGMENTS) {
    for (let i = 0; i < G.Economy.augmentMax(def); i++) prices.push(G.Economy.augmentTierCost(def, i));
  }
  for (const cost of prices) {
    const state = { ...G.Economy.defaultState(), ...cost };
    assert.equal(G.UI.shopOffer(state, { cost }).kind, "ready");
    for (const [key, value] of Object.entries(cost)) {
      if (value === 0) continue;
      const short = { ...state, [key]: value - 0.1 };
      assert.equal(G.Economy.canPay(short, cost), false);
      assert.equal(G.UI.shopOffer(short, { cost }).kind, "short");
    }
  }
});
