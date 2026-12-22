// The survey stores where the pilot has been. Terrain is read from the live
// density grid when the map opens, so a drilled shortcut stays open on reload.
(function (G) {
  "use strict";

  const surveys = new WeakMap();
  const Chart = G.Chart = { open: false };
  const TAU = Math.PI * 2;
  const surveyed = 1, flown = 2;

  // Consecutive runs of 1..64 grid samples. Two high bits store visit state.
  // Invalid survey data can be discarded independently of the player's ship.
  function unpack(cells, data, world) {
    if (!data || typeof data !== "string" || data.length > 4 * Math.ceil(cells.length / 3)) return;
    let runs;
    try { runs = atob(data); } catch { return; }
    let offset = 0;
    for (let i = 0; i < runs.length; i++) {
      const byte = runs.charCodeAt(i), state = byte >> 6, end = offset + (byte & 63) + 1;
      if (state > flown || end > cells.length) return cells.fill(0);
      if (state) cells.fill(state, offset, end);
      offset = end;
    }
    if (offset === cells.length) return;
    // The original disc used the rim campaign's radius. Place each old scan
    // row around the same world origin. The flight trace is in world units.
    const oldSide = 2 * G.CFG.world.radius / world.cell + 1;
    const inset = (world.P - oldSide) / 2;
    if (inset <= 0 || !Number.isInteger(inset) || offset !== oldSide ** 2) return cells.fill(0);
    const old = cells.slice(0, offset);
    cells.fill(0);
    for (let y = 0; y < oldSide; y++) {
      cells.set(old.subarray(y * oldSide, (y + 1) * oldSide), (y + inset) * world.P + inset);
    }
  }

  // The reveal grid is too coarse for the course line. Joining every visited
  // cell also draws rungs between the outward and return trips. Keep a separate
  // chronological trace, capped at 8,192 whole-unit coordinate pairs.
  const trackLimit = 8192 * 2;
  Chart.track = game => surveys.get(game)?.track;

  Chart.reset = function (game, data, track) {
    surveys.delete(game);
    if (game.world.generator !== 35) return;
    const cells = new Uint8Array(game.world.density.length);
    unpack(cells, data, game.world);
    const valid = Array.isArray(track) && track.length <= trackLimit && track.length % 2 === 0 &&
      track.every(v => Number.isInteger(v) && Math.abs(v) <= game.world.radius);
    surveys.set(game, { cells, track: valid ? track.slice() : [] });
    if (game.player) Chart.record(game);
  };

  Chart.record = function (game) {
    const map = surveys.get(game);
    if (!map) return;
    const w = game.world, ship = game.player;
    const { track } = map;
    // Keep crossings of the origin identical after a JSON round trip.
    const x = Math.round(ship.x) || 0, y = Math.round(ship.y) || 0;
    if (!track.length || Math.hypot(x - track.at(-2), y - track.at(-1)) >= w.cell) {
      if (track.length >= trackLimit) track.splice(0, trackLimit / 8);
      track.push(x, y);
    }
    const i = Math.round((ship.x + w.radius) / w.cell), j = Math.round((ship.y + w.radius) / w.cell);
    const radius = Math.floor(Math.max(game.stats.playerRadius + game.stats.laserRange + game.stats.carveR,
      game.stats.scannerRange) / w.cell);
    if (i === map.i && j === map.j && radius === map.radius) return;
    map.i = i;
    map.j = j;
    map.radius = radius;
    map.encoded = null;
    for (let y = Math.max(0, j - radius); y <= Math.min(w.NY, j + radius); y++) {
      const reach = Math.floor(Math.sqrt(radius * radius - (y - j) ** 2));
      const last = Math.min(w.NX, i + reach);
      for (let x = Math.max(0, i - reach); x <= last; x++) {
        const index = y * w.P + x;
        if (!map.cells[index]) map.cells[index] = surveyed;
      }
    }
    map.cells[j * w.P + i] = flown;
  };

  Chart.save = function (game) {
    const map = surveys.get(game);
    if (!map) return;
    if (map.encoded) return map.encoded;
    const cells = map.cells;
    let raw = "";
    for (let i = 0; i < cells.length;) {
      const state = cells[i];
      let end = i + 1;
      while (end < i + 64 && cells[end] === state) end++;
      raw += String.fromCharCode((state << 6) | (end - i - 1));
      i = end;
    }
    return map.encoded = btoa(raw);
  };

  function terrain(game) {
    const w = game.world, cells = surveys.get(game).cells;
    const mask = new Path2D(), trail = new Path2D();
    const density = new Float32Array(cells.length);
    const track = Chart.track(game);
    for (let i = 0; i < track.length; i += 2) {
      const x = (track[i] + w.radius) / w.cell, y = (track[i + 1] + w.radius) / w.cell;
      // A tow or a reset must never draw an imaginary tunnel through rock.
      if (!i || Math.hypot(track[i] - track[i - 2], track[i + 1] - track[i - 1]) > 3 * w.cell) {
        trail.moveTo(x, y);
      } else {
        trail.lineTo(x, y);
      }
    }
    for (let y = 0; y < w.P; y++) {
      let first = -1;
      for (let x = 0; x <= w.P; x++) {
        const i = y * w.P + x;
        if (x === w.P || !cells[i]) {
          if (first >= 0) {
            mask.rect(first - .5, y - .5, x - first, 1);
            // Limit contour work to surveyed runs and the neighbouring samples
            // needed for edge interpolation, even when viewing the whole disc.
            for (let row = Math.max(0, y - 1); row <= Math.min(w.NY, y + 1); row++) {
              const lo = row * w.P + Math.max(0, first - 1);
              const hi = row * w.P + Math.min(w.P, x + 1);
              density.set(w.density.subarray(lo, hi), lo);
            }
          }
          first = -1;
          continue;
        }
        if (first < 0) first = x;
      }
    }
    // Share the flight renderer's exact contours while omitting scanner overlays
    // and decorative dots. Leave the live renderer and its options untouched.
    const rock = Object.create(w);
    rock.density = density;
    rock._renderDots = () => {};
    rock._extraScans = null;
    rock.cfg = { ...w.cfg, maxRenderCells: w.NX };
    const unknown = new Path2D(mask);
    unknown.rect(-1, -1, w.P + 1, w.P + 1);
    return { mask, unknown, trail, rock };
  }

  const units = distance => Math.round(distance) + "u";

  // A translucent wash softens the broad colours in the local view only.
  // It is independent of the rock and ore fields.
  function wash(game) {
    const survey = surveys.get(game);
    if (survey.wash) return survey.wash;
    const sheet = document.createElement("canvas"), n = 512;
    sheet.width = sheet.height = n;
    const ctx = sheet.getContext("2d"), pixels = ctx.createImageData(n, n);
    const seed = game.world.seed;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const haze = G.util.fbm(x / 27, y / 27, seed + 1831, 5);
        pixels.data[4 * (y * n + x) + 3] = 235 * haze + 27 * G.util.hash2(x, y, seed);
      }
    }
    ctx.putImageData(pixels, 0, 0);
    return survey.wash = sheet;
  }

  // The plot and the destination list share their selection and availability.
  // A received signal never uncovers the terrain along its bearing.
  Chart.describe = function (game) {
    const { world, mission, base, player } = game;
    const { crystal } = world.sites;
    const trip = game.firstTrip();
    const points = [{ id: "home", point: base, label: "Home", symbol: "◎", color: "#ffaf53",
      detail: player.nearBase ? "At base" : "Unload & recharge", disabled: player.nearBase }];
    if (!game.state.levels.laserPower && !mission.linked) {
      const starter = trip === "mine" && game.starterTarget();
      if (starter) points.push({ id: "starter", point: starter, label: "Seam", symbol: "◆", color: "#ffe0a0",
        detail: "Mine minerals", disabled: true });
    }
    if (game.state.levels.laserPower || mission.heard) {
      const target = world.crystalTarget();
      points.push({ id: "crystal", point: target || crystal, label: "Crystal", symbol: "✦", color: "#90eaff",
        detail: target ? "Mine crystals" : "Mined out", disabled: !target });
    }
    // A recovered fix follows 04's actual position, including after a tow.
    if ((mission.heard || mission.waiting) && !mission.linked && !mission.rescued) {
      points.push({ id: "rescue", point: mission.bot, label: "Bot 04", symbol: "✚", color: "#e0baff",
        detail: mission.waiting ? "Resume rescue" : game.stats.plasmaDrill ? "Rescue 04" : "Needs Plasma Drill" });
    }
    const lost = G.Expedition?.searchTarget(game);
    if (lost) points.push({ id: "search", point: lost, label: "Signal", symbol: "⌖", color: "#92e4ca",
      detail: game.state.levels.energyCap ? "Search the wreck" : "Long flight · Fit battery" });
    if (mission.outpost) points.push({ id: "outpost", point: mission.outpost, label: "Outpost",
      symbol: "◉", color: "#ffdda9", detail: "Recharge here" });
    for (const t of points) {
      t.distance = units(Math.hypot(t.point.x - player.x, t.point.y - player.y));
      t.tracked = t.id === mission.pin && (!mission.linked || t.id === "home");
      t.disabled = !t.tracked && (!!t.disabled || (mission.linked && t.id !== "home"));
      if (t.tracked) t.detail = "Stop tracking";
    }
    return {
      title: world.regionAt(player.x, player.y),
      location: points[0].distance + " from home",
      heading: mission.linked ? "Lead 04 home" : trip === "mine" ? "Mine " + G.CFG.cost.laserPower.minerals + " minerals" :
        trip === "home" ? "Return home" : trip === "fit" ? "Fit Laser Power" : "Choose a destination",
      points,
    };
  };

  // The local view follows the ship. Keep the first seam in frame, then
  // widen the chart to include the approaches to the crystal galleries.
  Chart.camera = function (game, width, height, disc) {
    const cam = new G.Camera();
    const localRadius = game.state.levels.laserPower || game.mission.heard ? 550 : 300;
    const radius = disc ? game.world.radius : localRadius;
    cam.scale = Math.max(1, Math.min(width, height) - 48) / (2 * radius);
    if (!disc) {
      cam.x = game.player.x;
      cam.y = game.player.y;
    }
    return cam;
  };

  const ui = {};
  let targets, hits, texture, globalView;

  function draw(game) {
    const canvas = ui.plot, ctx = canvas.getContext("2d"), w = game.world, ship = game.player;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.scale(ratio, ratio);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    const cam = Chart.camera(game, width, height, globalView);
    const inks = G.Regions.chartInks(w, ctx, cam, width, height);
    const scale = cam.scale;
    const project = p => cam.worldToScreen(p.x, p.y, width, height);
    const { x: ox, y: oy } = project(game.base);
    const pilot = project(ship), radius = w.radius * scale;
    const line = (x, y, a, b, color, weight = 1) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(a, b);
      ctx.stroke();
    };
    const circle = (x, y, r, color, weight = 1) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
    };
    const text = (label, x, y, color) => {
      ctx.fillStyle = color;
      ctx.fillText(label, x, y);
    };
    ctx.font = "bold 12px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.save();
    circle(ox, oy, radius, "#aac5e6ba", 1.4);
    ctx.clip();
    // On the whole disc only the survey mask below can reveal geography.
    // Keep the tinted background and range grid exclusive to the local view.
    ctx.fillStyle = globalView ? "#000000" : "#04060a";
    ctx.fillRect(0, 0, width, height);
    if (!globalView) {
      ctx.globalAlpha = .19;
      ctx.fillStyle = inks.rock;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
      ctx.drawImage(wash(game), ox - radius, oy - radius, radius * 2, radius * 2);
      for (let i = 0; i < 12; i++) {
        line(ox, oy, ox + radius * Math.cos(i * TAU / 12), oy + radius * Math.sin(i * TAU / 12), "#c9daec16");
      }
      ctx.setLineDash([2, 5]);
      for (let r = 150; r < w.radius; r += 150) circle(ox, oy, r * scale, "#bfd0e542");
      ctx.setLineDash([]);
    }
    const grid = w.cell * scale;
    ctx.save();
    const projection = ctx.getTransform();
    ctx.translate(ox - radius, oy - radius);
    ctx.scale(grid, grid);
    ctx.clip(texture.mask);
    ctx.save();
    ctx.setTransform(projection);
    ctx.fillStyle = inks.air;
    ctx.fillRect(0, 0, width, height);
    texture.rock.render(ctx, cam, width, height, 0, null, true, null, inks);
    ctx.restore();
    // Soften the coarse outer scan cells in local view. The shadow falls
    // inwards, so it can never extend a cut into unsurveyed space.
    if (!globalView) {
      ctx.save();
      ctx.fillStyle = ctx.shadowColor = "#05070b";
      ctx.shadowBlur = grid * ratio * 5;
      ctx.fill(texture.unknown, "evenodd");
      ctx.shadowBlur = grid * ratio * 2;
      ctx.fill(texture.unknown, "evenodd");
      ctx.restore();
    }
    ctx.strokeStyle = "#fff8e580";
    ctx.lineWidth = 1.4 / grid;
    ctx.stroke(texture.trail);
    ctx.restore();
    if (!globalView) {
      circle(ox, oy, game.stats.baseRange * scale, "#ffb1519c");
      if (game.mission.outpost) {
        const pos = project(game.mission.outpost);
        circle(pos.x, pos.y, G.CFG.structures.beaconTower.range * game.stats.sqrtI * scale, "#ffdda98c");
      }
    }
    ctx.restore();
    if (globalView) {
      for (let i = 0; i < 72; i++) {
        const a = i * TAU / 72, r = radius + (i % 6 ? 4 : 9);
        line(ox + Math.cos(a) * (radius + 1), oy + Math.sin(a) * (radius + 1),
          ox + Math.cos(a) * r, oy + Math.sin(a) * r, "#aac5e69c");
      }
    }
    text("N", width / 2, 12, "#c8d3e0");
    const span = globalView ? w.radius / 4 : 100;
    const ruler = span * scale;
    line(14, height - 13, 14 + ruler, height - 13, "#b7c7db");
    text(units(span), Math.max(32, 14 + ruler / 2), height - 24, "#b7c7db");

    const places = targets.map(t => ({ ...t, ...project(t.point) })).filter(t =>
      t.x >= 10 && t.x <= width - 10 && t.y >= 10 && t.y <= height - 10);
    const occupied = [pilot, ...places].map(p => ({ x: p.x - 11, y: p.y - 11, w: 22, h: 22 }));
    const cells = surveys.get(game).cells;
    // At disc scale a label can hide a whole branch. Prefer an empty patch
    // beside the signal, with a short leader if the route crosses its label.
    const coversRoute = box => {
      for (let y = box.y + 2; y < box.y + box.h; y += 5) {
        const j = Math.round((y - oy + radius) / grid);
        if (j < 0 || j >= w.P) continue;
        for (let x = box.x + 2; x < box.x + box.w; x += 5) {
          const i = Math.round((x - ox + radius) / grid);
          if (i >= 0 && i < w.P && cells[j * w.P + i]) return true;
        }
      }
      return false;
    };
    hits = [];
    // Reserve label rectangles to keep nearby signals legible on the full disc.
    for (const t of places) {
      const { x, y, color } = t, active = t.tracked || (!game.mission.pin && t.id === "starter");
      if (active) {
        ctx.setLineDash([3, 5]);
        line(pilot.x, pilot.y, x, y, color);
        ctx.setLineDash([]);
        circle(x, y, 13, color);
      }
      if (!t.disabled) hits.push({ id: t.id, x: x - 13, y: y - 13, w: 26, h: 26 });
      const label = t.label.toUpperCase(), lw = ctx.measureText(label).width + 12;
      const sign = x >= ox ? 1 : -1;
      let box;
      for (const offset of [0, -23, 23, -46, 46, -69, 69]) {
        let left = x + (sign > 0 ? 20 : -lw - 20);
        if (left < 3 || left + lw > width - 3) left = x + (sign < 0 ? 20 : -lw - 20);
        const top = y + offset - 10;
        if (top < 3 || top + 20 > height - 3 || left < 3 || left + lw > width - 3) continue;
        if (occupied.some(o => left < o.x + o.w && left + lw > o.x && top < o.y + o.h && top + 20 > o.y)) continue;
        const candidate = { id: t.id, x: left, y: top, w: lw, h: 20 };
        if (!box) box = candidate;
        if (!globalView || !coversRoute(candidate)) {
          box = candidate;
          break;
        }
      }
      if (!box) continue;
      occupied.push(box);
      if (!t.disabled) hits.push(box);
      line(x, y, box.x + lw / 2, box.y + 10, color + "99");
      ctx.fillStyle = active ? color : "#090e16f2";
      ctx.fillRect(box.x, box.y, lw, 20);
      text(label, box.x + lw / 2, box.y + 10, active ? "#1f1205" : color);
    }
    const markerSize = globalView ? Math.min(17, Math.max(11, radius / 14)) : 19;
    for (const t of places) {
      ctx.font = "bold " + markerSize + "px monospace";
      ctx.shadowColor = t.color;
      ctx.shadowBlur = 6;
      text(t.symbol, t.x, t.y, t.color);
    }
    ctx.shadowBlur = 0;
    ctx.save();
    ctx.translate(pilot.x, pilot.y);
    ctx.rotate(ship.angle);
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-7, 6);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-7, -6);
    ctx.closePath();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#170c04";
    ctx.fillStyle = "#fff9df";
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  function select(game, id) {
    Chart.toggle(game);
    game.pinSite(id === game.mission.pin ? null : id);
  }

  function populate(game) {
    const info = Chart.describe(game);
    targets = info.points;
    ui.dialog.style.setProperty("--region", G.Regions.light(game.world, game.player.x, game.player.y).glow);
    ui.title.textContent = info.title;
    ui.location.textContent = info.location;
    ui.heading.textContent = info.heading;
    ui.sites.replaceChildren();
    for (const t of targets) {
      const row = document.createElement("button");
      row.type = "button";
      row.dataset.site = t.id;
      row.style.setProperty("--signal", t.color);
      row.disabled = t.disabled;
      row.setAttribute("aria-pressed", String(t.tracked));
      if (!t.disabled) row.title = t.tracked ? "Stop tracking " + t.label : "Track " + t.label;
      row.innerHTML = '<span class="plot-symbol" aria-hidden="true"></span><strong></strong><b></b><small></small>';
      row.querySelector(".plot-symbol").textContent = t.symbol;
      row.querySelector("strong").textContent = t.label;
      row.querySelector("b").textContent = t.distance;
      row.querySelector("small").textContent = t.detail;
      row.addEventListener("click", () => select(game, t.id));
      ui.sites.append(row);
    }
  }

  Chart.toggle = function (game) {
    if (!ui.dialog || G.UI.open || !surveys.has(game)) return;
    game.input.reset();
    Chart.open = !Chart.open;
    if (!Chart.open) {
      ui.dialog.close();
      texture = null;
      return;
    }
    Chart.record(game);
    texture = terrain(game);
    populate(game);
    ui.dialog.showModal();
    ui.close.focus({ preventScroll: true });
    draw(game);
  };

  Chart.init = function (game) {
    if (ui.dialog || game.world.generator !== 35) return;
    document.body.insertAdjacentHTML("beforeend", `
      <button id="btn-map" aria-label="Survey map" aria-keyshortcuts="M" aria-haspopup="dialog">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/><path d="M2 12h4 M18 12h4 M12 2v4 M12 18v4 M16 8l-2 6-6 2 2-6Z"/>
        </svg>MAP
      </button>
      <dialog id="survey" aria-labelledby="survey-title" aria-describedby="survey-location">
        <header>
          <div><strong id="survey-title"></strong><div id="survey-location"></div></div>
          <button id="survey-close" aria-label="Close survey map">×</button>
        </header>
        <div id="survey-body">
          <div id="survey-view">
            <div id="survey-zoom" role="group" aria-label="Map scale">
              <button id="survey-local" aria-pressed="true">Local</button>
              <button id="survey-disc" aria-pressed="false">Whole disc</button>
            </div>
            <canvas id="survey-plot" aria-label="Surveyed tunnels, flight path and heading"></canvas>
          </div>
          <section aria-labelledby="survey-heading">
            <strong id="survey-heading"></strong>
            <div id="survey-sites"></div>
          </section>
        </div>
      </dialog>`);
    for (const part of ["close", "title", "location", "heading", "plot", "sites", "local", "disc"]) {
      ui[part] = document.getElementById("survey-" + part);
    }
    ui.dialog = document.getElementById("survey");
    const launch = document.getElementById("btn-map");
    if (game.input.mode === "keyboard") launch.title = "Survey map (M)";
    const toggle = () => Chart.toggle(game);
    launch.addEventListener("click", toggle);
    ui.close.addEventListener("click", toggle);
    ui.dialog.addEventListener("cancel", e => { e.preventDefault(); toggle(); });
    ui.dialog.addEventListener("click", e => { if (e.target === ui.dialog) toggle(); });
    for (const button of [ui.local, ui.disc]) {
      button.addEventListener("click", () => {
        globalView = button === ui.disc;
        ui.local.setAttribute("aria-pressed", String(!globalView));
        ui.disc.setAttribute("aria-pressed", String(globalView));
        draw(game);
      });
    }
    ui.plot.addEventListener("click", e => {
      // A small disc can put two signals within one touch target.
      const distance = t => Math.hypot(e.offsetX - t.x - t.w / 2, e.offsetY - t.y - t.h / 2);
      const hit = hits.filter(t => e.offsetX >= t.x && e.offsetX <= t.x + t.w && e.offsetY >= t.y && e.offsetY <= t.y + t.h)
        .sort((a, b) => distance(a) - distance(b))[0];
      if (hit) select(game, hit.id);
    });
    // Capture map keystrokes before the ship's keyboard listener can see them.
    window.addEventListener("keydown", e => {
      const key = e.key.toLowerCase();
      if (e.altKey || e.ctrlKey || e.metaKey || G.UI.open || (!Chart.open && key !== "m")) return;
      e.stopPropagation();
      if (key === "m" || key === "escape") {
        e.preventDefault();
        if (!e.repeat) toggle();
      }
    }, true);
    new ResizeObserver(() => { if (Chart.open) draw(game); }).observe(ui.plot);
  };
})(window.G);
