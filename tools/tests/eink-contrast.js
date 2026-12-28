'use strict';
// #2002: in the E-ink set's dark theme every accent is white, so a control the game filled
// with its accent and lettered in #fff was white on white: the pressed Notes key, the chosen
// difficulty, the active tool. This works out, for every game in games.json, the text and
// fill of its pressed and chosen controls (and of anything filled with a theme token) as
// that set resolves them, and fails when the two cannot be told apart.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

  // flat list of { sel, decls, dark } with @media unwrapped
  function parse(css) {
    const out = [];
    const walk = (text, dark) => {
      let i = 0;
      while (i < text.length) {
        const open = text.indexOf('{', i);
        if (open < 0) return;
        const prelude = text.slice(i, open).replace(/^[\s;]*(@(import|charset)[^;]*;)?/, '').trim();
        let depth = 1, j = open + 1;
        for (; j < text.length && depth; j++) depth += text[j] === '{' ? 1 : text[j] === '}' ? -1 : 0;
        const body = text.slice(open + 1, j - 1);
        i = j;
        if (prelude[0] === '@') {
          if (/^@(media|supports)/.test(prelude) && !/prefers-color-scheme:\s*light|print/.test(prelude)) walk(body, dark || /prefers-color-scheme:\s*dark/.test(prelude));
          continue;
        }
        const decls = {};
        for (const d of body.split(';')) {
          const k = d.indexOf(':');
          if (k > 0) decls[d.slice(0, k).trim()] = d.slice(k + 1).trim();
        }
        // commas inside :not(...) do not split a selector list
        for (const sel of prelude.split(/,(?![^(]*\))/)) out.push({ sel: sel.trim().replace(/\s+/g, ' '), decls, dark });
      }
    };
    walk(css.replace(/\/\*[\s\S]*?\*\//g, ''), false);
    return out;
  }

  // the selector as the page sees it in e-ink dark: null when it cannot match there
  function inSet(r) {
    let s = r.sel;
    if (/data-theme="light"\]/.test(s.replace(/:not\([^)]*\)/g, ''))) return null;
    const colors = s.replace(/:not\([^)]*\)/g, '').match(/data-colors="(\w+)"/);
    if (colors && colors[1] !== 'eink') return null;
    const eink = !!colors;
    const dark = r.dark || /data-theme="dark"/.test(s);
    s = s.replace(/^(html|:root)((\[[^\]]*\])|(:not\([^)]*\)))*\s+/, '').replace(/^body\s+/, '');
    return { key: s, rank: (eink ? 2 : 0) + (dark ? 1 : 0) };
  }

  const core = parse(read('www/lib/chogan.css'));

  // the tokens as <html data-colors="eink"> in the dark theme gets them, weakest block first
  function tokens() {
    const t = {};
    const root = (sel) => /^(:root|html)(\[[^\]]*\]|:not\([^)]*\))*$/.test(sel);
    const rank = (r) => (/data-colors="eink"/.test(r.sel) ? 2 : 0) + (r.dark || /data-theme="dark"/.test(r.sel) ? 1 : 0);
    core.filter((r) => root(r.sel) && inSet(r)).sort((a, b) => rank(a) - rank(b)).forEach((r) => {
      for (const k in r.decls) if (k.startsWith('--')) t[k] = r.decls[k].replace(/\s*!important/, '');
    });
    return t;
  }

  function colour(value, t, depth) {
    if (!value || depth > 6) return null;
    const v = value.replace(/\s*!important/, '').trim();
    const ref = v.match(/^var\(\s*(--[\w-]+)\s*(?:,\s*([\s\S]+))?\)$/);
    if (ref) return t[ref[1]] !== undefined ? colour(t[ref[1]], t, depth + 1) : colour(ref[2], t, depth + 1);
    const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) return hex[1].length === 3 ? hex[1].split('').map((c) => parseInt(c + c, 16)) : [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
    if (v === 'white') return [255, 255, 255];
    if (v === 'black') return [0, 0, 0];
    return null;
  }

  function contrast(a, b) {
    const lum = (c) => c.map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)))
      .reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }

  const STATE = /\[aria-(pressed|selected|checked)="?true"?\]|\[aria-current[^\]]*\]|(--|\.|\.is-|[a-z]-)(on|active|selected|sel|chosen|current)(?![\w-])/;

  function testEinkPressed() {
    head('E-ink dark: pressed and chosen controls can be read, in every game (#2002)');
    const t = tokens();
    ok(colour('var(--c-bg)', t, 0) && colour('var(--c-bg)', t, 0)[0] === 0 && colour('var(--game)', t, 0) !== null, 'the e-ink dark tokens resolve (black page, a known accent)');
    const ids = JSON.parse(read('www/games.json')).games.map((g) => g.id);
    ok(ids.length > 0, 'games.json lists games');

    // the core's own answer for a pressed button, which outranks a game's (!important)
    const forced = core.find((r) => /data-colors="eink"\] body button\[aria-pressed="true"\]/.test(r.sel) && /!important/.test(r.decls.background || ''));
    const bad = [];
    let looked = 0, pairs = 0;
    for (const id of ids) {
      const html = read('www/games/' + id + '/index.html');
      const own = parse((html.match(/<style>[\s\S]*?<\/style>/g) || []).join('\n').replace(/<\/?style>/g, ''));
      looked++;
      const merged = new Map();
      own.map((r) => ({ r, m: inSet(r) })).filter((x) => x.m).sort((a, b) => a.m.rank - b.m.rank).forEach(({ r, m }) => {
        merged.set(m.key, Object.assign(merged.get(m.key) || {}, r.decls));
      });
      const local = Object.assign({}, t);
      for (const d of merged.values()) for (const k in d) if (k.startsWith('--') && local[k] === undefined) local[k] = d[k];
      for (const [sel, d] of merged) {
        const state = STATE.test(sel);
        const base = state ? merged.get(sel.replace(new RegExp(STATE.source, 'g'), '').trim()) || {} : {};
        const bgValue = d.background || d['background-color'] || base.background || base['background-color'];
        const themed = /var\(--(game|accent|c-)/.test(bgValue || '');
        if (!state && !themed) continue;
        // a rule that only fades or moves the element says nothing about its ink
        if (!d.color && !d.background && !d['background-color']) continue;
        // tokens the element redefines for itself (the white player cards) win over the page's
        const scope = Object.assign({}, local);
        for (const src of [base, d]) for (const k in src) if (k.startsWith('--')) scope[k] = src[k];
        let bg = colour(bgValue, scope, 0);
        let fg = colour(d.color || base.color || 'var(--c-text)', scope, 0);
        if (forced && /\[aria-(pressed|selected|checked)="?true"?\]$/.test(sel)) {
          bg = colour(forced.decls.background, scope, 0);
          fg = colour(forced.decls.color, scope, 0);
        }
        if (!bg || !fg) continue;
        // a mark with no text of its own (a dot, a meter, a stick knob) is all fill
        if (!d.color && !base.color && !/\[aria-(pressed|selected|checked)/.test(sel)) continue;
        pairs++;
        const c = contrast(fg, bg);
        if (c < 4.5) bad.push(id + ' ' + sel + ' ' + c.toFixed(2));
      }
    }
    ok(looked === ids.length, 'every game in games.json was looked at (' + looked + '/' + ids.length + ')');
    ok(pairs > 100, 'text and fill worked out for ' + pairs + ' rules');
    ok(!bad.length, 'every one of them can be read' + (bad.length ? ' (' + bad.length + ': ' + bad.slice(0, 40).join('; ') + ')' : ''));
    ok(!!forced, 'the core inverts a pressed button whatever the game styled it with');
  }

  /* A game's own dark rule (`:root[data-theme="dark"] .x`, three classes) outranks a plain
     `html[data-colors="eink"] .x` (two), so the set lost in the dark theme while every check
     of the light one passed: Sittuyin's legal dots were white on white. For every pair of
     rules on the same element that set the same kind of property, the e-ink one must win. */
  function testEinkDarkRank() {
    head('e-ink: no dark-theme rule outranks an e-ink one (#2002)');
    const bare = (s) => s.replace(/:not\([^)]*\)/g, '');
    const spec = (sel) => {
      let a = 0, b = 0, c = 0;
      let s = sel.replace(/:not\(([^)]*)\)/g, ' $1 ').replace(/::[\w-]+/g, () => { c++; return ''; });
      s = s.replace(/\[[^\]]*\]/g, () => { b++; return ' '; }).replace(/#[\w-]+/g, () => { a++; return ' '; });
      s = s.replace(/\.[\w-]+/g, () => { b++; return ' '; }).replace(/:[\w-]+(\([^)]*\))?/g, () => { b++; return ' '; });
      c += (s.match(/(^|[\s>+~(])[a-z][\w-]*/g) || []).length;
      return a * 10000 + b * 100 + c;
    };
    // the element a rule lands on: the last compound, without the theme prefix on the root
    const subject = (sel) => {
      const rest = sel.replace(/^(html|:root)((\[[^\]]*\])|(:not\([^)]*\))|:root)*\s*/, '');
      const parts = rest.split(/\s*[\s>+~]\s*(?![^([]*[)\]])/);
      const last = parts[parts.length - 1] || '';
      const pseudo = (last.match(/::?(before|after|placeholder)/) || [])[1] || '';
      const plain = last.replace(/::?[\w-]+(\([^)]*\))?/g, '');
      const classes = plain.match(/\.[\w-]+/g) || [];
      const names = classes.length ? classes : (plain.match(/\[[^\]]*\]/g) || []).concat((plain.match(/^[a-z][\w-]*/) || []).slice(0, 1));
      return { rest, pseudo, names };
    };
    const kind = (p) => /^background/.test(p) ? 'background' : /radius/.test(p) ? null : /^(border|outline)/.test(p) ? 'border'
      : /^(color|fill|stroke|box-shadow|filter|opacity)$/.test(p) || p.startsWith('--') ? p : null;
    const important = (v) => /!important/.test(v);
    function lost(rules) {
      rules.forEach((r, n) => { r.n = n; });
      const eink = rules.filter((r) => /\[data-colors="eink"\]/.test(bare(r.sel)) && !/data-theme="light"\]|\.ch-swatch/.test(bare(r.sel)))
        .map((r) => Object.assign({ s: subject(r.sel), w: spec(r.sel) }, r));
      const dark = rules.filter((r) => !/data-colors/.test(bare(r.sel)) && (r.dark || /data-theme="dark"\]/.test(bare(r.sel))));
      const out = [];
      let compared = 0;
      for (const d of dark) {
        const sd = subject(d.sel), wd = spec(d.sel);
        if (!sd.rest || !sd.names.length) continue;
        const over = (e, ev) => important(ev) !== important(e.dv) ? important(ev) : e.w > wd || (e.w === wd && e.n > d.n);
        for (const p in d.decls) {
          const g = kind(p);
          if (!g) continue;
          const same = eink.filter((e) => e.s.rest && e.s.pseudo === sd.pseudo && e.s.names.length &&
            (e.s.names.every((x) => sd.names.includes(x)) || sd.names.every((x) => e.s.names.includes(x))) &&
            Object.keys(e.decls).some((q) => kind(q) === g));
          if (!same.length) continue;
          compared++;
          const wins = (e) => Object.keys(e.decls).some((q) => kind(q) === g && over(Object.assign({ dv: d.decls[p] }, e), e.decls[q]));
          // one that covers every such element and wins settles it
          if (same.some((e) => !wins(e)) && !same.some((e) => e.s.names.every((x) => sd.names.includes(x)) && wins(e))) out.push(d.sel + ' {' + p + '}');
        }
      }
      return { out, compared };
    }
    const style = (id) => (read('www/games/' + id + '/index.html').match(/<style>[\s\S]*?<\/style>/g) || []).join('\n').replace(/<\/?style>/g, '');
    const ids = JSON.parse(read('www/games.json')).games.map((g) => g.id);
    const bad = [];
    let looked = 0, compared = 0;
    for (const [id, css] of [['core', read('www/lib/chogan.css')]].concat(ids.map((i) => [i, style(i)]))) {
      const r = lost(parse(css));
      looked++;
      compared += r.compared;
      for (const x of new Set(r.out)) bad.push(id + ' ' + x);
    }
    ok(ids.length > 100 && looked === ids.length + 1, 'the core and every game in games.json were compared (' + looked + ')');
    ok(compared > 30, 'dark rules met e-ink ones ' + compared + ' times');
    ok(!bad.length, 'the e-ink rule wins every time' + (bad.length ? ' (' + bad.length + ': ' + bad.slice(0, 40).join('; ') + ')' : ''));
  }

  // the rest of what the re-check found: each was invisible or lost on a real screen
  function testEinkRecheck() {
    head('e-ink: lifted tubes, board ink and words that match the screen (#2002)');
    const game = (id) => read('www/games/' + id + '/index.html');
    ok(/\.ws-tube\[aria-pressed="true"\] \* \{ color: #000 !important/.test(game('watersort')), 'a lifted tube keeps its black symbols');
    ok(/\.ol-board \{ color: #000; background: #FFF; \}/.test(game('orchard')), 'Orchard writes ink on a white board in both themes');
    ok(/\.kk-svg \{ --c-bg: #FFF; --c-text: #000;/.test(game('kakuro')), 'Kakuro keeps white entry cells');
    ok(/if \(col\.eink\) \{ g\.fillStyle = '#FFF'; g\.fillRect\(0, 0, W, H\); \}/.test(game('hex')), 'Hex draws its black edges on white');
    ok(/\.hm-slot\.hm-next \{ box-shadow: inset 0 0 0 4px #000/.test(game('hamlet')), 'Hamlet outlines the next building in ink');
    ok(/\.tk-player__dot \{ box-shadow: 0 0 0 1\.5px var\(--c-text\)/.test(game('tanks')), 'Tanks rings the player dots');
    ok(/\.wu-tab \.wu-no, [^{]*\{ color: var\(--c-text\)/.test(game('wireup')), 'Wire Up writes its marks in the page ink');
    const codes = [...read('www/lib/chogan.js').match(/var LOCALES = \[[\s\S]*?\n  \];/)[0].matchAll(/code: '(\w+)'/g)].map((m) => m[1]);
    ok(codes.length > 10, 'read ' + codes.length + ' languages');
    for (const [id, keys] of [['hex', ['inkRed', 'inkBlue', 'inkGoalR', 'inkGoalB', 'inkYourMove', 'inkSwapCan', 'inkKey']], ['linkup', ['inkOrange', 'inkBlue', 'inkYourMove', 'inkKey']]]) {
      const src = game(id);
      const short = keys.filter((k) => (src.match(new RegExp('\\b' + k + ": '", 'g')) || []).length !== codes.length);
      ok(!short.length, id + ' has its black-and-white words in every language' + (short.length ? ' (short: ' + short.join(', ') + ')' : ''));
      const unused = keys.filter((k) => !src.includes("C.t('" + k + "')"));
      ok(!unused.length, id + ' uses them' + (unused.length ? ' (unused: ' + unused.join(', ') + ')' : ''));
    }
  }

  function testEinkTwoSides() {
    head('E-ink: the two sides and the empty holes are told apart (#2002)');
    const read = (id) => fs.readFileSync(path.join(ROOT, 'www/games', id, 'index.html'), 'utf8');
    const morris = read('morris');
    ok(/ring: C\.eink\(\)/.test(morris) && /hollow = col\.ring && b\[p\] === 2/.test(morris), 'Morris draws the second player as a ring');
    ok(/data-p="2"\] \.mr-player__dot/.test(morris), 'and marks the second player card the same way');
    ok(/html\[data-colors="eink"\] \.pg-hole \{ stroke:/.test(read('peg')), 'an empty Peg Solitaire hole has an outline');
  }

  return { testEinkTwoSides, testEinkPressed, testEinkDarkRank, testEinkRecheck };
};
