// Original mono effects. The audio clock groups impacts independently of the
// render rate, and the sound generator never consumes the simulation's RNG.
(function (G) {
  "use strict";
  const { TAU, mulberry32, clamp } = G.util;
  const rate = 24000;
  const voices = new Set();
  let ctx, motor, throttle, sounds, call;
  let paused = true, low = false, full = false;
  let drive = 0, oreStep = 0;
  let lastOre = -1, lastRock = -1, lastGlass = -1, lastScrape = -1;

  function enabled() {
    return G.DEV.sound && !window.document?.hidden;
  }

  function ready() {
    return !paused && enabled() && (!ctx.state || ctx.state === "running");
  }

  // A pitched strike with a short attack, decaying harmonics and optional grit.
  // Mixing a complete cue into one buffer keeps even the largest haul to one voice.
  function cue(seconds, notes) {
    const buffer = ctx.createBuffer(1, Math.ceil(seconds * rate), rate);
    const data = buffer.getChannelData(0);
    const random = mulberry32(0x435554);
    for (const [start, hz, duration, gain, grit = 0] of notes) {
      const first = Math.round(start * rate);
      const count = Math.min(Math.round(duration * rate), data.length - first);
      for (let i = 0; i < count; i++) {
        const u = i / count;
        const phase = TAU * hz * i / rate;
        const tone = Math.sin(phase) + 0.2 * Math.sin(phase * 2.01);
        const envelope = Math.min(1, i / 48) * (1 - u) ** 4;
        data[first + i] += gain * envelope * (tone + grit * (random() * 2 - 1));
      }
    }
    return buffer;
  }

  function setup() {
    sounds = {
      rock: cue(0.065, [[0, 145, 0.065, 0.045, 1.35]]),
      ore: cue(0.14, [[0, 587, 0.14, 0.102, 0.07], [0, 1174, 0.06, 0.03]]),
      glass: cue(0.38, [[0, 963, 0.38, 0.098], [0, 2462, 0.19, 0.044]]),
      scrape: cue(0.14, [[0, 642, 0.14, 0.018, 0.9]]),
      full: cue(0.21, [[0, 165, 0.09, 0.11, 0.12], [0.1, 165, 0.11, 0.1, 0.12]]),
      low: cue(0.34, [[0, 440, 0.13, 0.1], [0.17, 294, 0.17, 0.125]]),
      upgrade: cue(0.46, [[0, 196, 0.2, 0.15, 0.12], [0.065, 392, 0.22, 0.11], [0.14, 784, 0.32, 0.095]]),
    };
    // Whole cycles give a seamless loop, with some harmonics for phone speakers.
    const buffer = ctx.createBuffer(1, rate, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < rate; i++) {
      const t = TAU * i / rate;
      data[i] = (0.5 * Math.sin(102 * t) + 0.23 * Math.sin(204 * t) +
        0.1 * Math.sin(307 * t)) * (0.9 + 0.1 * Math.sin(9 * t));
    }
    motor = ctx.createBufferSource();
    motor.buffer = buffer;
    motor.loop = true;
    throttle = ctx.createGain();
    throttle.gain.value = 0;
    motor.connect(throttle);
    throttle.connect(ctx.destination);
    motor.start();
  }

  function unlock() {
    if (!enabled()) return;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    try {
      if (!ctx || ctx.state === "closed") {
        ctx = new Context();
        setup();
      }
      if (ctx.state !== "running") ctx.resume?.()?.catch(() => {});
      paused = false;
    } catch {
      // A blocked or incomplete Web Audio implementation must never stop play.
      paused = true;
      ctx?.close?.()?.catch(() => {});
      ctx = null;
    }
  }

  function suspend() {
    if (paused) return;
    paused = true;
    throttle.gain.cancelScheduledValues(ctx.currentTime);
    throttle.gain.value = 0;
    drive = 0;
    for (const source of voices) source.stop();
    voices.clear();
    lastOre = lastRock = lastGlass = lastScrape = -1;
    ctx.suspend?.()?.catch(() => {});
  }

  function play(buffer, pitch = 1, priority = false, pan = 0) {
    if (voices.size >= 6) {
      if (!priority) return;
      const oldest = voices.values().next().value;
      oldest.stop();
      voices.delete(oldest);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = pitch;
    if (pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -.78, .78);
      source.connect(panner);
      panner.connect(ctx.destination);
    } else source.connect(ctx.destination);
    voices.add(source);
    source.onended = () => voices.delete(source);
    source.start();
    return source;
  }

  function update(dt, game, frozen) {
    if (!enabled()) return suspend();
    if (!ready()) return;
    const p = game.player;
    const next = frozen ? 0 : clamp(p.thrusting + (p.beam.active ? 0.16 : 0), 0, 1.16);
    if (next !== drive) {
      drive = next;
      motor.playbackRate.setTargetAtTime(0.76 + drive * 0.51, ctx.currentTime, 0.045);
      throttle.gain.setTargetAtTime(Math.sqrt(drive) * 0.064, ctx.currentTime, 0.02);
    }
    if (frozen) return;
    const charge = p.energy / game.stats.energyMax;
    const danger = !p.rechargeSource && charge <= G.CFG.player.energyLow;
    if (danger && !low) play(sounds.low, 1, true);
    if (danger || p.rechargeSource || charge > G.CFG.player.brownoutRecover) low = danger;
    const packed = p.cargoLoad >= game.stats.cargoCapacity - 0.01;
    if (packed && !full) play(sounds.full);
    full = packed;
  }

  function contact(kind) {
    if (!ready()) return;
    const now = ctx.currentTime;
    if (kind === "glass") {
      if (now - lastGlass > 0.16) {
        play(sounds.glass);
        lastScrape = now;
      } else if (now - lastScrape >= 0.24) {
        play(sounds.scrape);
        lastScrape = now;
      }
      lastGlass = now;
    } else if (kind === "ore" && now - lastOre >= 0.095) {
      oreStep = now - lastOre > 0.3 ? 0 : Math.min(2, oreStep + 1);
      play(sounds.ore, [1, 1.25, 1.5][oreStep]);
      lastOre = now;
    } else if (kind === "rock" && now - lastRock >= 0.11 && now - lastOre > 0.08) {
      play(sounds.rock, 0.92 + 0.13 * Math.sin(now * 17));
      lastRock = now;
    }
  }

  function dock(m, c, k, duration = 0.8) {
    const total = m + c + k;
    if (!ready() || !(total > 0)) return;
    const end = clamp(duration, 0.18, 3.5);
    const weight = Math.min(1, Math.sqrt(total / G.CFG.player.cargo0));
    const steps = Math.min(Math.round(2 + 4 * weight), Math.floor(end / 0.075));
    const scale = [294, 392, 494, 587, 784, 988];
    const notes = [[0, 155, 0.14, 0.14, 0.22]];
    for (let i = 0; i < steps; i++) {
      notes.push([end * (i + 1) / (steps + 1), scale[i], 0.155, 0.095]);
    }
    // A quiet, rising patter between the main notes as the stream arrives.
    const hits = Math.min(34, Math.floor(total / 8));
    for (let i = 0; i < hits; i++) {
      const u = i / hits;
      notes.push([end * (.24 + .74 * u), 690 + 420 * u + (i % 3) * 66, .043, .024]);
    }
    notes.push([end, 196, 0.4, 0.12 + weight * 0.05], [end, 392, 0.34, 0.12],
      [end + 0.025, 587, 0.33, 0.08]);
    if (c || k) notes.push([end + 0.06, k ? 1174 : 784, 0.32, 0.058]);
    play(cue(end + 0.4, notes), 1, true);
  }

  function upgrade() {
    if (ready()) play(sounds.upgrade, 1, true);
  }

  function quietRadio() {
    if (call && voices.delete(call)) call.stop();
    call = null;
  }

  // Two short carrier bursts and a held note. The syllables become clearer
  // and louder up close. A single voice keeps the rhythm intact on phones.
  function distress(strength, pan) {
    if (!ready()) return;
    quietRadio();
    const b = ctx.createBuffer(1, rate, rate);
    const data = b.getChannelData(0), random = mulberry32(0x04);
    for (const [start, length, hz] of [[0, .103, 587], [.19, .103, 587], [.41, .41, 880]]) {
      for (let i = 0; i < length * rate; i++) {
        const t = i / rate, envelope = Math.min(1, t * 95, (length - t) * 32);
        const grit = (random() - .5) * .022 * (1 - strength);
        const tone = Math.sin(TAU * hz * t) * (.031 + .06 * strength);
        data[Math.round(start * rate) + i] = envelope * (grit + tone);
      }
    }
    call = play(b, 1, true, pan);
  }

  // Routine messages must not sound like a distress call at the dock.
  function signal(resolved) {
    if (!ready()) return;
    const notes = [[0, 392, .16, .09], [.10, 494, .23, .075]];
    if (resolved) notes.push([.25, 587, .46, .10], [.46, 880, .6, .09], [.46, 1174, .63, .07]);
    play(cue(resolved ? 1.1 : .34, notes), 1, true);
  }

  G.Audio = { unlock, suspend, update, contact, dock, upgrade, signal, distress, quietRadio };
})(window.G);
