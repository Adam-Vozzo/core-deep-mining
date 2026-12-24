# CORE · First Rescue design brief

**Design and implementation prompt for the free vertical slice · M0–M2**

[Roadmap](../ROADMAP.md) · [Full campaign](GAME_DESIGN.md) · [World research](CENTRE_OUT_RESEARCH.md) · [Observation sheet](PLAYTEST.md)

Use the [b41 dock, motion and progression notes](B41_DOCK_AND_FLIGHT.md) for the current build. The [upgrade review](BASE_AND_PROGRESSION.md) records the earlier design decisions and proposed experiments.

## Assignment

Build a short, replayable mining adventure on a disc with a single home at its centre. On a good run, a pilot who leaves the dock looking for a seam comes home leading a second ship along a route they chose and cut. They can point to a shortcut on the map, explain why it mattered and name the ship still missing.

Act as the game designer, interaction designer and gameplay engineer. Keep the existing Canvas game, instrument palette, audio engine and continuous controls. Tune one player decision at a time. Give every change a playable example, a failure case and a reproducible test. Keep the build playable between slices. Use original graphics, sounds and writing.

**Working baseline.** Build 40 opens with Tug 09's radio message. Search for the missing ship by sound or mine crystals first. Open the glass and bring 04 home to extend the wreck search and restore a remote charger with a Factory. Cruise Drive is an optional purchase at any point. The [milestone table](../ROADMAP.md#milestones-and-playable-slices) separates this build from the proposed demo and the later Dark Gallery chapter.

## Player experience

The player pilots the little white cutter. The central dock is called CORE, the last powered station after a collapse. Tug 09 has just saved the pilot and sets off for a missing survey bot. The player can rescue that bot. Once home, 04 helps the pilot travel farther to look for 09.

| Moment | What the player sees or hears | Intended choice | If they hesitate |
|---|---|---|---|
| Arrival · planned for slice 05 | A broken disc, one powered dock, two empty sockets. A striped tug releases its cable. Two short sounds and one long. | Start moving or look at the chart. | Keep the initial hull aimed at the marked face. The first steer skips the arrival. |
| First departure | A diamond, bright cutter contact and a slowly growing gap in the dock wall. Dull chips give way to a stream of orange fragments. | Stop to work the face or keep moving. | Show the remaining price at the cut. Show a location clue without exposing nearby material. |
| First bank | The ship crosses into power. A cable catches, the bank changes immediately and fragments finish their arc into the station. | Buy Laser Power I or fly again. | Open the Ship tab with the first fitting in view. Show a cost and a reason if unavailable. |
| Two leads | 09 names a sector. The chart marks a crystal deposit. | Search for 04 or pay for the drill first. | Show the sector hint until first reception. Keep the ship off the chart until heard. |
| The reply | Two short notes and one long one repeat from the hull. Closing the distance strengthens and quickens the call. | Follow the pulses, turn back or pin the contact for later. | Log the position without revealing unvisited rock. At close range, let the pilot hear 04’s words. |
| The barrier | The cutter reflects off violet glass and can mine a nearby wall. A faint machine lamp sits beyond the shell. | Mark this breach, go home and fit the drill. | Show the equipment name and its source, then taper the hint. Never require a failed shot if the player arrived equipped. |
| The breach | The same input now cuts the same wall. The bot turns to face the pilot and its work light steadies. | Fly close and lead it home. | A short signal identifies 04 and its link radius. Link on close approach automatically. |
| The return | The real cut turns into a route. A second silhouette and a line follow around corners. Keep the battery visible on the return. | Retrace, widen a turn, or connect the two branches. | Give a fitted Home Navigator verified tunnel bearings to power. Allow manual Home tracking. An emergency tow leaves 04 waiting. |
| Docking | 04 lights the berth and starts listening for more distant wrecks. | Search for another signal or stop with a saved outcome. | Explain how salvaging a hull and building a Factory can power a remote charger. Keep the search available on reload. |

Target roughly 15 active minutes for a first play. A practised pilot may finish sooner. Count time reading the map separately. Avoid a gate that exists solely to lengthen a run.

## Reading the disc

Use the wall itself to tell the pilot where they are. The historical b38 terrain captures below use seed 42, staged cuts and a hidden HUD. Follow the same geological fields as the chart. Blend the light across boundaries and clip every marking to solid rock. Let the facets, layers and seams run through the rock. Remove them as the pilot cuts. Only the scanner identifies a paying cell.

| Core Basin | Crystal Galleries |
|---|---|
| ![Amber contours around the central dock](b38/home.png) | ![A gallery wall with fractured cyan faces](b38/crystal.png) |
| **Freight Tunnels** | **Thermal Fault** |
| ![Green and gold seams running with the freight tunnels](b38/freight.png) | ![Branching fissures in copper rock](b38/fault.png) |
| **Outer Workings** | **Rim at 4,000u** |
| ![Blue layers curve around the core](b38/outer.png) | ![A bright curved boundary separates the mine from open darkness](b38/rim.png) |

The wall outline and its inner glow sample the same location. These b39 terrain captures show the same staged cut on seed 42 from opposite sides of the boundary. The air shifts as the camera moves. The amber and cyan edges keep their own light, including where they meet on a thin strip of rock.

| Looking from Core Basin | Looking from Crystal Galleries |
|---|---|
| ![The amber side of the cut still shows cyan light inside the gallery walls](b39/boundary.png) | ![The cyan side still shows amber light inside the basin walls](b39/galleries.png) |

A single outward flight can miss the main fault. Its bearing depends on the seed. Beyond 2,600u, a second fracture cuts through the new outer belt. Keep the rim visible wherever the camera reaches it. Let the ship’s battery bar turn steady coral at 10% and keep it steady through depletion. Leave the pilot’s view clear during the tow decision.

These b39 captures show the approach to 04, the actual Whole Disc chart and the fitting decision. The ship supplies the signal. Only a received position can become a rescue pin. Unexplored space on Whole Disc stays black, even around a known destination.

| 04 makes contact | Whole Disc after reception | Suggested fitting |
|---|---|---|
| ![04 speaks from the trapped hull](b39/meet.png) | ![Surveyed cuts and a logged position surrounded by black unexplored space](b39/signal.png) | ![The shop marks the suggested fitting](b39/yard.png) |

### Glass reflection

![Historical b38 capture of a beam reflecting from the practice wall into neighbouring rock](b38/bounce.png)

An unfitted cutter reflects once. Start from the mirror angle and try nearby faces when that angle points into open space or back through the ship. Turning the ship steers the bounce. The return ray reaches 75% of the normal range at 70% cutting power and stops at a second glass surface. Award only the rock actually removed. Keep energy drain tied to the emitter. The Plasma Drill cuts through glass directly.

## Historical feedback pass · b36

![A full starter hold feeds the dock in a controlled test, with both inventories visible](b36/flow.png)

A return should be recognisable by the sound and quantity alone. A two-mineral load releases two pellets. A full starter hold releases 300 over roughly three seconds. Cap very large loads at 420 visible pieces and reduce the effect to five or fewer under reduced motion. Include at least one of each carried material. The rising notes resolve as the last pellet lands. While mining inside collection range, each visible pellet reaches the ship before continuing into the collector. The ship and storage readouts animate the deposit. The shop and save use the settled balance immediately.

The [local chart](b36/route.png) holds the ship at its centre even halfway through a return. A manual Home selection gives a labelled heading. Home Navigator costs 24 minerals and adds the automatic bearing, time and early warning. Show one amber needle for the equipped route. Keep the white battery and amber load bars beside the hull.

The [salvaged charger](b36/power.png) first appeared in this build. In b40, a pilot can hear a wreck before buying a Factory. Salvaging first stores the hull position. Building the Factory then powers the outpost, even after a reload.

## Earlier flight through b35

These earlier frames illustrate route geometry before the cockpit and map changes. They come from a scripted run on seed 42. The player restored the right-hand relay first, mined the left branch twice and returned to the right with the drill. On other seeds the two bearings can switch sides.

![Local survey with two mined branches, the short first cut and 04 linked beyond the relay](b35/route.png)

Read the flight from the dock near the top. The pale lines record recent motion in order. The short cut straight down paid for Laser Power. The return loop at the bottom right is where the pilot linked 04. Much of the space between the two branches remains unknown. The [whole disc at this same moment](b35/whole-disc.png) shows how little of the world this expedition requires.

| In the build | What to look for in a playtest |
|---|---|
| [Two bearings at the dock](b35/choice.png) | Can the pilot explain the appeal of each signal before leaving? |
| [04 in tow](b35/return.png) | Can the pilot distinguish the small follower, the mast offering power and the direction home? |
| [Back at CORE](b35/win.png) | Does the pilot notice which berth has lit up and who is still out there? |

### Staging the next pass

1. **One view of the world.** At a fresh launch, allow about 1.5 seconds for the rim, central lamp and arrival trace. Match north, background stars and the dock silhouette between scales. Reduced motion uses a still. A resume always opens at the saved ship.
2. **One choice after the first fit.** Give the pilot 09’s last sighting and a known crystal deposit on opposite sides of the basin. Searching first explains the need for glass cutting. Mining first lets the pilot arrive prepared.
3. **One reason to join the paths.** For slice 07, give the crystal cave a thin shoulder facing a sheltered pocket on the way to 04. Opening it creates a shorter second route. Compare charge and time on both paths.
4. **One lasting payoff.** 04 extends wreck detection to 480u and helps restore a charger at a salvaged hull. For the public demo, add a replayable call from the empty berth marked 09.

## Build from the centre out

### Generator contract

The full disc has a radius of 4,000u. Place BASE and the fresh pilot at `(0, 0)`. A cell is eight world units. Scale generation rewards by distance from the origin up to the original 2,600u. Show distance in flight and the local region on the chart. Keep excavation percentage in station statistics. Use a stable world seed and a separate stream for key locations so a cosmetic change cannot shift them.

| Feature | b35 placement | Lasting rule |
|---|---|---|
| Home | A 68-unit pocket inside a 150-unit recharge ring | Keep both building pads and a departure lane clear. The first paying face must start beyond the roughly 239-unit idle reach. |
| First seam | Nominal offset 260 towards positive Y, aligned to the grid | Point the hull at its physical mark. Never ask the pilot to aim at a zero-length vector. Mining persists. Helpers cannot clear it. |
| Search sector | A 48u open pocket 376–404u from home lies on the way to 04 | Leave it quiet. The pilot may turn or rest here. The pocket offers no power or resources. |
| Crystal branch | 414–428 out on the opposite side, three tapered deposits aimed back at home | Lead to a remaining cut after the first haul. Preserve actual depletion. Give bots no access to the reserved budget. |
| Rescue | 590–634 out, on a seeded southeast or southwest bearing. Clear an inner pocket of radius 44. Glass extends to 60. | First reception at 340u, direct contact at 135u. The beam, hull and link all respect intact glass. Approach within 25 after drilling to collect 04. |
| Optional salvage | 12 wrecks in the original disc and 16 in the outer belt | After rescue, receive a call within 480u of an eligible wreck. Keep its location. Tow the charger home. A Factory powers the original site. |

The [world generator](../js/world.js) blends geology, independent material fields, a warped transition and a directional fault. The wider world is available to explore in b41. Its later mechanical problems are design targets. Keep the basin warm and broad, the galleries crystalline and irregular, freight routes parallel, thermal rock split along a fault, and the outer workings dense with unexpected quiet spaces. A region earns its place when a pilot chooses to change direction, speed or tool there.

### Permissions and failure cases

- A pilot can leave on any bearing. Seeing a signal confers a position, never a view through rock. The first scanner reaches 60 units. Apply the same local mask to minerals, crystal, catalyst and obsidian. Light haze begins outside the scanner and tops out at 5% opacity. Turning it off cannot grant mineral detection.
- Honour an early discovery. The first call records 04’s actual position. Leaving range silences the live call but preserves that position. Use pulses and a readable message with sound off, and a steady bearing under reduced motion.
- Keep the search independent of spending. The first rescue unlocks longer-range wreck detection and the salvage charger project. It pays no cash grant.
- Sell Cruise Drive once under BASE → Ship for 80 minerals and no crystals, before or after rescue. Outside the home ring, hold at least 80% thrust in an open straight tunnel to ramp automatically to 1.8× speed over 1.2s. Cutting, turning, releasing thrust or running flat cancels the assist.
- A shortcut can change which leg is shortest. Recheck old waypoints against density, glass clearance and the current hull. A charted area indicates where the player has been. An ETA needs a clear route.
- Save the bot's position, link state and remaining path. A tow leaves 04 at the last valid point, with a recoverable signal. Arrival requires both ships inside the home ring. Preserve the arrival if the app closes during the celebration.

## Flight and mining

| Action | Touch or mouse | Keyboard | Contract |
|---|---|---|---|
| Turn and cut | Drag beyond 12 CSS px, hold within the 24 px aim band | A/D or Left/Right | The same forward beam fires automatically. Brake softly in the aim band. |
| Fly and cut | Extend the drag towards 82 CSS px | W or Up while turning | Accelerate along the nose. Keep steering live while cutting. |
| Coast | Release | Release | Ease thrust away. A release after a drag cannot purchase, salvage or tow. |
| Interact | Tap or click an exposed nearby object or BUILD | E or Enter | Use the nearest valid action. Shop, salvage and tow are deliberate interactions. |
| Chart | Tap MAP, choose a signal or scale, close with × | M, navigable buttons, Escape | Pause flight, reset held input and restore heading without drift. Pinning changes guidance only. |

Leave one hand free. A player can complete a mining run with one continuous gesture. Keep prompts specific to the active device. Use dead-zone hysteresis to avoid oscillating between aiming and thrust. Teach small turns with the same drill that drives a full-speed bore.

**Materials.** Bare rock buys a shortcut and throws dull fragments. A mineral seam pays in amber. A crystal spine carries both minerals and pale shards. In the next pass, fracture at most three visibly connected neighbours and pay each once. A catalyst star pays for optional equipment. Glass rejects normal shots. Check the hull centre to the beam tip to prevent a nose clipping through a seal. Clear an ordinary sliver trapped behind the emitter before boring ahead.

## Game feel

For the next polish pass, use [Jan Willem Nijman's INDIGO 2013 demonstration](https://www.youtube.com/watch?v=AJdEqssNZ-U) and its [time-coded transcript](https://reducer.xgoose.org/items/6853) as a method for testing individual changes. The examples below are paraphrased. All CORE parameters are starting points for playtesting.

| Example from the talk | Apply to CORE | Check |
|---|---|---|
| [08:20–10:05 · basic motion, sound and quicker targets](https://www.youtube.com/watch?v=AJdEqssNZ-U&t=500s) | Animate thruster ignition and score the first contact immediately. Split long stretches of drilling into small visible breaks. | The first input and first cut feel responsive even with rewards hidden. |
| [10:10–12:35 · visible projectiles, first-frame flare and target response](https://www.youtube.com/watch?v=AJdEqssNZ-U&t=610s) | Draw a small white-hot disc at the emitter on ignition. Light the struck edge and throw chips back along its normal. | A player can identify both the source and the affected material with sound off. |
| [13:06–14:40 · persistent marks and scenery reacting to misses](https://www.youtube.com/watch?v=AJdEqssNZ-U&t=786s) | Preserve spent seam edges, an open glass rim and 04’s occupied berth. Let dust drift even on a barren cut. | Returning players recognise their route after reload. Derive scars from saved terrain and a few landmark flags. |
| [14:42–16:24 · show the action ahead](https://www.youtube.com/watch?v=AJdEqssNZ-U&t=882s) | Extend existing camera follow with a gentle bias towards the beam tip and approaching hazard. | The intended branch appears before the turn. Taps stay accurate and rapid reversals cause no camera whip. |
| [17:05–18:40 · a reason to release, a brief impact pause](https://www.youtube.com/watch?v=AJdEqssNZ-U&t=1025s) | Easing back on the stick saves thrust power. At a major break, briefly hold the local fracture pose while the ship stays responsive. | No repeated stalls, input loss, altered charge use or loss of aim during sustained mining. |
| [19:38–21:00 · lag, recoil and lasting shells](https://www.youtube.com/watch?v=AJdEqssNZ-U&t=1178s) | Recoil the nozzle by a pixel and relax the cable after docking. Keep a chipped rim on the breach. | Movement stays precise. The player can see where the work happened. |
| [21:38–23:03 · audio weight changes the perceived tool](https://www.youtube.com/watch?v=AJdEqssNZ-U&t=1298s) | Compare a thin beam with a layered motor, midrange crack and restrained low thump at matched loudness and identical power. | Players hear the difference on a phone speaker without having to turn it up. |
| [25:45–28:13 · directional kick, scale and lingering smoke](https://www.youtube.com/watch?v=AJdEqssNZ-U&t=1545s) | Let only the major breach displace the view opposite the beam. Let a few shards settle, then reveal the lamp in the quiet. | Settling debris never obscures the lamp once it lights. HUD, joystick and button positions stay fixed. |
| [28:16–30:17 · consequences and a before/after comparison](https://www.youtube.com/watch?v=AJdEqssNZ-U&t=1696s) | Make a tow, a clean return and a rescue have different persistent outcomes. Replay one route with embellishments disabled. | A player can explain what changed and what was saved. |
| [31:40–34:00 · fresh testers and motion discomfort](https://www.youtube.com/watch?v=AJdEqssNZ-U&t=1900s), [42:37–42:56 · back to the plain prototype](https://www.youtube.com/watch?v=AJdEqssNZ-U&t=2557s) | Give new players both versions in alternating order. Add a real zero-motion option. | Retain only changes that improve feel or comprehension without harming control or comfort. |

### What each event should feel like

Use one dominant cue at a time. An ordinary contact is small, ore is satisfying, a breach is rare and the return is calm. Time in milliseconds is independent of frame rate.

| Event | Picture and motion | Audio and confirmation |
|---|---|---|
| Thrust and first contact | Stretch exhaust with thrust. Flare the nozzle for 45–70 ms on contact start. | Soft motor attack, then a single loop. Fade it over 60–100 ms on release. |
| Bare rock | 2–4 short, dull chips and a fresh bite in the contour. | Dry grit. Leave the cargo readout still. |
| Accepted ore | Amber diamond, pale crystal shard or white catalyst star arcs towards the hold over 180–300 ms. The carried count responds immediately. | A short pitched tick per bundle. Let a short run rise through three steps, then settle. |
| Full hold or spill | Show loose ore fall away and outline the full hold. Keep a visible pickup where recovery is possible. | One low double click and **HOLD FULL** on transition. Celebrate only the accepted portion. |
| Intact glass | One violet return ray, a contact glint and a short **Plasma Drill** hint. | One ceramic ping per contact, then a subdued scrape. No ore cue for the blocked part. |
| Linked crystal break | Travel along the visible connections at 60–90 ms intervals. Keep the hull clear. | Three short ascending notes at most. One combined amount for the chain. |
| First traversable breach | Hold the local crack for 20–35 ms, spread a thin rim for 120 ms and scatter 6–10 shards. One optional 2 CSS px recoil decays within 120 ms. | A tight crack with low body, then duck the motor for 250 ms. The bot answers in the gap. |
| Low reserve and tow | Keep manual map tracking available. Preserve a fitted Home Navigator at zero charge. Show the exact jettisoned amount and what will survive. | Two restrained ticks on entering danger. Confirm tow separately. Show one loss receipt. |
| Docking and rescue | Animate the cargo in a fan of bright material shapes. Pulse the dock as the last piece arrives. Increase the count and duration with the haul, and move the displayed amounts from the ship row to the storage row. Credit the full sum at entry. Add a second lit socket on rescue. | A latch, rising notes and a resolving chord for a nonempty haul. Give the rescue signal priority over the chord. |

**Implementation limits.** Let camera look-ahead ease over about 180 ms and cap the extra bias at 8% of the short screen dimension. Apply an impulse only to the world view and account for its offset in hit testing. Keep UI stationary. Never block the main thread, drop the frame rate or stop the simulation to sell an impact.

Group continuous contacts over 80–120 ms per source and material, with an immediate leading edge. Treat paired beams and bursts as one tool for audio limits. Start with one motor, six transient voices and 96 live cosmetic fragments. Reuse or drop low-priority dust first. Helpers are quieter, never kick the camera and never trigger the player's pickup motif. Keep objective and danger cues above ambience.

Unlock audio through the first deliberate gesture. Provide separate effects and ambience levels, mute, camera motion off, reduced effects and larger text. Respect reduced motion from first paint. Disable kick, dynamic lead, strobing, fullscreen sweeps and zoom travel in that mode. Keep labels, impact shapes and route information. Optional haptics are a later test.

## The economy and the decision to turn back

Use [the current prices](../js/config.js) and [augment definitions](../js/economy.js). A feasible example is below. Payouts depend on the seam and how much the player actually cuts.

| Event | Change in minerals | Change in crystals | Bank after event |
|---|---:|---:|---:|
| First marked load | +24 | 0 | 24 / 0 |
| Laser Power I | −18 | 0 | 6 / 0 |
| First crystal trip | +160 | +6 | 166 / 6 |
| Shipyard | −120 | 0 | 46 / 6 |
| Another focused load | +240 | +8 | 286 / 14 |
| Plasma Drill | −240 | −8 | 46 / 6 |
| Optional Energy Capacity I | −32 | 0 | 14 / 6 |

A load of 248 fits the initial 300-unit hold. Credit the hold on contact. Loose pickups retain excess. Credit the bank on crossing into BASE and settle it before any purchase. The deposit particles show the transaction already made. Make a second load on a slightly different cut useful.

**Spend choices.** Highlight one Suggested fitting, keep alternatives available and show the shortfall. If the pilot can afford the entire remaining rescue recipe, flag optional purchases that would put it out of reach. A 32-mineral battery buys room to search. A larger hold helps when miners leave ore behind. Compare those reasons before recommending either. Home Navigator costs 24 minerals. Cruise Drive saves time on clear routes. In the example above, buying it before the drill would leave the pilot 34 minerals short of the drill price.

**Recovery design for M2.** If all reserved crystal is spent, show the next known discovery or offer a named recovery job in the station. Require a short labour trip to retrieve a broken coil. At delivery bind the outstanding credit to the next required recipe, capped at its remaining shortfall. Store a one-time claim with the job. No repeatable cash payout. Test buying a Factory, losing half a hold and pursuing the drill with no automated income.

**Power.** The starter has 300 charge. Full thrust draws 9/s and cutting another 7/s. Continuous cutting at full thrust gives 18.75 seconds away from power. No intermediate recharge is guaranteed. Energy Capacity I raises the tank to 375 and adds 35% recharge speed. Time spent turning, drilling or powering sensors matters. Budget from the measured flight, turn and equipment cost to the next working power source. Start with a 30% warning margin. A straight-line estimate that passes through solid rock should show uncertainty. Allow emergency tow at zero for half of carried cargo and return with 35% power. Show precisely what is at stake before confirmation.

## Screen and interaction brief

| Surface | What must stay visible | Decisions and feedback |
|---|---|---|
| Cockpit | Resource symbols and amounts, compact distance in flight, the second inventory at home | Open the totals for a named breakdown, capacity and battery. Keep one main objective. |
| Bearings | A chosen destination with its name. Home Navigator adds time and one automatic bearing. | Preserve the silhouette and immediate cutter contact. Keep markers clear of MAP and radio text. |
| Survey | Region heading, distance in the form 105u from home, local or whole disc, pilot heading and a half-opacity trail | Let the player choose a destination and stop tracking it. Show what can be done at each site. |
| BASE | A visible bank and three tabs for Expedition, Ship and Station | Offer the whole yard and drill project in Expedition. Show cost, shortfall, power and what each purchase leaves. Let a pilot refit for free in Ship, then assign a helper in Station. |
| Tow | Exact loss, remaining resources, permanent equipment, 04's waiting status and where the pilot returns | Cancel is the safe default. Never bind the confirmation to a held steering key. |
| Settings and pause | Sound, Light haze, Chromatic aberration and motion options. Clear separation of the two campaigns, practice and reset | Switching worlds saves first. Practice never touches either campaign. Reset affects only the active slot and needs confirmation. |
| Final dock | Occupied 04 socket and a longer-range wreck search, followed by free flight | Save completion once. Provide a way to review missed messages in the public demo. |

**Visual language.** Let the local wall colour stand out against near-black space. Fill each irregular rock only to its contour, including at wide zoom. Use pale crystal, violet glass and 04’s cool green lamp sparingly. Pair colour with silhouette and a short label. Show one engine effect at a time. Ship Trail replaces the thrust flame. Keep beam width tied to earned equipment. Fade the illuminated wall edge into dark, layered rock. Keep the parallax lights behind the rock. Keep close framing fixed through upgrades. Match each wall’s inner glow to its own geology, including across colour boundaries. Split the colour channels most strongly at the far corners. Ease the split to zero in the middle and draw the cutter, ship and HUD sharply.

**Comfort.** Use 44 CSS px minimum interactive targets. Account for safe areas and landscape height. A small phone must show the prompt and resource shortage without covering the relevant control. Respect reduced motion on first paint. Retain legible labels with sound muted. Queue a high-priority story call over lower-value receipts and let the player bring it back.

## Implementation notes

1. **Generate by version.** [Configuration](../js/config.js) selects the outward save at the normal address. [World](../js/world.js) dispatches by generator before masks and wrecks are made. Keep older worlds in their original frame. Regenerate static fields with the same seed, reapply stored density and restore dynamic sites after that. Save and restore the primary and backup without crossing profiles.
2. **Keep one source of mission truth.** [Expedition](../js/expedition.js) owns first reception, close contact, the bot, link, waiting state, current follow path, pin and rescue. Derive stage from real gear, bank, hold and those facts. Never infer rescue from elapsed time, reaching a radius or opening a menu.
3. **Give each cue a purpose.** [Survey](../js/chart.js) persists visited terrain and flight samples. [Route](../js/route.js) checks open passages, with a bounded record of the current trip. [The HUD](../js/ui.js) pairs the estimate with the same heading the player sees. A map line alone cannot guarantee hull clearance.
4. **Maintain the simulation.** [Player flight](../js/entities.js), the [game loop](../js/game.js), [effects](../js/effects.js) and [audio](../js/audio.js) must agree on the moment of contact, accepted cargo, powered stops and docking. Effects can run out of budget. Progress cannot.
5. **Ship one coherent shell.** Keep [index](../index.html), [cache](../sw.js) and build stamp aligned. Keep art and code available offline. A failed install must leave the previous build usable. Provide a visible error and protect a save the current build cannot read.

## How to prove the design works

- Run `node --test tests/*.test.cjs` with Node 24. Use [current expedition tests](../tests/expedition.test.cjs), [terrain checks](../tests/outward-world.test.cjs), [survey persistence](../tests/chart.test.cjs) and the [historical study](CENTRE_OUT_RESEARCH.md) for separate questions.
- Launch clean. Complete search-first and crystal-first routes at different frame rates. Save after receiving the call, with a full hold, outside a breached chamber and while linked. Reload and check the fix, actual cuts and rewards. Import a b38 save with a powered relay and confirm its known contact and funds survive without a second payment. Bring forward b39 saves from before and after the rescue. Only pilots who already brought 04 home in b39 inherit a free Cruise Drive. Check that a new rescue leaves drive ownership unchanged.
- Fly into intact glass from several angles, try Phase Drive and paired lasers, and attempt a premature link. After a real cut, turn tightly, detach by emergency tow and return for the bot. Verify the arrival only when both cross the ring.
- Repeat after a purchase detour, a lost load and depletion. Leave those as open release blockers until the recovery path is verified. Test on real devices and ask new pilots to draw the way home before discussing the map.
- Keep the survey honest. Light haze affects presentation only. Turning off the scanner must hide material details while retaining stored terrain, powered sites and any fitted Home Navigator.

## Beyond the demo

Stop authored progress at the first tow request. Use [Dark Gallery](GAME_DESIGN.md#six-expeditions-and-twelve-encounters) to decide whether recovered companions can transform familiar space. Test the carrier's clearance before creating a series of new regions. The final job is bringing the tug back to the same light that saved you.
