'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;
  // #1715: «?», «؟» and F1 open the game's help from the shared core.
  function testHelpKey() {
    head('Core: ? and F1 open the help (#1715)');
    const src = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const block = (/\n  var helpButton = null;\n  Chogan\.helpKey = [^]*?\n  document\.addEventListener\('keydown', function \(e\) \{ Chogan\.helpKey\(e\); \}\);\n/.exec(src) || [''])[0];
    ok(block.length > 0, 'the core has one help key handler');
    let clicks = 0, scrim = false;
    const btn = { isConnected: true, click() { clicks++; } };
    const sb = { Chogan: {}, document: { querySelector: () => (scrim ? {} : null), addEventListener() {} } };
    vm.createContext(sb);
    try { vm.runInContext(block + '\nthis.setBtn = function (b) { helpButton = b; };', sb); } catch (e) { /* checks below fail */ }
    if (typeof sb.Chogan.helpKey !== 'function') { ok(false, 'the handler runs on its own'); return; }
    sb.setBtn(btn);
    const key = (o) => Object.assign({ key: '?', target: { nodeType: 1, tagName: 'DIV' }, prevented: false, preventDefault() { this.prevented = true; } }, o);
    const press = (o) => { const e = key(o); const r = sb.Chogan.helpKey(e); return { r, e }; };
    let p = press({}); ok(p.r && clicks === 1 && p.e.prevented, '? clicks the help button');
    p = press({ key: '؟' }); ok(clicks === 2, 'the Persian question mark does too');
    p = press({ key: 'F1' }); ok(clicks === 3 && p.e.prevented, 'F1 opens it and stops the browser help');
    p = press({ repeat: true }); ok(clicks === 3, 'a held key opens it once');
    p = press({ key: 'F1', repeat: true }); ok(clicks === 3 && p.e.prevented, 'a held F1 still never reaches the browser');
    p = press({ ctrlKey: true }); ok(clicks === 3, 'Ctrl+? is left alone');
    p = press({ target: { nodeType: 1, tagName: 'INPUT' } }); ok(clicks === 3, 'typing in an input is left alone');
    p = press({ target: { nodeType: 1, tagName: 'TEXTAREA' } }); ok(clicks === 3, 'typing in a textarea is left alone');
    p = press({ target: { nodeType: 1, tagName: 'DIV', isContentEditable: true } }); ok(clicks === 3, 'typing in contenteditable is left alone');
    scrim = true; p = press({}); ok(clicks === 3, 'a window already open ignores the key (Escape closes it)');
    scrim = false; btn.isConnected = false; p = press({}); ok(clicks === 3, 'a help button no longer on the page is not clicked');
    btn.isConnected = true; p = press({ key: 'a' }); ok(clicks === 3, 'other keys do nothing');
    ok(/if \(o\.icon === 'help'\) helpButton = b;/.test(src), 'the game bar help button is the one the key opens');
  }
  // #1822: F toggles fullscreen (a Chromebook has no F11).
  function testFullscreenKey() {
    head('Core: F toggles fullscreen (#1822)');
    const src = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const block = (/\n  var F_KEY_OFF = [^]*?\n  global\.addEventListener\('keydown', function \(e\) \{ Chogan\.fullscreenKey\(e\); \}\);\n/.exec(src) || [''])[0];
    ok(block.length > 0, 'the core has one fullscreen key handler');
    let toggles = 0, scrim = false, avail = true, loc = '/index.html';
    const sb = { Chogan: { keyIs: (e, l) => (/^[a-z]$/i.test(e.key) ? e.key.toLowerCase() === l : e.code === 'Key' + l.toUpperCase()),
      fullscreen: { available: () => avail, toggle: () => { toggles++; return Promise.resolve(); } } },
      global: { get location() { return { pathname: loc }; }, addEventListener() {} },
      document: { querySelector: () => (scrim ? {} : null) } };
    vm.createContext(sb);
    try { vm.runInContext(block, sb); } catch (e) { /* checks below fail */ }
    if (typeof sb.Chogan.fullscreenKey !== 'function') { ok(false, 'the handler runs on its own'); return; }
    const press = (o) => { const e = Object.assign({ key: 'f', code: 'KeyF', target: { nodeType: 1, tagName: 'DIV' }, defaultPrevented: false, prevented: false, preventDefault() { this.prevented = true; } }, o); return { r: sb.Chogan.fullscreenKey(e), e }; };
    let p = press({}); ok(p.r && toggles === 1 && p.e.prevented, 'F on the menu toggles fullscreen');
    p = press({ key: 'ب' }); ok(toggles === 2, 'the Persian layout key (ب on the F key) does too');
    loc = '/chogan/games/ludo/index.html'; p = press({}); ok(toggles === 3, 'F in an ordinary game toggles it');
    for (const id of ['wordfall', 'fiveletters', 'minesweeper', 'chess', 'piano']) { loc = '/games/' + id + '/index.html'; press({}); }
    ok(toggles === 3, 'games that type letters or own the F key are left alone');
    loc = '/games/ludo/index.html';
    press({ defaultPrevented: true }); ok(toggles === 3, 'a key a game already claimed is left alone');
    press({ ctrlKey: true }); press({ shiftKey: true }); press({ repeat: true }); ok(toggles === 3, 'modified and held keys are left alone');
    press({ target: { nodeType: 1, tagName: 'INPUT' } }); ok(toggles === 3, 'typing in an input is left alone');
    scrim = true; press({}); scrim = false; ok(toggles === 3, 'a window already open ignores the key');
    avail = false; press({}); avail = true; ok(toggles === 3, 'where fullscreen is unavailable nothing happens');
    press({ key: 'g', code: 'KeyG' }); ok(toggles === 3, 'other keys do nothing');
  }
  return { testHelpKey, testFullscreenKey };
};
