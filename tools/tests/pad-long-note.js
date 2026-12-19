'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT } = T;

  function bootGame(game, opt) {
    opt = opt || {};
    const timers = new Map();
    let nextTimer = 1, saveFn = null;
    const mem = Object.assign({}, opt.store);
    const node = (tag) => {
      const n = {
        tag, attrs: {}, children: [], on: {}, className: '', disabled: false, textContent: '', hidden: false,
        style: { setProperty() {} },
        setAttribute(k, v) { n.attrs[k] = String(v); if (k === 'class') n.className = String(v); },
        removeAttribute(k) { delete n.attrs[k]; },
        getAttribute(k) { return k in n.attrs ? n.attrs[k] : null; },
        hasAttribute(k) { return k in n.attrs; },
        appendChild(c) { n.children.push(c); return c; },
        addEventListener(k, f) { (n.on[k] = n.on[k] || []).push(f); },
        fire(k, e) {
          const ev = Object.assign({ preventDefault() {} }, e);
          (n.on[k] || []).forEach((f) => f(ev));
          return ev;
        },
        click() { if (!n.disabled) n.fire('click', {}); },
        classList: { add() {}, remove() {}, toggle() {} }
      };
      Object.defineProperty(n, 'innerHTML', { set() { n.children = []; }, get() { return ''; } });
      Object.defineProperty(n, 'lastChild', { get() { return n.children[n.children.length - 1] || null; } });
      return n;
    };
    const el = (tag, attrs, kids) => {
      const n = node(tag);
      for (const k of Object.keys(attrs || {})) {
        if (k === 'text') n.textContent = attrs[k];
        else if (k !== 'style') n.setAttribute(k, attrs[k]);
      }
      (kids || []).forEach((c) => { if (c) n.appendChild(c); });
      return n;
    };
    const main = node('main');
    const noop = () => {};
    const ctx = {
      store: { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => { mem[k] = v; }, remove: (k) => { delete mem[k]; } },
      main, stat: () => node('div'), setStat: noop, mount: noop, tutorialIfNew: noop, showTutorial: noop,
      button: () => node('button'),
      autosave: (f) => { saveFn = f; },
      save: noop, loadSave: () => null, clearSave: noop, finish: noop
    };
    const C = {
      el, boot: noop, game: () => ctx, t: (k) => k, num: String, time: String, icon: () => node('svg'),
      feedback: noop, audio: { sfx: noop },
      ui: {
        toast: noop, shake: noop, reduceMotion: () => true, switch: () => node('input'),
        segmented: () => node('div'), confirm: (o) => o.onOk(), modal: () => ({ close: noop })
      },
      coins: { can: () => true, spend: noop },
      achievements: { unlock: noop },
      stats: { best: () => false, daily: () => true, dailyDone: () => false, dailyOf: () => ({}) },
      daily: () => ({ seed: 1, rng: T.rng(1) }),
      onPause: noop, onResume: noop,
      keyIs: () => false, undoKey: () => false, clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
      back: noop, shareHead: () => '', rrect: noop
    };
    const sb = {
      window: { Chogan: C, addEventListener: noop }, self: {},
      document: { querySelector: () => null, createTextNode: (t) => ({ textContent: t, children: [] }), documentElement: { dir: 'ltr' } },
      location: { search: '' }, URLSearchParams,
      setTimeout: (f, ms) => { const id = nextTimer++; timers.set(id, { f, ms: ms || 0 }); return id; },
      clearTimeout: (id) => { timers.delete(id); },
      setInterval: () => 1, clearInterval: noop, Date, console
    };
    vm.createContext(sb);
    const html = fs.readFileSync(path.join(ROOT, 'www/games/' + game + '/index.html'), 'utf8');
    const scripts = [...html.matchAll(/<script>\n([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    vm.runInContext(scripts[0], sb);
    vm.runInContext(scripts[1], sb);

    const all = (cls) => {
      const out = [];
      (function walk(n) {
        if ((' ' + (n.className || '') + ' ').indexOf(' ' + cls + ' ') >= 0) out.push(n);
        (n.children || []).forEach(walk);
      })(main);
      return out;
    };
    const runTimers = (maxMs) => {
      let ran = 0;
      for (const [id, t] of [...timers.entries()]) {
        if (maxMs === undefined || t.ms <= maxMs) {
          timers.delete(id);
          t.f();
          ran++;
        }
      }
      return ran;
    };
    const flushBoot = () => {
      let guard = 0;
      while (timers.size && guard++ < 4000) runTimers();
    };
    return {
      all, timers, runTimers, flushBoot,
      state() { const s = saveFn(); return s && s.s ? s.s : s; }
    };
  }

  function exercise(label, game, prefix, store) {
    const g = bootGame(game, { store });
    g.flushBoot();
    const cells = g.all(prefix + '-cell');
    const nums = g.all(prefix + '-num');
    const noteBtn = g.all(prefix + '-tool')[0];
    const S = g.state();
    // Pick an empty cell
    const idx = S.grid.findIndex((v) => v === 0);
    ok(idx >= 0, label + ': found an empty cell');
    cells[idx].click();
    const sol = S.solution[idx];
    const alt = sol === 1 ? 2 : 1;

    // 1. Touch long-press on pad digit in normal mode adds a single note without toggling noteMode
    nums[alt - 1].fire('pointerdown', { pointerType: 'touch' });
    ok(g.timers.size === 1, label + ': touch pointerdown schedules long-press timer');
    g.runTimers(420);
    // Android WebView fires contextmenu and click after the hold
    nums[alt - 1].fire('contextmenu', {});
    nums[alt - 1].fire('pointerup', { pointerType: 'touch' });
    nums[alt - 1].click();
    ok(S.grid[idx] === 0 && S.notes[idx].indexOf(alt) >= 0, label + ': touch long-press adds a note without placing a digit');
    ok(noteBtn.getAttribute('aria-pressed') === 'false', label + ': noteMode stays off after long-press');

    // 2. Touch short tap cancels timer and places a digit normally
    nums[sol - 1].fire('pointerdown', { pointerType: 'touch' });
    nums[sol - 1].fire('pointerup', { pointerType: 'touch' });
    ok(g.timers.size === 0, label + ': pointerup cancels the long-press timer');
    nums[sol - 1].click();
    ok(S.grid[idx] === sol, label + ': short tap still places the digit normally');

    // Clear cell for next checks
    g.all(prefix + '-tool')[1].click();
    ok(S.grid[idx] === 0 && S.notes[idx].length === 0, label + ': erase clears cell');

    // 3. Desktop mouse right-click adds a note without starting a timer or blocking a later click
    nums[alt - 1].fire('pointerdown', { pointerType: 'mouse', button: 2 });
    ok(g.timers.size === 0, label + ': mouse pointerdown does not start a touch timer');
    nums[alt - 1].fire('contextmenu', {});
    ok(S.grid[idx] === 0 && S.notes[idx].indexOf(alt) >= 0, label + ': right-click toggles a note in normal mode');
    nums[alt - 1].fire('contextmenu', {});
    ok(S.notes[idx].indexOf(alt) < 0, label + ': second right-click removes the note');
    nums[sol - 1].click();
    ok(S.grid[idx] === sol, label + ': click after right-click still works');

    // 4. In Notes mode, long-press and right-click place the final digit without leaving Notes mode
    g.all(prefix + '-tool')[1].click();
    noteBtn.click();
    ok(noteBtn.getAttribute('aria-pressed') === 'true', label + ': Notes mode enabled');
    nums[sol - 1].fire('pointerdown', { pointerType: 'touch' });
    g.runTimers(420);
    nums[sol - 1].fire('contextmenu', {});
    nums[sol - 1].fire('pointerup', { pointerType: 'touch' });
    nums[sol - 1].click();
    ok(S.grid[idx] === sol, label + ': touch long-press in Notes mode places the final digit');
    ok(noteBtn.getAttribute('aria-pressed') === 'true', label + ': Notes mode stays on after long-press');
  }

  function testPadLongPressNote() {
    head('Mathdoku & Sudoku: pad long-press / right-click uses opposite mode once');
    exercise('Mathdoku', 'mathdoku', 'md', { prefs: { showErrors: true, difficulty: 'easy', size: 4 } });
    exercise('Sudoku', 'sudoku', 'sd', { prefs: { showErrors: true, difficulty: 'easy' } });
  }

  return { testPadLongPressNote };
};
