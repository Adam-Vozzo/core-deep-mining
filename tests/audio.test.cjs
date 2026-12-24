const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { G } = require("./helpers.cjs");

const script = fs.readFileSync(require.resolve("../js/audio.js"), "utf8");

// Keep real rendered samples and scheduling decisions. No audio device is needed.
function fixture() {
  const params = () => ({
    value: 1,
    setTargetAtTime(value) { this.value = value; },
    cancelScheduledValues() {},
  });
  const played = [];
  const ctx = {
    currentTime: 0,
    state: "running",
    suspend() { this.state = "suspended"; },
    resume() { this.state = "running"; },
    createBuffer(_, length, sampleRate) {
      const samples = new Float32Array(length);
      return { sampleRate, getChannelData: () => samples };
    },
    createGain() { return { gain: params(), connect() {} }; },
    createBufferSource() {
      return {
        playbackRate: params(),
        connect(target) { this.target = target; },
        start() { played.push(this); },
        stop() { this.stopped = true; },
      };
    },
  };
  const window = {
    G: { util: G.util, CFG: G.CFG, DEV: { sound: true } },
    document: { hidden: false },
    AudioContext: function () { return ctx; },
  };
  vm.runInNewContext(script, { window });
  const game = {
    player: { thrusting: 1, beam: { active: false }, energy: 300, cargoLoad: 0 },
    stats: { energyMax: 300, cargoCapacity: 300 },
  };
  return { window, audio: window.G.Audio, ctx, game, played };
}

test("audio waits for a gesture, uses one motor and clears pending sounds on hide or mute", () => {
  const { window, audio, ctx, game, played } = fixture();
  audio.update(1 / 60, game, false);
  audio.contact("rock");
  assert.equal(played.length, 0);
  audio.unlock();
  audio.unlock();
  audio.update(1 / 60, game, false);
  assert.equal(played.length, 1);
  const motor = played[0];
  assert.ok(motor.loop && motor.target.gain.value > 0);
  audio.update(1 / 60, game, true);
  assert.equal(motor.target.gain.value, 0);
  audio.upgrade();
  window.document.hidden = true;
  audio.update(1 / 60, game, false);
  assert.ok(played[1].stopped);
  assert.equal(ctx.state, "suspended");
  window.document.hidden = false;
  audio.unlock();
  assert.equal(ctx.state, "running");
  window.G.DEV.sound = false;
  audio.update(1 / 60, game, false);
  audio.contact("ore");
  assert.equal(ctx.state, "suspended");
  assert.equal(played.length, 2);
});

test("twin contacts use one ore rhythm at 30, 60 and 120 Hz, glass rings once per hold", () => {
  const { audio, ctx, played } = fixture();
  audio.unlock();
  for (const hz of [30, 60, 120]) {
    const start = ctx.currentTime + 1;
    const index = played.length;
    for (let i = 0; i < hz; i++) {
      ctx.currentTime = start + i / hz;
      audio.contact("ore");
      audio.contact("ore");
      played.at(-1).onended();
    }
    const notes = played.slice(index);
    assert.equal(notes.length, 10);
    assert.deepEqual(notes.slice(0, 3).map(n => n.playbackRate.value), [1, 1.25, 1.5]);
  }
  const index = played.length;
  for (let i = 0; i < 60; i++) {
    ctx.currentTime += 1 / 60;
    audio.contact("glass");
  }
  const glass = played.slice(index);
  assert.equal(glass.filter(n => n.buffer === glass[0].buffer).length, 1);
  assert.ok(glass.length > 1);
});

test("banking produces a single scaled cue resolving at arrival", () => {
  const { audio, played } = fixture();
  audio.unlock();
  audio.dock(0, 0, 0, 0.7);
  assert.equal(played.length, 1);
  audio.dock(1, 0, 0, 1);
  audio.dock(278, 20, 2, 1);
  assert.equal(played.length, 3);
  function inspect(source) {
    const rate = source.buffer.sampleRate;
    const samples = source.buffer.getChannelData(0);
    assert.ok(samples.every(v => Number.isFinite(v) && Math.abs(v) < 1));
    const energy = start => samples.slice(start, start + rate * 0.05).reduce((sum, v) => sum + v * v, 0);
    assert.ok(energy(0) > 0 && energy(rate) > 0);
    return samples.reduce((sum, v) => sum + v * v, 0);
  }
  assert.ok(inspect(played[2]) > inspect(played[1]));
});

test("low power and a full hold sound once per transition, even under continuous thrust", () => {
  const { audio, game, played } = fixture();
  audio.unlock();
  game.player.energy = 20;
  game.player.cargoLoad = 300;
  for (let i = 0; i < 120; i++) audio.update(1 / 60, game, false);
  assert.equal(played.length, 3); // Motor and both notifications
  game.player.energy = 32;
  audio.update(1 / 60, game, false);
  game.player.energy = 20;
  audio.update(1 / 60, game, false);
  assert.equal(played.length, 3);
  game.player.energy = 200;
  game.player.cargoLoad = 0;
  audio.update(1 / 60, game, false);
  game.player.energy = 30;
  game.player.cargoLoad = 300;
  audio.update(1 / 60, game, false);
  assert.equal(played.length, 5);
});

test("lack of Web Audio does not interrupt simulation or trigger fallback sounds", () => {
  const { audio, window, game, played } = fixture();
  delete window.AudioContext;
  audio.unlock();
  audio.update(1 / 30, game, false);
  audio.dock(10, 0, 0);
  audio.suspend();
  assert.equal(played.length, 0);
});

test("distress is one directional voice with two short bursts and a long, clearer note up close", () => {
  const { ctx, audio, played, window } = fixture();
  ctx.createStereoPanner = () => ({ pan: { value: 0 }, connect() {} });
  audio.unlock();
  audio.distress(.05, -.6);
  const weak = played.at(-1);
  const samples = weak.buffer.getChannelData(0);
  const peak = (data, a, b) => Math.max(...data.slice(a * 24000, b * 24000));
  assert.equal(weak.target.pan.value, -.6);
  for (const [a, b] of [[.02, .08], [.21, .27], [.46, .75]]) assert.ok(peak(samples, a, b) > .025);
  for (const [a, b] of [[.11, .18], [.31, .40], [.85, .99]]) assert.equal(peak(samples, a, b), 0);
  audio.distress(.97, 1);
  const close = played.at(-1);
  assert.ok(weak.stopped);
  assert.ok(close.target.pan.value > 0);
  assert.ok(peak(close.buffer.getChannelData(0), .46, .75) > 2 * peak(samples, .46, .75));
  audio.quietRadio();
  assert.ok(close.stopped);
  window.G.DEV.sound = false;
  audio.distress(.8, .2);
  assert.equal(played.at(-1), close);
});
