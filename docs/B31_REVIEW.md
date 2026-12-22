# CORE · Historical review of the rim prototype

> **Archive.** This records the b31 playtest at commit `31305c6`. Locations, screenshots, original line numbers and defects below belong to that build. The current game opens at a central dock. See the [current milestone record](../ROADMAP.md), [new first expedition](CORE_DESIGN_PROMPT.md) and [centre-out study](CENTRE_OUT_RESEARCH.md).

The old tests still matter. A successful trip must pay, a blurred shop must never conceal the required balance, a beam must respect a seal and resuming must never move a player's route. The new design tests those principles on several bearings. Use the original commit to reproduce historical failures.

**Build b31 · commit `31305c6` · 20 December 2026** · [Launch roadmap](../ROADMAP.md)

**The strongest moment is flying home through a tunnel you cut yourself.** The glowing contour turns into a route, the gaps show where you have been, and the cable snapping back onto BASE signals relief. Keep that sequence at the centre of the game. Give players a reason to remember a particular tunnel and choose to go back down it.

The amber display, ore motes, little mining bots and violet glassrock already give CORE a recognisable look. A buried signal that keeps pulsing beyond the reach of the laser is a good reason to build better equipment. Today a player can miss that signal entirely, struggle to buy the tool, or reach the centre with no authored payoff. Improving those three moments will do more for the game than another set of upgrades.

## What was tested

I inspected the game, UI, save format and service worker. I ran the local build in headless Chrome with a 390 × 844 touch viewport, flew out and back using drag input, operated menus, and tested save and reload. I used isolated browser profiles for offline tests and Node simulations for repeatable flight and economy checks. Position, inventory and equipment were set explicitly for the failure cases below.

These are prototype observations. Physical phones, the deployed site, a complete organic progression run and first-time players remain untested. The roadmap's player targets are proposals.

| Opening | First flight | BUILD at BASE |
|---|---|---|
| <img src="b31/opening.png" width="232" alt="Ship on top of BASE in an empty pocket with a hint to mine glowing veins"> | <img src="b31/flight.png" width="232" alt="Ship in a narrow amber tunnel with tiny charge and cargo bars and the range estimate against the terrain"> | <img src="b31/build.png" width="232" alt="Command Base menu with dim Factory and Shipyard buttons and costs"> |
| The toast asks for a target the scanner cannot show. | The tunnel is easy to trace. The return estimate blends into the rock. | The dimmed prices are the information a new player needs to plan a trip. |

## The first expedition

The opening says to mine glowing veins. The starting scanner reaches **60 units** inside a pocket cleared to **68**. It can reveal no solid ore at spawn. The ship points up, toward the rim, while the centre is below it. The 6.5-second hint says to steer on the left even though a drag anywhere works. In the touch test on seed 1, the return cable reconnected after a short trip with no banked minerals.

I repeated one simple route on **seeds 1–100**. Hold full stick inward from spawn, turn directly toward BASE after seven seconds outside its radius, then stop and let cargo settle for two seconds. End the attempt on brownout. This deliberately tests what happens if someone follows a direction without searching for a vein.

| Baseline | Result | Why it matters |
|---|---|---|
| Reached BASE under power | 93 of 100 | This short route usually gets home. |
| Banked at least 18 minerals, the Laser Power price | 55 of 100 | Even with a successful return, 38 trips fell short of the cheapest purchase. |
| Banked zero minerals | 28 of 100 | Crystals can still appear. The HUD can show no progress toward an affordable tool. |
| Median time away on successful returns | 14.7 seconds | Measure several trips and a purchase separately from one battery cycle. |
| Nearest unsealed wreck, straight line from BASE | 301–4,237 units, median 885 | The 240-unit beacon is easy to miss. Seed 3 puts the nearest unsealed wreck 2,786 units away. |

This sample measures route sensitivity. It cannot estimate how many people will succeed or enjoy the game. Keep a guaranteed seam just beyond the recharge boundary and a guided first signal. Preserve procedural variation everywhere else.

Source — [spawn and wreck placement](../js/game.js#L60-L103), [pocket and ore generation](../js/world.js#L48-L112), [scanner](../js/world.js#L545-L578), [controls](../js/input.js#L89-L126), [tuning](../js/config.js#L70-L205).

## Fix before expanding the world

### 1. A valid save can reopen to a frozen game

**Reproduced in Chrome.** On seed 1, save 20 units to the right of buried wreck 0, then reload. The pulse calculation can give Canvas a negative arc radius. Chrome threw `IndexSizeError` at [the beacon ring](../js/game.js#L883-L898) and the [next frame](../js/game.js#L51-L58) was never scheduled. Normalise the pulse phase into [0, 1). Test reload beside buried wrecks in every quadrant and require the clock and controls to keep working.

### 2. The only Shipyard can become inaccessible

**Reproduced in Chrome.** At spawn, supply 250 minerals and 8 crystals, buy the Shipyard without moving and close BUILD. Tapping the centre and pressing E both open BASE, including after saving and reloading. [Construction uses the ship position](../js/game.js#L175-L183) and [selection favours BASE on ties](../js/game.js#L565-L586). Reserve separate pads and give existing owners a Shipyard entry at BASE. Test stacked factories too.

### 3. The drill requirement can be bypassed

**Reproduced in simulation.** Seed 42, first sealed wreck, start 234 units above it facing down with Energy Capacity IV, Reserve Cells, Recharger and a full battery. Hold thrust at 60 steps per second. After about 43 seconds the wreck is selectable with no drill and the ship centre still in solid obsidian. [Movement slows in glass](../js/entities.js#L219-L242), the beam starts ahead of the hull and [salvage checks centre density and range](../js/game.js#L573-L600). Stop the hull and beam crossing intact glass. Require an open breach for both tap and E. Check Phase Drive, bots, drilling and reopening a drilled save.

### 4. Time home and the bank balance can mislead

**Reproduced in simulation.** The [HUD](../js/ui.js#L69-L84) divides distance by a speed cap of 180. From rest 900 units away, facing home in empty space, it predicts **5 seconds**. The starter ship takes **15.9 seconds** at 60 Hz just to enter the 150-unit recharge radius. [Drag](../js/entities.js#L225-L240) limits cruise speed to about 48. At full thrust with continuous laser contact, 300 charge buys 18.75 seconds away from power. Turns, rocks and passive equipment change the margin further.

Use a persistent home arrow and a conservative return warning tested against actual routes. Show uncertainty when the path is obstructed. With the Recharger and scanner III installed, also test sitting still at zero charge. The dark scanner still draws 6 per second against 4.8 restored.

Opening BASE also [pauses the player update](../js/game.js#L690-L696) that handles [unloading and charging](../js/entities.js#L348-L401). In a 60 Hz fixture, opening after one docking frame left 5.4 of 60 minerals banked for five seconds of shopping. Settle the haul on arrival and recharge while shopping. Verify the first purchase is affordable immediately.

### 5. Saves and offline play need recovery paths

- **Storage fixtures.** Invalid JSON behaves like a new game, missing `econ.levels` can throw, and a bad density payload can pair fresh terrain with old inventory. A failed write returns false silently. Pending and incoming ore are omitted. Validate before applying, retain a last good copy, prevent autosave over unreadable data, and reconcile ore once on load. Test storage denial, interruption during mining, a full hold and a failed migration. [Save format](../js/save.js#L21-L78) · [Restore](../js/game.js#L105-L146) · [Autosave](../js/game.js#L742-L746)
- **World changes.** Wreck flags depend on generation order. Version the generator and give objectives stable identities before adding zones. Preserve a b31 fixture with a drilled tunnel, salvaged wreck, inventory, factory and stacked Shipyard. Verify that the same places, bank and unlocks survive the update.
- **Offline startup.** On a fresh loopback origin in Chrome, wait for worker control, save, close the page and reopen offline. Navigation failed after one online visit. A separate profile with one extra online reload reopened successfully. [The worker](../sw.js#L5-L46) skips install-time caching and activation deletes every other cache name on the origin. Precache a complete build and rotate only CORE caches. Test a failed update with another app's cache present.

## What the player sees and hears

- **In flight**, seven counters occupy two rows at 390 px, while charge and cargo are tiny bars beside the ship. Move class, excavation and factory totals to BASE. Use that space for the objective, carried ore and return margin. Give tow a dedicated control showing the 50% loss, clear of BUILD. Keep the warning readable with flicker disabled. [HUD](../js/ui.js#L53-L83) · [Ship instruments](../js/game.js#L1405-L1454)
- **At BASE**, keep prices legible on disabled buttons. Show what a purchase will change, its shortfall and which discovery it helps reach. The glossary says any rock pays and Catalyst grows Influence. Default mining pays on veins and Ship Class is a developer setting. Tractor Beam still promises factory deposits. Match the text to the rules and keep focus stable during menu refresh. [Descriptions](../js/economy.js#L238-L249) · [Refresh](../js/ui.js#L143-L166)
- **In Settings**, one biome tap [replaces and saves the world](../js/game.js#L350-L368). Keep experiments, cheats and reseeding in a separate test profile. Give players sound, motion, text and control options plus a clearly confirmed reset.
- **For sound**, start with the difference between cutting rock and striking a paying seam. Make a faint wreck rhythm audible again at the sealed vault and at the finale. Pair every essential cue with a shape or pulse so the entire journey works muted.

<details>
<summary>Reproduce the fixed route on b31 with Node from the repository root</summary>

The snippet runs in a fresh Node process with no browser storage or rendering. It seeds particle randomness, uses the real simulation at 60 Hz and reports banked minerals including any deposited before departure. Save it as a temporary CommonJS script outside the game and run it from the project root.

```js
const path = require("node:path");
global.window = globalThis;
for (const file of ["util", "config", "world", "camera", "input", "economy", "entities", "save", "game"]) {
  require(path.resolve("js", file + ".js"));
}
G.UI = { toast() {}, setBuildEnabled() {}, setPrompt() {}, updateHUD() {} };
G.Save.save = () => true;
const times = [], distances = [];
let zero = 0, affordable = 0;
for (let seed = 1; seed <= 100; seed++) {
  Math.random = G.util.mulberry32(seed);
  const g = new G.Game();
  g.world = new G.World(seed);
  const { x, y } = g.world.basePos();
  g.base = new G.Base(x, y);
  const p = g.player = new G.Player(x, y);
  p.energy = g.stats.energyMax;
  g.genWrecks();
  distances.push(Math.min(...g.wrecks.filter(w => !w.sealed).map(w => Math.hypot(w.x - x, w.y - y))));
  g.cam = new G.Camera();
  g.input = Object.assign(new G.Input(), { joyActive: true, joyMag: 1, joyDir: Math.PI / 2 });
  let away = 0;
  for (let frame = 0; frame < 3600; frame++) {
    if (away >= 420) g.input.joyDir = Math.atan2(y - p.y, x - p.x);
    g.simulate(1 / 60, false);
    if (p.brownout) break;
    if (!p.nearBase) away++;
    else if (away) {
      times.push(away / 60);
      g.input.joyActive = false;
      for (let i = 0; i < 120; i++) g.simulate(1 / 60, false);
      break;
    }
  }
  if (g.state.minerals === 0) zero++;
  if (g.state.minerals >= G.CFG.cost.laserPower.minerals) affordable++;
}
function median(values) {
  values.sort((a, b) => a - b);
  return (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) / 2;
}
console.log({ returns: times.length, affordable, zero, seconds: median(times),
  closest: Math.min(...distances), median: median(distances), farthest: Math.max(...distances) });
```

</details>
