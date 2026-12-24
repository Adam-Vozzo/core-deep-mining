# CORE · From the central dock to launch

**Current playable build · b44 · First Rescue**

[Dock and flight instruments](docs/B41_DOCK_AND_FLIGHT.md) · [Campaign design](docs/GAME_DESIGN.md) · [Detailed demo brief](docs/CORE_DESIGN_PROMPT.md) · [Centre-out research](docs/CENTRE_OUT_RESEARCH.md) · [b31 historical review](docs/B31_REVIEW.md)

> Fly out from the last powered station. Bring someone home through a tunnel only you could have made.

## Play the current build

Serve the repository root with any local static HTTP server and open [the game](index.html). The normal launch starts an outward world. Settings switches between that world and the old rim campaign, each with its own save. The original campaign is also available with `?rim=1`. Use `?practice=1` for a disposable cutting room and `?dev=1` for the older tuning lab.

For an offline copy, run `node tools/standalone.cjs` from the repository root. Open the generated `build/CORE-First-Rescue-b44.html` in a browser. The [builder](tools/standalone.cjs) embeds the game and its assets. The file and the hosted game use separate browser storage. Keep using the same address and profile to resume a hosted run.

**Using the dock.** At BASE, choose Station and tap the cutter on the open deck. The camera follows it into Ship. Select a part on the model or its callout. Compare fittings underneath and press **+** on the highlighted callout to buy the selected fitting. A **Need** amount is the shortfall. Swipe the diagram or use ← and → to switch tabs. Each tab remembers the last part you inspected until you leave the dock.

[Ship and Drive](docs/b44/ship.png) · [Station](docs/b44/station.png) · [Phone layout](docs/b44/phone.png) · [Expedition](docs/b42/expedition.png) · [Hangar design and research](docs/B44_HANGAR.md)

**Fitted equipment.** All 18 one-off upgrades change the cutter. Tap an installed part to inspect it. Storing a tool removes it from the model. A new Shipyard adds a gantry and the first Factory lights a furnace. Reduced motion holds each view still. The [2D diagrams](docs/b43/refit.png) remain available automatically if WebGL 2 fails.

**Testing equipment.** Settings → God Mode starts a temporary flight with unlimited spending, charge and cargo space. Fit any design at home. Turn the switch off to return to your checkpoint. With working browser storage, reloading also restores it. Leave God Mode off for a progression playtest.

1. Hold **W** to fly, steer with **A/D**, use **E** to interact and **M** for the map. With a pointer, drag a little to turn and cut, drag farther to fly and tap a target to interact. The beam fires on contact.
2. Return with 18 minerals for Laser Power I. Tug 09 gives a last sighting southeast or southwest of home. You can search that sector first or select Crystal on MAP and stock up.
3. Within 340u of 04, listen for two short notes and one long one. Watch the pulses if muted. The first reception logs 04 on MAP. At 135u the pilot hears directly from the trapped ship. Bank your mined cargo at BASE.
4. At CORE open **Dock → Expedition**. Build the Shipyard and fit the Plasma Drill in one payment of 360 minerals and 8 crystals. If the yard is built, pay 240 and 8. Energy Capacity I costs 32 minerals and adds 75 charge. Bore through the glass and fly within 25u to link.
5. Lead 04 back to the home ring. Once both ships dock, 04 opens the longer-range wreck search.
6. Listen within 480u of a wreck. Choose a logged contact, salvage the hull and bring its charger home. The tow line can carry one charger or escort 04. Deliver your current tow to BASE before hooking another wreck. A Factory and 04 power the stop at the original hull. Bring back more parts to extend the network.
7. Open **Station → Jobs** to dispatch a helper or **Station → Factory** to upgrade its equipment. On the Local map you can also assign a surveyed seam or troublesome bend while docked. Look for its receipt when the bot comes home.

Tap the resource symbols to compare the ship and base inventories. At home, the two rows count the transfer in opposite directions. Your funds are spendable on arrival. For manual guidance choose Home on MAP. Automatic heading and travel time come with the 24-mineral Home Navigator in **Ship → Survey**.

**Optional Cruise Drive.** Buy it once under BASE → Ship → Drive for 80 minerals and no crystals, before or after rescuing 04. Hold straight in a clear tunnel for up to 1.8× flight speed. Turn or release to slow down.

**Scope.** The first rescue works end to end. Five [distinct wall treatments](docs/CORE_DESIGN_PROMPT.md#reading-the-disc) now follow the existing rock formations. The curved boundary marks the edge at 4,000u. Surveyed terrain keeps its regional colour. Unexplored space on Whole Disc stays black. Beyond the original 2,600u there are new gallery pockets, a second fault, freight corridors and 16 more wrecks. The later rescue jobs, heat and current mechanics, carrier escorts and the final tow are proposed work. The first test is whether players find 04 by listening and then reuse their tunnels.

**Returning pilots.** b44 keeps cuts and equipped items from b40 through b43. It credits retired Bot Drills levels once. Existing bots wait for jobs. Only fresh worlds gain the new ricochet seam beside 04. Open the same address and browser profile to expand an existing central save. If you brought 04 home in b39, you keep the Cruise Drive you earned. New rescues leave the drive as a separate purchase. A powered b38 relay converts to a known position for 04. Prior purchases and balances stay intact. The old mast, its recharge field and its reward are retired. The older rim campaign keeps its original size. Older builds cannot resume a converted central save.

**Try the ricochet.** In practice (`?practice=1`), fly straight into the mine until the violet glass reflects the cutter. Turn slightly to cut the side walls. In a new campaign, try the same shot on 04’s glass to work the side seam. The Plasma Drill penetrates glass. Switch it off or back on for free in **Ship → Cutter → Plasma Drill**.

## Next playable change

[The b41 dock and flight notes](docs/B41_DOCK_AND_FLIGHT.md) show the playable result of the [upgrade review](docs/BASE_AND_PROGRESSION.md). The [study](docs/dock-study.html) preserves the earlier design experiment.

First observe whether a pilot who comes up short can use the glass seam to finish funding the drill. Check whether someone with two calls logged can dispatch a bot while keeping their chosen course. Then prototype the linked crystal fracture in **06 · Read a seam** and the shared shortcut in **07 · The connecting cut**.

Keep the radius fixed. The first longer expedition should make a freight tunnel worth reopening to bring a wider carrier home and restore a power stop. Later, the Thermal Fault should reward a permanent bypass and the Outer Workings should give the player a reason to reach the rim and bring 09 home.

## Product decisions

| Keep | Why it matters | Change course if |
|---|---|---|
| Central BASE and a 4,000-unit radius | Every direction can lead somewhere. The inner 650 units contain about 2.64% of the surface. | Players repeatedly lose the dock. Improve the chart and heading cues before testing a different layout. |
| One thumb or one hand, automatic contact cutting | Turning in a tight corner is the skill. New machines change what that familiar input achieves. | People overshoot or struggle to stop. Tune thrust response in practice before adding controls. |
| Terrain and ore vary by seed, critical sites have placement rules | Curiosity pays even when two people find different passages. | A required job can become inaccessible. Fix the generator and add a failing seed to the suite. |
| Offer Cruise Drive separately from the rescue. | Pilots can invest in faster trips when they have a clear route worth reusing. | If buying it first delays the drill, check that pilots saw the cost and understood the trade-off. |
| A free first expedition and a proposed one-time premium game | The free trip has a complete outcome. The commercial decision follows evidence of replay and demand. | Players love the short version and decline the longer one. Keep the demo satisfying on its own. |

## Milestones and playable slices

A slice ends with a playable decision, a lasting result and a way to tell whether it worked. Durations below are active play targets, including earlier chapters where stated. They are not production schedules. Each milestone ends with an explicit decision to continue, repeat or cut.

### M0 · Working centre-out prototype · b44

| Slice | What can be played now | Evidence and next check |
|---|---|---|
| 01 · The dock | Centre launch, marked seam, deposit fan, instant bank and first upgrade. One-thumb turning and automatic cutting. | [Opening fixtures](tests/opening.test.cjs) cover the historical route. [Current expeditions](tests/expedition.test.cjs) begin from zero. Watch whether new players turn back on purpose. |
| 02 · Two leads | Search 09’s last known sector or pin the rich crystal deposit. The map reveals visited tunnels and bearings. | [Terrain](tests/outward-world.test.cjs) and [map tests](tests/chart.test.cjs). Watch whether pilots notice the choice without seeing an exact rescue pin. |
| 03 · A light in the dark | 04 broadcasts from behind the glass. Closer approaches produce faster calls, then a short message. | [Mission tests](tests/expedition.test.cjs). Leave range, reload, return with audio muted and check the same ship can be found. |
| 04 · First Rescue | Breach the chamber and bring 04 home. A tow leaves 04 waiting. 04 extends wreck detection to 480u. Power a salvaged charger with a Factory. | [Cruise tests](tests/cruise.test.cjs) cover 30, 60 and 120 Hz. On a 750u straight return at 60 Hz, fitting Cruise Drive cut time from 15.87s to 9.10s, about 43%. Check whether buyers notice it. |

**Build decision.** Playtest b44 against b43. Watch whether pilots find the parked cutter, select an engine and recognise the change after fitting Cruise Drive. Check [model framing and refitting](tests/hangar.test.cjs) on the smallest screen available. Check [region lighting and low power](tests/regions.test.cjs) alongside the flight tests. Record the first point of confusion before adding more instructions.

**Upgrade priorities.** The [unified dock](js/dock.js) shows the bank, project shortfall, post-spend balance and endurance. Compare pilots who search first with those who buy equipment first. Check whether they understand the combined cost, know how to store a scanner for free and choose a job for their first bot. If optional spending stalls the rescue, prioritise the recovery job in slice 09.

### M1 · Make the fork memorable · next sprint

| Slice | Deliverable | Acceptance test |
|---|---|---|
| 05 · Arrival | A skippable whole-disc arrival, 09 towing the player, a missing cable and a cut to the same orientation. A still composition works with reduced motion. | A first input starts steering immediately. Returning players skip the sequence. A new pilot can point home and say why 09 left. |
| 06 · Read a seam | Give crystal necks a distinctive silhouette and sound. Add a short linked fracture across up to three connected cells. Show the first haul's value before docking. | Test matched footage with effects on and off. Players distinguish air, rock, crystal and sealed glass on a muted phone. Every broken cell pays once. |
| 07 · The connecting cut | Give both branches an inner mouth, a visible clue to the other side and a new optional cross-cut. Give 04's room a distinctive fault line. | Some players choose each first destination. At least half of eight uncoached players reuse or connect a route and can say what the cut saved. |
| 08 · The way back | Extend the optional Home Navigator from direct charger comparisons to verified multi-leg routes between stops. Add replayable radio calls. | Players navigate home from a manual map selection or a fitted return bearing. After a mid-turn reload, guidance leads to verified power or reports uncertainty. |

**Build decision.** Run 6–10 observed sessions with a fresh group. If everyone flies down one marker line, change the choice at the fork. If people want to leave BASE again, keep the map size and advance to resilience.

### M2 · Public demo · target about 15 active minutes

| Slice | Deliverable | Acceptance test |
|---|---|---|
| 09 · Recoverable economy | Reserve accessible replacement crystal and a one-use recovery job for a material shortfall. Show stock at BASE, installed equipment, exact shortages and a route to the missing material. | Spend early on a Factory, lose a load, deplete the marked seam, resume and still complete without bots. Check repeat claims. |
| 10 · A reliable companion | Give 04 visible slack, a distinct waiting state, a clear docking catch and a second cable. Validate each opening across real mined terrain and interruption cases. | No crossing an intact seal. Interrupt a write at first reception, breach, link and dock. Resume with one 04, the correct search range and any purchased drive. |
| 11 · Device and discovery pass | Large text, independent audio controls, touch and keyboard focus, portrait and landscape, offline readiness and an optional feedback entry. | On every supported launch device complete one fresh route and one resume in airplane mode. No clipped controls, lost worlds or blocking regressions. |

**Build decision.** Release privately to a wider cohort, repair failures, then publish the free browser edition only after the checks below. The first rescue ends at 09's request. Keep the outpost as an optional lead into further exploration.

### M3 · Paid proof chapter · 30–45 minutes total

| Slice | Playable change | Proof |
|---|---|---|
| 12 · Dark Gallery | 04 reads a pair of reflectors back in a previously surveyed tunnel. A Floodlight reveals a siding and an alternate entrance. | Players revisit an old cut because its meaning changed. The lamp solves a navigation problem that extra battery alone cannot solve. |
| 13 · Wide load | Lead a service carrier through the gallery. Widen one elbow or take the longer freight route. Restore a powered bay. | Aim for 7 of 10 uncoached starters arriving within 45 active minutes. Observe both solutions. The carrier must actually clear the chosen tunnel. |

**Production decision.** Count art, design, code, sound and device-test days for these two encounters. Estimate a low and a high cost for the remaining work. Choose the lead platform, save-transfer policy, audience, support owner and one-time price before committing to the campaign.

### M4 · Campaign alpha · 3–5 hours total

| Slice | Player decision | Persistent result and proof |
|---|---|---|
| 14 · The Junction | Pick an end of a severed power line. Cross the rich exposed shoulder or dig around it. Recover the shield plans. | The circuit closes in either order. A new refuge makes the first thermal crossing affordable. |
| 15 · Thermal Fault | Read a vent cycle. Cross with the shield or take shelter and open a bypass. Divert a jet into a basin. | The cooled route stays cool. A later escort can traverse it without synchronising to the cycle. |
| 16 · Outer Workings | Use the repaired service cradle to fit a stabiliser. Hold a drifting coupling, find 09, cut a turning pocket and test the return. | Ship and tug can detach, resume and rehearse the first bend. The berth projects clearance before departure. |
| 17 · The Last Tow | Choose a prepared route or widen a weak point. Bring the ship that saved you back to the centre. | Test a quiet homecoming against restored traffic on the same player-made tunnels. Continue exploring after credits. |

**Alpha decision.** Complete all [twelve encounters](docs/GAME_DESIGN.md#six-expeditions-and-twelve-encounters) from a clean world and a demo import with no helpers. Make every interrupted escort recoverable. Cut a repetitive errand before cutting route choices. Freeze content and the save format once the last tow works.

## How to decide what to change

Watch before explaining. Record build, device, input, seed and prior experience with permission. Count everyone who starts, including people who stop. Mark first movement, useful cut, docking, purchase, branch choice, first reception, first obstacle, drill, link and homecoming. Separate active play from map or menu time. Do not collect identifying data by default.

| Observation | First change to try |
|---|---|
| Players hold thrust past the first seam | Make the first paying break and affordable return more legible. |
| They open the shop but leave without buying | Put the next earned fitting in focus and test the exact shortfall beside its price. |
| Everyone takes the same second trip | Improve the quiet branch's promise, then swap the bearings on the same seed. |
| They run dry before bringing 04 home | Check the actual tunnel, turns and passive equipment draw. Test whether the optional battery suggestion arrives before the pilot leaves home. |
| They have no reason to revisit a tunnel | Move the next discovery to the other end of that route. |
| They forget who was rescued | Give the returning ship a clear movement, sound and occupied berth. Ask which ship still needs help. |

**Initial demo targets.** Observe at least ten fresh starts on each primary control scheme. Aim for 8/10 buying Laser Power without coaching, 7/10 explaining the fork, 6/10 bringing 04 home in a sitting and no repeated save failure or unavoidable tow. Track the median and spread of active times. Short, satisfying runs count. These are proposed decision rules.

## Demo release checklist

- [ ] **Route and economy.** Sample both orders at 30, 60 and 120 Hz, door approaches from eight headings, optional spends, one lost load, interrupted escorts, an empty crystal reserve and a no-helper finish. Record failing seeds permanently.
- [ ] **Devices.** Desktop Chrome and Firefox, iPhone Safari and installed mode, Android Chrome and installed mode. Include a small portrait phone, landscape, rotation, a cutout, focus loss, reduced motion, larger text, muted play and a background interruption.
- [ ] **Saves.** Verify generators 31, 32 and 35 in their own slots, damaged storage, backup recovery, old clients, open breaches and incomplete writes. Preserve a rollback build that can read the new saves.
- [ ] **Performance.** Target control within three seconds on a warm start and 95% of frames within 33 ms over 15 minutes on the slowest supported phone, including swarms, particles, saves, the map and a long flight.
- [ ] **Release.** Stamp [HTML](index.html), [configuration](js/config.js) and [worker](sw.js) together. Install the new shell over the previous one and reopen offline. Check the stable HTTPS address, icons, credits, rights, support path, local-save notice and optional feedback consent.

Run `node --test tests/*.test.cjs` with Node 24. Use [the playtest sheet](docs/PLAYTEST.md) to record the human checks. Automated flight is a repeatable test of feasibility. Treat comprehension, pleasure and accessibility as open questions until seen in use.

## From free demo to paid game

Prepare a 15-second cut of a seam breaking, a glass deflection, a returning signal and two ships arriving. Show footage from the shipping version. Publish the controls, intended length, storage limits and opt-in channel. Recruit beyond the immediate development circle. Triage after 24 hours, 72 hours and one week.

At two weeks, review reach, completion, deliberate route reuse, repeat sessions and requests to continue. Seek at least 30 independent completions and 10 of those players explicitly requesting the next expedition before funding M3. Record the denominator and distinguish invitations from organic discovery. Validate willingness to pay separately with a priced offer. Estimate break-even purchases from remaining production, distribution and support cost divided by net receipts per copy. Include platform fees, refunds and taxes in sensitivity checks.

### Paid production and launch

| Milestone | Work | Exit decision |
|---|---|---|
| M5 · Beta | Run the entire campaign with new and returning pilots. Stress late saves, detours, emergency tows and maximum equipment. Verify accessibility, platform transfer and the performance floor. | Clear crashes, data loss, purchase errors, inaccessible controls and blocked jobs. Re-test on affected saves. |
| M6 · Release candidate | Freeze a build. Finish store media, pricing, credits, privacy, ratings and installation guidance. Rehearse purchase, restore, offline launch, import, update and rollback. | Approve the exact tested binary and compatible fallback. Assign a support contact, issue triage and patch owner. |
| M7 · Launch and first month | Stage distribution when supported. Verify the delivered build, payment and save continuity. Review reports after 24 hours, 72 hours, a week and a month. | Stop expansion on a broken purchase, lost world, repeatable freeze or blocked rescue. Preserve the save, fix and add a regression. Review refunds, completion and support load before another platform. |

**Ownership.** The design lead owns field observation and tuning. Engineering owns fixtures, save compatibility and performance. The release owner owns the candidate, support route and rollback. One person can cover all three. Record each milestone decision with evidence and what was cut.

## Scope and design backlog

Prioritise the first homecoming, a useful chart and credible routes. Keep base raids, multiplayer, an endless world, combat bosses, procedural dialogue, daily rewards, prestige resets, cloud accounts and paid currency outside the launch plan. Reconsider chunked terrain only after measuring a genuine storage or travel limit. Quiet stretches, a familiar landmark and one unforgettable return are worth more than another layer of upgrades.
