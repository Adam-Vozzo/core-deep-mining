# The open berth · b44

The pilot should be able to point to the part they just bought, and know where their cutter sits when they pull back to the station.

[Station](b44/station.png) · [Cutter after a Cruise Drive refit](b44/ship.png) · [Phone station](b44/phone-station.png) · [Phone ship](b44/phone.png)

## What Quasimorph shows

Magnum Scriptum describes a base split into six specialised ship compartments, each with its own modules. Its [development log](https://steamcommunity.com/games/2059170/announcements/detail/4158590470405610549) and [upgrade animation](https://clan.fastly.steamstatic.com/images/42894393/e650d0dc267dbbe6a8058009860c98c50b14985f.gif) show how that progression reads from outside. The bridge rises, the midsection fills out and the engine housing changes silhouette. The same long hull remains recognisable throughout.

The [0.6 release notes](https://steamcommunity.com/games/2059170/announcements/detail/5820411847986729128) discuss the ship model and textures. A [later beta announcement](https://store.steampowered.com/news/posts/?enddate=1735153887&feed=steam_community_announcements) identifies Unity 2022.3.50f1 for that build. The [0.9 patch notes](https://steamcommunity.com/app/2059170/discussions/0/505069214894162607/) describe skipping the shuttle arrival cutscene instantly. An important distinction for CORE is that a player can revisit the same menu dozens of times on a mining run. A camera move should never lock them out of the next action.

In the supplied references, small bright windows and painted letters convey scale. Most of the hull stays in shadow. A wide view gives the player a location, then an oblique close view lets them recognise a component. Markers remain legible over both. I could not verify Quasimorph’s texture resolution, modelling tools, shader code or camera curves. The settings below are choices for CORE.

## From the ring to the engines

The [station](../js/station-mesh.js) has an open loading deck on the near side of its broken ring. The [cutter](../js/cutter-mesh.js) rests there in both views. An orbiting ship would move the player’s destination while they try to select it. The fixed berth makes the two lit engines a landmark. Tap the parked ship or select Ship to fly in. Select Station or a visible workshop to pull back. The station gains a gantry, furnace, bot racks and navigation lights as the pilot develops the base.

The [camera](../js/hangar.js) moves in perspective over 1.6 seconds. It eases into the move and out again, tracking the deck as the shot changes. Switching back midway starts from the current pose. The idle view turns slowly through a limited arc, about 37 degrees across the station over 50 seconds, so the left and right labels stay on their own sides. Reduced motion cuts directly to the selected view and holds it still.

The [paint](../js/dock-paint.js) uses 29 locally generated 64 × 64 tiles. Worn corners, vents, identification numbers and warning stripes belong to the surfaces. A separate channel controls light from windows, the reactor and engines. Hard facets catch a warm key and blue reflected light. A shadow map updates when the geometry changes. The 3D image has a 960 × 410 pixel ceiling while text and tap targets keep their normal screen resolution.

All 18 one-off fittings have their own geometry and selection IDs. The [callouts](../js/dock-display.js) follow the relevant 3D points. A tap reads the nearest visible face and selects its fitting. The existing dock handles prices, equipment and saves. Flight and Expedition remain 2D. The 2D Ship and Station diagrams take over automatically if WebGL 2 fails.

## Checks

The [regression tests](../tests/hangar.test.cjs) cover painted surfaces, deck clearance, picking IDs, storage, station construction and framing. Chrome checks covered purchasing Cruise Drive, switching the drill off and on, tapping the ship from Station, changing direction mid-move, swiping, reduced motion, disabled WebGL and context loss. Desktop and simulated phone sizes were used. A physical phone still needs a touch and frame-pacing check.

For the next blind playtest, ask the pilot to make the ship faster. Observe which part they touch first. After they buy the drive, switch to Station and see whether they can identify their own craft on the deck.
