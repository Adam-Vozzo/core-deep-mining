// Keep the same close framing through refits. Only the viewport determines the scale.
(function (G) {
  "use strict";
  const U = G.util;

  function Camera() {
    this.x = 0;
    this.y = 0;
    this.scale = 1; // screen pixels per world unit
    this._targetScale = 1;
    this.dock = null;
  }

  // Scale the view, never collision, beam range or mining yield.
  Camera.prototype.zoom = function (influence, width, height) {
    const c = G.CFG.camera;
    const short = Math.min(width || 240, height || width || 240);
    return U.clamp(short / 325, c.closeMin, c.closeMax);
  };

  Camera.prototype.update = function (dt, tx, ty, tvx, tvy, influence, vw, vh) {
    const c = G.CFG.camera;
    this._targetScale = this.zoom(influence, vw, vh);
    const k = 1 - Math.exp(-c.follow * dt);
    const lead = G.DEV.reducedMotion ? 0 : c.lead;
    let gx = tx + tvx * lead;
    let gy = ty + tvy * lead;
    if (this.dock && vw && vh) {
      // Share the narrow axis with BASE during a return so the cargo has a visible destination.
      const dx = this.dock.x - tx, dy = this.dock.y - ty;
      const weight = U.clamp((this.dock.range * 1.5 - Math.hypot(dx, dy)) / (0.5 * this.dock.range), 0, 1);
      const offset = (d, extent) => Math.sign(d) * Math.min(Math.abs(d) * 0.5,
        Math.max(0, Math.abs(d) - (extent / 2 - 23) / this._targetScale));
      gx += offset(dx, vw) * weight;
      gy += offset(dy, vh) * weight;
    }
    this.x += (gx - this.x) * k;
    this.y += (gy - this.y) * k;
    this.scale = this._targetScale;
  };

  Camera.prototype.snap = function (tx, ty, influence, vw, vh) {
    this.x = tx;
    this.y = ty;
    this.scale = this.zoom(influence, vw, vh);
    this._targetScale = this.scale;
  };

  Camera.prototype.worldToScreen = function (wx, wy, vw, vh) {
    return { x: vw * 0.5 + (wx - this.x) * this.scale, y: vh * 0.5 + (wy - this.y) * this.scale };
  };

  Camera.prototype.screenToWorld = function (sx, sy, vw, vh) {
    return { x: (sx - vw * 0.5) / this.scale + this.x, y: (sy - vh * 0.5) / this.scale + this.y };
  };

  G.Camera = Camera;
})(window.G);
