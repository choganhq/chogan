// Counts that can be 1 are worded "label: {n}". The core has no plural forms, so
// "{n} moves" read "1 moves" after the first move and "1 cards" for a last card.
'use strict';

const KEYS = {
  apiary: ['capWarn'], checkers: ['qEdge'], corners: ['leftN'], corridor: ['wallsN'],
  crazyeights: ['cardsN', 'plusPts'], dicelands: ['sideInfo'], dominoes: ['ptsN'], doudizhu: ['cardsN'], durak: ['cardsN'],
  eightball: ['ballsLeft'], fitten: ['boardN'], freecell: ['movesN'], gridlock: ['movesN'],
  hanoi: ['hnHinted'], hues: ['plusPts'], klondike: ['movesN'], koikoi: ['koiBody', 'roundWin', 'roundLose'],
  lamplight: ['llPerRoom', 'llLeft'], lasttile: ['ltLeft', 'ltMoves'], nainjaune: ['cardsN', 'tokensN'], pairs: ['movesN', 'pairsLeftN'], passit: ['piChips', 'piTook', 'piYouTook'],
  peg: ['pegsLeftN', 'canMove'], petals: ['wpLeft'], piano: ['pnRecSaved'], pingpong: ['hitsN'],
  pushout: ['movesLeft'], pyramid: ['movesN'], quilt: ['fitsN', 'fitsTurnN', 'onlyTurnN'], shogi: ['movesN'],
  sliding: ['movesN'], snooker: ['redsLeft'], speed: ['dailyWon', 'dailyLost'], spider: ['movesN'],
  suspects: ['suLeft', 'suMiss', 'suHints'], gardenbeds: ['gbSize', 'gbBare', 'gbHints'],
  sweepline: ['swLevelN', 'swLeftN', 'swStageN', 'swMultN', 'swPtsN', 'swEmptyN', 'swOneN', 'swGemN'],
  tanks: ['shotsLeft', 'hitN'], tilebox: ['tbHinted'], xiangqi: ['movesN']
};
// Persian and Chinese nouns do not change with the number
const UNINFLECTED = ['fa', 'zh'];
// A count with a word after it, unless the word is an abbreviation ("очк.", "pkt") or a
// Hindi noun that reads the same for one and many (अंक, चिप)
const COUNTED = /\{[nkmd]\}[  ]*(?!(?:pkt|अंक|चिप)(?![\p{L}\p{M}])|\p{L}+\.)\p{L}/u;

module.exports = function ({ ok, head, fs, path, ROOT, LOCALE_CODES }) {
  return {
    testCountLabels() {
      head('counts that can be 1 are worded as labels');
      const want = LOCALE_CODES.filter((l) => !UNINFLECTED.includes(l));
      for (const [game, keys] of Object.entries(KEYS)) {
        const html = fs.readFileSync(path.join(ROOT, 'www', 'games', game, 'index.html'), 'utf8');
        const marks = [...html.matchAll(/^\s*(\w\w)\s*:\s*\{/gm)].filter((m) => LOCALE_CODES.includes(m[1]));
        for (const key of keys) {
          const seen = {};
          for (const m of html.matchAll(new RegExp('(?<![\\w.])' + key + '\\s*:\\s*([\'"])((?:\\\\.|(?!\\1).)*)\\1', 'g'))) {
            const lang = marks.filter((x) => x.index < m.index).pop();
            if (lang) seen[lang[1]] = m[2];
          }
          const missing = want.filter((l) => seen[l] === undefined);
          const counted = want.filter((l) => seen[l] !== undefined && COUNTED.test(seen[l]));
          ok(!missing.length && !counted.length, game + '.' + key + ' has no noun after its count' +
            (missing.length ? '; not found: ' + missing : '') + (counted.length ? '; counted: ' + counted.map((l) => l + ' "' + seen[l] + '"').join(', ') : ''));
        }
      }
    }
  };
};
