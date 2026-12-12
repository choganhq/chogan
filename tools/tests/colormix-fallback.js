'use strict';
// #1566: on a Chrome 66 WebView the floating menu bar was fully see-through. Its rule wrote
// `background: var(--c-surface)` and then `background: color-mix(in srgb, var(--c-surface) 88%,
// transparent)`. A value holding var() is accepted when the CSS is parsed and only checked once
// the variable is filled in, so an engine without color-mix (before Chrome 111) kept the second
// line over the first, failed it later and fell back to no background at all. The same shape
// emptied the selected tab, the dark soft buttons and the app's status-bar strip. A plain line
// first is not a fallback here; only @supports is.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;

  // Each top-level-or-nested block start, with the @supports conditions around it.
  function blocks(css) {
    const out = [];
    const stack = [];
    let start = 0;
    for (let i = 0; i < css.length; i++) {
      const c = css[i];
      if (c === '{') { stack.push(css.slice(start, i).trim()); start = i + 1; } else if (c === '}') {
        stack.pop(); start = i + 1;
      } else if (c === ';') {
        out.push({ decl: css.slice(start, i).trim(), at: i, stack: stack.slice() });
        start = i + 1;
      }
    }
    return out;
  }
  const guarded = (stack) => stack.some((s) => /^@supports\s*\(/.test(s) && /color-mix\(/.test(s));
  // functions the oldest WebView we run on (Chrome 66, #1566) cannot read
  const NEW_FN = /\b(color-mix|min|max|clamp)\(/;

  function testColorMixBehindSupports() {
    head('color-mix in the core only behind @supports, so old WebViews keep the plain colour (#1566)');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const decls = blocks(css);
    ok(decls.length > 500, 'chogan.css was read as declarations (' + decls.length + ')');
    const mixes = decls.filter((d) => /color-mix\(/.test(d.decl) && !/^@supports/.test(d.decl));
    ok(mixes.length >= 5, 'the core uses color-mix in declarations (' + mixes.length + ')');
    const bare = mixes.filter((d) => !guarded(d.stack));
    ok(!bare.length, 'every color-mix declaration sits inside @supports (… color-mix …)' +
      (bare.length ? '; outside: ' + bare.map((d) => d.stack[d.stack.length - 1] + ' { ' + d.decl + ' }').join(' | ') : ''));

    // The shape that hid the bar: one rule, the same property twice, the later line holding var()
    // and a function Chrome 66 lacks. The earlier line never applies on such an engine.
    const rules = {};
    decls.forEach((d) => {
      const m = d.decl.match(/^(-?[a-z-]+)\s*:\s*([\s\S]+)$/);
      if (!m || m[1].startsWith('--')) return;
      const key = d.stack.join(' » ');
      (rules[key] = rules[key] || []).push({ prop: m[1], val: m[2] });
    });
    const traps = [];
    Object.keys(rules).forEach((key) => {
      const seen = {};
      rules[key].forEach((p) => {
        if (seen[p.prop] && /var\(/.test(p.val) && NEW_FN.test(p.val) && !/^@supports[^»]*(color-mix|min|max|clamp)\(/.test(key)) traps.push(key + ' { ' + p.prop + ' }');
        seen[p.prop] = true;
      });
    });
    ok(Object.keys(rules).length > 300 && !traps.length, 'no rule gives a plain value and then a var() value an old engine drops at use (' +
      Object.keys(rules).length + ' rules' + (traps.length ? '; traps: ' + traps.join(' | ') : '') + ')');

    // The bar itself: opaque surface first, the see-through tint after it and after the selected tab's plain fill
    const raw = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    const nav = (raw.match(/\n\.ch-nav \{[\s\S]*?\n\}/) || [''])[0];
    ok(/\n  background: var\(--c-surface\);/.test(nav) && !/color-mix/.test(nav) && /border: 1px solid var\(--c-line\)/.test(nav) && /box-shadow:/.test(nav),
      'the menu bar has an opaque surface, a border and a shadow on every engine');
    const tint = raw.search(/@supports \(background: color-mix\(in srgb, red 50%, blue\)\) \{\n  \.ch-nav \{ background: color-mix\(in srgb, var\(--c-surface\) 88%, transparent\); \}\n  \.ch-nav__item\[aria-selected="true"\] \{ background: color-mix/);
    const plainSel = raw.indexOf('.ch-nav__item[aria-selected="true"] { color: var(--c-accent); background: var(--c-surface-2); }');
    ok(tint > 0 && plainSel > 0 && tint > plainSel && tint > raw.indexOf(nav),
      'newer engines still get the see-through bar and tab tint, written after the plain rules so they win');
  }

  // #1575: the games wrote color-mix() bare in their own <style>, so the same Chrome 66 engines
  // lost the ghost cells, selected slot, last-move ring and hover tints the core had already fixed.
  function testGameColorMixBehindSupports() {
    head('color-mix in game pages only behind @supports (#1575)');
    const gamesDir = path.join(ROOT, 'www/games');
    const dirs = fs.readdirSync(gamesDir).filter((d) => fs.existsSync(path.join(gamesDir, d, 'index.html')));
    ok(dirs.length > 50, 'game pages were found (' + dirs.length + ')');
    let mixes = 0;
    let checkedRules = 0;
    const bare = [];
    const traps = [];
    dirs.forEach((d) => {
      const html = fs.readFileSync(path.join(gamesDir, d, 'index.html'), 'utf8');
      const css = (html.match(/<style[^>]*>[\s\S]*?<\/style>/g) || []).map((b) => b.replace(/<\/?style[^>]*>/g, '')).join('\n')
        .replace(/\/\*[\s\S]*?\*\//g, '');
      const decls = blocks(css);
      decls.forEach((x) => {
        if (/color-mix\(/.test(x.decl) && !/^@supports/.test(x.decl)) {
          mixes++;
          if (!guarded(x.stack)) bare.push(d + ': ' + (x.stack[x.stack.length - 1] || '') + ' { ' + x.decl.slice(0, 60) + ' }');
        }
      });
      const rules = {};
      decls.forEach((x) => {
        const m = x.decl.match(/^(-?[a-z-]+)\s*:\s*([\s\S]+)$/);
        if (!m || m[1].startsWith('--')) return;
        const key = x.stack.join(' » ');
        (rules[key] = rules[key] || []).push({ prop: m[1], val: m[2] });
      });
      Object.keys(rules).forEach((key) => {
        checkedRules++;
        const seen = {};
        rules[key].forEach((q) => {
          // color-mix only: a game's min()/clamp() after a plain line (petals) works from the WebView floor 79
          if (seen[q.prop] && /var\(/.test(q.val) && /color-mix\(/.test(q.val) && !/^@supports[^»]*color-mix\(/.test(key)) traps.push(d + ': ' + key + ' { ' + q.prop + ' }');
          seen[q.prop] = true;
        });
      });
    });
    ok(mixes >= 8, 'the games still use color-mix in declarations, so this scan sees them (' + mixes + ')');
    ok(!bare.length, 'every color-mix declaration in a game sits inside @supports (… color-mix …)' + (bare.length ? '; outside: ' + bare.join(' | ') : ''));
    ok(checkedRules > 1000 && !traps.length, 'no game rule gives a plain value and then a var() value an old engine drops at use (' + checkedRules + ' rules' + (traps.length ? '; traps: ' + traps.join(' | ') : '') + ')');
  }

  return { testColorMixBehindSupports, testGameColorMixBehindSupports };
};
