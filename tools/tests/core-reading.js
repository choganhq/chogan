'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  // #1366: the game clock kept running while the player read the rules. Help and tips now fire
  // the same pause and resume hooks the games use for the background.
  function testReadingPausesGame() {
    head('Core: help and tips pause the game (#1366)');
    const src = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const block = (/\n  var reading = 0;\n[^]*?\n  Chogan\.reading = [^\n]*\n/.exec(src) || [''])[0];
    ok(block.length > 0, 'the core keeps a count of open help and tips windows');
    const log = [];
    const sb = { Chogan: {}, document: { hidden: false }, firePause: () => log.push('pause'), fireResume: () => log.push('resume') };
    vm.createContext(sb);
    try { vm.runInContext(block + '\nthis.open = readingOpen; this.closed = readingClosed;', sb); } catch (e) { /* the checks below fail */ }
    const run = typeof sb.open === 'function' && typeof sb.closed === 'function';
    ok(run, 'the reading block runs on its own');
    if (run) {
      sb.open(); ok(log.join() === 'pause' && sb.Chogan.reading() === true, 'opening the rules pauses the game once (' + log.join() + ')');
      sb.open(); ok(log.join() === 'pause', 'a second window on top does not pause again');
      sb.closed(); ok(log.join() === 'pause', 'closing the top window leaves the game paused while one is still open');
      sb.closed(); ok(log.join() === 'pause,resume' && sb.Chogan.reading() === false, 'closing the last window resumes the game once (' + log.join() + ')');
      sb.closed(); ok(log.join() === 'pause,resume', 'an extra close resumes nothing');
      log.length = 0; sb.open(); sb.document.hidden = true; sb.closed();
      ok(log.join() === 'pause', 'closed while the app is in the background: the game waits for the app to come back (' + log.join() + ')');
      sb.document.hidden = false;
    }
    // every way into the rules and the tips goes through it
    ok(/showHelp: function \(rows\) \{ readingOpen\(\); ui\.help\(Chogan\.t\('help'\), rows, readingClosed\); \}/.test(src), 'the help button pauses until the help closes');
    ok(/showTutorial: function \(pages\) \{ readingOpen\(\); ui\.tutorial\(pages, [^\n]*readingClosed\); \}/.test(src), 'the tips from the help button pause until they close');
    ok(/tutorialIfNew: function \(pages\) \{[^]*?readingOpen\(\);\n\s*ui\.tutorial\(pages, [^\n]*readingClosed\);/.test(src), 'first-run tips pause until they close');
    ok(/ui\.help = function \(title, rows, onClose\)[^]*?onClose: onClose\n/.test(src) && /ui\.tutorial = function \(pages, onDone, onClose\)[^]*?onClose: onClose\n/.test(src),
      'the windows report their close, whichever way they are closed');
    ok(/else \{ if \(!reading\) fireResume\(\);/.test(src), 'coming back from the background with the rules open does not start the game');
    // the games' own «?» buttons open their help with ui.modal, not ctx.showHelp: the core marks
    // the window that button opens, and that window pauses the game until it closes
    ok(/var onClick = o\.icon === 'help' \? asReading\(o\.onClick\) : o\.onClick;/.test(src), 'the game bar\'s help button opens its window as reading');
    ok(/ui\.modal = function \(o\) \{\n(?:\s*\/\/[^\n]*\n)*\s*var reads = readingNext(?: \|\| [^;\n]*)?;\n\s*readingNext = false;\n\s*if \(reads\) readingOpen\(\);/.test(src)
      && /try \{ if \(o\.onClose\) o\.onClose\(via \|\| 'action'\); \} finally \{ if \(reads\) readingClosed\(\); \}/.test(src), 'a window opened from the help button pauses until it closes');
    // #1446: Tile Tunes' tiles kept falling behind its settings window, Shogi's bot kept
    // thinking behind its «settingsT» window and Star Raid ran on behind its stage picker. A
    // game's gear window pauses it like help does: the core knows the «settings» and
    // «settingsT» titles, and any other gear window opens through ui.asReading.
    ok(/var reads = readingNext \|\| o\.title === Chogan\.t\('settings'\) \|\| o\.title === Chogan\.t\('settingsT'\);/.test(src), 'a settings window pauses the game until it closes');
    ok(/ui\.asReading = function \(fn\) \{ return asReading\(fn\); \};/.test(src), 'a game can open its own window as reading');
    const geared = T.games().map((g) => [g.id, fs.readFileSync(path.join(ROOT, 'www/games', g.id, 'index.html'), 'utf8')])
      .filter(([, h]) => /C\.icon\('gear'|icon: 'gear'/.test(h));
    const unpaused = geared.filter(([, h]) => !(/ui\.modal\(\{\s*title: C\.t\('settingsT?'\)/.test(h) || /C\.ui\.asReading\(/.test(h))).map(([id]) => id);
    ok(geared.length >= 50 && !unpaused.length, 'every game with a gear (' + geared.length + ') opens a window that pauses it' + (unpaused.length ? '; not ' + unpaused.join(', ') : ''));
    const fnSrc = (/\n  function asReading\(fn\) \{[^]*?\n  \}\n/.exec(src) || [''])[0];
    const sb2 = { readingNext: false };
    vm.createContext(sb2);
    try { vm.runInContext(fnSrc + '\nthis.asReading = asReading;', sb2); } catch (e) { /* fails below */ }
    if (typeof sb2.asReading === 'function') {
      let seen = null;
      sb2.asReading(() => { seen = vm.runInContext('readingNext', sb2); })();
      ok(seen === true && vm.runInContext('readingNext', sb2) === false, 'the mark holds only while the help handler runs');
      let threw = false;
      try { sb2.asReading(() => { throw new Error('x'); })(); } catch (e) { threw = true; }
      ok(threw && vm.runInContext('readingNext', sb2) === false, 'a help handler that throws leaves no mark behind');
    } else ok(false, 'asReading runs on its own');
    const games0 = T.games();
    const viaButton = games0.filter((g) => /ctx\.button\(\{ icon: 'help', label: C\.t\('\w+'\), onClick: showHelp \}\)/.test(fs.readFileSync(path.join(ROOT, 'www/games', g.id, 'index.html'), 'utf8')));
    ok(games0.length > 0 && viaButton.length === games0.length, 'every game opens its help from the game bar\'s help button (' + viaButton.length + '/' + games0.length + ')');
    // the games open help and tips only through the core, so none is left running behind them
    const games = T.games();
    ok(games.length > 0, 'the catalogue lists games');
    const direct = games.filter((g) => /C\.ui\.(help|tutorial)\(/.test(fs.readFileSync(path.join(ROOT, 'www/games', g.id, 'index.html'), 'utf8'))).map((g) => g.id);
    ok(direct.length === 0, 'no game opens help or tips around the core (' + direct.join(', ') + ')');
    // the rules and the background can both pause before a single resume; a game that moves its
    // pause mark on the second pause loses the time between the two (Shogi and Xiangqi did)
    const marks = [];
    const moved = games.filter((g) => {
      const h = fs.readFileSync(path.join(ROOT, 'www/games', g.id, 'index.html'), 'utf8');
      const at = h.indexOf('C.onPause(');
      if (at < 0) return false;
      const body = h.slice(at, h.indexOf('});', at));
      const m = /([\w.]+) = Date\.now\(\)/.exec(body);
      if (!m) return false;
      marks.push(g.id);
      return body.indexOf('if (!' + m[1] + ')') < 0;
    }).map((g) => g.id);
    ok(marks.length > 0 && moved.length === 0, 'a second pause keeps the first pause mark (' + marks.length + ' games mark it; moved: ' + moved.join(', ') + ')');
    const close = (/\n  ui\.modal = function \(o\) \{[^]*?\n  \};\n/.exec(src) || [''])[0];
    ok(/try \{ if \(o\.onClose\)/.test(close), 'a help window whose onClose throws still ends the pause');
  }
  return { testReadingPausesGame };
};
