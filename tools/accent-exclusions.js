'use strict';
// Per-game accent guards, moved out of tools/test.js (#1726): that file sat at its
// 1,000,000-byte cap, so every new game's "ΔE >= 15 from every other game" check blocked
// on size. A new game adds ONE entry here and calls accentGuard() from its test group.
//
// Key: the game under test. Value: the ids left out of the comparison (always the game
// itself; the last one is the game itself). Spider also skips Archery (#1732), whose accent has
// to sit between the skill games and could not reach 15 from Spider's. Gorillas and Peak skip Lantern, whose
// accent they were drawn beside. Darts also skips Basra: its terracotta sits 13 from Darts, and the
// palette has no free colour 15 from every game (searched 2026-12-19).
// Mini-Golf's green sits 11.3 from Snakes'; both skip the other (searched 2026-12-19: no green clears every game by 15 and stays 15 degrees from Gridlock's hue).
// Slitherlink's green sits 12.1 from Football's (so Football skips it too); no green clears all 139 games by 15 (searched 2026-12-19) while keeping 15 from every puzzle.
// Tents and Trees' green sits 8.5 from Shelem's, so each skips the other; the green was chosen to clear every puzzle game by 15 and keep 15 degrees of hue from Gridlock, Chain and Ludo (searched 2026-12-19).
// Long Hound's rust brown sits 10.9 from Gorillas' and 12.3 from Chinese chess's, so both skip it; no colour
// clears every guard by 15 while keeping 15 from every puzzle and 8 from the rest (searched 2026-12-28).
// Tilted Rows' purple sits 9.4 from Four in a Row's (another category, so 8 is the rule there); no colour clears every
// guard by 15, so Four in a Row skips it (searched 2026-12-31, #2066).
// tools/tests/petals.js and quilt.js read this table (ACCENT_GUARDS) to learn which games
// ask ΔE 15 of every accent, so a game listed here counts as one guard line for them.
const ACCENT_EXCLUDE = {
  snakes: ['minigolf', 'cricket', 'snakes'], sliding: ['sliding'], checkers: ['checkers'],
  darts: ['basra', 'darts'], bowling: ['gemcave', 'pearlreef', 'bowling'], ginrummy: ['tictactoe', 'ginrummy'], spider: ['archery', 'spider'],
  pairs: ['pairs'], gorillas: ['lantern', 'longhound', 'gorillas'], hop: ['hop'], football: ['slitherlink', 'football'],
  fourrow: ['kajchin', 'fourrow'], peak: ['lantern', 'peak'], tanks: ['tanks'], xiangqi: ['longhound', 'xiangqi'],
  slitherlink: ['football', 'slitherlink'],
  shelem: ['tents', 'junglechess', 'shelem'], junglechess: ['shelem', 'hillrider', 'junglechess'], tents: ['shelem', 'tents'], minigolf: ['snakes', 'minigolf'], tictactoe: ['ginrummy', 'tictactoe'],
  // #2091, searched 2027-01-01: no free colour is 15 from every game. These three are skill and
  // puzzle games (13.2-16.7 away); every board game is 20 or more away.
  // Bowling (12.5) skips it back here and Lander (13.6) in its own test: another category asks 8.
  pearlreef: ['bowling', 'lander', 'wordfall', 'pearlreef'],
};

// The ids the guard lines name, in the shape the readers used to parse out of the source.
const ACCENT_GUARDS = Object.values(ACCENT_EXCLUDE).map((ids) => ids[ids.length - 1]);

// opts.minOthers: the comparison must cover more games than this (football).
// opts.html: the page source; the listed accent must match the one it draws with.
function accentGuard(ok, games, gm, dE, lum, key, opts) {
  opts = opts || {};
  const skip = ACCENT_EXCLUDE[key];
  if (!skip) throw new Error('no accent exclusion listed for ' + key);
  const others = games.filter((g) => !skip.includes(g.id));
  const near = others.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
  const html = opts.html;
  const matches = html === undefined || html.indexOf("accent: '" + gm.color + "'") > 0;
  ok((opts.minOthers === undefined || others.length > opts.minOthers) && near[1] >= 15 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && matches,
    'the accent differs from every other game by ΔE ≥ 15 (nearest ' + near[0] + ', ' + near[1].toFixed(1) + ')' +
    (html === undefined ? ' and keeps white text at 4.5:1' : ', keeps white text at 4.5:1 and matches the page'));
}

module.exports = { ACCENT_EXCLUDE, ACCENT_GUARDS, accentGuard };
