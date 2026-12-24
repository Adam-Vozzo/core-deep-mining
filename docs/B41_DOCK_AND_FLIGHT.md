# CORE · Dock and flight instruments

[Play the game](../index.html) · [Roadmap](../ROADMAP.md) · [Original progression review](BASE_AND_PROGRESSION.md) · [Playtest](PLAYTEST.md)

**b41 answers a question at each return. What can I do on my next trip that I couldn't do on the last one?** The campaign still starts in the centre. Flight stays close, with contact cutting and the same one-handed steering. The dock, chart and crew give a tunnel value after the pilot has taken its easiest ore.

## A trip through the build

These captures come from the game. The [320px layout](b41/compact.png) uses the same controls and stacks the instruments above their readings.

### 1 · Decide what to bring home

![Expedition shows the two branches, the bank and the amount still missing for the drill](b41/expedition.png)

On seed 42 the pilot heard 04, found crystals and returned with 287.14 minerals in storage. The dock showed a shortage of 72.86. Buying an optional fitting shows what it leaves and how much the project would still need. The yard and drill cost **360 minerals and 8 crystals** in one checkout. An existing yard brings the bill down to **240 and 8**. The station keeps a socket free for the yard.

In a new world, turn the cutter at the glass lip on the home side of 04’s chamber. The reflected ray can remove ore in a nearby side seam. On 12 seeds, a scripted sweep from four offsets recovered about 86–105 minerals from those cells with other veins disabled. Actual returns vary with aim and time spent cutting. These are ordinary finite cells. Helpers leave them alone. An older save keeps its original terrain and deposits.

### 2 · Fit for the trip

![A live schematic shows the fitted cutter, power and cargo](b41/ship.png)

The **Ship** tab shows the effects of a purchase before payment. A full starter battery lasts about 33 seconds under continuous thrust or 18 with the cutter working. Scanner I brings those readouts to 27 and 16. Store it for free or choose any tier already paid for. Switch off the Plasma Drill at home to return to reflective cutting. The bay remembers both ownership and the chosen settings.

Home Navigator accounts for passive recharge, active draw, turns, verified straight cruise sections and a 30% reserve. It can suggest a closer charger with a direct clear approach. Pin Home for the bank. It follows a recorded open route to BASE when the direct path is blocked. The time is an estimate. It cannot plan arbitrary detours to remote chargers.

### 3 · Give the crew a route

![Local survey showing a seam already reached through a player cut](b41/dispatch.png)

Select a recent job under **Station** or use **Local** on the map while docked. Each bay can send one helper to a paid face or a troublesome bend. A seam job brings back at most four hopper loads. A bend job tries to straighten a repeated snag. A blocked route, depleted seam or recall ends the job. Factory details show the last receipt. Helpers only deliver what they physically removed. There is no offline income.

### 4 · Bring a charger home

![GODWIT's cyan charger follows the ship through the green freight region](b41/salvage.png)

04 logs nearby distress calls independently of the selected course. Listen inside 480u, choose a hull, cut it free and salvage. The pattern is retained, the battery gets one emergency charge and ore fills the available hold. Surplus stays at the wreck. Lead the small cyan part home. Once 04 and a Factory are available, power comes on at that hull. A second hull can become a second stop. A failed tow leaves the part back at the wreck without creating a second cache or another free charge.

## What moves, and why

The [Behance project](https://www.behance.net/gallery/239853075/Tron-Ares) led to Daniel Lazo’s [five interface clips](https://www.daniel-lazo.com/tron-ares-coming-soon). The time ranges below describe visual beats in those clips. The timings in the last column belong to CORE. Its drawings are original SVG and canvas geometry.

| Reference | Observation | Adaptation in CORE |
|---|---|---|
| Light cycle breakdown, about 3–6s | Internal lines build up around the power source while the surrounding readouts stay in place. | A 340ms pass crosses the ship. Its motor lights 200ms into the sequence. The nose, cargo panels and drive rails reflect installed hardware. |
| Map reel, about 17–19s and 28–30s | A small part of a dark field activates, then the eye follows a leader or route. | The chart closes its brackets once on a fresh or selected call. Surveyed colours and the pilot’s course stay fixed. |
| Athena controls, about 20–28s | The instruments read as groups at different depths. Only the useful group needs emphasis. | Ticks stay beside the hull. The direction of travel appears during a slide and cruise rails build with actual speed. |
| Materialising, first half second | A steady central value precedes the neighbouring details. | Gauge values are present immediately. Leader lines extend for 240ms, with 45ms between groups. Reading labels follow. |
| Transfer, roughly 1.7s total | A moving band carries energy behind a stable status. | A single 440ms sweep crosses a stationary receipt. A purchase updates changed figures without replaying the whole entrance. |

The distinction between pointing and moving comes from [NASA’s flight display research](https://ntrs.nasa.gov/api/citations/19960033220/downloads/19960033220.pdf#page=28). CORE shows a small teal flight-path mark when momentum and the nose disagree. The [Top Gun cockpit designs](https://territorystudio.com/project/top-guns-next-generation/) and [Oblivion flight graphics](https://gmunk.com/Oblivion-GFX) informed the sparse scales and short callouts. Amber remains the primary instrument colour. Teal identifies powered or acquired objects. Violet marks glass technology. Shape and text carry the same information.

## Evidence and open questions

- The [progression audit](../tools/progression-audit.cjs) repeated ten direct mining-first runs. The starter hold took two crystal trips on each seed. Cargo I funded the project in one. Scanner I was affordable in eight runs. Storing it restored the original return charge in all eight. On seed 73 the pilot re-entered the home ring with just 3 charge while scanning and 43 after storing the scanner.
- On seeds 42, 101 and 1755, the first suggested bot jobs returned about 28, 26 and 64 minerals in 22, 15 and 31 seconds respectively. The first two exhausted their faces. The third reached its four-load limit. In each test the change in the bank matched the bot’s receipt.
- A Chrome run on seed 42 mined the first 18 minerals, bought the project, guided 04 home, salvaged GODWIT, reloaded mid-tow and activated the remote charger. A map assignment resumed after reload and returned three loads worth about 48 minerals before reporting depletion.
- A save generated by the b40 checkpoint on seed 73 retained its excavations, wreck IDs, scanner and balance. One retired Bot Drills level refunded 45 minerals once. A b40 hull already consumed without a saved repair record cannot be reconstructed. Existing helpers keep their cargo and await assignments.
- Desktop Chrome, simulated touch, portrait and short landscape layouts were checked. Browser reduced motion removed the dock sequence. Hardware performance, comprehension and the value of different loadouts still need player testing.
- Keep the current prices and compatible equipment IDs during that test. Possible later work includes merging overlapping high-tier upgrades, a recovery job if reachable crystal runs out, wider freight escorts and the search for Tug 09. The present playable story ends with 04 and the optional network.
