// CORE's cutter, in metres. +Y is up, -Z is the laser axis. The folded
// landing shoes contact the same deck in the station and inspection shots.
(function (G) {
  "use strict";

  function build(b, game) {
    const state = game.state, level = state.levels;
    const active = id => G.Economy.activeLevel(state, id);
    const pair = fn => { fn(-1); fn(1); };
    const rod = (a, z, r, mat) => b.tube(a, z, r, r, 5, mat);
    const disc = (x, z, y, r, h, mat, cap = mat, n = 10) =>
      b.tube([x, y, z], [x, y + h, z], r, r, n, mat, cap);
    const top = (xz, y, mat) => b.face(xz.map(([x, z]) => [x, y, z]), mat);
    const lens = (p, r, material, color) => {
      b.box(p, [r, r * .56, r], material);
      b.glow(p, r * 2.6, color);
    };

    // A fitting always gets its own pick ID. Stored tools have neither a
    // mesh nor a target, even when their blueprint is still available.
    function fit(part, id, anchor, draw) {
      if (id === "homeNav" || id === "cruiseDrive" ? level[id] : active(id)) {
        b.part(part, anchor, id);
        draw();
      }
    }

    // Bridge two sections with flat facets. Each panel has its own UV
    // island so seams in the paint follow the changes of hull section.
    function skin(a, c, materials) {
      for (let i = 0; i < materials.length; i++) {
        const j = (i + 1) % a.length;
        b.face([a[i], a[j], c[j], c[i]], materials[i]);
      }
    }

    // Shallow octagonal keel, with a raised central spine. Two large
    // reverse-swept plates leave a notch between the propulsors.
    b.part("hull", [-2.1, .3, 2.14]);
    const frame = (z, w, t, keel) => [
      [-w, .07, z], [-w * .65, t, z], [w * .65, t, z], [w, .07, z],
      [w, -.19, z], [w * .65, keel, z], [-w * .65, keel, z], [-w, -.19, z],
    ];
    const spine = [
      frame(-2.4, .24, .22, -.26), frame(-1.68, .52, .4, -.4),
      frame(-.22, .94, .47, -.52), frame(.9, 1.21, .37, -.46),
      frame(1.85, .75, .27, -.31),
    ];
    for (let i = 1; i < spine.length; i++) {
      const flank = i === 4 ? "vent" : "ivory";
      skin(spine[i-1], spine[i], [flank, "panel", flank, "steel", "gunmetal", "dark", "gunmetal", "steel"]);
    }
    b.face(spine[0], "dark");
    b.face(spine[4], "vent");
    b.poly([[-.47, 1], [.47, 1], [.45, 1.78], [0, 2.08], [-.45, 1.78]], .12, .39, "steel", .065);
    top([[-.35, 1.33], [.35, 1.33], [.3, 1.69], [-.3, 1.69]], .397, "vent");
    top([[-.25, 1.73], [.25, 1.73], [0, 1.93]], .397, "ochre");
    b.box([0, -.57, -1.39], [.17, .26, .34], "gunmetal");
    b.box([0, -.685, -1.39], [.38, .09, .65], "dark");

    pair(s => {
      const plate = (coords, bottom, height, mat, inset) =>
        b.poly(coords.map(([x, z]) => [x*s, z]), bottom, height, mat, inset);
      plate([[.25, -2.24], [.52, -1.93], [2.49, 2.77], [.55, 1.9]], -.24, .13, "gunmetal", .075);
      plate([[.4, -1.88], [.61, -1.63], [1.5, .6], [1.12, 1.28], [.45, .43]], -.06, .29, "ochre", .052);
      plate([[.6, -1.48], [1.24, .03], [.92, .51], [.65, -.27]], .16, .32, "ivory", .045);
      plate([[1.45, .56], [1.76, .96], [2.51, 2.83], [1.73, 2.49], [1.36, 1.91]], -.14, .16, "ivory", .045);
      top([[1.48*s, 1.53], [1.91*s, 1.59], [1.99*s, 1.8], [1.54*s, 1.73]], .169, "ochre");
      top([[1.5*s, 1.78], [1.91*s, 1.88], [2.01*s, 2.14], [1.59*s, 2.04]], .17, "grate");
      // Canted winglet. A painted tip and running light stay legible in
      // silhouette against both the black sky and a lit docking rail.
      const root = [[1.76*s,.12,1.41], [1.89*s,.12,1.44], [2.44*s,.12,2.74], [2.22*s,.12,2.66]];
      const tip = [[2.12*s,.69,2.11], [2.19*s,.69,2.13], [2.42*s,.69,2.68], [2.34*s,.69,2.66]];
      skin(root, tip, ["metal", "ochre", "dark", "ivory"]);
      b.face(tip, "orange");
      lens([2.39*s,.71,2.62], .078, s < 0 ? "lampRed" : "cyan", s < 0 ? "#ff4c28" : "#6deff5");
      b.box([s, -.515, 1.53], [.28, .31, .35], "steel");
      b.box([s, -.68, 1.53], [.41, .1, .68], "dark");
    });

    // Each aft drive has a faceted split cowling, an exposed cooling
    // jacket and a recessed luminous throat. The steel rim stays dark.
    b.part("drive", [.91, .46, 2.14]);
    pair(s => {
      const x = .93*s;
      const shell = (z, r, y) => [
        [x-r, .04, z], [x-r*.7, y*.83, z], [x-r*.52, y, z],
        [x+r*.52, y, z], [x+r*.7, y*.83, z], [x+r, .04, z],
        [x+r*.74, -.29, z], [x-r*.74, -.29, z],
      ];
      const front = shell(.26, .23, .35), intake = shell(.91, .42, .57);
      const aft = shell(1.93, .425, .57), rim = shell(2.12, .38, .42);
      skin(front, intake, ["dark", "metal", "vent", "metal", "dark", "steel", "dark", "steel"]);
      skin(intake, aft, ["ochre", "steel", "ivory", "steel", "ochre", "gunmetal", "dark", "gunmetal"]);
      skin(aft, rim, ["steel", "metal", "hazard", "metal", "steel", "dark", "dark", "dark"]);
      b.face(rim, "black");
      b.face([[x-.2,.577,1.07], [x+.2,.577,1.07], [x+.2,.577,1.6], [x-.2,.577,1.6]], "number",
        [[0,0], [1,0], [1,1], [0,1]]);
      b.box([x,.58,1.77], [.34,.036,.14], "vent");
      b.tube([x,.056,2.07], [x,.056,2.35], .355,.31, 10, "vent", "dark");
      if (!level.cruiseDrive) {
        b.tube([x,.056,2.29], [x,.056,2.62], .325,.382, 10, "steel", "black");
        b.tube([x,.056,2.615], [x,.056,2.64], .3,.286, 10, "teal", "cyan");
        b.tube([x,.056,2.636], [x,.056,2.665], .165,.14, 8, "cyan", "white");
        b.glow([x,.05,2.71], .55, "#44ecff");
        pair(n => {
          b.face([[x+n*.28,.33,2.27], [x+n*.2,.42,2.28], [x+n*.25,.43,2.66], [x+n*.34,.29,2.55]], "ochre");
        });
      }
    });

    // Sloping saddle tanks are locked to the leading edge with two bands.
    b.part("cargo", [-1.53, .54, .76]);
    pair(s => {
      const at = (z, h = .275) => [s*(1.22 + .41*z), h, z];
      const drum = (a, c, r, endR, mat, end) => b.tube(at(a), at(c), r, endR, 8, mat, end);
      drum(-.19, .025, .135, .285, "steel", "gunmetal");
      drum(.02, 1.28, .285, .285, "ochre", "steel");
      drum(1.27, 1.44, .28, .17, "gunmetal", "vent");
      for (const z of [.09, .94]) drum(z, z+.12, .31, .31, "steel", "dark");
      b.face([at(.28,.543), [s*1.432,.543,.24], [s*1.656,.543,.79], at(.83,.543)], "hazard");
      for (let i = 0; i < Math.min(4, 1 + level.cargo); i++) {
        const [x,y,z] = at(.35+.14*i,.545);
        b.box([x-s*.067, y, z], [.092,.032,.065], "amber");
      }
    });

    // Service hatch and central power coupler.
    b.part("power", [.39, .6, .74]);
    disc(0,.69,.28,.53,.2,"gunmetal","black",12);
    disc(0,.69,.46,.455,.074,"brass","steel",12);
    disc(0,.69,.53,.338,.07,"grate","dark",12);
    disc(0,.69,.596,.24,.042,"copper","amber");
    disc(0,.69,.637,.135,.025,"amber","white");
    b.glow([0,.7,.69], .39, "#ff8c22");
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      b.ring([0, .56, .69], .43, .355, .048, 1, i < 1 + level.energyCap ? "amber" : "metal", a+.09, a+.65);
    }

    // Canopy. The small skylight and joins between planes are modeled
    // separately so the glass holds a silhouette from the side of the bay.
    b.part("survey", [.37, .94, -.88]);
    const windowFrame = (z, w, y, t) => [
      [-w,.42,z], [-w*.91,y,z], [-w*.58,t,z], [w*.58,t,z], [w*.91,y,z], [w,.42,z],
    ];
    const bow = windowFrame(-1.76,.21,.53,.585);
    const visor = windowFrame(-1.04,.437,.78,1.075);
    const rear = windowFrame(-.52,.48,.835,1.105);
    const seal = windowFrame(-.355,.49,.82,1.073);
    const fairing = windowFrame(.018,.39,.56,.667);
    const panes = ["dark","glass","glass","glass","dark"];
    b.face(bow, "steel");
    skin(bow, visor, panes);
    skin(visor, rear, panes);
    skin(rear, seal, ["steel","ivory","ochre","ivory","steel"]);
    skin(seal, fairing, ["metal","ivory","vent","ivory","metal"]);
    b.face(fairing, "steel");
    for (let i = 1; i <= 4; i++) {
      rod(bow[i], visor[i], .019, "metal");
      rod(visor[i], rear[i], .018, "steel");
    }
    for (let i = 1; i < 4; i++) rod(visor[i], visor[i+1], .022, "steel");
    pair(s => {
      b.poly([[.33*s,-1.59],[.64*s,-1.06],[.765*s,-.32],[.49*s,-.145],[.405*s,-.51]], .2,.519,"ivory",.04);
      b.tube([s*.58,.49,-.56], [s*.58,.49,-.94], .115,.1, 6, "steel", "teal");
      b.glow([s*.58,.49,-.98], .153, "#65e8ff");
      const scanner = active("veinScanner");
      for (let i=0; i<scanner; i++) {
        b.box([s*(.57+.048*i),.56,-.58+.106*i], [.125,.065,.064], "cyan");
      }
    });

    // The nose beam has independent mounts for the two recovered
    // emitters. With the drill running they flank its central bit.
    b.part("cutter", [-.18, .42, -2.33]);
    b.poly([[-.17,-2.64],[.17,-2.64],[.44,-1.76],[.28,-1.55],[-.28,-1.55],[-.44,-1.76]], -.19,.385,"ivory",.073);
    b.tube([0,.14,-1.73], [0,.14,-2.71], .325,.24, 8,"gunmetal","black");
    b.tube([0,.14,-2.69], [0,.14,-2.89], .217,.185, 8,"brass","dark");
    b.tube([0,.14,-2.88], [0,.14,-3.03], .152,.094, 8,"steel","amber");
    b.box([0,.453,-2.11], [.18,.086,.57], "vent");
    for (let i=0; i<Math.min(4,level.laserPower); i++) {
      b.box([0,.502,-1.91-.125*i], [.13,.014,.05], "amber");
    }
    if (!active("plasmaDrill")) b.glow([0,.14,-3.06], .26, "#ffa947");

    fit("cutter", "plasmaDrill", [-.12,.37,-3.03], () => {
      b.tube([0,.14,-2.59], [0,.14,-2.9], .318,.296, 8, "plasma");
      b.tube([0,.14,-2.9], [0,.14,-3.44], .267,.014, 6, "plasma","white");
      for (let i = 0; i < 3; i++) {
        const r = .26-.066*i, z = -2.965-.137*i;
        b.tube([0,.14,z], [0,.14,z-.046], r,r-.014, 6, "violet","plasma");
      }
      pair(s => {
        b.poly([[.17*s,-3.227],[.295*s,-3.05],[.363*s,-2.678],[.184*s,-2.466]],
          .017,.371,"plasma",.036);
        top([[.214*s,-3.044],[.276*s,-2.955],[.319*s,-2.704],[.249*s,-2.637]],.379,"violet");
      });
      b.glow([0,.34,-3.19], .43, "#aa5bff");
    });
    fit("cutter","laserStrength",[-.44,.42,-2.15], () => pair(s => {
      b.poly([[.19*s,-2.44],[.41*s,-2.4],[.63*s,-1.83],[.33*s,-1.89]],.03,.425,"ochre",.063);
      b.box([.42*s,.434,-2.095],[.13,.03,.23],"vent");
    }));
    fit("cutter","twinBeams",[-.51,.48,-2.69], () => pair(s => {
      b.tube([.392*s,.34,-1.975], [.485*s,.34,-2.66], .154,.118, 7,"steel","gunmetal");
      b.tube([.485*s,.34,-2.63], [.507*s,.34,-2.93], .128,.092, 7,"copper","white");
      b.glow([.507*s,.34,-2.94], .18, active("plasmaDrill") ? "#ba7aff" : "#ffae52");
    }));
    fit("cutter","burstFire",[-.23,.51,-2.32], () => pair(s => {
      for (let i=0; i<3; i++) {
        b.box([.213*s,.449,-2.38+.135*i], [.113,.16,.075], i === 1 ? "amber" : "copper");
      }
    }));
    fit("cutter","overdrive",[0,.69,-1.925], () => {
      disc(0,-1.925,.405,.188,.192,"steel","brass",8);
      disc(0,-1.925,.586,.127,.057,"red","amber",8);
      b.glow([0,.66,-1.925], .245, "#ff6327");
    });
    fit("cutter","autoTarget",[-.57,.583,-1.64], () => pair(s => {
      b.box([s*.454,.385,-1.63], [.287,.18,.178], "gunmetal");
      b.tube([s*.542,.513,-1.49], [s*.542,.513,-1.77], .14,.127, 7, "steel","cyan");
      b.glow([s*.542,.513,-1.79], .152, "#4ffbe4");
    }));

    // The projecting antenna and the repeated compass tick marks stay
    // physical when viewed from the side. The needle follows flight north.
    fit("survey","compass",[1.145,.74,-.92], () => {
      rod([.44,.465,-.89], [1.01,.595,-.89], .126, "metal");
      disc(1.02,-.89,.516,.304,.174,"brass","dark",12);
      disc(1.02,-.89,.685,.249,.027,"teal","glass",12);
      const heading = game.wreckBearing?.();
      const a = heading == null ? -1.03 : heading;
      const pt = (r, da) => [1.02 + r*Math.cos(a+da), .735, -.89+r*Math.sin(a+da)];
      for (let i=0; i<4; i++) {
        const dx=Math.cos(i*Math.PI/2), dz=Math.sin(i*Math.PI/2);
        b.box([1.02+dx*.254,.715,-.89+dz*.254], [.044,.033,.044], "ivory");
      }
      pair(s => b.face([pt(.217*s,0),pt(.061,Math.PI/2),pt(-.061,Math.PI/2)], s > 0 ? "lampRed" : "white"));
    });
    fit("survey","homeNav",[.05,1.137,-.729], () => pair(s => {
      b.face([[0,1.117,-.938], [.204*s,1.13,-.593], [0,1.128,-.726]],"cyan");
    }));
    fit("survey","resonance",[-1.086,.934,-.82], () => {
      rod([-.42,.44,-.84], [-1.027,.52,-.84], .12, "metal");
      disc(-1.03,-.84,.455,.23,.184,"steel","black",8);
      b.tube([-1.03,.625,-.84],[-1.03,1.05,-.84],.142,.017,5,"plasma","white");
      pair(s => rod([-1.03+s*.134,.59,-.84],[-1.03+s*.251,.954,-.84],.051,"brass"));
      b.glow([-1.03,.876,-.84],.216,"#b773ff");
    });
    fit("survey","flashlight",[.85,.41,-.302], () => pair(s => {
      b.tube([s*.849,.36,-.042], [s*.849,.42,-.384], .164,.113, 8,"metal","white");
      b.glow([s*.849,.48,-.399],.33,"#fff3bd");
    }));

    fit("cargo","tractor",[-1.985,.351,1.103], () => pair(s => {
      b.box([s*1.974,.225,1.132], [.37,.246,.465],"steel");
      for (const z of [.934,1.329]) {
        b.box([s*2.174,.27,z],[.325,.217,.135],"ochre");
        b.box([s*2.25,.384,z],[.156,.03,.082],"cyan");
      }
      b.glow([s*2.244,.31,1.117],.252,"#3ffae9");
    }));
    fit("cargo","siphon",[-1.91,.53,.362], () => pair(s => {
      rod([s*1.39,.35,.526],[s*1.82,.36,.337],.092,"metal");
      disc(s*1.82,.341,.252,.182,.214,"gunmetal","teal",8);
      b.ring([s*1.82,.517,.341],.28,.208,.1,8,"brass",s*-.5,s*-.5+Math.PI*1.4);
      b.glow([s*1.82,.53,.341],.261,"#83f2fb");
    }));

    fit("power","reserveCells",[.572,.705,.304], () => pair(s => {
      b.box([s*.573,.434,.346],[.204,.34,.796],"gunmetal");
      for (let i=0; i<4; i++) {
        b.box([s*.573,.616,.09+.175*i],[.163,.083,.125],"teal");
      }
    }));
    fit("power","recharger",[.4,.685,.8], () => {
      b.ring([0,.669,.69],.459,.351,.084,12,"metal");
      b.ring([0,.718,.69],.424,.384,.027,12,"cyan");
      b.glow([0,.729,.69],.28,"#6effef");
    });
    fit("hull","hullPlating",[-2.158,.269,2.354], () => pair(s => {
      b.poly([[1.73*s,1.535],[2.104*s,1.622],[2.672*s,2.76],[2.411*s,2.842],[1.851*s,2.546]],
        -.226,.229,"steel",.084);
      top([[2.016*s,1.756],[2.524*s,2.657],[2.409*s,2.673],[1.884*s,1.804]],.24,"hazard");
    }));
    fit("hull","phaseDrive",[-2.72,.166,2.361], () => pair(s => {
      b.poly([[1.983*s,1.791],[2.538*s,2.104],[2.811*s,2.644],[2.244*s,2.431]],
        -.16,.035,"steel");
      b.poly([[2.572*s,1.841],[2.708*s,1.739],[2.918*s,2.976],[2.658*s,2.727]],
        -.108,.228,"plasma",.044);
      b.tube([s*2.691,.24,1.969],[s*2.832,.24,2.756],.034,.046,5,"violet");
      b.glow([s*2.819,.25,2.679],.249,"#ac79ff");
    }));

    fit("drive","cruiseDrive",[1.217,.418,2.796], () => pair(s => {
      const x = s*.93;
      b.tube([x,.056,2.305], [x,.056,2.831], .405,.456, 10,"ochre","steel");
      b.tube([x,.056,2.789], [x,.056,3.127], .47,.385, 10,"vent","black");
      b.tube([x,.056,3.12], [x,.056,3.149], .309,.3, 10,"teal","cyan");
      b.tube([x,.056,3.145], [x,.056,3.167], .161,.134, 8,"cyan","white");
      pair(n => {
        b.box([x+n*.209,.416,2.605],[.108,.168,.863],"steel");
        b.box([x+n*.209,.507,2.693],[.045,.032,.507],"cyan");
      });
      b.glow([x,.11,3.214],.586,"#4af2ff");
    }));
    fit("drive","speed",[.305,.22,2.31], () => pair(s => {
      const x = s*.32;
      b.tube([x,0,1.76], [x,0,2.479], .22,.19, 8,"copper","vent");
      b.tube([x,0,2.41], [x,0,2.716], .208,.186, 8,"steel","amber");
      b.glow([x,0,2.761],.31,"#ffaa43");
    }));
  }

  G.CutterMesh = { build };
})(window.G);
