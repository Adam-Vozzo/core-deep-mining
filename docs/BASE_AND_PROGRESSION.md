# CORE · Build a way home

**Original review of b40**  /  [Playable b41 changes and test notes](B41_DOCK_AND_FLIGHT.md)  /  [Earlier dock study](dock-study.html)  /  [Roadmap](../ROADMAP.md)  /  [Campaign](GAME_DESIGN.md)

The first three stages below have playable implementations in b41. The audit describes the b40 baseline. Catalogue consolidation, freight, economy recovery and the player acceptance checks remain open.

**Make the next trip the unit of progression.** Give the pilot a reason to cut a particular tunnel, a reason to improve it and someone who will use it. Let the central station fill up with the ships, tools and traffic the pilot brought back.

The best opportunity is the first apparently wasted trip. A pilot comes home with enough crystals to rescue 04 and too few minerals. Send them to the stranded ship. The glass throws their beam into a nearby seam. They earn the missing minerals, hear 04 for the first time at close range and cut their future return route in the same flight.

**Scope.** Cruise Drive is live in b40 for 80 minerals under BASE → Ship. Existing b39 pilots who rescued 04 retain it. The rest of this document is a proposal. The [interactive study](dock-study.html) uses illustrative trips, a simplified route drawing and local, reversible purchases. Its starting balance is rounded from seed 73. It cannot access a game save.

## What the b40 baseline rewarded

The table records checkpoint `fa0a533`. Run `node tools/progression-audit.cjs` there to reproduce the old factory comparison. In b41 the [audit](../tools/progression-audit.cjs) steers the real ship at 60 Hz on the same ten seeds, checks stored scanners against the basic loadout and reconciles assigned jobs with their receipts. It compares direct mining-first flights, enters the 150u home ring, then records banked cargo. It omits human search time, mistakes and optional detours. Use these results to tune the economy. Measuring completion rates requires player sessions.

| Decision tested | Observed in b40 | Design consequence |
|---|---|---|
| Return with 18 minerals and fit Laser I | First gallery return banked 287–295 minerals and 12–13 crystals. All ten runs needed two gallery trips to pay 360 minerals and 8 crystals using this route. | The shortfall is 65–73 minerals. Sending pilots back for more crystals misdiagnoses the problem. |
| Stay until 46, fit Laser I and Cargo I | Capacity rose from 300 to 480. All ten first gallery returns funded the full project, with 454–472 minerals and 19–20 crystals. | Keep this shortcut. Make the extra 180 capacity legible. Don’t force a tutorial return at 18. |
| Fly to 04 and back after fitting the drill | 38–74 charge left at the ring. On seed 73, adding affordable Scanner I changed 38 left to empty at 157u. Seed 101 fell from 43 to 4. | A pilot can spend hard-earned ore to lose the ability to get home. Offer free removal and show the power impact before payment. |
| Complete 04 on the basic route | After unloading, 242–443 minerals on hand. Factory, Battery I and Cruise total 232 minerals plus 2 crystals. | Most of the apparent choice can disappear in one visit. Make the next decision about where to use a bot or power stop. |
| Repeat the same open 750u flight | [Flight tests](../tests/cruise.test.cjs) and timing at 60 Hz give about 15.9s without the drive and 9.1s with it. | Straight cuts are valuable infrastructure. Preserve that payoff when designing automation and fast travel. |
| Buy five levels of Bot Drills | Ten active minutes each on three seeds gave identical terrain and balances at levels 0 and V. Stock deliveries of minerals stopped by 109s and 63s in two runs. | Remove this purchase from sale first. The basic pulse already clears every ordinary cell it hits. |

Three structural problems deserve attention before expanding the radius.

1. **The same home ring has competing menus.** Keyboard interaction opens the nearest building, while tapping BASE and selecting the Shipyard tab can reach a duplicate shop. The Factory has a separate panel. A factory placed on the first standard 64u pad has an 80u recharge field, entirely inside the home field. Its geographic value is unclear. See [interaction and construction](../js/game.js) and [shop UI](../js/ui.js).
2. **The navigation rules contradict each other.** The Wreck Compass can point to an unheard wreck anywhere. The [radio](../js/expedition.js) can retain one wreck target, then stops tracking calls after one pending or working outpost. A different salvage can consume that opportunity. The [home estimate](../js/ui.js) ignores cruise and passive recharge. A purchased auto-targeter can fire at a side wall and prevent cruise.
3. **The outer economy pays for skipping the return.** The 4,000u disc has 28 wrecks cycling six special patterns. Each outer wreck beyond 2,600u instantly banks 880 minerals, 66 crystals and 13 catalyst. A single one covers even the most expensive special fitting. That payout bypasses cargo capacity, the tow penalty and the best visual moment in the game. See [wrecks and salvage](../js/game.js), [depth](../js/world.js) and [prices](../js/economy.js).

## The new dock

Use one interaction throughout the home ring. **Expedition**, **Ship** and **Station** stay in the same places. Tapping a specific building deep-links into that same interface with a way back. A pilot can close it and fly immediately. Never auto-open it on deposit.

| View | The decision | First screen |
|---|---|---|
| Expedition | Where do I want to go next? | One pinned project, the full cost including dependencies, the exact shortfall and one action. Pin a known seam, follow a received call or fit the complete project. The player can dismiss or replace the suggestion. |
| Ship | What will change on my next flight? | Current hold, charge and thrust endurance. Show exact before/after numbers on the relevant row, the price, what remains for the project and a reversible fit control. Keep owned equipment in a separate foldout. |
| Station | Who is working, and where can I recharge? | A lit berth for each rescued ship, a bot’s assignment and last delivery, plus restored stops with their location and purpose. Select a stop to pin it on the existing map. |

Keep the bank legible while the world is dimmed. The unload fan still runs from ship to CORE. Immediately credit the authoritative amount once. Show the two inventory rows moving in opposite directions. A purchase during the animation must never appear to refund itself. Use names and symbols, explicit missing amounts and a status label in addition to colour. Keep the selected row in view after a purchase, with keyboard focus on the next meaningful action. Use a single column and large thumb targets on phones.

**Build a project in one action.** If the pilot selects Plasma Drill without a yard, show 120 for construction and 240 + 8 crystals for the tool. Charge 360 + 8 once and light the yard pad. If they built the yard separately, deduct only the tool price. Check the pad, resources and ownership before changing anything. Persist both changes together. A full pad should offer a reserved construction socket. Optional purchases show the projected drill shortfall even if the drill was already out of reach. No forced reservation.

## The opening, flight by flight

1. **First cut.** The pilot sees the starter seam, collects ore, hears the hold fill and unloads at CORE. Laser I costs 18. If the pilot keeps mining, show a small second milestone at 46 for Laser I plus Cargo I in the inventory. Keep one instruction on the flight HUD. Refitting should visibly change the nozzle or hold.
2. **Pick a bearing.** Let 09’s last sighting and the marked crystal region compete. The pilot can scout first, mine first or ignore both. Keep 04 off the map before reception at 340u. The ship supplies the call. On close approach, 04 speaks through the glass.
3. **Let a failed shot pay.** Place a finite amber seam beside the approach to 04’s shell, just inside the reflected beam’s reach. Tune it to yield 85–110 minerals after yield modifiers when worked fully. Test the approach from several angles. A glancing hit should light the seam and free real pellets. Keep it accessible with an installed drill. Mark those cells as protected from bots. Never respawn the ore. An early scout can use this haul for the yard. A mining-first pilot can close the gap here. A prepared hauler can skip the scouting flight.
4. **Rescue.** Fit the drill, breach the chamber, approach 04 and follow the player's actual cut home. Leave the link automatic. At docking, a second berth lights up. 04 now logs multiple distress calls within 480u and can coordinate a salvage repair. Cruise remains an independent purchase. Keep the close camera and one-handed steering.
5. **First expedition beyond home.** Rescue opens a choice between a known long route worth upgrading and a newly heard call. A Factory can be built before or after the salvage. The first restored stop should put a previously marginal trip comfortably within reach. Let the pilot see this on their map and try it immediately.

**Worked example from the study.** Start at 292 minerals and 12 crystals. The 96-mineral scouting example raises the bank to 388. The combined project leaves 28 and 4. Spend 28 on Cargo I, or keep it toward the 32-mineral battery. Buying the 80-mineral drive before scouting leaves 308 after that same trip, still 52 short. The player should know that before pressing Install. Actual flights pay for rock removed, never a scripted trip reward.

## What to do with every upgrade

Use **permanent refits** for reliable gains, **switchable equipment** for anything that changes control or draws extra power, and **station projects** for lasting changes to the map. Keep equipment owned forever. A player may change the active set freely while docked. Avoid slot limits until playtests show a reason for one. Show two or three relevant purchases first, with the whole known catalogue one tap away.

| Current equipment | Proposed treatment | What a pilot should notice |
|---|---|---|
| Laser Power, Beam Amplifier, Overdrive Core | One cutter line. Keep the 18-mineral introduction. Give the first three power steps distinct nozzle marks. Use Amplifier as the visible thick-beam milestone. Put recovered Overdrive at the end of this line. | Faster bites on the same face. Compare cut time on one standard wall. Keep the small starter beam. |
| Cargo Hold | Keep 28 minerals for 300 → 480. Show the load left behind on the last full trip. Prototype three visible tiers before selling more. | Stay at a rich face longer and return with a larger deposit fan. |
| Energy Capacity, Reserve Cells | Combine into one battery line. Keep 32 minerals for 300 → 375 and the recharge benefit. Turn Reserve Cells into the final housing. | Show seconds of full thrust and simultaneous cutting. Give the player the extra charge at the powered dock when fitted. |
| Home Navigator | Keep at 24. Compare verified routes to home and known chargers. Price bends, acceleration, active equipment and credible cruise segments separately. | A reliable bearing when purchased. Mark unknown route segments uncertain. Never promise a time through rock. |
| Cruise Drive, Afterburners | Keep the 80-mineral drive and its 1.2s ramp to 1.8×. Make Afterburners a later handling refit for quick starts after turns. Preserve b40’s existing speed bonus for owners during testing. | The drive pays off on the straight. Handling pays off in bends. A pilot can cut a better route. |
| Hull Plating, Phase Drive | Combine into a hull line for backing free of ordinary rubble. Replace the full-speed promise. Current rock friction survives the thrust bonus. Glass still requires drilling. | A clean escape from small snags while tunnels retain their value. |
| Plasma Drill | Keep automatic penetration as the default once equipped. Test a dock-selectable reflective cutter for pilots who enjoy bank shots. A labelled control at BASE restores the drill for free. | Preserve the satisfying early mechanic without a new flight button or a surprise ricochet during a rescue. |
| Vein Scanner, Resonance Scanner, Floodlight | One survey section. Keep the free 60u scan. Let pilots run any owned scan strength, including off for the paid extension. Highlight catalyst only inside the current scan. The lamp reveals texture, never hidden ore. | Exact sensor cost, visibility and changed endurance. A reduced-effects setting must not reduce gameplay information. |
| Wreck Compass | Become a directional receiver for calls within range. Improve reception near a boundary. Keep all previously heard calls in the log. | Search by signal, choose a known contact, leave unseen terrain black. |
| Tractor Beam, Siphon Array | One pickup line. Limit advanced collection to reachable loose cargo on the current route. Use the existing pellet → ship → collector sequence. | Fewer missed pellets. No unloading through sealed walls. |
| Recharger | Show its current 4.8 charge/s against the active draw. Test regeneration when coasting, with a visible limit away from power. | Recovery after careful flying. Outposts remain desirable on long routes. |
| Twin Emitters, Pulse Driver, Targeting Array | Free dock selection between the original beam, two 60% beams and a timed pulse. Make auto-targeting a separate assist. In an open forward lane, sustained travel takes priority over side targets. | A narrow pilot cut, a wide carrier cut or rhythmic bursts. Slowing and aiming still mine normally. |

**Power preview.** For the starter battery, full thrust uses 9/s and cutting adds 7/s. Show **33s flight · 18s cutting**. Scanner I adds 2/s, giving **27s · 16s**. Scanner III takes 6/s even at rest, more than the Recharger supplies. Round available time down. Include the actual net equipment cost and separate conditional effects. Treat the result as endurance in free space. A navigation estimate needs a verified path, turning time and a safety margin. Offer **Store scanner** next to the preview. Keep the ship’s local gauges in flight.

**Prices to keep stable during the first test.** Keep the five Ship prices, yard, drill and first Factory as in b40. Minerals fund ordinary growth, crystals fund new tools and catalyst goes toward recovered specialist technology. Keep catalyst out of the first rescue. No extra currencies, research clocks, prestige resets or mandatory daily income. Change one price only after testing the associated decision.

## Give the station work the player can see

**CORE keeps the bank.** At the start a single white dock sits in the amber pocket. The first advanced tool unfolds a lit yard arm. On rescue, 04 visibly settles in a survey berth, its receiving light repeating the familiar call. A factory adds a launch cradle. Future home upgrades occupy purpose-built sockets and leave the main flight approach clear. Any existing structure remains reachable from Station. Preserve the pronounced large-haul unload even as the network grows.

**One Factory, named jobs.** Use the existing 120 minerals and 2 crystals for the first bot. A job needs a known route and real material. Pick the last visited profitable seam or a bend where cruise repeatedly dropped. Let the player accept the suggestion in one tap at BASE, change it on the local map or fly without assigning anything. The bot follows the pilot’s cut, does a finite job, then flies home with a receipt. Stop on depletion or obstruction. Show the reason and a map pin. Bots cannot mine a starter seam, a required deposit, an unopened seal or a hidden area. They cannot complete rescues.

| Current factory item | Proposed job rule |
|---|---|
| Additional factories and Expand Bay | One roster, with additional bays for simultaneous jobs. Convert existing factories to working cradles. Show busy, idle and blocked helpers by name. |
| Bot Travel Range | Reach one more verified route segment from home or a repaired stop. Preview newly reachable jobs before purchase. |
| Bot Drills | Suspend sales. Its weakest stock pulse is 3.2 × 0.4 = 1.28 against maximum density 1. Trial a shorter pulse interval on actual mining jobs. Verify a measurable reduction in job duration before selling it. |
| Bot Hoppers | Increase the real payload per trip. Show likely loads for the selected seam and return excess to the remaining seam or loose pickups. |

**Post-rescue radio.** Track heard IDs separately from the selected destination. A new call can be heard while another is pinned. Deduplicate calls by hull ID. Each repair attaches to its own wreck. Clear that contact only. If 04 or a Factory arrives later, recognise salvaged parts already brought home. The first outpost should reveal a new expedition through a call within range, with a visual equivalent when muted.

**Make salvage worth bringing home.** Preserve the discovery and unique schematic on contact. Give a one-time emergency charge at a stranded hull if needed. Test a recoverable part in the ship’s existing tow position and one ordinary hold’s worth of loose material at most. Take only what fits, leave the rest marked at the hull. A tow loses half the carried ore and leaves the part waiting. Keep rescue links exclusive. Never erase a unique unlock or generate the same cargo twice. At home a Factory can return the part to the site as a charger. Later wrecks can instead supply a specialist fitting or repair a freight line. Preview the exact result before departure. Keep the first mandatory route recoverable without a particular random wreck.

**Restrain construction.** Use the existing Beacon Tower internally for a repaired charger. Trial the Scanner Array as local coverage at a staffed stop. Defer the Refinery multiplier and automatic Ore Depot. Both risk replacing flight and the home deposit. Leave the four experimental construction toggles in the developer menu. Keep tension in power, cargo, space and rescues. Skip raids, base defence and maintenance chores.

## How progression travels across the disc

| Region | New skill or choice | What stays changed |
|---|---|---|
| Core Basin | Pick the first return point. Grow the hold or fit the cutter and scout. | A working dock and two useful bearings. |
| Crystal Galleries | Use a reflected beam, install the drill, connect the branches and lead 04 home. | Survey berth, permanent cut, logged distress calls. |
| Freight Tunnels | Reach a wreck, restore a stop, widen a corner for a carrier. Let Floodlight reveal freight reflectors. | A route that can carry larger ships, a visible service run and a charger. |
| Thermal Fault | Use shelter between vents. Choose a short exposed crossing with a recovered shield or carve a cooler bypass. | An exhaust route that stays open for later traffic. |
| Outer Workings | Fit a stabiliser, join two known routes and tow 09 through the network the pilot built. | The last berth lights. Keep the world and optional rescue jobs accessible. |

The last three regional challenges are future work. Keep the 4,000u radius through these tests. If commuters still spend too long in cleared spaces, try a powered straight section between two repaired sites. It should accelerate ships only on that verified passage. Measure repeated travel before committing to fast travel. Keep the footprint of a long voyage visible.

## Build order and release checks

| Order | Smallest playable change | Evidence to continue |
|---|---|---|
| 1 · Trust | Retire ineffective Bot Drills purchases, correct Phase Drive copy, preview active drain and allow free deactivation. Add pre- and post-purchase route estimates. | Seed 73 can fit Scanner I, see the lost margin, store it and repeat the successful flight. No repeat charge. A saved fitting remains in its chosen state. |
| 2 · Dock | Unify the three entry points, add the project row, show the post-spend gap and quick-fit the yard and drill. Add the seam by 04 in a separate test pass. | At least six of eight new pilots can identify what they need and where to fly unaided. Observe scout-first, haul-first and prepared arrivals. No forced second visit to a depleted site. |
| 3 · Crew | Persist multiple calls, ship the first bot job and repair one charger. Record route time, work, yield and idle cause. | On seeds 42, 101 and 1755, a completed job pays exactly once or reports a real obstruction. A second call still works after a repair. A player can explain why a particular stop matters. |
| 4 · Freight | Bring home one wider hull along a route the player altered. Compare a self-cut bypass with a helper assignment. | At least half of eight pilots reuse a deliberate cut. The job changes an actual route. Waiting at home never beats active mining. |

**Migration and failure cases.** Keep b40 saves, seeds, routes, purchases, balances, received positions and excavations. Add active flags separately from ownership. Preserve working combinations on import until the player changes them. Credit discontinued purchases once from recorded levels and historical costs. Preserve existing outposts. Snapshot the old save, version the change and test interrupted writes at purchase, salvage, dispatch and delivery. Never charge for a failed placement. Test stock, early Factory, lost load and exhausted starter branches across a wider seed sweep. Reserve replacement crystal in reachable rock. If it is exhausted, offer a one-time recovery job credited only to the missing project amount.

**Watch the next playtest.** Record the first intentional return, purchases, the reason for a second trip, minimum arrival charge, time spent on already cleared routes and the first moment someone voluntarily improves a tunnel. Ask *“What did that upgrade let you do?”* A good answer names a place, a route or a ship the pilot could finally reach.
