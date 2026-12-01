'use strict';
// With no profile name, the solo player is named by the core's «you» («You», «تو», «Toi», «Du»,
// «Tú», «أنت» …), and a line written for a third person then read «You wins», «تو برد»,
// «Toi est touché», «Tor für Du» (#1419). The lines below are the ones that can name the solo
// player against a bot (every caller was read; lines shown only between two people, or only
// for a bot seat, are not here). Each must keep that name in a slot any person fits: a label
// before it («Winner: {n}») or a colon after it («{n}: no move»). A few lines that are not in
// that shape read right with the pronoun in their language and are pinned word for word, so
// a change to one of them comes back here to be read again. Chinese is not checked: 你 takes
// no case ending and no verb agreement, so every one of its lines reads right.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, LOCALE_CODES } = T;
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const dictOf = (src, code) => {
    const m = src.match(new RegExp('\\n\\s{4,8}' + code + ':\\s*\\{'));
    if (!m) return null;
    let i = src.indexOf('{', m.index), depth = 0, j = i;
    for (; j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}' && --depth === 0) break;
    }
    const out = {}, re = /([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g;
    let x;
    while ((x = re.exec(src.slice(i, j)))) out[x[1]] = x[2] !== undefined ? x[2] : x[3];
    return out;
  };

  // game → key → the placeholders that can hold the solo player's name
  const LINES = {
    airhockey: { goalOf: ['n'] },
    apiary: { passed: ['n'] },
    backgammon: { openingRoll: ['a', 'b'] },
    carrom: { cmCovered: ['n'] },
    corners: { passToast: ['n'] },
    crazyeights: { skippedN: ['n'] },
    dicelands: { turnOf: ['n'], reinforce: ['n'] },
    dots: { playerWon: ['n'], tiedN: ['n'] },
    eightball: { groupFor: ['n'] },
    football: { fbKickoffNoGoal: ['n'], fbGoalOf: ['n'], fbOwnGoal: ['n'] },
    go: { passedNote: ['n'] },
    goose: { playerWon: ['n'], evFree: ['n'], evSkip: ['n'], threw: ['n'] },
    gorillas: { hitOther: ['n'], roundTo2: ['n'] },
    mancala: { extraTurn: ['n'] },
    morris: { playerWon: ['n'] },
    nainjaune: { playedN: ['n'], potWonN: ['n'], leadsN: ['n'] },
    peak: { topTogether: ['n'] },
    pingpong: { pointTo: ['n'] },
    reversi: { passNote: ['n'] },
    senet: { noMove: ['n'], extraThrow: ['n'], wetMsg: ['n'] },
    snooker: { penaltyTo: ['n'] },
  };

  // Read with «تو», «आप» or «Você» in place of the name, these say it right: Persian takes the
  // name after a preposition or in an ezafe, Hindi after a postposition or with a plural verb,
  // and Portuguese «você» takes the third person.
  const NATURAL = {
    fa: {
      'airhockey.goalOf': 'گل برای {n}!',
      'carrom.cmCovered': 'ملکه پوشانده شد و مال {n} است.',
      'backgammon.openingRoll': 'تاس {a} {x} و تاس {b} {y}',
      'crazyeights.skippedN': 'نوبت {n} سوخت',
      'dicelands.turnOf': 'نوبت {n}',
      'gorillas.hitOther': 'به {n} خورد!',
      'eightball.groupFor': '{g} برای {n}',
      'football.fbKickoffNoGoal': 'گل ضربه‌ی شروع حساب نمی‌شود؛ ضربه‌ی شروع با {n}',
      'football.fbGoalOf': 'گل برای {n}!',
      'football.fbOwnGoal': 'گل به خودی! امتیاز برای {n}',
      'mancala.extraTurn': 'آخرین دانه در خانه افتاد، دوباره نوبت {n}',
      'pingpong.pointTo': 'امتیاز برای {n}',
      'snooker.penaltyTo': '{p} امتیاز برای {n}',
    },
    hi: {
      'airhockey.goalOf': '{n} का गोल!',
      'carrom.cmCovered': 'रानी कवर हो गई और {n} की है।',
      'backgammon.openingRoll': '{a} का पासा {x}, {b} का पासा {y}',
      'dicelands.turnOf': '{n} की बारी',
      'dicelands.reinforce': '{n} को {k} नए पासे मिले',
      'gorillas.hitOther': '{n} को लगा!',
      'gorillas.roundTo2': '{n} ने दौर जीता',
      'dots.playerWon': '{n} जीत गए',
      'football.fbGoalOf': '{n} का गोल!',
      'football.fbOwnGoal': 'आत्मघाती गोल! {n} को गोल मिला',
      'nainjaune.playedN': '{n} ने {c} चला',
      'nainjaune.potWonN': '{n} ने {b} से {k} टोकन जीते',
      'morris.playerWon': '{n} की जीत',
      'reversi.passNote': '{n} के पास कोई चाल नहीं, बारी छोड़ी',
      'mancala.extraTurn': 'आख़िरी बीज भंडार में, {n} फिर चलेंगे',
      'pingpong.pointTo': '{n} को अंक',
      'snooker.penaltyTo': '{n} को +{p}',
    },
    pt: {
      'backgammon.openingRoll': '{a} tirou {x}, {b} tirou {y}',
      'corners.passToast': '{n} não consegue colocar peça e passa',
      'dicelands.reinforce': '{n} recebe {k} dados novos',
      'gorillas.hitOther': '{n} foi atingido!',
      'gorillas.roundTo2': '{n} leva a rodada',
      'dots.playerWon': '{n} venceu',
      'nainjaune.playedN': '{n} jogou {c}',
      'nainjaune.potWonN': '{n} levou {k} fichas com {b}',
      'nainjaune.leadsN': '{n} começa de novo',
      'morris.playerWon': '{n} venceu',
      'reversi.passNote': '{n} não tem jogada e passa',
      'mancala.extraTurn': 'Última semente no armazém, {n} joga de novo',
    },
  };

  // A slot: start of line or a colon or comma before it; a colon, end punctuation, the next
  // placeholder («{a} {x}»), a «+{k}» count or the end of line after it.
  const inSlot = (v, p) => {
    const tok = '{' + p + '}';
    let at = v.indexOf(tok), seen = 0, good = true;
    while (at >= 0) {
      seen++;
      const before = v.slice(0, at), after = v.slice(at + tok.length);
      if (!/(^|[:：,،，]\s*)$/.test(before) || !/^(\s*[:：!！.。,،，।]|\s\{[a-z]+\}|\s*\+\{|\s*$)/.test(after)) good = false;
      at = v.indexOf(tok, at + tok.length);
    }
    return seen > 0 && good;
  };

  function testYouGrammar() {
    head('Lines that may name the solo player read right with «you» (#1419)');
    const pairs = Object.entries(LINES).flatMap(([g, keys]) => Object.keys(keys).map((k) => [g, k]));
    ok(pairs.length === 33 && LOCALE_CODES.length >= 12, 'the 33 lines that can name the solo player are listed, in ' + LOCALE_CODES.length + ' languages');
    let lines = 0, checked = 0;
    for (const [g, keys] of Object.entries(LINES)) {
      const src = read('www/games/' + g + '/index.html');
      for (const lang of LOCALE_CODES) {
        const d = dictOf(src, lang);
        for (const [k, holes] of Object.entries(keys)) {
          const v = d && d[k];
          if (typeof v !== 'string') { ok(false, g + '.' + k + ' (' + lang + '): line not found'); continue; }
          lines++;
          if (lang === 'zh') continue;
          checked++;
          const pinned = NATURAL[lang] && NATURAL[lang][g + '.' + k];
          if (pinned !== undefined) { ok(v === pinned, g + '.' + k + ' (' + lang + '): still the line that reads right with «you» (' + v + ')'); continue; }
          ok(holes.every((p) => inSlot(v, p)), g + '.' + k + ' (' + lang + '): the name sits where «you» fits (' + v + ')');
        }
      }
    }
    ok(lines === pairs.length * LOCALE_CODES.length, 'every listed line was read in every language (' + lines + ')');
    ok(checked === pairs.length * (LOCALE_CODES.length - 1), 'every non-Chinese line was checked (' + checked + ')');
    // matchLost names the top bot; a tie with the player must not leave the player (the core's «you») in that slot.
    ok(/if \(!won && best === 0\) for \(p = 1; p < M\.n; p\+\+\) if \(M\.tokens\[p\] === M\.tokens\[0\]\)/.test(read('www/games/nainjaune/index.html')),
      'nainjaune: a tie for first never names the player in matchLost');
  }
  return { testYouGrammar };
};
