// CORE orbital dock. The interrupted pressure ring leaves a straight
// approach to the cutter at +Z. Its deck is part of this same model.
(function (G) {
  "use strict";

  function build(b, game) {
    const m = game.mission || {}, factories = game.factories || [];
    const posts = m.outposts?.length || (m.outpost ? 1 : 0);
    const bots = factories.reduce((sum, f) => sum + (f.bots?.length || 0), 0);
    const sides = [-1, 1], turn = Math.PI / 180;

    // Coordinates on a spoke are tangential offset, height and radius.
    function frame(angle) {
      const a = angle * turn, s = Math.sin(a), c = Math.cos(a);
      const point = (x, y, r) => [x * c + r * s, y, r * c - x * s];
      const box = (x, y, r, w, h, d, mat, bevel = 0) =>
        b.box(point(x, y, r), [w, h, d], mat, a, bevel);
      const slab = (profile, lo, hi, mat, edge = 0) =>
        b.poly(profile.map(([x, r]) => [x * c + r * s, r * c - x * s]), lo, hi, mat, edge);
      // Flush markings cost two triangles. Use them for seams, glass and
      // recessed ventilators rather than stacking another block of metal.
      const plate = (x, y, r, w, d, mat) => b.face([
        point(x - w / 2, y, r - d / 2), point(x + w / 2, y, r - d / 2),
        point(x + w / 2, y, r + d / 2), point(x - w / 2, y, r + d / 2),
      ], mat, [[0, 0], [1, 0], [1, 1], [0, 1]]);
      return { point, box, slab, plate };
    }
    const { box, slab, plate } = frame(0);
    const drum = (x, z, low, high, bottom, top, mat, cap = mat, n = 8) =>
      b.tube([x, low, z], [x, high, z], bottom, top, n, mat, cap);
    function beacon(x, y, z, on) {
      box(x, y, z, .17, .19, .17, on ? "cyan" : "lampRed");
      b.glow([x, y + .1, z], .59, on ? "#5befff" : "#ff4327");
    }

    // The reactor sits inside a deep octagonal well. Stepped casing,
    // access plates and the two luminous seams remain readable at distance.
    function reactor() {
      drum(0, 0, -4.6, -2.15, 2.2, 3.95, "steel");
      drum(0, 0, -2.35, -.98, 4.2, 4.7, "gunmetal");
      drum(0, 0, -1.13, 1.08, 4.35, 4.35, "windows", "dark");
      drum(0, 0, .74, 1.68, 4.72, 4.32, "ivory", "gunmetal");
      drum(0, 0, 1.64, 2.19, 3.7, 3.56, "vent", "dark", 12);
      b.ring([0, 2.2, 0], 3.51, 3.24, .12, 12, "amber");
      b.ring([0, 2.35, 0], 2.83, 2.23, .8, 12, "brass");
      b.ring([0, 2.78, 0], 2.74, 2.33, .13, 12, "metal");
      drum(0, 0, 2.13, 2.48, 1.99, 1.8, "black", "amber", 12);
      drum(0, 0, 2.5, 2.85, 1.31, 1.1, "copper", "white");
      b.glow([0, 2.95, 0], 4.55, "#ff8722");
      for (let i = 0; i < 8; i++) {
        const f = frame(i * 45);
        f.box(0, 2.05, 3.93, 1.43, .86, 1.58, i % 2 ? "ochre" : "steel", .16);
        f.plate(0, 2.5, 4.05, .98, .61, "vent");
        f.plate(0, 2.51, 3.56, .87, .14, "amber");
      }
      // A low bulkhead and service way connect the pad to the hub.
      slab([[-2.2, 3.15], [2.2, 3.15], [1.4, 10.3], [-1.4, 10.3]], -2.15, -.98, "steel", .16);
      box(0, -.82, 7.26, 2.13, .38, 5.78, "grate");
      for (const s of sides) {
        box(s * 1.24, -.68, 7.4, .23, .57, 4.92, "ochre");
        plate(s * 1.24, -.38, 7.51, .12, 3.6, "metal");
      }
      box(0, .05, 4.36, 3.2, 2.26, 1.45, "metal", .21);
      box(0, -.06, 5.1, 2.39, 1.53, .13, "vent");
      box(0, .83, 5.1, 2.38, .14, .12, "amber");
    }

    // Five sections of pressurised corridor. A deep outer glass band is
    // sandwiched between a dark keel and clipped ceramic armour panels.
    function rim() {
      for (const angle of [60, 120, 180, 240, 300]) {
        const f = frame(angle);
        f.slab([[-5.05, 8.87], [5.05, 8.87], [6.7, 11.76], [-6.7, 11.76]], -2.2, -.86, "gunmetal", .22);
        f.box(0, -.29, 10.43, 10.9, 1.25, 2.18, "windows");
        f.slab([[-4.8, 8.48], [4.8, 8.48], [6.64, 11.9], [-6.64, 11.9]], .24, 1.42, "ivory", .27);
        f.box(0, 1.53, 10.28, 4.95, .34, 2.72, "panel", .12);
        if (angle === 180) plate(0, 1.72, -10.48, 3.76, 1.37, "core");
        else f.plate(0, 1.72, 10.48, 3.76, 1.37, "vent");
        f.plate(0, 1.73, 9.37, 3.52, .16, "ochre");
        f.box(0, -.34, 8.75, 8.42, .26, .31, "copper");
        for (const sign of sides) {
          f.box(sign * 3.41, 1.49, 10.22, .64, .34, 3.15, "ochre");
          f.plate(sign * 3.41, 1.68, 10.28, .28, 1.93, "dark");
        }
      }
    }

    function spoke(angle) {
      const f = frame(angle);
      f.slab([[-1.38, 3.55], [1.38, 3.55], [2.01, 10.8], [-2.01, 10.8]], -1.71, .38, "gunmetal", .25);
      f.box(0, .47, 7.5, 1.51, .66, 5.9, "vent");
      for (const s of sides) {
        f.box(s * 1.19, .58, 7.2, .66, 1.08, 6.12, "steel");
        f.plate(s * 1.19, 1.14, 7.23, .26, 4.25, "ochre");
      }
      f.box(0, .96, 7.35, 3.35, .55, 1.05, "ivory", .12);
      f.plate(0, 1.26, 7.35, 1.58, .38, "gunmetal");
      // The ventral shelf is visible below the pressure windows during
      // the camera move from the common station view to the berth.
      f.slab([[-1.8, 9.1], [1.8, 9.1], [3.15, 11.27], [3.15, 14.27],
        [2.39, 15.6], [-2.39, 15.6], [-3.15, 14.27], [-3.15, 11.27]], -.72, 1.22, "steel", .32);
      f.slab([[-2.74, 10.74], [2.74, 10.74], [2.74, 14.42], [2, 15.36],
        [-2, 15.36], [-2.74, 14.42]], -2.44, -.61, "gunmetal", .13);
      f.box(0, -.01, 15.58, 4.44, .91, .23, "windows");
      f.box(0, -.63, 15.49, 4.81, .28, .54, "ochre");
      for (const s of sides) f.box(s * 3.14, .08, 12.91, .2, .88, 2.45, "vent");
      f.box(0, 1.17, 12.92, 5.36, .39, 4.86, "gunmetal");
      for (const s of sides) f.box(s * 2.52, 1.49, 12.89, .44, .54, 4.82, "ochre");
    }

    // Two banks of old photovoltaic vanes leave the rear skyline open
    // between the habitation block and the antenna.
    function wings() {
      for (const s of sides) {
        box(s * 11.51, -.12, -11.94, 10.83, .45, .59, "gunmetal");
        for (const z of [-13.53, -10.32]) {
          box(s * 13.15, -.08, z, 7.83, .21, 2.69, "metal");
          plate(s * 13.15, .049, z, 7.61, 2.49, "solar");
          plate(s * 13.15, .072, z, .1, 2.53, "ivory");
        }
      }
    }

    function habitat() {
      b.part("crew", [-6.34, 3.4, -10.18]);
      spoke(-150);
      box(-6.42, 1.81, -11.27, 5.35, 1.24, 4.05, "ivory", .37);
      box(-6.42, 2.78, -11.19, 4.57, .78, 3.21, "windows");
      box(-6.42, 3.31, -11.19, 5.1, .49, 3.73, "ivory", .2);
      // The recovered survey bot occupies one of the two roof cradles.
      for (const x of [-7.42, -5.42]) {
        plate(x, 3.58, -11.22, 1.53, 2.67, "vent");
        plate(x, 3.6, -10.04, 1.47, .26, "hazard");
      }
      if (m.rescued) {
        box(-5.42, 3.93, -11.12, 1.05, .72, 1.53, "steel", .16);
        box(-5.42, 3.95, -10.32, .61, .31, .18, "white");
        for (const s of sides) box(-5.42 + s * .61, 3.87, -11.22, .29, .53, 1.14, "teal");
        b.glow([-5.42, 4.02, -10.14], 1, "#77ffe9");
      }
      box(-7.9, 2.08, -13, 1.29, 3.35, 1.13, "gunmetal", .15);
      box(-7.9, 4.28, -13, .35, 2.38, .43, "ivory");
      box(-7.9, 5.53, -13, .1, .81, .11, "metal");
      beacon(-7.9, 5.98, -13, !!m.rescued);
      box(-8.52, 4.02, -12.92, .15, 1.77, .16, "steel");
    }

    function antenna() {
      b.part("network", [6.58, 3.55, -11.02]);
      spoke(150);
      drum(6.58, -11.28, 1.31, 2.14, 1.52, 1.25, "ochre");
      drum(6.58, -11.28, 2.09, 2.72, .68, .56, "steel");
      // A tilted bowl with a single feed on a triangular truss.
      const dish = (angle, r, h) => {
        const v = Math.sin(angle) * r;
        return [6.58 + Math.cos(angle) * r, 2.61 + .8 * h - .6 * v, -11.28 + .6 * h + .8 * v];
      };
      const focus = dish(0, 0, 2.37);
      for (let i = 0; i < 12; ++i) {
        const a = i * 30 * turn, d = (i + 1) * 30 * turn;
        const p = dish(a, 2.47, 1.12), q = dish(d, 2.47, 1.12);
        b.face([dish(a, .58, 0), dish(d, .58, 0), dish(d, 1.51, .27), dish(a, 1.51, .27)], "metal");
        b.face([dish(a, 1.51, .27), dish(d, 1.51, .27), q, p], i % 4 === 0 ? "stripe" : "ivory");
        b.face([p, q, dish(d, 2.47, .83), dish(a, 2.47, .83)], "ochre");
        if (i % 4 === 1) b.tube(p, focus, .058, .045, 4, "gunmetal");
      }
      b.tube(dish(0, 0, -.1), dish(0, 0, .28), .66, .48, 8, "dark");
      b.tube(focus, dish(0, 0, 2.68), .28, .2, 6, "steel", m.rescued ? "cyan" : "amber");
      if (m.rescued) b.glow(dish(0, 0, 2.73), 1.18, "#77fff9");
      for (let i = 0; i < 4; i++) {
        const x = 5.34 + i * .75;
        box(x, 1.97, -13.41, .39, posts > i ? 2.23 : 1.19, .44, "metal");
        if (posts > i) box(x, 3.19, -13.41, .34, .18, .38, "cyan");
      }
    }

    function shipyard() {
      b.part("yard", [-13.36, game.shipyard ? 2.97 : 1.47, -.22]);
      spoke(-90);
      // Launch skid and the two outboard jaws of the refit cradle.
      box(-14.34, 1.28, 0, 6.45, .35, 4.04, "dark");
      plate(-14.69, 1.48, 0, 4.75, 3.92, "grate");
      for (const s of sides) {
        box(-13.94, 1.78, s * 2.26, 6.52, 1.27, .83, "ivory", .2);
        plate(-14.63, 2.44, s * 2.26, 4.52, .48, "hazard");
        box(-14.43, 1.54, s * 1.35, 5.89, .22, .21, "metal");
        beacon(-17.05, 1.76, s * 1.75, !!game.shipyard);
        if (game.shipyard) {
          box(-13.36, 2.68, s * 2.18, 1.41, 2.65, .91, "ochre", .16);
          box(-15.66, 1.87, s * .89, 1.48, .81, .49, "panel");
          box(-15.66, 2.31, s * .89, 1.13, .11, .29, "cyan");
        }
      }
      if (game.shipyard) {
        box(-13.36, 4.04, 0, 1.62, .75, 5.37, "ochre", .18);
        box(-13.36, 3.39, 0, 1.03, .63, 3.15, "dark");
        box(-13.94, 3.42, 0, .13, .25, 2.76, "cyan");
        b.glow([-14.17, 3.38, 0], 1.62, "#4efaea");
      }
    }

    function foundry() {
      b.part("factory", [13.45, factories.length ? 3.52 : 2, .52]);
      spoke(90);
      for (const z of [-2.1, 2.1]) {
        b.tube([11.65, 2, z], [15.73, 2, z], .7, .7, 8, "ivory", "vent");
        box(13.67, 2.11, z, .63, 1.44, 1.41, "ochre");
      }
      drum(13.45, 0, 1.32, 2.03, 1.86, 1.73, "metal", "vent");
      if (factories.length) {
        drum(13.45, 0, 1.97, 2.91, 1.48, 1.59, "vent", "brass");
        drum(13.45, 0, 2.92, 3.25, 1.6, 1.6, "amber");
        drum(13.45, 0, 3.24, 3.98, 1.57, 1.21, "ochre", "dark");
        b.ring([13.45, 4.09, 0], 1.14, .79, .3, 8, "metal");
        drum(13.45, 0, 4, 4.05, .78, .78, "amber");
        b.glow([13.45, 4.27, 0], 2.14, "#ff7424");
        for (let i = 0; i < Math.min(4, factories.length); ++i) {
          box(11.41, 2.04, -.98 + i * .65, .61, 1.68, .37, "steel");
          plate(11.41, 2.89, -.98 + i * .65, .51, .3, "cyan");
        }
      }
    }

    function workshop() {
      b.part("works", [-6.96, 1.76, 11.88]);
      spoke(-30);
      box(-7.12, 1.54, 11.56, 5.44, .43, 4.87, "gunmetal");
      box(-7.12, 2.02, 9.68, 5.51, .89, 1.14, "ivory", .17);
      for (let i = 0; i < 3; ++i) {
        const x = -8.72 + i * 1.6;
        plate(x, 1.77, 11.88, 1.32, 3.18, "vent");
        box(x - .69, 1.86, 11.93, .19, .27, 3.35, "ochre");
        plate(x, 1.79, 13.59, 1.23, .24, "hazard");
        if (bots > i) {
          box(x, 2.08, 11.52, 1.04, .59, 1.79, "panel", .16);
          box(x, 2.07, 12.4, .54, .28, .19, "cyan");
          b.glow([x, 2.11, 12.59], .74, "#60f6ff");
        }
      }
      box(-4.95, 1.86, 11.93, .19, .27, 3.35, "ochre");
    }

    function cargoPier() {
      b.part("build", [7.49, 2.4, 11.94]);
      spoke(30);
      box(6.99, 1.46, 11.26, 4.89, .43, 5.19, "grate");
      // A suspended service crane and parked freight in its shadow.
      for (const x of [5.48, 7.02]) {
        box(x, 2.13, 11.9, 1.36, .91, 3.51, x < 6 ? "red" : "ochre", .12);
        plate(x, 2.6, 11.9, .82, 2.31, "vent");
      }
      box(8.69, 2.48, 10.45, 1.29, 2.13, 1.68, "metal", .15);
      b.tube([8.66, 3.15, 10.55], [5.46, 4.02, 10.55], .46, .37, 4, "ochre");
      b.tube([8.77, 3.24, 10.55], [8.77, 4.73, 10.55], .23, .15, 4, "steel");
      b.tube([8.77, 4.68, 10.55], [5.46, 4.11, 10.55], .06, .06, 4, "metal");
      box(5.52, 3.43, 10.55, .13, 1.19, .13, "dark");
      box(5.52, 2.93, 10.55, .57, .36, .49, "hazard");
      beacon(8.77, 4.79, 10.55, false);
    }

    // The hangar stays below the surrounding station. Clearances apply
    // even to the expanded engines and phase fins of the full loadout.
    function runway() {
      slab([[-3.76, 10.42], [-2.81, 9.34], [2.81, 9.34], [3.76, 10.42],
        [3.76, 17.09], [3.09, 18.12], [-3.09, 18.12], [-3.76, 17.09]], -2.12, -.82, "gunmetal", .17);
      box(0, -.814, 13.89, 6.75, .148, 7.86, "dark");
      // The central deck panels run fore and aft, avoiding an oversized
      // tiled seam through the parked hull in the close camera.
      for (const s of sides) {
        const x = s * 3.09;
        box(s * 4.12, -1.58, 11.07, 2.61, .83, 2.09, "metal", .15);
        plate(s * 2.78, -.722, 13.92, .084, 6.24, "ochre");
        plate(x, -.718, 12.48, .36, 4.06, "grate");
        plate(x, -.718, 16.57, .36, 1.71, "grate");
        box(s * 3.52, -.71, 13.76, .4, .39, 6.57, "steel", .065);
        plate(s * 3.51, -.499, 13.73, .15, 5.83, "ochre");
        for (let i = 0; i < 5; i++) {
          const z = 10.97 + i * 1.38;
          plate(x, -.699, z, .25, .12, "cyan");
          b.glow([x, -.68, z], .24, "#63e9f1");
          plate(s * 2.63, -.708, z, .24, .08, "ivory");
        }
        for (const z of [10.41, 17.36]) {
          plate(s * 1.97, -.716, z, 1.73, .24, "hazard");
          box(s * 3.47, -.63, z, .51, .45, .65, "panel", .075);
          plate(s * 3.47, -.384, z, .26, .18, z > 14 ? "amber" : "cyan");
        }
        plate(s * 2.17, -.717, 11.1, .88, .44, "number");
        plate(s * 1.62, -.718, 16.77, .89, .08, "ivory");
      }
      plate(0, -.717, 17.38, 1.41, .65, "core");
      box(0, -1.27, 18.11, 4.28, .34, .13, "hazard");
      box(0, -1.79, 18.11, 2.14, .2, .12, "amber");
    }

    reactor();
    rim();
    wings();
    runway();
    habitat();
    antenna();
    shipyard();
    foundry();
    workshop();
    cargoPier();
  }

  G.StationMesh = { build };
})(window.G);
