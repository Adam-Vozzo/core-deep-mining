// Unified input: keyboard (rotate/thrust/interact) and touch (floating
// joystick for steering + thrust, taps for opening buildings).
(function (G) {
  "use strict";
  const U = G.util;

  function Input() {
    this.mode = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? "touch" : "keyboard";
    this.keyTurn = 0;
    this.keyThrust = 0;
    this.interactEdge = false;
    this.joyActive = false;
    this.joyDir = 0;
    this.joyMag = 0;
    this.joyBase = { x: 0, y: 0 }; // CSS px relative to canvas
    this.joyKnob = { x: 0, y: 0 };
    this._taps = [];
    this._keys = {};
    this._touch = null; // active joystick touch/pointer
    this._pending = null; // candidate tap pointer
    this.canvas = null;
    this.deadzone = G.CFG.flight.deadZone;
    this.maxRadius = G.CFG.flight.maxDrag;
    this.aiming = false;
  }

  Input.prototype.attach = function (canvas) {
    this.canvas = canvas;
    const self = this;
    window.addEventListener("blur", () => self.reset());
    window.addEventListener("pointerdown", (event) => {
      self.mode = event.pointerType === "mouse" ? "mouse" : "touch";
      G.Audio?.unlock();
    }, { passive: true });
    window.addEventListener("touchend", () => G.Audio?.unlock(), { passive: true });

    window.addEventListener("keydown", function (e) {
      const k = e.key.toLowerCase();
      if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        self.mode = "keyboard";
        G.Audio?.unlock();
      }
      if (e.repeat && (k === "enter" || k === "e")) return;
      if (G.Chart?.open) return;
      if (G.UI.open) {
        if (k === "escape" || k === "e") G.UI.close();
        return;
      }
      if (k === "enter" && e.target.tagName === "BUTTON") return;
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      self._keys[k] = true;
      if (k === "e" || k === "enter") self.interactEdge = true;
      self._syncKeys();
    });
    window.addEventListener("keyup", function (e) {
      self._keys[e.key.toLowerCase()] = false;
      self._syncKeys();
    });

    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      return { x: (t.clientX - r.left), y: (t.clientY - r.top), w: r.width, h: r.height };
    };

    // Touch
    canvas.addEventListener("touchstart", function (e) {
      e.preventDefault();
      self.mode = "touch";
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const r = canvas.getBoundingClientRect();
        self._begin(t.identifier, t.clientX - r.left, t.clientY - r.top, r.width, r.height);
      }
    }, { passive: false });
    canvas.addEventListener("touchmove", function (e) {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        self._move(t.identifier, t.clientX - r.left, t.clientY - r.top);
      }
    }, { passive: false });
    const endTouch = function (e) {
      const r = canvas.getBoundingClientRect();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        self._end(t.identifier, t.clientX - r.left, t.clientY - r.top);
      }
    };
    canvas.addEventListener("touchend", endTouch, { passive: false });
    canvas.addEventListener("touchcancel", () => self.reset(), { passive: false });

    // Mouse (desktop / headless testing)
    canvas.addEventListener("mousedown", function (e) {
      self.mode = "mouse";
      const p = pos(e);
      self._begin("mouse", p.x, p.y, p.w, p.h);
    });
    window.addEventListener("mousemove", function (e) {
      if (self._touch === "mouse" || self._pending) {
        const r = canvas.getBoundingClientRect();
        self._move("mouse", e.clientX - r.left, e.clientY - r.top);
      }
    });
    window.addEventListener("mouseup", function (e) {
      const r = canvas.getBoundingClientRect();
      self._end("mouse", e.clientX - r.left, e.clientY - r.top);
    });
  };

  Input.prototype.reset = function () {
    this._keys = {};
    this._syncKeys();
    this._touch = this._cand = this._pending = null;
    this.joyActive = this.interactEdge = this.aiming = false;
    this.joyMag = 0;
    this._taps.length = 0;
  };

  Input.prototype._syncKeys = function () {
    const k = this._keys;
    this.keyTurn = (k["arrowright"] || k["d"] ? 1 : 0) - (k["arrowleft"] || k["a"] ? 1 : 0);
    this.keyThrust = k["arrowup"] || k["w"] ? 1 : 0;
  };

  Input.prototype._begin = function (id, x, y, w, h) {
    if (this._touch !== null) return;
    this._touch = id;
    this.joyBase = { x, y };
    this.joyKnob = { x, y };
    this._pending = this._cand = { id, x0: x, y0: y, x, y, t0: U.now(), moved: false };
  };

  Input.prototype._move = function (id, x, y) {
    const c = this._cand && this._cand.id === id ? this._cand : null;
    if (this._pending && this._pending.id === id) {
      this._pending.x = x;
      this._pending.y = y;
      if (U.dist(x, y, this._pending.x0, this._pending.y0) > this.deadzone) this._pending.moved = true;
    }
    if (c && this._touch === id) {
      let dx = x - c.x0,
        dy = y - c.y0;
      const len = Math.hypot(dx, dy);
      if (len > this.deadzone) {
        const r = Math.min(len, this.maxRadius);
        const ang = Math.atan2(dy, dx);
        // One continuous gesture. A small drag pivots the cutter without thrust.
        const { aimBand, bandSlop } = G.CFG.flight;
        this.aiming = r <= aimBand + (this.aiming ? bandSlop : 0);
        this.joyActive = true;
        this.joyDir = ang;
        this.joyMag = this.aiming ? 0 : (r - aimBand) / (this.maxRadius - aimBand);
        this.joyKnob = { x: c.x0 + Math.cos(ang) * r, y: c.y0 + Math.sin(ang) * r };
      } else {
        this.aiming = this.joyActive = false;
        this.joyMag = 0;
      }
    }
  };

  Input.prototype._end = function (id, x, y) {
    const p = this._pending;
    if (p && p.id === id) {
      if (!p.moved && U.now() - p.t0 < 280) this._taps.push({ x, y });
      this._pending = null;
    }
    if (this._touch === id) {
      this._touch = null;
      this._cand = null;
      this.aiming = this.joyActive = false;
      this.joyMag = 0;
    }
  };

  // Game consumes taps (CSS px relative to canvas).
  Input.prototype.consumeTaps = function () {
    const t = this._taps;
    this._taps = [];
    return t;
  };
  Input.prototype.consumeInteract = function () {
    const v = this.interactEdge;
    this.interactEdge = false;
    return v;
  };

  G.Input = Input;
})(window.G);
