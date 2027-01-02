// Colouring Book (#2113): every drawing must be finishable by tapping.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

  function testColouring() {
    head('Colouring Book');
    const E = loadEngine('colouring', 'ColouringEngineFactory');
    ok(E.IDS.length === 23 && new Set(E.IDS).size === 23, '23 different drawings (' + E.IDS.length + ')');
    // #2137: animals, birds, nature and sea life asked for on the web form
    const more = ['elephant', 'rabbit', 'lion', 'penguin', 'parrot', 'sunflower', 'mushroom', 'whale', 'octopus', 'turtle', 'crab'];
    ok(more.every((id) => E.IDS.includes(id)), 'animals, birds, nature and sea life were added');
    // a digit missing or extra would leave Surprise with a hole or shift every colour
    ok(E.IDS.every((id) => E.look(id).length === E.picture(id).areas.length), 'one Surprise colour per area');
    for (const id of E.IDS) {
      const pic = E.picture(id), n = pic.areas.length, poles = E.poles(pic.areas);
      const bad = poles.map((q, i) => (q && q.r >= E.MIN_R && E.at(pic.areas, q.x, q.y) === i ? null : i)).filter((i) => i !== null);
      ok(n >= 10 && poles.length === n && !bad.length, id + ': all ' + n + ' areas have a spot a finger can hit' + (bad.length ? ' (not: ' + bad.join(', ') + ')' : ''));
      // finish it the way a player does: tap each spot
      const f = E.blank(id), undo = [];
      let refused = 0;
      poles.forEach((q, i) => { const m = E.fill(f, E.at(pic.areas, q.x, q.y), i % E.COLOURS.length); if (m) undo.push(m); else refused++; });
      ok(!refused && E.left(f) === 0 && E.clean(id, f).join() === f.join(), id + ': tapping every area finishes it');
      while (undo.length) E.undo(f, undo);
      ok(E.left(f) === n, id + ': undo goes all the way back to blank');
    }
    const pic = E.picture('fox'), f = E.blank('fox');
    ok(E.fill(f, 0, 3) && E.fill(f, 0, 3) === null && E.fill(f, -1, 3) === null, 'the same colour twice and a tap outside change nothing');
    ok(!!E.fill(f, 0, E.EMPTY) && E.left(f) === pic.areas.length, 'the eraser empties an area');
    ok(E.clean('fox', [99, 'x']).every((c) => c === E.EMPTY) && E.clean('fox', null).length === pic.areas.length, 'a damaged save is cleaned');

    // the keyboard cursor can reach every area with the arrows
    for (const id of E.IDS) {
      const P = E.poles(E.picture(id).areas), seen = new Set([0]), todo = [0];
      while (todo.length) { const i = todo.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = E.step(P, i, dx, dy); if (!seen.has(j)) { seen.add(j); todo.push(j); } } }
      ok(seen.size === P.length, id + ': arrows reach ' + seen.size + ' of ' + P.length + ' areas');
    }

    const html = read('www/games/colouring/index.html');
    const blocks = [...html.matchAll(/\n      (\w\w): \{\n([\s\S]*?)\n      \}/g)].filter((m) => /\btxt1:/.test(m[2]));
    const keys = (b) => (b.match(/\b[A-Za-z]\w*(?=: ')/g) || []).sort().join();
    ok(blocks.map((m) => m[1]).sort().join() === LOCALE_CODES.slice().sort().join(), 'strings in every language (' + blocks.length + ')');
    ok(blocks.length > 0 && blocks.every((m) => keys(m[2]) === keys(blocks[0][2])), 'every language has the same keys');
    ok(blocks.length > 0 && E.IDS.every((id) => keys(blocks[0][2]).split(',').includes('p_' + id)), 'every drawing has a name');

    const g = JSON.parse(read('www/games.json')).games.find((x) => x.id === 'colouring');
    ok(!!g && g.cat === 'puzzle' && g.daily === false && LOCALE_CODES.every((l) => g.name[l] && g.summary[l]), 'in the catalogue, named everywhere, not a daily game');
    // the awards must not name a number of pictures that stops being true when the book grows
    ok(!/id: 'clg-all',.*(twelve|دوازده)/.test(read('www/lib/awards.js')), '"the whole book" does not say twelve');
    const aw = ['clg-first', 'clg-six', 'clg-all', 'clg-rainbow'];
    const core = read('www/lib/chogan.js'), rows = read('www/lib/awards.js');
    ok(aw.every((a) => html.includes("'" + a + "'") && core.includes("id: '" + a + "'") && rows.includes("id: '" + a + "'")), 'four awards are unlocked, listed and named');
  }

  // The page's own script over a stand-in DOM and core, so what the player does can be done
  function boot(html, o) {
    o = o || {};
    const make = (attrs) => {
      const cls = new Set(), at = {}, on = {};
      let found = {}, inner = '', first = null;
      const n = {
        attrs: attrs || {}, on, kids: [], style: {}, disabled: false,
        classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), has: (c) => cls.has(c) },
        setAttribute: (k, v) => { at[k] = String(v); }, getAttribute: (k) => (k in at ? at[k] : null),
        appendChild: (c) => { n.kids.push(c); return c; },
        addEventListener: (t, fn) => { on[t] = fn; },
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
        querySelector: (q) => found[q] || (found[q] = make()),
        querySelectorAll: (q) => Object.values(found).filter((x) => x.classList.has(q.slice(1))),
        get firstChild() { return first || (first = make()); },
        get innerHTML() { return inner; }, set innerHTML(v) { inner = v; found = {}; first = null; n.kids = []; }
      };
      return n;
    };
    const t = { made: [], saved: {}, finished: null, pending: false, buttons: {}, awards: [], modals: [], timers: [], confetti: 0 };
    const win = make(), doc = make();
    doc.querySelector = () => null;
    let saveFn = null;
    const ctx = {
      store: { get: (k, d) => (k in t.saved ? t.saved[k] : d), set: (k, v) => { t.saved[k] = JSON.parse(JSON.stringify(v)); } },
      loadSave: () => null, button: (b) => { t.buttons[b.icon] = b.onClick; }, main: make(), mount: () => {}, tutorialIfNew: () => {},
      autosave: (fn) => { saveFn = fn; },
      // as the core does it: a save that says a round is on drops the waiting result and its bar
      save: () => { const s = saveFn(); if (s && (s.keep ? s.inProgress : s.inProgress !== false)) t.pending = false; },
      finish: (r) => { t.finished = r; t.pending = true; }
    };
    const C = {
      boot: () => {}, num: String, feedback: () => {}, haptic: () => {}, shareHead: () => '', icon: () => make(), undoKey: () => false, keyIs: () => false,
      audio: { sfx: () => {} }, achievements: { unlock: (a) => t.awards.push(a) },
      el: (tag, attrs, kids) => {
        const n = make(attrs);
        (kids || []).forEach((k) => n.appendChild(k));
        t.made.push(n);
        return n;
      },
      t: (k) => k,
      game: () => ctx,
      ui: { reduceMotion: () => !!o.reduce, modal: (m) => { t.modals.push(m); return { close: () => {} }; }, confetti: () => { t.confetti++; }, confirm: (c) => c.onOk(), segmented: () => make() }
    };
    const E = loadEngine('colouring', 'ColouringEngineFactory');
    const page = html.slice(html.indexOf('/* ==== ENGINE END ==== */'), html.lastIndexOf('</script>'));
    new Function('Chogan', 'self', 'window', 'document', 'setTimeout', 'clearTimeout', page)(C, { ColouringEngine: E }, win, doc, (fn) => t.timers.push(fn), (id) => { if (id) t.timers[id - 1] = null; });
    t.run = () => t.timers.splice(0).forEach((fn) => fn && fn());
    t.E = E; t.win = win;
    t.box = t.made.find((n) => n.attrs.class === 'clr-box');
    t.area = (i) => t.box.querySelector('path[data-i="' + i + '"]');
    t.tool = (key) => t.made.find((n) => n.attrs.class === 'ch-btn ch-btn--sm' && n.kids.some((k) => k.attrs.text === key));
    t.press = (key) => { const b = t.tool(key); if (b) b.attrs.onclick(); return !!b; };
    t.tap = (i) => t.box.on.click({ target: { getAttribute: () => String(i) } });
    t.left = () => t.E.left(t.saved.art.fills[t.saved.art.cur]);
    t.pick = (id) => {
      t.press('picsL');
      const grid = t.made.filter((n) => n.attrs.class === 'clr-grid').pop();
      grid.kids[t.E.IDS.indexOf(id)].attrs.onclick();
    };
    return t;
  }

  function testColouringPlay() {
    head('Colouring Book: playing it');
    const html = read('www/games/colouring/index.html');
    const E = loadEngine('colouring', 'ColouringEngineFactory');
    const n = E.picture('fox').areas.length;

    let t = boot(html);
    for (let i = 0; i < n; i++) t.tap(i);
    ok(!!t.finished && t.pending, 'filling every area records a finished picture');
    ok(!!t.finished && t.finished.title === 'g_fox', 'the result is titled after the picture (' + (t.finished && t.finished.title) + ')');
    t.pick('fox');
    ok(t.pending, 'choosing the picture already open keeps its result');
    t.pick('owl');
    ok(!t.pending, 'another picture drops the result still on its way, and its bar');

    t = boot(html, { reduce: true });
    t.press('hint');
    const lit = [...Array(n).keys()].filter((i) => t.area(i).classList.has('clr-still'));
    ok(lit.length === 1, 'with animations off Hint holds a still highlight (' + lit.length + ')');
    t.tap(lit.length ? lit[0] : 0);
    ok(lit.length === 1 && !t.area(lit[0]).classList.has('clr-still') && !t.area(lit[0]).classList.has('clr-pop'), 'filling it clears the highlight, and nothing bounces');

    t = boot(html);
    t.tap(0);
    ok(t.area(0).classList.has('clr-pop'), 'a filled area bounces');

    // a stroke across the ground of the fox picture: sky on the left, through the body
    t = boot(html);
    const ev = (x, y) => ({ isPrimary: true, button: 0, buttons: 1, pointerType: 'touch', clientX: x, clientY: y });
    const down = t.box.on.pointerdown, move = t.box.on.pointermove;
    if (down) { down(ev(5, 50)); move(ev(7, 51)); }
    ok(!!down && !t.saved.art.fills.fox.some((c) => c >= 0), 'a tap that wobbles is not yet a stroke');
    if (down) move(ev(95, 90));
    const pic = E.picture('fox'), path = new Set();
    for (let k = 0; k <= 200; k++) { const i = E.at(pic.areas, 5 + 90 * k / 200, 50 + 40 * k / 200); if (i >= 0) path.add(i); }
    const got = t.saved.art.fills.fox.map((c, i) => (c >= 0 ? i : -1)).filter((i) => i >= 0);
    ok(path.size >= 4 && [...path].filter((i) => got.includes(i)).length >= path.size - 1, 'one fast stroke fills what it crosses (' + got.length + ' of ' + path.size + ')');
    if (t.win.on.pointerup) t.win.on.pointerup();
    const after = t.left();
    if (down) move(ev(50, 10));
    ok(!!down && t.left() === after, 'nothing is filled once the finger is lifted');
    const before = t.left();
    t.press('undo');
    ok(!!down && t.left() === before + 1, 'undo takes a stroke back one area at a time');

    t = boot(html);
    t.tap(0);
    ok(t.press('surpriseL'), 'there is a Surprise button');
    const look = E.look ? E.look('fox') : [];
    const f = t.saved.art.fills.fox;
    ok(f.length === n && f[0] === 0 && f.slice(1).every((c, i) => c === look[i + 1]), 'Surprise fills the empty areas from the picture’s colours and leaves the rest');
    t.press('undo');
    ok(t.left() === n - 1 && t.saved.art.fills.fox[0] === 0, 'one undo takes the whole surprise back');
    ok(!!E.look && E.IDS.every((id) => { const l = E.look(id); return l.length === E.picture(id).areas.length && l.every((c) => c >= 0 && c < E.COLOURS.length) && new Set(l).size >= 4; }), 'every drawing has a colour for every area');

    // Surprise celebrates but earns nothing; the same picture by hand does
    t = boot(html);
    t.tap(0);
    t.press('surpriseL');
    t.run();
    const party = t.modals.filter((m) => m.title === 'g_fox');
    ok(!t.finished && !t.awards.length, 'a picture Surprise filled records no round: no coins, points or awards');
    ok(party.length === 1 && t.confetti === 1 && !t.saved.art.done.fox, 'it still gets confetti and its title, and does not count as finished');
    t.press('undo');
    for (let i = 1; i < n; i++) t.tap(i);
    ok(!!t.finished && t.awards.includes('clg-first'), 'after undoing the surprise, filling it by hand earns as usual');

    t = boot(html);
    t.press('surpriseL');
    if (t.buttons.refresh) t.buttons.refresh();
    t.run();
    ok(!t.modals.some((m) => m.title === 'g_fox'), 'clearing drops the celebration still on its way');
    for (let i = 0; i < n; i++) t.tap(i);
    ok(!!t.finished, 'a cleared picture coloured by hand earns as usual');

    // one surprised area left in place is enough
    t = boot(html);
    t.press('surpriseL');
    t.tap(0);
    t.press('undo');
    t.box.on.click({ target: { getAttribute: () => '1' } });
    t.press('eraseL');
    t.tap(2);
    t.press('eraseL');
    t.tap(2);
    ok(!t.finished && !t.awards.length, 'erasing and refilling one area of a surprise earns nothing');

    const ringDash = () => t.made.map((x) => x.innerHTML).some((h) => h.includes('clr-ring'));
    ok(ringDash(), 'a progress ring beside the number of areas left');
    ok(html.includes('E.IDS.length') && LOCALE_CODES.every((l) => { const m = html.match(new RegExp('\\n      ' + l + ': \\{\\n([\\s\\S]*?)\\n      \\}')); return m && E.IDS.every((id) => m[1].includes('g_' + id + ": '")); }), 'a result title for every drawing in every language');
  }

  return { testColouring, testColouringPlay };
};
