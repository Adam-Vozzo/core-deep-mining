# CORE · The Last Tow

**Master game design · Centre-out campaign**

[Playable build and roadmap](../ROADMAP.md) · [First expedition design](CORE_DESIGN_PROMPT.md) · [World research and flight study](CENTRE_OUT_RESEARCH.md) · [Historical b31 review](B31_REVIEW.md)

> A tug brings you home. Hours later, you have to get it back through the tunnels you cut.

CORE is a single-player mining adventure played with one hand. The last powered dock sits at the centre of an immense, fractured world. Pick a signal, work a seam, decide how much further you dare go and bring the haul back. The passages you cut survive every trip. Eventually someone bigger than you will need one.

**What this document covers.** The b41 prototype tests the opening around a central BASE. The [roadmap](../ROADMAP.md) records what is playable and the [first expedition brief](CORE_DESIGN_PROMPT.md) governs the demo. This document describes the proposed premium game. Treat times, prices, dimensions and encounter counts as tuning targets. Keep faster solutions when players earn them.

[World](#world) · [Campaign](#campaign) · [Flight and mining](#flight-and-mining) · [Power and rescue](#power-and-rescue) · [Economy](#economy) · [Presentation](#presentation) · [Persistence and replay](#persistence-and-replay) · [Release decisions](#release-decisions)

| Scope | What it covers |
|---|---|
| Prototype | [Seeded sites and geology](../js/world.js), [survey chart](../js/chart.js), [04’s call, chamber and return](../js/expedition.js). The optional follow-up uses a Factory and the first salvaged signal to establish an outpost. |
| Demo polish | Establishing shot, more readable cuts and branch clues, real-device tuning, purchase recovery and accessibility checks. |
| Campaign proposal | The five expeditions after First Rescue, specialist tools, escort clearance, optional encounters and post-credits traffic. |

## Design priorities

**The first cut is worth making.** Test the ship in an empty practice chamber with money and objectives hidden. A pilot should enjoy tracing a curve, shaving a corner and threading the gap. Retain the first-frame flare, the notch in the rock, a sound for each material and the freedom to change direction mid-cut.

**An expedition starts with a choice.** After the first marked haul, give two leads with different benefits. A silent charge station changes how far you can travel. A glittering fault changes what you can afford. Show enough evidence to form a plan, then let a surprising opening interrupt it.

**The tunnel is the most valuable thing the player builds.** Every essential outbound challenge must change a later trip. Turning around can reveal a better angle on an awkward bend. A narrow cut becomes a shortcut, a new safe crossing or the limiting width for a tow. If two tunnels never offer a reason to connect, move their destinations closer together.

**Home keeps the score.** One trip runs from leaving BASE power to re-entry. An outpost stop remains part of the same trip. In a few minutes a pilot can leave a pin, bank ore or power a refuge. Over several trips they can bring back a crew member. The crew, their tools and the sockets they occupy should tell a returning player what happened last session.

## World

### A fixed home and an unknown horizon

BASE and the new ship start at the origin of a **8,000-unit-wide disc**. The world stays north-up. A skippable establishing view shows the outer silhouette, a single light at its centre and the short path of an incoming tug. Follow that light down to the dock. The first target sets the ship's heading. On resume, restore the saved position and heading.

The pilot sees a place name, distance from BASE and the cost of getting back. The prototype raises ore rewards with distance until 2,600u. The new outer belt keeps that payout and adds 16 wrecks, overlapping gallery shelves, freight corridors and a second fault. A pilot can find a quiet cave near the edge or difficult rock early. Reaching the perimeter grants a view across the broken shell and a survey mark. The rescue determines the ending.

**Why keep this size?** The entire first expedition fits inside 650 units, about 16% of the radius and 2.64% of the area. Three quarters of the disc lies beyond halfway. Concentrate expensive authored work along routes that cross and rejoin. Leave some outer space quiet enough to hear a distant machine.

### Five regions players can read

The ranges below are approximate distances from BASE. They overlap by design. A region should still be recognisable with scanner highlights and audio off.

| Region | Terrain and landmark | Decision on arrival | What stays changed |
|---|---|---|---|
| **Core Basin** · mostly inside 450 | Broad amber pockets, blunt seams, circular cable sockets | Bank a first haul or follow 04’s call | The dock grows a Shipyard. A second way into the basin makes an approach easier. |
| **Crystal Galleries** · 300–1,200 | Splintered faces, narrow crystal necks and occasional glass vaults | Trace a rich spine, break a neck for a quick yield or circle a sealed room | Empty sockets outline spent seams. A drilled shell stays open. |
| **Freight Tunnels** · 550–1,700 | Parallel ribs, paired reflectors and wide sidings broken by rockfalls | Reconnect an older, wider tunnel or enlarge a direct cut | Guide lights illuminate a usable lane. A recovered carrier unfolds into a charger. |
| **Thermal Fault** · one broad bearing from about 1,000 | Striped vent mouths, ash drifting out of cracks, cool pockets on the lee side | Spend shield power crossing a jet or divert its flow from shelter | A diverted outlet cools a crossing. Its stripes go dark and condensate marks the new channel. |
| **Outer Workings** · prevalent beyond 1,550 | Suspended dust pulled sideways, separated service bays and isolated calm chambers | Cross a current with room to drift or shelter behind a rib and make a shorter cut | A secured berth gives the tug a place to stop. A recovered line leads back towards the centre. |

**Read the landscape twice.** A dark pair of studs seen during a crystal run becomes a route marker after 04 explains the freight system. The familiar side of a vent turns out to be its safe maintenance face. The outside of the glass room where 04 was found can later serve as a recognisable turning point. Reuse structures before introducing another marker type.

### Generation and guarantees

The map owes every pilot a solvable set of problems. The seed decides where those problems sit, how passages join and what temptations lie along the way.

1. **Establish the basin.** Use an eight-unit terrain grid. Clear a 68-unit starting pocket and reserve building pads. Place a paying face 255–285 units away along the initial heading. With a 150-unit charge ring and roughly 89 units of combined hull offset, beam and cut reach, earning the marked haul requires leaving power. Protect it from helpers.
2. **Shape broad formations.** Give each region a slowly varying seeded field. Start with lobes 300–600 units across. Bias by radius and favour one bearing for heat. Blend the strongest two fields for rock density and use the dominant field for landmark selection. Layer local noise for caves and ore. Interrupt long dense runs with quiet bays. Preserve the physical boundary.
3. **Reserve the first fork.** Place the crystal branch 414–428u from home and 04's chamber 590–634u out on the opposite flank. Retain an empty turning pocket on the rescue approach. Vary the bearing by seed. In the next slice, offer a thin shoulder between approaches that the player can choose to cut.
4. **Build a network of later sites.** Place a freight entrance near an earlier discovery. Choose the next service bay by the cost of a flight from an existing one. Give the thermal manifold a safe access face and room for a separate exhaust channel. Reserve a clear turning pocket beside 09. Each later district needs at least one route that reconnects to an older district away from BASE.
5. **Scatter optional content last.** Fit wrecks, vents, pockets and side jobs into remaining space. Check clearance, spacing, visibility from likely approaches and the value of an excursion. Keep independent random sequences for mission placement, incidental salvage and decoration. A new dust effect must never move a wreck.
6. **Validate the journey.** For each essential stop, simulate approach while it is unpowered, a retreat and a return with the intended load. Check a focused mining route against real prices and capacity. Test both orders of the opening fork. Sweep for bypasses into sealed interiors. Retry the failed site deterministically, then fall back to a tested local arrangement. Keep the rest of the seed stable.

A seed passes when an ordinary ship can complete the story with required tools, starter cargo space and no helper. A skilled player may reach a later bay early, open the far approach and leave a useful pin. Preserve that work when the rescue catches up.

### Chart and bearings

Whole Disc keeps unvisited space black inside a fine outer line. Colour follows the rock only within the survey. Local centres the pilot. First reception puts 04’s position on the chart without revealing the tunnels leading there. Only the scanner identifies buried materials. Later chapters should add parked companions, known hazards and the last measured clearance of a route.

Local stays centred on the pilot. Whole disc stays centred on home. Use the region as the heading and the distance from home below it. The half-opacity flight trace lets the amber cut stand out. Choosing Home gives a labelled destination for free. Leave automatic guidance off until the pilot installs Home Navigator. Then one amber needle indicates the next verified bend or the home bearing, and the HUD names the destination and estimated time. Hide the estimate for an unknown route.

## Campaign

### Product boundaries

| Experience | Target active play on first completion | Finish |
|---|---|---|
| Free browser demo | About 15 minutes | 04 reaches BASE. Tug 09 requests a tow, with its position missing. Continue exploring or pick up the next chapter in the same world. |
| Proof chapter | 30–45 minutes total, including the demo | The wider carrier reaches the freight bay and powers a new approach. Test a purchase at an explicit price. |
| Premium campaign | 3–5 hours total, including the proof chapter | 09 crosses the home ring behind the pilot. Retain the entire world after credits. |

These figures include time spent deciding, exploring and learning. Never require a certain number of trips or stretch a crossing to meet a duration. A shorter enjoyable route is worth keeping.

### Six expeditions and twelve encounters

#### First Rescue · about 15 minutes

**1 · The empty cable.** A striped tug tows a powerless white ship to the only lit dock. It taps two short pulses and a long one down the cable. A reply comes from the outer workings. Tug 09 sets out for 04's last reported position on the freight line. The player wakes in the white ship facing an amber seam. A first haul pays for Laser Power I. 09 gives a last known sector. The chart marks a crystal deposit on the opposite flank. The opening tow is planned for slice 05.

**2 · The answering light.** Fly southeast or southwest according to 09’s message. Inside 340u the stranded ship sends two short notes and a long one. Its call quickens as the pilot approaches. A pulse shows the direction with sound off. At 135u the first clear sentence arrives. The pilot can scout first or arrive with a drill after mining crystals. The chart retains the fix when the call fades.

The contact resolves into a lamp behind glass. Before the drill is fitted, the beam bounces off the seal and can cut a neighbouring wall. Turn to aim the second ray. Show the fitting that opens the seal. Return with the Plasma Drill. When the first hull-width gap opens, the little survey bot turns towards the ship. Fly close to link and lead 04 home. In b41, docking both ships extends wreck detection to 480u. Each charger towed home can power a stop at its own wreck once a Factory is built. In the proposed demo ending, a second cable lights. The tug's three pulses come through on the restored receiver. **“My drive's gone. Can you tow me home?”** The last intact part of the message identifies the freight line. End the demo with 04 beside the empty cable.

#### Dark Gallery · another 15–30 minutes

**3 · Twin reflectors.** At BASE, 04 sketches a pair of white studs the pilot may already have flown past. A Floodlight sweep across the first stud casts a narrow line towards its partner. An obstruction breaks that line. Cut the obstruction directly or approach from a nearby cave. Lighting both reflectors releases the service carrier's brake and reveals the width stripe along its flank.

**4 · The scraped elbow.** A short return turns sharply at a bend scraped pale by earlier traffic. The carrier fits the entrance and catches the inside corner. Park it, shave the elbow or open a second entrance to the longer, intact freight lane. A player who prepared enough space on the way out sails through. At the freight bay the carrier lowers its deck into a charging pad. One of 09's striped guard plates is wedged underneath. Its heat marks point towards the fault.

#### The Junction · 35–55 minutes

**5 · Two ends of a broken line.** A collapsed feed line has one live end near the carrier and another inside a familiar crystal cave. Trace the hollow conduit from either side. The exposed side pays well. The quiet side has space to turn. When the two ends share an open passage, a maintenance shuttle threads a cable through the cut and powers a forward relay. Watch that first crossing from the pilot's ship. The shuttle takes the player's route.

**6 · The cool face.** The relay reveals a maintenance bay divided by a hot plate. Three scorched stripes on one side end abruptly at a sheltered access joint. Circle the plate, free the shield pattern and try the new Thermal Shield against a harmless stream of sparks. A second exit links the bay back to the freight route. Players who prepared it earlier can use it immediately.

#### Thermal Fault · 50–85 minutes

**7 · Breathing room.** A vent darkens, draws dust inward and exhales across a straight crossing. A short first crossing has a refuge on both sides. At the next mouth, a partly buried alcove lets a cautious pilot split a longer passage. A fast pilot can commit to the lull. The shield absorbs a mistake at a visible power cost. A missed crossing pushes the pilot back to shelter.

**8 · The spillway.** A pressure manifold feeds the vent that blocks the freight lane. Its maintenance diagram shows a dry catch basin. Open the marked exhaust face and cut a continuous path to that basin. Ash traces the new route, the crossing cools and a waiting service sled passes through. A direct bypass can get the pilot across early. Diverting the exhaust lets the repair cradle run continuously.

**9 · The cradle.** The cradle tries to close on an empty outline twice the width of the player's ship. Free a jammed arm with a precise cut or approach through its counterweight well. The arm projects the tug's turning envelope onto the repaired crossing. Recover the Gravity Stabiliser pattern and a partial bearing from the last occupied berth.

#### Outer Workings · 45–75 minutes

**10 · The drifting socket.** Suspended dust bends around anchored ribs. A stranded relay swings in and out of shelter. With the stabiliser fitted, a short steering drag holds the ship against the drift while the cable seats. A patient pilot can clear room for the socket to settle against a rib. Once seated, the relay powers a calm departure point. The two bearings finally intersect at a berth marked **TUG 09 · SIGNAL LOCKED**.

**11 · The missing berth.** Follow the reply through abandoned docks, each holding one piece of an interrupted repair. Tug 09 is wedged across two exits. The near end opens onto a narrow shortcut. The far end faces a wider bay through moving dust. Expose the coupling, clear a turning pocket and inspect the route with the projected hull. Let the pilot rehearse a bend, park the tug and work on another section before committing.

#### The Last Tow · 20–40 minutes including preparation

**12 · The way home.** Depart on either prepared route. A narrow elbow that saved power hours ago may now need widening. An earlier spillway can save the long way round. Allow a rest or change of route at every powered bay. The last uninterrupted flight should take minutes. Keep quiet portions where players recognise their own work.

At BASE, repeat the opening shot with the two ships reversed. 04 runs a cable out to the tug. A short pause, two little pulses and a long one. Hold on the occupied berths. Then send the first service traffic along the player's actual network. Offer a route trace, credits and immediate return to free flight.

### Discoveries off the main route

| Find | What draws the pilot away | Play and lasting payoff |
|---|---|---|
| **The bell** | A hollow note in a mineral spine repeats at each hit. A paired outline carries the cue when muted. | Cut a small cavity around its source to hear the intact dock chime. Recover a chime choice and a diagram of the nearest side pocket. |
| **The twin hoppers** | Two ore carts separated by a sliver of rock carry matching inventory marks. | Join them from the cheaper side. One finite bot assignment becomes available. A player without a Factory can mine the untouched cache directly. |
| **The shadow dock** | A second cable silhouette appears behind a lit thermal refuge. | Divert a minor jet or approach from the blind end. Open a sheltered parking bay that shortens one tug leg. |
| **The last window** | A patch of quiet amber rock interrupts the outer current. | Cut to a reinforced observation port. Its plaque records the previous shift's bearing home. The chart gains a view of the restored network from its furthest visited point. |

All four are optional. Keep one small surprise near a regularly travelled line so even a player pursuing the call directly has the chance to wander.

### Optional first outpost

After 04 comes home, the pilot can search farther with the improved receiver. An approximate clock heading points towards an unsalvaged ship. The distress call registers its position at 480u. Each call joins the log without replacing a chosen course. Recover the charger and tow it home. A Factory brings the original site online. Early deliveries stay in storage until 04 and a Factory are ready. The first Energy Capacity purchase adds 75 charge and helps the pilot reach the wreck with room to spare.

Keep home safe. A timed raid would make a player turn around just as a long expedition pays off. Let a difficult decision happen away from home, where the player can choose to explore, lay a route or help a stranded ship. The value of construction is visible in how much farther the next trip can go.

## Flight and mining

The pilot needs one thumb, one pointer or one hand on the keyboard. All powered tools respond to heading, thrust, proximity or the surface under the beam. Do not add a fire button. An interaction uses a deliberate tap or the existing keyboard action. A steering release cannot buy equipment, abandon cargo or call a tow.

| Intent | Touch or pointer | Keyboard | Response |
|---|---|---|---|
| Coast and inspect | Release or return inside 12 CSS px of the starting point | Release keys | Ease out of thrust. Keep the forward beam available on contact. |
| Aim and carve | Hold a short drag between roughly 12 and 24 px | Turn with A/D or Left/Right | Brake gently and turn the nose. A fine adjustment can shave a lip without ramming the face. |
| Bore ahead | Extend the same drag towards 82 px | W or Up with turn | Add thrust progressively. Show the cutter contact even if the hull slows. |
| Interact | Tap the marked object or contextual action | E or Enter | Use a valid nearby target. If actions overlap, let the player pick by name. |
| Inspect a route | Open the chart while stationary or docked | Focus and select the same control | Pause flight while planning. Resume with neutral steering. |

Show only the active input's prompts. Render the first turn or thrust on the next frame. Allow a little movement around the aim threshold before switching modes. Clear held input on interruption. A deliberate tap on empty space near a control has no effect.

### Reading a cut

- **Bare rock** opens a path. Show dust, a fresh notch and a dry scrape. A visible edge should follow the actual cut at every zoom.
- **Mineral spines** reward following the long axis. A crosscut gets through quickly. A shallow pass collects more ore per charge. Keep total ore finite.
- **Crystal necks** connect up to three visible shards. Severing the joint releases them in sequence, one muted step per shard. Resolve removal, charge and payout exactly once even if a panel opens during the animation. Direct mining works.
- **Obsidian** rings and rejects the starter beam. A known fitting appears in the contact hint. Once drilled, the breach remains open. A helper, broad beam, chain break, Phase Drive or remote interaction cannot reach through an intact wall.
- **Vent faces and service joints** carry distinctive grooves. Cutting a working joint starts a local change the player can see travelling through the tunnel. Background decoration never resembles a working joint.

### Different ways to play

A **prospector** buys scanner reach and cargo space, reads seams from the side and banks high-value detours. Longer sensor use leaves less travel reserve. A **tunneller** invests in cutting power, marks the shortest crossing and spends charge on a permanent shortcut. A **haulier** widens useful junctions early, improves battery capacity and uses old freight lanes for safer deliveries. A pilot can change approach at any dock. Keep the campaign completable with the standard single beam and required fittings.

## Power and rescue

### Planning a leg

Start with 300 charge. Full thrust costs 9 per second and laser contact adds 7, giving 18.75 seconds of continuous full-power cutting away from a charger. The initial recharge ring extends 150 units from BASE. Budget the first rescue as a round trip from BASE. The optional outpost later extends range without emptying the hold. Only BASE banks the player's mined ore.

The [b34 flight study](CENTRE_OUT_RESEARCH.md) found that a charger could transform a marginal direct return. Its simulated pilots knew exactly when to turn and carried no escort. Use those findings to choose a first layout, then measure real searching, turning and towing time before committing to spacing.

**Home Navigator should warn on a route the ship can actually fly.** Estimate travel time along a verified passage to the next powered stop, including turns and drag from a linked load. Sum the expected thrust, cutting and active equipment costs for each segment. Add a provisional 30% reserve. A six-second clear leg at full thrust needs about 70 charge with that margin. A lamp drawing another 3 per second raises this to about 94. Update after every new cut, linked hull, fitting or charger change. If the route is unverified show **Route unknown** and keep the direct home bearing.

**Cruise Drive.** Buy the drive once under BASE → Ship, at any point in the search. Outside the home ring, hold at least 80% thrust on a straight, open lane. The drive ramps to 1.8× over 1.2s. Turns, release, battery failure or approaching a rock face restore normal speed. Afterburners still apply. A [750u flight test](../tests/cruise.test.cjs) measured 15.87s without the drive and 9.10s with it at 60 Hz, a 43% reduction. Mining time and yield stayed the same. Test whether a pilot chooses to widen a bend to take advantage of the drive. Pilots who already brought 04 home in b39 keep their earned drive. A new rescue leaves drive ownership unchanged.

### Towing rules

| Companion | Starting width target | Behaviour | Why it matters |
|---|---:|---|---|
| Survey bot 04 | At most the pilot's 12 units | Follow the last clean trail closely. Stop visibly at an obstruction. | Teach that a companion travels the tunnel you made. |
| Service carrier | 18 units | Project a short width bar at a tight bend. Wait while the pilot opens a path. | Make the inside of a corner matter. |
| Tug 09 | 24 units plus turning clearance | Preview both ends of the hull and support parking at service bays. | Reward preparation across several branches. |

Treat dimensions as initial collision targets. Test a swept hull along the actual path and through rotations, especially at a diagonal lip. A straight corridor that fits the tug can still have a bend that catches its tail. Smooth only segments that both hulls can clear. Keep tension and sag on the drawn cable independent of collision checks.

**Blocked.** Stop the follower at its last safe pose. Mark the first obstructing edge, show **Widen passage** and indicate the missing clearance. The pilot can move within cable slack, detach deliberately, make a bypass and relink. A prepared route needs no mandatory stops. Confirm rescue when the companion itself reaches its powered destination.

**Stranded.** At zero charge reduce speed, suspend powered equipment and leave the map and any installed Home Navigator available. A fitted Recharger can recover. Offer a confirmed emergency tow showing the loss of half the current hold by resource. Preserve banked ore, plans, pins, repaired sites and excavation. Leave a linked companion at its last safe checkpoint with a visible return bearing. A tow never completes the escort.

**Interrupted.** Save parked and linked poses, route samples and the last safe berth. On restore, validate the segment before moving either hull. If an old link cannot be reconstructed safely, recover the companion at its recorded safe pose, name the location and let the pilot reconnect. Never reseal a passage to recreate a scene.

## Economy

The valuable decision is what to spend the next trip doing. Minerals fund the hull and machinery. Crystals buy specialised fittings. Keep rare catalyst for optional salvage upgrades. Start with room for 300 total units. Credit cargo on collection, preserve excess as loose pickups and credit a full deposit as soon as the home ring is crossed. A one-time salvage award goes directly to the bank with a separate receipt.

### Prices to test

The opening prices below apply to b41’s central campaign. The Floodlight already illuminates rock. Reflector puzzles, Thermal Shield and Gravity Stabiliser are planned for later chapters.

| Purchase | Minerals | Crystals | Where it earns its cost |
|---|---:|---:|---|
| Laser Power I | 18 | 0 | Faster bites and a brighter contact tip on the very next seam |
| Cargo Hold I / Energy Capacity I | 28 / 32 | 0 | Fewer crystal trips or longer excursions beyond a charger |
| Cruise Drive | 80 | 0 | Automatically accelerate on straight, clear runs before or after the rescue |
| Shipyard | 120 | 0 | A permanent fitting pad and access to the drill |
| Plasma Drill | 240 | 8 | Open 04's chamber and optional glass vaults |
| Floodlight | 200 | 6 | Sweep freight reflectors, trace broken connections and recognise old sidings |
| Thermal Shield | 400 | 12 | Work beside a vent and redirect its outlet |
| Gravity Stabiliser | 540 | 18 | Hold a drifting socket steady and control a heavy link |
| Home Navigator | 24 | 0 | Show a continuous return bearing and travel estimate |
| Factory | 120 | 2 | Start a helper and support the first remote charging stop |

**Example opening.** Laser Power I costs 18 minerals. Bank 160 minerals and six crystals, spend 120 minerals on the yard, then bring in 240 minerals and eight crystals. The drill leaves at least 40 minerals, enough for the first battery. A player who searches first can prepare a return tunnel and discover why glass needs the drill. A player who mines first can complete the rescue on the first approach.

**Planned economy protections for M2.** Reserve materials for a full-price mandatory fitting on the near side of its obstacle. Allow an early Factory purchase and a lost load. Simulate both careful and wasteful cutting. If accessible sources run out, offer a named recovery job at BASE that credits the outstanding recipe directly. Cap it at the measured shortfall, persist the award and make it unusable for unrelated purchases. Never require a random salvage drop.

**What to test before adding upgrades.** Laser Power speeds ordinary cuts while the drill opens new routes. Ask pilots to explain that distinction after a ricochet. A full hold argues for cargo capacity. A narrow return margin argues for energy. The first Factory pays off most visibly once 04 can restore an outpost. Keep the purchase available early and warn when it would spend a funded drill budget. Check whether power previews help pilots choose when to store unused equipment for free.

### Dock and workshop

The [b41 flight and dock notes](B41_DOCK_AND_FLIGHT.md) describe the unified Expedition, Ship and Station tabs. The [b40 review](BASE_AND_PROGRESSION.md) retains the original cost audit and proposals for consolidating specialist gear.

Put the bank in the foreground of every shop. Show the effect and full price before purchase. Affordable choices have a clear action. An unaffordable drill might read **Need 3 crystals** and offer to pin the crystal branch. Use separate states for a missing pattern, missing pad, installed fitting and insufficient funds. Confirm a purchase with the changed stat, remaining balance and one short cue. Keep menu focus stable. Every building has a dedicated pad and a named entry from BASE.

Show the next useful capability when a pilot sees the relevant obstacle. Allow early purchases of ordinary fittings. A specialised installation can depend on a recovered pattern. When a player reaches a later room early, record the discovery and identify the missing capability without cancelling their route. Optional salvage can specialise the cutter with twin emitters, a pulse or auto-aim. Keep the thicker beam as an earned benefit of the Beam Amplifier.

A Factory helper accepts a finite assignment on a discovered seam. Let it hover, fire a volley, reposition, then return with its own receipt. Keep it out of the introductory seam, mission resources, unopened glass, unvisited areas and rescue actions. It stops when depleted or blocked. Earnings pause with play. If waiting earns more than exploring, narrow the job before increasing costs.

## Presentation

### The cockpit

Keep the amber contours at home, dark rock, faint grid, passing sweep and distant stars. Let [colour and markings](CORE_DESIGN_PROMPT.md#reading-the-disc) change together across the disc. The rock pattern stays fixed as the ship moves and disappears as the pilot excavates it. The ship starts large enough to see the nozzle turn. Keep the camera close across upgrades. Only the viewport determines framing. The camera changes no physical range. Show a single wake with Ship Trail on, or a short thrust flame when it is off. Tint the ore in each region and carry that colour into its pickup effect. Use violet for scanned glass, diamonds for minerals, angular shards for crystals and a star for catalyst.

Light haze begins outside the scanner and dims distant rock by at most 5%. Each wall uses its local geology for the inner glow, including when two regions share the screen. At 10% power and below, turn the battery gauge steady coral. Keep the rest of the scene at normal brightness, even at zero. Optional chromatic aberration splits colour at the far corners, easing to zero at the centre. Leave the resource pellets and the central contact in focus. Put power and load beside the hull. The upper left shows compact resource quantities and distance in flight. At home it adds a second row for storage. Tapping the totals opens the named inventory and battery readout.

### What deserves attention

| Event | Dominant cue | Lasting evidence |
|---|---|---|
| First cut | Nozzle flare, sharp chip and a short motor rise | A notch aligned with the hit |
| Paying streak | Successive material shapes fly into the hold with a rising three-note phrase | Immediate count and a spent seam |
| Breakthrough | A brief fracture runs around the lip, then the motor falls quiet for the reply | A flyable opening and a visible lamp |
| Deposit | A few pellets for a few units, a sustained stream for heavy loads. The same local mining pellet passes through the ship before reaching the dock. | The ship row counts down as storage rises. The shop has the full credit immediately. |
| Rescue | Let the cable latch interrupt the deposit chord. Hold the new berth in view. | A named occupant, an altered chart and a new capability |
| Emergency tow | Show the returning drone and a single loss receipt | Retained tunnels and a clear route back to unfinished work |

Use the pump at home, a hollow ring in the galleries, the tick of paired freight lights, a long vent breath and near-silence beyond the fault. Repeat 09's two short pulses and one long pulse with a matching three-bar light signal and a source label. Keep the call recognisable on a phone speaker. Cue priority runs from immediate danger through companion state and player contact to helpers and ambience.

Design for portrait touch, landscape, tablet and desktop. Check the smallest 320 CSS px layout with large text, visible focus, 44 CSS px primary targets and either thumb. Support mute, separate effects and ambience levels, a steady camera and reduced motion from first paint. Replace camera travel, shake, repeated flashes and dense particle fans with static orientation cues, a lit edge and a receipt. Provide a visible vent countdown and optional extended warning. Keep every critical instruction comprehensible without sound, colour discrimination or precise rhythmic input.

## Persistence and replay

Keep prototype, legacy, practice and development worlds distinct. Read the stored generator version before placing terrain or calculating BASE. Preserve the original geometry of existing rim saves. Protect an untouched recovery snapshot when testing any conversion. A supported demo import resumes the same survey, equipment and excavation. Never silently move a legacy ship to a different dock.

Save excavation, discoveries, balances, receipts, upgrades, relay and vent states, assigned bots, objective IDs, companion whereabouts and the next valid action. Commit a salvage claim and its reward together. Keep a last known good snapshot and surface a failed write. Opening a menu pauses hazards and helper production. Backgrounding freezes simulation. Resume with neutral input, a short reminder of the waiting crew and a verified route where available.

After the final dock, let the player revisit the world, collect optional wrecks, compare charge costs on old and new routes and follow repaired service traffic. Offer another seed in a separate slot. Vary the bearing of 04’s distress call, natural openings, which branch contains a shortcut and the orientation of the thermal fault. Keep optional personal records local. A completed world remains available after starting another.

## Release decisions

The [roadmap](../ROADMAP.md) owns the build sequence, publication criteria and commercial decision. The working offer is a free browser expedition followed by a one-time premium campaign. Preserve the demo world for players who continue. Measure willingness to pay separately from requests for more exploration.

| Design question | Evidence to collect before expanding |
|---|---|
| Is the fork a real choice? | Observe uncoached second departures on touch and keyboard. Ask where each bearing goes and why they chose it. If everyone follows a single prompt, change the information or the reward. |
| Does the tunnel matter? | Watch a pilot voluntarily connect branches or return by a familiar bend. Ask them to sketch the route and identify one change that made a later trip easier. |
| Does the second rescue play differently? | Try fresh and imported worlds. A carrier pilot can explain why they widened or rerouted. Compare approaches actually used and how often players abandon the escort. |
| Is the full route fair? | Complete every encounter without optional fittings, bots or rare drops. Test early arrival, an empty bank, a lost load, parked companions, interrupted saves and reloads at the tightest bend. |
| Does the ending land? | After a gap between sessions, can a pilot recognise the call, remember who rescued them and choose a route for 09 without coaching? |
| Can it ship on the selected devices? | Check warm control within three seconds and a target of 95% of gameplay frames within 33 ms during a 15-minute real-device run. Exercise helper traffic, towing, dense deposits, autosaves, offline startup and a failed update. |

Protect the ship's feel, the fork, a legitimate breakthrough, the memory of the route and the final reversal. Cut decorative rooms, extra bot roles and records first. Merge encounters when they ask the same question. Keep combat, multiplayer, prestige resets, offline income, advertising and scheduled obligations outside this campaign.
