// Diagrams share one coordinate space. The HTML controls retain their native
// focus, text size and touch targets as the drawing scales underneath them.
(function (G) {
  "use strict";
  const paths = {
    cutter: "M7 3h10l2 5-4 3H9L5 8Zm3 8v5h4v-5M12 16v6M5 19l2-2m10 0 2 2",
    survey: "M12 12 20 4M18 10a6 6 0 1 1-4-4M21 9a10 10 0 1 1-6-6M12 11v2",
    cargo: "M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5v4",
    power: "M14 2 5 13h6l-1 9 9-12h-6ZM6 4a10 10 0 0 0-4 9m16 7a10 10 0 0 0 4-9",
    hull: "M12 2 3 6v6l3 6 6 4 6-4 3-6V6ZM12 6l-5 2v4l2 3 3 2 3-2 2-3V8Z",
    drive: "M5 14 12 2l7 12-7-3ZM6 19l6-3 6 3M12 20v3",
    crew: "M3 5h18v14H3zM6 8h12v6H6zM9 11h1m4 0h1m-7 5h8M12 2v3",
    network: "M12 6v5l-7 5m7-5 7 5M9 3h6v4H9zM2 16h6v5H2zM16 16h6v5h-6z",
    yard: "M3 3h4v11h10V3h4v15h-6v3H9v-3H3ZM12 3v7m-2-2 2 2 2-2",
    factory: "M3 21V5h4v7l7-4v4l7-4v13ZM6 16h2m3 0h2m3 0h2",
    works: "M3 9h18v9H3zM8 9V6h8v3M2 13v3m20-3v3M7 13h2m6 0h2M6 20h12",
    build: "M13 2 4 7v10l8 5 8-5V7ZM7 12h10m-5-5v10",
    project: "M3 12 8 3h8l5 9-5 9H8ZM8 12l4-5 4 5-4 5Z",
    seam: "M12 3 4 12l8 9 8-9ZM12 3v18M4 12h16",
    signal: "M12 9v12M8 21h8M8 5a6 6 0 0 0 0 9m8 0a6 6 0 0 0 0-9M5 2a10 10 0 0 0 0 15m14 0a10 10 0 0 0 0-15",
    flight: "M2 16a10 10 0 1 1 20 0M12 14l6-6M5 13h2m10 0h2M5 19h14",
  };
  const icon = id => '<svg class="port-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="' + paths[id] + '"/></svg>';
  const polar = (angle, r) => [180 + r * Math.cos(angle), 180 + r * Math.sin(angle)].map(n => Math.round(n * 10) / 10);

  function divisions(radius, n, major) {
    let d = "";
    for (let i = 0; i < n; i++) {
      const a = i * Math.PI * 2 / n;
      d += "M" + polar(a, radius) + "L" + polar(a, radius - (i % major ? 2.6 : 7));
    }
    return '<path d="' + d + '" stroke="currentColor" stroke-width=".85" fill="none"/>';
  }
  const rings = [69, 115, 157].map((r, i) => '<circle cx="180" cy="180" r="' + r + '" fill="none" stroke="currentColor" stroke-opacity=".5" stroke-dasharray="' +
    ["1 4", "5 5", "65 17.21"][i] + '"/>').join("") + divisions(151, 120, 10);

  // Plot only what the pilot knows. The fuzzy sector is a last sighting,
  // never a hidden coordinate. Preserve the actual bearing of every fix.
  function radar(game, nodes, selected) {
    const contacts = nodes.filter(n => n.point);
    const range = Math.ceil(Math.max(330, ...contacts.map(n => Math.hypot(n.point.x, n.point.y) * 1.12)) / 100) * 100;
    const scale = 134 / range;
    const project = (x, y) => [x, y].map(v => Math.round((180 + v * scale) * 10) / 10);
    const trace = G.Chart.track(game) || [];
    let trail = "";
    for (let i = 0; i < trace.length; i += 2) {
      const join = i && Math.hypot(trace[i] - trace[i - 2], trace[i + 1] - trace[i - 1]) <= game.world.cell * 3;
      trail += (join ? "L" : "M") + project(trace[i], trace[i + 1]);
    }
    const ports = { project: [168, 170], flight: [207, 151] };
    const marks = [];
    for (const n of nodes) {
      if (n.sector) {
        const west = n.sector === "SW";
        ports[n.id] = polar(west ? 2.36 : .79, 104);
        marks.push('<g data-part="signal" transform="rotate(' + (west ? 90 : 0) + ' 180 180)" stroke="#75e1ce">' +
          '<path d="M306 195A127 127 0 0 1 195 306L187 238A58 58 0 0 0 238 187Z" fill="#42ceb9" fill-opacity=".07" stroke-opacity=".4" stroke-dasharray="2 4"/>' +
          '<path d="M297 202A119 119 0 0 1 202 297" stroke-width="7" stroke-dasharray="1 4" opacity=".62" fill="none"/></g>');
      }
      if (!n.point) continue;
      const [x,y] = ports[n.id] = project(n.point.x, n.point.y);
      const col = n.id === "seam" ? "#ffbf5d" : "#76ebd6";
      marks.push('<g data-part="' + n.id + '" transform="translate(' + x + ',' + y + ')" fill="' + col + '" stroke="' + col + '">' +
        '<circle r="13" opacity=".09"/><path d="M-5 0 0-5 5 0 0 5Z"/><path d="M-10-5v-5h5M5-10h5v5M10 5v5H5M-5 10h-5v-5" fill="none"/>' +
        ((n.tracked || n.id === selected) ? '<circle r="16" stroke-dasharray="3 4" fill="none"/>' : "") + '</g>');
    }
    const chosen = nodes.find(n => n.id === selected && n.point) || contacts.find(n => n.tracked);
    const route = chosen ? '<path class="route-beam" pathLength="1" d="M180 180L' + ports[chosen.id] + '" stroke="#8dfff0" stroke-width="1.25"/>' : "";
    const body = '<defs><radialGradient id="scope-light"><stop stop-color="#ffad461e"/><stop offset=".8" stop-color="#fa8c0406"/><stop offset="1" stop-color="#ff9d391a"/></radialGradient>' +
      '<clipPath id="scope-disc"><circle cx="180" cy="180" r="134"/></clipPath></defs>' +
      '<g stroke="#c48137" fill="none"><circle cx="180" cy="180" r="135" fill="url(#scope-light)" stroke-width=".8"/>' +
      '<path stroke-dasharray="2 5" d="M180 34V326M34 180H326M84 84L276 276M84 276L276 84" opacity=".55"/>' +
      [44,89,139].map(r => '<circle cx="180" cy="180" r="' + r + '" stroke-opacity=".45" stroke-width=".6"/>').join("") +
      '<circle cx="180" cy="180" r="63" stroke-dasharray="1 5" stroke-width="5" opacity=".5"/></g>' +
      '<g class="heading" text-anchor="middle" fill="#ffce88"><text x="180" y="15">N</text><text x="350" y="184">E</text><text x="180" y="353">S</text><text x="10" y="184">W</text></g>' +
      '<g clip-path="url(#scope-disc)" fill="none"><path stroke="#efb772" stroke-width="7" opacity=".2" stroke-linejoin="round" d="' + trail + '"/>' +
      '<path d="' + trail + '" stroke="#fff4d7" opacity=".5" stroke-width="1.3"/>' +
      '<g class="radar-sweep">' + Array.from({length:24},(_,i) => '<path d="M180 180L'+ polar(i*.028,134)+'L'+polar((i+1)*.028,134)+'Z" fill="#ffad4d" opacity="'+((i+1)*.009)+'"/>').join("") +
      '<path stroke="#ffbd65" d="M180 180L'+polar(24*.028,134)+'"/></g>' + route + '</g>' +
      '<g data-part="project" transform="translate(180 180)" stroke="#ffbe69" fill="#251607"><path d="M-10 17-20 0-10-17H10L20 0 10 17"/>' +
      '<path d="M-7 12-14 0-7-12H7L14 0 7 12"/><circle r="6" fill="#ffaf44"/><circle r="3" fill="white"/></g>' +
      '<path data-part="flight" d="M201 145L215 151 201 157 204 151Z" fill="#ffedd1"/>' + marks.join("");
    return { body, ports, range };
  }

  function board(game, nodes, active, controls, inspected) {
    const tab = G.UI.tab;
    const model = tab === "ship" ? G.ShipModel : G.StationModel;
    const { body, ports, range } = tab === "expedition" ? radar(game, nodes, active) :
      { body: model.draw(game, active, inspected), ports: model.ports };
    const mount = tab === "ship" && model.anchor(game.state, inspected);
    const detail = tab === "station" ? "CORE" : tab === "ship" ? "CUTTER" : range + "u";
    const links = nodes.map(n => '<g data-link="' + n.id + '" data-pos="' + (n.id === active && mount || ports[n.id]) + '" class="' +
      (n.id === active ? "hot" : "") + '"><path pathLength="1"/><path class="feed" pathLength="1"/><circle r="3.1"/><circle r="6"/></g>').join("");
    return '<div class="dock-board ' + tab + '-view">' +
      '<div class="dock-field" aria-hidden="true"></div>' +
      '<div class="board-legend"><b class="decode">' + (range ? "SURVEY" : "FIG. 0" + (tab === "ship" ? 1 : 2)) +
      '</b><span>' + detail + '</span></div><div class="figure" aria-hidden="true">' +
      '<svg class="model" viewBox="0 0 360 360"><g class="scope-rings">' + rings + '</g><g class="assembly">' + body + '</g></svg></div>' +
      '<svg class="leaders" aria-hidden="true">' + links + '</svg>' + controls + '</div>';
  }

  // Pin positions are stable until the board resizes. Read layout once,
  // before writing any paths, even while the camera turns every frame.
  function terminals(stage, spatial) {
    const figure = stage.querySelector(".figure");
    if (!figure) return [];
    const w = stage.clientWidth, h = stage.clientHeight, scale = figure.offsetWidth / 360;
    return [...stage.querySelectorAll("[data-link]")].map(link => {
      const id = link.dataset.link;
      const pin = stage.querySelector('[data-port="' + id + '"]');
      const [px, py] = link.dataset.pos.split(",").map(Number);
      const point = [figure.offsetLeft + px * scale, figure.offsetTop + py * scale];
      const left = pin.offsetLeft < w / 2, dir = left ? 1 : -1;
      const vertical = w <= 665 && (spatial || !pin.classList.contains("band-1"));
      const sy = vertical ? (pin.offsetTop < h / 2 ? 1 : -1) : 0;
      const inset = vertical ? (spatial ? .5 : .32) : 0;
      const ex = pin.offsetLeft + ((left ? 1 : 0) - dir * inset) * pin.offsetWidth;
      const ey = pin.offsetTop + (1 + sy) * pin.offsetHeight / 2;
      return { id, point, ex, ey, sy, paths: link.querySelectorAll("path"), dots: link.querySelectorAll("circle") };
    });
  }

  function wire(stage, anchors, pins = terminals(stage, false)) {
    for (const {id, point, ex, ey, sy, paths, dots} of pins) {
      const [x, y] = anchors?.[id] || point;
      let line;
      if (sy) {
        const bend = Math.min(Math.abs(ex - x), Math.abs(ey - y) * .58);
        line = "L" + ex + " " + (ey + sy * Math.max(4, Math.abs(y - ey) - bend)) + "V" + ey;
      } else {
        const bend = Math.min(Math.abs(ex - x) * .6, Math.abs(ey - y) * .82);
        // Take the reactor line above the near engine through the full turn.
        line = anchors && id === "power" ?
          "H" + (ex - bend) + "L" + ex + " " + ey :
          "L" + (x + Math.sign(ex - x) * bend) + " " + ey + "H" + ex;
      }
      for (const path of paths) path.setAttribute("d", "M" + x + " " + y + line);
      for (const dot of dots) {
        dot.setAttribute("cx", x);
        dot.setAttribute("cy", y);
      }
    }
  }

  let observer, ghost, frame;
  const reduced = () => G.DEV.reducedMotion || globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  // Only decorative labels shuffle. The DOM, accessible names, balances
  // and critical readings always hold the final, correct text.
  function decode(host) {
    const text = [...host.querySelectorAll(".decode")].map(n => [n, n.textContent]);
    const start = performance.now(), alphabet = "24C3RH8XF79AZ5KT";
    const advance = now => {
      const t = now - start;
      for (let i = 0; i < text.length; i++) {
        const [el, label] = text[i];
        const progress = (t - i * 48 - 110) / 490;
        if (progress >= 1 || reduced()) { el.removeAttribute("data-scan"); continue; }
        const stop = Math.floor(label.length * (1 - (1 - Math.max(progress, 0)) ** 1.6));
        el.dataset.scan = label.slice(0, stop) + label.slice(stop).replace(/[a-z\d]/gi,
          (_, n) => alphabet[(Math.floor(t / 75) * 7 + i + n * 11) % alphabet.length]);
      }
      if (t < 680 + text.length * 48 && !reduced() && host.isConnected) frame = requestAnimationFrame(advance);
    };
    frame = requestAnimationFrame(advance);
  }

  function stop(retainScene = false) {
    if (!retainScene) G.Hangar?.stop();
    observer?.disconnect();
    ghost?.remove();
    if (frame != null) cancelAnimationFrame(frame);
    ghost = frame = null;
  }

  function prepare(dir) {
    const travelling = G.Hangar?.visible() && G.UI.tab !== "expedition";
    stop(travelling);
    if (travelling) return;
    const list = G.UI.el.list;
    if (!dir || reduced() || !list.firstElementChild?.animate) return;
    // Preserve the outgoing view only as a short-lived, inert layer.
    const old = ghost = list.firstElementChild;
    old.inert = true;
    old.setAttribute("aria-hidden", "true");
    old.classList.remove("boot");
    old.classList.add("departing");
    const scroll = list.scrollTop;
    old.style.height = old.offsetHeight + "px";
    const card = list.parentElement;
    card.appendChild(old);
    old.style.top = list.offsetTop - scroll + "px";
    old.animate([{ transform: "translateX(0)", opacity: 1 }, { transform: "translateX(" + dir * 1.3 + "%)", offset: .15, opacity: .98 },
      { transform: "translateX(" + -dir * 60 + "%)", opacity: 0 }],
      { duration: 460, easing: "cubic-bezier(.4,0,.27,1)", fill: "forwards" }).onfinish = () => old.remove();
  }

  function mount(list, boot, direction, confirm, game, active, inspected) {
    if (!list.firstElementChild) return;
    const panel = list.firstElementChild, stage = panel.querySelector(".dock-board");
    observer?.disconnect();
    const tab = G.UI.tab;
    const moving = G.Hangar?.visible() && direction;
    let pins, opacity;
    const update = (anchors, away) => {
      const alpha = Math.max(0, 1 - away * 4).toFixed(2);
      if (opacity !== alpha) {
        stage.style.setProperty("--tracking", alpha);
        opacity = alpha;
      }
      if (alpha !== "0.00") wire(stage, anchors, pins ||= terminals(stage, true));
    };
    if (tab === "expedition") G.Hangar?.stop();
    const spatial = tab !== "expedition" && G.Hangar?.mount(stage,game,tab,active,inspected,update,reduced(),confirm);
    if (!spatial) wire(stage);
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        pins = null;
        if (stage.classList.contains("spatial")) G.Hangar.resize();
        else wire(stage);
      });
      observer.observe(stage);
    }
    if (reduced()) return;
    if (boot) {
      panel.classList.add("boot");
      if (moving && spatial) {
        panel.querySelector(".console").animate([
          { opacity: 0, transform: "translateX(" + direction * 10 + "%)" },
          { opacity: 1, transform: "translateX(0)" }
        ], { duration: 650, easing: "cubic-bezier(.24,.72,.16,1)" });
      } else if (direction) panel.animate([
        { opacity: 0, transform: "translateX(" + direction * 61 + "%)" },
        { opacity: 0, offset: .12 }, { opacity: 1, offset: .65 },
        { transform: "translateX(" + -direction * .85 + "%)", offset: .86 },
        { transform: "translateX(0)", opacity: 1 },
      ], { duration: 640, easing: "cubic-bezier(.22,.08,.19,1)" });
      decode(panel);
    } else {
      panel.classList.add(confirm ? "commit" : "selecting");
      if (confirm) decode(panel.querySelector(".console"));
    }
  }

  function gestures(list, turn) {
    let origin, consumed = false;
    list.addEventListener("pointerdown", e => {
      consumed = false;
      origin = e.isPrimary && e.button === 0 && G.UI.panel === "dock" && e.target.closest(".dock-board") ?
        { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    });
    list.addEventListener("pointercancel", () => { origin = null; });
    list.addEventListener("pointerup", e => {
      if (!origin || e.pointerId !== origin.id) return;
      const dx = e.clientX - origin.x, dy = e.clientY - origin.y;
      origin = null;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.7) return;
      consumed = true;
      turn(dx < 0 ? 1 : -1);
    });
    list.addEventListener("click", e => {
      if (consumed && e.detail) { e.preventDefault(); e.stopImmediatePropagation(); }
      consumed = false;
    }, true);
    list.parentElement?.addEventListener("keydown", e => {
      if (G.UI.panel !== "dock" || e.altKey || e.ctrlKey || e.metaKey || e.target.closest("select")) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        if (!e.repeat) turn(e.key === "ArrowRight" ? 1 : -1);
      }
    });
  }
  G.DockDisplay = { icon, board, wire, mount, prepare, gestures, stop };
})(window.G);
