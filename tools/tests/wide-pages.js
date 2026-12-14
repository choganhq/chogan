'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;

  // Every style rule of chogan.css with the min-width of the @media around it. Only plain and
  // min-width blocks are kept: nothing checked here depends on another kind of query.
  function rulesOf(css) {
    css = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [], stack = [];
    const re = /([^{}]*)\{|\}/g;
    let m, open = null, at = 0;
    while ((m = re.exec(css))) {
      if (m[0] === '}') {
        if (open) { rules.push({ selectors: open, stack: stack.slice(), body: css.slice(at, m.index) }); open = null; } else stack.pop();
      } else {
        const p = m[1].trim();
        if (p.startsWith('@')) {
          const w = p.match(/^@media \(min-width: (\d+)px\)$/);
          stack.push(w ? +w[1] : Infinity);
        } else { open = p.split(',').map((s) => s.trim()); at = re.lastIndex; }
      }
    }
    return rules;
  }
  // The declaration that wins in a window `w` wide for an element matched by `selectors`
  // (listed from the weakest specificity to the strongest). `known` drops the values an
  // engine cannot parse, as it does with a whole declaration.
  function winning(rules, selectors, prop, w, known) {
    let val = null;
    for (const sel of selectors) {
      for (const r of rules) {
        if (!r.selectors.includes(sel) || !r.stack.every((min) => w >= min)) continue;
        for (const d of r.body.split(';')) {
          const k = d.indexOf(':');
          if (k > 0 && d.slice(0, k).trim() === prop && (!known || known(d.slice(k + 1)))) val = d.slice(k + 1).trim();
        }
      }
    }
    return val;
  }
  const css = () => fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
  const html = () => fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');

  // #1620: the menu took a tablet's width (#1597), but Profile, Daily, League and Awards stayed
  // a 560px phone column between two empty bands.
  function testScreensUseWidth() {
    head('Profile, Daily, League and Awards use a wide window (#1620)');
    const rules = rulesOf(css()), page = html();
    ok(rules.length > 100, 'chogan.css was read into rules (' + rules.length + ')');
    const root = (v) => { const m = v && v.match(/^var\((--[a-z-]+)\)$/); return parseFloat(m ? winning(rules, [':root'], m[1], 0) : v); };
    const cls = (view) => {
      const m = page.match(new RegExp('function ' + view + '\\(\\) \\{\\s*var page = el\\(\'div\', \\{ class: \'([^\']*)\''));
      return m ? m[1].split(' ').map((c) => '.' + c) : [];
    };
    for (const view of ['viewProfile', 'viewDaily', 'viewLeague', 'viewAchievements']) {
      const c = cls(view);
      ok(c.includes('.ch-page'), view + ' creates its page element (' + c.join(' ') + ')');
      // the order of the class rules in the file is the cascade: equal specificity
      const widthAt = (w) => {
        let val = null;
        for (const r of rules) {
          if (!r.selectors.some((s) => c.includes(s)) || !r.stack.every((min) => w >= min)) continue;
          const m = r.body.match(/(?:^|[;\s])max-width:\s*([^;]+)/);
          if (m) val = m[1].trim();
        }
        return root(val);
      };
      ok(widthAt(390) === 560, view + ': a phone keeps the 560px page (' + widthAt(390) + ')');
      ok(widthAt(800) >= 800, view + ': an upright tablet fills its width (' + widthAt(800) + ')');
      ok(widthAt(1280) >= 900, view + ': a sideways tablet gets a wide page (' + widthAt(1280) + ')');
    }

    const cols = (sel, w) => winning(rules, sel, 'grid-template-columns', w);
    ok(cols(['.ch-cols'], 390) === null, 'a phone has one column');
    ok(cols(['.ch-cols'], 800) === 'minmax(0, 1fr) minmax(0, 1fr)', 'a tablet has two columns (' + cols(['.ch-cols'], 800) + ')');
    ok(/^minmax\(0, 1fr\) \d+px$/.test(cols(['.ch-cols', '.ch-page--daily .ch-cols'], 800) || ''), 'the Daily counts stand beside the calendar');
    ok(winning(rules, ['.ch-achbox'], 'display', 390) === null && /auto-fill/.test(cols(['.ch-achbox'], 800) || ''), 'the awards of different games stand side by side, only when wide');

    // the split itself: what follows the heading is shared out in order, so a phone reads the same
    const src = (page.match(/ {2}function intoColumns\(page, second\) \{[\s\S]*?\n {2}\}\n/) || [])[0];
    ok(!!src, 'the page has intoColumns');
    if (src) {
      const el = (tag, attrs, kids) => {
        const n = { cls: (attrs || {}).class, children: [], parent: null };
        n.appendChild = (k) => {
          if (k.parent) k.parent.children.splice(k.parent.children.indexOf(k), 1);
          k.parent = n; n.children.push(k);
        };
        (kids || []).forEach(n.appendChild);
        return n;
      };
      const box = el('div');
      const parts = ['head', 'a', 'b', 'c', 'd'].map((c) => el('div', { class: c }));
      parts.forEach(box.appendChild);
      vm.runInNewContext(src + 'intoColumns(box, second);', { el, box, second: parts[3] });
      const got = box.children.map((k) => k.cls + (k.children.length ? '[' + k.children.map((col) => col.children.map((x) => x.cls).join('')).join('|') + ']' : '')).join(' ');
      ok(got === 'head ch-cols[ab|cd]', 'the heading stays, the rest goes into two columns in order (' + got + ')');
    }
    for (const view of ['viewProfile', 'viewDaily', 'viewLeague']) {
      const from = page.indexOf('  function ' + view + '() {');
      const body = page.slice(from, page.indexOf('\n  }\n', from));
      ok(from > 0 && /intoColumns\(page, /.test(body), view + ' splits its page into columns');
    }
  }

  // #1622: on a WebView older than Chrome 79 the whole grid-template-columns line with min() was
  // dropped, leaving one column: eleven full-width language buttons under each other.
  function testLangPickerOldWebView() {
    head('Language picker wraps on WebViews without min() (#1622)');
    const rules = rulesOf(css());
    const old = winning(rules, ['.ch-seg.ch-langs'], 'grid-template-columns', 390, (v) => !/\b(min|max|clamp)\(/.test(v));
    ok(/^repeat\(auto-fill, minmax\(\d+px, 1fr\)\)$/.test(old || ''), 'an engine without min() still gets as many columns as fit (' + old + ')');
    const now = winning(rules, ['.ch-seg.ch-langs'], 'grid-template-columns', 390);
    ok(/minmax\(min\(100%, \d+px\), 1fr\)/.test(now || ''), 'a current engine keeps the columns that never overflow (' + now + ')');
    ok(!!old && !!now && old.match(/(\d+)px/)[1] === now.match(/(\d+)px/)[1], 'both have the same column width');
  }

  // a dot for every game, done or not, made each day cell several times taller than wide
  function testDailyDotsOnlyWhenWon() {
    head('Daily calendar draws only finished games (#1642)');
    const page = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const from = page.indexOf("var dots = el('div', { class: 'ch-day__dots' });");
    const src = page.slice(from, page.indexOf('var b = el(', from));
    ok(from > 0 && src.length > 0, 'the day cell code is there');
    const run = (won) => {
      const el = (tag, a) => ({ cls: a.class, text: a.text, children: [], appendChild(n) { this.children.push(n); } });
      const DGs = Array.from({ length: 120 }, (_, i) => ({ id: 'g' + i }));
      const rec = {};
      DGs.slice(0, won).forEach((g) => { rec[g.id] = 1; });
      return vm.runInNewContext('(function () {' + src + 'return dots; })()', { el, DGs, rec, C: { num: String } });
    };
    ok(run(0).children.length === 0, 'an empty day has no dots');
    ok(run(3).children.length === 3, 'three wins are three dots');
    ok(run(40).cls === 'ch-day__count' && run(40).text === '40', 'many wins are a number');
  }

  return { testScreensUseWidth, testLangPickerOldWebView, testDailyDotsOnlyWhenWon };
};
