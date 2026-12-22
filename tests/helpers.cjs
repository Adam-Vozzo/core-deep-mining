// Load the same scripts as the browser, without booting a canvas or touching disk saves.
global.window = globalThis;
// The existing b31–34 tests exercise the rim profile. Centre tests supply their URL first.
global.location ??= { search: "?rim=1" };
for (const name of ["util", "config", "world", "regions", "camera", "input", "economy", "entities", "effects", "route", "expedition", "salvage", "jobs", "save", "ui", "game"]) {
  require("../js/" + name + ".js");
}
const G = window.G;

function makeGame(seed = 1) {
  const game = new G.Game();
  game.cam = new G.Camera();
  game.input = new G.Input();
  game.world = new G.World(seed);
  const { x, y } = game.world.basePos();
  game.base = new G.Base(x, y);
  game.player = new G.Player(x, y);
  game.player.energy = game.stats.energyMax;
  game.genWrecks();
  game.iw = 240;
  game.ih = 519;
  game.cam.snap(x, y, game.stats.influence, game.iw);
  return game;
}

module.exports = { G, makeGame };
