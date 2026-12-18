'use strict';
// #1525: in Samsung DeX the Android app showed a smaller, blurrier picture than Chrome because
// the WebView reported a low devicePixelRatio and every canvas was sized from it.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;

  function testDexDensity() {
    head('Android canvases never get a backing ratio below 2 (#1525)');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const at = core.indexOf('  function raiseDensity(');
    const end = core.indexOf('\n  raiseDensity(global,', at);
    ok(at > 0 && end > at, 'chogan.js has raiseDensity and runs it once at load');
    if (!(at > 0 && end > at)) return;
    const src = core.slice(at, end);
    function run(ua, dpr) {
      const win = { devicePixelRatio: dpr };
      const sb = { win, ua, res: null };
      vm.runInNewContext(src + '\nres = raiseDensity(win, ua, 2);', sb);
      return { changed: sb.res, dpr: win.devicePixelRatio };
    }
    const A = 'Mozilla/5.0 (Linux; Android 14; SM-G991B) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
    const D = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
    let r = run(A, 1);
    ok(r.changed === true && r.dpr === 2, 'Android at ratio 1 reports 2 (got ' + r.dpr + ')');
    r = run(A, 1.5);
    ok(r.dpr === 2, 'Android at ratio 1.5 reports 2 (got ' + r.dpr + ')');
    r = run(A, 2.625);
    ok(r.changed === false && r.dpr === 2.625, 'a real phone ratio of 2.625 is left alone (got ' + r.dpr + ')');
    r = run(D, 1);
    ok(r.changed === false && r.dpr === 1, 'a desktop browser is left alone (got ' + r.dpr + ')');
    r = run(A, 0);
    ok(r.changed === false, 'a missing ratio is not touched');
  }
  return { testDexDensity };
};
