# CORE · The case for a central BASE

**Design research and flight study · 20 December 2026 · b34**

**Recommendation — Test a central BASE in the current 5,200-unit-wide disc.** Keep one easy first bearing. After the first deposit, let the player decide which tunnel to start, then give them a reason to connect two tunnels. The payoff is bringing a stranded ship home through a shortcut they made.

The experiment supports the geometry and the first leg. It also shows that reversing the ore gradient alone leaves an unreliable middle game. **Decision adopted in b35.** The [roadmap](../ROADMAP.md), [demo brief](CORE_DESIGN_PROMPT.md) and [campaign](GAME_DESIGN.md) now use the centre. The study below preserves the b34 control and the simple reversed layout so later teams can reproduce the comparison.

### What changed after the study

- The new [generator](../js/world.js) reserves the relay, crystal branch and sealed chamber. Ordinary wrecks stay out of the first 710 units. Five geological regions overlap. The old rim profiles still use their original terrain.
- The [prototype](../js/expedition.js) pays a one-time relay cache, supports either order at the fork and lets 04 follow a real return path. The separate outward slot stores its map, link and current return waypoints.
- A second, scripted b35 check aimed directly at each marked crystal cut with Laser Power I, turning at a full hold or 521 units. Across seeds 1–100 at 30, 60 and 120 Hz, 94 seeds per rate paid for the drill in two crystal trips and six took three. These targeted trips used the new deposits. The straight b34 probes below did not seek deposits. [Current end-to-end tests](../tests/expedition.test.cjs) exercise four representative flights through the purchase, link and reload. [Human observation](PLAYTEST.md) remains the decision point for enjoyment.

## Why revisit it?

In b30 (`d9061b5`), the player started at the origin on a disc with the same 2,600-unit radius. Build 31 (`ea2fff1`) moved BASE to the rim alongside changes to ore rewards, obsidian, banking and emergency tows. A rollback would lose those improvements. In the b34 control, BASE sits at `(0, −2236)`. Travel 364 units north and you reach the boundary. Travel the same distance south and you are heading toward better ore. The planet quietly tells the player which way to go.

A central dock gives every bearing the same room to grow. That helps if the game is about **discovering a place worth returning to**. The rim has an advantage if the game is about one relentless descent. The rescue and the tunnels are the stronger reason to play CORE, so I would test the centre first.

## What Valheim actually does

### The developers tried both directions

In a [Game*Spark interview, in Japanese](https://www.gamespark.jp/article/2025/11/03/159065.html?pickup_list_click4=true), Iron Gate creative lead Robin Eyre describes an early design that sent players from the edge of an island towards the middle. The team worried a predetermined destination would undermine exploration. They moved the opening near the centre and made the wider world the unknown. Eyre also describes how separate islands and sea travel made it easier to arrange distinct habitats, and how conspicuous threats and environmental conditions signal readiness. This is a developer account of the reasoning. It does not establish that either layout always wins.

For CORE, the equivalent of stepping onto a boat could be lighting a relay and suddenly being able to explore **sideways**, past the point where you used to turn around. The equivalent of an island is a pocket of interconnected caverns surrounded by more expensive rock. A pilot can always try to cut a better crossing.

### Four systems work together

1. **A recognisable world with variable routes.** In a [six-seed survey of Valheim 1.0.17](https://wiki.supercraft.host/wiki/valheim/seed_map_gallery/), the starting stones were 3–344 m from the centre of a disc roughly 10 km in radius. The nearest Black Forest was 201–529 m from spawn, the nearest Swamp 1,660–1,997 m. Those are straight-line samples, sometimes across water. A consistent beginning can lead to dramatically different journeys. CORE can put BASE exactly at the origin because it can clear its own starting pocket.
2. **Overlapping ranges of possibility.** A [community breakdown](https://metabot.gg/en/valheim/map) and [seed measurements](https://wiki.supercraft.host/wiki/valheim/seed_map_gallery/) put Swamp roughly 2–6 km from the centre and Plains roughly 3–8 km out. Terrain height, coherent noise and the order of biome checks determine which eligible habitat occupies a particular spot. Mountains can interrupt the progression, oceans change travel cost, and the far north and south have distinct identities. Treat the thresholds as community estimates. The [1.0 release notes](https://store.steampowered.com/news/posts/?appgroupname=Valheim&appids=892970&enddate=1789132141&feed=steam_community_announcements) even allow variations of earlier habitats at the edges.
3. **Important places get a separate placement pass.** [Jötunn’s community technical documentation](https://valheim-modding.github.io/Jotunn/tutorials/zones.html) describes 64 m zones, prioritised location candidates, tests for biome, distance, height, slope and spacing, then local detail when a player approaches. Requested locations can fail to fit. For CORE, place mission sites before incidental wrecks, reserve turning room and verify an approach. CORE's smaller grid can stay fully generated. Streaming can wait.
4. **Clues turn geography into goals.** The first Vegvisir marks an altar from the starting area. Later ones are discovered in places such as ruins or burial chambers. Trophies taken back to the starting stones unlock powers. [Boss and marker guide](https://mobalytics.gg/gamebase/guides/valheim-boss-guide). A clue can tell a pilot that someone is alive beyond a fault while leaving the shape of the tunnel and its contents unknown. Docking with that pilot should visibly change BASE.

### How progression steers you

| Valheim example | What it lets a player do | CORE application |
|---|---|---|
| Eikthyr's antlers and the pickaxe | Start working copper and tin efficiently after seeing the forest | Notice a crystal seam first. With the right cutter, break a whole linked vein using the same steering input. |
| The Elder's key and Swamp crypts | Explore a region before unlocking particular interiors | Put obsidian around 04's room and selected vaults. Leave a route around each one. |
| Bonemass's Wishbone and buried silver | Read an existing landscape in a new way | Let 04 identify a buried freight siding in a familiar cave. Give the player a reason to fly back there. |
| Mountain cold, Mistlands visibility and the sea crossing into Ashlands | Prepare for a different travel problem | Preview a hot channel from shelter. A shield buys time, while diverting the vent leaves a safe crossing for a tow. |
| Regular portals restrict ore, later Stone Portals can carry it | Give the heavy return journey value, then let players retire familiar work | Charge away from BASE. Keep the big deposit at home. Once a passage has been mastered, let repaired guide lights speed up empty outbound travel. |

The examples follow [Iron Gate’s progression and Ashlands guidance](https://www.valheimgame.com/support/getting-ready-for-the-ashlands/), [PC Gamer’s 1.0 progression walkthrough](https://www.pcgamer.com/games/survival-crafting/valheim-biome-order/), [its account of a silver haul](https://www.pcgamer.com/games/survival-crafting/valheim-review/) and [EIP's Stone Portal guide](https://eip.gg/valheim/guides/how-to-craft-and-use-portals/). These are examples of the usual route through the game. World settings, player knowledge and alternate methods can change it.

**The critical difference is destructibility.** A player can tunnel directly through CORE's equivalent of an ocean. A permanent wall around the whole planet would turn every bearing into the same locked door. Price a shortcut in time and power. Use a complete seal only where the contents must remain protected. A good early explorer should return with a clue, ore or a useful opening even when the main job stays unfinished.

## What the current game can support

I ran [a repeatable flight study](research/outward-study.cjs) against the local b34 scripts. Run `node docs/research/outward-study.cjs` from the project root with Node 24. All changes to the simulated world live inside that process. The script never boots the browser or loads a save.

**Control.** The b34 rim start on seeds 1–100. **Variant.** Same seed numbers, central BASE, outward progress `r / 2600` for generation and runtime rewards. Keep existing terrain noise, outer crust, prices, 12 random wrecks and default settings. For the first trip, aim the ship at the marked seam in both cases. Measuring the current heading separately caught a bug in the proposed move. A bearing towards the world origin cannot guide a ship already there.

| Measured result | Rim | Centre with reversed gradient |
|---|---:|---:|
| First trips able to buy Laser Power, 30 / 60 / 120 Hz | 300 of 300 | 300 of 300 |
| Wrong starting heading before aiming at the seam | 0 of 100 | 100 of 100 |
| Worlds with an unsealed wreck 350–420 units from BASE | 10 of 100 | 3 of 100 |
| Worlds with any wreck within 650 units | 38 of 100 | 25 of 100 |
| Worlds with every random wreck sealed | 0 of 100 | 42 of 100 |
| Median distance to the nearest wreck, any type | 822 | 831 |

[The wreck sampler](../js/game.js) favours outer positions. After reversal the automatic 35% seal rule locks everything at or beyond 910 units. The proposed 04 chamber at 570–650 would escape that rule while most faraway optional wrecks get sealed. **Reserve the survey wreck and the 04 chamber explicitly.** Keep ordinary wrecks optional. In b34 the [Plasma Drill](../js/economy.js) is bought at the Shipyard. A missing survey wreck would block the proposed story chain if plans became mandatory. The drill in that build remained purchasable.

### Where the battery changes the decision

Each row uses 100 centred seeds × four cardinal directions. The ship has Laser Power I, full thrust, 300 charge and no capacity upgrade. The pilot turns straight back at the target distance. A completed trip crosses BASE's 150-unit ring before power hits zero. Reported charge is the median **minimum during completed flights**, in units out of 300. A low success count makes the surviving flights unrepresentative.

| Turn distance | Terrain and equipment | Returns without a relay | Lowest charge, median | Returns with a relay | Lowest charge, median |
|---:|---|---:|---:|---:|---:|
| 420 | Ordinary rock | 400/400 | 154 | — | — |
| 570 | Ordinary rock | 400/400 | 80 | — | — |
| 650 | Ordinary rock | 399/400 | 41 | 400/400 | 184 |
| **650** | **Glass chamber, drill fitted** | **398/400** | **34** | **400/400** | **178** |
| 780 | Natural terrain | 41/400 | 6 | 400/400 | 119 |
| 910 | Natural terrain | 0/400 | — | 345/400 | 52 |

The charger uses [existing factory behaviour](../js/entities.js), centred 390 units along the flight path with an 80-unit radius and 10 charge per second. It is already active. The pilot flies through without stopping. This suspends drain as well as adding power. The sealed case adds a cleared pocket with a glass shell from 44 to 60 units around the target. The drill is granted for that case. The 420-unit test covers the first approach before a relay is available.

**What matters is the reserve.** Almost every direct flight to 650 worked without a relay, but 34 charge covers roughly two seconds of continuous full-thrust cutting. A pilot who explores a side cave or struggles to turn a second ship could spend that immediately. Even the weakest successful sealed flight with the relay kept 156 charge, rounded. The 780-unit result also shows why a newly lit relay should feel like a major discovery.

**Crystal supply needs its own test.** Across 400 straight flights to 650 without a seal or relay, the largest crystal load was 2.71. The [proposed demo budget](CORE_DESIGN_PROMPT.md#the-economy-and-the-decision-to-turn-back) anticipates eight per targeted haul. Straight probes never sought veins, so this measures incidental yield. Reserve rich crystal pockets, then test whether an ordinary pilot can find and afford the full chain. The model grants equipment and does not simulate shopping, searching, a moving escort, mistakes or enjoyment. The four bearings share each seed. These results describe the tested controller, not independent human success rates.

## A first expedition worth testing

**Story.** CORE is the last powered station inside a shattered mining world. Tug 09 tows you into the central dock, answers a call from the outer workings and disappears. Its cable hangs from the vacant berth. Each crew you bring back restores something tangible. Eventually you take that same cable out and tow 09 home. This keeps *The Last Tow* and makes the title refer to your home.

**First departure.** Show the outline of a vast, mostly black disc, light BASE and zoom in along one short signal. Aim the hull at a marked seam 255–285 units away. Keep one-thumb steering and automatic cutting. The first 18 minerals pay for Laser Power. As the deposit lands, two different signals emerge from the noise.

**First choice.** One bearing has the regular pulse of an unsealed survey wreck at 350–420. The other has a broken trail of crystal chips near a roomy cave with an awkward entrance. One player can restore a charger first. Another can bank a useful crystal haul first and approach the same charger from the side. Both find evidence of 04. A short cut connecting the cave to the relay should make the next trip visibly cheaper. The comparison to watch is whether someone voluntarily makes that connection.

**First rescue.** Salvaging the survey wreck powers the relay and reveals the last known bearing of 04. A sample economy gives 250 minerals and eight crystals once for the Shipyard. The Plasma Drill costs a further 480 and 16. Guarantee enough focused mining for those costs and a missed trip, with a recovery job if someone spends the budget elsewhere. Keep the drill purchasable through the normal economy during the test. Use the survey plans as directions and instructions. Let a skilled pilot who found another way to pay have the benefit.

Put 04 in an explicitly sealed chamber at 570–650 in the relay's neighbourhood. At 60 units of starter scan, a clue from 390 cannot show the glass at 650. Let it point to a **signal**. Only reveal obsidian on the same local scan as other minerals. Deflect the first contact with a distinctive ring. On returning with the drill, the same input breaks the seal. 04 follows the actual open passage back, lights a second berth and decodes a fragment of 09's call on a different bearing.

### Making the rest of the disc feel large

| Candidate geography | What pilots recognise | What changes a route |
|---|---|---|
| Central basin, most common inside 450 | Warm, broad pockets and short seams | Cut a second entrance and see the old one from behind. |
| Crystal galleries, scattered from 300 to 1,200 | Long fractured veins, hollow audio, occasional violet vaults | Break a neck in a rich seam or breach one protected chamber. |
| Dark freight tunnels, 550–1,700 | Paired reflectors, scratches at carrier height | Follow light through a winding open passage or carve a short, wider elbow. |
| Thermal faults, concentrated on one side from 1,000 | Pulsing stripes, ash, gaps between vent cycles | Cut an exhaust channel and turn a temporary crossing into a permanent road. |
| Outer workings, 1,550–2,600 | Sideways dust currents, abandoned berths, familiar quiet caves | Stabilise a coupling and choose which route can bring 09 home. |

These are overlapping placement ranges. Let distance bias opportunity, regional geology control what is common, and **the flight cost to the next working charger** determine whether a mandatory site belongs there. Keep some easy pockets far out and a glimpse of dangerous terrain close in. Two opposite flights of the same length should ask different things of the pilot.

For a first generator, give each region its own seeded field of broad shapes about 300–600 units across. Weight its score by distance, taper the edges and favour one seeded bearing for the thermal fault. Pick the strongest eligible region for landmarks and blend the two strongest for rock density. Layer [CORE's existing noise](../js/util.js) over that for small caves, veins and surface texture. Give sites, terrain and cosmetic details separate random sequences so adding decorative debris never moves a mission. Measure whether a region actually changes the width of a passage, the frequency of a seam or the decision to cross. Discard purely cosmetic variations until the first two branches play differently.

At BASE show the surveyed tunnels, powered stops, old pins and the outer silhouette in the existing amber palette. Keep unexplored space black. In flight retain local fog, the amber needle for home and pale double arrows for a usable route. Label the next charger separately if it is on that route. Use a location name and distance from BASE instead of calling outward travel “depth”. A relay recharges the ship. Only BASE receives mined cargo and plays the full deposit effect.

## Original recommendations and remaining tests

1. **Isolate the experiment.** Use a separate world and save slot. Dispatch by stored generator before constructing terrain. Keep 31 and 32 readable, including their original dock coordinates, wreck identities and drilled cells. [Save validation](../js/save.js) in b34 allowed 31 and the current generator, and [load](../js/game.js) rebuilds masks and wrecks before restoring density. Just increasing the generator number could reject 32. [Iron Gate also cautions](https://www.valheimgame.com/support/valheim-1-0-faq/) that new generation and explored saves can conflict.
2. **Build one playable fork.** Leave the radius at 2,600 and start at the origin. The inner 650 units use just **6.25% of the disc's area**. The outermost 22% of radius occupies 39.16% of area, compared with 4.84% for the equivalent old end region in the middle. Reconsider the [outer crust hardening](../js/world.js) before making that much terrain expensive. Doubling radius at the current cell size would take the saved density from 565,068 to 2,256,804 Base64 characters per snapshot, before the backup or other state.
3. **Reserve sites, then validate them.** Give the seam, survey relay, crystal branches and 04 stable IDs. Choose their position by seed within playable constraints. Reserve space for hull turns and a second approach. Keep random glass and incidental wrecks clear of the approach. Test an unpowered first approach, a powered return and a real escort. Retry a failing placement deterministically, with a known good fallback. Change the current [global biome presets](../js/config.js) into local influences only after the fork proves useful.
4. **Make the route survive a session.** [The b34 guidance](../js/route.js) recorded temporary waypoints on the trip to BASE. For a remote relay, persist visited links and check that the current hull and any tow fit the actual carved passage after reload. Warn on the cost to the next powered stop, including the return to BASE after it. Keep an emergency tow usable.
5. **Compare matched openings.** Give the rim and centre the same economy, clues, relay and choice of two routes. Counterbalance which one each person plays first. Run 6–10 short sessions split across phone and desktop. Record first bank, what they choose after the upgrade, how often they deliberately branch or reuse a tunnel, avoidable tows and whether they can name a place they want to revisit. Ask them to sketch the way home. Treat this as a qualitative test.

**Decision point.** Keep the central world if players find the first upgrade as reliably, choose different second destinations and can explain how a route they cut helped the rescue. If they simply follow a single arrow or get lost, fix the clues and the value of the fork before expanding the map. If a matched rim version still produces better orientation and equally interesting choices, keep it. Defer the full set of regions, an expanded map, fast travel and any new combat system until this test earns them.
