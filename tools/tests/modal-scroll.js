'use strict';
// #1577: on Android 8 (a Chrome 66 WebView) the help window of every game could not be
// scrolled, and on long help texts its buttons were off screen, so the only way out was the
// thin strip of backdrop beside it. .ch-modal capped its height with calc(100dvh - var(--s-7)).
// dvh arrived in Chrome 108, and a value holding var() is accepted when the CSS is parsed and
// only fails at use, so every engine before 108 (inside our WebView 79 floor too) ended with
// max-height: none. The window grew taller than the screen, never overflowed, and the centring
// backdrop pushed its top and bottom off screen. Its width: min(100%, 420px) dropped as well.
// The base rule must hold values Chrome 66 reads; dvh only behind @supports.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;

  // Each declaration with the at-rule and selector heads around it
  function decls(css) {
    const out = [];
    const stack = [];
    let start = 0;
    for (let i = 0; i < css.length; i++) {
      const c = css[i];
      if (c === '{') { stack.push(css.slice(start, i).trim()); start = i + 1; } else if (c === '}') {
        const last = css.slice(start, i).trim();
        if (last) out.push({ decl: last, stack: stack.slice() });
        stack.pop(); start = i + 1;
      } else if (c === ';') {
        const d = css.slice(start, i).trim();
        if (d && !/^@/.test(d)) out.push({ decl: d, stack: stack.slice() });
        start = i + 1;
      }
    }
    return out;
  }
  // Units and functions the oldest WebView we have a report from (Chrome 66) cannot read
  const NEW_UNIT = /\d(?:dvh|svh|lvh|dvw|svw|lvw|dvmin|dvmax|svmin|svmax|lvmin|lvmax)\b/;
  const NEW_CQ = /\dcq(?:w|h|i|b|min|max)\b/;
  const NEW_FN = /(^|[^\w-])(min|max|clamp)\(/;

  function testModalScrollsOnOldWebViews() {
    head('the help window and every core dialog scroll on old WebViews (#1577)');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const all = decls(css);
    ok(all.length > 500, 'chogan.css was read as declarations (' + all.length + ')');

    // 1. The dialog's own base rule, outside any at-rule
    const base = all.filter((d) => d.stack.length === 1 && d.stack[0] === '.ch-modal');
    ok(base.length >= 5, 'the base .ch-modal rule was found (' + base.length + ' declarations)');
    const prop = (name) => base.filter((d) => d.decl.split(':')[0].trim() === name).map((d) => d.decl.slice(d.decl.indexOf(':') + 1).trim());
    const mh = prop('max-height');
    ok(mh.length >= 1 && mh.every((v) => /\d+vh\b/.test(v) && !NEW_UNIT.test(v) && !NEW_FN.test(v) && !NEW_CQ.test(v)),
      'its max-height is worked out in vh, which Chrome 66 reads (' + mh.join(' | ') + ')');
    const w = prop('width').concat(prop('max-width'));
    ok(w.length >= 1 && w.every((v) => !NEW_FN.test(v) && !NEW_UNIT.test(v)) && prop('max-width').indexOf('420px') >= 0,
      'its width needs no min(), so old engines keep the 420px cap (' + w.join(' | ') + ')');
    ok(prop('overflow-y').indexOf('auto') >= 0, 'the dialog scrolls its own content (overflow-y: auto)');
    ok(prop('touch-action').indexOf('pan-y') >= 0, 'the dialog allows vertical touch panning although the page body sets touch-action: none');

    // 2. dvh and friends only where @supports says the engine knows them
    const dyn = all.filter((d) => NEW_UNIT.test(d.decl));
    ok(dyn.length >= 1, 'the core still uses dynamic viewport units somewhere (' + dyn.length + ')');
    const bare = dyn.filter((d) => {
      const unit = d.decl.match(NEW_UNIT)[0].replace(/^\d/, '');
      return !d.stack.some((s) => /^@supports\s*\(/.test(s) && s.indexOf(unit) >= 0);
    });
    ok(!bare.length, 'every dvh/svh/lvh value sits inside @supports for that unit' +
      (bare.length ? ' (outside: ' + bare.map((d) => d.stack.join(' > ') + ' { ' + d.decl + ' }').join(' | ') + ')' : ''));
    const modern = dyn.filter((d) => d.stack[d.stack.length - 1] === '.ch-modal' && /^max-height\s*:/.test(d.decl));
    ok(modern.length === 1, 'engines that know dvh still get the dynamic height on the dialog');
  }

  return { testModalScrollsOnOldWebViews };
};
