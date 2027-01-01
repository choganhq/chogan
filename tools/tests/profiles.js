'use strict';
// #2079: several people on one phone. Two things must never happen: someone who adds no
// second player notices a change or loses progress, and one player's page writes into
// another's. The real core runs on a fake localStorage, one boot per page load.
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;
  const CORE = path.join(ROOT, 'www/lib/chogan.js');
  const LIST = 'chogan~profiles';

  function disk(pre) {
    const ls = Object.assign({}, pre), has = (k) => Object.prototype.hasOwnProperty.call(ls, k);
    return {
      ls, full: false,
      getItem: (k) => (has(k) ? ls[k] : null),
      setItem(k, v) { if (this.full && k !== '__ch__') throw new Error('QuotaExceededError'); ls[k] = String(v); },
      removeItem: (k) => { delete ls[k]; }, key: (i) => Object.keys(ls)[i] || null,
      get length() { return Object.keys(ls).length; }
    };
  }
  // a page load: a second call on the same disk is a reload, or another tab
  function load(store, o) {
    const ev = {}, sess = {};
    let reloads = 0;
    const el = () => new Proxy(function () {}, { get: (t, p) => (p === 'length' ? 0 : el()), apply: () => el(), set: () => true });
    const win = {
      localStorage: store, sessionStorage: { getItem: (k) => (k in sess ? sess[k] : null), setItem: (k, v) => { sess[k] = String(v); }, removeItem: (k) => { delete sess[k]; } },
      document: el(), navigator: { language: 'en', languages: ['en'], userAgent: (o && o.ua) || '' },
      location: { search: '', hash: '', href: 'http://x/', pathname: '/', reload: () => { reloads++; } },
      addEventListener(t, f) { (ev[t] = ev[t] || []).push(f); }, removeEventListener() {},
      matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
      setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0,
      history: { replaceState() {}, pushState() {} }, getComputedStyle: () => ({ getPropertyValue: () => '' }),
      Date, Math, JSON, APP_VERSION: '1.2.3'
    };
    if (o && o.win) Object.assign(win, o.win);
    win.window = win; win.self = win; win.globalThis = win;
    vm.createContext(win);
    vm.runInContext(fs.readFileSync(CORE, 'utf8'), win, { filename: 'chogan.js' });
    return { C: win.Chogan, sess, reloads: () => reloads, fire: (t, e) => (ev[t] || []).forEach((f) => f(e || {})) };
  }
  const part = (ls, pre) => JSON.stringify(Object.keys(ls).filter((k) => k.indexOf(pre) === 0).sort().map((k) => [k, ls[k]]));
  const PLAYED = {
    'chogan.app.schema': '3', 'chogan.app.coins': '340', 'chogan.app.welcomeSeen': 'true', 'chogan.app.installNo': 'true',
    'chogan.app.profile': JSON.stringify({ name: 'Sara', country: 'IR', uid: 'abcd1234' }),
    'chogan.app.settings': JSON.stringify({ lang: 'de', theme: 'dark', pinned: ['chess'], hidden: ['snake'], mascot: 'owl' }),
    'chogan.app.achievements': JSON.stringify({ 'sd-first': 1700000000000 }),
    'chogan.sudoku.session': JSON.stringify({ inProgress: true, t: 77 }), 'chogan.sudoku.session.daily.2026-11-20': '{"t":5}',
    'other.app.key': 'not ours'
  };

  function testProfilesNobodyAdded() {
    head('Players: without a second one nothing changes (#2079)');
    const d = disk(PLAYED), before = Object.assign({}, d.ls), p = load(d), P = p.C.profiles;
    ok(!!P, 'the core has Chogan.profiles');
    if (!P) return;
    ok(P.available && P.current === 'main' && P.list().length === 1 && P.list()[0].name === 'Sara', 'the one player there is the person who already played');
    ok(Object.keys(before).every((k) => d.ls[k] === before[k]), 'loading the app leaves every saved key as it was');
    ok(!(LIST in d.ls) && !Object.keys(d.ls).some((k) => k.indexOf('chogan~') === 0), 'and writes no list of players');
    p.C.storage('sudoku').set('best', 9); p.C.coins.add(1);
    ok(d.ls['chogan.sudoku.best'] === '9' && d.ls['chogan.app.coins'] === '341', 'progress is still saved under the same names');
    for (const bad of ['{broken', '[]', 'null', '{"list":["main","../x","pABC"],"active":"../x"}', '{"active":"p123456"}', '{"list":"p123456","active":"p123456"}']) {
      const q = load(disk(Object.assign({}, PLAYED, { [LIST]: bad })));
      ok(q.C.profiles.current === 'main' && q.C.profiles.list().length === 1 && q.C.coins.get() === 340, 'a broken list falls back to the first player: ' + bad);
    }
    const blocked = disk({}); blocked.setItem = () => { throw new Error('SecurityError'); };
    const b = load(blocked).C.profiles;
    ok(!b.available && b.list().length === 0 && b.create('x') === '' && !b.use('main') && !b.remove('p123456'), 'with storage blocked players are off and nothing throws');
  }

  function testProfilesApart() {
    head('Players: each has their own progress (#2079)');
    const d = disk(PLAYED), a = load(d);
    if (!a.C.profiles) { ok(false, 'the core has Chogan.profiles'); return; }
    const mine = part(d.ls, 'chogan.');
    const id = a.C.profiles.create('  Ali  ');
    ok(/^p[a-z0-9]{6}$/.test(id), 'a second player is added (' + id + ')');
    ok(part(d.ls, 'chogan.') === mine, 'adding them changes no key of the first player');
    ok(a.C.profiles.current === 'main' && JSON.parse(d.ls[LIST]).active === 'main', 'and does not switch by itself');
    ok(a.C.profiles.use(id) && a.reloads() === 1, 'choosing them reloads the page');
    // the page on its way out still saves: into its own player
    a.C.storage('sudoku').set('session', { inProgress: true, t: 78 });
    ok(JSON.parse(d.ls['chogan.sudoku.session']).t === 78 && !(('chogan~' + id + '.sudoku.session') in d.ls), 'the leaving page\'s last save goes to its own player');

    const first = part(d.ls, 'chogan.');
    const b = load(d), C = b.C, own = 'chogan~' + id + '.';
    ok(C.profiles.current === id && C.state.profile.name === 'Ali', 'the next page belongs to Ali');
    ok(C.coins.get() === 0 && Object.keys(C.state.achievements || {}).length === 0, 'no coins and no awards to begin with');
    ok(C.state.settings.lang === 'de', 'the language of whoever added them is kept for the welcome screen');
    ok((C.state.settings.pinned || []).length === 0 && (C.state.settings.hidden || []).length === 0 && C.state.settings.theme !== 'dark', 'pins, hidden games and theme start fresh');
    ok(C.store.get('welcomeSeen', false) === false, 'they get the welcome screen');
    ok(!!C.state.profile.uid && C.state.profile.uid !== 'abcd1234', 'and their own player id');
    ok(C.storage('sudoku').get('session', null) === null && !C.storage('sudoku').any(), 'a game sees none of the first player\'s saves');
    ok(C.store.get('installNo', false) === true, 'the dismissed install bar counts for the whole browser');
    C.coins.add(25); C.storage('sudoku').set('session', { t: 1 }); C.storage('chess').set('prefs', { lvl: 2 });
    C.state.settings.theme = 'light'; C.state.settings.pinned = ['tetris']; C.store.set('settings', C.state.settings);
    ok(d.ls[own + 'app.coins'] === '25' && d.ls[own + 'sudoku.session'] === '{"t":1}', 'their progress is saved under their own names');
    ok(C.storage('sudoku').any(), 'and a game finds it again');
    const file = JSON.parse(C.backup.build(0));
    ok(Object.keys(file.keys).length > 0 && Object.keys(file.keys).every((k) => k.indexOf('chogan.') === 0) && file.keys['chogan.app.coins'] === '25' && !('chogan.sudoku.session.daily.2026-11-20' in file.keys),
      'an export holds their own progress only, in the usual names');
    ok(!/340|Sara/.test(JSON.stringify(file)), 'nothing of the first player is in it');
    C.storage('sudoku').wipe();
    ok(!Object.keys(d.ls).some((k) => k.indexOf(own + 'sudoku.') === 0), 'a game\'s reset clears theirs');
    const r = C.backup.parse(JSON.stringify(Object.assign({}, file, { keys: Object.assign({}, file.keys, { 'chogan.app.coins': '77' }) })));
    ok(r.ok && C.backup.restore(r.data).ok && d.ls[own + 'app.coins'] === '77', 'an import replaces their own progress');
    ok(part(d.ls, 'chogan.') === first, 'after all that the first player\'s keys are byte for byte the same');
    ok(d.ls['other.app.key'] === 'not ours', 'and another app\'s key too');

    const c = load(d);
    ok(c.C.profiles.use('main'), 'switching back');
    const e = load(d);
    ok(e.C.coins.get() === 340 && e.C.state.settings.theme === 'dark' && e.C.state.profile.name === 'Sara', 'brings the first player\'s coins, theme and name back');
    const back = JSON.parse(e.C.backup.build(0));
    ok(Object.keys(back.keys).length > 0 && !Object.keys(back.keys).some((k) => k.indexOf('chogan~') === 0), 'the first player\'s export has no one else in it');
    e.C.store.wipe(); e.C.storage('sudoku').wipe();
    ok(d.ls[own + 'app.coins'] === '77', 'erasing the first player leaves the second alone');
  }

  function testProfilesManage() {
    head('Players: rename, delete and limits (#2079)');
    const d = disk(PLAYED), a = load(d), P = a.C.profiles;
    if (!P) { ok(false, 'the core has Chogan.profiles'); return; }
    const id = P.create('Ali'), two = P.create('');
    ok(P.list().map((x) => x.name).join('|') === 'Sara|Ali|', 'the list reads each name from the player\'s own profile');
    ok(P.list()[0].mascot === 'owl' && P.list()[1].mascot === 'fox', 'and their mascot');
    ok(P.rename(id, ' Reza ') && P.list()[1].name === 'Reza' && load(d).C.profiles.list()[1].name === 'Reza', 'a rename is saved');
    ok(P.rename('main', 'Sahar') && a.C.state.profile.name === 'Sahar' && JSON.parse(d.ls['chogan.app.profile']).uid === 'abcd1234', 'renaming yourself keeps the rest of your profile');
    ok(!P.rename('pzzzzzz', 'x') && !P.use('pzzzzzz') && !P.remove('pzzzzzz'), 'an unknown player is refused');
    const first = part(d.ls, 'chogan.');
    ok(!P.remove('main') && part(d.ls, 'chogan.') === first, 'the first player cannot be deleted from the list');
    const other = part(d.ls, 'chogan~' + two + '.');
    ok(P.remove(id) && !Object.keys(d.ls).some((k) => k.indexOf('chogan~' + id) === 0), 'a deleted player leaves no key behind');
    ok(other !== '[]' && part(d.ls, 'chogan~' + two + '.') === other && part(d.ls, 'chogan.') === first && a.reloads() === 0, 'and the others lose nothing');
    ok(P.remove(two) && !(LIST in d.ls) && P.list().length === 1, 'with only the first player left the list is gone and the app is as before');

    let n = 1;
    while (n < 20 && P.create('n' + n)) n++;
    ok(n === P.max && P.list().length === P.max, 'there is room for ' + P.max + ' players');
    const f = disk(PLAYED), g = load(f), was = JSON.stringify(f.ls);
    f.full = true;
    ok(g.C.profiles.create('Ali') === '' && JSON.stringify(f.ls) === was, 'on a full storage nobody is added and nothing is left behind');
  }

  function testProfilesOldPages() {
    head('Players: a page left open from before a switch or a delete (#2079)');
    const d = disk(PLAYED), a = load(d);
    if (!a.C.profiles) { ok(false, 'the core has Chogan.profiles'); return; }
    const id = a.C.profiles.create('Ali'), own = 'chogan~' + id + '.';
    a.C.profiles.use(id);
    const ali = load(d), frozen = load(d);
    // back/forward cache: main's page comes back after the switch
    const n = a.reloads();
    a.fire('pageshow', { persisted: false });
    ok(a.reloads() === n, 'an ordinary page load does not reload itself');
    a.fire('pageshow', { persisted: true });
    ok(a.reloads() === n + 1, 'a page restored after a switch reloads');
    const keep = part(d.ls, own);
    a.C.coins.add(3);
    ok(part(d.ls, own) === keep && d.ls['chogan.app.coins'] === '343', 'and until then it can only write to its own player');
    ali.fire('pageshow', { persisted: true });
    ok(ali.reloads() === 0, 'the current player\'s own page is restored without a reload');
    // another tab switches
    d.ls[LIST] = JSON.stringify({ v: 1, list: ['main', id], active: 'main' });
    ali.fire('storage', { key: 'chogan.app.coins' });
    ok(ali.reloads() === 0, 'an ordinary save in another tab changes nothing');
    ali.fire('storage', { key: LIST });
    ok(ali.reloads() === 1, 'a switch in another tab reloads this one');
    // another tab deletes the player this page belongs to
    frozen.C.coins.add(5);
    ok(d.ls[own + 'app.coins'] === '5', 'a player\'s page saves while they exist');
    load(d).C.profiles.remove(id);
    frozen.C.coins.add(5); frozen.C.storage('sudoku').set('session', { t: 1 }); frozen.fire('pagehide', {});
    ok(!Object.keys(d.ls).some((k) => k.indexOf('chogan~') === 0), 'a page of a deleted player cannot bring their keys back');
    // deleting yourself
    const e = disk(PLAYED), m = load(e), me = m.C.profiles.create('Ali');
    m.C.profiles.use(me);
    const self = load(e);
    ok(self.C.profiles.remove(me) && self.reloads() === 1, 'deleting yourself reloads the page');
    self.C.coins.add(1); self.fire('pagehide', {});
    ok(!Object.keys(e.ls).some((k) => k.indexOf('chogan~') === 0) && load(e).C.coins.get() === 340, 'nothing is written on the way out and the first player is back');
    // an import by one player must not freeze the other's page
    const s = disk(PLAYED), s1 = load(s), sid = s1.C.profiles.create('Ali');
    s.ls['chogan~' + sid + '.app.restored'] = '123';
    s1.C.coins.add(1);
    ok(s.ls['chogan.app.coins'] === '341', 'another player\'s import does not stop this page saving');
  }

  // Found while checking the reset actions for #2079: the wipe removed the import mark first,
  // the page then took itself for a stale one and kept everything that was still to go
  function testProfilesEraseAfterImport() {
    head('Erase everything also works after an import (#2079)');
    const d = disk(Object.assign({ 'chogan.app.restored': '123' }, PLAYED));
    load(d).C.store.wipe();
    const left = Object.keys(d.ls).filter((k) => k.indexOf('chogan.app.') === 0);
    ok(left.length === 0, 'nothing of the app is left (' + left.join(' ') + ')');
    ok('chogan.sudoku.session' in d.ls && 'other.app.key' in d.ls, 'and only the app\'s own keys went');
  }

  function testProfilesCloud() {
    head('Players: Play Games keeps the first player only (#2079)');
    const seen = { ua: 'Mozilla/5.0 ChoganPlus', win: { Capacitor: { Plugins: { ChoganGames: new Proxy({}, { get: (t, p) => (p === 'then' ? undefined : () => Promise.resolve({})) }) } } } };
    const d = disk(PLAYED), a = load(d, seen);
    ok(!!a.C.cloud, 'in Chogan Plus the first player has the cloud copy');
    if (!a.C.profiles) { ok(false, 'the core has Chogan.profiles'); return; }
    a.C.profiles.use(a.C.profiles.create('Ali'));
    ok(load(d, seen).C.cloud === null, 'another player\'s page has none, so it cannot overwrite it');
  }

  function testProfilesEarlyAndPages() {
    head('Players: pages that read the settings without the core (#2079)');
    const js = fs.readFileSync(path.join(ROOT, 'www/lib/early.js'), 'utf8');
    const key = (list) => {
      const w = { localStorage: { getItem: (k) => (k === LIST ? list : null) }, document: { documentElement: { setAttribute() {}, style: {} } }, navigator: { language: 'en' } };
      w.window = w; w.self = w; w.globalThis = w;
      vm.createContext(w);
      try { vm.runInContext(js, w); } catch (e) { return 'threw ' + e.message; }
      return w.CHOGAN_SETTINGS_KEY;
    };
    ok(key(null) === 'chogan.app.settings', 'one player: the usual key (' + key(null) + ')');
    ok(key('{broken') === 'chogan.app.settings' && key('{"active":"p2abcde"}') === 'chogan.app.settings' && key('{"list":["main"],"active":"p2abcde"}') === 'chogan.app.settings', 'a broken list: the usual key');
    ok(key('{"list":["main","p2abcde"],"active":"main"}') === 'chogan.app.settings', 'the first player active: the usual key');
    ok(key('{"list":["main","p2abcde"],"active":"p2abcde"}') === 'chogan~p2abcde.app.settings', 'another player active: their own');
    // the same name the core writes
    const d = disk(PLAYED), a = load(d);
    if (a.C.profiles) {
      a.C.profiles.use(a.C.profiles.create('Ali'));
      ok(key(d.ls[LIST]) in d.ls, 'which is the key the core saves them under');
    } else ok(false, 'the core has Chogan.profiles');
    for (const f of ['privacy.html', 'privacy-plus.html']) {
      const html = fs.readFileSync(path.join(ROOT, 'www', f), 'utf8');
      const gets = html.match(/localStorage\.getItem\([^)]*\)/g) || [];
      ok(gets.length > 0 && gets.every((g) => /CHOGAN_SETTINGS_KEY/.test(g)) && html.indexOf('lib/early.js') < html.indexOf('localStorage'), f + ' follows the active player (' + gets.length + ' reads)');
    }
    const old = (fs.readFileSync(path.join(ROOT, 'www/old-webview.html'), 'utf8').match(/<script>([\s\S]*?)<\/script>/) || [])[1];
    const root = {}, data = { [LIST]: '{"list":["main","p2abcde"],"active":"p2abcde"}', 'chogan.app.settings': '{"lang":"de"}', 'chogan~p2abcde.app.settings': '{"lang":"pl"}' };
    vm.runInNewContext(old, {
      localStorage: { getItem: (k) => data[k] || null }, navigator: { language: 'en', userAgent: 'Chrome/72.0' }, sessionStorage: { getItem: () => null, setItem() {} },
      location: { replace() {} }, document: { documentElement: root, getElementById: () => ({}) }
    });
    ok(root.lang === 'pl', 'the old-WebView page speaks the active player\'s language (' + root.lang + ')');
    // a new direct use of localStorage would mix players up again
    const files = [], walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p); else if (/\.(js|html)$/.test(e.name)) files.push(p);
    });
    walk(path.join(ROOT, 'www'));
    const users = files.filter((f) => /\blocalStorage\s*(\.|\[)/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(path.join(ROOT, 'www'), f)).sort();
    ok(files.length > 100 && users.join(' ') === 'lib/chogan.js lib/early.js old-webview.html privacy-plus.html privacy.html', 'no other page or game touches localStorage (' + files.length + ' files: ' + users.join(' ') + ')');
  }

  function testProfilesTexts() {
    head('Players: every language has the texts (#2079)');
    const C = load(disk({})).C, seen = {};
    const keys = ['profWho', 'profTitle', 'profHint', 'profAdd', 'profSwitch', 'profNow', 'profRename', 'profDelete', 'profDelAsk', 'profDelWarn', 'profCloud', 'profFail'];
    ok(LOCALE_CODES.length > 1, 'there are languages to check');
    for (const c of LOCALE_CODES) {
      C.state.settings.lang = c;
      const t = keys.map((k) => C.t(k, { name: 'Ali' }));
      ok(t.every((x, i) => x && x !== keys[i]) && /Ali/.test(C.t('profDelAsk', { name: 'Ali' })), c + ': all ' + keys.length + ' texts, the question names the player');
      seen[C.t('profHint')] = 1;
    }
    ok(Object.keys(seen).length === LOCALE_CODES.length, 'no language falls back to another');
  }

  return { testProfilesNobodyAdded, testProfilesApart, testProfilesManage, testProfilesOldPages, testProfilesEraseAfterImport, testProfilesCloud, testProfilesEarlyAndPages, testProfilesTexts };
};
