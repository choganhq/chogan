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
  return { testHelpKey };
};
