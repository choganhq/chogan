'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, vm, ROOT, LOCALE_CODES } = T;
  // #1299: some hot-seat games let player 2 have a name and others did not, and the ones
  // that did each kept it in their own prefs (p2name), so a name typed in Reversi was blank
  // again in Checkers. The names of seats 2 to 4 now live once, in the app settings, behind
  // Chogan.players and Chogan.ui.renamePlayer; schema step 1 -> 2 moves the old ones there.
  const CORE = path.join(ROOT, 'www/lib/chogan.js');
  const GAMES = ['dots', 'mancala', 'reversi', 'backgammon', 'morris', 'gomoku', 'go', 'checkers'];

  function boot(pre) {
    const ls = Object.assign({}, pre);
    const store = {
      getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); },
      removeItem: (k) => { delete ls[k]; }, key: (i) => Object.keys(ls)[i] || null,
      get length() { return Object.keys(ls).length; }
    };
    const el = () => new Proxy(function () {}, {
      get: (t, p) => (p === 'length' ? 0 : el()), apply: () => el(), set: () => true
    });
    const win = {
      localStorage: store, document: el(), navigator: { language: 'en', languages: ['en'] },
      location: { search: '', hash: '', href: 'http://x/', pathname: '/' },
      addEventListener() {}, removeEventListener() {},
      matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
      setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0,
      history: { replaceState() {}, pushState() {} }, getComputedStyle: () => ({ getPropertyValue: () => '' }),
      Date, Math, JSON
    };
    win.window = win; win.self = win; win.globalThis = win;
    vm.createContext(win);
    vm.runInContext(fs.readFileSync(CORE, 'utf8'), win, { filename: 'chogan.js' });
    return { C: win.Chogan, ls };
  }
  const settingsOf = (ls) => { try { return JSON.parse(ls['chogan.app.settings']); } catch (e) { return null; } };

  function testPlayerNamesCore() {
    head('Player names: one setting for every game (#1299)');
    const { C, ls } = boot({});
    ok(!!C.players && typeof C.players.name === 'function' && typeof C.players.set === 'function', 'the core has Chogan.players');
    ok(!!C.ui && typeof C.ui.renamePlayer === 'function' && typeof C.ui.renamable === 'function', 'the core has Chogan.ui.renamePlayer and renamable');
    if (!C.players || !C.players.set) return ok(false, 'nothing more can be checked without Chogan.players');
    ok(C.players.name(2) === '', 'a fresh install has no name for seat 2');
    ok(C.players.set(2, '  Ali  ') === 'Ali' && C.players.name(2) === 'Ali', 'a set name is trimmed and read back');
    const st = settingsOf(ls);
    ok(st && st.playerNames && st.playerNames['2'] === 'Ali', 'it is stored once, in the app settings (' + JSON.stringify(st && st.playerNames) + ')');
    ok(st && st.lang === 'en' && st.theme === 'auto', 'saving a name keeps the other settings');
    C.players.set(4, 'x'.repeat(40));
    ok(C.players.name(4).length === 16, 'a name is cut to 16 characters');
    ok(C.players.set(1, 'Me') === '' && C.players.name(1) === '', 'seat 1 is the profile name, not this setting');
    ok(C.players.set(5, 'Five') === '' && C.players.name(5) === '', 'there is no seat 5');
    C.players.set(4, '   ');
    ok(C.players.name(4) === '' && !('4' in settingsOf(ls).playerNames), 'an empty name clears the seat');
    // another game page opened afterwards reads the same name
    const other = boot(ls);
    ok(other.C.players.name(2) === 'Ali', 'the next page (another game) reads the same name');
    // another page changed the settings meanwhile: a rename must not undo that
    const a = boot({}), b = boot(a.ls);
    void b;
    const s2 = settingsOf(a.ls) || {};
    s2.theme = 'dark';
    a.ls['chogan.app.settings'] = JSON.stringify(s2);
    a.C.players.set(3, 'Reza');
    ok(settingsOf(a.ls).theme === 'dark' && settingsOf(a.ls).playerNames['3'] === 'Reza', 'a rename keeps a setting another page wrote meanwhile');
    // a crafted file cannot put a non-string name in front of the games
    const bad = boot({ 'chogan.app.schema': '2', 'chogan.app.settings': JSON.stringify({ playerNames: { 2: { x: 1 }, 3: 'Ok', toString: 'z' } }) });
    ok(bad.C.players.name(2) === '' && bad.C.players.name(3) === 'Ok', 'a name of the wrong type is dropped, a good one kept');
    const bad2 = boot({ 'chogan.app.schema': '2', 'chogan.app.settings': JSON.stringify({ playerNames: ['a', 'b', 'c'] }) });
    ok(bad2.C.players.name(2) === '', 'a list in place of the names is ignored');
  }

  function testPlayerNamesMigration() {
    head('Player names: old per-game names are moved, not lost (#1299)');
    const prefs = (o) => JSON.stringify(Object.assign({ mode: '2p', level: 'medium' }, o));
    // shape 1, as every release up to now wrote it: names in each game's prefs
    const old = {
      'chogan.app.schema': '1',
      'chogan.app.settings': JSON.stringify({ lang: 'fa', theme: 'dark', pinned: ['go'] }),
      'chogan.app.recent': JSON.stringify(['chess', 'checkers', 'reversi', 'dots']),
      'chogan.reversi.prefs': prefs({ p2name: 'Sara' }),
      'chogan.checkers.prefs': prefs({ p2name: 'Nima' }),
      'chogan.dots.prefs': prefs({ p2name: 'Old', p3name: 'Reza', p4name: ' Mina ' }),
      'chogan.go.prefs': '{not json'
    };
    const { C, ls } = boot(old);
    ok(C.schema.version >= 2 && C.schema.result.status === 'migrated', 'a shape-1 save is migrated (' + JSON.stringify(C.schema.result) + ')');
    ok(C.players.name(2) === 'Nima', 'seat 2 takes the name from the game played most recently (Checkers), got ' + JSON.stringify(C.players.name(2)));
    ok(C.players.name(3) === 'Reza' && C.players.name(4) === 'Mina', 'Dots and Boxes seats 3 and 4 are kept (' + C.players.name(3) + ', ' + C.players.name(4) + ')');
    ok(C.state.settings.lang === 'fa' && C.state.settings.theme === 'dark' && C.pins.has('go'), 'the other settings survive the migration');
    ok(ls['chogan.reversi.prefs'] === old['chogan.reversi.prefs'] && ls['chogan.go.prefs'] === '{not json', 'the old fields are left in place, an unreadable one untouched');
    // never played any of them recently: the catalogue order decides, and no settings key yet
    const fresh = boot({ 'chogan.app.schema': '1', 'chogan.mancala.prefs': prefs({ p2name: 'Ali' }), 'chogan.morris.prefs': prefs({ p2name: 'Zed' }) });
    ok(fresh.C.players.name(2) === 'Ali', 'with no recent list, the first game in the list wins (' + fresh.C.players.name(2) + ')');
    ok(fresh.C.state.settings.lang === 'en' && fresh.C.state.settings.theme === 'auto', 'a settings key made only for the names still gives the defaults');
    // a save from before any schema stamp (shape 0) goes through the same step
    const zero = Object.assign({}, old); delete zero['chogan.app.schema'];
    ok(boot(zero).C.players.name(3) === 'Reza', 'a shape-0 save gets its names too');
    // nothing to move: the settings are not rewritten
    const none = { 'chogan.app.schema': '1', 'chogan.app.settings': '{"lang":"de"}', 'chogan.gomoku.prefs': prefs({ p2name: '' }) };
    const nb = boot(none);
    ok(nb.ls['chogan.app.settings'] === '{"lang":"de"}', 'with no old names the settings stay byte for byte');
    // a name already in the new setting wins over an old copy
    const both = boot({ 'chogan.app.schema': '1', 'chogan.app.settings': JSON.stringify({ playerNames: { 2: 'New' } }), 'chogan.reversi.prefs': prefs({ p2name: 'Old' }) });
    ok(both.C.players.name(2) === 'New', 'a name already in the setting is not replaced');

    // export and import: an old export (shape 1) imports with its names moved
    const B = boot({}).C.backup;
    ok(!!B && typeof B.build === 'function' && typeof B.parse === 'function' && typeof B.restore === 'function', 'the core exposes the backup functions');
    if (!B || !B.build) return;
    const oldFile = JSON.stringify({ app: 'chogan', kind: 'progress', format: 1, schema: 1, version: '1.1.0', exported: '2026-11-28T00:00:00.000Z',
      keys: { 'chogan.app.coins': '5', 'chogan.reversi.prefs': prefs({ p2name: 'Sara' }) } });
    const parsed = B.parse(oldFile);
    ok(parsed.ok, 'an export written by the last release (schema 1) is accepted');
    const mem = {};
    const io = { keys: () => Object.keys(mem), get: (k) => (k in mem ? mem[k] : null), set: (k, v) => { mem[k] = String(v); }, del: (k) => { delete mem[k]; } };
    const r = parsed.ok ? B.restore(parsed.data, io) : { ok: false };
    const ms = (() => { try { return JSON.parse(mem['chogan.app.settings']); } catch (e) { return null; } })();
    ok(r.ok && ms && ms.playerNames && ms.playerNames['2'] === 'Sara', 'importing it moves Reversi\'s player 2 into the shared setting (' + JSON.stringify(ms) + ')');
    // and a new export carries the names
    const src = boot({});
    src.C.players.set(2, 'Lea');
    const file = src.C.backup.build();
    const back = B.parse(file);
    ok(back.ok && JSON.parse(back.data.keys['chogan.app.settings']).playerNames['2'] === 'Lea' && back.data.schema === src.C.schema.version, 'a new export carries the names, stamped with the new shape');
  }

  function testPlayerNamesGames() {
    head('Player names: the hot-seat games use the core\'s names (#1299)');
    const core = fs.readFileSync(CORE, 'utf8');
    for (const k of ['pnSeat', 'pnRename', 'pnShared']) {
      const n = (core.match(new RegExp('\\b' + k + ": '[^']+'", 'g')) || []).length;
      ok(n === LOCALE_CODES.length, 'the core string "' + k + '" is in every language (' + n + ' of ' + LOCALE_CODES.length + ')');
    }
    const ns = (core.match(/\bpn(?:Seat|Rename): '[^']*\{n\}[^']*'/g) || []).length;
    ok(ns === 2 * LOCALE_CODES.length, 'both seat strings carry {n} in every language (' + ns + ')');
    ok(GAMES.length === 8, 'the round-one list has eight games');
    for (const g of GAMES) {
      const html = fs.readFileSync(path.join(ROOT, 'www/games', g, 'index.html'), 'utf8');
      ok(!/p[234]name/.test(html), g + ': keeps no player name of its own (p2name)');
      ok(/C\.players\.name\(/.test(html), g + ': reads the name from C.players');
      ok(/C\.ui\.renamePlayer\(/.test(html), g + ': renames through C.ui.renamePlayer');
      // the old per-game dialog built its own text box
      ok(!/el\('input', \{\s*type: 'text', value: prefs/.test(html), g + ': builds no rename box of its own');
      ok(!/renameP2: '/.test(html), g + ': carries no rename title string of its own');
    }
  }
  return { testPlayerNamesCore, testPlayerNamesMigration, testPlayerNamesGames };
};
