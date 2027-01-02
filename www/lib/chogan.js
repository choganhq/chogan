/* ===========================================================================
   چوگان — هسته‌ی مشترک اپ
   جاوااسکریپت خام، بدون وابستگی، بدون مرحله‌ی بیلد.
   هر چیزی که بین بازی‌ها مشترک است فقط اینجا زندگی می‌کند.
   =========================================================================== */
(function (global) {
  'use strict';

  var Chogan = {};
  var NS = 'chogan';
  var APP = 'app';

  /* #1525: under Samsung DeX the Android app drew every canvas with too few pixels (it looked
     smaller and blurrier than Chrome in the same window). Games read devicePixelRatio to size
     their canvas backing, so on Android a ratio below 2 is reported as 2: a little more fill
     work on a 1x screen, never a blurry board. Real ratios of 2 or more are left alone. */
  function raiseDensity(win, ua, min) {
    try {
      var real = win.devicePixelRatio;
      if (!/Android/.test(ua || '') || !(real > 0) || real >= min) return false;
      Object.defineProperty(win, 'devicePixelRatio', { configurable: true, get: function () { return min; } });
      return true;
    } catch (e) { return false; }
  }
  raiseDensity(global, global.navigator && global.navigator.userAgent, 2);

  /* ======================================================= ابزار کوچک */

  function el(tag, props, kids) {
    var n = document.createElement(tag);
    if (props) {
      for (var k in props) {
        if (!Object.prototype.hasOwnProperty.call(props, k)) continue;
        var v = props[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k === 'html') n.innerHTML = v;
        else if (k === 'text') n.textContent = v;
        else if (k === 'style' && typeof v === 'object') { for (var s in v) n.style.setProperty(s, v[s]); }
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') n.addEventListener(k.slice(2), v);
        else if (k === 'dataset') { for (var d in v) n.dataset[d] = v[d]; }
        else n.setAttribute(k, v === true ? '' : v);
      }
    }
    if (kids !== null && kids !== undefined) {
      var list = Array.isArray(kids) ? kids : [kids];
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c === null || c === undefined || c === false) continue;
        n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      }
    }
    return n;
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  Chogan.el = el;
  Chogan.$ = $;
  Chogan.$$ = $$;
  Chogan.clamp = clamp;

  /* ============================================ تصادف قطعی و بذر روز */

  // درهم‌سازی رشته به عدد ۳۲ بیتی. برای ساختن بذر از متن.
  function hash32(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  // mulberry32 — کوچک، سریع، قطعی. برای پازل روزانه و نقشه‌ها.
  function rng(seed) {
    var a = (typeof seed === 'string' ? hash32(seed) : (seed >>> 0)) || 1;
    var f = function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.int = function (n) { return Math.floor(f() * n); };
    f.range = function (a2, b2) { return a2 + Math.floor(f() * (b2 - a2 + 1)); };
    f.pick = function (arr) { return arr[Math.floor(f() * arr.length)]; };
    f.shuffle = function (arr) {
      var out = arr.slice();
      for (var i = out.length - 1; i > 0; i--) {
        var j = Math.floor(f() * (i + 1));
        var t2 = out[i]; out[i] = out[j]; out[j] = t2;
      }
      return out;
    };
    return f;
  }
  Chogan.hash32 = hash32;
  Chogan.rng = rng;

  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function keyToDate(k) {
    var p = k.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  Chogan.dateKey = dateKey;
  Chogan.keyToDate = keyToDate;

  // بذر قطعی چالش روزانه. برای همه‌ی کاربران در یک روز یکسان است.
  Chogan.daily = function (gameId, date) {
    var key = typeof date === 'string' ? date : dateKey(date);
    var seed = hash32('chogan|' + gameId + '|' + key);
    return { date: key, gameId: gameId, seed: seed, rng: rng(seed) };
  };

  // Weather of a daily road (#1704): sun, rain, snow or night, worked out from the date alone,
  // so every player gets the same one and the scores stay comparable. It starts on
  // WEATHER_FROM: a day before it keeps its sunny road, because a score already saved for
  // that day was driven in the sun and a replay must not be a different road. A Saturday, the
  // day a league season starts, so no season mixes sunny and weather days.
  var WEATHER_FROM = '2026-12-26';
  Chogan.WEATHER_FROM = WEATHER_FROM;
  Chogan.dailyWeather = function (gameId, date) {
    var key = typeof date === 'string' ? date : dateKey(date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key < WEATHER_FROM) return 'sun';
    var r = rng(hash32('chogan|weather|' + gameId + '|' + key))();
    return r < 0.4 ? 'sun' : r < 0.6 ? 'rain' : r < 0.75 ? 'snow' : 'night';
  };

  /* ================================================== ذخیره‌سازی محلی */

  var memFallback = {};
  var lsOk = (function () {
    try {
      var k = '__ch__';
      global.localStorage.setItem(k, '1');
      global.localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  })();

  // Several people on one phone (#2079). Everything above this block keeps asking for
  // chogan.<id>.<key>; only the name on disk depends on who is playing. The first player's
  // names on disk are those same names, so nobody's existing progress moves. Another
  // player's start with «chogan~<player>.», which every chogan.* scan (export, cloud copy,
  // migrations, an older version of the app) passes over. A page belongs to the player it
  // was loaded for until it reloads, so a late autosave can only reach its own player.
  var PROFILES_KEY = NS + '~profiles';
  var MAIN = 'main';
  var PROFILE_RE = /^p[a-z0-9]{6}$/;
  var PROFILE_MAX = 8;
  // about this browser: dismissing the install bar counts for everyone on it
  var INSTALL_NO = NS + '.' + APP + '.installNo';
  function readProfiles() {
    var j = null, list = [MAIN];
    try { j = JSON.parse(global.localStorage.getItem(PROFILES_KEY)); } catch (e) { j = null; }
    var src = j && Array.isArray(j.list) ? j.list : [];
    for (var i = 0; i < src.length; i++) {
      if (typeof src[i] === 'string' && PROFILE_RE.test(src[i]) && list.indexOf(src[i]) < 0) list.push(src[i]);
    }
    return { list: list, active: j && list.indexOf(j.active) >= 0 ? j.active : MAIN };
  }
  var PROFILE = lsOk ? readProfiles().active : MAIN;
  function diskKey(profile, k) {
    return profile === MAIN || k === INSTALL_NO || k.indexOf(NS + '.') !== 0 ? k : NS + '~' + profile + k.slice(NS.length);
  }
  // the one way to this player's localStorage; nothing else in the app touches it
  var ls = {
    getItem: function (k) { return global.localStorage.getItem(diskKey(PROFILE, k)); },
    setItem: function (k, v) { global.localStorage.setItem(diskKey(PROFILE, k), v); },
    removeItem: function (k) { global.localStorage.removeItem(diskKey(PROFILE, k)); },
    keys: function () {
      var out = [], own = NS + '~' + PROFILE + '.';
      for (var i = 0; i < global.localStorage.length; i++) {
        var k = global.localStorage.key(i);
        if (!k) continue;
        if (k.indexOf(NS + '~') === 0) { if (k.indexOf(own) === 0) out.push(NS + '.' + k.slice(own.length)); }
        else if (PROFILE === MAIN || k === INSTALL_NO || k.indexOf(NS + '.') !== 0) out.push(k);
      }
      return out;
    }
  };

  // While «who is playing?» waits for an answer (#2079) the page behind it already runs for
  // whoever played last: bots took their turns and Sudoku saved a fresh board into that
  // player's progress. What the page saves meanwhile is kept here, read back from here, and
  // reaches the disk only if the same player is chosen. null: nothing is being held.
  var held = null;
  function isHeld(k) { return !!held && Object.prototype.hasOwnProperty.call(held, k); }
  function holdSaves() { if (lsOk && !held) held = {}; }
  function releaseSaves() {
    var h = held;
    held = null;
    for (var k in h) { if (h[k] === null) rawDel(k); else rawSet(k, h[k]); }
  }

  function lsKeys() {
    var out;
    try { out = lsOk ? ls.keys() : []; } catch (e) { out = []; /* بی‌خیال */ }
    if (!held) return out;
    out = out.filter(function (k) { return !isHeld(k); });
    for (var h in held) if (held[h] !== null) out.push(h);
    return out;
  }
  // Read before anything below writes a setting: a cloud restore in Chogan Plus (#702) is
  // only for an install that started with no progress at all.
  var FRESH = lsKeys().every(function (k) { return !k || k.indexOf(NS + '.') !== 0; });

  function rawGet(key) {
    if (isHeld(key)) return held[key];
    try { return lsOk ? ls.getItem(key) : (memFallback[key] || null); }
    catch (e) { return memFallback[key] || null; }
  }
  // An import of a progress file (#1211) replaces every chogan.* key, but a tab or game
  // page opened before it still holds the old state in memory, and its next stats.record,
  // league point or pause autosave wrote that over the imported data (review of #1226).
  // The import stamps RESTORE_MARK last; a page that sees the stamp change under it stops
  // writing for good and reloads. RESTORE_UNDO is the journal of a running import: the
  // keys from before, removed once every new key is written, so a page killed half way
  // is put back at the next start instead of keeping half of each profile.
  var RESTORE_MARK = NS + '.' + APP + '.restored';
  var RESTORE_UNDO = NS + '.' + APP + '.restoreUndo';
  // keys about this browser, not the player; never exported, never replaced by an import
  var DEVICE_KEYS = [INSTALL_NO, RESTORE_MARK, RESTORE_UNDO];
  function deviceKey(k) { return DEVICE_KEYS.indexOf(k) >= 0; }
  var frozen = false;

  function restoreUndo() {
    if (!lsOk) return 'none';
    var raw, j = null;
    try { raw = ls.getItem(RESTORE_UNDO); } catch (e) { return 'none'; }
    if (raw === null) return 'none';
    try { j = JSON.parse(raw); } catch (e) { j = null; }
    try {
      if (j && j.keys && typeof j.keys === 'object') {
        var now = ls.keys();
        for (var a = 0; a < now.length; a++) {
          if (now[a] && now[a].indexOf(NS + '.') === 0 && !deviceKey(now[a])) ls.removeItem(now[a]);
        }
        for (var k in j.keys) {
          if (k.indexOf(NS + '.') === 0 && !deviceKey(k) && typeof j.keys[k] === 'string') ls.setItem(k, j.keys[k]);
        }
      }
      ls.removeItem(RESTORE_UNDO);
      return j ? 'undone' : 'dropped';
    } catch (e) { return 'failed'; /* the journal stays, so the next start tries again */ }
  }
  var restoreRecovery = restoreUndo();
  var seenMark = (function () { try { return lsOk ? ls.getItem(RESTORE_MARK) : null; } catch (e) { return null; } })();
  // true once another page imported a file after this one loaded; reading the stamp on
  // every write covers the moment before the storage event arrives
  function restoredElsewhere() {
    if (frozen) return true;
    if (!lsOk) return false;
    var m;
    try { m = ls.getItem(RESTORE_MARK); } catch (e) { return false; }
    if (m !== seenMark || profileGone()) frozen = true;
    return frozen;
  }
  // A player deleted in another tab: a page still open for them would write their progress
  // back under a name nobody can reach any more (#2079). Parsed only when the list changed.
  var seenProfiles = null;
  function profileGone() {
    if (PROFILE === MAIN) return false;
    var raw = global.localStorage.getItem(PROFILES_KEY);
    if (raw !== null && raw === seenProfiles) return false;
    seenProfiles = raw;
    return readProfiles().list.indexOf(PROFILE) < 0;
  }
  // someone else was chosen since this page loaded; its own saves still go to its own player
  function switchedElsewhere() { return lsOk && readProfiles().active !== PROFILE; }
  function stale() { return restoredElsewhere() || switchedElsewhere(); }

  function rawSet(key, val) {
    if (restoredElsewhere()) return;
    memFallback[key] = val;
    if (held) { held[key] = String(val); return; }
    try { if (lsOk) ls.setItem(key, val); } catch (e) { /* پر یا خصوصی */ }
  }
  function rawDel(key) {
    if (restoredElsewhere()) return;
    delete memFallback[key];
    if (held) { held[key] = null; return; }
    try { if (lsOk) ls.removeItem(key); } catch (e) { /* بی‌خیال */ }
  }
  if (global.addEventListener) {
    global.addEventListener('storage', function (e) {
      if (!e) return;
      if (e.key === diskKey(PROFILE, RESTORE_MARK) && restoredElsewhere()) global.location.reload();
      if (e.key === PROFILES_KEY && stale()) { asked(); global.location.reload(); }
    });
  }

  // هر بازی فقط از راه این پوشش به ذخیره‌سازی دست می‌زند.
  // پیشوند اجباری است تا بازی‌ها داده‌ی هم را خراب نکنند.
  // localStorage.clear در کل اپ ممنوع است چون ذخیره‌ی همه را می‌سوزاند.
  Chogan.storage = function (id) {
    var pre = NS + '.' + id + '.';
    return {
      id: id,
      prefix: pre,
      get: function (key, def) {
        var raw = rawGet(pre + key);
        if (raw === null) return def === undefined ? null : def;
        try { return JSON.parse(raw); } catch (e) { return def === undefined ? null : def; }
      },
      set: function (key, val) {
        try { rawSet(pre + key, JSON.stringify(val)); } catch (e) { /* حلقه یا حجم */ }
        return val;
      },
      remove: function (key) { rawDel(pre + key); },
      has: function (key) { return rawGet(pre + key) !== null; },
      // whether this game has stored anything at all on this device (#1248)
      any: function () {
        if (lsKeys().some(function (k) { return k.indexOf(pre) === 0; })) return true;
        for (var m in memFallback) if (m.indexOf(pre) === 0) return true;
        return false;
      },
      // پاک کردن کامل داده‌ی همین بازی. فقط از تنظیمات صدا زده می‌شود.
      wipe: function () {
        var keys = lsKeys().filter(function (k) { return k.indexOf(pre) === 0; });
        for (var m in memFallback) if (m.indexOf(pre) === 0) keys.push(m);
        // the import mark goes last: without it this page counts as stale and may write no
        // more, so «Erase everything» after an import used to stop there and keep the rest
        keys.sort(function (a, b) { return (a === RESTORE_MARK) - (b === RESTORE_MARK); });
        for (var j = 0; j < keys.length; j++) rawDel(keys[j]);
      }
    };
  };

  var appStore = Chogan.storage(APP);
  Chogan.store = appStore;

  /* ============================================ نسخه‌ی قالب ذخیره‌سازی */

  // 1.0.0 promises that an update never loses a player's progress, and the saved shapes
  // are plain JSON with nothing to say which release wrote them. SCHEMA numbers the shape
  // of everything under `chogan.`. Shape 0 is every release up to 0.35.0 (no key at all);
  // shape 1 is the same data with the number stamped. A change that renames or reshapes a
  // key adds MIGRATIONS[n], which turns shape n into n+1 and must tolerate data it does
  // not recognise, never rename a key without it, and never delete what it cannot convert.
  // A save from a newer app than this one (a downgrade, an older F-Droid build) is left
  // alone and not stamped over.
  var SCHEMA = 3;
  var SCHEMA_KEY = NS + '.' + APP + '.schema';
  var MIGRATIONS = [];
  // 1 -> 2 (#1299): the names of players 2 to 4 on one phone lived in each game's own
  // prefs (p2name, plus p3name and p4name in Dots and Boxes since #1144), so a name typed
  // in Reversi was blank again in Checkers. They move to one app setting,
  // settings.playerNames = { "2": "...", "3": ..., "4": ... }. When games disagree, the game
  // played most recently wins. The old fields stay where they are: nothing reads them any
  // more, and an older app (a downgrade) still finds its own.
  var NAME_GAMES = ['dots', 'mancala', 'reversi', 'backgammon', 'morris', 'gomoku', 'go', 'checkers', 'corridor'];
  var NAME_MAX = 16;
  function cleanPlayerName(v) { return typeof v === 'string' ? v.trim().slice(0, NAME_MAX) : ''; }
  MIGRATIONS[1] = function (io) {
    function json(k) { var r = io.get(k); if (r == null) return null; try { return JSON.parse(r); } catch (e) { return null; } }
    function plain(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
    var recent = json(NS + '.' + APP + '.recent');
    var order = (Array.isArray(recent) ? recent : []).filter(function (id) { return NAME_GAMES.indexOf(id) >= 0; });
    NAME_GAMES.forEach(function (id) { if (order.indexOf(id) < 0) order.push(id); });
    var found = {}, any = false;
    order.forEach(function (id) {
      var prefs = json(NS + '.' + id + '.prefs');
      if (!plain(prefs)) return;
      for (var seat = 2; seat <= 4; seat++) {
        var n = cleanPlayerName(prefs['p' + seat + 'name']);
        if (n && !found[seat]) { found[seat] = n; any = true; }
      }
    });
    if (!any) return;
    var sk = NS + '.' + APP + '.settings', settings = json(sk);
    if (!plain(settings)) {
      // settings that are there but unreadable are left alone rather than replaced
      if (io.get(sk) != null) return;
      settings = {};
    }
    var names = plain(settings.playerNames) ? settings.playerNames : {};
    for (var s in found) if (!cleanPlayerName(names[s])) names[s] = found[s];
    settings.playerNames = names;
    io.set(sk, JSON.stringify(settings));
  };
  // 2 -> 3 (#1916): Gem Flow became a mode of Gem Rows and its id left the catalogue, so a
  // Gem Flow player would lose their best score, runs, unfinished run and stats. They move
  // into Gem Rows: progress.runs and progress.flow (the best run), the run in progress as a
  // Gem Rows save marked flow:1, the shared stats, and every place the app lists game ids
  // (pins, hidden games, recent, the day's featured game). Awards keep their own ids (gfl-*)
  // and coins and the league were never per game, so nothing is lost there. What Gem Rows
  // already holds wins over Gem Flow's copy; Gem Flow's keys stay for a downgrade.
  MIGRATIONS[2] = function (io) {
    function json(k) { var r = io.get(k); if (r == null) return null; try { return JSON.parse(r); } catch (e) { return null; } }
    function plain(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
    function count(v) { return typeof v === 'number' && v >= 0 && v <= 1e12 ? v : 0; }
    var FROM = 'gemflow', TO = 'gemrows', A = NS + '.' + APP + '.';
    function mapIds(list) {
      var out = [];
      list.forEach(function (id) { id = id === FROM ? TO : id; if (out.indexOf(id) < 0) out.push(id); });
      return out;
    }
    // 1. progress: runs and best score of Gem Flow, kept beside the levels of Gem Rows
    var fp = json(NS + '.' + FROM + '.progress');
    if (plain(fp) && (count(fp.runs) || count(fp.best))) {
      var tk = NS + '.' + TO + '.progress', tp = json(tk);
      if (plain(tp) || io.get(tk) == null) {
        var fresh = !plain(tp);
        if (fresh) tp = {};
        tp.runs = Math.max(count(tp.runs), count(fp.runs));
        tp.flow = Math.max(count(tp.flow), count(fp.best));
        // someone who only ever played Gem Flow opens on Gem Flow
        if (fresh) tp.mode = 'flow';
        io.set(tk, JSON.stringify(tp));
      }
    }
    // 2. an unfinished run (also a daily slot), and the tutorial already seen
    var pre = NS + '.' + FROM + '.';
    io.keys().filter(function (k) { return typeof k === 'string' && k.indexOf(pre) === 0; }).forEach(function (k) {
      var rest = k.slice((NS + '.' + FROM + '.').length), to = NS + '.' + TO + '.' + rest;
      if (rest !== 'session' && rest.indexOf('session.') !== 0 && rest !== 'tutSeen') return;
      if (io.get(to) != null) return;
      if (rest === 'tutSeen') { io.set(to, io.get(k)); return; }
      var save = json(k);
      if (!plain(save) || !plain(save.s)) return;
      save.flow = 1;
      io.set(to, JSON.stringify(save));
    });
    // 3. pinned and hidden games, recent games, the day's featured game
    var gk = A + 'settings', settings = json(gk);
    if (plain(settings)) {
      var changed = false;
      ['pinned', 'hidden'].forEach(function (n) {
        if (Array.isArray(settings[n]) && settings[n].indexOf(FROM) >= 0) { settings[n] = mapIds(settings[n]); changed = true; }
      });
      if (changed) io.set(gk, JSON.stringify(settings));
    }
    var recent = json(A + 'recent');
    if (Array.isArray(recent) && recent.indexOf(FROM) >= 0) io.set(A + 'recent', JSON.stringify(mapIds(recent)));
    var pick = json(A + 'dailyPick');
    if (plain(pick) && pick.id === FROM) { pick.id = TO; io.set(A + 'dailyPick', JSON.stringify(pick)); }
    // 4. shared stats: plays and time add up, the best run moves to best.flow. Last, because
    // it is the one write that would count twice if the step ran again after a failure.
    var sk = A + 'stats', st = json(sk), touched = false;
    if (plain(st)) {
      if (plain(st.byGame) && plain(st.byGame[FROM])) {
        var f = st.byGame[FROM], t = plain(st.byGame[TO]) ? st.byGame[TO] : { plays: 0, wins: 0, timeMs: 0, best: {} };
        ['plays', 'wins', 'timeMs'].forEach(function (n) { t[n] = count(t[n]) + count(f[n]); });
        if (!plain(t.best)) t.best = {};
        if (plain(f.best) && count(f.best.score) && !(count(t.best.flow) >= count(f.best.score))) t.best.flow = count(f.best.score);
        st.byGame[TO] = t;
        touched = true;
      }
      if (plain(st.daily)) Object.keys(st.daily).forEach(function (d) {
        var day = st.daily[d];
        if (plain(day) && day[FROM] && !day[TO]) { day[TO] = day[FROM]; touched = true; }
      });
      if (plain(st.days)) Object.keys(st.days).forEach(function (d) {
        var day = st.days[d];
        if (plain(day) && Array.isArray(day.g) && day.g.indexOf(FROM) >= 0) { day.g = mapIds(day.g); touched = true; }
      });
      if (touched) io.set(sk, JSON.stringify(st));
    }
  };
  function migrateSaves(io, target, steps) {
    var cur = parseInt(io.get(SCHEMA_KEY), 10);
    if (!(cur >= 0)) cur = 0;
    if (cur > target) return { from: cur, to: cur, status: 'newer' };
    var from = cur;
    while (cur < target) {
      // a step that throws stops here and the stamp stays, so the next launch retries it
      // on data that earlier steps already converted
      try { if (steps[cur]) steps[cur](io); } catch (e) { return { from: from, to: cur, status: 'failed' }; }
      cur++;
      io.set(SCHEMA_KEY, String(cur));
    }
    return { from: from, to: cur, status: cur === from ? 'current' : 'migrated' };
  }
  var schemaResult = migrateSaves({
    get: rawGet, set: rawSet, del: rawDel, keys: lsKeys
  }, SCHEMA, MIGRATIONS);
  Chogan.schema = { version: SCHEMA, result: schemaResult, steps: MIGRATIONS };

  /* ========================================================= وضعیت اپ */

  // زبان پیش‌فرض از خود دستگاه. فارسی زبان اول پروژه است ولی روی گوشی
  // انگلیسی، صفحه‌ی خوشامد فارسی باز می‌شد. کاربر در همان صفحه و بعد هم در
  // تنظیمات می‌تواند عوضش کند. همان قاعده‌ای که لیبل لانچر با values-fa دارد.
  function deviceLang() {
    try {
      var l = ((global.navigator.languages && global.navigator.languages[0]) || global.navigator.language || '').toLowerCase();
      if (/^fa\b|^fa-/.test(l)) return 'fa';
      // فقط چینی ساده‌شده ترجمه داریم، پس zh-TW و zh-HK به انگلیسی می‌روند
      if (l === 'zh' || /^zh-(cn|sg|hans)/.test(l)) return 'zh';
      if (/^de\b|^de-/.test(l)) return 'de';
      if (/^es\b|^es-/.test(l)) return 'es';
      if (/^pl\b|^pl-/.test(l)) return 'pl';
      if (/^fr\b|^fr-/.test(l)) return 'fr';
      if (/^ar\b|^ar-/.test(l)) return 'ar';
      if (/^hi\b|^hi-/.test(l)) return 'hi';
      if (/^ru\b|^ru-/.test(l)) return 'ru';
      // Brazilian Portuguese; Portugal's pt-PT reads it far more easily than English
      if (/^pt\b|^pt-/.test(l)) return 'pt';
      if (/^it\b|^it-/.test(l)) return 'it';
      if (/^el\b|^el-/.test(l)) return 'el';
      if (/^ca\b|^ca-/.test(l)) return 'ca';
      return 'en';
    } catch (e) { return 'fa'; }
  }

  var DEFAULT_SETTINGS = {
    lang: deviceLang(),
    theme: 'auto',   // auto | light | dark
    motion: 'auto',  // auto | on | off: Auto follows the system, On ignores its reduce-motion flag (#881)
    sfx: true,
    music: true,
    musicTrack: 'auto',  // 'auto' (each page's own tune) or a TRACKS id (#1526)
    haptics: true,
    keepAwake: true,     // keep the screen on while a game is open (#1137)
    seasonal: true,      // menu decorations for Christmas, Yalda, Nowruz, Chinese New Year and Diwali (#1407), Easter, Tirgan, Mid-Autumn and Halloween (#1416)
    dailyBanner: true,   // the Daily Challenge card at the top of the games menu (#1669)
    showTimer: true,     // false hides the clock in the game bar of Sudoku, Minesweeper and the like (#1837)
    slimBar: false,      // a thinner bar on top of the games, for small screens (#1671)
    cardBack: 'carpet',  // carpet | termeh, shared by every card game (#181)
    cardSpeed: 'normal', // slow | normal | fast: the pace of every card game (#425)
    fourColor: false,    // clubs green and diamonds blue in every card game, for eyes that cannot tell the suits' shapes apart (#1954)
    pinned: [],          // game ids pinned to the top of the menu, in pin order (#193)
    hidden: [],          // game ids the player hid from the menu; search still finds them (#1839)
    colors: 'default',   // one of COLOR_THEMES, the app's colour theme (#875)
    pattern: 'dots'      // one of MENU_PATTERNS, the faint pattern behind the menu (#883)
  };
  // the ids of the [data-colors] palettes in chogan.css; the first is the default
  var COLOR_THEMES = ['default', 'paper', 'slate', 'forest', 'rose', 'contrast', 'eink'];

  function randomId() {
    var s = '';
    var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    var buf = null;
    try {
      if (global.crypto && global.crypto.getRandomValues) {
        buf = new Uint8Array(12);
        global.crypto.getRandomValues(buf);
      }
    } catch (e) { buf = null; }
    for (var i = 0; i < 12; i++) {
      var v = buf ? buf[i] : Math.floor(Math.random() * 256);
      s += chars[v % chars.length];
    }
    return s;
  }

  var state = {
    settings: Object.assign({}, DEFAULT_SETTINGS, appStore.get('settings', {})),
    // شناسه‌ی ناشناس تصادفی. الان هیچ‌جا فرستاده نمی‌شود؛
    // فقط برای اینکه اگر روزی همگام‌سازی آمد، مدل داده عوض نشود.
    profile: Object.assign({ name: '', country: '', uid: '' }, appStore.get('profile', {})),
    coins: appStore.get('coins', 0),
    unlocks: appStore.get('unlocks', []),
    achievements: appStore.get('achievements', {}),
    stats: appStore.get('stats', { plays: 0, timeMs: 0, byGame: {}, daily: {}, streak: { count: 0, best: 0, last: '' } }),
    league: appStore.get('league', null),
    counters: appStore.get('counters', {})
  };
  // Every value here comes from storage, and since #1211 from a file anyone can craft:
  // a league tier of "x" crashed the league page through TIERS[tier - 1], and a stats
  // object without byGame crashed the menu (review of #1226). Wrong shapes fall back to
  // the default here, once, instead of being guarded at every place that reads them.
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function tidyState() {
    if (!isObj(state.settings)) state.settings = Object.assign({}, DEFAULT_SETTINGS);
    if (!Array.isArray(state.settings.pinned)) state.settings.pinned = [];
    if (!Array.isArray(state.settings.hidden)) state.settings.hidden = [];
    // LOCALES is defined below; an unknown two-letter code already falls back in localeOf
    if (typeof state.settings.lang !== 'string' || !/^[a-z]{2}$/.test(state.settings.lang)) state.settings.lang = DEFAULT_SETTINGS.lang;
    if (typeof state.settings.mascot !== 'string') delete state.settings.mascot;
    // settings name entries of lookup tables (MASCOT, PALETTES, SPEEDS...); "toString"
    // found Object.prototype's function there and the menu threw
    for (var sk in state.settings) {
      var sv = state.settings[sk];
      if (typeof sv === 'string' && sv in Object.prototype) {
        if (Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, sk)) state.settings[sk] = DEFAULT_SETTINGS[sk];
        else delete state.settings[sk];
      }
    }
    if (state.settings.playerNames !== undefined) state.settings.playerNames = cleanNames(state.settings.playerNames);
    if (!isObj(state.profile)) state.profile = { name: '', country: '', uid: '' };
    ['name', 'country', 'uid'].forEach(function (k) { if (typeof state.profile[k] !== 'string') state.profile[k] = ''; });
    if (!isNum(state.coins)) state.coins = 0;
    if (!Array.isArray(state.unlocks)) state.unlocks = [];
    if (!isObj(state.achievements)) state.achievements = {};
    if (!isObj(state.counters)) state.counters = {};
    var st = state.stats;
    if (!isObj(st)) st = state.stats = {};
    if (!isNum(st.plays)) st.plays = 0;
    if (!isNum(st.timeMs)) st.timeMs = 0;
    if (!isObj(st.byGame)) st.byGame = {};
    if (!isObj(st.daily)) st.daily = {};
    if (st.days !== undefined && !isObj(st.days)) delete st.days;
    if (!isObj(st.streak)) st.streak = { count: 0, best: 0, last: '' };
    var lg = state.league;
    if (lg !== null && !isObj(lg)) lg = state.league = null;
    if (lg) {
      if (!(lg.tier >= 1 && lg.tier <= 5 && lg.tier === Math.floor(lg.tier))) lg.tier = 1;
      if (!isNum(lg.points)) lg.points = 0;
      if (!Array.isArray(lg.history)) lg.history = [];
      if (typeof lg.season !== 'string') lg.season = '';
    }
  }
  tidyState();
  if (!state.profile.uid) { state.profile.uid = randomId(); appStore.set('profile', state.profile); }
  Chogan.state = state;

  // برگشت از bfcache جاوااسکریپت را دوباره اجرا نمی‌کند، پس وضعیت درون‌حافظه
  // از چیزی که صفحه‌ی بازی در حافظه‌ی محلی نوشته عقب می‌ماند. شیء state سر
  // جایش تازه می‌شود، نه جایگزین، چون همه‌جا به همین ارجاع چسبیده‌اند.
  Chogan.reloadState = function () {
    state.settings = Object.assign({}, DEFAULT_SETTINGS, appStore.get('settings', {}));
    state.profile = Object.assign({ name: '', country: '', uid: state.profile.uid }, appStore.get('profile', {}));
    state.coins = appStore.get('coins', 0);
    state.unlocks = appStore.get('unlocks', []);
    state.achievements = appStore.get('achievements', {});
    state.stats = appStore.get('stats', state.stats);
    state.league = appStore.get('league', state.league);
    state.counters = appStore.get('counters', {});
    tidyState();
  };

  // قبل از هر تغییر روی داده‌ی مشترک، دوباره از حافظه می‌خوانیم تا تب یا
  // صفحه‌ی دیگری که هم‌زمان باز است نوشته‌اش پاک نشود.
  function mutate(key, fn) {
    var fresh = appStore.get(key, null);
    // an array where an object belongs (a crafted file, #1226) must not replace the clean value
    if (fresh !== null && typeof fresh === typeof state[key] && Array.isArray(fresh) === Array.isArray(state[key])) state[key] = fresh;
    var out = fn(state[key]);
    if (out !== undefined) state[key] = out;
    appStore.set(key, state[key]);
    return state[key];
  }
  Chogan.mutate = mutate;

  function saveSettings() { appStore.set('settings', state.settings); }
  function saveStats() { appStore.set('stats', state.stats); }

  /* ============================================== زبان و رقم و جهت */

  // زبان‌های اپ. اضافه کردن زبان تازه یعنی یک ورودی اینجا و یک دیکشنری در هر
  // فایل. کلید ترجمه‌نشده به انگلیسی برمی‌گردد، پس رشته‌ی تازه منتظر مترجم نمی‌ماند
  // و زبان کم‌ترجمه‌شده هم قابل استفاده می‌ماند.
  var LOCALES = [
    { code: 'fa', label: 'فارسی',    dir: 'rtl', tag: 'fa',      date: 'fa-IR-u-ca-persian' },
    { code: 'en', label: 'English',  dir: 'ltr', tag: 'en',      date: 'en-US' },
    { code: 'zh', label: '中文', dir: 'ltr', tag: 'zh-Hans', date: 'zh-CN' },
    { code: 'de', label: 'Deutsch',  dir: 'ltr', tag: 'de',      date: 'de-DE' },
    { code: 'es', label: 'Español',  dir: 'ltr', tag: 'es',      date: 'es-ES' },
    { code: 'pl', label: 'Polski',   dir: 'ltr', tag: 'pl',      date: 'pl-PL' },
    { code: 'fr', label: 'Français', dir: 'ltr', tag: 'fr',      date: 'fr-FR' },
    // Arabic keeps Western digits (Chogan.num converts only Persian), and so does its
    // date format: plain `ar` would print Arabic-Indic digits beside the game's 0-9 (#855)
    { code: 'ar', label: 'العربية',  dir: 'rtl', tag: 'ar',      date: 'ar-u-nu-latn' },
    // Devanagari, drawn from the bundled Noto Sans Devanagari subset (#856); Western digits
    { code: 'hi', label: 'हिन्दी',   dir: 'ltr', tag: 'hi',      date: 'hi-IN-u-nu-latn' },
    // Cyrillic, drawn from the bundled Nunito Cyrillic face (#1065); Western digits
    { code: 'ru', label: 'Русский',   dir: 'ltr', tag: 'ru',      date: 'ru-RU' },
    // Brazilian Portuguese (#1091), Latin script, Nunito's Latin face covers its accents
    { code: 'pt', label: 'Português', dir: 'ltr', tag: 'pt-BR',   date: 'pt-BR' },
    // Italian (#1406), Latin script like Portuguese
    { code: 'it', label: 'Italiano',  dir: 'ltr', tag: 'it',      date: 'it-IT' },
    // Greek (#1429): Nunito has no Greek, so it is drawn from the bundled Noto Sans Greek face
    { code: 'el', label: 'Ελληνικά',  dir: 'ltr', tag: 'el',      date: 'el-GR' },
    // Catalan, Latin script like Italian and Portuguese
    { code: 'ca', label: 'Català',    dir: 'ltr', tag: 'ca',      date: 'ca-ES' }
  ];
  function localeOf(code) {
    for (var i = 0; i < LOCALES.length; i++) if (LOCALES[i].code === code) return LOCALES[i];
    return LOCALES[0];
  }
  Chogan.locales = function () { return LOCALES.slice(); };
  Chogan.isRtl = function () { return localeOf(state.settings.lang).dir === 'rtl'; };
  Chogan.dateLocale = function () { return localeOf(state.settings.lang).date; };

  var STR = {
    fa: {
      pnSeat: 'بازیکن {n}', pnRename: 'نام بازیکن {n}', pnShared: 'این نام در همه‌ی بازی‌ها برای همین جایگاه می‌ماند.',
      profWho: 'چه کسی بازی می‌کند؟', profTitle: 'بازیکن‌های این دستگاه', profHint: 'پیشرفت، سکه و تنظیمات هر بازیکن جداست. مال تو همان‌طور که هست می‌ماند.', profAdd: 'افزودن بازیکن', profSwitch: 'تعویض', profNow: 'الان بازی می‌کند', profRename: 'تغییر نام', profDelete: 'حذف',
      profDelAsk: '{name} حذف شود؟', profDelWarn: 'همه‌ی پیشرفت، سکه‌ها و تنظیمات این بازیکن از این دستگاه پاک می‌شود. این کار برگشت ندارد.', profCloud: 'فقط پیشرفت بازیکن اول در حساب پلی گیمز ذخیره می‌شود.', profFail: 'بازیکن اضافه نشد. حافظه‌ی مرورگر پر است.', profFull: 'ذخیره نشد. حافظه‌ی مرورگر پر است.',
      appName: 'چوگان', home: 'خانه', daily: 'روزانه', league: 'لیگ',
      achievements: 'دستاوردها', profile: 'پروفایل', settings: 'تنظیمات',
      play: 'بازی', resume: 'ادامه', newGame: 'بازی تازه', again: 'دوباره',
      cardBack: 'پشت کارت', backCarpet: 'قالی', backTermeh: 'ترمه', cardSpeed: 'سرعت بازی', speedSlow: 'آرام', speedNormal: 'معمولی', speedFast: 'تند', fourColor: 'ورق چهاررنگ',
      faceToFace: 'روبه‌رو', // #1802: the shared Face to face switch in a two-player game's gear
      duoPhones: 'دو گوشی', duoHost: 'میزبان', duoJoin: 'مهمان', duoPick: 'یک گوشی میزبان شود و دیگری مهمان.', duoSearching: 'در جست‌وجوی گوشی دیگر…', duoConnected: 'وصل شد', duoLost: 'اتصال قطع شد؛ دوباره دنبالش می‌گردد…', duoMismatch: 'نسخه‌ی دو گوشی یکی نیست؛ هر دو را به‌روز کن', duoError: 'اتصال راه نیفتاد؛ دوباره امتحان کن', duoPermission: 'اجازه‌ی «دستگاه‌های نزدیک» داده نشده: تنظیمات ← برنامه‌ها ← چوگان پلاس ← اجازه‌ها', duoBluetooth: 'بلوتوث خاموش است؛ روشنش کن و دوباره امتحان کن',
      seatOne: 'بازیکن یک',
      menu: 'منو', back: 'بازگشت', undo: 'برگرداندن', close: 'بستن', cancel: 'انصراف', result: 'نتیجه', seeBoard: 'دیدن صفحه‌ی بازی',
      saveImage: 'ذخیره‌ی عکس', copyText: 'کپی متن',
      updateReady: 'نسخه‌ی تازه آماده است', updateNow: 'به‌روزرسانی',
      updRow: 'به‌روزرسانی‌ها', updCheck: 'بررسی به‌روزرسانی', updChecking: 'در حال بررسی…', updLatest: 'آخرین نسخه را داری.', updNew: 'نسخه‌ی تازه‌ای آمده است.', updFailed: 'بررسی به‌روزرسانی نشد. دوباره امتحان کن.', updDownloading: 'نسخه‌ی تازه هنوز در حال دانلود است. کمی بعد دوباره امتحان کن.',
      updStore: 'صفحه‌ی فروشگاه', updStoreNote: 'نسخه‌ی نصب‌شده‌ی شما این است. برای دیدن نسخه‌ی تازه‌تر صفحه‌ی برنامه را باز کنید.',
      installReady: 'چوگان را مثل یک اپ نصب کن', installNow: 'نصب',
      confirm: 'تأیید', done: 'باشه', next: 'بعدی', skip: 'رد کردن',
      start: 'شروع', pause: 'مکث', resumeGame: 'ادامه‌ی بازی', restart: 'شروع دوباره',
      quit: 'خروج به منو', help: 'راهنما', share: 'اشتراک‌گذاری', copied: 'در حافظه کپی شد', imageSaved: 'عکس در گالری ذخیره شد',
      best: 'بهترین', score: 'امتیاز', time: 'زمان', coins: 'سکه',
      newBadge: 'جدید', continueBadge: 'ادامه', todayChallenge: 'چالش روزانه',
      todayChallengeSub: 'هر روز یک پازل تازه، یکسان برای همه',
      won: 'بردی', lost: 'باختی', finished: 'تمام شد',
      earned: 'به دست آوردی', weeklyPoints: 'امتیاز هفته', tier: 'رده',
      promoted: 'صعود کردی', demoted: 'سقوط کردی', stayed: 'در رده ماندی',
      bronze: 'برنز', silver: 'نقره', gold: 'طلا', diamond: 'الماس', legend: 'افسانه',
      seasonEnds: 'پایان فصل', days: 'روز', hours: 'ساعت', minutes: 'دقیقه',
      rank: 'رتبه', points: 'امتیاز', you: 'تو',
      playIn: 'پلی گیمز: {name}', playOut: 'پلی گیمز: وارد نشده‌ای', playSignIn: 'ورود',
      offlineRivals: 'حریف‌های آفلاین، ساخته‌شده روی همین دستگاه',
      playBoard: 'جدول هفته', playBoardIn: 'بازیکن‌های واقعی در پلی گیمز. امتیاز این هفته‌ات آن‌جا فرستاده می‌شود.', playBoardOut: 'برای دیدن بازیکن‌های واقعی وارد پلی گیمز شو.', playSeeAll: 'همه در پلی گیمز', playBoardEmpty: 'هنوز کسی این هفته امتیاز نگرفته.',
      streak: 'پیوستگی', dayStreak: 'روز پیوسته', locked: 'قفل',
      unlockedAt: 'باز شد', totalPlays: 'بازی', playTime: 'زمان بازی', thisWeek: 'این هفته', lastWeek: 'هفته‌ی قبل', weekMinutes: 'زمان بازی (دقیقه)', weekWins: 'برد', weekDays: 'روز بازی', weekGames: 'بازی‌های مختلف',
      language: 'زبان', theme: 'تم', themeAuto: 'خودکار', themeLight: 'روشن', themeDark: 'تاریک', motion: 'انیمیشن', motionAuto: 'خودکار', motionOn: 'روشن', motionOff: 'خاموش',
      colors: 'رنگ‌بندی', colorsDefault: 'پیش‌فرض', colorsPaper: 'کاغذ کاهی', colorsSlate: 'خاکستری سرد', colorsForest: 'جنگل', colorsRose: 'گلبهی', colorsContrast: 'کنتراست بالا', colorsEink: 'جوهر الکترونیک',
      pattern: 'پس‌زمینه‌ی منو', patternNone: 'ساده', patternDots: 'نقطه‌ها', patternStripes: 'راه‌راه', patternLattice: 'شبکه‌ی مورب', patternGrid: 'شطرنجی', patternWaves: 'موج', patternRings: 'حلقه‌ها',
      sfx: 'افکت صوتی', music: 'موسیقی', haptics: 'لرزش', keepAwake: 'روشن ماندن صفحه',
      resetGame: 'بازنشانی داده‌ی بازی', resetAsk: 'داده‌ی این بازی کامل پاک شود؟',
      resetWarn: 'این کار برگشت ندارد.', resetDone: 'پاک شد',
      about: 'درباره', version: 'نسخه', commitHash: 'کامیت', source: 'کد منبع', license: 'مجوز',
      issuesList: 'گزارش‌ها و پیشنهادها', reportForm: 'گزارش مشکل یا پیشنهاد', reportNote: 'فرم ما در مرورگر باز می‌شود و گزارش یا پیشنهادت را برایمان ثبت می‌کند.',
      aboutText: 'رایگان، متن‌باز، بدون تبلیغ، بدون ردیاب، کاملاً آفلاین.',
      aboutMade: 'چوگان را یک نفر طراحی و نگهداری می‌کند و در کد، ترجمه‌ها و نقاشی‌ها از ابزارهای هوش مصنوعی کمک زیادی می‌گیرد.',
      appNamePlus: 'چوگان پلاس', aboutTextPlus: 'رایگان، بدون تبلیغ، بدون خرید درون‌برنامه‌ای. همه‌ی بازی‌ها بدون اینترنت هم کار می‌کنند.',
      name: 'نام', country: 'کشور', optional: 'اختیاری',
      hint: 'راهنمایی', hints: 'راهنمایی', notEnoughCoins: 'سکه کافی نداری', hintUsed: 'راهنمایی گرفتی',
      coinsEarned: 'سکه گرفتی', playToEarn: 'یک دور بازی کن تا سکه بگیری',
      originT: 'خاستگاه', wikipedia: 'ویکی‌پدیا', keyboard: 'کیبورد', difficulty: 'سختی',
      fullscreen: 'تمام‌صفحه', exitFullscreen: 'خروج از تمام‌صفحه',
      easy: 'آسان', medium: 'متوسط', hard: 'سخت', expert: 'خبره',
      today: 'امروز', dailyDone: 'امروز را زدی', dailyOpen: 'هنوز نزدی',
      noAchievements: 'هنوز دستاوردی نگرفتی', emptyDaily: 'برای این روز چیزی ثبت نشده',
      sun: 'ی', mon: 'د', tue: 'س', wed: 'چ', thu: 'پ', fri: 'ج', sat: 'ش',
      unlocks: 'تم‌ها و شخصیت‌ها', unlockCost: 'باز کردن', owned: 'باز شده', apply: 'انتخاب',
      tutorial: 'آموزش', gotIt: 'فهمیدم', stars: 'ستاره'
    },
    en: {
      pnSeat: 'Player {n}', pnRename: 'Player {n} name', pnShared: 'This name is kept for this seat in every game.',
      profWho: 'Who is playing?', profTitle: 'Players on this device', profHint: 'Each player has their own progress, coins and settings. Yours stay as they are.', profAdd: 'Add a player', profSwitch: 'Switch', profNow: 'Playing now', profRename: 'Change name', profDelete: 'Delete',
      profDelAsk: 'Delete {name}?', profDelWarn: 'All of this player’s progress, coins and settings on this device will be erased. This cannot be undone.', profCloud: 'Only the first player’s progress is saved to your Play Games account.', profFail: 'The player was not added: the storage is full.', profFull: 'Not saved: the storage is full.',
      appName: 'Chogan', home: 'Home', daily: 'Daily', league: 'League',
      achievements: 'Awards', profile: 'Profile', settings: 'Settings',
      play: 'Play', resume: 'Resume', newGame: 'New game', again: 'Again',
      cardBack: 'Card back', backCarpet: 'Carpet', backTermeh: 'Termeh', cardSpeed: 'Speed', speedSlow: 'Slow', speedNormal: 'Normal', speedFast: 'Fast', fourColor: 'Four-colour deck',
      faceToFace: 'Face to face', // #1802: the shared Face to face switch in a two-player game's gear
      duoPhones: 'Two phones', duoHost: 'Host', duoJoin: 'Join', duoPick: 'One phone hosts, the other joins.', duoSearching: 'Looking for the other phone…', duoConnected: 'Connected', duoLost: 'Connection lost; looking again…', duoMismatch: 'The two phones run different versions; update both', duoError: 'Could not connect; try again', duoPermission: 'The nearby devices permission is off: Settings → Apps → Chogan Plus → Permissions', duoBluetooth: 'Bluetooth is off; turn it on and try again',
      seatOne: 'Player 1',
      menu: 'Menu', back: 'Back', undo: 'Undo', close: 'Close', cancel: 'Cancel', result: 'Result', seeBoard: 'See the board',
      saveImage: 'Save image', copyText: 'Copy text',
      updateReady: 'A new version is ready', updateNow: 'Update',
      updRow: 'Updates', updCheck: 'Check for updates', updChecking: 'Checking…', updLatest: 'You are using the latest version.', updNew: 'A new version is available.', updFailed: 'Could not check for updates. Try again.', updDownloading: 'The new version is still downloading. Try again in a minute.',
      updStore: 'Open the store page', updStoreNote: 'This is the version you have installed. Open the app\'s page to see whether a newer one exists.',
      installReady: 'Install Chogan as an app', installNow: 'Install',
      confirm: 'Confirm', done: 'OK', next: 'Next', skip: 'Skip',
      start: 'Start', pause: 'Pause', resumeGame: 'Resume', restart: 'Restart',
      quit: 'Quit to menu', help: 'Help', share: 'Share', copied: 'Copied to clipboard', imageSaved: 'Saved to your gallery',
      best: 'Best', score: 'Score', time: 'Time', coins: 'Coins',
      newBadge: 'New', continueBadge: 'Resume', todayChallenge: 'Daily challenge',
      todayChallengeSub: 'A fresh puzzle every day, the same for everyone',
      won: 'You won', lost: 'You lost', finished: 'Finished',
      earned: 'You earned', weeklyPoints: 'Weekly points', tier: 'Tier',
      promoted: 'Promoted', demoted: 'Relegated', stayed: 'Held your tier',
      bronze: 'Bronze', silver: 'Silver', gold: 'Gold', diamond: 'Diamond', legend: 'Legend',
      seasonEnds: 'Season ends in', days: 'd', hours: 'h', minutes: 'm',
      rank: 'Rank', points: 'Points', you: 'You',
      playIn: 'Play Games: {name}', playOut: 'Play Games: not signed in', playSignIn: 'Sign in',
      offlineRivals: 'Offline rivals, generated on this device',
      playBoard: 'Weekly leaderboard', playBoardIn: 'Real players on Google Play Games. Your points this week are sent there.', playBoardOut: 'Sign in to Play Games to see real players.', playSeeAll: 'See all in Play Games', playBoardEmpty: 'No scores yet this week.',
      streak: 'Streak', dayStreak: 'day streak', locked: 'Locked',
      unlockedAt: 'Unlocked', totalPlays: 'Games', playTime: 'Play time', thisWeek: 'This week', lastWeek: 'Last week', weekMinutes: 'Play time (min)', weekWins: 'Wins', weekDays: 'Days played', weekGames: 'Different games',
      language: 'Language', theme: 'Theme', themeAuto: 'Auto', themeLight: 'Light', themeDark: 'Dark', motion: 'Animations', motionAuto: 'Auto', motionOn: 'On', motionOff: 'Off',
      colors: 'Colours', colorsDefault: 'Default', colorsPaper: 'Warm paper', colorsSlate: 'Cool slate', colorsForest: 'Forest', colorsRose: 'Rose', colorsContrast: 'High contrast', colorsEink: 'E-ink',
      pattern: 'Menu background', patternNone: 'Plain', patternDots: 'Dots', patternStripes: 'Stripes', patternLattice: 'Lattice', patternGrid: 'Grid', patternWaves: 'Waves', patternRings: 'Rings',
      sfx: 'Sound effects', music: 'Music', haptics: 'Vibration', keepAwake: 'Keep screen on',
      resetGame: 'Reset game data', resetAsk: 'Erase all data for this game?',
      resetWarn: 'This cannot be undone.', resetDone: 'Erased',
      about: 'About', version: 'Version', source: 'Source code', commitHash: 'commit', license: 'License',
      issuesList: 'Reports and suggestions', reportForm: 'Report a problem or idea', reportNote: 'Our form opens in the browser and sends us your report or idea.',
      aboutText: 'Free, open source, no ads, no trackers, fully offline.',
      aboutMade: 'Chogan is designed and maintained by one person, with a lot of help from AI tools for the code, translations and artwork.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Free, no ads, no in-app purchases. Every game also works offline.',
      name: 'Name', country: 'Country', optional: 'optional',
      hint: 'Hint', hints: 'Hints', notEnoughCoins: 'Not enough coins', hintUsed: 'Hint used',
      coinsEarned: 'coins earned', playToEarn: 'Play a round to earn coins',
      originT: 'Origin', wikipedia: 'Wikipedia', keyboard: 'Keyboard', difficulty: 'Difficulty',
      fullscreen: 'Fullscreen', exitFullscreen: 'Exit fullscreen',
      easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert',
      today: 'Today', dailyDone: 'Done today', dailyOpen: 'Not played yet',
      emptyDaily: 'Nothing recorded for this day', noAchievements: 'No awards yet',
      sun: 'S', mon: 'M', tue: 'T', wed: 'W', thu: 'T', fri: 'F', sat: 'S',
      unlocks: 'Themes and characters', unlockCost: 'Unlock', owned: 'Unlocked', apply: 'Select',
      tutorial: 'How to play', gotIt: 'Got it', stars: 'stars'
    },
    pl: {
      pnSeat: 'Gracz {n}', pnRename: 'Imię gracza {n}', pnShared: 'To imię zostaje dla tego miejsca we wszystkich grach.',
      profWho: 'Kto gra?', profTitle: 'Gracze na tym urządzeniu', profHint: 'Każdy gracz ma własne postępy, monety i ustawienia. Twoje zostają bez zmian.', profAdd: 'Dodaj gracza', profSwitch: 'Zmień', profNow: 'Gra teraz', profRename: 'Zmień imię', profDelete: 'Usuń',
      profDelAsk: 'Usunąć: {name}?', profDelWarn: 'Wszystkie postępy, monety i ustawienia tego gracza znikną z tego urządzenia. Tego nie da się cofnąć.', profCloud: 'Na koncie Play Games zapisują się tylko postępy pierwszego gracza.', profFail: 'Nie dodano gracza: pamięć jest pełna.', profFull: 'Nie zapisano: pamięć jest pełna.',
      appName: 'Chogan', home: 'Główna', daily: 'Dziennie', league: 'Liga',
      achievements: 'Osiągnięcia', profile: 'Profil', settings: 'Ustawienia',
      play: 'Graj', resume: 'Wznów', newGame: 'Nowa gra', again: 'Jeszcze raz',
      cardBack: 'Rewers karty', backCarpet: 'Dywan', backTermeh: 'Termeh', cardSpeed: 'Prędkość', speedSlow: 'Wolno', speedNormal: 'Normalnie', speedFast: 'Szybko', fourColor: 'Talia czterokolorowa',
      faceToFace: 'Twarzą w twarz', // #1802: the shared Face to face switch in a two-player game's gear
      duoPhones: 'Dwa telefony', duoHost: 'Gospodarz', duoJoin: 'Dołącz', duoPick: 'Jeden telefon jest gospodarzem, drugi dołącza.', duoSearching: 'Szukam drugiego telefonu…', duoConnected: 'Połączono', duoLost: 'Połączenie przerwane; szukam ponownie…', duoMismatch: 'Telefony mają różne wersje; zaktualizuj oba', duoError: 'Nie udało się połączyć; spróbuj ponownie', duoPermission: 'Brak uprawnienia do urządzeń w pobliżu: Ustawienia → Aplikacje → Chogan Plus → Uprawnienia', duoBluetooth: 'Bluetooth jest wyłączony; włącz go i spróbuj ponownie',
      seatOne: 'Gracz 1',
      menu: 'Menu', back: 'Wstecz', undo: 'Cofnij', close: 'Zamknij', cancel: 'Anuluj', result: 'Wynik', seeBoard: 'Zobacz planszę',
      saveImage: 'Zapisz obraz', copyText: 'Kopiuj tekst',
      updateReady: 'Nowa wersja jest gotowa', updateNow: 'Aktualizuj',
      updRow: 'Aktualizacje', updCheck: 'Sprawdź aktualizacje', updChecking: 'Sprawdzanie…', updLatest: 'Masz najnowszą wersję.', updNew: 'Jest nowa wersja.', updFailed: 'Nie udało się sprawdzić aktualizacji. Spróbuj ponownie.', updDownloading: 'Nowa wersja nadal się pobiera. Spróbuj za minutę.',
      updStore: 'Otwórz stronę w sklepie', updStoreNote: 'To jest zainstalowana wersja. Otwórz stronę aplikacji, aby sprawdzić, czy jest nowsza.',
      installReady: 'Zainstaluj Chogan jako aplikację', installNow: 'Zainstaluj',
      confirm: 'Potwierdź', done: 'Gotowe', next: 'Dalej', skip: 'Pomiń',
      start: 'Start', pause: 'Pauza', resumeGame: 'Wznów', restart: 'Zrestartuj',
      quit: 'Wyjdź do menu', help: 'Pomoc', share: 'Udostępnij', copied: 'Skopiowano do schowka', imageSaved: 'Zapisano w galerii',
      best: 'Najlepszy', score: 'Wynik', time: 'Czas', coins: 'Monety',
      newBadge: 'Nowe', continueBadge: 'Wznów', todayChallenge: 'Wyzwanie dnia',
      todayChallengeSub: 'Codziennie nowa łamigłówka, taka sama dla wszystkich',
      won: 'Wygrana', lost: 'Przegrana', finished: 'Ukończono',
      earned: 'Zdobyte', weeklyPoints: 'Punkty tygodniowe', tier: 'Ranga',
      promoted: 'Awans', demoted: 'Spadek', stayed: 'Utrzymanie rangi',
      bronze: 'Brąz', silver: 'Srebro', gold: 'Złoto', diamond: 'Diament', legend: 'Legenda',
      seasonEnds: 'Koniec sezonu za', days: 'd', hours: 'g', minutes: 'm',
      rank: 'Miejsce', points: 'Punkty', you: 'Ty',
      playIn: 'Play Games: {name}', playOut: 'Play Games: nie zalogowano', playSignIn: 'Zaloguj',
      offlineRivals: 'Przeciwnicy offline, generowani na tym urządzeniu',
      playBoard: 'Ranking tygodnia', playBoardIn: 'Prawdziwi gracze w Grach Google Play. Twoje punkty z tego tygodnia trafiają tam.', playBoardOut: 'Zaloguj się do Gier Play, aby zobaczyć prawdziwych graczy.', playSeeAll: 'Wszyscy w Grach Play', playBoardEmpty: 'W tym tygodniu nikt jeszcze nie ma punktów.',
      streak: 'Seria', dayStreak: 'dni z rzędu', locked: 'Zablokowane',
      unlockedAt: 'Odblokowano', totalPlays: 'Rozegrane gry', playTime: 'Czas gry', thisWeek: 'Ten tydzień', lastWeek: 'Poprzedni tydzień', weekMinutes: 'Czas gry (min)', weekWins: 'Wygrane', weekDays: 'Dni gry', weekGames: 'Różne gry',
      language: 'Język', theme: 'Motyw', themeAuto: 'Automatyczny', themeLight: 'Jasny', themeDark: 'Ciemny', motion: 'Animacje', motionAuto: 'Auto', motionOn: 'Włączone', motionOff: 'Wyłączone',
      colors: 'Kolorystyka', colorsDefault: 'Domyślny', colorsPaper: 'Ciepły papier', colorsSlate: 'Chłodny łupek', colorsForest: 'Las', colorsRose: 'Róż', colorsContrast: 'Wysoki kontrast', colorsEink: 'E-papier',
      pattern: 'Tło menu', patternNone: 'Gładkie', patternDots: 'Kropki', patternStripes: 'Paski', patternLattice: 'Kratka ukośna', patternGrid: 'Siatka', patternWaves: 'Fale', patternRings: 'Kółka',
      sfx: 'Efekty dźwiękowe', music: 'Muzyka', haptics: 'Wibracje', keepAwake: 'Nie wygaszaj ekranu',
      resetGame: 'Resetuj dane gry', resetAsk: 'Usunąć wszystkie dane tej gry?',
      resetWarn: 'Tej operacji nie można cofnąć.', resetDone: 'Usunięto',
      about: 'O aplikacji', version: 'Wersja', source: 'Kod źródłowy', commitHash: 'commit', license: 'Licencja',
      issuesList: 'Zgłoszenia i pomysły', reportForm: 'Zgłoś problem lub pomysł', reportNote: 'Nasz formularz otwiera się w przeglądarce i przekazuje nam twoje zgłoszenie lub pomysł.',
      aboutText: 'Darmowa, otwartoźródłowa, bez reklam, bez śledzenia, w pełni offline.',
      aboutMade: 'Chogan projektuje i utrzymuje jedna osoba, z dużą pomocą narzędzi AI przy kodzie, tłumaczeniach i grafikach.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Darmowa, bez reklam, bez zakupów w aplikacji. Wszystkie gry działają też offline.',
      name: 'Nazwa', country: 'Kraj', optional: 'opcjonalnie',
      hint: 'Wskazówka', hints: 'Wskazówki', notEnoughCoins: 'Za mało monet', hintUsed: 'Użyto wskazówki',
      coinsEarned: 'zdobyte monety', playToEarn: 'Zagraj rundę, aby zdobyć monety',
      originT: 'Pochodzenie', wikipedia: 'Wikipedia', keyboard: 'Klawiatura', difficulty: 'Poziom trudności',
      fullscreen: 'Pełny ekran', exitFullscreen: 'Zamknij pełny ekran',
      easy: 'Łatwy', medium: 'Średni', hard: 'Trudny', expert: 'Ekspert',
      today: 'Dzisiaj', dailyDone: 'Ukończone dzisiaj', dailyOpen: 'Jeszcze niegrane',
      emptyDaily: 'Brak zapisów z tego dnia', noAchievements: 'Brak osiągnięć',
      sun: 'N', mon: 'P', tue: 'W', wed: 'Ś', thu: 'C', fri: 'P', sat: 'S',
      unlocks: 'Motywy i postacie', unlockCost: 'Odblokuj', owned: 'Odblokowane', apply: 'Wybierz',
      tutorial: 'Jak grać', gotIt: 'Rozumiem', stars: 'gwiazdki'
    },
    fr: {
      pnSeat: 'Joueur {n}', pnRename: 'Nom du joueur {n}', pnShared: 'Ce nom est gardé pour cette place dans tous les jeux.',
      profWho: 'Qui joue ?', profTitle: 'Joueurs sur cet appareil', profHint: 'Chaque joueur a sa progression, ses pièces et ses réglages. Les tiens ne changent pas.', profAdd: 'Ajouter un joueur', profSwitch: 'Changer', profNow: 'Joue en ce moment', profRename: 'Changer le nom', profDelete: 'Supprimer',
      profDelAsk: 'Supprimer {name} ?', profDelWarn: 'Toute la progression, les pièces et les réglages de ce joueur seront effacés de cet appareil. C’est irréversible.', profCloud: 'Seule la progression du premier joueur est enregistrée dans ton compte Play Jeux.', profFail: 'Le joueur n’a pas été ajouté : le stockage est plein.', profFull: 'Non enregistré : le stockage est plein.',
      appName: 'Chogan', home: 'Accueil', daily: 'Défi', league: 'Ligue',
      achievements: 'Trophées', profile: 'Profil', settings: 'Réglages',
      play: 'Jouer', resume: 'Reprendre', newGame: 'Nouvelle partie', again: 'Rejouer',
      cardBack: 'Dos des cartes', backCarpet: 'Tapis', backTermeh: 'Termeh', cardSpeed: 'Vitesse', speedSlow: 'Lente', speedNormal: 'Normale', speedFast: 'Rapide', fourColor: 'Cartes en quatre couleurs',
      faceToFace: 'Face à face', // #1802: the shared Face to face switch in a two-player game's gear
      duoPhones: 'Deux téléphones', duoHost: 'Héberger', duoJoin: 'Rejoindre', duoPick: 'Un téléphone héberge, l’autre rejoint.', duoSearching: 'Recherche de l’autre téléphone…', duoConnected: 'Connecté', duoLost: 'Connexion perdue ; nouvelle recherche…', duoMismatch: 'Les deux téléphones n’ont pas la même version ; mets-les à jour', duoError: 'Connexion impossible ; réessaie', duoPermission: 'L’autorisation Appareils à proximité est désactivée : Paramètres → Applications → Chogan Plus → Autorisations', duoBluetooth: 'Le Bluetooth est désactivé ; active-le et réessaie',
      seatOne: 'Joueur 1',
      menu: 'Menu', back: 'Retour', undo: 'Annuler', close: 'Fermer', cancel: 'Annuler', result: 'Résultat', seeBoard: 'Voir le plateau',
      saveImage: 'Enregistrer l’image', copyText: 'Copier le texte',
      updateReady: 'Une nouvelle version est prête', updateNow: 'Mettre à jour',
      updRow: 'Mises à jour', updCheck: 'Chercher des mises à jour', updChecking: 'Vérification…', updLatest: 'Tu as la dernière version.', updNew: 'Une nouvelle version est disponible.', updFailed: 'Impossible de vérifier les mises à jour. Réessaie.', updDownloading: 'La nouvelle version se télécharge encore. Réessaie dans une minute.',
      updStore: 'Ouvrir la page de la boutique', updStoreNote: 'Voici la version installée. Ouvre la page de l’appli pour voir s’il en existe une plus récente.',
      installReady: 'Installer Chogan comme une appli', installNow: 'Installer',
      confirm: 'Confirmer', done: 'OK', next: 'Suivant', skip: 'Passer',
      start: 'Démarrer', pause: 'Pause', resumeGame: 'Reprendre', restart: 'Recommencer',
      quit: 'Retour au menu', help: 'Aide', share: 'Partager', copied: 'Copié dans le presse-papiers', imageSaved: 'Enregistrée dans ta galerie',
      best: 'Record', score: 'Score', time: 'Temps', coins: 'Pièces',
      newBadge: 'Nouveau', continueBadge: 'Reprendre', todayChallenge: 'Défi du jour',
      todayChallengeSub: 'Un nouveau puzzle chaque jour, le même pour tous',
      won: 'Gagné', lost: 'Perdu', finished: 'Terminé',
      earned: 'Tu as gagné', weeklyPoints: 'Points de la semaine', tier: 'Rang',
      promoted: 'Promu', demoted: 'Relégué', stayed: 'Rang maintenu',
      bronze: 'Bronze', silver: 'Argent', gold: 'Or', diamond: 'Diamant', legend: 'Légende',
      seasonEnds: 'Fin de saison dans', days: 'j', hours: 'h', minutes: 'min',
      rank: 'Place', points: 'Points', you: 'Toi',
      playIn: 'Play Jeux : {name}', playOut: 'Play Jeux : non connecté', playSignIn: 'Se connecter',
      offlineRivals: 'Rivaux hors ligne, générés sur cet appareil',
      playBoard: 'Classement de la semaine', playBoardIn: 'De vrais joueurs sur Google Play Jeux. Tes points de la semaine y sont envoyés.', playBoardOut: 'Connecte-toi à Play Jeux pour voir de vrais joueurs.', playSeeAll: 'Tout voir dans Play Jeux', playBoardEmpty: 'Aucun score cette semaine.',
      streak: 'Série', dayStreak: 'jours d’affilée', locked: 'Verrouillé',
      unlockedAt: 'Débloqué', totalPlays: 'Parties', playTime: 'Temps de jeu', thisWeek: 'Cette semaine', lastWeek: 'Semaine dernière', weekMinutes: 'Temps de jeu (min)', weekWins: 'Victoires', weekDays: 'Jours joués', weekGames: 'Jeux différents',
      language: 'Langue', theme: 'Thème', themeAuto: 'Auto', themeLight: 'Clair', themeDark: 'Sombre', motion: 'Animations', motionAuto: 'Auto', motionOn: 'Activées', motionOff: 'Désactivées',
      colors: 'Couleurs', colorsDefault: 'Par défaut', colorsPaper: 'Papier chaud', colorsSlate: 'Ardoise', colorsForest: 'Forêt', colorsRose: 'Rose', colorsContrast: 'Contraste élevé', colorsEink: 'Encre électronique',
      pattern: 'Fond du menu', patternNone: 'Uni', patternDots: 'Points', patternStripes: 'Rayures', patternLattice: 'Treillis', patternGrid: 'Quadrillage', patternWaves: 'Vagues', patternRings: 'Anneaux',
      sfx: 'Effets sonores', music: 'Musique', haptics: 'Vibrations', keepAwake: 'Garder l\'écran allumé',
      resetGame: 'Effacer les données du jeu', resetAsk: 'Effacer toutes les données de ce jeu ?',
      resetWarn: 'Impossible de revenir en arrière.', resetDone: 'Effacé',
      about: 'À propos', version: 'Version', source: 'Code source', commitHash: 'commit', license: 'Licence',
      issuesList: 'Signalements et idées', reportForm: 'Signaler un problème ou une idée', reportNote: 'Notre formulaire s’ouvre dans le navigateur et nous envoie ton signalement ou ton idée.',
      aboutText: 'Gratuit, libre, sans pub, sans pisteurs, entièrement hors ligne.',
      aboutMade: 'Chogan est conçu et maintenu par une seule personne, avec beaucoup d’aide d’outils d’IA pour le code, les traductions et les illustrations.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Gratuit, sans pub, sans achats intégrés. Tous les jeux marchent aussi hors ligne.',
      name: 'Nom', country: 'Pays', optional: 'facultatif',
      hint: 'Indice', hints: 'Indices', notEnoughCoins: 'Pas assez de pièces', hintUsed: 'Indice utilisé',
      coinsEarned: 'pièces gagnées', playToEarn: 'Joue une partie pour gagner des pièces',
      originT: 'Origine', wikipedia: 'Wikipédia', keyboard: 'Clavier', difficulty: 'Difficulté',
      fullscreen: 'Plein écran', exitFullscreen: 'Quitter le plein écran',
      easy: 'Facile', medium: 'Moyen', hard: 'Difficile', expert: 'Expert',
      today: 'Aujourd’hui', dailyDone: 'Fait aujourd’hui', dailyOpen: 'Pas encore joué',
      emptyDaily: 'Rien d’enregistré ce jour-là', noAchievements: 'Pas encore de trophées',
      sun: 'D', mon: 'L', tue: 'M', wed: 'M', thu: 'J', fri: 'V', sat: 'S',
      unlocks: 'Thèmes et personnages', unlockCost: 'Débloquer', owned: 'Débloqué', apply: 'Choisir',
      tutorial: 'Comment jouer', gotIt: 'Compris', stars: 'étoiles'
    },
    ar: {
      pnSeat: 'اللاعب {n}', pnRename: 'اسم اللاعب {n}', pnShared: 'يبقى هذا الاسم لهذا المقعد في كل الألعاب.',
      profWho: 'من يلعب؟', profTitle: 'اللاعبون على هذا الجهاز', profHint: 'لكل لاعب تقدّمه وعملاته وإعداداته. وما يخصّك يبقى كما هو.', profAdd: 'إضافة لاعب', profSwitch: 'تبديل', profNow: 'يلعب الآن', profRename: 'تغيير الاسم', profDelete: 'حذف',
      profDelAsk: 'حذف {name}؟', profDelWarn: 'سيُمحى كل تقدّم هذا اللاعب وعملاته وإعداداته من هذا الجهاز. لا يمكن التراجع عن ذلك.', profCloud: 'يُحفظ تقدّم اللاعب الأول فقط في حسابك على Play Games.', profFail: 'لم يُضف اللاعب: مساحة التخزين ممتلئة.', profFull: 'لم يُحفظ: مساحة التخزين ممتلئة.',
      appName: 'Chogan', home: 'الرئيسية', daily: 'يومي', league: 'الدوري',
      achievements: 'الجوائز', profile: 'الملف', settings: 'الإعدادات',
      play: 'العب', resume: 'تابع', newGame: 'لعبة جديدة', again: 'مرة أخرى',
      cardBack: 'ظهر الورق', backCarpet: 'سجادة', backTermeh: 'ترمه', cardSpeed: 'السرعة', speedSlow: 'بطيء', speedNormal: 'عادي', speedFast: 'سريع', fourColor: 'ورق بأربعة ألوان',
      faceToFace: 'وجهًا لوجه', // #1802: the shared Face to face switch in a two-player game's gear
      duoPhones: 'هاتفان', duoHost: 'استضف', duoJoin: 'انضم', duoPick: 'هاتف يستضيف والآخر ينضم.', duoSearching: 'جارٍ البحث عن الهاتف الآخر…', duoConnected: 'متصل', duoLost: 'انقطع الاتصال؛ جارٍ البحث مجددًا…', duoMismatch: 'الهاتفان يعملان بإصدارين مختلفين؛ حدّث كليهما', duoError: 'تعذّر الاتصال؛ حاول مجددًا', duoPermission: 'إذن الأجهزة القريبة متوقف: الإعدادات ← التطبيقات ← Chogan Plus ← الأذونات', duoBluetooth: 'البلوتوث متوقف؛ شغّله وحاول مجددًا',
      seatOne: 'اللاعب 1',
      menu: 'القائمة', back: 'رجوع', undo: 'تراجع', close: 'إغلاق', cancel: 'إلغاء', result: 'النتيجة', seeBoard: 'عرض اللوحة',
      saveImage: 'حفظ الصورة', copyText: 'نسخ النص',
      updateReady: 'إصدار جديد جاهز', updateNow: 'تحديث',
      updRow: 'التحديثات', updCheck: 'البحث عن تحديثات', updChecking: 'جارٍ البحث…', updLatest: 'لديك أحدث إصدار.', updNew: 'يتوفر إصدار جديد.', updFailed: 'تعذّر البحث عن تحديثات. حاول مرة أخرى.', updDownloading: 'ما زال الإصدار الجديد يُنزَّل. حاول بعد دقيقة.',
      updStore: 'افتح صفحة المتجر', updStoreNote: 'هذا هو الإصدار المثبّت لديك. افتح صفحة التطبيق لترى إن كان هناك إصدار أحدث.',
      installReady: 'ثبّت Chogan كتطبيق', installNow: 'تثبيت',
      confirm: 'تأكيد', done: 'حسنًا', next: 'التالي', skip: 'تخطٍّ',
      start: 'ابدأ', pause: 'إيقاف مؤقت', resumeGame: 'تابع', restart: 'إعادة البدء',
      quit: 'الخروج إلى القائمة', help: 'مساعدة', share: 'مشاركة', copied: 'نُسخ إلى الحافظة', imageSaved: 'حُفظت في المعرض',
      best: 'الأفضل', score: 'النقاط', time: 'الوقت', coins: 'العملات',
      newBadge: 'جديد', continueBadge: 'تابع', todayChallenge: 'تحدي اليوم',
      todayChallengeSub: 'لغز جديد كل يوم، هو نفسه للجميع',
      won: 'فزت', lost: 'خسرت', finished: 'انتهت',
      earned: 'ربحت', weeklyPoints: 'نقاط الأسبوع', tier: 'المستوى',
      promoted: 'صعدت', demoted: 'هبطت', stayed: 'حافظت على مستواك',
      bronze: 'برونزي', silver: 'فضي', gold: 'ذهبي', diamond: 'ماسي', legend: 'أسطورة',
      seasonEnds: 'ينتهي الموسم بعد', days: 'يوم', hours: 'ساعة', minutes: 'دقيقة',
      rank: 'الترتيب', points: 'النقاط', you: 'أنت',
      playIn: 'Play Games: {name}', playOut: 'Play Games: لم تسجّل الدخول', playSignIn: 'تسجيل الدخول',
      offlineRivals: 'منافسون دون اتصال، يُولَّدون على هذا الجهاز',
      playBoard: 'لوحة الصدارة الأسبوعية', playBoardIn: 'لاعبون حقيقيون على Google Play Games. تُرسل نقاطك لهذا الأسبوع إلى هناك.', playBoardOut: 'سجّل الدخول إلى Play Games لترى لاعبين حقيقيين.', playSeeAll: 'عرض الكل في Play Games', playBoardEmpty: 'لا نتائج بعد هذا الأسبوع.',
      streak: 'السلسلة', dayStreak: 'أيام متتالية', locked: 'مقفل',
      unlockedAt: 'فُتح', totalPlays: 'الألعاب', playTime: 'وقت اللعب', thisWeek: 'هذا الأسبوع', lastWeek: 'الأسبوع الماضي', weekMinutes: 'وقت اللعب (دقيقة)', weekWins: 'الانتصارات', weekDays: 'أيام اللعب', weekGames: 'ألعاب مختلفة',
      language: 'اللغة', theme: 'المظهر', themeAuto: 'تلقائي', themeLight: 'فاتح', themeDark: 'داكن', motion: 'الحركة', motionAuto: 'تلقائي', motionOn: 'تشغيل', motionOff: 'إيقاف',
      colors: 'الألوان', colorsDefault: 'افتراضي', colorsPaper: 'ورق دافئ', colorsSlate: 'أردوازي بارد', colorsForest: 'غابة', colorsRose: 'وردي', colorsContrast: 'تباين عالٍ', colorsEink: 'الحبر الإلكتروني',
      pattern: 'خلفية القائمة', patternNone: 'سادة', patternDots: 'نقاط', patternStripes: 'خطوط', patternLattice: 'شبكة مائلة', patternGrid: 'مربعات', patternWaves: 'أمواج', patternRings: 'حلقات',
      sfx: 'المؤثرات الصوتية', music: 'الموسيقى', haptics: 'الاهتزاز', keepAwake: 'إبقاء الشاشة مضاءة',
      resetGame: 'مسح بيانات اللعبة', resetAsk: 'أتمسح كل بيانات هذه اللعبة؟',
      resetWarn: 'لا يمكن التراجع عن هذا.', resetDone: 'مُسحت',
      about: 'حول', version: 'الإصدار', source: 'الشيفرة المصدرية', commitHash: 'commit', license: 'الرخصة',
      issuesList: 'البلاغات والاقتراحات', reportForm: 'أبلغ عن مشكلة أو فكرة', reportNote: 'يُفتح نموذجنا في المتصفح ويرسل إلينا بلاغك أو فكرتك.',
      aboutText: 'مجاني، مفتوح المصدر، بلا إعلانات ولا تتبّع، ويعمل كليًا دون اتصال.',
      aboutMade: 'يصمّم Chogan ويعتني به شخص واحد، بمساعدة كبيرة من أدوات الذكاء الاصطناعي في الشيفرة والترجمات والرسوم.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'مجاني، بلا إعلانات ولا مشتريات داخل التطبيق. كل الألعاب تعمل أيضًا دون اتصال.',
      name: 'الاسم', country: 'البلد', optional: 'اختياري',
      hint: 'تلميح', hints: 'التلميحات', notEnoughCoins: 'لا تكفي العملات', hintUsed: 'استُخدم تلميح',
      coinsEarned: 'عملة مكتسبة', playToEarn: 'العب جولة لتربح عملات',
      originT: 'الأصل', wikipedia: 'ويكيبيديا', keyboard: 'لوحة المفاتيح', difficulty: 'الصعوبة',
      fullscreen: 'ملء الشاشة', exitFullscreen: 'الخروج من ملء الشاشة',
      easy: 'سهل', medium: 'متوسط', hard: 'صعب', expert: 'خبير',
      today: 'اليوم', dailyDone: 'أُنجز اليوم', dailyOpen: 'لم يُلعب بعد',
      emptyDaily: 'لا شيء مسجّل لهذا اليوم', noAchievements: 'لا جوائز بعد',
      sun: 'ح', mon: 'ن', tue: 'ث', wed: 'ر', thu: 'خ', fri: 'ج', sat: 'س',
      unlocks: 'المظاهر والشخصيات', unlockCost: 'افتح', owned: 'مفتوح', apply: 'اختر',
      tutorial: 'طريقة اللعب', gotIt: 'فهمت', stars: 'نجوم'
    },
    hi: {
      pnSeat: 'खिलाड़ी {n}', pnRename: 'खिलाड़ी {n} का नाम', pnShared: 'यह नाम हर खेल में इसी जगह के लिए रहता है।',
      profWho: 'कौन खेल रहा है?', profTitle: 'इस डिवाइस के खिलाड़ी', profHint: 'हर खिलाड़ी की प्रगति, सिक्के और सेटिंग अलग रहती हैं। आपकी वैसी ही रहेंगी।', profAdd: 'खिलाड़ी जोड़ें', profSwitch: 'बदलें', profNow: 'अभी खेल रहे हैं', profRename: 'नाम बदलें', profDelete: 'हटाएँ',
      profDelAsk: '{name} को हटाएँ?', profDelWarn: 'इस डिवाइस से इस खिलाड़ी की सारी प्रगति, सिक्के और सेटिंग मिट जाएँगी। इसे वापस नहीं लाया जा सकता।', profCloud: 'आपके Play Games खाते में सिर्फ़ पहले खिलाड़ी की प्रगति सेव होती है।', profFail: 'खिलाड़ी नहीं जुड़ा: स्टोरेज भर गया है।', profFull: 'सेव नहीं हुआ: स्टोरेज भर गया है।',
      appName: 'Chogan', home: 'होम', daily: 'रोज़ाना', league: 'लीग',
      achievements: 'पुरस्कार', profile: 'प्रोफ़ाइल', settings: 'सेटिंग्स',
      play: 'खेलें', resume: 'जारी रखें', newGame: 'नया खेल', again: 'फिर खेलें',
      cardBack: 'पत्तों की पीठ', backCarpet: 'क़ालीन', backTermeh: 'तिरमा', cardSpeed: 'गति', speedSlow: 'धीमी', speedNormal: 'सामान्य', speedFast: 'तेज़', fourColor: 'चार रंगों के पत्ते',
      faceToFace: 'आमने-सामने', // #1802: the shared Face to face switch in a two-player game's gear
      duoPhones: 'दो फ़ोन', duoHost: 'होस्ट', duoJoin: 'जुड़ें', duoPick: 'एक फ़ोन होस्ट करता है, दूसरा जुड़ता है।', duoSearching: 'दूसरा फ़ोन ढूँढ रहे हैं…', duoConnected: 'जुड़ गए', duoLost: 'कनेक्शन टूट गया; फिर ढूँढ रहे हैं…', duoMismatch: 'दोनों फ़ोन में अलग संस्करण हैं; दोनों को अपडेट करें', duoError: 'जुड़ नहीं सके; फिर कोशिश करें', duoPermission: 'आस-पास के डिवाइस की अनुमति बंद है: सेटिंग्स → ऐप्स → Chogan Plus → अनुमतियाँ', duoBluetooth: 'ब्लूटूथ बंद है; उसे चालू करके फिर कोशिश करें',
      seatOne: 'खिलाड़ी 1',
      menu: 'मेन्यू', back: 'वापस', undo: 'वापस लें', close: 'बंद करें', cancel: 'रद्द करें', result: 'नतीजा', seeBoard: 'बोर्ड देखें',
      saveImage: 'तस्वीर सहेजें', copyText: 'टेक्स्ट कॉपी करें',
      updateReady: 'नया संस्करण तैयार है', updateNow: 'अपडेट करें',
      updRow: 'अपडेट', updCheck: 'अपडेट जाँचें', updChecking: 'जाँच हो रही है…', updLatest: 'आपके पास सबसे नया संस्करण है।', updNew: 'नया संस्करण उपलब्ध है।', updFailed: 'अपडेट जाँच नहीं सके। फिर कोशिश करें।', updDownloading: 'नया संस्करण अभी डाउनलोड हो रहा है। एक मिनट बाद फिर कोशिश करें।',
      updStore: 'स्टोर पेज खोलें', updStoreNote: 'यह आपका इंस्टॉल किया हुआ संस्करण है। नया संस्करण है या नहीं, यह देखने के लिए ऐप का पेज खोलें।',
      installReady: 'Chogan को ऐप की तरह इंस्टॉल करें', installNow: 'इंस्टॉल करें',
      confirm: 'पक्का करें', done: 'ठीक है', next: 'आगे', skip: 'छोड़ें',
      start: 'शुरू करें', pause: 'रोकें', resumeGame: 'जारी रखें', restart: 'फिर से शुरू',
      quit: 'मेन्यू पर जाएँ', help: 'मदद', share: 'शेयर करें', copied: 'क्लिपबोर्ड पर कॉपी हो गया', imageSaved: 'आपकी गैलरी में सहेजा गया',
      best: 'सर्वश्रेष्ठ', score: 'स्कोर', time: 'समय', coins: 'सिक्के',
      newBadge: 'नया', continueBadge: 'जारी रखें', todayChallenge: 'रोज़ की चुनौती',
      todayChallengeSub: 'हर दिन एक नई पहेली, सबके लिए एक जैसी',
      won: 'आप जीत गए', lost: 'आप हार गए', finished: 'पूरा हुआ',
      earned: 'आपने कमाए', weeklyPoints: 'हफ़्ते के अंक', tier: 'श्रेणी',
      promoted: 'ऊपर पहुँचे', demoted: 'नीचे आए', stayed: 'श्रेणी बनी रही',
      bronze: 'कांस्य', silver: 'रजत', gold: 'स्वर्ण', diamond: 'हीरा', legend: 'दिग्गज',
      seasonEnds: 'सीज़न ख़त्म होने में', days: 'दि', hours: 'घं', minutes: 'मि',
      rank: 'स्थान', points: 'अंक', you: 'आप',
      playIn: 'Play Games: {name}', playOut: 'Play Games: साइन इन नहीं', playSignIn: 'साइन इन करें',
      offlineRivals: 'ऑफ़लाइन विरोधी, इसी डिवाइस पर बने',
      playBoard: 'हफ़्ते की लीडरबोर्ड', playBoardIn: 'Google Play Games के असली खिलाड़ी। इस हफ़्ते के आपके अंक वहाँ भेजे जाते हैं।', playBoardOut: 'असली खिलाड़ी देखने के लिए Play Games में साइन इन करें।', playSeeAll: 'Play Games में सब देखें', playBoardEmpty: 'इस हफ़्ते अभी कोई स्कोर नहीं।',
      streak: 'लगातार', dayStreak: 'दिन लगातार', locked: 'बंद',
      unlockedAt: 'खुला', totalPlays: 'खेल', playTime: 'खेलने का समय', thisWeek: 'इस हफ़्ते', lastWeek: 'पिछले हफ़्ते', weekMinutes: 'खेलने का समय (मिनट)', weekWins: 'जीत', weekDays: 'खेले गए दिन', weekGames: 'अलग-अलग खेल',
      language: 'भाषा', theme: 'थीम', themeAuto: 'अपने-आप', themeLight: 'हल्की', themeDark: 'गहरी', motion: 'एनिमेशन', motionAuto: 'अपने-आप', motionOn: 'चालू', motionOff: 'बंद',
      colors: 'रंग-योजना', colorsDefault: 'सामान्य', colorsPaper: 'गर्म काग़ज़', colorsSlate: 'ठंडा स्लेटी', colorsForest: 'जंगल', colorsRose: 'गुलाबी', colorsContrast: 'उच्च कंट्रास्ट', colorsEink: 'ई-इंक',
      pattern: 'मेनू की पृष्ठभूमि', patternNone: 'सादा', patternDots: 'बिंदु', patternStripes: 'धारियाँ', patternLattice: 'तिरछी जाली', patternGrid: 'चौखाना', patternWaves: 'लहरें', patternRings: 'छल्ले',
      sfx: 'ध्वनि प्रभाव', music: 'संगीत', haptics: 'कंपन', keepAwake: 'स्क्रीन चालू रखें',
      resetGame: 'खेल का डेटा मिटाएँ', resetAsk: 'इस खेल का सारा डेटा मिटा दें?',
      resetWarn: 'यह वापस नहीं हो सकता।', resetDone: 'मिटा दिया',
      about: 'परिचय', version: 'संस्करण', source: 'सोर्स कोड', commitHash: 'कमिट', license: 'लाइसेंस',
      issuesList: 'शिकायतें और सुझाव', reportForm: 'समस्या या सुझाव भेजें', reportNote: 'हमारा फ़ॉर्म ब्राउज़र में खुलता है और आपकी शिकायत या सुझाव हम तक पहुँचाता है।',
      aboutText: 'मुफ़्त, ओपन सोर्स, बिना विज्ञापन, बिना ट्रैकर, पूरी तरह ऑफ़लाइन।',
      aboutMade: 'Chogan को एक ही व्यक्ति बनाता और सँभालता है; कोड, अनुवाद और चित्रों में AI टूल्स की काफ़ी मदद ली जाती है।',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'मुफ़्त, बिना विज्ञापन, बिना इन-ऐप ख़रीद। हर खेल ऑफ़लाइन भी चलता है।',
      name: 'नाम', country: 'देश', optional: 'वैकल्पिक',
      hint: 'संकेत', hints: 'संकेत', notEnoughCoins: 'सिक्के कम हैं', hintUsed: 'संकेत लिया',
      coinsEarned: 'सिक्के मिले', playToEarn: 'सिक्के कमाने के लिए एक दौर खेलें',
      originT: 'उत्पत्ति', wikipedia: 'विकिपीडिया', keyboard: 'कीबोर्ड', difficulty: 'कठिनाई',
      fullscreen: 'पूरी स्क्रीन', exitFullscreen: 'पूरी स्क्रीन से बाहर',
      easy: 'आसान', medium: 'मध्यम', hard: 'कठिन', expert: 'विशेषज्ञ',
      today: 'आज', dailyDone: 'आज पूरा किया', dailyOpen: 'अभी नहीं खेला',
      emptyDaily: 'इस दिन का कुछ दर्ज नहीं', noAchievements: 'अभी कोई पुरस्कार नहीं',
      sun: 'र', mon: 'सो', tue: 'मं', wed: 'बु', thu: 'गु', fri: 'शु', sat: 'श',
      unlocks: 'थीम और किरदार', unlockCost: 'खोलें', owned: 'खुला हुआ', apply: 'चुनें',
      tutorial: 'कैसे खेलें', gotIt: 'समझ आ गया', stars: 'सितारे'
    },
    ru: {
      pnSeat: 'Игрок {n}', pnRename: 'Имя игрока {n}', pnShared: 'Это имя сохранится для этого места во всех играх.',
      profWho: 'Кто играет?', profTitle: 'Игроки на этом устройстве', profHint: 'У каждого игрока свой прогресс, монеты и настройки. Твои останутся как есть.', profAdd: 'Добавить игрока', profSwitch: 'Сменить', profNow: 'Сейчас играет', profRename: 'Изменить имя', profDelete: 'Удалить',
      profDelAsk: 'Удалить: {name}?', profDelWarn: 'Весь прогресс, монеты и настройки этого игрока на этом устройстве будут стёрты. Отменить это нельзя.', profCloud: 'В аккаунте Play Игр сохраняется прогресс только первого игрока.', profFail: 'Игрок не добавлен: память заполнена.', profFull: 'Не сохранено: память заполнена.',
      appName: 'Chogan', home: 'Главная', daily: 'Задание дня', league: 'Лига',
      achievements: 'Награды', profile: 'Профиль', settings: 'Настройки',
      play: 'Играть', resume: 'Продолжить', newGame: 'Новая игра', again: 'Ещё раз',
      cardBack: 'Рубашка карт', backCarpet: 'Ковёр', backTermeh: 'Терме', cardSpeed: 'Скорость', speedSlow: 'Медленно', speedNormal: 'Обычно', speedFast: 'Быстро', fourColor: 'Четырёхцветная колода',
      faceToFace: 'Лицом к лицу', // #1802: the shared Face to face switch in a two-player game's gear
      duoPhones: 'Два телефона', duoHost: 'Создать', duoJoin: 'Подключиться', duoPick: 'Один телефон создаёт игру, другой подключается.', duoSearching: 'Ищем другой телефон…', duoConnected: 'Подключено', duoLost: 'Связь потеряна; ищем снова…', duoMismatch: 'На телефонах разные версии; обнови оба', duoError: 'Не удалось подключиться; попробуй ещё раз', duoPermission: 'Нет разрешения на доступ к устройствам поблизости: Настройки → Приложения → Chogan Plus → Разрешения', duoBluetooth: 'Bluetooth выключен; включи его и попробуй ещё раз',
      seatOne: 'Игрок 1',
      menu: 'Меню', back: 'Назад', undo: 'Отменить', close: 'Закрыть', cancel: 'Отмена', result: 'Итог', seeBoard: 'Посмотреть доску',
      saveImage: 'Сохранить картинку', copyText: 'Копировать текст',
      updateReady: 'Новая версия готова', updateNow: 'Обновить',
      updRow: 'Обновления', updCheck: 'Проверить обновления', updChecking: 'Проверка…', updLatest: 'У вас последняя версия.', updNew: 'Доступна новая версия.', updFailed: 'Не удалось проверить обновления. Попробуйте ещё раз.', updDownloading: 'Новая версия ещё загружается. Попробуйте через минуту.',
      updStore: 'Открыть страницу в магазине', updStoreNote: 'Это установленная у вас версия. Откройте страницу приложения, чтобы узнать, есть ли новая.',
      installReady: 'Установить Chogan как приложение', installNow: 'Установить',
      confirm: 'Подтвердить', done: 'ОК', next: 'Далее', skip: 'Пропустить',
      start: 'Начать', pause: 'Пауза', resumeGame: 'Продолжить', restart: 'Заново',
      quit: 'Выйти в меню', help: 'Помощь', share: 'Поделиться', copied: 'Скопировано в буфер обмена', imageSaved: 'Сохранено в галерею',
      best: 'Рекорд', score: 'Очки', time: 'Время', coins: 'Монеты',
      newBadge: 'Новое', continueBadge: 'Продолжить', todayChallenge: 'Задание дня',
      todayChallengeSub: 'Каждый день новая головоломка, одна для всех',
      won: 'Победа', lost: 'Поражение', finished: 'Готово',
      earned: 'Получено', weeklyPoints: 'Очки за неделю', tier: 'Лига',
      promoted: 'Повышение', demoted: 'Понижение', stayed: 'Лига сохранена',
      bronze: 'Бронза', silver: 'Серебро', gold: 'Золото', diamond: 'Алмаз', legend: 'Легенда',
      seasonEnds: 'До конца сезона', days: 'д', hours: 'ч', minutes: 'мин',
      rank: 'Место', points: 'Очки', you: 'Вы',
      playIn: 'Play Игры: {name}', playOut: 'Play Игры: вход не выполнен', playSignIn: 'Войти',
      offlineRivals: 'Офлайн-соперники, созданные на этом устройстве',
      playBoard: 'Таблица недели', playBoardIn: 'Настоящие игроки в Google Play Играх. Ваши очки за неделю отправляются туда.', playBoardOut: 'Войдите в Play Игры, чтобы видеть настоящих игроков.', playSeeAll: 'Всё в Play Играх', playBoardEmpty: 'На этой неделе результатов пока нет.',
      streak: 'Серия', dayStreak: 'дн. подряд', locked: 'Закрыто',
      unlockedAt: 'Получено', totalPlays: 'Игры', playTime: 'Время в игре', thisWeek: 'Эта неделя', lastWeek: 'Прошлая неделя', weekMinutes: 'Время в игре (мин)', weekWins: 'Победы', weekDays: 'Дни игры', weekGames: 'Разные игры',
      language: 'Язык', theme: 'Тема', themeAuto: 'Авто', themeLight: 'Светлая', themeDark: 'Тёмная', motion: 'Анимация', motionAuto: 'Авто', motionOn: 'Вкл', motionOff: 'Выкл',
      colors: 'Цвета', colorsDefault: 'Стандарт', colorsPaper: 'Тёплая бумага', colorsSlate: 'Холодный сланец', colorsForest: 'Лес', colorsRose: 'Роза', colorsContrast: 'Высокий контраст', colorsEink: 'Электронные чернила',
      pattern: 'Фон меню', patternNone: 'Без узора', patternDots: 'Точки', patternStripes: 'Полосы', patternLattice: 'Решётка', patternGrid: 'Сетка', patternWaves: 'Волны', patternRings: 'Кольца',
      sfx: 'Звуки', music: 'Музыка', haptics: 'Вибрация', keepAwake: 'Не гасить экран',
      resetGame: 'Сбросить данные игры', resetAsk: 'Стереть все данные этой игры?',
      resetWarn: 'Это нельзя отменить.', resetDone: 'Стёрто',
      about: 'О приложении', version: 'Версия', source: 'Исходный код', commitHash: 'коммит', license: 'Лицензия',
      issuesList: 'Отчёты и предложения', reportForm: 'Сообщить о проблеме или идее', reportNote: 'Наша форма откроется в браузере и отправит нам ваш отчёт или идею.',
      aboutText: 'Бесплатно, открытый код, без рекламы, без трекеров, полностью офлайн.',
      aboutMade: 'Chogan придумывает и поддерживает один человек, которому в коде, переводах и графике очень помогают инструменты ИИ.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Бесплатно, без рекламы и встроенных покупок. Все игры работают и офлайн.',
      name: 'Имя', country: 'Страна', optional: 'необязательно',
      hint: 'Подсказка', hints: 'Подсказки', notEnoughCoins: 'Не хватает монет', hintUsed: 'Подсказка использована',
      coinsEarned: 'получено монет', playToEarn: 'Сыграйте партию, чтобы получить монеты',
      originT: 'Происхождение', wikipedia: 'Википедия', keyboard: 'Клавиатура', difficulty: 'Сложность',
      fullscreen: 'Во весь экран', exitFullscreen: 'Выйти из полноэкранного режима',
      easy: 'Легко', medium: 'Средне', hard: 'Сложно', expert: 'Эксперт',
      today: 'Сегодня', dailyDone: 'Сегодня пройдено', dailyOpen: 'Ещё не сыграно',
      emptyDaily: 'За этот день ничего нет', noAchievements: 'Наград пока нет',
      sun: 'Вс', mon: 'Пн', tue: 'Вт', wed: 'Ср', thu: 'Чт', fri: 'Пт', sat: 'Сб',
      unlocks: 'Темы и персонажи', unlockCost: 'Открыть', owned: 'Открыто', apply: 'Выбрать',
      tutorial: 'Как играть', gotIt: 'Понятно', stars: 'звёзды'
    },
    pt: {
      pnSeat: 'Jogador {n}', pnRename: 'Nome do jogador {n}', pnShared: 'Este nome fica para este lugar em todos os jogos.',
      profWho: 'Quem está jogando?', profTitle: 'Jogadores neste aparelho', profHint: 'Cada jogador tem seu próprio progresso, moedas e ajustes. Os seus ficam como estão.', profAdd: 'Adicionar jogador', profSwitch: 'Trocar', profNow: 'Jogando agora', profRename: 'Mudar o nome', profDelete: 'Excluir',
      profDelAsk: 'Excluir {name}?', profDelWarn: 'Todo o progresso, as moedas e os ajustes deste jogador neste aparelho serão apagados. Não dá para desfazer.', profCloud: 'Só o progresso do primeiro jogador é salvo na sua conta do Play Games.', profFail: 'O jogador não foi adicionado: o armazenamento está cheio.', profFull: 'Não foi salvo: o armazenamento está cheio.',
      appName: 'Chogan', home: 'Início', daily: 'Diário', league: 'Liga',
      achievements: 'Conquistas', profile: 'Perfil', settings: 'Configurações',
      play: 'Jogar', resume: 'Continuar', newGame: 'Novo jogo', again: 'De novo',
      cardBack: 'Verso das cartas', backCarpet: 'Tapete', backTermeh: 'Termeh', cardSpeed: 'Velocidade', speedSlow: 'Lenta', speedNormal: 'Normal', speedFast: 'Rápida', fourColor: 'Baralho de quatro cores',
      faceToFace: 'Frente a frente', // #1802: the shared Face to face switch in a two-player game's gear
      duoPhones: 'Dois celulares', duoHost: 'Criar', duoJoin: 'Entrar', duoPick: 'Um celular cria a partida, o outro entra.', duoSearching: 'Procurando o outro celular…', duoConnected: 'Conectado', duoLost: 'Conexão perdida; procurando de novo…', duoMismatch: 'Os dois celulares têm versões diferentes; atualize os dois', duoError: 'Não foi possível conectar; tente de novo', duoPermission: 'A permissão de dispositivos por perto está desativada: Configurações → Apps → Chogan Plus → Permissões', duoBluetooth: 'O Bluetooth está desligado; ligue e tente de novo',
      seatOne: 'Jogador 1',
      menu: 'Menu', back: 'Voltar', undo: 'Desfazer', close: 'Fechar', cancel: 'Cancelar', result: 'Resultado', seeBoard: 'Ver o tabuleiro',
      saveImage: 'Salvar imagem', copyText: 'Copiar texto',
      updateReady: 'Uma nova versão está pronta', updateNow: 'Atualizar',
      updRow: 'Atualizações', updCheck: 'Verificar atualizações', updChecking: 'Verificando…', updLatest: 'Você está usando a versão mais recente.', updNew: 'Uma nova versão está disponível.', updFailed: 'Não foi possível verificar atualizações. Tente de novo.', updDownloading: 'A nova versão ainda está sendo baixada. Tente de novo em um minuto.',
      updStore: 'Abrir a página na loja', updStoreNote: 'Esta é a versão instalada. Abra a página do app para ver se existe uma mais nova.',
      installReady: 'Instale o Chogan como app', installNow: 'Instalar',
      confirm: 'Confirmar', done: 'OK', next: 'Próximo', skip: 'Pular',
      start: 'Começar', pause: 'Pausar', resumeGame: 'Continuar', restart: 'Recomeçar',
      quit: 'Sair para o menu', help: 'Ajuda', share: 'Compartilhar', copied: 'Copiado para a área de transferência', imageSaved: 'Salva na sua galeria',
      best: 'Recorde', score: 'Pontos', time: 'Tempo', coins: 'Moedas',
      newBadge: 'Novo', continueBadge: 'Continuar', todayChallenge: 'Desafio diário',
      todayChallengeSub: 'Um desafio novo todo dia, igual para todo mundo',
      won: 'Você venceu', lost: 'Você perdeu', finished: 'Fim de jogo',
      earned: 'Você ganhou', weeklyPoints: 'Pontos da semana', tier: 'Divisão',
      promoted: 'Promovido', demoted: 'Rebaixado', stayed: 'Manteve a divisão',
      bronze: 'Bronze', silver: 'Prata', gold: 'Ouro', diamond: 'Diamante', legend: 'Lenda',
      seasonEnds: 'A temporada termina em', days: 'd', hours: 'h', minutes: 'min',
      rank: 'Posição', points: 'Pontos', you: 'Você',
      playIn: 'Play Games: {name}', playOut: 'Play Games: sem login', playSignIn: 'Entrar',
      offlineRivals: 'Rivais offline, criados neste aparelho',
      playBoard: 'Ranking da semana', playBoardIn: 'Jogadores reais no Google Play Games. Seus pontos da semana são enviados para lá.', playBoardOut: 'Entre no Play Games para ver jogadores reais.', playSeeAll: 'Ver tudo no Play Games', playBoardEmpty: 'Ainda não há pontuações nesta semana.',
      streak: 'Sequência', dayStreak: 'dias seguidos', locked: 'Bloqueada',
      unlockedAt: 'Desbloqueada', totalPlays: 'Partidas', playTime: 'Tempo de jogo', thisWeek: 'Esta semana', lastWeek: 'Semana passada', weekMinutes: 'Tempo de jogo (min)', weekWins: 'Vitórias', weekDays: 'Dias jogados', weekGames: 'Jogos diferentes',
      language: 'Idioma', theme: 'Tema', themeAuto: 'Automático', themeLight: 'Claro', themeDark: 'Escuro', motion: 'Animações', motionAuto: 'Automático', motionOn: 'Ligadas', motionOff: 'Desligadas',
      colors: 'Cores', colorsDefault: 'Padrão', colorsPaper: 'Papel quente', colorsSlate: 'Ardósia fria', colorsForest: 'Floresta', colorsRose: 'Rosa', colorsContrast: 'Alto contraste', colorsEink: 'Tinta eletrônica',
      pattern: 'Fundo do menu', patternNone: 'Liso', patternDots: 'Bolinhas', patternStripes: 'Listras', patternLattice: 'Treliça', patternGrid: 'Grade', patternWaves: 'Ondas', patternRings: 'Anéis',
      sfx: 'Efeitos sonoros', music: 'Música', haptics: 'Vibração', keepAwake: 'Manter a tela ligada',
      resetGame: 'Apagar dados do jogo', resetAsk: 'Apagar todos os dados deste jogo?',
      resetWarn: 'Isso não pode ser desfeito.', resetDone: 'Apagado',
      about: 'Sobre', version: 'Versão', source: 'Código-fonte', commitHash: 'commit', license: 'Licença',
      issuesList: 'Relatos e sugestões', reportForm: 'Relatar um problema ou ideia', reportNote: 'Nosso formulário abre no navegador e nos envia seu relato ou ideia.',
      aboutText: 'Grátis, código aberto, sem anúncios, sem rastreadores, totalmente offline.',
      aboutMade: 'O Chogan é criado e mantido por uma só pessoa, com muita ajuda de ferramentas de IA no código, nas traduções e nas artes.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Grátis, sem anúncios, sem compras no app. Todos os jogos também funcionam offline.',
      name: 'Nome', country: 'País', optional: 'opcional',
      hint: 'Dica', hints: 'Dicas', notEnoughCoins: 'Moedas insuficientes', hintUsed: 'Dica usada',
      coinsEarned: 'moedas ganhas', playToEarn: 'Jogue uma partida para ganhar moedas',
      originT: 'Origem', wikipedia: 'Wikipédia', keyboard: 'Teclado', difficulty: 'Dificuldade',
      fullscreen: 'Tela cheia', exitFullscreen: 'Sair da tela cheia',
      easy: 'Fácil', medium: 'Médio', hard: 'Difícil', expert: 'Especialista',
      today: 'Hoje', dailyDone: 'Feito hoje', dailyOpen: 'Ainda não jogado',
      emptyDaily: 'Nada registrado neste dia', noAchievements: 'Nenhuma conquista ainda',
      sun: 'D', mon: 'S', tue: 'T', wed: 'Q', thu: 'Q', fri: 'S', sat: 'S',
      unlocks: 'Temas e personagens', unlockCost: 'Desbloquear', owned: 'Desbloqueado', apply: 'Escolher',
      tutorial: 'Como jogar', gotIt: 'Entendi', stars: 'estrelas'
    },
    it: {
      pnSeat: 'Giocatore {n}', pnRename: 'Nome del giocatore {n}', pnShared: 'Questo nome resta a questo posto in tutti i giochi.',
      profWho: 'Chi gioca?', profTitle: 'Giocatori su questo dispositivo', profHint: 'Ogni giocatore ha i suoi progressi, monete e impostazioni. I tuoi restano come sono.', profAdd: 'Aggiungi un giocatore', profSwitch: 'Cambia', profNow: 'Sta giocando', profRename: 'Cambia nome', profDelete: 'Elimina',
      profDelAsk: 'Eliminare {name}?', profDelWarn: 'Tutti i progressi, le monete e le impostazioni di questo giocatore su questo dispositivo verranno cancellati. Non si può annullare.', profCloud: 'Solo i progressi del primo giocatore vengono salvati nel tuo account Play Giochi.', profFail: 'Giocatore non aggiunto: la memoria è piena.', profFull: 'Non salvato: la memoria è piena.',
      appName: 'Chogan', home: 'Home', daily: 'Del giorno', league: 'Lega',
      achievements: 'Traguardi', profile: 'Profilo', settings: 'Impostazioni',
      play: 'Gioca', resume: 'Riprendi', newGame: 'Nuova partita', again: 'Ancora',
      cardBack: 'Dorso delle carte', backCarpet: 'Tappeto', backTermeh: 'Termeh', cardSpeed: 'Velocità', speedSlow: 'Lenta', speedNormal: 'Normale', speedFast: 'Veloce', fourColor: 'Mazzo a quattro colori',
      faceToFace: 'Faccia a faccia', // #1802: the shared Face to face switch in a two-player game's gear
      duoPhones: 'Due telefoni', duoHost: 'Crea', duoJoin: 'Entra', duoPick: 'Un telefono crea la partita, l’altro entra.', duoSearching: 'Cerco l’altro telefono…', duoConnected: 'Connesso', duoLost: 'Connessione persa; cerco di nuovo…', duoMismatch: 'I due telefoni hanno versioni diverse; aggiornali entrambi', duoError: 'Impossibile connettersi; riprova', duoPermission: 'Il permesso per i dispositivi nelle vicinanze è disattivato: Impostazioni → App → Chogan Plus → Autorizzazioni', duoBluetooth: 'Il Bluetooth è spento; accendilo e riprova',
      seatOne: 'Giocatore 1',
      menu: 'Menu', back: 'Indietro', undo: 'Annulla', close: 'Chiudi', cancel: 'Annulla', result: 'Risultato', seeBoard: 'Guarda il tavolo',
      saveImage: 'Salva immagine', copyText: 'Copia testo',
      updateReady: 'È pronta una nuova versione', updateNow: 'Aggiorna',
      updRow: 'Aggiornamenti', updCheck: 'Cerca aggiornamenti', updChecking: 'Controllo…', updLatest: 'Hai la versione più recente.', updNew: 'È disponibile una nuova versione.', updFailed: 'Impossibile cercare aggiornamenti. Riprova.', updDownloading: 'La nuova versione si sta ancora scaricando. Riprova tra un minuto.',
      updStore: 'Apri la pagina dello store', updStoreNote: 'Questa è la versione installata. Apri la pagina dell’app per vedere se ce n’è una più recente.',
      installReady: 'Installa Chogan come app', installNow: 'Installa',
      confirm: 'Conferma', done: 'OK', next: 'Avanti', skip: 'Salta',
      start: 'Inizia', pause: 'Pausa', resumeGame: 'Riprendi', restart: 'Ricomincia',
      quit: 'Torna al menu', help: 'Aiuto', share: 'Condividi', copied: 'Copiato negli appunti', imageSaved: 'Salvata nella galleria',
      best: 'Record', score: 'Punti', time: 'Tempo', coins: 'Monete',
      newBadge: 'Nuovo', continueBadge: 'Riprendi', todayChallenge: 'Sfida del giorno',
      todayChallengeSub: 'Un puzzle nuovo ogni giorno, uguale per tutti',
      won: 'Hai vinto', lost: 'Hai perso', finished: 'Finito',
      earned: 'Hai guadagnato', weeklyPoints: 'Punti settimanali', tier: 'Divisione',
      promoted: 'Promosso', demoted: 'Retrocesso', stayed: 'Divisione mantenuta',
      bronze: 'Bronzo', silver: 'Argento', gold: 'Oro', diamond: 'Diamante', legend: 'Leggenda',
      seasonEnds: 'La stagione finisce tra', days: 'g', hours: 'h', minutes: 'min',
      rank: 'Posizione', points: 'Punti', you: 'Tu',
      playIn: 'Play Games: {name}', playOut: 'Play Games: accesso non effettuato', playSignIn: 'Accedi',
      offlineRivals: 'Rivali offline, generati su questo dispositivo',
      playBoard: 'Classifica settimanale', playBoardIn: 'Giocatori reali su Google Play Games. I tuoi punti della settimana vengono inviati lì.', playBoardOut: 'Accedi a Play Games per vedere i giocatori reali.', playSeeAll: 'Vedi tutto in Play Games', playBoardEmpty: 'Ancora nessun punteggio questa settimana.',
      streak: 'Serie', dayStreak: 'giorni di fila', locked: 'Bloccato',
      unlockedAt: 'Sbloccato', totalPlays: 'Partite', playTime: 'Tempo di gioco', thisWeek: 'Questa sett.', lastWeek: 'Sett. scorsa', weekMinutes: 'Tempo di gioco (min)', weekWins: 'Vittorie', weekDays: 'Giorni di gioco', weekGames: 'Giochi diversi',
      language: 'Lingua', theme: 'Tema', themeAuto: 'Automatico', themeLight: 'Chiaro', themeDark: 'Scuro', motion: 'Animazioni', motionAuto: 'Automatiche', motionOn: 'Attive', motionOff: 'Disattivate',
      colors: 'Colori', colorsDefault: 'Predefiniti', colorsPaper: 'Carta calda', colorsSlate: 'Ardesia fredda', colorsForest: 'Foresta', colorsRose: 'Rosa', colorsContrast: 'Alto contrasto', colorsEink: 'Inchiostro elettronico',
      pattern: 'Sfondo del menu', patternNone: 'Tinta unita', patternDots: 'Pois', patternStripes: 'Righe', patternLattice: 'Graticcio', patternGrid: 'Griglia', patternWaves: 'Onde', patternRings: 'Anelli',
      sfx: 'Effetti sonori', music: 'Musica', haptics: 'Vibrazione', keepAwake: 'Schermo sempre acceso',
      resetGame: 'Cancella i dati del gioco', resetAsk: 'Cancellare tutti i dati di questo gioco?',
      resetWarn: 'L’operazione non si può annullare.', resetDone: 'Cancellato',
      about: 'Informazioni', version: 'Versione', source: 'Codice sorgente', commitHash: 'commit', license: 'Licenza',
      issuesList: 'Segnalazioni e proposte', reportForm: 'Segnala un problema o un’idea', reportNote: 'Il nostro modulo si apre nel browser e ci invia la tua segnalazione o idea.',
      aboutText: 'Gratis, open source, senza pubblicità né tracciamento, completamente offline.',
      aboutMade: 'Chogan è progettato e curato da una sola persona, con un grande aiuto di strumenti di IA per codice, traduzioni e grafica.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Gratis, senza pubblicità né acquisti in-app. Tutti i giochi funzionano anche offline.',
      name: 'Nome', country: 'Paese', optional: 'facoltativo',
      hint: 'Suggerimento', hints: 'Suggerimenti', notEnoughCoins: 'Monete insufficienti', hintUsed: 'Suggerimento usato',
      coinsEarned: 'monete guadagnate', playToEarn: 'Gioca una partita per guadagnare monete',
      originT: 'Origine', wikipedia: 'Wikipedia', keyboard: 'Tastiera', difficulty: 'Difficoltà',
      fullscreen: 'Schermo intero', exitFullscreen: 'Esci da schermo intero',
      easy: 'Facile', medium: 'Medio', hard: 'Difficile', expert: 'Esperto',
      today: 'Oggi', dailyDone: 'Fatta oggi', dailyOpen: 'Non ancora giocata',
      emptyDaily: 'Niente registrato in questo giorno', noAchievements: 'Ancora nessun traguardo',
      sun: 'D', mon: 'L', tue: 'M', wed: 'M', thu: 'G', fri: 'V', sat: 'S',
      unlocks: 'Temi e personaggi', unlockCost: 'Sblocca', owned: 'Sbloccato', apply: 'Scegli',
      tutorial: 'Come si gioca', gotIt: 'Ho capito', stars: 'stelle'
    },
    el: {
      pnSeat: 'Παίκτης {n}', pnRename: 'Όνομα παίκτη {n}', pnShared: 'Αυτό το όνομα μένει σε αυτή τη θέση σε όλα τα παιχνίδια.',
      profWho: 'Ποιος παίζει;', profTitle: 'Παίκτες σε αυτή τη συσκευή', profHint: 'Κάθε παίκτης έχει τη δική του πρόοδο, νομίσματα και ρυθμίσεις. Τα δικά σου μένουν όπως είναι.', profAdd: 'Προσθήκη παίκτη', profSwitch: 'Αλλαγή', profNow: 'Παίζει τώρα', profRename: 'Αλλαγή ονόματος', profDelete: 'Διαγραφή',
      profDelAsk: 'Διαγραφή: {name};', profDelWarn: 'Όλη η πρόοδος, τα νομίσματα και οι ρυθμίσεις αυτού του παίκτη θα σβηστούν από αυτή τη συσκευή. Δεν αναιρείται.', profCloud: 'Στον λογαριασμό σου Play Games αποθηκεύεται μόνο η πρόοδος του πρώτου παίκτη.', profFail: 'Ο παίκτης δεν προστέθηκε: ο χώρος αποθήκευσης είναι γεμάτος.', profFull: 'Δεν αποθηκεύτηκε: ο χώρος αποθήκευσης είναι γεμάτος.',
      appName: 'Chogan', home: 'Αρχική', daily: 'Ημερήσια', league: 'Λίγκα',
      achievements: 'Διακρίσεις', profile: 'Προφίλ', settings: 'Ρυθμίσεις',
      play: 'Παίξε', resume: 'Συνέχεια', newGame: 'Νέο παιχνίδι', again: 'Ξανά',
      cardBack: 'Πλάτη φύλλων', backCarpet: 'Χαλί', backTermeh: 'Τερμέχ', cardSpeed: 'Ταχύτητα', speedSlow: 'Αργή', speedNormal: 'Κανονική', speedFast: 'Γρήγορη', fourColor: 'Τετράχρωμη τράπουλα',
      faceToFace: 'Αντικριστά', // #1802: the shared Face to face switch in a two-player game's gear
      duoPhones: 'Δύο κινητά', duoHost: 'Δημιουργία', duoJoin: 'Συμμετοχή', duoPick: 'Το ένα κινητό δημιουργεί, το άλλο συμμετέχει.', duoSearching: 'Αναζήτηση του άλλου κινητού…', duoConnected: 'Συνδέθηκε', duoLost: 'Η σύνδεση χάθηκε· ξαναψάχνω…', duoMismatch: 'Τα δύο κινητά έχουν διαφορετικές εκδόσεις· ενημέρωσε και τα δύο', duoError: 'Δεν έγινε σύνδεση· δοκίμασε ξανά', duoPermission: 'Η άδεια για κοντινές συσκευές είναι απενεργοποιημένη: Ρυθμίσεις → Εφαρμογές → Chogan Plus → Άδειες', duoBluetooth: 'Το Bluetooth είναι κλειστό· άνοιξέ το και δοκίμασε ξανά',
      seatOne: 'Παίκτης 1',
      menu: 'Μενού', back: 'Πίσω', undo: 'Αναίρεση', close: 'Κλείσιμο', cancel: 'Άκυρο', result: 'Αποτέλεσμα', seeBoard: 'Δες το ταμπλό',
      saveImage: 'Αποθήκευση εικόνας', copyText: 'Αντιγραφή κειμένου',
      updateReady: 'Μια νέα έκδοση είναι έτοιμη', updateNow: 'Ενημέρωση',
      updRow: 'Ενημερώσεις', updCheck: 'Έλεγχος για ενημερώσεις', updChecking: 'Έλεγχος…', updLatest: 'Έχεις την τελευταία έκδοση.', updNew: 'Υπάρχει νέα έκδοση.', updFailed: 'Δεν ήταν δυνατός ο έλεγχος για ενημερώσεις. Δοκίμασε ξανά.', updDownloading: 'Η νέα έκδοση κατεβαίνει ακόμα. Δοκίμασε ξανά σε ένα λεπτό.',
      updStore: 'Άνοιξε τη σελίδα στο κατάστημα', updStoreNote: 'Αυτή είναι η έκδοση που έχεις εγκαταστήσει. Άνοιξε τη σελίδα της εφαρμογής για να δεις αν υπάρχει νεότερη.',
      installReady: 'Εγκατάστησε το Chogan ως εφαρμογή', installNow: 'Εγκατάσταση',
      confirm: 'Επιβεβαίωση', done: 'OK', next: 'Επόμενο', skip: 'Παράλειψη',
      start: 'Έναρξη', pause: 'Παύση', resumeGame: 'Συνέχεια', restart: 'Από την αρχή',
      quit: 'Έξοδος στο μενού', help: 'Βοήθεια', share: 'Κοινοποίηση', copied: 'Αντιγράφηκε στο πρόχειρο', imageSaved: 'Αποθηκεύτηκε στη συλλογή σου',
      best: 'Ρεκόρ', score: 'Σκορ', time: 'Χρόνος', coins: 'Κέρματα',
      newBadge: 'Νέο', continueBadge: 'Συνέχεια', todayChallenge: 'Ημερήσια πρόκληση',
      todayChallengeSub: 'Ένας νέος γρίφος κάθε μέρα, ίδιος για όλους',
      won: 'Κέρδισες', lost: 'Έχασες', finished: 'Τέλος',
      earned: 'Κέρδισες', weeklyPoints: 'Πόντοι εβδομάδας', tier: 'Κατηγορία',
      promoted: 'Ανέβηκες', demoted: 'Υποβιβάστηκες', stayed: 'Κράτησες την κατηγορία σου',
      bronze: 'Χάλκινη', silver: 'Ασημένια', gold: 'Χρυσή', diamond: 'Διαμαντένια', legend: 'Θρύλος',
      seasonEnds: 'Η σεζόν τελειώνει σε', days: 'ημ', hours: 'ώ', minutes: 'λ',
      rank: 'Θέση', points: 'Πόντοι', you: 'Εσύ',
      playIn: 'Play Games: {name}', playOut: 'Play Games: δεν έχεις συνδεθεί', playSignIn: 'Σύνδεση',
      offlineRivals: 'Αντίπαλοι εκτός σύνδεσης, φτιαγμένοι σε αυτή τη συσκευή',
      playBoard: 'Εβδομαδιαία κατάταξη', playBoardIn: 'Πραγματικοί παίκτες στο Google Play Games. Οι πόντοι σου αυτής της εβδομάδας στέλνονται εκεί.', playBoardOut: 'Συνδέσου στο Play Games για να δεις πραγματικούς παίκτες.', playSeeAll: 'Δες τα όλα στο Play Games', playBoardEmpty: 'Κανένα σκορ ακόμα αυτή την εβδομάδα.',
      streak: 'Σερί', dayStreak: 'μέρες στη σειρά', locked: 'Κλειδωμένο',
      unlockedAt: 'Ξεκλειδώθηκε', totalPlays: 'Παιχνίδια', playTime: 'Χρόνος παιχνιδιού', thisWeek: 'Αυτή την εβδ.', lastWeek: 'Προηγ. εβδ.', weekMinutes: 'Χρόνος παιχνιδιού (λεπτά)', weekWins: 'Νίκες', weekDays: 'Μέρες παιχνιδιού', weekGames: 'Διαφορετικά παιχνίδια',
      language: 'Γλώσσα', theme: 'Θέμα', themeAuto: 'Αυτόματο', themeLight: 'Φωτεινό', themeDark: 'Σκοτεινό', motion: 'Κινήσεις', motionAuto: 'Αυτόματα', motionOn: 'Ναι', motionOff: 'Όχι',
      colors: 'Χρώματα', colorsDefault: 'Προεπιλογή', colorsPaper: 'Ζεστό χαρτί', colorsSlate: 'Ψυχρός σχιστόλιθος', colorsForest: 'Δάσος', colorsRose: 'Τριαντάφυλλο', colorsContrast: 'Υψηλή αντίθεση', colorsEink: 'Ηλεκτρονικό μελάνι',
      pattern: 'Φόντο μενού', patternNone: 'Απλό', patternDots: 'Πουά', patternStripes: 'Ρίγες', patternLattice: 'Δικτυωτό', patternGrid: 'Πλέγμα', patternWaves: 'Κύματα', patternRings: 'Κύκλοι',
      sfx: 'Ηχητικά εφέ', music: 'Μουσική', haptics: 'Δόνηση', keepAwake: 'Οθόνη πάντα αναμμένη',
      resetGame: 'Διαγραφή δεδομένων παιχνιδιού', resetAsk: 'Να διαγραφούν όλα τα δεδομένα αυτού του παιχνιδιού;',
      resetWarn: 'Δεν αναιρείται.', resetDone: 'Διαγράφηκαν',
      about: 'Σχετικά', version: 'Έκδοση', source: 'Πηγαίος κώδικας', commitHash: 'commit', license: 'Άδεια',
      issuesList: 'Αναφορές και προτάσεις', reportForm: 'Ανάφερε ένα πρόβλημα ή μια ιδέα', reportNote: 'Η φόρμα μας ανοίγει στον περιηγητή και μας στέλνει την αναφορά ή την ιδέα σου.',
      aboutText: 'Δωρεάν, ανοιχτού κώδικα, χωρίς διαφημίσεις και ιχνηλάτες, πλήρως εκτός σύνδεσης.',
      aboutMade: 'Το Chogan το σχεδιάζει και το συντηρεί ένα άτομο, με μεγάλη βοήθεια από εργαλεία τεχνητής νοημοσύνης στον κώδικα, τις μεταφράσεις και τα γραφικά.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Δωρεάν, χωρίς διαφημίσεις και αγορές μέσα στην εφαρμογή. Κάθε παιχνίδι λειτουργεί και εκτός σύνδεσης.',
      name: 'Όνομα', country: 'Χώρα', optional: 'προαιρετικό',
      hint: 'Υπόδειξη', hints: 'Υποδείξεις', notEnoughCoins: 'Δεν φτάνουν τα κέρματα', hintUsed: 'Χρησιμοποιήθηκε υπόδειξη',
      coinsEarned: 'κέρματα κερδισμένα', playToEarn: 'Παίξε έναν γύρο για να κερδίσεις κέρματα',
      originT: 'Προέλευση', wikipedia: 'Βικιπαίδεια', keyboard: 'Πληκτρολόγιο', difficulty: 'Δυσκολία',
      fullscreen: 'Πλήρης οθόνη', exitFullscreen: 'Έξοδος από πλήρη οθόνη',
      easy: 'Εύκολο', medium: 'Μέτριο', hard: 'Δύσκολο', expert: 'Έμπειρος',
      today: 'Σήμερα', dailyDone: 'Έγινε σήμερα', dailyOpen: 'Δεν παίχτηκε ακόμα',
      emptyDaily: 'Τίποτα καταγεγραμμένο αυτή τη μέρα', noAchievements: 'Καμία διάκριση ακόμα',
      sun: 'Κ', mon: 'Δ', tue: 'Τ', wed: 'Τ', thu: 'Π', fri: 'Π', sat: 'Σ',
      unlocks: 'Θέματα και χαρακτήρες', unlockCost: 'Ξεκλείδωμα', owned: 'Ξεκλείδωτο', apply: 'Επιλογή',
      tutorial: 'Πώς παίζεται', gotIt: 'Κατάλαβα', stars: 'αστέρια'
    },
    zh: {
      pnSeat: '玩家{n}', pnRename: '玩家{n}的名字', pnShared: '这个名字会在所有游戏中用于这个座位。',
      profWho: '谁在玩？', profTitle: '此设备上的玩家', profHint: '每位玩家都有自己的进度、金币和设置。你的保持不变。', profAdd: '添加玩家', profSwitch: '切换', profNow: '正在玩', profRename: '修改名字', profDelete: '删除',
      profDelAsk: '删除{name}？', profDelWarn: '该玩家在此设备上的所有进度、金币和设置都会被清除，无法撤销。', profCloud: '只有第一位玩家的进度会保存到你的 Play 游戏账号。', profFail: '未能添加玩家：存储空间已满。', profFull: '未能保存：存储空间已满。',
      appName: 'Chogan', home: '主页', daily: '每日', league: '联赛',
      achievements: '成就', profile: '个人', settings: '设置',
      play: '开始', resume: '继续', newGame: '新游戏', again: '再来一局',
      cardBack: '牌背', backCarpet: '波斯地毯', backTermeh: '波斯织锦', cardSpeed: '速度', speedSlow: '慢', speedNormal: '正常', speedFast: '快', fourColor: '四色牌',
      faceToFace: '面对面', // #1802: the shared Face to face switch in a two-player game's gear
      duoPhones: '两部手机', duoHost: '主机', duoJoin: '加入', duoPick: '一部手机做主机，另一部加入。', duoSearching: '正在寻找另一部手机…', duoConnected: '已连接', duoLost: '连接已断开，正在重新寻找…', duoMismatch: '两部手机版本不同，请都更新', duoError: '无法连接，请重试', duoPermission: '未授予“附近设备”权限：设置 → 应用 → Chogan Plus → 权限', duoBluetooth: '蓝牙已关闭，请打开后重试',
      seatOne: '玩家一',
      menu: '菜单', back: '返回', undo: '撤销', close: '关闭', cancel: '取消', result: '结果', seeBoard: '查看棋盘',
      saveImage: '保存图片', copyText: '复制文字',
      updateReady: '新版本已就绪', updateNow: '更新',
      updRow: '更新', updCheck: '检查更新', updChecking: '正在检查…', updLatest: '你使用的是最新版本。', updNew: '有新版本可用。', updFailed: '无法检查更新，请重试。', updDownloading: '新版本仍在下载，请稍后再试。',
      updStore: '打开商店页面', updStoreNote: '这是你已安装的版本。打开应用页面，看看有没有更新的版本。',
      installReady: '将 Chogan 安装为应用', installNow: '安装',
      confirm: '确定', done: '好', next: '下一步', skip: '跳过',
      start: '开始', pause: '暂停', resumeGame: '继续游戏', restart: '重新开始',
      quit: '退出到菜单', help: '帮助', share: '分享', copied: '已复制到剪贴板', imageSaved: '已保存到相册',
      best: '最佳', score: '分数', time: '时间', coins: '金币',
      newBadge: '新', continueBadge: '继续', todayChallenge: '每日挑战',
      todayChallengeSub: '每天一道新题，所有人都一样',
      won: '你赢了', lost: '你输了', finished: '结束',
      earned: '你获得了', weeklyPoints: '本周积分', tier: '段位',
      promoted: '晋级', demoted: '降级', stayed: '保级',
      bronze: '青铜', silver: '白银', gold: '黄金', diamond: '钻石', legend: '传奇',
      seasonEnds: '赛季结束还有', days: '天', hours: '时', minutes: '分',
      rank: '排名', points: '积分', you: '你',
      playIn: 'Play 游戏：{name}', playOut: 'Play 游戏：未登录', playSignIn: '登录',
      offlineRivals: '离线对手，在本机生成',
      playBoard: '每周排行榜', playBoardIn: 'Google Play 游戏上的真实玩家。你本周的积分会提交到那里。', playBoardOut: '登录 Play 游戏即可看到真实玩家。', playSeeAll: '在 Play 游戏中查看全部', playBoardEmpty: '本周还没有人得分。',
      streak: '连续', dayStreak: '天连续', locked: '未解锁',
      unlockedAt: '解锁于', totalPlays: '局数', playTime: '游戏时长', thisWeek: '本周', lastWeek: '上周', weekMinutes: '游戏时长（分钟）', weekWins: '胜局', weekDays: '游戏天数', weekGames: '玩过的游戏',
      language: '语言', theme: '主题', themeAuto: '自动', themeLight: '浅色', themeDark: '深色', motion: '动画', motionAuto: '自动', motionOn: '开', motionOff: '关',
      colors: '配色', colorsDefault: '默认', colorsPaper: '暖纸', colorsSlate: '冷石板', colorsForest: '森林', colorsRose: '玫瑰', colorsContrast: '高对比度', colorsEink: '墨水屏',
      pattern: '菜单背景', patternNone: '纯色', patternDots: '圆点', patternStripes: '条纹', patternLattice: '斜格', patternGrid: '方格', patternWaves: '波浪', patternRings: '圆环',
      sfx: '音效', music: '音乐', haptics: '振动', keepAwake: '保持屏幕常亮',
      resetGame: '重置游戏数据', resetAsk: '确定清除这个游戏的全部数据？',
      resetWarn: '此操作无法撤销。', resetDone: '已清除',
      about: '关于', version: '版本', commitHash: '提交', source: '源代码', license: '许可协议',
      issuesList: '问题与建议列表', reportForm: '报告问题或提出建议', reportNote: '我们的表单会在浏览器中打开，把你的报告或建议发给我们。',
      aboutText: '免费、开源、无广告、无追踪，完全离线。',
      aboutMade: 'Chogan 由一个人设计和维护，代码、翻译和美术方面大量借助 AI 工具。',
      appNamePlus: 'Chogan Plus', aboutTextPlus: '免费、无广告、无内购。所有游戏也可离线游玩。',
      name: '名字', country: '国家', optional: '可选',
      hint: '提示', hints: '提示', notEnoughCoins: '金币不足', hintUsed: '已使用提示',
      coinsEarned: '获得金币', playToEarn: '玩一局即可获得金币',
      originT: '起源', wikipedia: '维基百科', keyboard: '键盘', difficulty: '难度',
      fullscreen: '全屏', exitFullscreen: '退出全屏',
      easy: '简单', medium: '中等', hard: '困难', expert: '专家',
      today: '今天', dailyDone: '今天已完成', dailyOpen: '还没玩',
      noAchievements: '还没有成就', emptyDaily: '这一天没有记录',
      sun: '日', mon: '一', tue: '二', wed: '三', thu: '四', fri: '五', sat: '六',
      unlocks: '主题和角色', unlockCost: '解锁', owned: '已解锁', apply: '选择',
      tutorial: '玩法', gotIt: '明白了', stars: '星'
    },
    de: {
      pnSeat: 'Spieler {n}', pnRename: 'Name von Spieler {n}', pnShared: 'Dieser Name gilt für diesen Platz in allen Spielen.',
      profWho: 'Wer spielt?', profTitle: 'Spieler auf diesem Gerät', profHint: 'Jeder Spieler hat eigenen Fortschritt, eigene Münzen und Einstellungen. Deine bleiben, wie sie sind.', profAdd: 'Spieler hinzufügen', profSwitch: 'Wechseln', profNow: 'Spielt gerade', profRename: 'Namen ändern', profDelete: 'Löschen',
      profDelAsk: '{name} löschen?', profDelWarn: 'Der ganze Fortschritt, die Münzen und die Einstellungen dieses Spielers werden von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.', profCloud: 'Nur der Fortschritt des ersten Spielers wird in deinem Play-Spiele-Konto gespeichert.', profFail: 'Spieler nicht hinzugefügt: Der Speicher ist voll.', profFull: 'Nicht gespeichert: Der Speicher ist voll.',
      appName: 'Chogan', home: 'Start', daily: 'Täglich', league: 'Liga',
      achievements: 'Erfolge', profile: 'Profil', settings: 'Einstellungen',
      play: 'Spielen', resume: 'Weiter', newGame: 'Neues Spiel', again: 'Nochmal',
      cardBack: 'Kartenrücken', backCarpet: 'Teppich', backTermeh: 'Termeh-Brokat', cardSpeed: 'Tempo', speedSlow: 'Langsam', speedNormal: 'Normal', speedFast: 'Schnell', fourColor: 'Vierfarbiges Blatt',
      faceToFace: 'Gegenüber', // #1802: the shared Face to face switch in a two-player game's gear
      duoPhones: 'Zwei Handys', duoHost: 'Gastgeber', duoJoin: 'Beitreten', duoPick: 'Ein Handy ist Gastgeber, das andere tritt bei.', duoSearching: 'Suche das andere Handy…', duoConnected: 'Verbunden', duoLost: 'Verbindung verloren; suche erneut…', duoMismatch: 'Die Handys haben verschiedene Versionen; aktualisiere beide', duoError: 'Keine Verbindung; versuche es erneut', duoPermission: 'Die Berechtigung „Geräte in der Nähe“ fehlt: Einstellungen → Apps → Chogan Plus → Berechtigungen', duoBluetooth: 'Bluetooth ist aus; schalte es ein und versuche es erneut',
      seatOne: 'Spieler 1',
      menu: 'Menü', back: 'Zurück', undo: 'Rückgängig', close: 'Schließen', cancel: 'Abbrechen', result: 'Ergebnis', seeBoard: 'Spielfeld ansehen',
      saveImage: 'Bild speichern', copyText: 'Text kopieren',
      updateReady: 'Eine neue Version ist da', updateNow: 'Aktualisieren',
      updRow: 'Updates', updCheck: 'Nach Updates suchen', updChecking: 'Wird geprüft…', updLatest: 'Du hast die neueste Version.', updNew: 'Eine neue Version ist verfügbar.', updFailed: 'Die Suche nach Updates hat nicht geklappt. Versuch es noch einmal.', updDownloading: 'Die neue Version wird noch geladen. Versuche es gleich noch einmal.',
      updStore: 'Store-Seite öffnen', updStoreNote: 'Das ist die installierte Version. Öffne die Seite der App, um zu sehen, ob es eine neuere gibt.',
      installReady: 'Chogan als App installieren', installNow: 'Installieren',
      confirm: 'Bestätigen', done: 'OK', next: 'Weiter', skip: 'Überspringen',
      start: 'Start', pause: 'Pause', resumeGame: 'Weiter', restart: 'Neu starten',
      quit: 'Zurück zum Menü', help: 'Hilfe', share: 'Teilen', copied: 'In die Zwischenablage kopiert', imageSaved: 'In der Galerie gespeichert',
      best: 'Rekord', score: 'Punkte', time: 'Zeit', coins: 'Münzen',
      newBadge: 'Neu', continueBadge: 'Weiter', todayChallenge: 'Tagesrätsel',
      todayChallengeSub: 'Jeden Tag ein neues Rätsel, für alle dasselbe',
      won: 'Gewonnen', lost: 'Verloren', finished: 'Geschafft',
      earned: 'Verdient', weeklyPoints: 'Wochenpunkte', tier: 'Stufe',
      promoted: 'Aufgestiegen', demoted: 'Abgestiegen', stayed: 'Stufe gehalten',
      bronze: 'Bronze', silver: 'Silber', gold: 'Gold', diamond: 'Diamant', legend: 'Legende',
      seasonEnds: 'Saison endet in', days: 'T', hours: 'Std', minutes: 'Min',
      rank: 'Platz', points: 'Punkte', you: 'Du',
      playIn: 'Play Spiele: {name}', playOut: 'Play Spiele: nicht angemeldet', playSignIn: 'Anmelden',
      offlineRivals: 'Offline-Gegner, auf diesem Gerät erzeugt',
      playBoard: 'Wochenrangliste', playBoardIn: 'Echte Spieler in Google Play Spiele. Deine Punkte dieser Woche werden dorthin gesendet.', playBoardOut: 'Melde dich bei Play Spiele an, um echte Spieler zu sehen.', playSeeAll: 'Alle in Play Spiele', playBoardEmpty: 'Diese Woche noch keine Punkte.',
      streak: 'Serie', dayStreak: 'Tage in Folge', locked: 'Gesperrt',
      unlockedAt: 'Freigeschaltet', totalPlays: 'Spiele', playTime: 'Spielzeit', thisWeek: 'Diese Woche', lastWeek: 'Letzte Woche', weekMinutes: 'Spielzeit (Min.)', weekWins: 'Siege', weekDays: 'Spieltage', weekGames: 'Verschiedene Spiele',
      language: 'Sprache', theme: 'Design', themeAuto: 'Auto', themeLight: 'Hell', themeDark: 'Dunkel', motion: 'Animationen', motionAuto: 'Auto', motionOn: 'An', motionOff: 'Aus',
      colors: 'Farbschema', colorsDefault: 'Standard', colorsPaper: 'Warmes Papier', colorsSlate: 'Kühler Schiefer', colorsForest: 'Wald', colorsRose: 'Rosé', colorsContrast: 'Hoher Kontrast', colorsEink: 'E-Ink',
      pattern: 'Menühintergrund', patternNone: 'Schlicht', patternDots: 'Punkte', patternStripes: 'Streifen', patternLattice: 'Gitter schräg', patternGrid: 'Karo', patternWaves: 'Wellen', patternRings: 'Ringe',
      sfx: 'Soundeffekte', music: 'Musik', haptics: 'Vibration', keepAwake: 'Bildschirm anlassen',
      resetGame: 'Spieldaten zurücksetzen', resetAsk: 'Alle Daten dieses Spiels löschen?',
      resetWarn: 'Das lässt sich nicht rückgängig machen.', resetDone: 'Gelöscht',
      about: 'Über', version: 'Version', source: 'Quellcode', commitHash: 'Commit', license: 'Lizenz',
      issuesList: 'Meldungen und Vorschläge', reportForm: 'Problem oder Idee melden', reportNote: 'Unser Formular öffnet sich im Browser und schickt uns deine Meldung oder Idee.',
      aboutText: 'Kostenlos, Open Source, ohne Werbung, ohne Tracker, komplett offline.',
      aboutMade: 'Chogan wird von einer einzelnen Person entworfen und gepflegt, mit viel Hilfe von KI-Werkzeugen bei Code, Übersetzungen und Grafiken.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Kostenlos, ohne Werbung, ohne In-App-Käufe. Alle Spiele laufen auch offline.',
      name: 'Name', country: 'Land', optional: 'optional',
      hint: 'Tipp', hints: 'Tipps', notEnoughCoins: 'Nicht genug Münzen', hintUsed: 'Tipp genutzt',
      coinsEarned: 'Münzen verdient', playToEarn: 'Spiel eine Runde, um Münzen zu verdienen',
      originT: 'Herkunft', wikipedia: 'Wikipedia', keyboard: 'Tastatur', difficulty: 'Schwierigkeit',
      fullscreen: 'Vollbild', exitFullscreen: 'Vollbild beenden',
      easy: 'Leicht', medium: 'Mittel', hard: 'Schwer', expert: 'Experte',
      today: 'Heute', dailyDone: 'Heute erledigt', dailyOpen: 'Noch nicht gespielt',
      emptyDaily: 'Für diesen Tag ist nichts gespeichert', noAchievements: 'Noch keine Erfolge',
      sun: 'So', mon: 'Mo', tue: 'Di', wed: 'Mi', thu: 'Do', fri: 'Fr', sat: 'Sa',
      unlocks: 'Designs und Figuren', unlockCost: 'Freischalten', owned: 'Freigeschaltet', apply: 'Auswählen',
      tutorial: 'Anleitung', gotIt: 'Verstanden', stars: 'Sterne'
    },
    es: {
      pnSeat: 'Jugador {n}', pnRename: 'Nombre del jugador {n}', pnShared: 'Este nombre se guarda para este puesto en todos los juegos.',
      profWho: '¿Quién juega?', profTitle: 'Jugadores en este dispositivo', profHint: 'Cada jugador tiene su progreso, sus monedas y sus ajustes. Los tuyos se quedan como están.', profAdd: 'Añadir jugador', profSwitch: 'Cambiar', profNow: 'Jugando ahora', profRename: 'Cambiar nombre', profDelete: 'Eliminar',
      profDelAsk: '¿Eliminar a {name}?', profDelWarn: 'Se borrarán de este dispositivo todo el progreso, las monedas y los ajustes de este jugador. No se puede deshacer.', profCloud: 'Solo el progreso del primer jugador se guarda en tu cuenta de Play Juegos.', profFail: 'No se añadió el jugador: el almacenamiento está lleno.', profFull: 'No se guardó: el almacenamiento está lleno.',
      appName: 'Chogan', home: 'Inicio', daily: 'Diario', league: 'Liga',
      achievements: 'Logros', profile: 'Perfil', settings: 'Ajustes',
      play: 'Jugar', resume: 'Seguir', newGame: 'Nueva partida', again: 'Otra vez',
      cardBack: 'Reverso', backCarpet: 'Alfombra', backTermeh: 'Termeh', cardSpeed: 'Velocidad', speedSlow: 'Lenta', speedNormal: 'Normal', speedFast: 'Rápida', fourColor: 'Baraja de cuatro colores',
      faceToFace: 'Cara a cara', // #1802: the shared Face to face switch in a two-player game's gear
      duoPhones: 'Dos móviles', duoHost: 'Anfitrión', duoJoin: 'Unirse', duoPick: 'Un móvil es anfitrión y el otro se une.', duoSearching: 'Buscando el otro móvil…', duoConnected: 'Conectado', duoLost: 'Conexión perdida; buscando de nuevo…', duoMismatch: 'Los móviles tienen versiones distintas; actualiza ambos', duoError: 'No se pudo conectar; vuelve a intentarlo', duoPermission: 'Falta el permiso de dispositivos cercanos: Ajustes → Aplicaciones → Chogan Plus → Permisos', duoBluetooth: 'El Bluetooth está apagado; actívalo y vuelve a intentarlo',
      seatOne: 'Jugador 1',
      menu: 'Menú', back: 'Atrás', undo: 'Deshacer', close: 'Cerrar', cancel: 'Cancelar', result: 'Resultado', seeBoard: 'Ver el tablero',
      saveImage: 'Guardar imagen', copyText: 'Copiar texto',
      updateReady: 'Hay una versión nueva', updateNow: 'Actualizar',
      updRow: 'Actualizaciones', updCheck: 'Buscar actualizaciones', updChecking: 'Comprobando…', updLatest: 'Tienes la versión más reciente.', updNew: 'Hay una versión nueva.', updFailed: 'No se pudo comprobar si hay actualizaciones. Vuelve a intentarlo.', updDownloading: 'La nueva versión aún se está descargando. Vuelve a intentarlo en un minuto.',
      updStore: 'Abrir la página de la tienda', updStoreNote: 'Esta es la versión que tienes instalada. Abre la página de la app para ver si hay una más reciente.',
      installReady: 'Instala Chogan como app', installNow: 'Instalar',
      confirm: 'Confirmar', done: 'OK', next: 'Siguiente', skip: 'Saltar',
      start: 'Empezar', pause: 'Pausa', resumeGame: 'Seguir', restart: 'Reiniciar',
      quit: 'Salir al menú', help: 'Ayuda', share: 'Compartir', copied: 'Copiado al portapapeles', imageSaved: 'Guardada en la galería',
      best: 'Récord', score: 'Puntos', time: 'Tiempo', coins: 'Monedas',
      newBadge: 'Nuevo', continueBadge: 'Seguir', todayChallenge: 'Reto diario',
      todayChallengeSub: 'Un puzle nuevo cada día, el mismo para todos',
      won: 'Ganaste', lost: 'Perdiste', finished: 'Terminado',
      earned: 'Ganado', weeklyPoints: 'Puntos de la semana', tier: 'División',
      promoted: 'Ascendiste', demoted: 'Descendiste', stayed: 'Sigues en tu división',
      bronze: 'Bronce', silver: 'Plata', gold: 'Oro', diamond: 'Diamante', legend: 'Leyenda',
      seasonEnds: 'La temporada termina en', days: 'd', hours: 'h', minutes: 'min',
      rank: 'Puesto', points: 'Puntos', you: 'Tú',
      playIn: 'Play Juegos: {name}', playOut: 'Play Juegos: sin sesión', playSignIn: 'Entrar',
      offlineRivals: 'Rivales sin conexión, creados en este dispositivo',
      playBoard: 'Clasificación semanal', playBoardIn: 'Jugadores reales en Google Play Juegos. Tus puntos de esta semana se envían allí.', playBoardOut: 'Entra en Play Juegos para ver a jugadores reales.', playSeeAll: 'Ver todos en Play Juegos', playBoardEmpty: 'Aún no hay puntos esta semana.',
      streak: 'Racha', dayStreak: 'días seguidos', locked: 'Bloqueado',
      unlockedAt: 'Desbloqueado', totalPlays: 'Partidas', playTime: 'Tiempo de juego', thisWeek: 'Esta semana', lastWeek: 'Semana pasada', weekMinutes: 'Tiempo de juego (min)', weekWins: 'Victorias', weekDays: 'Días jugados', weekGames: 'Juegos distintos',
      language: 'Idioma', theme: 'Tema', themeAuto: 'Auto', themeLight: 'Claro', themeDark: 'Oscuro', motion: 'Animaciones', motionAuto: 'Auto', motionOn: 'Activadas', motionOff: 'Desactivadas',
      colors: 'Colores', colorsDefault: 'Predeterminado', colorsPaper: 'Papel cálido', colorsSlate: 'Pizarra fría', colorsForest: 'Bosque', colorsRose: 'Rosa', colorsContrast: 'Alto contraste', colorsEink: 'Tinta electrónica',
      pattern: 'Fondo del menú', patternNone: 'Liso', patternDots: 'Puntos', patternStripes: 'Rayas', patternLattice: 'Celosía', patternGrid: 'Cuadrícula', patternWaves: 'Ondas', patternRings: 'Anillos',
      sfx: 'Efectos de sonido', music: 'Música', haptics: 'Vibración', keepAwake: 'Mantener la pantalla encendida',
      resetGame: 'Borrar datos del juego', resetAsk: '¿Borrar todos los datos de este juego?',
      resetWarn: 'No se puede deshacer.', resetDone: 'Borrado',
      about: 'Acerca de', version: 'Versión', commitHash: 'commit', source: 'Código fuente', license: 'Licencia',
      issuesList: 'Incidencias y sugerencias', reportForm: 'Informar de un problema o idea', reportNote: 'Nuestro formulario se abre en el navegador y nos envía tu informe o idea.',
      aboutText: 'Gratis, de código abierto, sin anuncios, sin rastreadores, totalmente sin conexión.',
      aboutMade: 'Chogan lo diseña y mantiene una sola persona, con mucha ayuda de herramientas de IA para el código, las traducciones y las ilustraciones.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Gratis, sin anuncios, sin compras dentro de la app. Todos los juegos funcionan también sin conexión.',
      name: 'Nombre', country: 'País', optional: 'opcional',
      hint: 'Pista', hints: 'Pistas', notEnoughCoins: 'No tienes monedas suficientes', hintUsed: 'Pista usada',
      coinsEarned: 'monedas ganadas', playToEarn: 'Juega una partida para ganar monedas',
      originT: 'Origen', wikipedia: 'Wikipedia', keyboard: 'Teclado', difficulty: 'Dificultad',
      fullscreen: 'Pantalla completa', exitFullscreen: 'Salir de pantalla completa',
      easy: 'Fácil', medium: 'Media', hard: 'Difícil', expert: 'Experto',
      today: 'Hoy', dailyDone: 'Hecho hoy', dailyOpen: 'Aún sin jugar',
      emptyDaily: 'No hay nada guardado para este día', noAchievements: 'Aún no tienes logros',
      sun: 'D', mon: 'L', tue: 'M', wed: 'X', thu: 'J', fri: 'V', sat: 'S',
      unlocks: 'Temas y personajes', unlockCost: 'Desbloquear', owned: 'Desbloqueado', apply: 'Elegir',
      tutorial: 'Cómo se juega', gotIt: 'Entendido', stars: 'estrellas'
    },
    ca: {
      pnSeat: 'Jugador {n}', pnRename: 'Nom del jugador {n}', pnShared: 'Aquest nom es desa per a aquest lloc a tots els jocs.',
      profWho: 'Qui juga?', profTitle: 'Jugadors en aquest dispositiu', profHint: 'Cada jugador té el seu progrés, les seves monedes i la seva configuració. Els teus es queden com estan.', profAdd: 'Afegeix un jugador', profSwitch: 'Canvia', profNow: 'Jugant ara', profRename: 'Canvia el nom', profDelete: 'Suprimeix',
      profDelAsk: 'Vols suprimir {name}?', profDelWarn: 'S’esborraran d’aquest dispositiu tot el progrés, les monedes i la configuració d’aquest jugador. No es pot desfer.', profCloud: 'Només el progrés del primer jugador es desa al teu compte de Play Jocs.', profFail: 'No s’ha afegit el jugador: l’emmagatzematge és ple.', profFull: 'No s’ha desat: l’emmagatzematge és ple.',
      appName: 'Chogan', home: 'Inici', daily: 'Diari', league: 'Lliga',
      achievements: 'Assoliments', profile: 'Perfil', settings: 'Ajustos',
      play: 'Juga', resume: 'Continua', newGame: 'Partida nova', again: 'Una altra vegada',
      cardBack: 'Revers', backCarpet: 'Catifa', backTermeh: 'Termeh', cardSpeed: 'Velocitat', speedSlow: 'Lenta', speedNormal: 'Normal', speedFast: 'Ràpida', fourColor: 'Baralla de quatre colors',
      faceToFace: 'Cara a cara', // #1802: the shared Face to face switch in a two-player game's gear
      duoPhones: 'Dos telèfons', duoHost: 'Crea', duoJoin: 'Uneix-te', duoPick: 'Un telèfon crea la partida i l’altre s’hi uneix.', duoSearching: 'Buscant l’altre telèfon…', duoConnected: 'Connectat', duoLost: 'Connexió perduda; tornant a buscar…', duoMismatch: 'Els dos telèfons tenen versions diferents; actualitza’ls tots dos', duoError: 'No s’ha pogut connectar; torna-ho a provar', duoPermission: 'El permís de dispositius propers està desactivat: Configuració > Aplicacions > Chogan Plus > Permisos', duoBluetooth: 'El Bluetooth està desactivat; activa’l i torna-ho a provar',
      seatOne: 'Jugador 1',
      menu: 'Menú', back: 'Enrere', undo: 'Desfés', close: 'Tanca', cancel: 'Cancel·la', result: 'Resultat', seeBoard: 'Mostra el tauler',
      saveImage: 'Desa la imatge', copyText: 'Copia el text',
      updateReady: 'Hi ha una versió nova', updateNow: 'Actualitza',
      updRow: 'Actualitzacions', updCheck: 'Cerca actualitzacions', updChecking: 'Comprovant…', updLatest: 'Tens la versió més recent.', updNew: 'Hi ha una versió nova disponible.', updFailed: 'No s’ha pogut comprovar si hi ha actualitzacions. Torna-ho a provar.', updDownloading: 'La versió nova encara s’està baixant. Torna-ho a provar d’aquí a un minut.',
      updStore: 'Obre la pàgina de la botiga', updStoreNote: 'Aquesta és la versió que tens instal·lada. Obre la pàgina de l’app per veure si n’hi ha una de més recent.',
      installReady: 'Instal·la Chogan com una app', installNow: 'Instal·la',
      confirm: 'Confirma', done: 'D’acord', next: 'Següent', skip: 'Omet',
      start: 'Comença', pause: 'Pausa', resumeGame: 'Continua', restart: 'Reinicia',
      quit: 'Surt al menú', help: 'Ajuda', share: 'Comparteix', copied: 'Copiat al porta-retalls', imageSaved: 'Desada a la galeria',
      best: 'Rècord', score: 'Punts', time: 'Temps', coins: 'Monedes',
      newBadge: 'Nou', continueBadge: 'Continua', todayChallenge: 'Repte diari',
      todayChallengeSub: 'Un trencaclosques nou cada dia, el mateix per a tothom',
      won: 'Has guanyat', lost: 'Has perdut', finished: 'Acabat',
      earned: 'Has guanyat', weeklyPoints: 'Punts de la setmana', tier: 'Divisió',
      promoted: 'Has pujat', demoted: 'Has baixat', stayed: 'Et mantens a la divisió',
      bronze: 'Bronze', silver: 'Plata', gold: 'Or', diamond: 'Diamant', legend: 'Llegenda',
      seasonEnds: 'La temporada acaba d’aquí a', days: 'd', hours: 'h', minutes: 'min',
      rank: 'Posició', points: 'Punts', you: 'Tu',
      playIn: 'Play Jocs: {name}', playOut: 'Play Jocs: sense sessió', playSignIn: 'Inicia sessió',
      offlineRivals: 'Rivals sense connexió, creats en aquest dispositiu',
      playBoard: 'Classificació setmanal', playBoardIn: 'Jugadors reals a Google Play Jocs. Els teus punts d’aquesta setmana s’hi envien.', playBoardOut: 'Inicia sessió a Play Jocs per veure jugadors reals.', playSeeAll: 'Mostra’ls tots a Play Jocs', playBoardEmpty: 'Encara no hi ha punts aquesta setmana.',
      streak: 'Ratxa', dayStreak: 'dies seguits', locked: 'Bloquejat',
      unlockedAt: 'Desbloquejat', totalPlays: 'Partides', playTime: 'Temps de joc', thisWeek: 'Aquesta setmana', lastWeek: 'Setmana passada', weekMinutes: 'Temps de joc (min)', weekWins: 'Victòries', weekDays: 'Dies jugats', weekGames: 'Jocs diferents',
      language: 'Idioma', theme: 'Tema', themeAuto: 'Auto', themeLight: 'Clar', themeDark: 'Fosc', motion: 'Animacions', motionAuto: 'Auto', motionOn: 'Activades', motionOff: 'Desactivades',
      colors: 'Colors', colorsDefault: 'Per defecte', colorsPaper: 'Paper càlid', colorsSlate: 'Pissarra freda', colorsForest: 'Bosc', colorsRose: 'Rosa', colorsContrast: 'Contrast alt', colorsEink: 'Tinta electrònica',
      pattern: 'Fons del menú', patternNone: 'Llis', patternDots: 'Punts', patternStripes: 'Ratlles', patternLattice: 'Gelosia', patternGrid: 'Quadrícula', patternWaves: 'Ones', patternRings: 'Anells',
      sfx: 'Efectes de so', music: 'Música', haptics: 'Vibració', keepAwake: 'Mantén la pantalla encesa',
      resetGame: 'Esborra les dades del joc', resetAsk: 'Vols esborrar totes les dades d’aquest joc?',
      resetWarn: 'No es pot desfer.', resetDone: 'Esborrat',
      about: 'Quant a', version: 'Versió', commitHash: 'commit', source: 'Codi font', license: 'Llicència',
      issuesList: 'Incidències i suggeriments', reportForm: 'Informa d’un problema o idea', reportNote: 'El nostre formulari s’obre al navegador i ens envia el teu informe o idea.',
      aboutText: 'Gratuït, de codi obert, sense anuncis, sense rastrejadors, totalment sense connexió.',
      aboutMade: 'Chogan el dissenya i el manté una sola persona, amb molta ajuda d’eines d’IA per al codi, les traduccions i els dibuixos.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Gratuït, sense anuncis, sense compres dins l’app. Tots els jocs funcionen també sense connexió.',
      name: 'Nom', country: 'País', optional: 'opcional',
      hint: 'Pista', hints: 'Pistes', notEnoughCoins: 'No tens prou monedes', hintUsed: 'Pista usada',
      coinsEarned: 'monedes guanyades', playToEarn: 'Juga una partida per guanyar monedes',
      originT: 'Origen', wikipedia: 'Viquipèdia', keyboard: 'Teclat', difficulty: 'Dificultat',
      fullscreen: 'Pantalla completa', exitFullscreen: 'Surt de pantalla completa',
      easy: 'Fàcil', medium: 'Mitjana', hard: 'Difícil', expert: 'Expert',
      today: 'Avui', dailyDone: 'Fet avui', dailyOpen: 'Encara sense jugar',
      emptyDaily: 'No hi ha res desat per a aquest dia', noAchievements: 'Encara no tens assoliments',
      sun: 'Dg', mon: 'Dl', tue: 'Dt', wed: 'Dc', thu: 'Dj', fri: 'Dv', sat: 'Ds',
      unlocks: 'Temes i personatges', unlockCost: 'Desbloqueja', owned: 'Desbloquejat', apply: 'Tria',
      tutorial: 'Com s’hi juga', gotIt: 'Entesos', stars: 'estrelles'
    }
  };
  var localStrings = (function () { var o = {}; for (var i = 0; i < LOCALES.length; i++) o[LOCALES[i].code] = {}; return o; })();

  Chogan.strings = function (obj) {
    for (var i = 0; i < LOCALES.length; i++) {
      var c = LOCALES[i].code;
      if (obj[c]) Object.assign(localStrings[c], obj[c]);
    }
  };

  // Chogan Plus (choganhq/chogan-plus) ships this same www/, and its Capacitor config
  // appends "ChoganPlus" to the WebView user agent. Without this it greeted players as
  // Chogan and promised "fully offline", which a Play Games build cannot (#689).
  var PLUS = /\bChoganPlus\b/.test((global.navigator && global.navigator.userAgent) || '');
  var PLUS_KEYS = { appName: 1, welcomeTitle: 1, welcomeSub: 1, aboutText: 1, privacyNone: 1 };
  function brandKey(key) { return PLUS && PLUS_KEYS[key] ? key + 'Plus' : key; }
  Chogan.plus = PLUS;

  Chogan.t = function (key, vars) {
    key = brandKey(key);
    var l = state.settings.lang;
    // E-ink has no colours: a game words "key_ink" for a text that names one (#2010).
    // Only the chosen language counts, so a missing one never turns a text English.
    if (state.settings.colors === 'eink') {
      var ink = key + '_ink';
      if ((localStrings[l] || {})[ink] !== undefined || (STR[l] || {})[ink] !== undefined) key = ink;
    }
    var s = (localStrings[l] || {})[key];
    if (s === undefined) s = (STR[l] || {})[key];
    // انگلیسی پیش از فارسی: زبانی که هنوز کامل ترجمه نشده باید خوانا بماند،
    // نه اینکه وسط متنش فارسی راست‌به‌چپ بیفتد.
    if (s === undefined) s = localStrings.en[key];
    if (s === undefined) s = STR.en[key];
    if (s === undefined) s = localStrings.fa[key];
    if (s === undefined) s = STR.fa[key];
    if (s === undefined) s = key;
    if (vars) {
      for (var k in vars) s = s.split('{' + k + '}').join(vars[k]);
    }
    return s;
  };

  var FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  Chogan.num = function (v) {
    var s = String(v);
    if (state.settings.lang !== 'fa') return s;
    return s.replace(/\d/g, function (d) { return FA_DIGITS[+d]; });
  };
  Chogan.time = function (ms) {
    var total = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    var out = h > 0 ? (h + ':' + pad2(m) + ':' + pad2(s)) : (m + ':' + pad2(s));
    return Chogan.num(out);
  };
  Chogan.duration = function (ms) {
    var mins = Math.round(ms / 60000);
    if (mins < 60) return Chogan.num(mins) + ' ' + Chogan.t('minutes');
    var h = Math.floor(mins / 60), m = mins % 60;
    // Whole hours alone hid the minutes of a 1 h 59 min total (#1835); a round hour stays short.
    return Chogan.num(h) + ' ' + Chogan.t('hours') + (m ? ' ' + Chogan.num(m) + ' ' + Chogan.t('minutes') : '');
  };

  // "3 hours ago" beside the version in the Profile (#659). `when` is an ISO time
  // (the web deploy stamp) or a bare day (APP_RELEASED in the Android app, which
  // cannot carry a build time because F-Droid rebuilds the same bytes); a bare day
  // is counted in whole local days, so it never claims "5 hours ago" for a date.
  // Old WebViews have no Intl.RelativeTimeFormat (Chrome < 71); they get the date.
  var AGO_UNITS = [['year', 365 * 86400], ['month', 30 * 86400], ['week', 7 * 86400], ['day', 86400], ['hour', 3600], ['minute', 60]];
  function parseWhen(when) {
    var d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(when || '');
    if (d) return { t: new Date(+d[1], +d[2] - 1, +d[3]).getTime(), day: true };
    var t = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(when || '') ? Date.parse(when) : NaN;
    return isFinite(t) ? { t: t, day: false } : null;
  }
  Chogan.ago = function (when, now) {
    var w = parseWhen(when);
    if (!w) return '';
    var loc = localeOf(state.settings.lang);
    now = now == null ? Date.now() : now;
    var secs = Math.max(0, (now - w.t) / 1000);
    if (w.day) {
      var n = new Date(now);
      secs = Math.max(0, Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() - w.t) / 864e5)) * 86400;
    }
    var rtf;
    try { rtf = new Intl.RelativeTimeFormat(loc.tag, { numeric: 'auto' }); } catch (e) { rtf = null; }
    if (!rtf) return Chogan.exactDate(when);
    for (var i = 0; i < AGO_UNITS.length; i++) {
      if (w.day && AGO_UNITS[i][1] < 86400) break;
      if (secs >= AGO_UNITS[i][1]) return rtf.format(-Math.floor(secs / AGO_UNITS[i][1]), AGO_UNITS[i][0]);
    }
    return w.day ? rtf.format(0, 'day') : rtf.format(0, 'second');
  };
  // The exact moment, for the tooltip beside "3 hours ago" and for old WebViews
  Chogan.exactDate = function (when) {
    var w = parseWhen(when);
    if (!w) return '';
    var loc = localeOf(state.settings.lang).date;
    try {
      var d = new Date(w.t);
      return w.day ? d.toLocaleDateString(loc) : d.toLocaleString(loc, { dateStyle: 'medium', timeStyle: 'short' });
    } catch (e) {
      return Chogan.num(String(when).slice(0, 10));
    }
  };

  Chogan.applyLang = function () {
    var loc = localeOf(state.settings.lang);
    document.documentElement.lang = loc.tag;
    document.documentElement.dir = loc.dir;
    // منیفست عوض نمی‌شود. یک فایل داریم با name_localized و مرورگر خودش
    // بر اساس زبان دستگاه انتخاب می‌کند. جابه‌جا کردن لینک، اسم را موقع نصب
    // قفل می‌کرد: هر کس با دستگاه فارسی نصب می‌کرد، بعد از عوض کردن زبانِ
    // دستگاه هم اسم فارسی می‌ماند.
    // عنوان صفحه هم اسم اپ را نشان می‌دهد و باید با زبان عوض شود
    if (Chogan.pageTitle) {
      try { document.title = Chogan.pageTitle(); } catch (e) { /* عنوان قبلی بماند */ }
    }
  };
  Chogan.setLang = function (l) {
    state.settings.lang = localeOf(l).code;
    saveSettings();
    Chogan.applyLang();
    if (Chogan.onLangChange) Chogan.onLangChange();
  };

  /* ============================================================== تم */

  Chogan.applyTheme = function () {
    var t = state.settings.theme;
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
    var dark = t === 'dark' || (t === 'auto' && global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches);
    var meta = document.querySelector('meta[name="theme-color"]');
    // the bar takes the page's own background, so a colour theme (#875) does not sit
    // under a cream or brown bar; the fixed values remain for a page without the stylesheet
    var bg = '';
    try { if (typeof getComputedStyle === 'function') bg = String(getComputedStyle(document.documentElement).getPropertyValue('--c-bg') || '').trim(); } catch (e) { bg = ''; }
    if (meta) meta.setAttribute('content', /^#[0-9A-Fa-f]{6}$/.test(bg) ? bg : dark ? '#15120E' : '#FBF6EF');
    // The Android app has no theme-color; without this its navigation bar
    // followed the device and stayed cream under the dark theme (#402)
    if (global.ChoganBars && global.ChoganBars.setDark) { try { global.ChoganBars.setDark(!!dark); } catch (e) { /* bars keep the device's look */ } }
    // a paused or turn-based canvas draws no frames, so it kept the old theme's scene (#2130)
    try { if (typeof global.dispatchEvent === 'function' && typeof global.Event === 'function') global.dispatchEvent(new global.Event('chogan:theme')); } catch (e) { /* the next frame repaints anyway */ }
  };
  // canvas games cannot read the CSS theme variables, so they ask here (#2130)
  Chogan.isDark = function () {
    var t = document.documentElement.getAttribute('data-theme');
    if (t === 'dark') return true;
    if (t === 'light') return false;
    return !!(global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches);
  };
  // whether a game should paint its night scene: e-ink keeps its own black-on-white drawing
  Chogan.night = function () { return Chogan.isDark() && !Chogan.eink(); };
  // The night sky of the outdoor games. The stars sit at fixed places so nothing flickers, and stay tiny
  // and faint so none of them passes for something to catch.
  Chogan.nightSky = function (g, w, h, horizon) {
    var sky = g.createLinearGradient(0, 0, 0, horizon || h), i;
    sky.addColorStop(0, '#0B1230'); sky.addColorStop(1, '#28345E');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.45)';
    for (i = 0; i < 30; i++) g.fillRect((i * 149 + 23) % w, (i * 61 + 11) % Math.round((horizon || h) * 0.55), 1.2, 1.2);
  };
  Chogan.setTheme = function (t) {
    state.settings.theme = t;
    saveSettings();
    Chogan.applyTheme();
  };

  // One colour theme for the whole app (#875). Only the neutral tokens change (see the
  // [data-colors] blocks in chogan.css); lib/early.js applies the saved one before the
  // first paint and must list the same ids. The default has no attribute, and a value
  // this build does not know (an older or newer save) falls back to it.
  Chogan.applyColors = function () {
    var c = state.settings.colors;
    var known = typeof c === 'string' && COLOR_THEMES.indexOf(c) > 0;
    if (known) document.documentElement.setAttribute('data-colors', c);
    else document.documentElement.removeAttribute('data-colors');
  };
  // for games that paint their own board: true while the e-ink colour set is chosen (#2002)
  Chogan.eink = function () { return state.settings.colors === 'eink'; };
  // the faint pattern behind the menu only; the first id is the default and needs no attribute
  var MENU_PATTERNS = ['dots', 'none', 'stripes', 'lattice', 'grid', 'waves', 'rings'];
  Chogan.MENU_PATTERNS = MENU_PATTERNS;
  Chogan.applyPattern = function () {
    var p = state.settings.pattern;
    if (MENU_PATTERNS.indexOf(p) > 0) document.documentElement.setAttribute('data-pattern', p);
    else document.documentElement.removeAttribute('data-pattern');
  };
  Chogan.setPattern = function (p) {
    state.settings.pattern = p;
    saveSettings();
    Chogan.applyPattern();
  };
  Chogan.setColors = function (c) {
    state.settings.colors = c;
    saveSettings();
    Chogan.applyColors();
    Chogan.applyTheme(); // the browser bar follows the new background
    Chogan.applyMotion(); // the e-ink set turns animation off
  };

  // Chrome on Android reports "reduce" when the system animation scale is 0, which some
  // people set only to make the phone snappier; the app then lost every animation (#881).
  // Auto keeps following the system, On and Off are the player's own word.
  Chogan.applyMotion = function () {
    // the e-ink colour set stills everything without touching the saved choice (#2002)
    var m = state.settings.colors === 'eink' ? 'off' : state.settings.motion;
    if (m === 'on' || m === 'off') document.documentElement.setAttribute('data-motion', m);
    else document.documentElement.removeAttribute('data-motion');
  };
  // #1671: on a small phone the bar above a game takes room the board needs; the player can
  // trade its title and padding for a few more pixels of board. Off by default.
  Chogan.applySlimBar = function () {
    if (state.settings.slimBar === true) document.documentElement.setAttribute('data-slimbar', '');
    else document.documentElement.removeAttribute('data-slimbar');
  };
  Chogan.setMotion = function (m) {
    state.settings.motion = m;
    saveSettings();
    Chogan.applyMotion();
  };

  // رنگ شش‌رقمی به rgba با شفافیت دلخواه. عمداً از color-mix استفاده نمی‌کنیم
  // چون وب‌ویوهای قدیمی اندروید آن را نمی‌فهمند و رنگ کلاً می‌افتد.
  Chogan.alpha = function (hex, a) {
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) return hex;
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  };

  // رنگ تأکید هر بازی روی ریشه می‌نشیند تا همه‌ی توکن‌ها از آن پیروی کنند.
  // رنگ نرم نیمه‌شفاف است تا هم روی تم روشن هم تاریک درست بنشیند.
  // The ink for text on a game's accent in the dark theme: white or the dark
  // ink, whichever contrasts more. A fixed dark ink read at 2.4:1 on Bowling's
  // blue and below 4.5:1 on 25 of 35 accents (#394). The light theme keeps
  // white, which every accent is chosen for.
  Chogan.inkOn = function (hex) {
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (h.length !== 6 || isNaN(n)) return '#201410';
    var lum = function (rgb) {
      var c = rgb.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    var L = lum([(n >> 16) & 255, (n >> 8) & 255, n & 255]), dark = lum([0x20, 0x14, 0x10]);
    return 1.05 / (L + 0.05) > (L + 0.05) / (dark + 0.05) ? '#FFFFFF' : '#201410';
  };

  // Text drawn in a game's own colour on the dark theme's surfaces: the colour
  // lightened toward white just enough to read at 4.5:1 on the lightest
  // surface (#342C22). Bowling's blue read at 2.2:1 as a selected option, and
  // 26 of 35 accents were under 4.5:1 (#396). Fills keep the accent itself.
  Chogan.textOnDark = function (hex) {
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (h.length !== 6 || isNaN(n)) return '';
    var lum = function (rgb) {
      var c = rgb.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    var base = [(n >> 16) & 255, (n >> 8) & 255, n & 255], bg = lum([0x34, 0x2C, 0x22]), rgb = base;
    for (var t = 0; t <= 1.0001; t += 0.02) {
      rgb = base.map(function (v) { return Math.round(v + (255 - v) * t); });
      if ((lum(rgb) + 0.05) / (bg + 0.05) >= 4.5) break;
    }
    return '#' + rgb.map(function (v) { return (v < 16 ? '0' : '') + v.toString(16); }).join('').toUpperCase();
  };

  Chogan.setAccent = function (color, soft) {
    var r = document.documentElement;
    if (color) {
      r.style.setProperty('--game', color);
      r.style.setProperty('--game-soft', soft || Chogan.alpha(color, 0.16));
      r.style.setProperty('--game-ink-dark', Chogan.inkOn(color));
      r.style.setProperty('--game-text-dark', Chogan.textOnDark(color));
    } else {
      r.style.removeProperty('--game');
      r.style.removeProperty('--game-soft');
      r.style.removeProperty('--game-ink-dark');
      r.style.removeProperty('--game-text-dark');
    }
  };

  /* ============================================================= صدا */
  /* همه‌ی صداها رویه‌ای‌اند. هیچ فایل صوتی‌ای در بسته نیست. */

  var AC = null, master = null, sfxBus = null, musBus = null, audioReady = false;

  function ensureAudio() {
    if (AC) return AC;
    var Ctor = global.AudioContext || global.webkitAudioContext;
    if (!Ctor) return null;
    try { AC = new Ctor(); } catch (e) { return null; }
    master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination);
    sfxBus = AC.createGain(); sfxBus.gain.value = 0.5; sfxBus.connect(master);
    musBus = AC.createGain(); musBus.gain.value = 0.0; musBus.connect(master);
    return AC;
  }

  function now() { return AC ? AC.currentTime : 0; }

  // یک نت ساده با پاکت نمایی
  function tone(opt) {
    if (!AC || !state.settings.sfx) return;
    var t0 = opt.at || now();
    var osc = AC.createOscillator();
    var g = AC.createGain();
    osc.type = opt.type || 'sine';
    osc.frequency.setValueAtTime(opt.freq, t0);
    if (opt.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, opt.to), t0 + (opt.dur || 0.15));
    var peak = opt.gain === undefined ? 0.3 : opt.gain;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + (opt.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (opt.dur || 0.15));
    osc.connect(g);
    g.connect(opt.bus || sfxBus);
    osc.start(t0);
    osc.stop(t0 + (opt.dur || 0.15) + 0.03);
  }

  function noise(opt) {
    if (!AC || !state.settings.sfx) return;
    var dur = opt.dur || 0.2;
    var t0 = opt.at || now();
    var len = Math.max(1, Math.floor(AC.sampleRate * dur));
    var buf = AC.createBuffer(1, len, AC.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = AC.createBufferSource();
    src.buffer = buf;
    var f = AC.createBiquadFilter();
    f.type = opt.filter || 'lowpass';
    f.frequency.setValueAtTime(opt.freq || 900, t0);
    if (opt.to) f.frequency.exponentialRampToValueAtTime(Math.max(40, opt.to), t0 + dur);
    var g = AC.createGain();
    g.gain.setValueAtTime(opt.gain === undefined ? 0.25 : opt.gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(sfxBus);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  var SFX = {
    // Simon's four pads (#544): a major chord, high enough for a phone speaker, each
    // pad its own note so the sequence can be followed by ear
    simon0: function () { tone({ freq: 392, dur: 0.32, gain: 0.24, type: 'triangle', attack: 0.01 }); },
    simon1: function () { tone({ freq: 523.25, dur: 0.32, gain: 0.22, type: 'triangle', attack: 0.01 }); },
    simon2: function () { tone({ freq: 659.25, dur: 0.32, gain: 0.2, type: 'triangle', attack: 0.01 }); },
    simon3: function () { tone({ freq: 783.99, dur: 0.32, gain: 0.18, type: 'triangle', attack: 0.01 }); },
    simonWrong: function () { tone({ freq: 196, to: 98, dur: 0.6, gain: 0.26, type: 'sawtooth' }); },
    // Pet Game (#903): three small squeaky pops of different pitch, so a run of them does
    // not sound like one repeated beep; high enough for a phone speaker
    pgPop0: function () { tone({ freq: 620, to: 1250, dur: 0.1, gain: 0.2, type: 'sine' }); },
    pgPop1: function () { tone({ freq: 800, to: 1500, dur: 0.09, gain: 0.18, type: 'triangle' }); },
    pgPop2: function () { tone({ freq: 480, to: 980, dur: 0.12, gain: 0.2, type: 'sine' }); noise({ freq: 2600, to: 1200, dur: 0.04, gain: 0.06 }); },
    tap: function () { tone({ freq: 620, to: 520, dur: 0.07, gain: 0.16, type: 'sine' }); },
    select: function () { tone({ freq: 880, dur: 0.06, gain: 0.13, type: 'triangle' }); },
    place: function () { tone({ freq: 300, to: 460, dur: 0.11, gain: 0.22, type: 'triangle' }); },
    pop: function () { tone({ freq: 700, to: 1100, dur: 0.09, gain: 0.18, type: 'sine' }); },
    flag: function () { tone({ freq: 520, to: 760, dur: 0.08, gain: 0.16, type: 'square' }); },
    dig: function () { noise({ freq: 1400, to: 500, dur: 0.1, gain: 0.12 }); },
    coin: function () {
      tone({ freq: 988, dur: 0.07, gain: 0.16, type: 'triangle' });
      tone({ freq: 1319, dur: 0.14, gain: 0.14, type: 'triangle', at: now() + 0.06 });
    },
    good: function () {
      var b = now();
      [523, 659, 784].forEach(function (f, i) {
        tone({ freq: f, dur: 0.17, gain: 0.16, type: 'sine', at: b + i * 0.055 });
      });
    },
    bad: function () {
      tone({ freq: 220, to: 130, dur: 0.28, gain: 0.2, type: 'sawtooth' });
    },
    error: function () {
      tone({ freq: 300, to: 200, dur: 0.16, gain: 0.16, type: 'square' });
    },
    boom: function () {
      noise({ freq: 800, to: 60, dur: 0.55, gain: 0.4 });
      tone({ freq: 90, to: 40, dur: 0.5, gain: 0.3, type: 'sine' });
    },
    shoot: function () { tone({ freq: 1200, to: 700, dur: 0.05, gain: 0.07, type: 'square' }); },
    hit: function () { noise({ freq: 2200, to: 900, dur: 0.05, gain: 0.06 }); },
    build: function () {
      tone({ freq: 392, dur: 0.1, gain: 0.18, type: 'triangle' });
      tone({ freq: 587, dur: 0.16, gain: 0.15, type: 'triangle', at: now() + 0.08 });
    },
    chain: function () {
      var b = now();
      for (var i = 0; i < 4; i++) tone({ freq: 440 * Math.pow(1.18, i), dur: 0.09, gain: 0.12, type: 'triangle', at: b + i * 0.05 });
    },
    win: function () {
      var b = now();
      [523, 659, 784, 1047].forEach(function (f, i) {
        tone({ freq: f, dur: 0.4, gain: 0.2, type: 'triangle', at: b + i * 0.1 });
      });
    },
    lose: function () {
      var b = now();
      [392, 349, 294, 220].forEach(function (f, i) {
        tone({ freq: f, dur: 0.36, gain: 0.18, type: 'sine', at: b + i * 0.13 });
      });
    },
    tick: function () { tone({ freq: 1400, dur: 0.03, gain: 0.06, type: 'square' }); },
    // Two hard tiles knocking together: a bright click, then a second, slightly lower
    // one a moment later, each a short band of noise over a quick wooden ping (#227)
    // A deck being riffled: a quick run of tiny paper flicks that slows and fades (#238)
    riffle: function () {
      var b = now();
      for (var i = 0; i < 18; i++) {
        noise({ freq: 4200 - i * 60, to: 2200, dur: 0.022, gain: 0.07 * (1 - i / 24), at: b + i * 0.028 + (i > 12 ? (i - 12) * 0.01 : 0) });
      }
      noise({ freq: 1800, to: 600, dur: 0.08, gain: 0.08, at: b + 0.6 });
    },
    // Flint on steel for a mahjong pair meeting in the middle (#272): the same two-tile
    // knock, then a short bright crackle of sparks fading upward
    flint: function () {
      var b = now();
      noise({ freq: 3400, to: 2000, dur: 0.03, gain: 0.24, at: b });
      tone({ freq: 1600, to: 1200, dur: 0.05, gain: 0.1, type: 'triangle', at: b });
      for (var i = 0; i < 6; i++) {
        noise({ freq: 6500 + i * 300, to: 8000, dur: 0.012, gain: 0.07 * (1 - i / 7), at: b + 0.03 + i * 0.022 });
      }
    },
    clack: function () {
      var b = now();
      [[0, 3200, 1500], [0.055, 2600, 1250]].forEach(function (k) {
        noise({ freq: k[1], to: k[1] * 0.6, dur: 0.035, gain: 0.22, at: b + k[0] });
        tone({ freq: k[2], to: k[2] * 0.8, dur: 0.05, gain: 0.1, type: 'triangle', at: b + k[0] });
      });
    },
    // A dart leaving the hand (#313): a short airy rise. The reporter asked for
    // real sounds; with no audio files in the app they are shaped from noise
    // It lasts as long as the arced flight (#358): air building up, then passing.
    whoosh: function () {
      var b = now();
      noise({ freq: 500, to: 2200, dur: 0.22, gain: 0.1, filter: 'bandpass', at: b });
      noise({ freq: 2200, to: 800, dur: 0.22, gain: 0.07, filter: 'bandpass', at: b + 0.18 });
    },
    // A dart sinking into sisal (#313). The first version put its body at 150 Hz
    // and below, which a phone speaker barely plays, so only a tick was left and
    // the owner heard "a dried pea dropping" (#358). Now: a crisp hit, a firm knock
    // in the range phones do play, and a short rustle of the fibres.
    thud: function () {
      var b = now();
      noise({ freq: 2600, to: 500, dur: 0.05, gain: 0.45, at: b });
      tone({ freq: 340, to: 180, dur: 0.14, gain: 0.3, type: 'triangle', attack: 0.002, at: b });
      tone({ freq: 210, to: 160, dur: 0.18, gain: 0.24, type: 'sine', attack: 0.003, at: b });
      noise({ freq: 900, to: 400, dur: 0.12, gain: 0.12, filter: 'bandpass', at: b + 0.01 });
    },
    // A bowling ball rolling down the lane (#313): a low rumble that fades as
    // the ball runs away, with a heavy start as it lands on the wood
    roll: function () {
      var b = now();
      noise({ freq: 320, to: 140, dur: 2.4, gain: 0.16, at: b });
      tone({ freq: 70, to: 52, dur: 0.35, gain: 0.18, type: 'sine', at: b });
    },
    // One pin struck: a hollow wooden knock; a strike plays several close together
    pin: function () {
      var b = now();
      noise({ freq: 2400, to: 1300, dur: 0.05, gain: 0.24, filter: 'bandpass', at: b });
      tone({ freq: 820, to: 520, dur: 0.07, gain: 0.11, type: 'triangle', at: b });
    },
    // Moto Rush's boost (#771): an engine note revving up through the range phone
    // speakers play, with a rush of air behind it, so a full bar is heard, not just seen
    nitro: function () {
      var b = now();
      tone({ freq: 180, to: 520, dur: 0.45, gain: 0.14, type: 'sawtooth', attack: 0.02, at: b });
      tone({ freq: 270, to: 780, dur: 0.4, gain: 0.07, type: 'square', attack: 0.02, at: b + 0.02 });
      noise({ freq: 800, to: 3200, dur: 0.5, gain: 0.12, filter: 'bandpass', at: b + 0.05 });
    },
    // Lander's engine (#887): one short puff of hiss, played again and again while thrust
    // is held, so a burn is heard for as long as it lasts without a looping node to stop
    jet: function () {
      noise({ freq: 900, to: 380, dur: 0.16, gain: 0.07, filter: 'bandpass' });
    },
    // Pegfall's ball on a peg (#949): a short glassy ping, quiet and very short, because a
    // ball can touch a dozen pegs in a second and a louder one turned into a buzz
    peg: function () {
      var b = now();
      tone({ freq: 1560, to: 1320, dur: 0.045, gain: 0.05, type: 'triangle', at: b });
      tone({ freq: 3120, dur: 0.02, gain: 0.015, type: 'sine', at: b });
    },
    // Grabber's claw going down: a short motor whirr falling in pitch (#949)
    claw: function () {
      tone({ freq: 240, to: 150, dur: 0.32, gain: 0.07, type: 'sawtooth' });
      noise({ freq: 700, to: 420, dur: 0.22, gain: 0.04, filter: 'bandpass' });
    },
    // Ball Rain (#949): a steel ball ringing off a brass pin, high and short, since
    // a cascade plays it many times a second
    brass: function () {
      var b = now();
      tone({ freq: 2350, to: 2200, dur: 0.06, gain: 0.05, type: 'triangle', attack: 0.001, at: b });
      tone({ freq: 3520, to: 3400, dur: 0.04, gain: 0.025, type: 'sine', attack: 0.001, at: b });
    },
    // the spring under the lane letting a ball go: a dull knock and a short metal rise
    launch: function () {
      var b = now();
      noise({ freq: 1400, to: 500, dur: 0.05, gain: 0.16, filter: 'bandpass', at: b });
      tone({ freq: 300, to: 900, dur: 0.12, gain: 0.08, type: 'triangle', attack: 0.004, at: b });
    },
    // the tulip opening: three quick rising notes
    bloom: function () {
      var b = now();
      [523, 659, 784].forEach(function (f, i) { tone({ freq: f, dur: 0.14, gain: 0.09, type: 'triangle', at: b + i * 0.07 }); });
    }
  };

  /* --------- موسیقی پس‌زمینه: حلقه‌ی کوتاه و ملایم، هر بازی یک حال */

  // Ordered as the Profile lists them. The first five were the per-page moods and keep their
  // numbers exactly; every optional field below defaults to what those five always did (#1526).
  var TRACKS = [
    {
      id: 'garden', root: 261.63, scale: [0, 2, 4, 7, 9], bpm: 68, pad: 'sine',     lead: 'triangle', chords: [0, 5, 3, 4], air: 0.22
    },
    {
      id: 'calm',   root: 220.00, scale: [0, 2, 4, 7, 11], bpm: 58, pad: 'sine',     lead: 'sine',     chords: [0, 4, 5, 2], air: 0.26
    },
    {
      id: 'bounce', root: 293.66, scale: [0, 2, 4, 7, 9], bpm: 104, pad: 'triangle', lead: 'square',   chords: [0, 3, 4, 5], air: 0.18
    },
    {
      id: 'dusk',   root: 174.61, scale: [0, 3, 5, 7, 10], bpm: 74, pad: 'triangle', lead: 'triangle', chords: [0, 5, 2, 6], air: 0.2
    },
    {
      id: 'quest',  root: 196.00, scale: [0, 2, 3, 5, 7, 10], bpm: 92, pad: 'sawtooth', lead: 'square', chords: [0, 3, 5, 3], air: 0.16
    },
    // plucked strings: an arpeggio with a quick repeated note on every second beat, over a low drone
    {
      id: 'santur', root: 293.66, scale: [0, 1.5, 3, 5, 7, 8, 10], bpm: 84, pad: null, lead: 'triangle', chords: [0, 3, 4, 0], air: 0.22,
      drone: 0.05, style: 'tremolo', notes: [0, 2, 4, 2, 7, 4, 2, 4], leadOct: 0, leadGain: 0.05, tremGain: 0.04
    },
    // three beats to the bar, one short motif drawn from a fixed seed so it is the same each time
    {
      id: 'music-box', root: 523.25, scale: [0, 2, 4, 5, 7, 9, 11], bpm: 60, pad: null, lead: 'sine', chords: [0, 3, 4, 0], air: 0.22,
      steps: 6, drone: 0.04, style: 'motif', seed: 1526, leadOct: 0, leadGain: 0.065
    },
    {
      id: 'rain', root: 220.00, scale: [0, 2, 4, 7, 9], bpm: 52, pad: 'sine', lead: 'sine', chords: [0, 3, 0, 2], air: 0.24,
      padGain: 0.035, density: 0.12, leadGain: 0.025, leadLen: 3, bed: { freq: 900, gain: 0.05 }
    },
    {
      id: 'arcade', root: 261.63, scale: [0, 2, 4, 7, 9], bpm: 120, pad: null, lead: 'square', chords: [0, 3, 4, 2], air: 0.15,
      style: 'arp', notes: [0, 2, 4, 5], leadGain: 0.025, bass: { gain: 0.07, walk: [0, 0, 3, 0] },
      hit: { steps: [1, 3, 5, 7], filter: 'highpass', freq: 3500, dur: 0.04, gain: 0.03 }
    },
    // swung eighths, seventh chords, a walking bass and a brush on the second and fourth beats
    {
      id: 'cafe', root: 261.63, scale: [0, 2, 4, 5, 7, 9, 11], bpm: 80, pad: 'sine', lead: 'triangle', chords: [1, 4, 0, 5], air: 0.2,
      swing: 0.33, padNotes: [0, 2, 4, 6], padLow: 0, padGain: 0.025, padAt: [0, 3], padLen: 3, padAttack: 0.04,
      every: 1, density: 0.35, leadGain: 0.025, leadLen: 0.65, bass: { gain: 0.06, walk: [0, 1, 2, 4] },
      hit: { steps: [2, 6], filter: 'bandpass', freq: 3000, dur: 0.16, gain: 0.025 }
    }
  ];
  Chogan.musicTracks = TRACKS.map(function (t) { return t.id; });
  // the tune each page's mood stands for while the choice is 'auto'
  var MOOD_TRACK = { menu: 'garden', sudoku: 'calm', dots: 'bounce', minesweeper: 'dusk', 'tower-defence': 'quest' };

  var music = { timer: null, mood: null, step: 0, next: 0, playing: false, out: null, outTrack: null, bed: null, noise: null, motif: null };

  function noteFreq(mood, degree, octave) {
    var sc = mood.scale;
    var i = ((degree % sc.length) + sc.length) % sc.length;
    var oct = octave + Math.floor(degree / sc.length);
    return mood.root * Math.pow(2, oct + sc[i] / 12);
  }

  // one note with a quick attack and a decay to silence
  function pluck(type, freq, t, gain, attack, len, stopAfter) {
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(music.out);
    o.start(t); o.stop(t + stopAfter);
  }

  // a held note that swells in and fades by the end of its span
  function swell(type, freq, t, gain, attack, len) {
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.linearRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(music.out);
    o.start(t); o.stop(t + len + 0.1);
  }

  // Percussion and rain have their own noise on the music bus: the sfx noise() goes quiet
  // with the sound-effects switch, which must not take half of a tune with it.
  function noiseSource(filter, freq) {
    if (!music.noise) {
      music.noise = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
      var data = music.noise.getChannelData(0);
      for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    var src = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
    src.buffer = music.noise;
    f.type = filter;
    f.frequency.setValueAtTime(freq, now());
    src.connect(f); f.connect(g); g.connect(music.out);
    return { src: src, gain: g.gain };
  }

  function brush(hit, t) {
    var n = noiseSource(hit.filter, hit.freq);
    n.gain.setValueAtTime(hit.gain, t);
    n.gain.exponentialRampToValueAtTime(0.0001, t + hit.dur);
    n.src.start(t); n.src.stop(t + hit.dur + 0.02);
  }

  function startBed(bed) {
    var n = noiseSource('lowpass', bed.freq);
    n.src.loop = true;
    n.gain.setValueAtTime(0.0001, now());
    n.gain.linearRampToValueAtTime(bed.gain, now() + 1);
    n.src.start(now());
    return n.src;
  }

  // two bars of chord-relative steps, with rests, from a small seeded generator
  function motifOf(seed, length) {
    var out = [], x = seed;
    for (var i = 0; i < length; i++) {
      x = (x * 48271) % 2147483647;
      out.push(i === 0 ? 0 : [0, 2, 4, 7, 4, 2, null][x % 7]);
    }
    return out;
  }

  // the rain loops for ever, so it is the one source that has to be told to end
  function stopBed(after) {
    if (!music.bed) return;
    try { music.bed.stop(now() + after + 0.02); } catch (e) { /* already gone */ }
    music.bed = null;
  }

  // Pads and drones already scheduled run for seconds, so a different tune would start on top
  // of them. Each tune has its own gain under the music bus, faded out and dropped here. Only
  // for a change of tune: stopping and restarting the same one must sound as it did before
  // there was a choice (#1526), and there the bus alone does the fading.
  function dropOut(fade) {
    stopBed(fade);
    if (!music.out) return;
    try {
      music.out.gain.cancelScheduledValues(now());
      music.out.gain.setValueAtTime(music.out.gain.value, now());
      music.out.gain.linearRampToValueAtTime(0.0001, now() + fade);
    } catch (e) { /* silence is the goal; a node that refuses is already gone */ }
    music.out = null;
  }

  function scheduleMusic() {
    if (!AC || !music.playing || !music.mood) return;
    var m = music.mood;
    var spb = 60 / m.bpm / 2;          // نیم‌ضرب
    var steps = m.steps || 8;
    var horizon = now() + 0.6;
    if (!music.out) { music.out = AC.createGain(); music.out.connect(musBus); music.outTrack = music.mood.id; }
    if (m.bed && !music.bed) music.bed = startBed(m.bed);
    while (music.next < horizon) {
      var bar = Math.floor(music.step / steps) % m.chords.length;
      var chord = m.chords[bar];
      var inBar = music.step % steps;
      var t = music.next + (m.swing && inBar % 2 ? spb * m.swing : 0);
      var leadType = m.lead;
      var leadOct = m.leadOct === undefined ? 1 : m.leadOct;

      if (m.pad && (m.padAt ? m.padAt.indexOf(inBar) >= 0 : inBar === 0)) {
        // پد آرام
        (m.padNotes || [0, 2, 4]).forEach(function (d, i) {
          var low = m.padLow === undefined ? -1 : m.padLow;
          swell(m.pad, noteFreq(m, chord + d, i === 0 ? low : 0), t, m.padGain || 0.06, m.padAttack || 0.4, spb * (m.padLen || steps));
        });
      }
      if (m.drone && inBar === 0) swell('sine', noteFreq(m, chord, -1), t, m.drone, 0.4, spb * steps);

      if (m.style === 'tremolo') {
        var f = noteFreq(m, chord + m.notes[inBar % m.notes.length], leadOct);
        if (inBar % 4 === 3) {
          for (var k = 0; k < 4; k++) pluck(leadType, f, t + k * spb / 4, m.tremGain, 0.005, spb * 0.3, spb * 0.35);
        } else {
          pluck(leadType, f, t, m.leadGain, 0.005, spb * 1.4, spb * 1.5);
        }
      } else if (m.style === 'motif') {
        if (!music.motif) music.motif = motifOf(m.seed, steps * 2);
        var step = music.motif[music.step % music.motif.length];
        if (step !== null) pluck(leadType, noteFreq(m, chord + step, leadOct), t, m.leadGain, 0.005, spb * 1.8, spb * 2);
      } else if (m.style === 'arp') {
        pluck(leadType, noteFreq(m, chord + m.notes[inBar % m.notes.length], leadOct), t, m.leadGain, 0.01, spb * 0.9, spb);
      } else if (inBar % (m.every || 2) === 0 && Math.random() < (m.density || 0.55)) {
        // ملودی پراکنده
        var deg = chord + [0, 2, 4, 6][Math.floor(Math.random() * 4)];
        var len = m.leadLen || 1.6;
        pluck(leadType, noteFreq(m, deg, leadOct), t, m.leadGain || 0.035, 0.02, spb * len, spb * (len + 0.4));
      }
      if (m.bass && inBar % 2 === 0) {
        pluck('triangle', noteFreq(m, chord + m.bass.walk[(inBar / 2) % m.bass.walk.length], -1), t, m.bass.gain, 0.01, spb * 1.8, spb * 1.9);
      }
      if (m.hit && m.hit.steps.indexOf(inBar) >= 0) brush(m.hit, t);
      music.step++;
      music.next += spb;
    }
  }

  var audioApi = {
    ready: function () { return audioReady; },
    unlock: function () {
      var ctx = ensureAudio();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      audioReady = true;
      if (music.mood && state.settings.music && !music.playing) audioApi.music(music.moodName);
    },
    sfx: function (name) {
      if (!state.settings.sfx) return;
      if (!AC) { if (!audioReady) return; ensureAudio(); }
      if (!AC) return;
      if (AC.state === 'suspended') AC.resume();
      var f = SFX[name];
      if (f) { try { f(); } catch (e) { /* صدا هیچ‌وقت نباید بازی را بخواباند */ } }
    },
    music: function (moodName) {
      music.moodName = moodName;
      // 'auto', or anything the table does not know, plays the page's own tune. The saved value
      // is left alone: a newer version's track must survive a visit to an older one (#1526).
      var find = function (id) { return TRACKS.filter(function (t) { return t.id === id; })[0]; };
      music.mood = find(state.settings.musicTrack) ||
        find(Object.prototype.hasOwnProperty.call(MOOD_TRACK, moodName) ? MOOD_TRACK[moodName] : MOOD_TRACK.menu);
      if (!state.settings.music || !audioReady) return;
      ensureAudio();
      if (!AC) return;
      if (AC.state === 'suspended') AC.resume();
      if (music.timer) clearInterval(music.timer);
      if (music.outTrack !== music.mood.id) dropOut(0.12);
      music.motif = null;
      music.playing = true;
      music.step = 0;
      music.next = now() + 0.15;
      musBus.gain.cancelScheduledValues(now());
      musBus.gain.setValueAtTime(musBus.gain.value, now());
      musBus.gain.linearRampToValueAtTime(music.mood.air, now() + 1.6);
      music.timer = setInterval(scheduleMusic, 120);
      scheduleMusic();
    },
    stopMusic: function (fade) {
      if (!AC || !music.playing) { music.playing = false; return; }
      var d = fade === undefined ? 0.6 : fade;
      try {
        musBus.gain.cancelScheduledValues(now());
        musBus.gain.setValueAtTime(musBus.gain.value, now());
        musBus.gain.linearRampToValueAtTime(0.0001, now() + d);
      } catch (e) { /* بی‌خیال */ }
      stopBed(d);
      music.playing = false;
      if (music.timer) { clearInterval(music.timer); music.timer = null; }
    },
    sfxOn: function () { return !!state.settings.sfx; },
    setSfx: function (on) { state.settings.sfx = !!on; saveSettings(); },
    setMusic: function (on) {
      state.settings.music = !!on;
      saveSettings();
      // #1140: a page that never asked for music (Piano) must stay silent; the old 'menu' fallback
      // started the menu tune under the keys when the switch was turned on.
      if (on) { if (music.moodName) audioApi.music(music.moodName); } else audioApi.stopMusic(0.25);
    },
    // the saved choice as it will be played: a known track id, or 'auto'
    track: function () {
      var id = state.settings.musicTrack;
      return TRACKS.some(function (t) { return t.id === id; }) ? id : 'auto';
    },
    setTrack: function (id) {
      state.settings.musicTrack = TRACKS.some(function (t) { return t.id === id; }) ? id : 'auto';
      saveSettings();
      // a page without a mood stays silent (#1140), and choosing never turns the music on
      if (state.settings.music && music.moodName) audioApi.music(music.moodName);
    }
  };
  Chogan.audio = audioApi;

  /* ==== PIANO VOICE START ==== */
  // Piano (#972). An SFX entry is fire-and-forget, but a piano key sounds for as long as
  // it is held and stops when it is lifted, so this voice hands back a handle whose
  // stop() starts the release. It is a function of its own rather than an SFX entry for
  // that reason; every other sound keeps going through sfx().
  // #1019: one compressor shared by every key. The voice is now loud enough for a phone
  // speaker, and a chord of several such notes would clip without it.
  var pianoBus = null, pianoBusOf = null;
  function pianoOut() {
    if (pianoBus && pianoBusOf === AC) return pianoBus;
    pianoBus = AC.createDynamicsCompressor();
    pianoBus.threshold.setValueAtTime(0, 0);
    pianoBus.knee.setValueAtTime(0, 0);
    pianoBus.ratio.setValueAtTime(12, 0);
    pianoBus.attack.setValueAtTime(0.003, 0);
    pianoBus.release.setValueAtTime(0.25, 0);
    pianoBus.connect(sfxBus);
    pianoBusOf = AC;
    pianoFxSync();
    return pianoBus;
  }
  // #1746: reverb, echo and chorus, off by default. Each is a wet-only send taken from the bus
  // after the compressor, so the dry path (bus to sfxBus) is the one it always was. A switched-off
  // effect is disconnected from the bus, not muted, and its nodes are built only the first time
  // it is switched on: with all three off the graph is exactly the old one. Three effects in
  // all, never one node per note, so fast playing costs nothing more (#1159).
  var pianoFxWant = { reverb: false, echo: false, chorus: false };
  var pianoFx = null, pianoFxOf = null;
  function pianoFxBuild(name) {
    var send = AC.createGain(), wet = AC.createGain(), n;
    if (name === 'reverb') {
      // a generated impulse response: noise fading out over 1.4 s, a different one per ear
      var rate = AC.sampleRate || 44100, len = Math.floor(rate * 1.4), buf = AC.createBuffer(2, len, rate), ch, i, d;
      for (ch = 0; ch < 2; ch++) {
        d = buf.getChannelData(ch);
        for (i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
      }
      n = AC.createConvolver();
      n.buffer = buf;
      wet.gain.setValueAtTime(0.5, 0);
      send.connect(n); n.connect(wet);
    } else if (name === 'echo') {
      n = AC.createDelay(1);
      n.delayTime.setValueAtTime(0.3, 0);
      var fb = AC.createGain();
      fb.gain.setValueAtTime(0.35, 0);
      wet.gain.setValueAtTime(0.45, 0);
      send.connect(n); n.connect(fb); fb.connect(n); n.connect(wet);
    } else {
      // a short delay swept slowly by a low oscillator: the copy drifts in pitch against the dry note
      n = AC.createDelay(0.1);
      n.delayTime.setValueAtTime(0.025, 0);
      var lfo = AC.createOscillator(), depth = AC.createGain();
      lfo.frequency.setValueAtTime(0.7, 0);
      depth.gain.setValueAtTime(0.004, 0);
      lfo.connect(depth); depth.connect(n.delayTime);
      lfo.start(0);
      wet.gain.setValueAtTime(0.6, 0);
      send.connect(n); n.connect(wet);
    }
    wet.connect(sfxBus);
    return { send: send, on: false };
  }
  function pianoFxSync() {
    if (!AC || pianoBusOf !== AC) return;
    if (pianoFxOf !== AC) { pianoFx = {}; pianoFxOf = AC; }
    Object.keys(pianoFxWant).forEach(function (name) {
      var want = pianoFxWant[name] === true;
      if (want && !pianoFx[name]) pianoFx[name] = pianoFxBuild(name);
      var fx = pianoFx[name];
      if (!fx || fx.on === want) return;
      if (want) pianoBus.connect(fx.send); else pianoBus.disconnect(fx.send);
      fx.on = want;
    });
  }
  audioApi.pianoFx = function (o) {
    o = o || {};
    Object.keys(pianoFxWant).forEach(function (k) { pianoFxWant[k] = o[k] === true; });
    pianoFxSync();
  };
  // #1159: on Android, fast playing crackled and cut out. Each note ran three oscillators,
  // three gains and its own filter, and held notes piled up past a hundred oscillators. A
  // note is now one oscillator whose wave carries the partials, and only a few ring. Ten,
  // one per finger; a note already let go is dropped before one whose key is still down,
  // or a held bass note went silent under a fast run.
  var PIANO_VOICES = 10;
  var pianoRinging = [];
  // #1743: six instruments. Each is one periodic wave (its partials) plus an envelope, so a
  // note is still one oscillator and the voice limit above is unchanged. Loudness is matched
  // to the acoustic voice by 'level' (the strike, as the envelope peak times the sum of the
  // wave's partials); a held organ or synth is judged louder than its number, so those sit lower.
  // 'sustain' notes hold until the key lifts (up to 8 s, then fade) instead of decaying.
  // The wave can only carry harmonics, so the music box's bell is harmonic 3 and 6 rather than
  // a true inharmonic overtone, and the Rhodes' bell partial cannot fade faster than the body.
  var PIANO_WAVES = {
    acoustic: [0, 0.81, 0.6, 0.21, 0, 0.032],
    bright: [0, 0.6, 0.7, 0.45, 0.3, 0.18, 0.1, 0.06],
    rhodes: [0, 1, 0.1, 0, 0.22, 0, 0, 0.05],
    synth: [0, 1, 0.5, 0.33, 0.25, 0.18, 0.12, 0.08, 0.05],
    musicbox: [0, 1, 0, 0.3, 0, 0, 0.18, 0, 0, 0.05],
    organ: [0, 0.8, 0.55, 0.4, 0.25, 0, 0.15, 0, 0.1]
  };
  var PIANO_LEVEL = { bright: 0.85, rhodes: 0.8, synth: 0.62, musicbox: 0.8, organ: 0.6 };
  // [tau, after] of a release by lifting the key; acoustic keeps the #1114 values
  var PIANO_RELEASE = { acoustic: [0.06, 0.4], bright: [0.05, 0.35], rhodes: [0.08, 0.45], synth: [0.07, 0.3], musicbox: [0.05, 0.3], organ: [0.025, 0.15] };
  var PIANO_PEDAL_FADE = 1.3; // time constant (s) of a note lifted under the pedal: a few seconds to a whisper
  var pianoWaves = {}, pianoWavesOf = null;
  function pianoTimbre(name) {
    if (pianoWavesOf !== AC) { pianoWaves = {}; pianoWavesOf = AC; }
    if (pianoWaves[name]) return pianoWaves[name];
    // acoustic: sine amplitudes of harmonics 1-5: the old triangle, plus its 2nd at 0.6 and 3rd at
    // 0.3 (strong upper partials, as a phone speaker hardly plays the low fundamentals)
    var imag = new Float32Array(PIANO_WAVES[name]);
    pianoWaves[name] = AC.createPeriodicWave(new Float32Array(imag.length), imag, { disableNormalization: true });
    return pianoWaves[name];
  }
  function pianoLife(name, freq) {
    var life = Math.max(1.2, Math.min(4.5, 4.5 - Math.log(freq / 130) * 1.4));
    if (name === 'bright') return Math.max(1, life * 0.75);
    if (name === 'rhodes') return Math.max(1.5, life * 0.9);
    if (name === 'musicbox') return Math.max(0.9, Math.min(2.2, life * 0.45));
    if (name === 'synth' || name === 'organ') return 8;
    return life;
  }
  // the envelope of one note on 'env', from t0, for a note of 'life' seconds
  function pianoEnvelope(name, env, t0, life) {
    var g = env.gain, peak = 0.5, sum = 0, w = PIANO_WAVES[name], i;
    if (name !== 'acoustic') {
      for (i = 0; i < w.length; i++) sum += w[i];
      peak = PIANO_LEVEL[name] / sum;
    }
    g.setValueAtTime(0.0001, t0);
    if (name === 'bright') {
      g.exponentialRampToValueAtTime(peak, t0 + 0.004);
      g.exponentialRampToValueAtTime(peak * 0.5, t0 + 0.25);
      g.exponentialRampToValueAtTime(peak * 0.25, t0 + life * 0.6);
      g.exponentialRampToValueAtTime(peak * 0.08, t0 + life);
    } else if (name === 'rhodes') {
      g.exponentialRampToValueAtTime(peak, t0 + 0.02);
      g.exponentialRampToValueAtTime(peak * 0.55, t0 + 0.6);
      g.exponentialRampToValueAtTime(peak * 0.28, t0 + life * 0.6);
      g.exponentialRampToValueAtTime(peak * 0.1, t0 + life);
    } else if (name === 'musicbox') {
      g.exponentialRampToValueAtTime(peak, t0 + 0.003);
      g.exponentialRampToValueAtTime(peak * 0.25, t0 + 0.35);
      g.exponentialRampToValueAtTime(peak * 0.1, t0 + life * 0.6);
      g.exponentialRampToValueAtTime(peak * 0.04, t0 + life);
    } else if (name === 'synth') {
      g.exponentialRampToValueAtTime(peak, t0 + 0.09);
      g.exponentialRampToValueAtTime(peak * 0.8, t0 + 0.4);
      g.exponentialRampToValueAtTime(peak * 0.8, t0 + life);
    } else if (name === 'organ') {
      g.exponentialRampToValueAtTime(peak, t0 + 0.015);
      g.exponentialRampToValueAtTime(peak * 0.95, t0 + life);
    } else {
      g.exponentialRampToValueAtTime(peak, t0 + 0.006);
      g.exponentialRampToValueAtTime(peak * 0.6, t0 + 0.3);
      // #1114: the old tail held a fifth of the strike for seconds and then dropped to silence in
      // 0.3 s, which a held note heard as "lower, then it just stops". Each stage now keeps
      // falling and the last one is a slow fade, so no stretch is flat and no step is a cliff.
      g.exponentialRampToValueAtTime(peak * 0.3, t0 + life * 0.6);
      g.exponentialRampToValueAtTime(peak * 0.1, t0 + life);
    }
    g.exponentialRampToValueAtTime(0.0001, t0 + life + 0.8);
  }
  var PIANO_NAMES = ['acoustic', 'bright', 'rhodes', 'synth', 'musicbox', 'organ'];
  // One note of a struck string as samples. A real string is not a perfect harmonic series: stiffness
  // pushes the partials sharp (inharmonicity B, larger for short thick treble strings); high partials
  // die faster than low ones; most notes have two or three strings a hair apart, whose beating gives
  // the slow shimmer; the hammer adds a short thump. Each partial is a rotating phasor (one complex
  // multiply per sample, no sin() in the loop) so a note costs a few ms to render. Cached per pitch.
  var pianoSamples = {};
  function pianoSample(freq) {
    if (!AC || !AC.createBuffer || !AC.createBufferSource) return null;
    var key = Math.round(freq * 100) + '@' + (AC.sampleRate || 44100);
    if (pianoSamples[key]) return pianoSamples[key];
    var rate = AC.sampleRate || 44100;
    var secs = Math.max(1.6, Math.min(4.2, 4.5 - Math.log(freq / 130) * 1.4) + 0.4);
    var n = Math.floor(rate * secs), buf, d, i, p, s, k;
    try { buf = AC.createBuffer(1, n, rate); d = buf.getChannelData(0); } catch (e) { return null; }
    var B = Math.min(0.004, 0.00012 * Math.pow(freq / 130.8, 1.8));
    var top = Math.min(12, Math.floor(rate * 0.42 / freq));
    var tau0 = secs * 0.55;
    for (p = 1; p <= top; p++) {
      var f = freq * p * Math.sqrt(1 + B * p * p);
      if (f > rate * 0.45) break;
      // the hammer strikes about an eighth along the string, which mutes every eighth partial
      var amp = Math.abs(Math.sin(Math.PI * p * 0.125)) + 0.12;
      amp /= Math.pow(p, 1.05);
      var tau = tau0 / (1 + 0.85 * (p - 1));
      var decay = Math.exp(-1 / (tau * rate));
      // the pair of strings only matters in the lower partials; the rest are a single string, which halves the cost
      for (s = 0; s < (p <= 5 ? 2 : 1); s++) {
        var w = 2 * Math.PI * f * (1 + (s ? 0.0007 : -0.0005)) / rate;
        var c = Math.cos(w), sn = Math.sin(w), re = 1, im = 0, a = amp * (p <= 5 ? 0.5 : 1), nr;
        // a fixed phase per partial keeps the render the same on every device
        var ph = p * 1.7 + s;
        re = Math.cos(ph); im = Math.sin(ph);
        for (i = 0; i < n; i++) {
          d[i] += a * im;
          nr = (re * c - im * sn) * decay; im = (re * sn + im * c) * decay; re = nr;
        }
      }
    }
    // hammer thump: 25 ms of low noise under the strike, from a fixed seed
    var seed = Math.round(freq * 7) | 1, th = Math.floor(rate * 0.025);
    for (i = 0; i < th; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      d[i] += ((seed / 4294967296) * 2 - 1) * 0.35 * (1 - i / th) * (1 - i / th);
    }
    var peak = 0.0001;
    for (i = 0; i < n; i++) { k = Math.abs(d[i]); if (k > peak) peak = k; }
    // a short fade-in (2 ms) avoids a click, the peak matches what the oscillator voice struck at
    var g = 1.6 / peak, fi = Math.floor(rate * 0.002);
    for (i = 0; i < n; i++) d[i] *= g * (i < fi ? i / fi : 1);
    pianoSamples[key] = buf;
    return buf;
  }
  audioApi.piano = function (freq, instrument) {
    if (!state.settings.sfx || !(freq > 0)) return null;
    var name = PIANO_NAMES.indexOf(instrument) >= 0 ? instrument : 'acoustic';
    // The first key is pressed before the document's unlock listener has run (the canvas
    // sees the pointerdown first), so that note was silent. Every call comes from a key
    // press, which is a user gesture, so the context may be made right here.
    if (!AC) ensureAudio();
    if (!AC) return null;
    if (AC.state === 'suspended') AC.resume();
    var t0 = now();
    // a struck string: loud at once, then fading even while held; high notes fade sooner
    var life = pianoLife(name, freq);
    // #1019: the first voice struck at 0.2 and sank to a whisper by the time a held key was
    // a second old, so a Nokia X20 needed full volume to hear it. It now strikes harder and
    // fades to a fifth of the strike over the note's life, and only then to silence.
    var env = AC.createGain(), rel = AC.createGain();
    pianoEnvelope(name, env, t0, life);
    // the release lives on its own gain so lifting a key never has to read back where the
    // decay had got to, which an AudioParam cannot report reliably
    rel.gain.setValueAtTime(1, t0);
    // #1891: the owner heard the filtered oscillator as still artificial. The acoustic voice is now
    // rendered once per pitch from a model of a real string (stretched partials, each with its own
    // decay, two slightly apart strings, a hammer thump) and played as a buffer. No recorded
    // asset: the buffer is computed on the device. An engine without buffers keeps the oscillator.
    var smp = name === 'acoustic' ? pianoSample(freq) : null;
    var osc;
    if (smp) {
      osc = AC.createBufferSource();
      osc.buffer = smp;
    } else {
      osc = AC.createOscillator();
      osc.setPeriodicWave(pianoTimbre(name));
      osc.frequency.setValueAtTime(freq, t0);
    }
    osc.start(t0);
    osc.stop(t0 + life + 0.85);
    // #1891: a struck string is bright for the first moment and then loses its upper partials
    // first; one fixed wave kept the same colour for the whole note, which is what sounds
    // synthetic next to a recorded piano. A low-pass whose cutoff falls over the note does it
    // with one extra node. An engine without BiquadFilter plays the note as before.
    var tone = null;
    if (!smp && name === 'acoustic' && AC.createBiquadFilter) {
      tone = AC.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.setValueAtTime(Math.min(freq * 14, 9000), t0);
      tone.frequency.exponentialRampToValueAtTime(Math.max(freq * 2.5, 600), t0 + life * 0.5);
    }
    // Two strings of one note are never exactly in tune, and the slow beat between them is much of
    // what makes a piano alive. Below about 500 Hz a second oscillator a few cents sharp joins the
    // first; above it the strings are single or too close to hear. A mixer halves the pair so the
    // note is not louder than before.
    var osc2 = null, mix = null;
    if (!smp && tone && freq < 500 && AC.createGain) {
      osc2 = AC.createOscillator();
      osc2.setPeriodicWave(pianoTimbre(name));
      osc2.frequency.setValueAtTime(freq * (1 + 0.0009 + 0.0011 * (1 - freq / 500)), t0);
      osc2.start(t0);
      osc2.stop(t0 + life + 0.85);
      mix = AC.createGain();
      mix.gain.setValueAtTime(0.55, t0);
      osc.connect(mix); osc2.connect(mix); mix.connect(tone);
    } else if (tone) osc.connect(tone);
    if (tone) tone.connect(env); else if (!osc2) osc.connect(env);
    env.connect(rel); rel.connect(pianoOut());
    var ends = t0 + life + 0.85;
    var voice = {
      // fade this note over about 'tau' and stop it 'after' seconds from now
      cut: function (tau, after) {
        var t = now();
        if (t + after >= ends) return;
        ends = t + after;
        try {
          rel.gain.cancelScheduledValues(t);
          rel.gain.setTargetAtTime(0.0001, t, tau);
          osc.stop(ends);
          if (osc2) osc2.stop(ends);
        } catch (e) { /* a note that already ended has nothing to release */ }
      },
      // #1745: lifted under the pedal, the note sinks over a few seconds instead of ringing on at full strength
      fade: function (tau) {
        try { rel.gain.setTargetAtTime(0.0001, now(), tau); } catch (e) { /* ended already */ }
      },
      live: function () { return ends > now(); }
    };
    // #1745: striking a key whose earlier note the pedal is still holding restarts that note: the
    // old voice is damped quickly, or it kept ringing underneath the new one until the pedal came up
    pianoPedalHeld = pianoPedalHeld.filter(function (x) {
      if (x.freq !== freq || !x.v.live()) return x.v.live();
      x.v.cut(0.015, 0.1);
      return false;
    });
    pianoRinging = pianoRinging.filter(function (x) { return x.live(); });
    pianoRinging.push(voice);
    while (pianoRinging.length > PIANO_VOICES) {
      var let_go = pianoRinging.findIndex(function (x) { return x.released; });
      pianoRinging.splice(Math.max(0, let_go), 1)[0].cut(0.008, 0.05);
    }
    var done = false;
    return {
      freq: freq,
      stop: function () {
        if (done) return;
        done = true;
        voice.released = true;
        // #1745: with the pedal down a lifted key is not damped: the note goes on along its own
        // decay (the longer tail) until the pedal comes up. It is already 'released', so the voice
        // limit above still drops it before a key that is still down.
        if (pianoPedalOn) {
          pianoPedalHeld = pianoPedalHeld.filter(function (x) { return x.v.live(); });
          voice.fade(PIANO_PEDAL_FADE);
          pianoPedalHeld.push({ v: voice, freq: freq, tau: PIANO_RELEASE[name][0], after: PIANO_RELEASE[name][1] });
          return;
        }
        voice.cut(PIANO_RELEASE[name][0], PIANO_RELEASE[name][1]);
      }
    };
  };
  // #1745: the sustain pedal. Down: notes whose key is lifted keep ringing. Up: they are released
  // the way a lifted key releases them. Off by default; it never touches a note whose key is still down.
  var pianoPedalOn = false, pianoPedalHeld = [];
  audioApi.pianoPedal = function (on) {
    on = !!on;
    if (on === pianoPedalOn) return on;
    pianoPedalOn = on;
    if (!on) {
      var held = pianoPedalHeld;
      pianoPedalHeld = [];
      held.forEach(function (x) { x.v.cut(x.tau, x.after); });
    }
    return on;
  };
  /* ==== PIANO VOICE END ==== */

  /* ==== SIGNAL TONE START ==== */
  // Morse Lamp (#1608) needs a steady tone switched on and off on exact times, which the
  // fire-and-forget SFX table cannot do. 'plan' is [start, length] pairs in seconds from now;
  // without one the tone holds (a pressed telegraph key) until stop(), never longer than 3s,
  // so a lost key-up cannot leave it ringing. Null when effects are off.
  audioApi.signal = function (freq, plan) {
    if (!state.settings.sfx || !(freq > 0)) return null;
    if (!AC) ensureAudio();
    if (!AC) return null;
    if (AC.state === 'suspended') AC.resume();
    var t0 = now() + 0.02, held = !plan || !plan.length;
    var list = held ? [[0, 3]] : plan;
    var osc = AC.createOscillator(), g = AC.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0, t0);
    var end = 0;
    list.forEach(function (p) {
      var a = t0 + p[0], b = a + p[1];
      // a short ramp at both ends, or every dot starts and ends with a click
      g.gain.setValueAtTime(0, a);
      g.gain.linearRampToValueAtTime(0.3, a + 0.008);
      g.gain.setValueAtTime(0.3, b - 0.008);
      g.gain.linearRampToValueAtTime(0, b);
      end = Math.max(end, b);
    });
    osc.connect(g); g.connect(sfxBus);
    osc.start(t0);
    osc.stop(end + 0.05);
    var done = false;
    return {
      stop: function () {
        if (done) return;
        done = true;
        try {
          var t = now();
          g.gain.cancelScheduledValues(t);
          g.gain.setTargetAtTime(0, t, 0.006);
          osc.stop(t + 0.05);
        } catch (e) { /* a tone that already ended has nothing to stop */ }
      }
    };
  };
  /* ==== SIGNAL TONE END ==== */

  /* =========================================================== لرزش */

  var HAPTICS = {
    tap: [8],
    select: [5],
    success: [12, 40, 18],
    // one short pulse: the old double buzz (26-60-26) felt like a scolding on every wrong tap (#1041)
    error: [14],
    win: [10, 40, 10, 40, 30],
    warn: [16]
  };
  Chogan.haptic = function (type) {
    if (!state.settings.haptics) return;
    if (!global.navigator || !global.navigator.vibrate) return;
    var p = HAPTICS[type] || HAPTICS.tap;
    try { global.navigator.vibrate(p); } catch (e) { /* دستگاه پشتیبانی نمی‌کند */ }
  };
  // بازخورد استاندارد یک لمس: صدا + لرزش با هم
  Chogan.feedback = function (kind) {
    var map = { tap: ['tap', 'tap'], select: ['select', 'select'], good: ['good', 'success'],
      bad: ['bad', 'error'], win: ['win', 'win'], coin: ['coin', 'success'], place: ['place', 'tap'], clack: ['clack', 'tap'], flint: ['flint', 'tap'],
      whoosh: ['whoosh', null], thud: ['thud', 'tap'], roll: ['roll', null], pin: ['pin', null] };
    var m = map[kind] || map.tap;
    audioApi.sfx(m[0]);
    // a throw has no touch to answer, so it makes a sound without a buzz
    if (m[1]) Chogan.haptic(m[1]);
  };

  /* =========================================================== سکه */

  function isPrice(n) { return typeof n === 'number' && n > 0 && Math.floor(n) === n && n < Infinity; }
  var coinsApi = {
    get: function () { return state.coins; },
    // spend(-5) raised the balance and spend(NaN) saved it as null (#540): only a
    // whole positive price is a price
    can: function (n) { return isPrice(n) && state.coins >= n; },
    add: function (n, silent) {
      n = Math.max(0, Math.round(n));
      if (!n) return state.coins;
      mutate('coins', function (c) { return (typeof c === 'number' ? c : 0) + n; });
      bump('coinsEarned', n);
      Chogan.achievements.check();
      if (!silent) Chogan.ui.coinFly(n);
      return state.coins;
    },
    spend: function (n) {
      if (!isPrice(n)) return false;
      var fresh = appStore.get('coins', state.coins);
      if (typeof fresh === 'number') state.coins = fresh;
      if (state.coins < n) return false;
      state.coins -= n;
      appStore.set('coins', state.coins);
      Chogan.ui.refreshCoins();
      return true;
    }
  };
  Chogan.coins = coinsApi;

  function bump(key, by) {
    state.counters[key] = (state.counters[key] || 0) + (by === undefined ? 1 : by);
    appStore.set('counters', state.counters);
    return state.counters[key];
  }
  Chogan.counter = function (key) { return state.counters[key] || 0; };
  Chogan.bump = bump;

  /* ======================================================= دستاوردها */

  // متن دستاورد به زبان جاری، و اگر ترجمه نشده به انگلیسی. منو هم از همین
  // استفاده می‌کند تا منطق زبان دو جا تکرار نشود.
  Chogan.achText = function (d) {
    var l = state.settings.lang;
    // a description that names a colour has an E-ink wording beside it (#2010)
    var ink = state.settings.colors === 'eink' && d['d' + l + '_ink'];
    return { title: d[l] || d.en, sub: ink || d['d' + l] || d.den };
  };

  // Every award's id and icon. Their titles and descriptions are in lib/awards.js, loaded
  // on first need (#1393): 320 KB of texts in every language slowed each game's start on
  // old WebViews. A new award needs a line here and one with the same id there.
  var ACH = [
    { id: 'first-play', icon: 'star' },
    { id: 'play-10', icon: 'star' },
    { id: 'play-50', icon: 'medal' },
    { id: 'play-200', icon: 'trophy' },
    { id: 'sampler', icon: 'palette' },
    { id: 'coins-100', icon: 'coin' },
    { id: 'coins-1000', icon: 'coin' },
    { id: 'daily-1', icon: 'calendar' },
    { id: 'daily-25', icon: 'calendar' },
    { id: 'streak-3', icon: 'flame' },
    { id: 'streak-7', icon: 'flame' },
    { id: 'streak-30', icon: 'flame' },
    { id: 'tier-silver', icon: 'medal' },
    { id: 'tier-gold', icon: 'medal' },
    { id: 'tier-diamond', icon: 'gem' },
    { id: 'tier-legend', icon: 'crown' },
    { id: 'night-owl', icon: 'moon' },
    { id: 'td-win', icon: 'tower' },
    { id: 'td-perfect', icon: 'shield' },
    { id: 'td-stars', icon: 'star' },
    { id: 'td-endless', icon: 'infinity' },
    { id: 'sd-win', icon: 'grid' },
    { id: 'sd-expert', icon: 'brain' },
    { id: 'sd-clean', icon: 'sparkle' },
    { id: 'sd-fast', icon: 'bolt' },
    { id: 'sd-killer', icon: 'sparkle' },
    { id: 'ms-win', icon: 'mine' },
    { id: 'ms-large', icon: 'mine' },
    { id: 'ms-fast', icon: 'bolt' },
    { id: 'dt-win', icon: 'box' },
    { id: 'dt-hard', icon: 'brain' },
    { id: 'dt-chain', icon: 'link' },
    { id: 'dt-shutout', icon: 'crown' },
    { id: 'ng-win', icon: 'grid' },
    { id: 'ng-large', icon: 'palette' },
    { id: 'ng-fast', icon: 'bolt' },
    { id: 'mc-win', icon: 'gem' },
    { id: 'mc-hard', icon: 'brain' },
    { id: 'mc-capture', icon: 'bolt' },
    { id: 'fc-win', icon: 'crown' },
    { id: 'fc-clean', icon: 'sparkle' },
    { id: 'fc-fast', icon: 'bolt' },
    { id: 'pg-win', icon: 'sparkle' },
    { id: 'pg-centre', icon: 'crown' },
    { id: 'pg-clean', icon: 'brain' },
    { id: 'rv-win', icon: 'medal' },
    { id: 'rv-hard', icon: 'brain' },
    { id: 'rv-corners', icon: 'crown' },
    { id: 'gk-win', icon: 'medal' },
    { id: 'gk-hard', icon: 'brain' },
    { id: 'cr-win', icon: 'medal' },
    { id: 'cr-hard', icon: 'brain' },
    { id: 'cr-chain', icon: 'bolt' },
    { id: 'lu-win', icon: 'medal' },
    { id: 'lu-hard', icon: 'brain' },
    { id: 'lu-hunter', icon: 'bolt' },
    { id: 'pa-win', icon: 'medal' },
    { id: 'pa-hard', icon: 'brain' },
    { id: 'pa-hunter', icon: 'bolt' },
    { id: 'yu-win', icon: 'medal' },
    { id: 'yu-hard', icon: 'brain' },
    { id: 'yu-hunter', icon: 'bolt' },
    { id: 'lm-win', icon: 'medal' },
    { id: 'lm-gems', icon: 'gem' },
    { id: 'lm-stars3', icon: 'star' },
    { id: 'lm-journey', icon: 'crown' },
    { id: 'gcv-win', icon: 'medal' },
    { id: 'gcv-stars3', icon: 'star' },
    { id: 'gcv-clean', icon: 'gem' },
    { id: 'gcv-journey', icon: 'crown' },
    { id: 'stk-win', icon: 'medal' },
    { id: 'stk-stars3', icon: 'star' },
    { id: 'stk-streak', icon: 'bolt' },
    { id: 'stk-journey', icon: 'crown' },
    { id: 'jc-win', icon: 'medal' },
    { id: 'jc-rat', icon: 'bolt' },
    { id: 'jc-leap', icon: 'star' },
    { id: 'jc-hard', icon: 'crown' },
    { id: 'prf-win', icon: 'medal' },
    { id: 'prf-urchin', icon: 'bolt' },
    { id: 'prf-hard', icon: 'crown' },
    { id: 'egg-win', icon: 'medal' },
    { id: 'egg-stars3', icon: 'star' },
    { id: 'egg-gold', icon: 'gem' },
    { id: 'egg-journey', icon: 'crown' },
    { id: 'crk-win', icon: 'medal' },
    { id: 'crk-stars3', icon: 'star' },
    { id: 'crk-sixes', icon: 'flame' },
    { id: 'crk-journey', icon: 'crown' },
    { id: 'mgf-win', icon: 'medal' },
    { id: 'mgf-ace', icon: 'flag' },
    { id: 'mgf-stars3', icon: 'trophy' },
    { id: 'mgf-daily', icon: 'calendar' },
    { id: 'sl-win', icon: 'medal' },
    { id: 'sl-ladder', icon: 'star' },
    { id: 'sl-snake', icon: 'flame' },
    { id: 'dr-win', icon: 'medal' },
    { id: 'dr-hard', icon: 'brain' },
    { id: 'dt-180', icon: 'flame' },
    { id: 'bw-win', icon: 'medal' },
    { id: 'bw-hard', icon: 'brain' },
    { id: 'bw-turkey', icon: 'flame' },
    { id: 'sp-win', icon: 'grid' },
    { id: 'sp-five', icon: 'crown' },
    { id: 'sp-tidy', icon: 'bolt' },
    { id: 'jg-win', icon: 'grid' },
    { id: 'jg-48', icon: 'crown' },
    { id: 'jg-clean', icon: 'sparkle' },
    { id: 'ck-win', icon: 'medal' },
    { id: 'ck-hard', icon: 'brain' },
    { id: 'ck-clean', icon: 'crown' },
    { id: 'kl-win', icon: 'crown' },
    { id: 'kl-three', icon: 'medal' },
    { id: 'kl-fast', icon: 'bolt' },
    { id: 'ce-win', icon: 'medal' },
    { id: 'ce-hard', icon: 'brain' },
    { id: 'ce-eight', icon: 'sparkle' },
    { id: 'gr-win', icon: 'medal' },
    { id: 'gr-gin', icon: 'sparkle' },
    { id: 'gr-under', icon: 'bolt' },
    { id: 'sh-win', icon: 'trophy' },
    { id: 'sh-hard', icon: 'brain' },
    { id: 'sh-shelem', icon: 'flame' },
    { id: 'spi-win', icon: 'crown' },
    { id: 'spi-two', icon: 'medal' },
    { id: 'spi-four', icon: 'brain' },
    { id: 'pr-win', icon: 'grid' },
    { id: 'pr-big', icon: 'crown' },
    { id: 'pr-sharp', icon: 'brain' },
    { id: 'gor-win', icon: 'trophy' },
    { id: 'gor-hard', icon: 'brain' },
    { id: 'gor-sharp', icon: 'bolt' },
    { id: 'hop-500', icon: 'flag' },
    { id: 'hop-2k', icon: 'crown' },
    { id: 'hop-summit', icon: 'trophy' },
    { id: 'tnk-win', icon: 'trophy' },
    { id: 'tnk-hard', icon: 'brain' },
    { id: 'tnk-big', icon: 'flame' },
    { id: 'pp-win', icon: 'trophy' },
    { id: 'pp-hard', icon: 'brain' },
    { id: 'pp-rally', icon: 'flame' },
    { id: 'air-win', icon: 'trophy' },
    { id: 'air-hard', icon: 'brain' },
    { id: 'air-shut', icon: 'shield' },
    { id: 'smn-10', icon: 'star' },
    { id: 'smn-20', icon: 'brain' },
    { id: 'smn-daily', icon: 'calendar' },
    { id: 'lit-perfect', icon: 'star' },
    { id: 'lit-big', icon: 'brain' },
    { id: 'lit-daily', icon: 'calendar' },
    { id: 'cor-win', icon: 'trophy' },
    { id: 'cor-hard', icon: 'brain' },
    { id: 'cor-flag', icon: 'flag' },
    { id: 'lnk-win', icon: 'link' },
    { id: 'lnk-hard', icon: 'brain' },
    { id: 'lnk-four', icon: 'grid' },
    { id: 'sum-clean', icon: 'star' },
    { id: 'sum-big', icon: 'brain' },
    { id: 'sum-daily', icon: 'calendar' },
    { id: 'tw-30', icon: 'flag' },
    { id: 'tw-perfect', icon: 'star' },
    { id: 'tw-daily', icon: 'calendar' },
    { id: 'dom-win', icon: 'trophy' },
    { id: 'dom-hard', icon: 'brain' },
    { id: 'dom-big', icon: 'star' },
    { id: 'ws-perfect', icon: 'star' },
    { id: 'ws-hard', icon: 'palette' },
    { id: 'ws-daily', icon: 'calendar' },
    { id: 'fb-win', icon: 'trophy' },
    { id: 'fb-hard', icon: 'star' },
    { id: 'fb-shut', icon: 'shield' },
    { id: 'wg-200', icon: 'flame' },
    { id: 'wg-five', icon: 'shield' },
    { id: 'wg-daily', icon: 'calendar' },
    { id: 'tri-fast', icon: 'bolt' },
    { id: 'tri-deck', icon: 'list' },
    { id: 'tri-daily', icon: 'calendar' },
    { id: 'fr-win', icon: 'trophy' },
    { id: 'fr-hard', icon: 'brain' },
    { id: 'fr-daily', icon: 'calendar' },
    { id: 'pk-win', icon: 'trophy' },
    { id: 'pk-hard', icon: 'brain' },
    { id: 'pk-daily', icon: 'calendar' },
    { id: 'tr-clean', icon: 'star' },
    { id: 'tr-big', icon: 'brain' },
    { id: 'tr-daily', icon: 'calendar' },
    { id: 'sr-win', icon: 'trophy' },
    { id: 'sr-clean', icon: 'shield' },
    { id: 'sr-daily', icon: 'calendar' },
    { id: 'pw-clean', icon: 'star' },
    { id: 'pw-big', icon: 'trophy' },
    { id: 'pw-daily', icon: 'calendar' },
    { id: 'db-2048', icon: 'trophy' },
    { id: 'db-4096', icon: 'flame' },
    { id: 'db-daily', icon: 'calendar' },
    { id: 'sk-best', icon: 'star' },
    { id: 'sk-big', icon: 'trophy' },
    { id: 'sk-daily', icon: 'calendar' },
    { id: 'cx-home', icon: 'trophy' },
    { id: 'cx-clean', icon: 'shield' },
    { id: 'cx-daily', icon: 'calendar' },
    { id: 'cm-win', icon: 'trophy' },
    { id: 'cm-hard', icon: 'star' },
    { id: 'cm-queen', icon: 'crown' },
    { id: 'nd-2048', icon: 'trophy' },
    { id: 'nd-chain', icon: 'flame' },
    { id: 'nd-daily', icon: 'calendar' },
    { id: 'hr-1k', icon: 'trophy' },
    { id: 'hr-flip', icon: 'sparkle' },
    { id: 'hr-daily', icon: 'calendar' },
    { id: 'ci-win', icon: 'trophy' },
    { id: 'ci-hard', icon: 'star' },
    { id: 'ci-clean', icon: 'shield' },
    { id: 'ci-daily', icon: 'calendar' },
    { id: 'fl-five', icon: 'trophy' },
    { id: 'fl-cross', icon: 'sparkle' },
    { id: 'fl-long', icon: 'flame' },
    { id: 'fl-daily', icon: 'calendar' },
    { id: 'mo-run', icon: 'trophy' },
    { id: 'mo-close', icon: 'flame' },
    { id: 'mo-daily', icon: 'calendar' },
    { id: 'mu-clear', icon: 'trophy' },
    { id: 'mu-hard', icon: 'star' },
    { id: 'mu-feast', icon: 'flame' },
    { id: 'mu-daily', icon: 'calendar' },
    { id: 'ft-1000', icon: 'trophy' },
    { id: 'ft-triple', icon: 'flame' },
    { id: 'ft-streak', icon: 'bolt' },
    { id: 'ft-daily', icon: 'calendar' },
    { id: 'fd-250', icon: 'trophy' },
    { id: 'fd-yacht', icon: 'star' },
    { id: 'fd-bonus', icon: 'medal' },
    { id: 'fd-daily', icon: 'calendar' },
    { id: 'hc-500', icon: 'trophy' },
    { id: 'hc-triple', icon: 'flame' },
    { id: 'hc-streak', icon: 'bolt' },
    { id: 'hc-daily', icon: 'calendar' },
    { id: 'hx-win', icon: 'medal' },
    { id: 'hx-hard', icon: 'crown' },
    { id: 'hx-lean', icon: 'bolt' },
    { id: 'gs-finish', icon: 'medal' },
    { id: 'dl-win', icon: 'trophy' },
    { id: 'dl-hard', icon: 'bolt' },
    { id: 'dl-crowd', icon: 'star' },
    { id: 'ln-first', icon: 'moon' },
    { id: 'ln-ace', icon: 'sparkle' },
    { id: 'ln-ten', icon: 'trophy' },
    { id: 'ln-daily', icon: 'calendar' },
    { id: 'cn-win', icon: 'medal' },
    { id: 'cn-hard', icon: 'crown' },
    { id: 'cn-all', icon: 'star' },
    { id: 'fo-win', icon: 'medal' },
    { id: 'fo-hard', icon: 'crown' },
    { id: 'fo-quick', icon: 'bolt' },
    { id: 'snt-win', icon: 'trophy' },
    { id: 'snt-hard', icon: 'crown' },
    { id: 'nj-win', icon: 'trophy' },
    { id: 'nj-hard', icon: 'crown' },
    { id: 'nj-dwarf', icon: 'coin' },
    { id: 'hm-big', icon: 'trophy' },
    { id: 'hm-row', icon: 'star' },
    { id: 'hm-bal', icon: 'medal' },
    { id: 'hm-daily', icon: 'calendar' },
    { id: 'po-win', icon: 'medal' },
    { id: 'po-hard', icon: 'crown' },
    { id: 'po-clean', icon: 'star' },
    { id: 'sg-win', icon: 'medal' },
    { id: 'sg-hard', icon: 'crown' },
    { id: 'sg-drop', icon: 'star' },
    { id: 'pf-win', icon: 'medal' },
    { id: 'pf-three', icon: 'star' },
    { id: 'pf-catch', icon: 'sparkle' },
    { id: 'pf-daily', icon: 'calendar' },
    { id: 'ld-win', icon: 'medal' },
    { id: 'ld-hard', icon: 'crown' },
    { id: 'ld-edge', icon: 'star' },
    { id: 'ld-daily', icon: 'calendar' },
    { id: 'cw-win', icon: 'medal' },
    { id: 'cw-three', icon: 'crown' },
    { id: 'cw-daily', icon: 'calendar' },
    { id: 'cw-star', icon: 'star' },
    { id: 'mz-win', icon: 'medal' },
    { id: 'mz-big', icon: 'trophy' },
    { id: 'mz-clean', icon: 'crown' },
    { id: 'mz-daily', icon: 'calendar' },
    { id: 'spd-win', icon: 'trophy' },
    { id: 'spd-hard', icon: 'bolt' },
    { id: 'spd-daily', icon: 'calendar' },
    { id: 'pc-win', icon: 'medal' },
    { id: 'pc-three', icon: 'star' },
    { id: 'pc-tulip', icon: 'sparkle' },
    { id: 'pc-daily', icon: 'calendar' },
    { id: 'pn-tune', icon: 'music' },
    { id: 'pn-all', icon: 'crown' },
    { id: 'hu-win', icon: 'palette' },
    { id: 'hu-hard', icon: 'crown' },
    { id: 'hu-four', icon: 'bolt' },
    { id: 'dk-win', icon: 'trophy' },
    { id: 'dk-hard', icon: 'crown' },
    { id: 'dk-trans', icon: 'bolt' },
    { id: 'kk-win', icon: 'trophy' },
    { id: 'kk-hard', icon: 'crown' },
    { id: 'kk-five', icon: 'star' },
    { id: 'ql-win', icon: 'medal' },
    { id: 'ql-full', icon: 'crown' },
    { id: 'ql-big', icon: 'star' },
    { id: 'ql-daily', icon: 'calendar' },
    { id: 'wp-win', icon: 'medal' },
    { id: 'wp-hard', icon: 'star' },
    { id: 'wp-all', icon: 'crown' },
    { id: 'wp-daily', icon: 'calendar' },
    { id: 'fw-win', icon: 'medal' },
    { id: 'fw-fast', icon: 'star' },
    { id: 'fw-hard', icon: 'crown' },
    { id: 'fw-daily', icon: 'calendar' },
    { id: 'trl-win', icon: 'medal' },
    { id: 'trl-big', icon: 'star' },
    { id: 'trl-pure', icon: 'crown' },
    { id: 'trl-daily', icon: 'calendar' },
    { id: 'tt-song', icon: 'medal' },
    { id: 'tt-clean', icon: 'star' },
    { id: 'tt-fast', icon: 'crown' },
    { id: 'tt-all', icon: 'trophy' },
    { id: 'tt-daily', icon: 'calendar' },
    { id: 'pi-win', icon: 'medal' },
    { id: 'pi-hard', icon: 'crown' },
    { id: 'pi-run', icon: 'star' },
    { id: 'pi-daily', icon: 'calendar' },
    { id: 'py-win', icon: 'medal' },
    { id: 'py-clean', icon: 'star' },
    { id: 'py-one', icon: 'crown' },
    { id: 'py-daily', icon: 'calendar' },
    { id: 'wd-win', icon: 'medal' },
    { id: 'wd-sharp', icon: 'brain' },
    { id: 'wd-daily', icon: 'calendar' },
    { id: 'lt-win', icon: 'medal' },
    { id: 'lt-double', icon: 'bolt' },
    { id: 'lt-clean', icon: 'shield' },
    { id: 'lt-hard', icon: 'crown' },
    { id: 'yo-win', icon: 'medal' },
    { id: 'yo-clean', icon: 'shield' },
    { id: 'yo-hard', icon: 'crown' },
    { id: 'arc-win', icon: 'medal' },
    { id: 'arc-bull', icon: 'bolt' },
    { id: 'arc-stars3', icon: 'star' },
    { id: 'arc-journey', icon: 'crown' },
    { id: 'bsr-win', icon: 'medal' },
    { id: 'bsr-hard', icon: 'crown' },
    { id: 'bsr-basra', icon: 'star' },
    { id: 'ttt-win', icon: 'trophy' },
    { id: 'ttt-hard', icon: 'crown' },
    { id: 'ttt-block', icon: 'shield' },
    { id: 'hd-25', icon: 'star' },
    { id: 'hd-50', icon: 'crown' },
    { id: 'hd-daily', icon: 'calendar' },
    { id: 'ap-win', icon: 'trophy' },
    { id: 'ap-hard', icon: 'crown' },
    { id: 'ap-beetle', icon: 'shield' },
    { id: 'hs-win', icon: 'trophy' },
    { id: 'hs-hard', icon: 'crown' },
    { id: 'hs-flag', icon: 'flag' },
    { id: 'wf-win', icon: 'trophy' },
    { id: 'wf-hard', icon: 'bolt' },
    { id: 'wf-clean', icon: 'sparkle' },
    { id: 'tl-win', icon: 'trophy' },
    { id: 'tl-clean', icon: 'shield' },
    { id: 'tl-daily', icon: 'calendar' },
    { id: 'snt-dry', icon: 'shield' },
    { id: 'go-win', icon: 'medal' },
    { id: 'go-hard', icon: 'brain' },
    { id: 'bj-win', icon: 'trophy' },
    { id: 'bj-21', icon: 'sparkle' },
    { id: 'eb-win', icon: 'trophy' },
    { id: 'eb-hard', icon: 'brain' },
    { id: 'eb-run', icon: 'sparkle' },
    { id: 'sn-win', icon: 'trophy' },
    { id: 'sn-hard', icon: 'brain' },
    { id: 'sn-break', icon: 'sparkle' },
    { id: 'gl-win', icon: 'flag' },
    { id: 'gl-deep', icon: 'crown' },
    { id: 'gl-clean', icon: 'shield' },
    { id: 'bg-win', icon: 'medal' },
    { id: 'bg-hard', icon: 'brain' },
    { id: 'bg-gammon', icon: 'crown' },
    { id: 'mr-win', icon: 'medal' },
    { id: 'mr-hard', icon: 'brain' },
    { id: 'mr-clean', icon: 'shield' },
    { id: 'bs-win', icon: 'flag' },
    { id: 'bs-hard', icon: 'brain' },
    { id: 'bs-intact', icon: 'shield' },
    { id: 'br-win', icon: 'link' },
    { id: 'br-large', icon: 'grid' },
    { id: 'br-clean', icon: 'sparkle' },
    { id: 'cb-win', icon: 'lock' },
    { id: 'cb-hard', icon: 'brain' },
    { id: 'cb-quick', icon: 'bolt' },
    { id: 'bo-first', icon: 'grid' },
    { id: 'bo-flawless', icon: 'shield' },
    { id: 'bo-all', icon: 'trophy' },
    { id: 'ps-win', icon: 'trophy' },
    { id: 'ps-hard', icon: 'brain' },
    { id: 'ps-surs', icon: 'sparkle' },
    { id: 'hk-win', icon: 'trophy' },
    { id: 'hk-hard', icon: 'brain' },
    { id: 'hk-kot', icon: 'flame' },
    { id: 'bd-sprint', icon: 'bolt' },
    { id: 'bd-tetris', icon: 'flame' },
    { id: 'bd-marathon', icon: 'trophy' },
    { id: 'mj-win', icon: 'gem' },
    { id: 'mj-turtle', icon: 'crown' },
    { id: 'mj-clean', icon: 'sparkle' },
    { id: 'wo-win', icon: 'forward' },
    { id: 'wo-deep', icon: 'crown' },
    { id: 'wo-clean', icon: 'shield' },
    { id: 'cs-mate', icon: 'crown' },
    { id: 'cs-bot', icon: 'trophy' },
    { id: 'xq-win', icon: 'crown' },
    { id: 'xq-fast', icon: 'bolt' },
    { id: 'xq-clean', icon: 'sparkle' },
    { id: 'jn-win', icon: 'medal' },
    { id: 'jn-hard', icon: 'crown' },
    { id: 'jn-count', icon: 'star' },
    { id: 'st-win', icon: 'medal' },
    { id: 'st-hard', icon: 'crown' },
    { id: 'st-promote', icon: 'star' },
    { id: 'pet-hundred', icon: 'star' },
    { id: 'md-win', icon: 'grid' },
    { id: 'md-expert', icon: 'brain' },
    { id: 'md-clean', icon: 'sparkle' },
    { id: 'md-large', icon: 'crown' },
    { id: 'tb-win', icon: 'grid' },
    { id: 'tb-hard', icon: 'brain' },
    { id: 'tb-pure', icon: 'star' },
    { id: 'tb-daily', icon: 'calendar' },
    { id: 'hn-win', icon: 'grid' },
    { id: 'hn-big', icon: 'crown' },
    { id: 'hn-pure', icon: 'star' },
    { id: 'tk-win', icon: 'grid' },
    { id: 'tk-big', icon: 'crown' },
    { id: 'tk-pure', icon: 'brain' },
    { id: 'tk-daily', icon: 'calendar' },
    { id: 'kak-win', icon: 'grid' },
    { id: 'kak-big', icon: 'crown' },
    { id: 'kak-pure', icon: 'brain' },
    { id: 'kak-daily', icon: 'calendar' },
    { id: 'slk-win', icon: 'grid' },
    { id: 'slk-big', icon: 'crown' },
    { id: 'slk-pure', icon: 'brain' },
    { id: 'slk-daily', icon: 'calendar' },
    { id: 'tn-win', icon: 'grid' },
    { id: 'tn-big', icon: 'crown' },
    { id: 'tn-pure', icon: 'brain' },
    { id: 'tn-daily', icon: 'calendar' },
    { id: 'bub-win', icon: 'grid' },
    { id: 'bub-stars3', icon: 'star' },
    { id: 'bub-drop', icon: 'crown' },
    { id: 'bub-daily', icon: 'calendar' },
    { id: 'nr-win', icon: 'trophy' },
    { id: 'nr-flawless', icon: 'shield' },
    { id: 'nr-perfect', icon: 'crown' },
    { id: 'tmb-all', icon: 'trophy' },
    { id: 'tmb-perfect', icon: 'star' },
    { id: 'tmb-chain', icon: 'sparkle' },
    { id: 'nmb-fast', icon: 'bolt' },
    { id: 'nmb-streak', icon: 'star' },
    { id: 'nmb-make', icon: 'brain' },
    { id: 'rb-win', icon: 'trophy' },
    { id: 'rb-gold', icon: 'star' },
    { id: 'rb-streak', icon: 'flame' },
    { id: 'lp-win', icon: 'trophy' },
    { id: 'lp-perfect', icon: 'star' },
    { id: 'lp-clean', icon: 'shield' },
    { id: 'chp-win', icon: 'trophy' },
    { id: 'chp-chain', icon: 'flame' },
    { id: 'chp-clean', icon: 'shield' },
    { id: 'chp-duo', icon: 'user' },
    { id: 'chp-guard', icon: 'shield' },
    { id: 'sw-win', icon: 'trophy' },
    { id: 'sw-double', icon: 'bolt' },
    { id: 'sw-combo', icon: 'star' },
    { id: 'wu-all', icon: 'trophy' },
    { id: 'wu-gate', icon: 'bolt' },
    { id: 'wu-par', icon: 'star' },
    { id: 'wu-blink', icon: 'bulb' },
    { id: 'wu-volt', icon: 'bolt' },
    { id: 'bn-win', icon: 'trophy' },
    { id: 'bn-loop', icon: 'sparkle' },
    { id: 'bn-par', icon: 'star' },
    { id: 'bn-all', icon: 'crown' },
    { id: 'hp-win', icon: 'trophy' },
    { id: 'hp-swish', icon: 'sparkle' },
    { id: 'hp-stars', icon: 'star' },
    { id: 'bl-win', icon: 'trophy' },
    { id: 'bl-stars', icon: 'star' },
    { id: 'bl-lab', icon: 'sparkle' },
    { id: 'ur-win', icon: 'trophy' },
    { id: 'ur-hard', icon: 'crown' },
    { id: 'ur-shutout', icon: 'shield' },
    { id: 'bdg-win', icon: 'flag' },
    { id: 'bdg-first', icon: 'sparkle' },
    { id: 'bdg-daily', icon: 'calendar' },
    { id: 'gmr-win', icon: 'gem' },
    { id: 'gmr-special', icon: 'sparkle' },
    { id: 'gmr-chain', icon: 'bolt' },
    { id: 'gmr-half', icon: 'medal' },
    { id: 'gmr-all', icon: 'crown' },
    { id: 'gfl-first', icon: 'gem' },
    { id: 'gfl-chain', icon: 'bolt' },
    { id: 'gfl-prism', icon: 'sparkle' },
    { id: 'gfl-ten', icon: 'medal' },
    { id: 'bm-first', icon: 'grid' },
    { id: 'bm-clean', icon: 'shield' },
    { id: 'bm-all', icon: 'trophy' },
    { id: 'mrs-first', icon: 'sparkle' },
    { id: 'mrs-clean', icon: 'shield' },
    { id: 'mrs-words', icon: 'brain' },
    { id: 'mrs-all', icon: 'crown' },
    { id: 'xw-win', icon: 'medal' },
    { id: 'xw-clean', icon: 'star' },
    { id: 'xw-all', icon: 'crown' },
    { id: 'tg-win', icon: 'grid' },
    { id: 'tg-pure', icon: 'brain' },
    { id: 'tg-all', icon: 'crown' },
    { id: 'al-win', icon: 'home' },
    { id: 'al-big', icon: 'grid' },
    { id: 'al-pure', icon: 'brain' },
    { id: 'al-all', icon: 'crown' },
    { id: 'al-daily', icon: 'calendar' },
    { id: 'hnf-win', icon: 'medal' },
    { id: 'hnf-escape', icon: 'flag' },
    { id: 'hnf-king', icon: 'shield' },
    { id: 'hnf-hard', icon: 'crown' },
    { id: 'adp-win', icon: 'medal' },
    { id: 'adp-hard', icon: 'crown' },
    { id: 'adp-goats', icon: 'shield' },
    { id: 'adp-tigers', icon: 'flag' },
    { id: 'hl-win', icon: 'medal' },
    { id: 'hl-table', icon: 'crown' },
    { id: 'hl-leap', icon: 'flag' },
    { id: 'sx-win', icon: 'flag' },
    { id: 'sx-clean', icon: 'star' },
    { id: 'sx-all', icon: 'crown' },
    { id: 'ac-win', icon: 'trophy' },
    { id: 'ac-stars', icon: 'star' },
    { id: 'ac-bounce', icon: 'sparkle' },
    { id: 'ac-daily', icon: 'flag' },
    { id: 'sy-first', icon: 'flag' },
    { id: 'sy-hard', icon: 'star' },
    { id: 'sy-fifty', icon: 'bolt' },
    { id: 'ol-win', icon: 'medal' },
    { id: 'ol-lane', icon: 'flag' },
    { id: 'ol-bloom', icon: 'star' },
    { id: 'wm-win', icon: 'cup' },
    { id: 'wm-early', icon: 'star' },
    { id: 'wm-hard', icon: 'cup' },
    { id: 'lh-win', icon: 'medal' },
    { id: 'lh-par', icon: 'star' },
    { id: 'lh-all', icon: 'crown' },
    { id: 'lx-win', icon: 'medal' },
    { id: 'lx-clean', icon: 'star' },
    { id: 'lx-set', icon: 'crown' },
    { id: 'ddz-win', icon: 'trophy' },
    { id: 'ddz-land', icon: 'crown' },
    { id: 'ddz-hard', icon: 'star' },
    { id: 'lmp-win', icon: 'medal' },
    { id: 'lmp-chapter', icon: 'star' },
    { id: 'lmp-all', icon: 'crown' },
    { id: 'sus-win', icon: 'medal' },
    { id: 'sus-clean', icon: 'star' },
    { id: 'sus-ten', icon: 'crown' },
    { id: 'fgt-win', icon: 'medal' },
    { id: 'fgt-chain', icon: 'bolt' },
    { id: 'fgt-all', icon: 'crown' },
    { id: 'fgt-endless', icon: 'star' },
    { id: 'bed-win', icon: 'medal' },
    { id: 'bed-hard', icon: 'star' },
    { id: 'bed-ten', icon: 'crown' },
    { id: 'sa-first', icon: 'medal' },
    { id: 'sa-chain', icon: 'bolt' },
    { id: 'sa-big', icon: 'star' },
    { id: 'sa-all', icon: 'crown' },
    { id: 'swl-win', icon: 'medal' },
    { id: 'swl-chain', icon: 'bolt' },
    { id: 'swl-gem', icon: 'star' },
    { id: 'swl-all', icon: 'crown' },
    { id: 'orb-win', icon: 'medal' },
    { id: 'orb-long', icon: 'star' },
    { id: 'orb-hard', icon: 'crown' },
    { id: 'orb-daily', icon: 'calendar' },
    { id: 'hat-win', icon: 'medal' },
    { id: 'hat-star', icon: 'star' },
    { id: 'hat-forms', icon: 'trophy' },
    { id: 'hat-all', icon: 'crown' },
    { id: 'kj-first', icon: 'medal' },
    { id: 'kj-double', icon: 'star' },
    { id: 'kj-all', icon: 'crown' },
    { id: 'wfd-win', icon: 'medal' },
    { id: 'wfd-hard', icon: 'star' },
    { id: 'wfd-all', icon: 'trophy' },
    { id: 'wt-done', icon: 'medal' },
    { id: 'wt-big', icon: 'star' },
    { id: 'wt-seven', icon: 'crown' },
    { id: 'lso-win', icon: 'medal' },
    { id: 'lso-hard', icon: 'crown' },
    { id: 'lso-big', icon: 'star' },
    { id: 'clg-first', icon: 'palette' },
    { id: 'clg-six', icon: 'medal' },
    { id: 'clg-all', icon: 'crown' },
    { id: 'clg-rainbow', icon: 'star' },
    { id: 'lbt-first', icon: 'flag' },
    { id: 'lbt-under', icon: 'star' },
    { id: 'lbt-bank', icon: 'bolt' },
    { id: 'lbt-all', icon: 'crown' },
    { id: 'cur-win', icon: 'medal' },
    { id: 'cur-clean', icon: 'star' },
    { id: 'cur-all', icon: 'crown' },
    { id: 'srb-first', icon: 'medal' },
    { id: 'srb-clean', icon: 'star' },
    { id: 'srb-all', icon: 'trophy' },
    { id: 'srb-daily', icon: 'calendar' }
  ];

  // The game an award belongs to, by its id's prefix; null is an award for the whole
  // app (#821). The Awards screen was one flat grid, and a player could not tell which
  // game an award came from. A new game's prefix goes here: a test fails on an award
  // used in a game's page that does not map to that game.
  var ACH_GAME = {
    td: 'tower-defence', sd: 'sudoku', ms: 'minesweeper', dt: 'dots', ng: 'nonogram', mc: 'mancala',
    fc: 'freecell', pg: 'peg', rv: 'reversi', bg: 'backgammon', mr: 'morris', bs: 'battleship',
    br: 'bridges', cb: 'mastermind', bo: 'breakout', ps: 'pasur', mj: 'mahjong', cs: 'chess', hk: 'hokm',
    bd: 'blockdrop', gk: 'gomoku', go: 'go', wo: 'wayout', bj: 'blackjack', eb: 'eightball', sn: 'snooker',
    gl: 'gridlock', cr: 'chain', lu: 'ludo', sl: 'snakes', dr: 'darts', bw: 'bowling', sp: 'sliding',
    jg: 'jigsaw', ck: 'checkers', kl: 'klondike', ce: 'crazyeights', gr: 'ginrummy', sh: 'shelem',
    spi: 'spider', pr: 'pairs', gor: 'gorillas', hop: 'hop', tnk: 'tanks', xq: 'xiangqi', jn: 'janggi', pp: 'pingpong',
    air: 'airhockey', smn: 'simon', lit: 'lights', cor: 'corridor', lnk: 'linkup', sum: 'sums',
    tw: 'towerup', dom: 'dominoes', ws: 'watersort', fb: 'football', wg: 'wrigglers', tri: 'trio',
    fr: 'fourrow', pk: 'peak', tr: 'territories', pw: 'pipes', db: 'doubles', sk: 'storekeeper',
    sr: 'starraid', cx: 'crossing', cm: 'carrom', nd: 'numberdrop', ci: 'circuit',
    nr: 'sideshooter', tmb: 'tumble', nmb: 'nimble', rb: 'rebound', lp: 'leap', chp: 'critterhop', bub: 'bubbles', kak: 'kakuro', hr: 'hillrider', fl: 'flood', mo: 'motorush', mu: 'muncher', ft: 'fitten', fd: 'fivedice', hx: 'hex', ln: 'lander', gs: 'goose', dl: 'dicelands', cn: 'corners', fo: 'fourfold', snt: 'senet', ttt: 'tictactoe', pet: 'petgame', hc: 'honeycomb', nj: 'nainjaune', hm: 'hamlet', po: 'pushout', sg: 'shogi', pf: 'pegfall', ld: 'liarsdice', cw: 'claw', mz: 'maze', spd: 'speed', pc: 'pachinko', pn: 'piano', hu: 'hues', wf: 'wordfall', dk: 'durak', ap: 'apiary', hs: 'hillside', kk: 'koikoi', ql: 'quilt', wp: 'petals', fw: 'fiveletters', trl: 'trails', tl: 'twinlanes', tt: 'tiletunes', pi: 'passit', py: 'pyramid', wd: 'wordsearch', lt: 'latrunculi', hd: 'hoopoe', md: 'mathdoku', tb: 'tilebox', hn: 'hanoi', tk: 'takuzu', ur: 'ur', bdg: 'beadgate', gmr: 'gemrows', mrs: 'morse', xw: 'crossword', tg: 'tangram', al: 'alley', hnf: 'hnefatafl', adp: 'aadupuli', pa: 'pachisi', yu: 'yut', lm: 'lantern', gcv: 'gemcave', egg: 'eggs', st: 'sittuyin', yo: 'yote', arc: 'archery', bsr: 'basra', crk: 'cricket', mgf: 'minigolf', slk: 'slitherlink', tn: 'tents', stk: 'stacker', jc: 'junglechess',
    nr: 'sideshooter', tmb: 'tumble', nmb: 'nimble', rb: 'rebound', gfl: 'gemrows', bm: 'bendmatch', hp: 'hoops', bl: 'ballpit', bub: 'bubbles', kak: 'kakuro', hr: 'hillrider', fl: 'flood', mo: 'motorush', mu: 'muncher', ft: 'fitten', fd: 'fivedice', hx: 'hex', ln: 'lander', gs: 'goose', dl: 'dicelands', cn: 'corners', fo: 'fourfold', snt: 'senet', ttt: 'tictactoe', pet: 'petgame', hc: 'honeycomb', nj: 'nainjaune', hm: 'hamlet', po: 'pushout', sg: 'shogi', pf: 'pegfall', ld: 'liarsdice', cw: 'claw', mz: 'maze', spd: 'speed', pc: 'pachinko', pn: 'piano', hu: 'hues', wf: 'wordfall', dk: 'durak', ap: 'apiary', hs: 'hillside', kk: 'koikoi', ql: 'quilt', wp: 'petals', fw: 'fiveletters', trl: 'trails', tl: 'twinlanes', tt: 'tiletunes', pi: 'passit', py: 'pyramid', wd: 'wordsearch', lt: 'latrunculi', hd: 'hoopoe', md: 'mathdoku', tb: 'tilebox', hn: 'hanoi', tk: 'takuzu', ur: 'ur', bdg: 'beadgate', gmr: 'gemrows', mrs: 'morse', xw: 'crossword', tg: 'tangram', al: 'alley', hnf: 'hnefatafl', adp: 'aadupuli', pa: 'pachisi', yu: 'yut', lm: 'lantern', gcv: 'gemcave', egg: 'eggs', st: 'sittuyin', yo: 'yote', arc: 'archery', bsr: 'basra', crk: 'cricket', mgf: 'minigolf', slk: 'slitherlink', tn: 'tents', stk: 'stacker', jc: 'junglechess',
    sw: 'snowrun', bn: 'carrotcode', wu: 'wireup', hl: 'halma', sx: 'signalbox', ol: 'orchard', wm: 'wordmill', lh: 'longhound', lx: 'lasttile', ddz: 'doudizhu', lmp: 'lamplight', sus: 'suspects', fgt: 'fourgates', bed: 'gardenbeds', sa: 'sandpour', swl: 'sweepline', orb: 'wordorbit', hat: 'hatchling', kj: 'kajchin', wfd: 'wordfold', wt: 'wordtable', lso: 'lasso', cur: 'courier', srb: 'skyribbon',
    nr: 'sideshooter', tmb: 'tumble', nmb: 'nimble', rb: 'rebound', gfl: 'gemrows', bm: 'bendmatch', hp: 'hoops', ac: 'acorn', bl: 'ballpit', bub: 'bubbles', kak: 'kakuro', hr: 'hillrider', fl: 'flood', mo: 'motorush', mu: 'muncher', ft: 'fitten', fd: 'fivedice', hx: 'hex', ln: 'lander', gs: 'goose', dl: 'dicelands', cn: 'corners', fo: 'fourfold', snt: 'senet', ttt: 'tictactoe', pet: 'petgame', hc: 'honeycomb', nj: 'nainjaune', hm: 'hamlet', po: 'pushout', sg: 'shogi', pf: 'pegfall', ld: 'liarsdice', cw: 'claw', mz: 'maze', spd: 'speed', pc: 'pachinko', pn: 'piano', hu: 'hues', wf: 'wordfall', dk: 'durak', ap: 'apiary', hs: 'hillside', kk: 'koikoi', ql: 'quilt', wp: 'petals', fw: 'fiveletters', trl: 'trails', tl: 'twinlanes', tt: 'tiletunes', pi: 'passit', py: 'pyramid', wd: 'wordsearch', lt: 'latrunculi', hd: 'hoopoe', md: 'mathdoku', tb: 'tilebox', hn: 'hanoi', tk: 'takuzu', ur: 'ur', bdg: 'beadgate', gmr: 'gemrows', mrs: 'morse', xw: 'crossword', tg: 'tangram', al: 'alley', hnf: 'hnefatafl', adp: 'aadupuli', pa: 'pachisi', yu: 'yut', lm: 'lantern', gcv: 'gemcave', egg: 'eggs', st: 'sittuyin', yo: 'yote', arc: 'archery', bsr: 'basra', crk: 'cricket', mgf: 'minigolf', slk: 'slitherlink', tn: 'tents', stk: 'stacker', jc: 'junglechess',
    sw: 'snowrun', bn: 'carrotcode', wu: 'wireup', sy: 'sortingyard',
    prf: 'pearlreef',
    clg: 'colouring',
    lbt: 'littleboat',
  };
  // Darts kept Dots' prefix for this one award when #464 renamed the others
  var ACH_GAME_ID = { 'dt-180': 'darts' };
  function achGame(id) {
    if (Object.prototype.hasOwnProperty.call(ACH_GAME_ID, id)) return ACH_GAME_ID[id];
    var p = String(id).split('-')[0];
    return Object.prototype.hasOwnProperty.call(ACH_GAME, p) ? ACH_GAME[p] : null;
  }

  // lib/awards.js sits beside this script. Read while the core runs, when currentScript
  // is still this file, so a game in games/<id>/ and the menu both find it.
  var achTextsSrc = (function () {
    try { var s = document.currentScript; return s && s.src ? s.src : ''; } catch (e) { return ''; }
  })();
  var achTexts = { loaded: false, loading: false, wait: [] };
  // Runs fn once every award has its texts: at once if lib/awards.js is in, else after
  // loading it. A failed load (offline with nothing cached) keeps fn waiting and lets
  // the next call try again; the award itself is already saved by then.
  function achReady(fn) {
    if (achTexts.loaded) { if (fn) fn(); return; }
    if (fn) achTexts.wait.push(fn);
    if (achTexts.loading) return;
    var src = achTextsSrc;
    try {
      if (!src) { var c = document.querySelector('script[src*="lib/chogan.js"]'); src = c ? c.src : ''; }
      if (!src) return;
      var s = document.createElement('script');
      s.src = src.replace(/chogan\.js([?#].*)?$/, 'awards.js');
      s.async = true;
      s.onerror = s.onload = function () {
        if (achTexts.loaded) return;
        achTexts.loading = false;
        if (s.parentNode) s.parentNode.removeChild(s);
      };
      achTexts.loading = true;
      (document.head || document.documentElement).appendChild(s);
    } catch (e) { achTexts.loading = false; }
  }

  var achApi = {
    all: ACH,
    game: achGame,
    def: function (id) { for (var i = 0; i < ACH.length; i++) if (ACH[i].id === id) return ACH[i]; return null; },
    has: function (id) { return !!state.achievements[id]; },
    count: function () { return Object.keys(state.achievements).length; },
    ready: achReady,
    // Called by lib/awards.js: copies each award's texts onto its entry in ACH, so def()
    // and all keep handing out the same objects, now with titles
    addTexts: function (rows) {
      var byId = {};
      for (var i = 0; i < ACH.length; i++) byId[ACH[i].id] = ACH[i];
      for (var j = 0; j < rows.length; j++) {
        var d = byId[rows[j].id];
        if (!d) continue;
        for (var k in rows[j]) if (k !== 'id' && Object.prototype.hasOwnProperty.call(rows[j], k)) d[k] = rows[j][k];
      }
      achTexts.loaded = true;
      achTexts.loading = false;
      var wait = achTexts.wait;
      achTexts.wait = [];
      for (var n = 0; n < wait.length; n++) {
        // one failing caller must not keep the others' notices back
        try { wait[n](); } catch (e) { setTimeout(function () { throw e; }); }
      }
    },
    unlock: function (id) {
      if (state.achievements[id]) return false;
      var d = achApi.def(id);
      if (!d) return false;
      mutate('achievements', function (a) { a[id] = Date.now(); return a; });
      // The notice waits for the award's texts (#1393), so it never shows without a title.
      // Awards come at the end of a game, often several at once next to the result
      // window, so they stay long enough to read (#234)
      achReady(function () {
        Chogan.ui.toast({
          icon: d.icon,
          title: Chogan.achText(d).title,
          sub: Chogan.achText(d).sub,
          ms: 7000
        });
        audioApi.sfx('coin');
        Chogan.haptic('success');
      });
      return true;
    },
    // بررسی دستاوردهای عمومی که فقط به شمارنده‌ها وابسته‌اند
    check: function () {
      var s = state.stats;
      var c = state.counters;
      if (s.plays >= 1) achApi.unlock('first-play');
      if (s.plays >= 10) achApi.unlock('play-10');
      if (s.plays >= 50) achApi.unlock('play-50');
      if (s.plays >= 200) achApi.unlock('play-200');
      if (Object.keys(s.byGame).length >= 4) achApi.unlock('sampler');
      if ((c.coinsEarned || 0) >= 100) achApi.unlock('coins-100');
      if ((c.coinsEarned || 0) >= 1000) achApi.unlock('coins-1000');
      if ((c.dailyDone || 0) >= 1) achApi.unlock('daily-1');
      if ((c.dailyDone || 0) >= 25) achApi.unlock('daily-25');
      if (s.streak.count >= 3) achApi.unlock('streak-3');
      if (s.streak.count >= 7) achApi.unlock('streak-7');
      if (s.streak.count >= 30) achApi.unlock('streak-30');
      var h = new Date().getHours();
      if (h >= 2 && h < 5) achApi.unlock('night-owl');
    }
  };
  Chogan.achievements = achApi;

  /* ============================================================ لیگ */

  var TIERS = [
    { id: 1, key: 'bronze',  color: '#B08050', up: 300,  down: -1 },
    { id: 2, key: 'silver',  color: '#9AA3AB', up: 700,  down: 150 },
    { id: 3, key: 'gold',    color: '#D9A441', up: 1400, down: 420 },
    { id: 4, key: 'diamond', color: '#6BB6C4', up: 2600, down: 950 },
    { id: 5, key: 'legend',  color: '#A57BD1', up: -1,   down: 1900 }
  ];

  // فصل از شنبه شروع می‌شود. کلید فصل، تاریخ همان شنبه است.
  function seasonStart(d) {
    d = d ? new Date(d.getTime()) : new Date();
    d.setHours(0, 0, 0, 0);
    var back = (d.getDay() + 1) % 7;   // getDay: یکشنبه=۰، شنبه=۶
    d.setDate(d.getDate() - back);
    return d;
  }
  function seasonKey(d) { return dateKey(seasonStart(d)); }

  function defaultLeague() {
    return { season: seasonKey(), tier: 1, points: 0, history: [], lastResult: null };
  }

  function rollSeason() {
    if (!state.league) { state.league = defaultLeague(); appStore.set('league', state.league); return; }
    var cur = seasonKey();
    if (state.league.season === cur) return;
    var t = TIERS[state.league.tier - 1];
    var res = 'stayed';
    var newTier = state.league.tier;
    if (t.up > 0 && state.league.points >= t.up) { newTier = Math.min(5, state.league.tier + 1); res = 'promoted'; }
    else if (t.down >= 0 && state.league.points < t.down) { newTier = Math.max(1, state.league.tier - 1); res = 'demoted'; }
    state.league.history.unshift({
      season: state.league.season, points: state.league.points,
      tier: state.league.tier, result: res
    });
    state.league.history = state.league.history.slice(0, 12);
    state.league.tier = newTier;
    state.league.points = 0;
    state.league.season = cur;
    state.league.lastResult = { result: res, tier: newTier, season: state.league.history[0].season };
    appStore.set('league', state.league);
    if (newTier >= 2) achApi.unlock('tier-silver');
    if (newTier >= 3) achApi.unlock('tier-gold');
    if (newTier >= 4) achApi.unlock('tier-diamond');
    if (newTier >= 5) achApi.unlock('tier-legend');
  }

  // حریف‌های آفلاین. ساخته‌شده روی همین دستگاه از بذر فصل و شناسه‌ی ناشناس.
  // هیچ شبکه‌ای در کار نیست و در رابط کاربری هم همین را می‌گوییم.
  var BOT_NAMES = ['آرش', 'نیلوفر', 'کاوه', 'مهسا', 'بهرام', 'رؤیا', 'سامان', 'پریسا', 'تورج', 'شیرین',
    'Lena', 'Mateo', 'Yuki', 'Omar', 'Ingrid', 'Diego', 'Anya', 'Kwame', 'Sofia', 'Noor',
    'رستم', 'گلنار', 'Hugo', 'Mira', 'Tariq', 'Elif', 'Jonas', 'Priya'];
  var BOT_COUNTRIES = ['IR', 'IR', 'IR', 'DE', 'ES', 'JP', 'EG', 'SE', 'MX', 'TR', 'IN', 'BR', 'FR', 'GH', 'IT', 'NL'];

  function leagueTable() {
    rollSeason();
    var lg = state.league;
    var r = rng('league|' + lg.season + '|' + lg.tier + '|' + state.profile.uid);
    var start = seasonStart();
    var elapsed = clamp((Date.now() - start.getTime()) / (7 * 86400000), 0, 1);
    var t = TIERS[lg.tier - 1];
    var target = t.up > 0 ? t.up : 3200;
    var rows = [];
    var names = r.shuffle(BOT_NAMES).slice(0, 19);
    for (var i = 0; i < 19; i++) {
      // توان هر حریف بین ۰٫۳ تا ۱٫۲۵ برابر آستانه‌ی صعود
      var power = 0.3 + r() * 0.95;
      var pts = Math.round(target * power * (0.15 + 0.85 * elapsed) * (0.9 + r() * 0.2));
      rows.push({
        id: 'bot-' + i,
        name: names[i],
        country: r.pick(BOT_COUNTRIES),
        points: Math.max(0, pts),
        me: false
      });
    }
    rows.push({
      id: state.profile.uid,
      name: state.profile.name || Chogan.t('you'),
      country: state.profile.country || '',
      points: lg.points,
      me: true
    });
    rows.sort(function (a, b) { return b.points - a.points || (a.me ? 1 : -1); });
    for (var j = 0; j < rows.length; j++) rows[j].rank = j + 1;
    return rows;
  }

  var leagueApi = {
    tiers: TIERS,
    tier: function () { rollSeason(); return TIERS[state.league.tier - 1]; },
    state: function () { rollSeason(); return state.league; },
    table: leagueTable,
    endsIn: function () {
      var end = seasonStart().getTime() + 7 * 86400000;
      return Math.max(0, end - Date.now());
    },
    add: function (points) {
      rollSeason();
      points = Math.max(0, Math.round(points));
      state.league.points += points;
      appStore.set('league', state.league);
      if (points && Chogan.cloud) Chogan.cloud.score(state.league.points);
      return points;
    },
    clearLastResult: function () {
      if (state.league) { state.league.lastResult = null; appStore.set('league', state.league); }
    }
  };
  Chogan.league = leagueApi;

  /* ============================================================ آمار */

  function touchStreak() {
    var s = state.stats.streak;
    var today = dateKey();
    if (s.last === today) return;
    var y = new Date(); y.setDate(y.getDate() - 1);
    s.count = (s.last === dateKey(y)) ? s.count + 1 : 1;
    s.last = today;
    if (s.count > (s.best || 0)) s.best = s.count;
    saveStats();
  }

  // This week and last week on the profile (#664). The totals above carry no dates, so
  // each local day keeps its own small sum, and only the last 14 days are kept: the start
  // of last week is at most 13 days back, whichever day the week starts on.
  var KEEP_DAYS = 14;
  function dayAdd(days, o, now) {
    var k = dateKey(now), d = days[k] || (days[k] = { p: 0, t: 0, w: 0, g: [] });
    if (!o.continued) d.p++;
    if (o.won) d.w++;
    d.t += Math.max(0, o.timeMs || 0);
    if (o.gameId && d.g.indexOf(o.gameId) < 0) d.g.push(o.gameId);
    var cut = new Date(now.getFullYear(), now.getMonth(), now.getDate() - KEEP_DAYS);
    Object.keys(days).forEach(function (key) { if (keyToDate(key) < cut) delete days[key]; });
    return days;
  }
  // Persian weeks run Saturday to Friday, the others Monday to Sunday (the owner, #664).
  function weekOf(days, lang, ago, now) {
    var first = lang === 'fa' ? 6 : 1;
    var start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    start.setDate(start.getDate() - ((start.getDay() - first + 7) % 7) - 7 * (ago || 0));
    var out = { from: dateKey(start), plays: 0, timeMs: 0, wins: 0, days: 0, games: 0 }, seen = {};
    for (var i = 0; i < 7; i++) {
      var r = days[dateKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))];
      if (!r) continue;
      out.plays += r.p; out.timeMs += r.t; out.wins += r.w;
      if (r.p || r.t) out.days++;
      r.g.forEach(function (g) { if (!seen[g]) { seen[g] = 1; out.games++; } });
    }
    return out;
  }

  // #809/#812: an endless game pays a capped base plus MILESTONE_COINS for every full `step`
  // of distance the player newly reaches above their previous best, so only real progress is
  // paid: replaying a distance already reached pays nothing extra, and the cap on the base
  // stays as it was (the first version paid by distance alone and a long ride fed the wallet).
  var MILESTONE_COINS = 5;
  function milestoneCoins(prev, now, step) {
    prev = Math.max(0, +prev || 0); now = Math.max(0, +now || 0);
    if (!(step > 0) || now <= prev) return 0;
    return MILESTONE_COINS * (Math.floor(now / step) - Math.floor(prev / step));
  }
  var statsApi = {
    get: function () { return state.stats; },
    milestoneCoins: milestoneCoins,
    week: function (ago, now) { return weekOf(state.stats.days || {}, state.settings.lang, ago, now || new Date()); },
    game: function (id) {
      if (!state.stats.byGame[id]) state.stats.byGame[id] = { plays: 0, wins: 0, timeMs: 0, best: {} };
      return state.stats.byGame[id];
    },
    // ثبت پایان یک دور. تنها راه ورود امتیاز به لیگ و سکه به کیف.
    record: function (o) {
      var g = statsApi.game(o.gameId);
      // ادامه‌ی یک نشست (مثل حالت بی‌پایان بعد از برد) بازی تازه نیست
      if (!o.continued) { g.plays++; state.stats.plays++; }
      if (o.won) g.wins++;
      g.timeMs += Math.max(0, o.timeMs || 0);
      state.stats.timeMs += Math.max(0, o.timeMs || 0);
      state.stats.days = dayAdd(state.stats.days || {}, o, new Date());
      touchStreak();
      saveStats();
      var pts = leagueApi.add(o.points || 0);
      var coins = 0;
      if (o.coins) coins = coinsApi.add(o.coins, true);
      achApi.check();
      return { points: pts, coins: o.coins || 0 };
    },
    // بهترین‌ها: کمترین بهتر است یا بیشترین، بسته به نوع
    best: function (gameId, key, value, lowerIsBetter) {
      var g = statsApi.game(gameId);
      var cur = g.best[key];
      var better = (cur === undefined || cur === null) ||
        (lowerIsBetter ? value < cur : value > cur);
      if (better) { g.best[key] = value; saveStats(); }
      return better;
    },
    getBest: function (gameId, key) {
      var g = state.stats.byGame[gameId];
      return g && g.best ? g.best[key] : undefined;
    },
    // ثبت چالش روزانه
    // فقط اولین نتیجه‌ی هر روز ثبت می‌شود. بازی دوباره‌ی همان روز نباید رکورد
    // ثبت‌شده را عوض کند — وگرنه یک باخت، بردِ صبح را پاک می‌کرد.
    // خروجی می‌گوید ثبت شد یا نه، تا بازی بداند پاداش روزانه بدهد یا ندهد.
    daily: function (gameId, date, payload) {
      if (!state.stats.daily[date]) state.stats.daily[date] = {};
      if (state.stats.daily[date][gameId]) return false;
      bump('dailyDone');
      state.stats.daily[date][gameId] = Object.assign({ at: Date.now() }, payload);
      saveStats();
      achApi.check();
      return true;
    },
    dailyDone: function (gameId, date) {
      var d = state.stats.daily[date];
      return !!(d && d[gameId]);
    },
    dailyOf: function (date) { return state.stats.daily[date] || {}; }
  };
  Chogan.stats = statsApi;

  // A first-time player of a game, for defaults that should differ for them (#1248: the bots
  // start on Easy; a medium bot put children off at the first game). Anyone the game has
  // seen before, even one who only played the daily or left a game unfinished, is not new,
  // so a default never changes under a player who is used to it. Read it before the game
  // writes anything: Chogan.game takes it once, as ctx.newcomer.
  Chogan.newcomer = function (id) {
    if (Chogan.storage(id).get('startEasy', false)) return true;
    if (Chogan.storage(id).any()) return false;
    var g = state.stats.byGame[id];
    return !(g && (g.plays > 0 || g.wins > 0 || (g.best && Object.keys(g.best).length)));
  };

  // The first visit leaves other keys behind (tutorial seen, a session) but not the level
  // nobody touched, so without this mark a child would meet the medium bot at the second
  // visit. Returns what newcomer() said.
  Chogan.startNewcomer = function (id) {
    var yes = Chogan.newcomer(id);
    if (yes) Chogan.storage(id).set('startEasy', true);
    return yes;
  };

  /* ==================================== recently played and pinned (#193) */
  // Stats only change when a round ends, so a game left half-played never looked
  // played. Recent is written when a game page opens; pins live in the settings.
  // Since the menu sorts by last played (#687) it keeps every game, not the six
  // its old row showed.
  var RECENT_MAX = 400;
  Chogan.recent = {
    list: function () { var r = appStore.get('recent', []); return Array.isArray(r) ? r : []; },
    touch: function (id) {
      var r = Chogan.recent.list().filter(function (x) { return x !== id; });
      r.unshift(id);
      appStore.set('recent', r.slice(0, RECENT_MAX));
    }
  };
  Chogan.pins = {
    list: function () { var p = state.settings.pinned; return Array.isArray(p) ? p : []; },
    has: function (id) { return Chogan.pins.list().indexOf(id) >= 0; },
    toggle: function (id) {
      var p = Chogan.pins.list().slice(), at = p.indexOf(id);
      // the newest pin goes first, or a folded pinned section would hide it (#2070)
      if (at >= 0) p.splice(at, 1); else p.unshift(id);
      state.settings.pinned = p;
      // pinning a hidden game brings it back, so a pin never points at a game the menu hides (#1839)
      if (at < 0) state.settings.hidden = Chogan.hidden.list().filter(function (x) { return x !== id; });
      appStore.set('settings', state.settings);
      return at < 0;
    },
    // #1885: move a pinned game by delta places among the games the menu shows (isShown), so a
    // pin of a game that no longer exists cannot swallow a move. Returns the new place in the
    // saved list, or -1 when nothing moved. The saved key stays a plain ordered list.
    move: function (id, delta, isShown) {
      var p = Chogan.pins.list().slice(), at = p.indexOf(id), step = delta < 0 ? -1 : 1, to = at;
      if (at < 0 || !delta) return -1;
      for (var n = Math.abs(delta | 0); n > 0; n--) {
        var j = to + step;
        while (j >= 0 && j < p.length && isShown && !isShown(p[j])) j += step;
        if (j < 0 || j >= p.length) break;
        to = j;
      }
      if (to === at) return -1;
      p.splice(at, 1); p.splice(to, 0, id);
      state.settings.pinned = p;
      appStore.set('settings', state.settings);
      return to;
    }
  };
  // Games the player never plays can be hidden from the menu (#1839). Search still lists them,
  // so there is always a way back; hiding a pinned game unpins it.
  Chogan.hidden = {
    list: function () { var h = state.settings.hidden; return Array.isArray(h) ? h : []; },
    has: function (id) { return Chogan.hidden.list().indexOf(id) >= 0; },
    toggle: function (id) {
      var h = Chogan.hidden.list().slice(), at = h.indexOf(id);
      if (at >= 0) h.splice(at, 1); else h.push(id);
      state.settings.hidden = h;
      if (at < 0) state.settings.pinned = Chogan.pins.list().filter(function (x) { return x !== id; });
      appStore.set('settings', state.settings);
      return at < 0;
    },
    clear: function () { state.settings.hidden = []; appStore.set('settings', state.settings); }
  };

  /* ======================================= player names on one phone (#1299) */
  // Seat 1 is the profile name; seats 2 to 4 are the people passing the phone round. Some
  // games let player 2 have a name and others did not, each kept its own copy, and a name
  // typed in one game was missing in the next. One setting now holds them for every game.
  function cleanNames(v) {
    var out = {};
    if (!isObj(v)) return out;
    for (var seat = 2; seat <= 4; seat++) {
      var n = cleanPlayerName(v[seat]);
      if (n) out[seat] = n;
    }
    return out;
  }
  Chogan.players = {
    max: NAME_MAX,
    // the saved name of a seat, or '' so the game shows its own label ("Player 2", "White")
    name: function (seat) {
      var names = state.settings.playerNames;
      return isObj(names) && typeof names[seat] === 'string' ? names[seat] : '';
    },
    set: function (seat, name) {
      if (!(seat >= 2 && seat <= 4 && seat === Math.floor(seat))) return '';
      // read the settings again first: another page open at the same time may have changed them
      var fresh = appStore.get('settings', null);
      if (isObj(fresh)) state.settings = Object.assign({}, DEFAULT_SETTINGS, fresh);
      tidyState();
      var names = cleanNames(state.settings.playerNames), n = cleanPlayerName(name);
      if (n) names[seat] = n; else delete names[seat];
      state.settings.playerNames = names;
      saveSettings();
      return n;
    }
  };

  /* ==================================================== اشتراک‌گذاری */

  // A shared record is only a challenge if the friend can open the game and try to beat it
  // (#1069). The canonical address, not the page's own origin: a copy of the app on
  // staging or inside the Android WebView has no address a friend could open.
  Chogan.shareWithLink = function (text, gameId) {
    var url = 'https://choganhq.github.io/chogan/' + (gameId && /^[a-z0-9-]+$/.test(gameId) ? 'games/' + gameId + '/' : '');
    text = String(text || '');
    return text.indexOf(url) >= 0 ? text : (text ? text + '\n' : '') + url;
  };

  // The first lines of every game's share text (#1484). Each game wrote them itself, in
  // Persian, so a player in English or German sent friends 'چوگان · …' whatever the app
  // said. Chogan.game sets the name; extra (a size, a level) joins the first line.
  var shareName = null;
  Chogan.shareHead = function (daily, extra) {
    var l = state.settings.lang;
    var n = shareName ? (shareName[l] || shareName.en || shareName.fa || '') : '';
    return Chogan.t('appName') + (n ? ' · ' + n : '') + (extra ? ' · ' + extra : '') +
      (daily ? '\n' + Chogan.t('daily') + ' ' + daily : '');
  };

  Chogan.share = function (text) {
    if (global.navigator && global.navigator.share) {
      global.navigator.share({ text: text }).catch(function () { copyText(text); });
      return;
    }
    copyText(text);
  };

  /* ------------------------------------------------- کارت تصویری نتیجه */
  // یک بوم ۱۰۸۰×۱۳۵۰ که برند، عنوان، تخته‌ی پایانی و ردیف‌های نتیجه را
  // می‌کشد. تخته را خود بازی می‌کشد چون فقط او مدلش را می‌داند.
  var CARD_W = 1080, CARD_H = 1500;

  function cssVar(name, fallback) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fallback;
    } catch (e) { return fallback; }
  }

  // roundRect در وب‌ویوهای قدیمی نیست
  function rrect(g, x, y, w, h, r) {
    // a box narrower than nothing (Goose's board on an Android 8 WebView, #1303) gave a
    // negative radius, and arcTo throws on one, which stopped the game from starting
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  Chogan.rrect = rrect;

  function fontsReady() {
    if (document.fonts && document.fonts.ready) {
      // یک بار متن فارسی را بخواه تا فونت متغیر واقعاً بار شود
      try { document.fonts.load('700 76px Vazirmatn', 'چوگان'); } catch (e) { /* مهم نیست */ }
      return document.fonts.ready.catch(function () { });
    }
    return Promise.resolve();
  }

  // o: { game, title, note, stars, lines, footer, paint }
  Chogan.card = function (o) {
    return fontsReady().then(function () {
      var cv = document.createElement('canvas');
      cv.width = CARD_W; cv.height = CARD_H;
      var g = cv.getContext('2d');
      var rtl = document.documentElement.dir === 'rtl';
      var fam = 'Vazirmatn, system-ui, sans-serif';
      var col = {
        bg: cssVar('--c-bg', '#FBF6EF'),
        surface: cssVar('--c-surface', '#FFFFFF'),
        surface2: cssVar('--c-surface-2', '#F3EADF'),
        surface3: cssVar('--c-surface-3', '#EDE0D0'),
        line: cssVar('--c-line', '#E6D9C8'),
        text: cssVar('--c-text', '#2C2620'),
        dim: cssVar('--c-text-dim', '#7A6A57'),
        faint: cssVar('--c-text-faint', '#A99883'),
        accent: cssVar('--c-accent', '#D9A441'),
        gold: cssVar('--c-gold', '#D9A441'),
        game: cssVar('--game', '') || cssVar('--c-accent', '#D9A441')
      };
      try { g.direction = rtl ? 'rtl' : 'ltr'; } catch (e) { /* پشتیبانی نشد */ }

      var START = rtl ? 'right' : 'left', END = rtl ? 'left' : 'right';
      var PAD = 84;
      var xs = rtl ? CARD_W - PAD : PAD;      // لبه‌ی شروع خط
      var xe = rtl ? PAD : CARD_W - PAD;      // لبه‌ی پایان خط

      g.fillStyle = col.bg;
      g.fillRect(0, 0, CARD_W, CARD_H);
      g.fillStyle = col.surface;
      rrect(g, 36, 36, CARD_W - 72, CARD_H - 72, 56);
      g.fill();

      // برند
      g.textBaseline = 'alphabetic';
      g.textAlign = START;
      g.fillStyle = col.game;
      g.font = '800 46px ' + fam;
      // not by direction: Arabic is right-to-left too and got the Persian name
      g.fillText(Chogan.t('appName'), xs, 150);
      if (o.game) {
        g.textAlign = END;
        g.fillStyle = col.faint;
        g.font = '600 36px ' + fam;
        g.fillText(o.game, xe, 150);
      }
      g.strokeStyle = col.line; g.lineWidth = 3;
      g.beginPath(); g.moveTo(PAD, 186); g.lineTo(CARD_W - PAD, 186); g.stroke();

      // عنوان
      var y = 268;
      g.textAlign = 'center';
      g.fillStyle = col.text;
      g.font = '800 70px ' + fam;
      g.fillText(o.title || '', CARD_W / 2, y);
      y += 20;
      if (o.note) {
        y += 46;
        g.fillStyle = col.dim;
        g.font = '600 34px ' + fam;
        g.fillText(o.note, CARD_W / 2, y);
      }
      if (o.stars !== undefined && o.stars !== null) {
        y += 74;
        drawStars(g, CARD_W / 2, y, o.stars, col);
        y += 12;
      }

      // تخته
      var lines = o.lines || [];
      var rowH = 74;
      var listH = lines.length * rowH;
      var footTop = CARD_H - PAD - 40;
      var boxTop = y + 44;
      var boxBottom = footTop - listH - 44;
      // بدون تخته، ردیف‌ها می‌آیند بالا تا کارت وسطش خالی نماند
      var box = o.paint
        ? { x: PAD, y: boxTop, w: CARD_W - PAD * 2, h: Math.max(160, boxBottom - boxTop) }
        : { x: PAD, y: boxTop, w: CARD_W - PAD * 2, h: Math.max(0, (boxBottom - boxTop) / 3) };
      if (o.paint) {
        g.save();
        try {
          g.translate(box.x, box.y);
          g.beginPath(); g.rect(0, 0, box.w, box.h); g.clip();
          o.paint(g, box.w, box.h, col);
        } catch (e) { /* تخته نکشیده شد، بقیه‌ی کارت سالم است */ }
        g.restore();
      }

      // ردیف‌های نتیجه
      var ly = box.y + box.h + 44;
      lines.forEach(function (l, i) {
        if (i) {
          g.strokeStyle = col.line; g.lineWidth = 2;
          g.beginPath(); g.moveTo(PAD, ly - rowH / 2 - 14); g.lineTo(CARD_W - PAD, ly - rowH / 2 - 14); g.stroke();
        }
        g.textAlign = START;
        g.fillStyle = col.dim;
        g.font = '600 36px ' + fam;
        g.fillText(l.label, xs, ly);
        g.textAlign = END;
        g.fillStyle = l.gold ? col.gold : col.text;
        g.font = '800 40px ' + fam;
        g.fillText(l.value, xe, ly);
        ly += rowH;
      });

      // پابرگ
      g.textAlign = 'center';
      g.fillStyle = col.faint;
      g.font = '600 28px ' + fam;
      g.fillText(o.footer || 'choganhq.github.io/chogan', CARD_W / 2, CARD_H - PAD + 6);
      return cv;
    });
  };

  function drawStars(g, cx, cy, n, col) {
    var R = 30, gap = 84;
    for (var i = 0; i < 3; i++) {
      var x = cx + (i - 1) * gap;
      g.beginPath();
      for (var k = 0; k < 10; k++) {
        var rad = k % 2 ? R * 0.45 : R;
        var a = -Math.PI / 2 + k * Math.PI / 5;
        var px = x + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
        if (k) g.lineTo(px, py); else g.moveTo(px, py);
      }
      g.closePath();
      if (i < n) { g.fillStyle = col.gold; g.fill(); }
      else { g.strokeStyle = col.line; g.lineWidth = 4; g.stroke(); }
    }
  }

  function canvasBlob(cv) {
    return new Promise(function (res) {
      if (cv.toBlob) cv.toBlob(function (b) { res(b); }, 'image/png');
      else res(null);
    });
  }

  // متن همیشه همراه عکس می‌رود تا جایی که عکس پشتیبانی نمی‌شود دست خالی نماند
  Chogan.shareCard = function (o) {
    var text = o.text || '';
    Chogan.card(o).then(function (cv) {
      return canvasBlob(cv).then(function (blob) { return { cv: cv, blob: blob }; });
    }).then(function (r) {
      var file = null;
      if (r.blob && global.File) {
        try { file = new File([r.blob], 'chogan.png', { type: 'image/png' }); } catch (e) { file = null; }
      }
      var nav = global.navigator;
      var canFiles = false;
      try { canFiles = !!(file && nav && nav.canShare && nav.canShare({ files: [file] })); } catch (e) { canFiles = false; }
      cardSheet(r.cv, r.blob, text, canFiles ? file : null);
    }, function () { Chogan.share(text); });
  };

  function cardSheet(cv, blob, text, file) {
    var url = blob && global.URL && URL.createObjectURL ? URL.createObjectURL(blob) : cv.toDataURL('image/png');
    var img = el('img', { class: 'ch-card__img', src: url, alt: '' });
    var actions = [];
    var nav = global.navigator;
    // Android app: the WebView ignores <a download> and has no navigator.share, so
    // both buttons did nothing there (#168). MainActivity exposes a small bridge.
    var droid = global.ChoganAndroid;
    if (droid && droid.shareImage) {
      var png = function () { return cv.toDataURL('image/png').split(',')[1]; };
      actions.push({
        label: Chogan.t('share'), kind: 'primary', keepOpen: true, onClick: function () {
          if (!droid.shareImage(png(), text)) copyText(text);
        }
      });
      actions.push({
        label: Chogan.t('saveImage'), keepOpen: true, onClick: function () {
          // Below Android 10 saving needs a storage permission the app doesn't take; share instead
          if (droid.canSave() && droid.saveImage(png())) Chogan.ui.toast({ icon: 'check', title: Chogan.t('imageSaved') });
          else droid.shareImage(png(), text);
        }
      });
      if (text) actions.push({ label: Chogan.t('copyText'), keepOpen: true, onClick: function () { copyText(text); } });
      Chogan.ui.modal({ title: Chogan.t('share'), body: [img], actions: actions, closeButton: true,
        onClose: function () { if (blob && global.URL && URL.revokeObjectURL) setTimeout(function () { URL.revokeObjectURL(url); }, 400); } });
      return;
    }
    if (file) {
      actions.push({
        label: Chogan.t('share'), kind: 'primary', keepOpen: true, onClick: function () {
          nav.share({ files: [file], text: text }).catch(function () { /* لغو شد */ });
        }
      });
    } else if (nav && nav.share) {
      actions.push({
        label: Chogan.t('share'), kind: 'primary', keepOpen: true, onClick: function () {
          nav.share({ text: text }).catch(function () { copyText(text); });
        }
      });
    }
    actions.push({
      label: Chogan.t('saveImage'), keepOpen: true, onClick: function () {
        var a = el('a', { href: url, download: 'chogan.png' });
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 0);
      }
    });
    if (text) actions.push({ label: Chogan.t('copyText'), keepOpen: true, onClick: function () { copyText(text); } });

    Chogan.ui.modal({
      title: Chogan.t('share'),
      body: [img],
      actions: actions,
      closeButton: true,
      onClose: function () {
        // آدرس شیء را آزاد کن وگرنه تا بسته شدن صفحه در حافظه می‌ماند
        if (blob && global.URL && URL.revokeObjectURL) setTimeout(function () { URL.revokeObjectURL(url); }, 400);
      }
    });
  }

  function copyText(text) {
    var done = function () { Chogan.ui.toast({ icon: 'check', title: Chogan.t('copied') }); };
    if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
      global.navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text, done); });
    } else legacyCopy(text, done);
  }
  function legacyCopy(text, done) {
    try {
      var ta = el('textarea', { style: { position: 'fixed', opacity: '0', top: '0' } });
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      done();
    } catch (e) { /* بی‌خیال */ }
  }

  /* ====================================================== آیکون‌های SVG */
  /* همه اینلاین‌اند. هیچ تصویر بیرونی و هیچ فونت آیکونی در کار نیست. */

  var ICON = {
    home: 'M3 10.6 12 3l9 7.6M5.6 9.4V20a1 1 0 0 0 1 1h3.2v-5.4h4.4V21h3.2a1 1 0 0 0 1-1V9.4',
    calendar: 'M4 6.8A1.8 1.8 0 0 1 5.8 5h12.4A1.8 1.8 0 0 1 20 6.8v12.4a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 19.2zM4 10h16M8.5 3v4M15.5 3v4',
    trophy: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4.5A2.5 2.5 0 0 0 7 10.5M17 6h2.5A2.5 2.5 0 0 1 17 10.5M9.5 14.5 9 19h6l-.5-4.5M7 21h10',
    medal: 'M8 3l2.5 6M16 3l-2.5 6M12 21a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM12 13.2l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2L9.1 15.4l2-.3z',
    user: 'M12 12.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c1.3-3.4 4.1-5 7.5-5s6.2 1.6 7.5 5',
    back: 'M15 5l-7 7 7 7',
    forward: 'M9 5l7 7-7 7',
    close: 'M6 6l12 12M18 6L6 18',
    dice: 'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
    search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3 20 20',
    eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    expand: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5',
    collapse: 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5',
    check: 'M5 12.5l4.5 4.5L19 7',
    gear: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z M19.4 13.5a7.6 7.6 0 0 0 0-3l1.8-1.3-1.9-3.3-2.1.8a7.6 7.6 0 0 0-2.6-1.5L14.3 3h-4.6l-.3 2.2a7.6 7.6 0 0 0-2.6 1.5l-2.1-.8-1.9 3.3 1.8 1.3a7.6 7.6 0 0 0 0 3l-1.8 1.3 1.9 3.3 2.1-.8a7.6 7.6 0 0 0 2.6 1.5l.3 2.2h4.6l.3-2.2a7.6 7.6 0 0 0 2.6-1.5l2.1.8 1.9-3.3z',
    star: 'M12 3.5l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 10l6.1-.9z',
    pin: 'M8 3.5h8M9.5 3.5l-.7 5L5.5 12v2h13v-2l-3.3-3.5-.7-5M12 14v6.5',
    flame: 'M12 21c3.6 0 6-2.4 6-5.6 0-3.9-3.4-5.6-4.2-9.4-1.8 1.3-2.4 3-2.1 5-1-.4-1.7-1.4-2-2.7C8 10 6 12 6 15.4 6 18.6 8.4 21 12 21z',
    // a star, never a currency sign: a dollar mark made players ask how to cash coins out (#1213)
    coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.3l1.38 2.8 3.09.45-2.24 2.18.53 3.08L12 14.36l-2.76 1.45.53-3.08-2.24-2.18 3.09-.45z',
    gem: 'M6 3h12l3 6-9 12L3 9zM3 9h18M9 3l-3 6 6 12 6-12-3-6',
    crown: 'M4 8l3.5 3L12 5l4.5 6L20 8l-1.6 10H5.6zM5 20.5h14',
    moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z',
    tower: 'M8 21V9l4-5 4 5v12M5 21h14M10.5 13h3M10.5 17h3M8 9h8',
    shield: 'M12 3l7.5 3v6c0 4.4-3.1 8.1-7.5 9.4C7.6 20.1 4.5 16.4 4.5 12V6z',
    infinity: 'M9.5 12c0 2-1.4 3.5-3.2 3.5S3 14 3 12s1.4-3.5 3.3-3.5C9.2 8.5 10.8 15.5 17.7 15.5 19.6 15.5 21 14 21 12s-1.4-3.5-3.3-3.5S14.5 10 14.5 12',
    grid: 'M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16',
    list: 'M4 5h16v5H4zM4 14h16v5H4z',
    brain: 'M9.5 4A3 3 0 0 0 6.6 6.2 3 3 0 0 0 5 9a3 3 0 0 0 .8 2A3 3 0 0 0 5 13.4a3 3 0 0 0 2.2 2.9A3 3 0 0 0 10 20a2.5 2.5 0 0 0 2-1V4.8A2.5 2.5 0 0 0 9.5 4zM14.5 4a3 3 0 0 1 2.9 2.2A3 3 0 0 1 19 9a3 3 0 0 1-.8 2 3 3 0 0 1 .8 2.4 3 3 0 0 1-2.2 2.9A3 3 0 0 1 14 20a2.5 2.5 0 0 1-2-1',
    sparkle: 'M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7zM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z',
    bolt: 'M13.5 3 5 13.5h5.5L10 21l8.5-10.5H13z',
    mine: 'M12 19.5a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 4v2M12 21v-1.5M4 13.5H2.5M21.5 13.5H20M6.2 7.7 5 6.5M17.8 7.7 19 6.5M9.6 11.2a3.4 3.4 0 0 1 2-1.6',
    box: 'M4 4h16v16H4zM4 12h16M12 4v16',
    link: 'M10 13.5a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1.5 1.5M14 10.5a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5L12.5 17',
    palette: 'M12 21a9 9 0 1 1 9-9c0 2-1.6 3-3.2 3H16a2 2 0 0 0-1.6 3.2c.3.5.1 1.3-.6 1.6-.5.2-1.1.2-1.8.2zM7.5 12.5a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4zM10 8.4a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4zM14.5 8.4a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4z',
    sound: 'M4 9.5h3L12 5v14l-5-4.5H4zM16 9.2a4 4 0 0 1 0 5.6M18.6 6.6a7.7 7.7 0 0 1 0 10.8',
    mute: 'M4 9.5h3L12 5v14l-5-4.5H4zM16.5 10l5 4M21.5 10l-5 4',
    music: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    vibrate: 'M8 5.5A1.5 1.5 0 0 1 9.5 4h5A1.5 1.5 0 0 1 16 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 8 18.5zM4 9v6M20 9v6',
    share: 'M12 3v12M12 3 8.5 6.5M12 3l3.5 3.5M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7',
    refresh: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5',
    rotate: 'M5 10h9v9H5zM9 6h3.5a5 5 0 0 1 5 5v2.5M15 11l2.5 2.5L20 11',
    pause: 'M9 5v14M15 5v14',
    play: 'M7 4.5 19 12 7 19.5z',
    undo: 'M4 9h11a5 5 0 0 1 0 10h-6M4 9l4-4M4 9l4 4',
    pencil: 'M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19zM14.5 6.5l3 3',
    eraser: 'M8 20h11M5.5 16.5 13 9l5 5-6 6H8zM10 12l5 5',
    bulb: 'M9.5 18h5M10 21h4M12 3a5.5 5.5 0 0 0-3.3 9.9c.6.5 1 1.2 1.1 2h4.4c.1-.8.5-1.5 1.1-2A5.5 5.5 0 0 0 12 3z',
    flag: 'M6 21V4M6 5h11l-2 3.5L17 12H6',
    help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.3a2.6 2.6 0 0 1 5 .8c0 1.7-2.5 2.2-2.5 3.9M12 17.2h.01',
    keyboard: 'M3 6.5h18v11H3zM7 10h.01M11 10h.01M15 10h.01M17.5 13.5H6.5',
    trash: 'M4.5 6.5h15M9 6.5V4.5h6v2M6.5 6.5 7.5 20h9l1-13.5M10 10v6M14 10v6',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5h.01',
    globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.5 12h17M12 3a13 13 0 0 1 0 18 13 13 0 0 1 0-18z',
    sun: 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19',
    lock: 'M6.5 10.5h11V20h-11zM8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14'
  };

  /* Keep the screen on while a game is open (#1137): a puzzle that takes a minute to think
     over let the phone dim and lock. Web: Screen Wake Lock, which the browser drops when the
     tab hides, so it is asked for again on return. Android app: the bridge sets
     FLAG_KEEP_SCREEN_ON on the window, which outlives a page, so the menu releases it. */
  Chogan.keepAwake = (function () {
    var lock = null, wanted = false;
    function enabled() { return state.settings.keepAwake !== false; }
    function native() { var b = global.ChoganBars; return b && typeof b.setKeepAwake === 'function' ? b : null; }
    function ask() {
      var nav = global.navigator;
      if (!wanted || !enabled() || lock || !nav || !nav.wakeLock || document.hidden) return;
      nav.wakeLock.request('screen').then(function (l) {
        lock = l;
        l.addEventListener('release', function () { lock = null; });
      }, function () { /* denied or unsupported: the screen just times out as before */ });
    }
    function drop() { if (lock) { try { lock.release(); } catch (e) { /* already gone */ } lock = null; } }
    function apply() {
      var n = native();
      if (n) { try { n.setKeepAwake(!!(wanted && enabled())); } catch (e) { /* older app */ } }
      if (wanted && enabled()) ask(); else drop();
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden) apply(); });
    return {
      hold: function () { wanted = true; apply(); },
      release: function () { wanted = false; apply(); },
      refresh: apply,
      active: function () { return wanted && enabled(); }
    };
  })();

  /* ------------------------------------------------------ تمام‌صفحه */
  // اپ چندصفحه‌ای است و هر بازی سند خودش را دارد، پس مرورگر با هر ناوبری از
  // تمام‌صفحه بیرون می‌آید. دکمه هم در منو و هم در نوار بازی می‌نشیند تا
  // برگرداندنش یک ضربه باشد. اپ نصب‌شده روی دسکتاپ پنجره‌ی نواردار است و
  // تمام‌صفحه به کارش می‌آید، پس فقط وقتی پنهان است که از قبل تمام‌صفحه باشد
  // یا داخل اپ اندروید (#108).
  Chogan.fullscreen = {
    // In the Android app the WebView has no Fullscreen API, so the app's own bridge hides
    // the system bars instead (#715). Older APKs have no setImmersive and keep no button.
    native: function () {
      var b = global.ChoganBars;
      return global.Capacitor && b && typeof b.setImmersive === 'function' ? b : null;
    },
    available: function () {
      try {
        if (global.Capacitor) return !!(global.ChoganBars && typeof global.ChoganBars.setImmersive === 'function');
        if (global.matchMedia && global.matchMedia('(display-mode: fullscreen)').matches) return false;
        var e = document.documentElement;
        return !!(document.fullscreenEnabled && e.requestFullscreen);
      } catch (e) { return false; }
    },
    on: function () {
      var b = Chogan.fullscreen.native();
      if (b) { try { return !!b.isImmersive(); } catch (e) { return false; } }
      return !!document.fullscreenElement;
    },
    toggle: function () {
      try {
        var b = Chogan.fullscreen.native();
        if (b) {
          b.setImmersive(!b.isImmersive());
          document.dispatchEvent(new Event('fullscreenchange'));
          return Promise.resolve();
        }
        if (document.fullscreenElement) return document.exitFullscreen();
        return document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      } catch (e) { return Promise.reject(e); }
    },
    // دکمه‌ای که خودش برچسب و آیکونش را با وضعیت به‌روز نگه می‌دارد
    button: function (extraClass) {
      if (!Chogan.fullscreen.available()) return null;
      var btn = el('button', { class: 'ch-iconbtn' + (extraClass ? ' ' + extraClass : ''), type: 'button' });
      btn.setAttribute('data-fs', '');
      var sync = function () {
        var on = Chogan.fullscreen.on();
        btn.innerHTML = '';
        btn.appendChild(Chogan.icon(on ? 'collapse' : 'expand', 22));
        btn.setAttribute('aria-label', Chogan.t(on ? 'exitFullscreen' : 'fullscreen'));
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      };
      btn.addEventListener('click', function () {
        Chogan.feedback('tap');
        // درخواست باید روی همین ضربه باشد، وگرنه مرورگر ردش می‌کند
        var p = Chogan.fullscreen.toggle();
        if (p && p.catch) p.catch(function () { /* کاربر یا مرورگر نخواست */ });
      });
      document.addEventListener('fullscreenchange', sync);
      sync();
      return btn;
    }
  };

  // The app's status strip is only for the status bar, so the page must know when the bridge
  // has hidden it. pageshow: a menu restored from the back/forward cache missed the change (#1205).
  (function () {
    var b = Chogan.fullscreen.native();
    if (!b) return;
    var mark = function () { document.documentElement.classList.toggle('ch-immersive', Chogan.fullscreen.on()); };
    document.addEventListener('fullscreenchange', mark);
    global.addEventListener('pageshow', mark);
    mark();
  })();

  // Every page load leaves fullscreen and a browser only enters it again on a
  // tap, so opening a game from a fullscreen menu dropped back to the browser
  // window (#370). The choice is kept for this tab only (sessionStorage), and
  // the first tap or key on the next page takes it back. Leaving the page also
  // ends fullscreen; that exit must not count as the player turning it off.
  (function () {
    var KEY = 'chogan.fullscreen';
    var leaving = false;
    function wanted() {
      try { return global.sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; }
    }
    function remember(v) {
      try {
        if (v) global.sessionStorage.setItem(KEY, '1');
        else global.sessionStorage.removeItem(KEY);
      } catch (e) { /* storage blocked: fullscreen just won't carry over */ }
    }
    // The app keeps immersive mode itself from page to page, so nothing to carry over there
    if (!Chogan.fullscreen.available() || Chogan.fullscreen.native()) return;
    document.addEventListener('fullscreenchange', function () {
      if (!leaving) remember(Chogan.fullscreen.on());
    });
    global.addEventListener('pagehide', function () { leaving = true; });
    var events = ['pointerup', 'keydown', 'click'];
    // The game's back button is history.back(), so the menu often comes back
    // from the back/forward cache without running this script again: nothing
    // waited for a tap there, and the tap that should restore fullscreen did
    // nothing (#370). An exit queued while the page was cached may arrive just
    // after pageshow, so it still counts as leaving for a moment.
    global.addEventListener('pageshow', function (e) {
      if (!e || !e.persisted) { leaving = false; return; }
      global.setTimeout(function () { leaving = false; }, 1000);
      arm();
    });
    var arm = function () {
      if (!wanted() || Chogan.fullscreen.on()) return;
      done();
      events.forEach(function (t) { global.addEventListener(t, restore, true); });
    };
    var restore = function (e) {
      if (Chogan.fullscreen.on() || !wanted()) return done();
      if (e.type === 'keydown' && e.key === 'Escape') return;
      // The button's own click toggles; restoring first would make it exit again.
      if (e.target && e.target.closest && e.target.closest('[data-fs]')) return;
      // Without a real user activation the request is refused; wait for one.
      var ua = global.navigator && global.navigator.userActivation;
      if (ua && !ua.isActive) return;
      var p = Chogan.fullscreen.toggle();
      if (p && p.then) p.then(done, function () { /* refused: try the next tap */ });
    };
    var done = function () {
      events.forEach(function (t) { global.removeEventListener(t, restore, true); });
    };
    arm();
  })();

  /* ======================================================= piece symbols */
  // Drawn piece symbols for the Asian chess games (#1246). A player who cannot read
  // the Chinese or Japanese characters, and for whom Shogi's Latin letters are not their
  // own language's initials, could not tell the pieces apart. These are our own shapes,
  // in the spirit of Western chess pieces (the usual chess sets are GPL), shared so Shogi
  // and Xiangqi draw the same king, rook, knight and pawn. Each is a solid silhouette on a
  // 45×45 box in currentColor, so a side's colour comes from the game's CSS; `cut` paints
  // the details (eye, ear, tusk, hub) in the piece's face colour. Returns SVG markup
  // without the <svg> element, for the game to place and scale.
  /* ==== PIECE ART START ==== */
  Chogan.pieceArt = (function () {
    var BASE = '<path d="M11 34h23v4.5H11z"/>';
    var ART = {
      king: '<path d="M12.5 34l1.5-4c-4-2.5-6-7-3.5-11 3-4.5 9.5-2 12 2.5 2.5-4.5 9-7 12-2.5 2.5 4 .5 8.5-3.5 11l1.5 4z"/>' +
        '<path d="M22.5 4v12M18 8.5h9" L/><path d="M15 26.5h15" C/>',
      rook: '<path d="M14.5 34l1.5-14h13l1.5 14zM13 12h4.2v3.4h2.6V12h5.4v3.4h2.6V12H32v8H13z"/><path d="M17 25h11" C/>',
      knight: '<path d="M12 34c.5-6 7.5-8.5 8-15l-3.5 3.5L12 21c1-6 5.5-10.5 12-10l4.5-3.5L28 14c3.5 5 5.2 11 5 20z"/><circle cx="20.5" cy="16.5" r="1.6" F/>',
      bishop: '<path d="M16.5 34l1.5-6c-3.5-3-4.5-7-1.5-12l6-6 6 6c3 5 2 9-1.5 12l1.5 6z"/><circle cx="22.5" cy="7" r="2.8"/><path d="M22.5 14.5v8M18.5 18.5h8" C/>',
      pawn: '<circle cx="22.5" cy="13.5" r="6"/><path d="M17.5 20.5h10l3 13.5h-16z"/>',
      // the advisor is an official: a winged hat over a robe
      advisor: '<path d="M15.5 34l3-11.5h8l3 11.5z"/><circle cx="22.5" cy="17" r="4.6"/><path d="M17.3 12.8a5.2 5.2 0 0 1 10.4 0z"/>' +
        '<path d="M9 12.6h27" L/><path d="M19 28h7" C/>',
      elephant: '<path d="M33 34C34 24 32 13 24 11C17.5 10 12 14 11 21L10 30.5C9.8 33 12.5 34 13.5 32L15 26.5C16 25.5 17.5 26 18 27.5L19 34z"/>' +
        '<path d="M25 15.5c4 0 6.5 3 6 7.5-.4 3-3 4.2-5.2 3.6" C/><circle cx="18" cy="17.5" r="1.5" F/><path d="M17.2 24.6l-4.2 3.4" C/>',
      cannon: '<path d="M12.5 28.5L33.5 16" L W/><path d="M28.4 15.4l3 5" C/><circle cx="20.5" cy="28" r="6.5"/><circle cx="20.5" cy="28" r="3.4" C/><circle cx="20.5" cy="28" r="1.3" F/>',
      // Shogi's gold and silver generals are the alchemists' sun and moon
      gold: '<circle cx="22.5" cy="18.5" r="7.5"/><circle cx="22.5" cy="18.5" r="2" F/>' +
        '<path d="M22.5 5v3.5M22.5 28.5V32M9 18.5h3.5M32.5 18.5H36M13 9l2.5 2.5M29.5 25.5L32 28M32 9l-2.5 2.5M15.5 25.5L13 28" L/>',
      silver: '<path d="M26 7.6A12 12 0 1 0 26 30.4A13 13 0 0 1 26 7.6z"/>',
      lance: '<path d="M22.5 4l6.5 11h-13z"/><path d="M22.5 14v20" L W/><path d="M18 20h9" L/>'
    };
    // the five-pointed star a promoted Shogi piece wears in its corner
    var STAR = '<path d="M39 1.6l1.5 3.3 3.6.4-2.7 2.4.8 3.5-3.2-1.8-3.2 1.8.8-3.5-2.7-2.4 3.6-.4z"/>';
    function art(name, cut, o) {
      var s = ART[name];
      if (!s) return '';
      cut = cut || '#fff';
      s = s.replace(/ L W\/>/g, ' fill="none" stroke="currentColor" stroke-width="5.5" stroke-linecap="round"/>')
        .replace(/ L\/>/g, ' fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>')
        .replace(/ C\/>/g, ' fill="none" style="stroke:' + cut + '" stroke-width="1.9" stroke-linecap="round"/>')
        .replace(/ F\/>/g, ' style="fill:' + cut + '"/>');
      return '<g fill="currentColor">' + (name === 'cannon' ? BASE.replace('M11 34', 'M11 35').replace('v4.5', 'v3.5') : BASE) + s +
        (o && o.star ? STAR : '') + '</g>';
    }
    art.names = Object.keys(ART);
    return art;
  })();
  /* ==== PIECE ART END ==== */

  /* ======================================================= playing cards */
  // Shared by every card game (Pasur, Hokm): a game never draws its own deck (#178).
  // A card is rank << 2 | suit: rank 0 ace … 9 ten, 10 jack, 11 queen, 12 king;
  // suit 0 clubs, 1 diamonds, 2 hearts, 3 spades.
  Chogan.cards = (function () {
    var GLYPH = ['♣︎', '♦︎', '♥︎', '♠︎'];
    var RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    // In Persian the corners read تـک، سـرباز، بـی‌بی، شـاه and Persian digits (#428)
    var RANKS_FA = ['تـ', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹', '۱۰', 'سـ', 'بـ', 'شـ'];
    // the index a player reads in the corner of a card; RANKS stays the games' own notation
    function rankText(r) { return (state.settings.lang === 'fa' ? RANKS_FA : RANKS)[r]; }
    var GOLD = '#D4A72C', GOLD2 = '#A9801A', SKIN = '#F2D3B1', SKIN2 = '#E2B994', INK = '#1E1A17', CURL = '#4A403A',
      ROSE = '#E8A39A', CREAM = '#F7EBD0', PEARL = '#FBF5E6', RUBY = '#C0392B', EMER = '#2E8B57';
    function f(n) { return Math.round(n * 100) / 100; }
    function circ(x, y, r, fill, extra) { return '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r) + '" fill="' + fill + '"' + (extra || '') + '/>'; }
    var BOTEH = 'M0 3 C-2.2 3 -2.6 .4 -1 -1 C0 -2 1.6 -2.4 2 -4 C2.6 -2 2.2 .6 1 2 C.6 2.6 .3 3 0 3Z';
    function boteh(x, y, k, rot, fill) {
      return '<path transform="translate(' + f(x) + ' ' + f(y) + ') rotate(' + (rot || 0) + ') scale(' + k + ')" d="' + BOTEH + '" fill="' + fill + '"/>';
    }

    /* Court cards: Shah, Bibi and Sarbaz in a Qajar style, drawn for Chogan (#181).
       The cartoon faces of #171 read as too plain. The silhouettes (crown, headscarf,
       tall hat) carry the card at the 44px of a Hokm hand; the detail is for bigger
       cards. The robe takes the suit's colour through currentColor; gold and skin are
       fixed like printed ink. No ids anywhere: a face is inlined many times per page. */
    // A cream ring pass gives the scalloped outline, the solid base fills the gaps;
    // without the base the cream showed between curls and the beard read as bubbles.
    function curls(pts, r, base) {
      var a = '', b = '';
      pts.forEach(function (p) { a += circ(p[0], p[1], r + .55, CREAM); });
      pts.forEach(function (p, i) {
        b += circ(p[0], p[1], r, INK) +
          '<path d="M' + f(p[0] + r * .55) + ' ' + f(p[1] - r * .1) + ' a' + f(r * .55) + ' ' + f(r * .5) + ' 0 1 ' + (i % 2) + ' ' + f(-r * .9) + ' ' + f(r * .35) +
          '" fill="none" stroke="' + CURL + '" stroke-width=".38" stroke-linecap="round"/>';
      });
      return a + base + b;
    }
    function robeTop(x) { return 30 + 14 * Math.pow((x - 20) / 16, 2); }
    function robePattern(kind) {
      var s = '', row = 0;
      for (var y = 33; y < 44; y += 2.6, row++) {
        for (var x = 6 + (row % 2) * 1.6; x < 35; x += 3.2) {
          if (y < robeTop(x) + 1.6) continue;
          if (kind === 'boteh') s += boteh(x, y, .32, row % 2 ? 180 : 0, GOLD);
          else if (kind === 'flower') s += circ(x, y, .55, GOLD) + circ(x, y, .22, PEARL);
          else s += circ(x, y, .3, GOLD);
        }
      }
      return s;
    }
    function robe(kind) {
      return '<path d="M4 44 Q5 31 20 30 Q35 31 36 44Z" fill="currentColor"/>' + robePattern(kind) +
        '<path d="M27 31.2 Q35 33 36 44 H30 Q30 36 27 31.2Z" fill="#000" opacity=".16"/>' +
        '<path d="M4 44 Q5 31 20 30 Q35 31 36 44" fill="none" stroke="' + GOLD + '" stroke-width="1"/>' +
        '<path d="M4.6 43.2 H35.4" stroke="' + GOLD + '" stroke-width="1.2"/>' +
        '<path d="M5 43.2 H35" stroke="' + INK + '" stroke-width=".5" stroke-dasharray=".6 .9" opacity=".55"/>';
    }
    var BROW = '<path d="M15.6 16.9 Q17.9 15.6 20 16.8 Q22.1 15.6 24.4 16.9" fill="none" stroke="' + INK + '" stroke-width="1.05" stroke-linecap="round"/>';
    var EYES = '<path d="M16 19 Q17.4 18 18.8 19 Q17.4 19.8 16 19Z M21.2 19 Q22.6 18 24 19 Q22.6 19.8 21.2 19Z" fill="' + INK + '"/>' +
      circ(17.6, 18.8, .25, '#fff') + circ(22.8, 18.8, .25, '#fff');
    var NOSE = '<path d="M20 19.6 Q19.2 21.6 20.3 22" fill="none" stroke="' + SKIN2 + '" stroke-width=".55" stroke-linecap="round"/>';
    var FACE = '<ellipse cx="20" cy="19.5" rx="5.9" ry="6.8" fill="' + SKIN + '"/>' +
      '<path d="M23.6 14.4 Q26.6 19 24.4 25 Q26.2 19.6 23.6 14.4Z" fill="' + SKIN2 + '" opacity=".7"/>' + BROW + EYES + NOSE;
    var ARCH = '<path d="M5 44 V17 Q5 5 20 3.5 Q35 5 35 17 V44Z" fill="' + GOLD + '" opacity=".16"/>' +
      '<path d="M5 44 V17 Q5 5 20 3.5 Q35 5 35 17 V44" fill="none" stroke="' + GOLD + '" stroke-width=".9"/>' +
      '<path d="M6.6 44 V17.4 Q6.6 6.6 20 5.2 Q33.4 6.6 33.4 17.4 V44" fill="none" stroke="' + GOLD + '" stroke-width=".3"/>';
    function beardPts() {
      var pts = [], row = 0;
      for (var y = 21.4; y < 38.6; y += 1.55, row++) {
        var w = y <= 27 ? 5.7 : Math.max(.4, 5.7 * (1 - (y - 27) / 12));
        for (var x = 20 - w + (row % 2) * .8; x <= 20 + w + .01; x += 1.6) {
          if (Math.abs(x - 20) < 6 && y < 19.9 + 6 * (1 - Math.pow((x - 20) / 6, 2))) continue;   // keep the chin clear
          pts.push([x, y]);
        }
      }
      return pts;
    }
    function hairPts() {
      var pts = [];
      [[12.6, 14.6], [12.1, 17], [11.9, 19.4], [11.8, 21.8], [11.5, 24.2], [11.2, 26.6], [10.9, 29], [10.6, 31.4], [10.3, 33.8],
       [13.3, 25.4], [13, 27.8], [12.7, 30.2], [12.4, 32.6], [12.2, 35]].forEach(function (p) { pts.push(p, [40 - p[0], p[1]]); });
      return pts;
    }
    function shah() {
      return '<path d="M8.2 44 V24" stroke="' + GOLD2 + '" stroke-width="1.1"/>' + circ(8.2, 22.6, 1.7, GOLD) + circ(8.2, 22.6, .7, RUBY) +
        robe('boteh') +
        '<path d="M18 37 H22 V44 H18Z" fill="' + GOLD + '"/>' + circ(20, 39.2, .7, RUBY) + circ(20, 41.8, .6, EMER) +
        '<path d="M14.6 30.6 L20 37.4 L25.4 30.6" fill="none" stroke="' + GOLD + '" stroke-width="1.8"/>' +
        '<path d="M14.6 30.6 L20 37.4 L25.4 30.6" fill="none" stroke="' + PEARL + '" stroke-width=".7" stroke-dasharray=".1 1.3" stroke-linecap="round"/>' +
        FACE + curls(beardPts(), .82, '<path d="M14.3 19.5 Q13.8 33 20 38.4 Q26.2 33 25.7 19.5 Q24.5 25.5 20 25.5 Q15.5 25.5 14.3 19.5Z" fill="' + INK + '"/>') +
        '<path d="M16.6 24.4 Q18.4 22.6 20 23.8 Q21.6 22.6 23.4 24.4 Q24.4 23.8 24.6 22.8 Q22 26.2 20 24.8 Q18 26.2 15.4 22.8 Q15.6 23.8 16.6 24.4Z" fill="' + INK + '" stroke="' + CURL + '" stroke-width=".4"/>' +
        '<path d="M18.6 26.2 Q20 27 21.4 26.2" fill="none" stroke="#B5524A" stroke-width=".7"/>' +
        '<path d="M13.6 14 L12.6 5 Q20 1.8 27.4 5 L26.4 14Z" fill="' + GOLD + '"/>' +
        '<path d="M15.2 13 L14.8 6 M18.4 13 L18.2 4.4 M21.6 13 L21.8 4.4 M24.8 13 L25.2 6" stroke="' + GOLD2 + '" stroke-width=".45"/>' +
        '<rect x="13.4" y="11.6" width="13.2" height="2.4" fill="' + GOLD2 + '"/>' +
        '<path d="M14 12.8 H26" stroke="' + PEARL + '" stroke-width=".7" stroke-dasharray=".1 1.2" stroke-linecap="round"/>' +
        circ(20, 8.2, 1.7, RUBY, ' stroke="' + GOLD2 + '" stroke-width=".4"') + circ(16.2, 9, .9, EMER) + circ(23.8, 9, .9, EMER) +
        '<path d="M20 4.2 Q17.6 1.4 19.4 .4 Q21.6 .8 20.6 3 Q22.8 1.6 23.6 2.4 Q22.4 4 20 4.2Z" fill="' + INK + '"/>' + circ(20, 4.3, .7, GOLD);
    }
    function bibi() {
      return curls(hairPts(), .95, '<path d="M12.6 20 Q11.6 9.5 20 9.5 Q28.4 9.5 27.4 20 L30 36 Q20 32 10 36Z" fill="' + INK + '"/>') +
        robe('flower') +
        '<path d="M15.5 31 Q20 33.8 24.5 31 L23 44 H17Z" fill="' + PEARL + '" opacity=".9"/>' +
        '<path d="M17 33 L17.6 44 M23 33 L22.4 44" stroke="' + GOLD + '" stroke-width=".6"/>' +
        circ(20, 36, .45, GOLD) + circ(20, 38.4, .45, GOLD) + circ(20, 40.8, .45, GOLD) +
        FACE + circ(16.4, 22, 1.3, ROSE) + circ(23.6, 22, 1.3, ROSE) +
        '<path d="M18.4 23.9 Q20 24.9 21.6 23.9 Q20 23.3 18.4 23.9Z" fill="#B5524A"/>' +
        circ(14.1, 21.8, .7, GOLD) + circ(25.9, 21.8, .7, GOLD) + circ(14.1, 23, .4, RUBY) + circ(25.9, 23, .4, RUBY) +
        '<path d="M11.4 15.5 Q20 3.6 28.6 15.5 Q20 10.6 11.4 15.5Z" fill="' + GOLD + '"/>' +
        '<path d="M13 14.6 Q20 9.8 27 14.6" fill="none" stroke="' + GOLD2 + '" stroke-width=".45"/>' +
        circ(15, 14.6, .45, GOLD) + circ(17.4, 13.6, .45, GOLD) + circ(22.6, 13.6, .45, GOLD) + circ(25, 14.6, .45, GOLD) +
        circ(20, 9.6, 1.25, RUBY, ' stroke="' + GOLD2 + '" stroke-width=".4"') +
        '<path d="M14.5 31.6 Q20 35.6 25.5 31.6" fill="none" stroke="' + PEARL + '" stroke-width="1.5" stroke-dasharray=".1 1.5" stroke-linecap="round"/>' +
        '<path d="M24 41 Q25.5 38 26.4 36" stroke="#2E7D4F" stroke-width=".8"/><path d="M25 39.2 Q27 38.6 27.2 39.8 Q25.8 40.2 25 39.2Z" fill="#2E7D4F"/>' +
        circ(26.6, 35.4, 1.9, RUBY) + '<path d="M25.6 35 Q26.6 34 27.6 35 Q26.6 36.4 25.6 35Z" fill="#8E1F17"/>';
    }
    function sarbaz() {
      return '<path d="M33.5 44 L33.5 9" stroke="#7A4E2A" stroke-width="1.3"/>' +
        '<path d="M33.5 4.5 L35.3 10 L31.7 10Z" fill="' + GOLD + '"/><path d="M32 10.6 H35" stroke="' + RUBY + '" stroke-width="1"/>' +
        robe('dots') +
        '<path d="M15.6 34 H24.4 M15 36.2 H25 M14.6 38.4 H25.4" stroke="' + GOLD + '" stroke-width=".7"/>' +
        [[15.4, 34], [24.6, 34], [14.8, 36.2], [25.2, 36.2], [14.4, 38.4], [25.6, 38.4]].map(function (p) { return circ(p[0], p[1], .45, GOLD); }).join('') +
        '<path d="M5.6 41 H34.4" stroke="' + INK + '" stroke-width="1.4"/><rect x="18.6" y="40" width="2.8" height="2" rx=".4" fill="' + GOLD + '"/>' +
        '<path d="M9 33 L29 43" stroke="' + GOLD + '" stroke-width="1.6"/>' +
        '<path d="M7.6 33.4 Q11 30.6 14 31.2 L13 33.6 Q10 33 7.6 33.4Z M32.4 33.4 Q29 30.6 26 31.2 L27 33.6 Q30 33 32.4 33.4Z" fill="' + GOLD + '"/>' +
        '<path d="M8 33.6 L8.4 35 M9.6 33.3 L9.9 34.7 M11.2 33.1 L11.4 34.5 M32 33.6 L31.6 35 M30.4 33.3 L30.1 34.7 M28.8 33.1 L28.6 34.5" stroke="' + GOLD + '" stroke-width=".4"/>' +
        FACE +
        '<path d="M15 22.6 Q17.8 21.2 20 22.8 Q22.2 21.2 25 22.6 Q23.8 21.4 25.6 21 Q22 24.6 20 23.6 Q18 24.6 14.4 21 Q16.2 21.4 15 22.6Z" fill="' + INK + '"/>' +
        '<path d="M14 14.4 L15 4.4 Q20 2.8 25 4.4 L26 14.4Z" fill="' + INK + '"/>' +
        '<path d="M15.6 6 Q16.4 7 15.4 8 M18 5 Q18.8 6 17.8 7 M24.4 6 Q23.6 7 24.6 8 M22 5 Q21.2 6 22.2 7 M15.2 11 Q16 12 15 13 M24.8 11 Q24 12 25 13" fill="none" stroke="' + CURL + '" stroke-width=".45"/>' +
        circ(20, 9.4, 2.3, GOLD) +
        '<path d="M20 6.6 V12.2 M17.2 9.4 H22.8 M18 7.4 L22 11.4 M22 7.4 L18 11.4" stroke="' + GOLD + '" stroke-width=".5"/>' +
        circ(20, 9.4, 1.1, RUBY);
    }
    var faces = {};
    // Built once per rank: the king alone is ~20 KB of markup and a hand repaints often
    function faceSvg(rank) {
      if (!faces[rank]) {
        faces[rank] = '<svg viewBox="0 0 40 44" xmlns="http://www.w3.org/2000/svg">' + ARCH +
          (rank === 12 ? shah() : rank === 11 ? bibi() : sarbaz()) + '</svg>';
      }
      return faces[rank];
    }

    /* Card backs (#181): two Persian patterns, the player picks one and every card game
       uses it. Each is one framed picture, set once as a CSS background so a deck of
       backs costs one decode, not one SVG per card. */
    var NAVY = '#1F3A93', RED = '#8B1E2B', RED2 = '#6E1622', TURQ = '#3CB4C4', IVORY = '#EFE2C4', GREEN = '#2E5E4E', MAROON = '#5A1A2A';
    var BACKS = ['carpet', 'termeh'];
    function wrap(inner) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 70">' + inner + '</svg>'; }
    function rosette(x, y, r, petal, heart) {
      var s = '';
      for (var i = 0; i < 4; i++) {
        var a = i * Math.PI / 2, px = f(x + Math.cos(a) * r * .55), py = f(y + Math.sin(a) * r * .55);
        s += '<ellipse cx="' + px + '" cy="' + py + '" rx="' + f(r * .5) + '" ry="' + f(r * .3) + '" transform="rotate(' + (i * 90) + ' ' + px + ' ' + py + ')" fill="' + petal + '"/>';
      }
      return s + circ(x, y, r * .3, heart);
    }
    function lozenge(cx, cy, rx, ry) {
      return 'M' + cx + ' ' + (cy - ry) + ' Q' + f(cx + rx * .58) + ' ' + f(cy - ry * .45) + ' ' + (cx + rx) + ' ' + cy +
        ' Q' + f(cx + rx * .58) + ' ' + f(cy + ry * .45) + ' ' + cx + ' ' + (cy + ry) +
        ' Q' + f(cx - rx * .58) + ' ' + f(cy + ry * .45) + ' ' + (cx - rx) + ' ' + cy +
        ' Q' + f(cx - rx * .58) + ' ' + f(cy - ry * .45) + ' ' + cx + ' ' + (cy - ry) + 'Z';
    }
    // scallops along the medallion's edge, the lobed toranj of Persian carpets
    function lobes(cx, cy, rx, ry, n, r, fill) {
      var s = '';
      for (var i = 0; i < n; i++) {
        var t = i / n * 2 * Math.PI, c = Math.cos(t), sn = Math.sin(t), k = 1 / (Math.abs(c) + Math.abs(sn));
        s += circ(cx + c * rx * k, cy + sn * ry * k, r, fill);
      }
      return s;
    }
    function star8(cx, cy, r, fill) {
      var sq = '<rect x="' + f(cx - r) + '" y="' + f(cy - r) + '" width="' + f(2 * r) + '" height="' + f(2 * r) + '"';
      return '<g fill="' + fill + '">' + sq + '/>' + sq + ' transform="rotate(45 ' + cx + ' ' + cy + ')"/></g>';
    }
    function frameBand(band, motif) {
      var s = '<rect width="50" height="70" rx="4" fill="' + band + '"/>' +
        '<rect x="1.2" y="1.2" width="47.6" height="67.6" rx="3.4" fill="none" stroke="' + GOLD + '" stroke-width=".8"/>';
      for (var x = 5; x <= 45; x += 4) s += motif(x, 3.4) + motif(50 - x, 66.6);
      for (var y = 7.6; y <= 62.4; y += 4.2) s += motif(3.4, y) + motif(46.6, 70 - y);
      return s + '<rect x="5.6" y="5.6" width="38.8" height="58.8" rx="1.4" fill="none" stroke="' + GOLD + '" stroke-width=".6"/>';
    }
    function carpet() {     // lachak-toranj: lobed centre medallion, quarter medallions in the corners
      var s = frameBand(NAVY, function (x, y) { return rosette(x, y, 1.9, IVORY, RED); }) +
        '<rect x="6.2" y="6.2" width="37.6" height="57.6" fill="' + RED + '"/>';
      for (var y = 10, row = 0; y < 62; y += 5, row++) {
        for (var x = 10 + (row % 2) * 3.5; x < 41; x += 7) {
          if (Math.abs((x - 25) / 13) + Math.abs((y - 35) / 19) < 1.05) continue;
          s += rosette(x, y, 1.6, GOLD, NAVY) +
            '<path d="M' + f(x + 1.4) + ' ' + f(y + 1) + ' q1.6 1.2 .6 2.4 M' + f(x - 1.4) + ' ' + f(y - 1) + ' q-1.6 -1.2 -.6 -2.4" fill="none" stroke="' + IVORY + '" stroke-width=".35"/>';
        }
      }
      [['M6.2 6.2 H18 A11.8 11.8 0 0 1 6.2 18Z', 10, 10], ['M43.8 6.2 H32 A11.8 11.8 0 0 0 43.8 18Z', 40, 10],
       ['M6.2 63.8 H18 A11.8 11.8 0 0 0 6.2 52Z', 10, 60], ['M43.8 63.8 H32 A11.8 11.8 0 0 1 43.8 52Z', 40, 60]].forEach(function (c) {
        s += '<path d="' + c[0] + '" fill="' + NAVY + '" stroke="' + GOLD + '" stroke-width=".7"/>' + rosette(c[1], c[2], 2.6, GOLD, RED);
      });
      return wrap(s + '<path d="M25 12.4 L27.4 17 L25 18.6 L22.6 17Z M25 57.6 L27.4 53 L25 51.4 L22.6 53Z" fill="' + GOLD + '"/>' +
        circ(25, 15.6, .7, RED) + circ(25, 54.4, .7, RED) + lobes(25, 35, 12, 16.6, 28, 1.25, GOLD) +
        '<path d="' + lozenge(25, 35, 12, 16.6) + '" fill="' + NAVY + '" stroke="' + GOLD + '" stroke-width=".8"/>' +
        [[25, 22.4], [25, 47.6], [17.4, 35], [32.6, 35]].map(function (p) { return rosette(p[0], p[1], 1.9, IVORY, RED); }).join('') +
        '<path d="' + lozenge(25, 35, 7.2, 10) + '" fill="' + RED2 + '" stroke="' + GOLD + '" stroke-width=".6"/>' +
        lobes(25, 35, 7.2, 10, 20, .45, IVORY) + star8(25, 35, 3.6, GOLD) + star8(25, 35, 2.2, NAVY) + rosette(25, 35, 2.4, TURQ, GOLD));
    }
    function termeh() {     // rows of three-layer boteh on maroon, alternate rows turned
      function rich(x, y, k, rot, outer, inner) {
        return '<g transform="translate(' + f(x) + ' ' + f(y) + ') rotate(' + rot + ') scale(' + k + ')">' +
          '<path d="' + BOTEH + '" fill="' + outer + '"/>' +
          '<path transform="translate(.05 .5) scale(.62)" d="' + BOTEH + '" fill="' + MAROON + '"/>' +
          '<path transform="translate(.1 .8) scale(.38)" d="' + BOTEH + '" fill="' + inner + '"/>' +
          '<circle cx="0" cy="2.2" r=".28" fill="' + outer + '"/></g>';
      }
      var s = frameBand(GREEN, function (x, y) { return circ(x, y, .9, GOLD) + circ(x, y, .4, MAROON); }) +
        '<rect x="6.2" y="6.2" width="37.6" height="57.6" fill="' + MAROON + '"/>';
      var zz = 'M7.4 8';
      for (var x = 7.4; x < 42.6; x += 1.6) zz += ' L' + f(x + .8) + ' ' + (Math.round((x - 7.4) / 1.6) % 2 ? 8 : 9.2);
      s += '<path d="' + zz + '" fill="none" stroke="' + GOLD + '" stroke-width=".4"/><path d="' + zz + '" transform="rotate(180 25 35)" fill="none" stroke="' + GOLD + '" stroke-width=".4"/>';
      for (var y = 13, row = 0; y < 60; y += 6.2, row++) {
        for (x = 11 + (row % 2) * 3.4; x < 41; x += 6.8) {
          if (Math.pow((x - 25) / 10.4, 2) + Math.pow((y - 35) / 13.4, 2) < 1) continue;
          s += rich(x, y, .78, (row % 2 ? 180 : 0) + (x < 25 ? -12 : 12), row % 2 ? CREAM : GOLD, row % 2 ? GOLD : CREAM) + circ(x + 3.4, y + 3.1, .35, GOLD);
        }
      }
      return wrap(s + '<ellipse cx="25" cy="35" rx="9" ry="12" fill="' + GREEN + '" stroke="' + GOLD + '" stroke-width="1"/>' +
        '<ellipse cx="25" cy="35" rx="7.6" ry="10.6" fill="' + MAROON + '" stroke="' + GOLD + '" stroke-width=".5" stroke-dasharray=".1 1.1" stroke-linecap="round"/>' +
        rich(23.6, 31.4, 1.7, -20, GOLD, CREAM) + rich(26.4, 38.6, 1.7, 160, GOLD, CREAM) + circ(25, 35, .7, CREAM));
    }
    function backSvg(name) { return name === 'termeh' ? termeh() : carpet(); }
    function backName(v) { return BACKS.indexOf(v) >= 0 ? v : BACKS[0]; }
    // One <style> for every back on the page; the root's data-pback picks which applies,
    // so switching repaints every back at once without the game re-rendering
    function applyBack() {
      if (typeof document === 'undefined') return;
      if (!document.getElementById('ch-pbacks')) {
        var css = BACKS.map(function (n, i) {
          return (i ? '[data-pback="' + n + '"] ' : '') + '.ch-pback{background-image:url("data:image/svg+xml,' + encodeURIComponent(backSvg(n)) + '")}';
        }).join('\n');
        document.head.appendChild(el('style', { id: 'ch-pbacks', text: css }));
      }
      document.documentElement.setAttribute('data-pback', backName(state.settings.cardBack));
    }
    function setBack(v) {
      if (BACKS.indexOf(v) < 0) return false;
      state.settings.cardBack = v;
      saveSettings();
      applyBack();
      return true;
    }
    // #425: one pace for every card game, like the back. Normal is the timing the
    // games always had; slow and fast scale the bots' pauses and every card's flight
    // together. Reduced motion still means no flight at all, at any pace.
    var SPEEDS = { slow: 1.5, normal: 1, fast: 0.6 };
    function speed() { return SPEEDS[state.settings.cardSpeed] || 1; }
    function pace(ms) { return Math.round(ms * speed()); }
    function setSpeed(v) {
      if (!SPEEDS[v]) return false;
      state.settings.cardSpeed = v;
      saveSettings();
      return true;
    }
    // the row for a card game's gear sheet
    function speedRow() {
      var cur = SPEEDS[state.settings.cardSpeed] ? state.settings.cardSpeed : 'normal';
      return el('div', { class: 'ch-item' }, [
        el('div', { class: 'ch-item__label', text: Chogan.t('cardSpeed') }),
        Chogan.ui.segmented([{ value: 'slow', label: Chogan.t('speedSlow') }, { value: 'normal', label: Chogan.t('speedNormal') }, { value: 'fast', label: Chogan.t('speedFast') }],
          cur, function (v) { setSpeed(v); Chogan.feedback('tap'); })
      ]);
    }
    // #1954: a low-vision player could not tell a spade from a club, both white in the dark
    // theme. The switch gives each suit its own colour: the root's data-deck turns on the
    // colours in chogan.css, so cards already on the table change without a render. Only the
    // look changes; isRed and the red/black rules of a game never read it.
    function applyDeck() {
      if (typeof document === 'undefined') return;
      var root = document.documentElement;
      if (state.settings.fourColor === true) root.setAttribute('data-deck', 'four');
      else root.removeAttribute('data-deck');
    }
    function setDeck(on) {
      state.settings.fourColor = !!on;
      saveSettings();
      applyDeck();
    }
    // the class for anything that shows one suit outside a card: a trump box, a suit picker
    function suitClass(s) { return 'ch-suit--' + s; }
    // The colour of a suit (0-3), or of a label that holds its glyph ('7♣'), for inline SVG.
    // With the option off the two variables are not set and the usual two colours stay.
    var INKS = ['var(--ch-club, var(--c-text))', 'var(--ch-diamond, var(--c-bad))', 'var(--c-bad)', 'var(--c-text)'];
    function ink(x) {
      if (typeof x !== 'number') {
        var at = String(x);
        x = 3;
        for (var i = 0; i < 4; i++) if (at.indexOf(GLYPH[i].charAt(0)) >= 0) x = i;
      }
      return INKS[x];
    }
    // The four suit colours as plain values for a canvas, which cannot read variables
    function inks(text, red) { return [cssVar('--ch-club', text), cssVar('--ch-diamond', red), red, text]; }
    // The row for a card game's gear sheet. A game that paints cards on a canvas passes
    // onChange to repaint; DOM cards follow by themselves.
    function deckRow(onChange) {
      var sw = Chogan.ui.switch(state.settings.fourColor === true, function (v) { setDeck(v); if (onChange) onChange(v); });
      sw.setAttribute('aria-label', Chogan.t('fourColor'));
      return el('div', { class: 'ch-item' }, [el('div', { class: 'ch-item__label', text: Chogan.t('fourColor') }), sw]);
    }
    // a gear holding only the speed, for card games with no other options (#409, #425)
    function speedGear() { return gearOf(function () { return [speedRow()]; }); }
    // the same for games played with the four suits: speed and the four-colour deck
    function deckGear(onChange) { return gearOf(function () { return [speedRow(), deckRow(onChange)]; }); }
    function gearOf(rows) {
      var g = el('button', { class: 'ch-iconbtn', type: 'button', 'aria-label': Chogan.t('settings'), title: Chogan.t('settings') }, [Chogan.icon('gear', 20)]);
      g.addEventListener('click', function () {
        Chogan.ui.modal({ title: Chogan.t('settings'), body: [el('div', { class: 'ch-list' }, rows())], actions: [{ label: Chogan.t('done'), kind: 'primary' }] });
      });
      return g;
    }
    function back(extra) { applyBack(); return el('div', { class: 'ch-pback' + (extra ? ' ' + extra : ''), 'aria-hidden': 'true' }); }
    // A small button showing the current back; a tap moves to the next one (#181)
    function backPicker() {
      var mini = el('div', { class: 'ch-pback' });
      var btn = el('button', { class: 'ch-iconbtn ch-pbackbtn', type: 'button' }, [mini]);
      var sync = function () {
        var n = backName(state.settings.cardBack);
        var label = Chogan.t('cardBack') + ': ' + Chogan.t(n === 'termeh' ? 'backTermeh' : 'backCarpet');
        btn.setAttribute('aria-label', label);
        btn.title = label;
      };
      btn.addEventListener('click', function () {
        var n = backName(state.settings.cardBack);
        setBack(BACKS[(BACKS.indexOf(n) + 1) % BACKS.length]);
        Chogan.feedback('tap');
        sync();
      });
      applyBack();
      sync();
      return btn;
    }

    function rank(c) { return c >> 2; }
    function suit(c) { return c & 3; }
    function isRed(c) { return suit(c) === 1 || suit(c) === 2; }
    function label(c) { return rankText(rank(c)) + GLYPH[suit(c)]; }
    // A card face as a button; extra classes carry the game's own states
    function cardEl(c, extra) {
      var r = rank(c), kids = [el('span', { class: 'ch-pcard__r', text: rankText(r) })];
      if (r >= 10) {
        kids.push(el('span', { class: 'ch-pcard__mini', text: GLYPH[suit(c)] }));
        kids.push(el('span', { class: 'ch-pcard__face', html: faceSvg(r) }));
      } else kids.push(el('span', { class: 'ch-pcard__s', text: GLYPH[suit(c)] }));
      return el('button', { class: 'ch-pcard' + (isRed(c) ? ' ch-pcard--red' : '') + ' ' + suitClass(suit(c)) + (extra ? ' ' + extra : ''),
        type: 'button', 'aria-label': label(c) }, kids);
    }
    return { GLYPH: GLYPH, RANKS: RANKS, rankText: rankText, BACKS: BACKS, rank: rank, suit: suit, isRed: isRed, label: label, faceSvg: faceSvg,
      backSvg: backSvg, setBack: setBack, applyBack: applyBack, backPicker: backPicker, el: cardEl, back: back,
      SPEEDS: SPEEDS, speed: speed, pace: pace, setSpeed: setSpeed, speedRow: speedRow, speedGear: speedGear,
      applyDeck: applyDeck, setDeck: setDeck, suitClass: suitClass, ink: ink, inks: inks, deckRow: deckRow, deckGear: deckGear, paced: false };
  })();

  Chogan.icon = function (name, size, cls) {
    var d = ICON[name] || ICON.help;
    var s = size || 24;
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', s);
    svg.setAttribute('height', s);
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.9');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    if (cls) svg.setAttribute('class', cls);
    var p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
    return svg;
  };
  Chogan.iconMarkup = function (name, size) {
    var d = ICON[name] || ICON.help;
    return '<svg viewBox="0 0 24 24" width="' + (size || 24) + '" height="' + (size || 24) +
      '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  };

  /* شخصیت‌های تزئینی. ساده، دوست‌داشتنی، تماماً وکتور. */
  var MASCOT = {
    fox: '<svg viewBox="0 0 120 120" width="{S}" height="{S}" aria-hidden="true">' +
      '<path d="M22 40 26 16l20 12z" fill="#E07A5F"/><path d="M98 40 94 16 74 28z" fill="#E07A5F"/>' +
      '<path d="M60 26c22 0 38 16 38 36S82 100 60 100 22 82 22 62s16-36 38-36z" fill="#EE9070"/>' +
      '<path d="M60 60c14 0 24 10 24 22 0 10-11 18-24 18s-24-8-24-18c0-12 10-22 24-22z" fill="#FBEDE6"/>' +
      '<circle cx="46" cy="58" r="5" fill="#3A2620"/><circle cx="74" cy="58" r="5" fill="#3A2620"/>' +
      '<path d="M60 74c3.5 0 6-2.4 6-5s-2.7-4-6-4-6 1.4-6 4 2.5 5 6 5z" fill="#3A2620"/>' +
      '<path d="M54 82c2 3 10 3 12 0" stroke="#3A2620" stroke-width="3" fill="none" stroke-linecap="round"/></svg>',
    owl: '<svg viewBox="0 0 120 120" width="{S}" height="{S}" aria-hidden="true">' +
      '<path d="M60 20c22 0 36 18 36 40s-14 40-36 40S24 82 24 60 38 20 60 20z" fill="#6A8CBF"/>' +
      '<circle cx="45" cy="52" r="15" fill="#FBEDE6"/><circle cx="75" cy="52" r="15" fill="#FBEDE6"/>' +
      '<circle cx="45" cy="52" r="6.5" fill="#2C2620"/><circle cx="75" cy="52" r="6.5" fill="#2C2620"/>' +
      '<path d="M60 60 52 70h16z" fill="#D9A441"/>' +
      '<path d="M34 30c4-8 10-10 14-6M86 30c-4-8-10-10-14-6" stroke="#4E6C97" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<path d="M44 88c6 6 26 6 32 0" stroke="#4E6C97" stroke-width="4" fill="none" stroke-linecap="round"/></svg>',
    cat: '<svg viewBox="0 0 120 120" width="{S}" height="{S}" aria-hidden="true">' +
      '<path d="M28 44 30 20l20 14zM92 44 90 20 70 34z" fill="#E4A853"/>' +
      '<path d="M60 28c20 0 34 16 34 34S80 98 60 98 26 82 26 62s14-34 34-34z" fill="#F0BC70"/>' +
      '<circle cx="47" cy="58" r="5.5" fill="#2C2620"/><circle cx="73" cy="58" r="5.5" fill="#2C2620"/>' +
      '<path d="M60 70c2.6 0 4.6-1.6 4.6-3.4S62.6 64 60 64s-4.6 1-4.6 2.6S57.4 70 60 70z" fill="#C8574B"/>' +
      '<path d="M60 70v5M56 80c2 2 6 2 8 0" stroke="#2C2620" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<path d="M20 62h16M20 70h16M84 62h16M84 70h16" stroke="#D8A55C" stroke-width="3" stroke-linecap="round"/></svg>',
    bear: '<svg viewBox="0 0 120 120" width="{S}" height="{S}" aria-hidden="true">' +
      '<circle cx="32" cy="34" r="14" fill="#7BAE7F"/><circle cx="88" cy="34" r="14" fill="#7BAE7F"/>' +
      '<circle cx="60" cy="62" r="36" fill="#94C398"/>' +
      '<circle cx="47" cy="56" r="5" fill="#22301F"/><circle cx="73" cy="56" r="5" fill="#22301F"/>' +
      '<ellipse cx="60" cy="76" rx="20" ry="14" fill="#E7F2E4"/>' +
      '<path d="M60 70c3.4 0 6-2 6-4.4s-2.6-3.6-6-3.6-6 1.2-6 3.6 2.6 4.4 6 4.4z" fill="#22301F"/>' +
      '<path d="M60 74v4M54 82c2 2.6 10 2.6 12 0" stroke="#22301F" stroke-width="3" fill="none" stroke-linecap="round"/></svg>'
  };
  Chogan.mascot = function (name, size) {
    // own keys only: a saved name of "toString" found Object.prototype's function
    var m = Object.prototype.hasOwnProperty.call(MASCOT, name) ? MASCOT[name] : MASCOT.fox;
    return m.split('{S}').join(size || 120);
  };
  Chogan.mascotNames = Object.keys(MASCOT);

  /* ====================================================== رابط کاربری */

  var ui = {};

  // a game's own button whose window should pause the game (Star Raid's stage picker, #1446)
  ui.asReading = function (fn) { return asReading(fn); };

  ui.toastHost = function () {
    var h = $('.ch-toasts');
    if (!h) { h = el('div', { class: 'ch-toasts', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(h); }
    return h;
  };

  // نوار آپدیت. اعلان موقت به درد نمی‌خورد چون تا کاربر تصمیم نگیرد باید بماند.
  ui.updateBar = function (onGo) {
    var existing = document.querySelector('.ch-update:not(.ch-install)');
    if (existing) return existing;
    // a new version matters more than installing, and the two would sit on each other
    ui.installBar.close();
    var bar = el('div', { class: 'ch-update', role: 'status' });
    var go = el('button', { class: 'ch-btn ch-btn--primary ch-btn--sm', type: 'button', text: Chogan.t('updateNow') });
    var x = el('button', { class: 'ch-iconbtn ch-iconbtn--plain', type: 'button', 'aria-label': Chogan.t('close') },
      [Chogan.icon('close', 18)]);
    var close = function () { if (bar.parentNode) bar.parentNode.removeChild(bar); };
    go.addEventListener('click', function () {
      Chogan.feedback('tap');
      go.disabled = true;
      go.textContent = '…';
      if (onGo) onGo();
    });
    x.addEventListener('click', function () { Chogan.feedback('tap'); close(); });
    bar.appendChild(el('div', { class: 'ch-update__t', text: Chogan.t('updateReady') }));
    bar.appendChild(go);
    bar.appendChild(x);
    document.body.appendChild(bar);
    return bar;
  };

  // The update check the Profile can run by hand (#788). A player on an old iPad behind a
  // restricted network could not tell "no update", "the check failed" and "stuck on an
  // old build" apart, because the automatic check is silent in all three. check() runs the
  // same reg.update() the page runs on load and answers 'new', 'latest' or 'failed'; no
  // other request is made. Only the web registers a service worker, so in the Android
  // app supported stays false and the Profile shows nothing.
  Chogan.updates = {
    supported: false, ready: null, sw: null, worker: null, onFound: null, onApply: null,
    // #826: a hung reg.update() left the button disabled for good, and a healthy update that
    // took over 30 s to download (the worker fetches the whole app) read as "failed". The
    // limits are fields so the tests can shorten them.
    updateLimitMs: 20000, installLimitMs: 120000,
    // a worker that finished installing while a page is in control is an update
    found: function (w) {
      if (!w || !this.sw || !this.sw.controller) return false;
      this.worker = w;
      if (this.onFound) this.onFound(w);
      return true;
    },
    check: function () {
      var self = this;
      if (!self.supported || !self.ready) return Promise.resolve('failed');
      if (self.worker) return Promise.resolve('new');
      return Promise.resolve(self.ready).then(function (reg) {
        return new Promise(function (resolve, reject) {
          var t = setTimeout(function () { reject(new Error('update timed out')); }, self.updateLimitMs);
          Promise.resolve(reg.update()).then(function () { clearTimeout(t); resolve(reg); }, function (e) { clearTimeout(t); reject(e); });
        });
      }).then(function (reg) {
        var w = reg.waiting || reg.installing;
        if (!w) return 'latest';
        return self.settle(w);
      }, function () { return 'failed'; });
    },
    // an update still installing is 'new' once installed, 'failed' if it is thrown away, and
    // 'downloading' if it is still installing at the limit (the page's own listener offers it
    // when it finishes)
    settle: function (w) {
      var self = this;
      return new Promise(function (resolve) {
        var done = false, timer = null;
        var end = function (r) {
          if (done) return;
          done = true;
          if (timer) clearTimeout(timer);
          resolve(r === 'new' && !self.found(w) ? 'latest' : r);
        };
        var look = function () {
          if (w.state === 'installed' || w.state === 'activating' || w.state === 'activated') end('new');
          else if (w.state === 'redundant') end('failed');
        };
        look();
        if (done) return;
        w.addEventListener('statechange', look);
        timer = setTimeout(function () { end(w.state === 'installing' ? 'downloading' : 'failed'); }, self.installLimitMs);
      });
    },
    apply: function () { if (this.worker && this.onApply) this.onApply(this.worker); }
  };

  // The install bar (#557) looks like the update bar. onGo opens the browser's own
  // install question and may return a promise; onNo is a tap on the cross.
  ui.installBar = function (onGo, onNo) {
    if (document.querySelector('.ch-update')) return null;
    var bar = el('div', { class: 'ch-update ch-install', role: 'status' });
    var go = el('button', { class: 'ch-btn ch-btn--primary ch-btn--sm', type: 'button', text: Chogan.t('installNow') });
    var x = el('button', { class: 'ch-iconbtn ch-iconbtn--plain', type: 'button', 'aria-label': Chogan.t('close') },
      [Chogan.icon('close', 18)]);
    go.addEventListener('click', function () {
      Chogan.feedback('tap');
      go.disabled = true;
      Promise.resolve(onGo && onGo()).then(ui.installBar.close, ui.installBar.close);
    });
    x.addEventListener('click', function () { Chogan.feedback('tap'); if (onNo) onNo(); ui.installBar.close(); });
    bar.appendChild(el('div', { class: 'ch-update__t', text: Chogan.t('installReady') }));
    bar.appendChild(go);
    bar.appendChild(x);
    document.body.appendChild(bar);
    return bar;
  };
  ui.installBar.close = function () {
    var bar = document.querySelector('.ch-install');
    if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
  };

  ui.toast = function (o) {
    var host = ui.toastHost();
    // همان پیام دوباره روی هم چیده نمی‌شود: پیام موجود دوباره زمان می‌گیرد. با چند ضربه‌ی
    // پشت سر هم ده اعلان یکسان کل صفحه را می‌پوشاند (#139).
    var key = (o.title || '') + '\u0000' + (o.sub || '');
    for (var i = 0; i < host.children.length; i++) {
      var old = host.children[i];
      if (old._chKey === key && !old.classList.contains('ch-toast--out')) {
        clearTimeout(old._chTimer);
        old._chTimer = setTimeout(old._chHide, o.ms || 3200);
        return old;
      }
    }
    var node = el('div', { class: 'ch-toast' }, [
      el('div', { class: 'ch-toast__icon' }, [Chogan.icon(o.icon || 'star', 26)]),
      el('div', { class: 'ch-grow' }, [
        el('div', { class: 'ch-toast__t', text: o.title }),
        o.sub ? el('div', { class: 'ch-toast__s', text: o.sub }) : null
      ])
    ]);
    node._chKey = key;
    node._chHide = function () {
      node.classList.add('ch-toast--out');
      setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 260);
    };
    host.appendChild(node);
    var ms = o.ms || 3200;
    node._chTimer = setTimeout(node._chHide, ms);
    // A reporter could not read new awards before they left (#234): a finger or the
    // mouse on a notice holds it, letting go gives it its full time again, and a tap
    // closes it at once.
    var hold = function () { clearTimeout(node._chTimer); };
    var release = function () { clearTimeout(node._chTimer); node._chTimer = setTimeout(node._chHide, ms); };
    node.addEventListener('pointerenter', hold);
    node.addEventListener('pointerdown', hold);
    node.addEventListener('pointerleave', release);
    node.addEventListener('click', function () { clearTimeout(node._chTimer); node._chHide(); });
    return node;
  };

  // "Back" with the tips or a dialog open left the game (#1158). Every open dialog is listed
  // here, top last, with what "back" does to it (null: nothing, back works as before). The
  // Android app asks Chogan.dismissTop() before its own back; browsers with CloseWatcher
  // send the phone's back gesture, and Escape, to the same function.
  var backStack = [];
  Chogan.dismissTop = function () {
    var top = backStack[backStack.length - 1];
    // #1596: no dialog, but the Menu key put the focus on the bar: Back returns to the game
    if (!top) return !!(ui.menuBack && ui.menuBack());
    if (!top.run) return false;
    top.run();
    return true;
  };

  // The control an arrow key moves to inside a dialog (#1439), by what is on screen: sideways
  // only along the same row, up or down to the nearest row. null keeps the key's own job.
  ui.dialogStep = function (box, at, key) {
    var items = Array.prototype.filter.call(box.querySelectorAll('button, [href], input, select, textarea, [tabindex]'), function (n) {
      return !n.disabled && n.tabIndex >= 0 && n.getClientRects().length > 0;
    });
    if (!items.length) return null;
    if (items.indexOf(at) < 0) return box.querySelector('.ch-modal__actions button') || items[0];
    var a = at.getBoundingClientRect(), ax = (a.left + a.right) / 2, ay = (a.top + a.bottom) / 2;
    var side = key === 'ArrowLeft' || key === 'ArrowRight', best = null, bd = Infinity;
    items.forEach(function (n) {
      if (n === at) return;
      var b = n.getBoundingClientRect(), cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2, d;
      if (side) {
        if (b.top >= a.bottom || b.bottom <= a.top) return;
        d = key === 'ArrowRight' ? cx - ax : ax - cx;
      } else {
        if (key === 'ArrowDown' ? cy <= a.bottom : cy >= a.top) return;
        d = Math.abs(cy - ay) * 4 + Math.abs(cx - ax);
      }
      if (d > 0 && d < bd) { bd = d; best = n; }
    });
    return best;
  };

  // The nearest of `nodes` from `from` in the arrow's direction: distance along the arrow plus
  // twice the distance across it. The menu's arrows use it (#1210) and so do the games' (#1592).
  ui.kbStep = function (from, key, nodes) {
    var dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
    var a = from.getBoundingClientRect();
    var ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    var best = null, bestScore = Infinity;
    Array.prototype.forEach.call(nodes, function (n) {
      if (n === from) return;
      var b = n.getBoundingClientRect();
      var dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
      var along = dx * dir[0] + dy * dir[1];
      if (along < 2) return;
      var score = along + 2 * Math.abs(dx * dir[1] + dy * dir[0]);
      if (score < bestScore) { bestScore = score; best = n; }
    });
    return best;
  };

  // WebViews before Chrome 86 throw a SyntaxError on ':focus-visible' (#1313). They have no mouse
  // focus to tell apart, so the focus counts as the keyboard's there.
  function focusVisible(n) { try { return n.matches(':focus-visible'); } catch (e) { return true; } }

  // #1592 (Android TV): in 105 of 119 games the arrows never left the board, so a remote could
  // not reach the back button, the gear or a game's own buttons; only Tab could. The controls an
  // arrow moves over are the game's page and the bar that opens after a finish.
  var KB_CONTROLS = 'button, select, input:not([type="file"]), textarea, a[href], [tabindex="0"]';
  ui.gameControls = function (roots) {
    var out = [];
    Array.prototype.forEach.call(roots, function (r) {
      Array.prototype.forEach.call(r.querySelectorAll(KB_CONTROLS), function (n) {
        if (n.disabled || n.tabIndex < 0 || !n.getClientRects().length) return;
        if (global.getComputedStyle && global.getComputedStyle(n).visibility === 'hidden') return;
        out.push(n);
      });
    });
    return out;
  };
  // Where an arrow the game did not use moves the focus. Nothing focused yet: the game's first
  // control (the bar's when the page has none), as the menu's first press lands on a card.
  // Sideways stays in the row, so right at the end of a row does not jump to a control
  // higher up (the menu's #1436); up and down go to the nearest control that way.
  ui.gameStep = function (roots, from, key) {
    var page = ui.gameControls(roots);
    if (!page.length) return null;
    var inside = !!from && Array.prototype.some.call(roots, function (r) { return r.contains(from); });
    if (!inside) {
      var main = roots[0] && roots[0].querySelector && roots[0].querySelector('.ch-gamemain');
      return page.filter(function (n) { return main && main.contains(n); })[0] || page[0];
    }
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      var f = from.getBoundingClientRect();
      page = page.filter(function (n) { var b = n.getBoundingClientRect(); return b.top < f.bottom && b.bottom > f.top; });
    }
    return ui.kbStep(from, key, page);
  };
  // The control the core's arrows put the focus on keeps the arrows that follow (kbOwned):
  // Minesweeper sends every arrow to its board, so from the size buttons above it the next
  // arrow pulled the focus straight back into the grid. Controls a game walks itself (its
  // cells, in `walked`) stay the game's.
  var kbOwned = null;
  var walked = typeof WeakSet === 'function' ? new WeakSet() : { add: function () {}, has: function () { return false; } };
  function kbFocus(to) {
    to.focus();
    kbOwned = walked.has(to) ? null : to;
    // the ring for WebViews without :focus-visible (#1313), gone with the focus
    to.classList.add('ch-kbfocus');
    to.addEventListener('blur', function () { to.classList.remove('ch-kbfocus'); if (kbOwned === to) kbOwned = null; }, { once: true });
    if (to.scrollIntoView) to.scrollIntoView({ block: 'nearest' });
  }
  function kbRoots() { return document.querySelectorAll('.ch-gameroot, .ch-afterbar'); }

  // #1594 (Android TV): OK on a button that the game then rebuilds (Hit, a hand's tiles) or
  // disables (Take while the bots play) dropped the focus to the page, so the next OK did
  // nothing and a remote player had to find the button again with the arrows after every move.
  // `box` holds the game's buttons (`only`: a selector, when it holds buttons that must not
  // count); the returned function is called after the game redrew them and puts the focus back
  // on the same place (the nearest enabled button when that one is disabled now), but only if an
  // OK on one of them lost it. A touch, or the focus being somewhere else, leaves it alone.
  ui.keyFocus = function (box, only) {
    var at = -1;
    function all() { return Array.prototype.slice.call(box.querySelectorAll(only || 'button')); }
    box.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button') : null;
      at = b && e.detail === 0 ? all().indexOf(b) : -1;
    }, true);
    box.addEventListener('pointerdown', function () { at = -1; }, true);
    return function () {
      var cur = document.activeElement;
      // a button just disabled or hidden still counts as focused until the browser looks again
      var lost = !cur || cur === document.body || cur.disabled || !cur.getClientRects().length;
      if (at < 0 || !lost || document.querySelector('.ch-scrim')) return false;
      var best = null, bd = Infinity;
      all().forEach(function (n, i) {
        if (n.disabled || n.tabIndex < 0 || !n.getClientRects().length) return;
        var d = Math.abs(i - at);
        if (d < bd) { bd = d; best = n; }
      });
      if (!best) return false;
      kbFocus(best);
      return true;
    };
  };

  // #1593: a game that keeps Escape or Backspace for itself (a pause, a selection, a cell to
  // erase) left a keyboard or remote player no way out. The press it keeps is remembered here;
  // a second Back press right after it leaves anyway. Any other key or a touch in between
  // starts over, so erasing two cells with a move between them stays in Sudoku.
  var BACK_AGAIN_MS = 1500;
  var backKeptAt = 0;
  ui.backAgain = function (kept, now) {
    if (!kept) { backKeptAt = 0; return true; }
    if (backKeptAt && now - backKeptAt <= BACK_AGAIN_MS) { backKeptAt = 0; return true; }
    backKeptAt = now;
    return false;
  };
  // #1596 (Android TV): about half the games (Reversi, Go, Sudoku, Chess, Shogi, Maze, Darts…)
  // move their own cursor with every arrow, so the arrows never reached the bar and a remote
  // could not open the gear or the help. The remote's Menu key (key 'ContextMenu') takes the
  // focus to the bar, and so does a Back the game had nothing to close (the owner, 2026-12-13:
  // most remotes have no Menu key). Until Menu, a Down past the last control or a touch gives it
  // back, the arrows walk the bar and the game's buttons and the game's cursor stays where it
  // was; Back on the bar leaves the game.
  var menuOn = false, menuFrom = null, gameBack = null, touchLast = null;
  function menuLive() {
    var at = document.activeElement;
    if (!menuOn || !at || document.querySelector('.ch-scrim')) return false;
    return Array.prototype.some.call(kbRoots(), function (r) { return r.contains(at); });
  }
  function menuLeave() {
    var back = menuFrom, at = document.activeElement;
    menuOn = false; menuFrom = null; kbOwned = null;
    // a game that listens on its own focused board gets its focus back, the others the page
    if (back && back !== at && document.documentElement.contains(back) && back.focus) back.focus();
    else if (at && at.blur) at.blur();
  }
  function menuEnter(to) {
    var at = document.activeElement;
    menuFrom = at && at !== document.body && !(at.closest && at.closest('.ch-gamebar')) ? at : null;
    menuOn = true;
    kbFocus(to);
    return true;
  }
  ui.menuKey = function () {
    if (document.querySelector('.ch-scrim')) return false;
    if (menuLive()) { menuLeave(); return true; }
    var page = ui.gameControls(kbRoots());
    var bar = page.filter(function (n) { return !!n.closest('.ch-gamebar'); });
    var to = bar[0] || page[0];
    return to ? menuEnter(to) : false;
  };
  // A Back the game did not keep, with no kept Back just before it, goes to the bar's own Back
  // button first. One that is not on screen (a shortcut's game has none) leaves as before, so
  // two presses always leave.
  // #1779: only the Android app can be on a TV. On the web and on a desktop keyboard the bar's
  // detour made every exit cost two presses, and the reporter took it for a bug.
  function backToBar() {
    if (!global.Capacitor || !gameBack || menuLive() || document.querySelector('.ch-scrim')) return false;
    if (ui.gameControls(kbRoots()).indexOf(gameBack) < 0) return false;
    return menuEnter(gameBack);
  }
  ui.backToBar = function (kept, now) {
    if (kept || (backKeptAt && now - backKeptAt <= BACK_AGAIN_MS)) return false;
    if (!backToBar()) return false;
    backKeptAt = 0;
    return true;
  };
  // On a phone the system Back leaves at once, as before: a ring on the bar after a swipe would
  // only cost a second swipe. The D-pad's keys mark a remote; before any input, a touch screen.
  function touchFirst() {
    if (touchLast !== null) return touchLast;
    try { return !!(global.matchMedia && global.matchMedia('(pointer: coarse)').matches); } catch (e) { return false; }
  }
  // Android's hardware Back asks Chogan.dismissTop first: false lets the app go back (leave)
  ui.menuBack = function () {
    if (menuLive()) { menuOn = false; menuFrom = null; return false; }
    if (touchFirst()) return false;
    return backToBar();
  };
  // In the capture phase, before any game: Pet Game swallows every key on its way down.
  global.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' && e.key !== 'Backspace' && !e.repeat) backKeptAt = 0;
    var plain = !e.ctrlKey && !e.metaKey && !e.altKey;
    if (e.key === 'ContextMenu' && plain && !e.shiftKey) {
      if (e.repeat ? menuLive() : ui.menuKey()) { e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    if (/^(Arrow(Left|Right|Up|Down)|Enter)$/.test(e.key)) touchLast = false;
    var field = document.activeElement, tag = field && field.tagName;
    if ((e.key === 'Escape' || e.key === 'Backspace') && plain && !e.shiftKey && menuLive() &&
      !(tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || field.isContentEditable)) {
      backKeptAt = 0;
      e.preventDefault();
      e.stopImmediatePropagation();
      // a held Back must not leave by its repeats: only a second press does
      if (e.repeat) return;
      if (!gameBack) { menuLeave(); return; }
      menuOn = false; menuFrom = null;
      gameBack.click();
      return;
    }
    // #1596: after the Menu key every arrow is the core's, whatever the game does with them
    if (/^Arrow(Left|Right|Up|Down)$/.test(e.key) && plain && menuLive()) {
      var from = document.activeElement, next = ui.gameStep(kbRoots(), from, e.key);
      // Word Search: a grid with one tab stop moves between its cells itself. The walk ends on
      // that stop with nothing further, so swallowing the arrow left the grid's cursor stuck.
      if (!next && from.tabIndex === 0 && from.parentNode && !from.closest('.ch-gamebar') &&
        from.parentNode.querySelector('button[tabindex="-1"]')) { menuOn = false; menuFrom = null; kbOwned = null; return; }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (next) kbFocus(next);
      else if (e.key === 'ArrowDown') menuLeave();
      return;
    }
    // #1592: Breakout and Ping Pong steer with left and right, so an arrow that reached the
    // game bar could not move along it. No game has a cursor in the bar: while the keyboard is
    // there the arrows are the bar's, and down past the page's last control hands them back.
    // The same holds on a control the core's arrows reached, until an arrow finds nothing
    // further that way: that one is the game's again.
    if (/^Arrow(Left|Right|Up|Down)$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      var at = document.activeElement;
      if (!at || !at.closest || document.querySelector('.ch-scrim') || !focusVisible(at)) return;
      var inBar = !!at.closest('.ch-gamebar');
      if (!inBar && at !== kbOwned) return;
      var to = ui.gameStep(kbRoots(), at, e.key);
      if (!to && !inBar) { kbOwned = null; return; }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (to) kbFocus(to);
      else if (e.key === 'ArrowDown') at.blur();
      return;
    }
    // #1592: OK on a TV remote is Enter. On a button the arrows reached it presses that button;
    // most games kept Enter for themselves (a move, a launch), so the press never arrived.
    if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    var n = document.activeElement;
    if (!n || !n.closest || !(n.tagName === 'BUTTON' || (n.tagName === 'A' && n.hasAttribute('href')))) return;
    if (!n.closest('.ch-gameroot, .ch-afterbar') || document.querySelector('.ch-scrim')) return;
    if (!focusVisible(n)) return;
    e.stopImmediatePropagation();
    // a pressed button has done its job: the arrows after it are the game's (a match starts)
    kbOwned = null;
  }, true);
  global.addEventListener('pointerdown', function () { backKeptAt = 0; kbOwned = null; }, true);
  // #1596: a touch ends the Menu key's walk too
  global.addEventListener('pointerdown', function () { menuOn = false; menuFrom = null; }, true);
  global.addEventListener('pointerdown', function (e) { touchLast = e.pointerType !== 'mouse'; }, true);

  // #1640: a board reads its tap on pointerdown, so a dialog it opens is on screen before that
  // touch's click is sent, and the click lands on the dialog: the backdrop closed Shogi's
  // promotion choice, a button answered it. So a dialog drops the click of the press that
  // opened it, until a new press starts; a key's or remote's click has detail 0 and passes.
  // One listener on the window, ahead of the dialog's own: WebView 79 runs a target's
  // listeners in the order they were added, capture or not.
  var presses = 0, clickDue = false;
  global.addEventListener('pointerdown', function () { presses++; clickDue = true; }, true);
  global.addEventListener('pointercancel', function () { clickDue = false; }, true);
  global.addEventListener('click', function (e) {
    clickDue = false;
    var at = e.detail > 0 && e.target && e.target.closest && e.target.closest('.ch-scrim');
    if (at && at.chOpenedBy === presses) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
  ui.openingPress = function () { return clickDue ? presses : null; };

  // #1949: where the game comes from, as its own section at the end of every game's help. The
  // texts are a file per language under lib/origins/, read only when help is first opened.
  var originGame = null, originData = {}, originWait = {};
  var originBase = (document.currentScript && document.currentScript.src || '').replace(/chogan\.js([?#].*)?$/, '');
  Chogan.originsLoaded = function (lang, table) { originData[lang] = table; };
  ui.originSection = function (box, heading) {
    // Shogi titles its help with its own «helpT», as it does its settings
    if (!originGame || (heading !== Chogan.t('help') && heading !== Chogan.t('helpT'))) return;
    var id = originGame, lang = state.settings.lang;
    var slot = el('div', { class: 'ch-origin' });
    box.appendChild(slot);
    function fill() {
      var table = originData[lang];
      var row = table && ((Chogan.eink && Chogan.eink() && table[id + '_ink']) || table[id]);
      if (!row || slot.firstChild) return;
      slot.appendChild(el('h3', { style: { 'margin-top': 'var(--s-4)' }, text: Chogan.t('originT') }));
      slot.appendChild(el('p', { class: 'ch-dim', text: row[0] }));
      if (row[1]) slot.appendChild(el('a', { href: row[1], target: '_blank', rel: 'noopener', text: Chogan.t('wikipedia') }));
    }
    if (originData[lang]) { fill(); return; }
    (originWait[lang] = originWait[lang] || []).push(fill);
    if (originWait[lang].length > 1) return;
    var sc = document.createElement('script');
    sc.src = originBase + 'origins/' + lang + '.js';
    sc.onload = function () { originWait[lang].forEach(function (f) { f(); }); originWait[lang] = null; };
    // offline on a first visit the section is simply left out; the next opening tries again
    sc.onerror = function () { originWait[lang] = null; sc.parentNode.removeChild(sc); };
    document.head.appendChild(sc);
  };

  ui.modal = function (o) {
    // #1446: Tile Tunes' tiles kept falling behind its settings window. A gear window pauses the
    // game like help does: most games title it with the core's «settings», a few with their own
    // «settingsT» (Shogi's bot kept thinking behind it); others open theirs through ui.asReading
    var reads = readingNext || o.title === Chogan.t('settings') || o.title === Chogan.t('settingsT');
    readingNext = false;
    if (reads) readingOpen();
    var scrim = el('div', { class: 'ch-scrim', role: 'dialog', 'aria-modal': 'true' });
    var box = el('div', { class: 'ch-modal' });
    if (o.title || o.closeButton) {
      var head = el('div', { class: 'ch-modal__head' });
      head.appendChild(el('h2', { text: o.title || '' }));
      if (o.closeButton) {
        var xb = el('button', { class: 'ch-iconbtn ch-iconbtn--plain', type: 'button', 'aria-label': Chogan.t('close') },
          [Chogan.icon('close', 20)]);
        xb.addEventListener('click', function () { Chogan.feedback('tap'); close('x'); });
        head.appendChild(xb);
      }
      box.appendChild(head);
    }
    if (o.body) {
      var list = Array.isArray(o.body) ? o.body : [o.body];
      list.forEach(function (b) { box.appendChild(typeof b === 'string' ? el('p', { class: 'ch-dim', text: b }) : b); });
    }
    // a method, not a local: the tests run this function on its own
    if (ui.originSection) ui.originSection(box, o.title);
    var closed = false;
    var watcher = null;
    var entry = { run: o.onBack || ((o.dismissable !== false || o.closeButton) ? function () { close('escape'); } : null) };
    var close = function (via) {
      if (closed) return;
      closed = true;
      backStack.splice(backStack.indexOf(entry), 1);
      if (watcher) watcher.destroy();
      // پنجره ۱۱۰ میلی‌ثانیه محو می‌شود و تا وقتی در DOM است کلیک می‌گیرد.
      // بدون این، دو ضربه‌ی پشت سر هم روی «تأیید» دو بار سکه خرج می‌کرد.
      scrim.style.pointerEvents = 'none';
      scrim.style.animation = 'ch-fade var(--t-fast) reverse';
      setTimeout(function () { if (scrim.parentNode) scrim.parentNode.removeChild(scrim); }, 110);
      document.removeEventListener('keydown', onKey);
      // از هر مسیری که بسته شد — دکمه، ضربدر، Escape یا کلیک بیرون — یک بار صدا می‌خورد
      // a throwing onClose must not leave the game paused for good (#1366)
      try { if (o.onClose) o.onClose(via || 'action'); } finally { if (reads) readingClosed(); }
    };
    if (o.actions && o.actions.length) {
      var row = el('div', { class: 'ch-modal__actions' });
      o.actions.forEach(function (a) {
        row.appendChild(el('button', {
          class: 'ch-btn ' + (a.kind === 'primary' ? 'ch-btn--primary' : (a.kind === 'danger' ? 'ch-btn--danger' : '')),
          type: 'button',
          onclick: function () {
            // اکشن‌های keepOpen عمداً چند بار اجرا می‌شوند؛ بقیه فقط یک بار
            if (a.keepOpen !== true && closed) return;
            Chogan.feedback('tap');
            if (a.keepOpen !== true) close('action');
            if (a.onClick) a.onClick();
          }
        }, a.label));
      });
      box.appendChild(row);
    }
    function onKey(e) {
      // #1439: arrows did nothing in a dialog, so a keyboard or TV remote could not get from
      // Skip to Next or from Menu to New run; only Tab could. An arrow moves to the nearest
      // control on screen in its direction (so right is right in Persian too); with none
      // there the key is left alone, so a long help text still scrolls.
      if (/^Arrow(Left|Right|Up|Down)$/.test(e.key) && !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var tops = document.querySelectorAll('.ch-scrim'), tag = e.target && e.target.tagName;
        if (tops[tops.length - 1] === scrim && !/^(INPUT|TEXTAREA|SELECT)$/.test(tag || '')) {
          var to = ui.dialogStep(box, document.activeElement, e.key);
          if (to) { e.preventDefault(); to.focus(); }
        }
      }
      // ضربدر که باشد، Escape هم باید کار کند حتی وقتی کلیک بیرون بسته است
      // preventDefault: otherwise the same Escape also reaches the next dialog's CloseWatcher
      // only the top dialog takes it: one Escape used to close the whole pile, locked or not
      if (e.key === 'Escape' && backStack[backStack.length - 1] === entry && (o.dismissable !== false || o.closeButton)) { e.preventDefault(); close('escape'); }
      // Tab walked out of the dialog onto the buttons of the page behind it (#335),
      // so it wraps around inside the topmost dialog instead
      if (e.key === 'Tab') {
        var open = document.querySelectorAll('.ch-scrim');
        if (open[open.length - 1] !== scrim) return;
        var items = Array.prototype.filter.call(box.querySelectorAll('button, [href], input, select, textarea, [tabindex]'), function (n) {
          return !n.disabled && n.tabIndex >= 0 && n.getClientRects().length > 0;
        });
        if (!items.length) { e.preventDefault(); return; }
        var first = items[0], last = items[items.length - 1], at = document.activeElement, inside = box.contains(at);
        if (e.shiftKey && (at === first || !inside)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (at === last || !inside)) { e.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener('keydown', onKey);
    if (o.dismissable !== false) {
      scrim.addEventListener('click', function (e) {
        if (e.target === scrim) close('backdrop');
      });
    }
    // #1551: a puzzle that ends on a touch (Nonogram's last cell) opens this window under the
    // finger, and the click that finishes the same touch landed on whichever button sat
    // there: New puzzle or Menu fired before the player saw the result. settleMs swallows
    // clicks for that long; the capture phase keeps them from every button inside.
    if (o.settleMs) {
      var settleUntil = Date.now() + o.settleMs;
      scrim.addEventListener('click', function (e) {
        if (Date.now() < settleUntil) { e.stopPropagation(); e.preventDefault(); }
      }, true);
    }
    scrim.appendChild(box);
    scrim.chOpenedBy = ui.openingPress ? ui.openingPress() : null;
    document.body.appendChild(scrim);
    backStack.push(entry);
    function watch() {
      try {
        watcher = new global.CloseWatcher();
        watcher.onclose = function () {
          // a locked dialog on top has no watcher, so the gesture lands here: do not close
          // the hidden dialog underneath, and listen again (a used watcher is dead)
          if (backStack[backStack.length - 1] !== entry) watch();
          else {
            entry.run();
            // a locked dialog's «back» does nothing (the launch question): a used watcher is
            // dead, so without a new one the next back would leave
            if (!closed) watch();
          }
        };
      } catch (e) { watcher = null; /* refused: the button still closes it */ }
    }
    if (entry.run && global.CloseWatcher) watch();
    // ضربدر اولین دکمه‌ی جعبه است ولی تمرکز باید روی خود کنش‌ها بنشیند
    // focusPrimary: the game-over dialog focused Share, so Enter shared instead
    // of playing again (#210). It is opt-in because a confirm's primary button
    // is often "start over", and Enter must not wipe a game by default.
    var focusable = (o.focusPrimary && box.querySelector('.ch-modal__actions .ch-btn--primary')) ||
      box.querySelector('.ch-modal__actions button') || box.querySelector('button, [tabindex], input');
    if (focusable) setTimeout(function () { ui.focusKeep(focusable, [box, scrim]); }, 40);
    return { close: close, box: box };
  };

  // #1649: focusing the action button pulled it into view, so a tall dialog (Shogi's or
  // Morse's help, Star Raid's stages) opened scrolled to its end and the player met the last
  // line of the rules first. preventScroll keeps the dialog at its top; WebView 79 and some
  // TV engines ignore the option, so the scroll positions are put back by hand as well. The
  // button still holds the focus: Enter works at once, and an arrow with no control in its
  // direction is left to the browser, which scrolls the dialog towards the text and the button.
  ui.focusKeep = function (node, keep) {
    var tops = (keep || []).map(function (n) { return n ? [n, n.scrollTop, n.scrollLeft] : null; });
    try { node.focus({ preventScroll: true }); } catch (e) { node.focus(); }
    tops.forEach(function (t) {
      if (!t) return;
      if (t[0].scrollTop !== t[1]) t[0].scrollTop = t[1];
      if (t[0].scrollLeft !== t[2]) t[0].scrollLeft = t[2];
    });
  };

  ui.confirm = function (o) {
    var done = false;
    return ui.modal({
      title: o.title,
      body: o.body,
      actions: [
        { label: o.cancelLabel || Chogan.t('cancel'), onClick: function () { done = true; if (o.onCancel) o.onCancel(); } },
        { label: o.okLabel || Chogan.t('confirm'), kind: o.danger ? 'danger' : 'primary',
          onClick: function () { done = true; if (o.onOk) o.onOk(); } }
      ],
      // بستن با Escape یا کلیک بیرون هم یعنی انصراف
      onClose: function () { if (!done && o.onCancel) o.onCancel(); }
    });
  };

  // The one way to name a seat on a shared phone (#1299). o.placeholder is the game's own
  // label for that seat; o.onDone(name) runs after a save so the game can redraw.
  ui.renamePlayer = function (seat, o) {
    o = o || {};
    var title = Chogan.t('pnRename', { n: Chogan.num(seat) });
    var input = el('input', {
      class: 'ch-field', type: 'text', value: Chogan.players.name(seat), maxlength: String(NAME_MAX),
      placeholder: o.placeholder || Chogan.t('pnSeat', { n: Chogan.num(seat) }), 'aria-label': title,
      autocomplete: 'off', spellcheck: 'false', dir: 'auto'
    });
    function save() {
      var n = Chogan.players.set(seat, input.value);
      if (o.onDone) o.onDone(n);
    }
    var m = ui.modal({
      title: title,
      body: [input, el('p', { class: 'ch-dim', style: { 'margin-top': 'var(--s-2)', 'font-size': '.9em' }, text: Chogan.t('pnShared') })],
      actions: [{ label: Chogan.t('cancel') }, { label: Chogan.t('done'), kind: 'primary', onClick: save }]
    });
    input.addEventListener('keydown', function (e) {
      // Enter saves; it must not also reach the game, where Enter plays a move
      if (e.key !== 'Enter') return;
      e.preventDefault(); e.stopPropagation();
      m.close('action');
      save();
    });
    // after the modal's own focus (40 ms) on its first button
    setTimeout(function () { try { input.focus(); input.select(); } catch (e) { /* gone already */ } }, 60);
    return m;
  };
  // A line inside the dialog, not a toast: the launch question lies above the toasts
  function fullNote() { return el('p', { class: 'ch-who__full', role: 'alert' }); }
  // save(name) returns '' once it is stored, or what to tell the player; then the dialog
  // stays open with the name still in it. done() runs after it has closed.
  function nameDialog(title, value, hint, save, done) {
    var input = el('input', {
      class: 'ch-field', type: 'text', value: value, maxlength: String(PROFILE_NAME_MAX), placeholder: Chogan.t('name'),
      'aria-label': Chogan.t('name'), autocomplete: 'off', spellcheck: 'false', dir: value ? 'auto' : null
    });
    var note = fullNote(), over = false;
    function go() {
      if (over) return;
      var bad = save(input.value);
      note.textContent = bad;
      if (bad) return;
      over = true;
      m.close('action');
      if (done) done();
    }
    // «auto» on an empty field is left to right: the Persian placeholder sat on the wrong side
    input.addEventListener('input', function () { input.dir = input.value ? 'auto' : ''; });
    var m = ui.modal({
      title: title,
      body: [input, hint ? el('p', { class: 'ch-dim ch-who__hint', text: hint }) : null, note].filter(Boolean),
      actions: [{ label: Chogan.t('cancel') }, { label: Chogan.t('done'), kind: 'primary', keepOpen: true, onClick: go }]
    });
    input.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault(); e.stopPropagation();
      go();
    });
    // after the modal's own focus (40 ms) on its first button
    setTimeout(function () { try { input.focus(); input.select(); } catch (e) { /* gone already */ } }, 60);
  }
  ui.addProfile = function () {
    nameDialog(Chogan.t('profAdd'), '', Chogan.t('profHint'), function (name) {
      var P = Chogan.profiles, id = P.create(name);
      if (id && P.use(id)) return '';
      // added but not switched to: a second try would add the same person twice
      if (id) P.remove(id);
      return Chogan.t('profFail');
    });
  };
  // Who is playing (#2079). o.launch: the question when the app opens, which only chooses;
  // from the Profile page the same list also renames, deletes and adds. o.onChange runs
  // after a rename or a delete so the page behind can redraw.
  ui.profiles = function (o) {
    o = o || {};
    var P = Chogan.profiles, all = P.list(), m;
    var note = fullNote();
    function again() { m.close('action'); if (o.onChange) o.onChange(); ui.profiles(o); }
    // closing before the choice was stored left the page silently with the previous player
    function pick(id) {
      Chogan.feedback('select');
      if (P.use(id)) m.close('action');
      else if (P.list().some(function (p) { return p.id === id; })) note.textContent = Chogan.t('profFull');
      else again(); // deleted in another tab meanwhile
    }
    var list = el('div', { class: 'ch-list' }, all.map(function (p, n) {
      var who = p.name || Chogan.t('pnSeat', { n: Chogan.num(n + 1) });
      return el('div', { class: 'ch-item ch-who' }, [
        el('button', {
          class: 'ch-who__pick', type: 'button', 'aria-current': p.active ? 'true' : null,
          onclick: function () { pick(p.id); }
        }, [
          el('span', { class: 'ch-who__face', html: Chogan.mascot(p.mascot, 40) }),
          el('span', { class: 'ch-who__name' }, [
            el('bdi', { text: who }),
            p.active && !o.launch ? el('span', { class: 'ch-item__hint', text: Chogan.t('profNow') }) : null
          ])
        ]),
        o.launch ? null : el('button', {
          class: 'ch-iconbtn ch-iconbtn--plain', type: 'button', 'aria-label': Chogan.t('profRename') + ': ' + who,
          onclick: function () {
            Chogan.feedback('tap');
            nameDialog(Chogan.t('profRename'), p.name, '', function (name) { return P.rename(p.id, name) ? '' : Chogan.t('profFull'); }, again);
          }
        }, [Chogan.icon('pencil', 20)]),
        // the first player's progress is the one from before there were players: it can be
        // erased from the Profile page, but never by deleting a row here
        o.launch || p.id === MAIN ? null : el('button', {
          class: 'ch-iconbtn ch-iconbtn--plain', type: 'button', 'aria-label': Chogan.t('profDelete') + ': ' + who,
          onclick: function () {
            Chogan.feedback('tap');
            ui.confirm({
              title: Chogan.t('profDelAsk', { name: who }), body: Chogan.t('profDelWarn'), danger: true, okLabel: Chogan.t('profDelete'),
              onOk: function () { var was = p.active; P.remove(p.id); if (!was) again(); }
            });
          }
        }, [Chogan.icon('trash', 20)])
      ]);
    }));
    if (o.launch) readingNext = true; // a game opened from a shortcut waits behind the question
    m = ui.modal({
      title: Chogan.t(o.launch ? 'profWho' : 'profTitle'), closeButton: !o.launch, dismissable: !o.launch,
      // Android's back would leave the app; the question stays until it is answered
      onBack: o.launch ? function () {} : null,
      body: o.launch ? [list, note] : [list, note, PLUS ? el('p', { class: 'ch-dim ch-who__hint', text: Chogan.t('profCloud') }) : null].filter(Boolean),
      actions: o.launch ? null : (all.length < PROFILE_MAX ? [{ label: Chogan.t('profAdd'), onClick: ui.addProfile }] : [])
        .concat([{ label: Chogan.t('done'), kind: 'primary' }])
    });
    // above the welcome screen, which waits for a player who has not finished it
    if (o.launch) m.box.parentNode.classList.add('ch-scrim--top');
    // Enter keeps whoever played last; the dialog's own focus (40 ms) is on the first row
    setTimeout(function () { var on = m.box.querySelector('[aria-current]'); if (on) on.focus(); }, 60);
    return m;
  };
  // Makes a player's box open that rename on a tap, the same in every game.
  ui.renamable = function (node, seat, o) {
    node.classList.add('ch-tap');
    node.setAttribute('title', Chogan.t('pnRename', { n: Chogan.num(seat) }));
    node.addEventListener('click', function () { ui.renamePlayer(seat, o); });
    return node;
  };

  // the player's own Animations: Off, apart from the system preference
  ui.motionOff = function () { return document.documentElement.getAttribute('data-motion') === 'off'; };

  ui.reduceMotion = function () {
    var m = document.documentElement.getAttribute('data-motion');
    if (m === 'off') return true;
    if (m === 'on') return false;
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  };

  ui.confetti = function (opts) {
    if (ui.reduceMotion()) return;
    opts = opts || {};
    var cv = el('canvas', { class: 'ch-confetti' });
    document.body.appendChild(cv);
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    var W = cv.width = Math.floor(innerWidth * dpr);
    var H = cv.height = Math.floor(innerHeight * dpr);
    cv.style.width = innerWidth + 'px';
    cv.style.height = innerHeight + 'px';
    var ctx = cv.getContext('2d');
    var colors = opts.colors || ['#E07A5F', '#6A8CBF', '#E4A853', '#7BAE7F', '#A57BD1', '#D9A441'];
    var n = opts.count || 110;
    var parts = [];
    for (var i = 0; i < n; i++) {
      parts.push({
        x: W * (0.2 + Math.random() * 0.6),
        y: H * (0.28 + Math.random() * 0.12),
        vx: (Math.random() - 0.5) * 9 * dpr,
        vy: (-7 - Math.random() * 9) * dpr,
        w: (5 + Math.random() * 7) * dpr,
        h: (8 + Math.random() * 10) * dpr,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.34,
        c: colors[Math.floor(Math.random() * colors.length)]
      });
    }
    var t0 = performance.now();
    (function frame(t) {
      var age = t - t0;
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        p.vy += 0.42 * dpr;
        p.vx *= 0.995;
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = clamp(1 - (age - 1500) / 900, 0, 1);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (age < 2500) requestAnimationFrame(frame);
      else if (cv.parentNode) cv.parentNode.removeChild(cv);
    })(t0);
  };

  ui.shake = function (node) {
    if (!node || ui.reduceMotion()) return;
    node.classList.remove('ch-shake');
    void node.offsetWidth;
    node.classList.add('ch-shake');
    setTimeout(function () { node.classList.remove('ch-shake'); }, 520);
  };

  // Moves a node that is already in its final place so that it seems to arrive
  // from `from` (a node or a rect): a card dealt from the shoe, a piece slid
  // across a board (#398). The game's state changes at once; only the picture
  // catches up, so input is never held. `flip` turns a card face up on the way,
  // under a copy of the player's chosen back. Returns the Animation, or null.
  ui.fly = function (node, from, opts) {
    if (!node || !from || !node.animate || ui.reduceMotion()) return null;
    opts = opts || {};
    var a = from.getBoundingClientRect ? from.getBoundingClientRect() : from;
    var b = node.getBoundingClientRect();
    if (!b.width || !b.height) return null;
    var dx = (a.left + a.width / 2) - (b.left + b.width / 2);
    var dy = (a.top + a.height / 2) - (b.top + b.height / 2);
    // A card starts at most a little bigger than itself: Hokm passes a bot's whole seat
    // as the start, and the partner's seat spans the table, so the card began six times
    // its size and filled the screen for a moment (#491, seen on a phone)
    var k = Math.max(0.25, Math.min(1.25, a.width ? a.width / b.width : 1));
    // a card game's flights follow its pace (#425); 1 anywhere else, and in the tests'
    // sandboxes, which run this helper without the rest of the core. Its own name:
    // reusing `k` turned the start scale into the pace, so a card began 1.5x big.
    var pk = typeof Chogan !== 'undefined' && Chogan.cards && Chogan.cards.paced ? Chogan.cards.speed() : 1;
    var ms = Math.round((opts.ms || 300) * pk), delay = Math.round((opts.delay || 0) * pk);
    // a node placed with its own transform (Hokm's centred trick cards) keeps it
    // at both ends; the move and the scale wrap around it
    var own = global.getComputedStyle ? global.getComputedStyle(node).transform : 'none';
    var end = own && own !== 'none' ? own : '';
    var start = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) ' + (end ? end + ' ' : '') + 'scale(' + k.toFixed(3) + ')';
    var frames = opts.flip
      ? [{ transform: start, offset: 0 }, { transform: (end ? end + ' ' : '') + 'scale(1.06) scaleX(.02)', offset: 0.62 }, { transform: end || 'none', offset: 1 }]
      : [{ transform: start }, { transform: end || 'none' }];
    var cover = null;
    if (opts.flip) {
      cover = el('span', { class: 'ch-pback ch-turnback', 'aria-hidden': 'true' });
      // the cover hides the face while the card narrows, then drops away at the
      // turn's middle; its own clock starts with the card's, after the delay
      cover.style.setProperty('--turn-ms', Math.round(ms * 1.24) + 'ms');
      cover.style.animationDelay = delay + 'ms';
      node.appendChild(cover);
    }
    var anim = node.animate(frames, { duration: ms, delay: delay, easing: opts.easing || 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards' });
    var tidy = function () { if (cover && cover.parentNode) cover.parentNode.removeChild(cover); if (opts.onDone) opts.onDone(); };
    anim.onfinish = tidy;
    anim.oncancel = tidy;
    return anim;
  };

  // The way out: a node leaves for `to` (a node or a rect), shrinking and fading,
  // and stays there until the caller redraws (a trick swept to its winner, #407).
  // Returns the Animation, or null when there is nothing to watch.
  ui.sendTo = function (node, to, opts) {
    if (!node || !to || !node.animate || ui.reduceMotion()) return null;
    opts = opts || {};
    var a = node.getBoundingClientRect(), b = to.getBoundingClientRect ? to.getBoundingClientRect() : to;
    if (!a.width) return null;
    var pk = typeof Chogan !== 'undefined' && Chogan.cards && Chogan.cards.paced ? Chogan.cards.speed() : 1;
    var own = global.getComputedStyle ? global.getComputedStyle(node).transform : 'none';
    var end = own && own !== 'none' ? own + ' ' : '';
    var dx = (b.left + b.width / 2) - (a.left + a.width / 2), dy = (b.top + b.height / 2) - (a.top + a.height / 2);
    return node.animate([{ transform: end ? own : 'none', opacity: 1 },
      { transform: 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) ' + end + 'scale(' + (opts.scale || 0.4) + ')', opacity: opts.fade === false ? 1 : 0.2 }],
      { duration: Math.round((opts.ms || 320) * pk), delay: Math.round((opts.delay || 0) * pk), easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' });
  };

  // Short particle bursts on one shared layer above the board (#398): a mine
  // going off, a capture, a match. `at` is a node (its centre) or {x, y} in
  // viewport pixels. The layer never takes input and leaves the page when the
  // last spark is gone.
  var fx = null;
  ui.burst = function (at, opts) {
    if (!at || ui.reduceMotion()) return false;
    opts = opts || {};
    var x = at.x, y = at.y;
    if (at.getBoundingClientRect) { var r = at.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
    if (!isFinite(x) || !isFinite(y)) return false;
    if (!fx) {
      var cv = el('canvas', { class: 'ch-fx', 'aria-hidden': 'true' });
      document.body.appendChild(cv);
      fx = { cv: cv, ctx: cv.getContext('2d'), parts: [], rings: [], last: 0 };
      var dpr = Math.min(global.devicePixelRatio || 1, 2);
      fx.dpr = dpr;
      cv.width = Math.floor(innerWidth * dpr); cv.height = Math.floor(innerHeight * dpr);
      cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
      fx.last = performance.now();
      requestAnimationFrame(fxFrame);
    }
    var now = performance.now();
    var colors = opts.colors || ['#F2B84B', '#E07A5F', '#FFF1C9'];
    var n = opts.count == null ? 18 : opts.count, sp = opts.speed || 240, life = opts.life || 650, size = opts.size || 3.5;
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * Math.PI * 2, v = sp * (0.35 + Math.random() * 0.65);
      fx.parts.push({ x: x, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, r: size * (0.6 + Math.random() * 0.8),
        c: colors[i % colors.length], t0: now, life: life * (0.6 + Math.random() * 0.4), g: opts.gravity == null ? 520 : opts.gravity });
    }
    if (opts.ring) fx.rings.push({ x: x, y: y, r: opts.ring, c: opts.ringColor || colors[0], t0: now, life: 380 });
    return true;
  };
  function fxFrame(t) {
    var f = fx;
    if (!f) return;
    var c = f.ctx, d = f.dpr, dt = Math.max(0, Math.min(0.05, (t - f.last) / 1000));
    f.last = t;
    c.clearRect(0, 0, f.cv.width, f.cv.height);
    f.parts = f.parts.filter(function (p) {
      var k = Math.max(0, (t - p.t0) / p.life);
      if (k >= 1) return false;
      p.vy += p.g * dt; p.vx *= 0.98; p.vy *= 0.98;
      p.x += p.vx * dt; p.y += p.vy * dt;
      c.globalAlpha = 1 - k * k;
      c.fillStyle = p.c;
      c.beginPath(); c.arc(p.x * d, p.y * d, p.r * d * (1 - k * 0.5), 0, Math.PI * 2); c.fill();
      return true;
    });
    f.rings = f.rings.filter(function (g) {
      var k = Math.max(0, (t - g.t0) / g.life);
      if (k >= 1) return false;
      c.globalAlpha = 1 - k;
      c.strokeStyle = g.c;
      c.lineWidth = 3 * d * (1 - k) + 0.5;
      c.beginPath(); c.arc(g.x * d, g.y * d, g.r * d * (0.3 + 0.9 * k), 0, Math.PI * 2); c.stroke();
      return true;
    });
    c.globalAlpha = 1;
    if (f.parts.length || f.rings.length) { requestAnimationFrame(fxFrame); return; }
    if (f.cv.parentNode) f.cv.parentNode.removeChild(f.cv);
    fx = null;
  }

  ui.countUp = function (node, to, opts) {
    opts = opts || {};
    var from = opts.from === undefined ? 0 : opts.from;
    if (ui.reduceMotion()) { node.textContent = Chogan.num(to) + (opts.suffix || ''); return; }
    var dur = opts.ms || 700;
    var t0 = performance.now();
    (function step(t) {
      var k = clamp((t - t0) / dur, 0, 1);
      var eased = 1 - Math.pow(1 - k, 3);
      node.textContent = Chogan.num(Math.round(from + (to - from) * eased)) + (opts.suffix || '');
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  };

  ui.refreshCoins = function () {
    $$('[data-coin-view]').forEach(function (n) { n.textContent = Chogan.num(state.coins); });
  };
  ui.coinFly = function (n) {
    ui.refreshCoins();
    if (!n) return;
    var host = $('[data-coin-view]');
    if (host && host.parentNode) {
      host.parentNode.classList.add('ch-pulse');
      setTimeout(function () { host.parentNode.classList.remove('ch-pulse'); }, 400);
    }
  };

  ui.switch = function (checked, onChange) {
    var b = el('button', { class: 'ch-switch', type: 'button', role: 'switch', 'aria-checked': checked ? 'true' : 'false' });
    b.addEventListener('click', function () {
      var v = b.getAttribute('aria-checked') !== 'true';
      b.setAttribute('aria-checked', v ? 'true' : 'false');
      Chogan.feedback('select');
      onChange(v);
    });
    return b;
  };

  // #1802: "Face to face" for two-player board games. A tablet lying flat between two people
  // shows the opponent's bar upside down to them; with the option on, that bar turns 180
  // degrees (the .ch-face class, chogan.css) while the window is portrait-ish. The choice is
  // kept per game in the game's own store. A game calls row() for its gear sheet and apply()
  // on the opponent's element each time it draws, passing whether this is a two-player game.
  Chogan.faceToFace = {
    KEY: 'faceToFace',
    get: function (store) { return !!store.get(Chogan.faceToFace.KEY, false); },
    set: function (store, on) { store.set(Chogan.faceToFace.KEY, !!on); },
    apply: function (node, store, twoPlayers) {
      node.classList.toggle('ch-face', !!twoPlayers && Chogan.faceToFace.get(store));
    },
    row: function (store, onChange) {
      return el('div', { class: 'ch-item' }, [
        el('div', { class: 'ch-item__label', text: Chogan.t('faceToFace') }),
        ui.switch(Chogan.faceToFace.get(store), function (v) { Chogan.faceToFace.set(store, v); if (onChange) onChange(v); })
      ]);
    },
    // a gear that holds only this option, for a game with no other options; it is a round icon
    // button for the row under the game bar, where every game keeps its gear (#1558)
    gear: function (store, onChange) {
      var g = el('button', { class: 'ch-iconbtn', type: 'button', 'aria-label': Chogan.t('settings'), title: Chogan.t('settings') }, [Chogan.icon('gear', 20)]);
      g.addEventListener('click', function () {
        ui.modal({ title: Chogan.t('settings'), closeButton: true, body: [el('div', { class: 'ch-list' }, [Chogan.faceToFace.row(store, onChange)])], actions: [{ label: Chogan.t('done'), kind: 'primary' }] });
      });
      return g;
    }
  };

  // The chosen pill slides to the new choice instead of jumping (#1481). It is a throwaway
  // copy under the labels, so the resting look stays plain CSS and nothing has to be measured
  // again after a rotation, a language change or a hidden dialog.
  function boxOf(b) {
    return { left: b.offsetLeft + 'px', top: b.offsetTop + 'px', width: b.offsetWidth + 'px', height: b.offsetHeight + 'px' };
  }
  function chosenOf(wrap) {
    return $$('button', wrap).filter(function (x) { return x.getAttribute('aria-selected') === 'true' || x.getAttribute('aria-pressed') === 'true'; })[0];
  }
  // where the highlight is right now: still on its way, or on the chosen button
  function highlightOf(wrap) {
    var x = $$('.ch-seg__pill', wrap)[0] || chosenOf(wrap);
    return x && x.offsetWidth ? boxOf(x) : null;
  }
  // also for a screen that sets the choice itself: a pill still travelling would go to the old one
  ui.stopSlide = function (wrap) {
    $$('.ch-seg__pill', wrap).forEach(function (x) { wrap.removeChild(x); });
    wrap.classList.remove('ch-seg--sliding');
  };
  function slidePill(wrap, from) {
    var b = chosenOf(wrap);
    if (!b || !b.animate || !b.offsetWidth) return;
    ui.stopSlide(wrap);
    var to = boxOf(b);
    var pill = el('span', { class: 'ch-seg__pill', 'aria-hidden': 'true', style: to });
    wrap.appendChild(pill);
    wrap.classList.add('ch-seg--sliding');
    var done = function () {
      if (pill.parentNode !== wrap) return; // a newer tap took over
      wrap.removeChild(pill);
      wrap.classList.remove('ch-seg--sliding');
    };
    var run = pill.animate([from, to], { duration: 220, easing: 'cubic-bezier(.2, .8, .3, 1)' });
    run.onfinish = done;
    run.oncancel = done;
  }

  // The same slide for a game's own switch: change() moves aria-pressed
  ui.slideChoice = function (wrap, change) {
    var was = chosenOf(wrap), from = ui.reduceMotion() ? null : highlightOf(wrap);
    change();
    if (from && chosenOf(wrap) !== was) slidePill(wrap, from);
  };

  ui.segmented = function (options, value, onChange) {
    var wrap = el('div', { class: 'ch-seg', role: 'tablist' });
    options.forEach(function (o) {
      // an option may show a drawing instead of text (Football's formations, #713, where
      // "3-1" would read backwards in a right-to-left line); its title names it
      var b = el('button', {
        type: 'button', role: 'tab', text: o.node ? null : o.label,
        'aria-selected': o.value === value ? 'true' : 'false'
      }, o.node ? [o.node] : null);
      if (o.node && o.title) { b.setAttribute('aria-label', o.title); b.title = o.title; }
      b.addEventListener('click', function () {
        var from = chosenOf(wrap) !== b && !ui.reduceMotion() ? highlightOf(wrap) : null;
        // theme, language and motion redraw the whole page, so the slide has to continue on
        // the picker that takes this one's place
        var place = from ? $$('.ch-seg').indexOf(wrap) : -1;
        $$('button', wrap).forEach(function (x) { x.setAttribute('aria-selected', 'false'); });
        b.setAttribute('aria-selected', 'true');
        Chogan.feedback('select');
        onChange(o.value);
        // the new choice may itself be Animations: Off
        if (!from || ui.reduceMotion()) return;
        var now = wrap.isConnected === false ? $$('.ch-seg')[place] : wrap;
        if (now && $$('button', now).length === options.length) slidePill(now, from);
      });
      wrap.appendChild(b);
    });
    return wrap;
  };

  // Four on-screen arrows for games a mouse player would otherwise have to drag (#745 Doubles,
  // #854 Sliding Puzzle). labels: { up, down, left, right }; onDir gets 'up', 'down', 'left'
  // or 'right'. The CSS shows it only where a mouse is the main pointer.
  var PAD_ARROW = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V5M5.5 11.5L12 5l6.5 6.5"/></svg>';
  ui.arrowPad = function (labels, onDir) {
    var pad = el('div', { class: 'ch-pad' });
    ['up', 'left', 'right', 'down'].forEach(function (dir) {
      var b = el('button', { class: 'ch-pad__btn ch-pad__btn--' + dir, type: 'button', 'aria-label': labels[dir] });
      b.innerHTML = PAD_ARROW;
      b.addEventListener('click', function () { onDir(dir); });
      pad.appendChild(b);
    });
    return pad;
  };

  ui.help = function (title, rows, onClose) {
    var list = el('div', { class: 'ch-list' });
    rows.forEach(function (r) {
      list.appendChild(el('div', { class: 'ch-item' }, [
        el('div', { class: 'ch-item__label', text: r.what }),
        el('span', { class: 'ch-badge', text: r.key })
      ]));
    });
    return ui.modal({
      title: title,
      body: [list],
      actions: [{ label: Chogan.t('done'), kind: 'primary' }],
      onClose: onClose
    });
  };

  // آموزش دو سه صفحه‌ای بار اول. بعداً از دکمه‌ی راهنما در دسترس است.
  ui.tutorial = function (pages, onDone, onClose) {
    var i = 0;
    var art = el('div', { class: 'ch-tut__art' });
    var h = el('h2', { class: 'ch-center' });
    var p = el('p', { class: 'ch-dim ch-center' });
    var dots = el('div', { class: 'ch-tut__dots' });
    var nextBtn = null, leftBtn = null;   // بعد از ساخته شدن پنجره از دکمه‌های خودش گرفته می‌شود
    function done() { m.close(); if (onDone) onDone(); }
    // The cards only went forward, so a player who tapped Next too soon could not
    // read the last card again (#598): past the first card the left button goes
    // back, and a swipe turns the card either way.
    function go(d) {
      var k = i + d;
      if (k < 0) return;
      if (k >= pages.length) { done(); return; }
      i = k; render();
    }
    function render() {
      var pg = pages[i];
      art.innerHTML = pg.art || '';
      h.textContent = pg.title;
      p.textContent = pg.text;
      dots.innerHTML = '';
      for (var j = 0; j < pages.length; j++) {
        dots.appendChild(el('div', { class: 'ch-tut__dot' + (j === i ? ' ch-tut__dot--on' : '') }));
      }
      if (nextBtn) nextBtn.textContent = (i === pages.length - 1) ? Chogan.t('gotIt') : Chogan.t('next');
      if (leftBtn) leftBtn.textContent = i > 0 ? Chogan.t('back') : Chogan.t('skip');
    }
    var card = el('div', { class: 'ch-tut' }, [art, h, p, dots]);
    // a sideways swipe on the card: towards the start of the line goes on, as a
    // page turns, so in a right-to-left language a swipe to the right goes on
    var sw = null;
    card.addEventListener('pointerdown', function (e) { sw = { x: e.clientX, y: e.clientY }; });
    card.addEventListener('pointerup', function (e) {
      if (!sw) return;
      var dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      sw = null;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      var on = Chogan.isRtl() ? dx > 0 : dx < 0;
      if (on) { if (i < pages.length - 1) go(1); } else go(-1);
    });
    card.addEventListener('pointercancel', function () { sw = null; });
    var m = ui.modal({
      body: [card],
      actions: [
        { label: Chogan.t('skip'), keepOpen: true, onClick: function () { if (i > 0) go(-1); else done(); } },
        { label: Chogan.t('next'), kind: 'primary', keepOpen: true, onClick: function () { go(1); } }
      ],
      dismissable: false,
      // back skips the tips, as the Skip button on the first card does
      onBack: done,
      onClose: onClose
    });
    var btns = m.box.querySelectorAll('.ch-modal__actions .ch-btn');
    leftBtn = btns[0]; nextBtn = btns[1];
    render();
    return m;
  };

  // The zoom at which a layout of natural size w x h fills a room of roomW x roomH
  // without passing it, between lo and hi; 1 when nothing is known.
  ui.fitScale = function (w, h, roomW, roomH, lo, hi) {
    if (!(w > 0 && h > 0 && roomW > 0 && roomH > 0)) return 1;
    return Math.max(lo, Math.min(hi, roomW / w, roomH / h));
  };

  // Two-finger pinch, and Ctrl+wheel (a laptop trackpad's pinch), on node (#850). Game pages
  // set user-scalable=no, so the browser's own pinch never comes and a board that the game
  // could zoom had no gesture for it. One finger is left alone: taps and the board's own
  // scrolling. h.start(mid) when a pinch begins; h.move(scale, mid) with the scale since that
  // start and the fingers' midpoint in client coordinates; h.end() when a finger lifts.
  // Two fingers down are not yet a pinch: playing fast with both thumbs, the next thumb
  // lands before the last one lifts, and Minesweeper dropped both taps as a pinch (#950).
  // The pinch starts only once the fingers have moved PINCH_PX apart or together.
  ui.pinch = function (node, h) {
    var PINCH_PX = 16, d0 = 0, m0 = null, on = false;
    function mid(a, b) { return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; }
    function dist(a, b) { return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1; }
    node.addEventListener('touchstart', function (e) {
      if (m0 || e.touches.length < 2) return;
      d0 = dist(e.touches[0], e.touches[1]);
      m0 = mid(e.touches[0], e.touches[1]);
    }, { passive: true });
    node.addEventListener('touchmove', function (e) {
      if (!m0 || e.touches.length < 2) return;
      // two fingers would otherwise scroll the board as well as zoom it
      if (e.cancelable) e.preventDefault();
      var d = dist(e.touches[0], e.touches[1]);
      if (!on) {
        if (Math.abs(d - d0) < PINCH_PX) return;
        on = true;
        if (h.start) h.start(m0);
      }
      h.move(d / d0, mid(e.touches[0], e.touches[1]));
    }, { passive: false });
    function stop(e) {
      if (!m0 || e.touches.length >= 2) return;
      m0 = null;
      if (!on) return;
      on = false;
      if (h.end) h.end();
    }
    node.addEventListener('touchend', stop);
    node.addEventListener('touchcancel', stop);
    node.addEventListener('wheel', function (e) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      var m = { x: e.clientX, y: e.clientY };
      if (h.start) h.start(m);
      h.move(Math.exp(-e.deltaY * 0.0025), m);
      if (h.end) h.end();
    }, { passive: false });
  };

  // Scales a game laid out at fixed pixel sizes (pegs, cards) to fill the game area
  // (#359). Those layouts stopped at their phone size, so a tablet or a laptop
  // showed them in a third of the screen, and in phone landscape their bottom
  // rows were cut off. The node is measured at its natural size and zoomed up to
  // opt.max (2) or down to opt.min (0.7), whenever the game area changes size.
  // Returns a function to call after the layout itself changes size.
  ui.zoomFit = function (node, main, opt) {
    opt = opt || {};
    var lo = opt.min || 0.7, hi = opt.max || 2, busy = false;
    function run() {
      if (busy || !node.isConnected) return;
      busy = true;
      node.style.zoom = '';
      var cs = getComputedStyle(main);
      var roomW = main.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var roomH = main.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      var w0 = node.offsetWidth, h0 = node.offsetHeight;
      var k = ui.fitScale(w0, h0, roomW, roomH, lo, hi);
      // smaller than lo is too small to tap: if even that does not fit, the layout
      // keeps its size (or the width's) and the game area scrolls instead
      var tooTall = h0 * lo > roomH + 1;
      if (tooTall) k = Math.min(1, roomW / w0);
      if (Math.abs(k - 1) > 0.02) node.style.zoom = String(Math.round(k * 100) / 100);
      main.classList.toggle('ch-gamemain--scroll', tooTall);
      busy = false;
    }
    if (window.ResizeObserver) new ResizeObserver(function () { run(); }).observe(main);
    else window.addEventListener('resize', run);
    run();
    return run;
  };

  // Android WebViews older than Chrome 105 have no container queries (#610): every size
  // the layout gives in cq units is dropped there, so a board built of cells (Chess) had
  // no width and vanished, and the board-beside-the-rows layout never came. Without them
  // the same sizes are set here in pixels, from the boxes as they are measured.
  ui.hasContainerQueries = function () {
    return !!(window.CSS && CSS.supports && CSS.supports('width', '1cqw'));
  };
  // Most games write the board's shape as calc(w / h). parseFloat reads that as NaN, so the
  // fallback sized those boards as squares and they ran over the rows below them (#736)
  ui.fitRatio = function (v) {
    var s = String(v).trim(), m = /^calc\(\s*([\d.]+)\s*\/\s*([\d.]+)\s*\)$/.exec(s);
    return (m ? +m[1] / +m[2] : parseFloat(s)) || 1;
  };
  ui.fitFallback = function (main) {
    if (ui.hasContainerQueries() || !main) return null;
    document.documentElement.classList.add('ch-nocq');
    var busy = false, noAspect = !(window.CSS && CSS.supports && CSS.supports('aspect-ratio', '1'));
    function px(n) { return Math.max(0, Math.floor(n)) + 'px'; }
    function run() {
      if (busy || !main.isConnected) return;
      busy = true;
      var cs = getComputedStyle(main);
      var W = main.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var H = main.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      var wide = W >= H * 1.25;                              // the @container game (min-aspect-ratio: 5 / 4) of chogan.css
      main.classList.toggle('ch-wide', wide);
      // Backgammon and Chain turn their board at the @container game (min-aspect-ratio: 3 / 2);
      // borrowing ch-wide turned them at 5 / 4 on old WebViews only (#1648)
      main.classList.toggle('ch-wider', W >= H * 1.5);
      // Shelem and Hokm turn only on a short wide area, (max-height: 520px), so a laptop
      // window keeps the stacked table (#1657)
      main.classList.toggle('ch-short', H <= 520);
      Array.prototype.forEach.call(main.querySelectorAll('.ch-fit'), function (fit) {
        var ar = ui.fitRatio(getComputedStyle(fit).getPropertyValue('--fit-ar'));
        var split = fit.parentNode && fit.parentNode.classList.contains('ch-split') ? fit.parentNode : null;
        var side = split && split.querySelector(':scope > .ch-side');
        if (split && wide) {
          var gap = parseFloat(getComputedStyle(split).columnGap) || 12;
          var sideW = Math.max(240, Math.min(380, W * 0.28));
          if (side) side.style.width = px(sideW);
          fit.style.maxHeight = 'none';
          fit.style.width = px(Math.min(H * ar, W - sideW - gap));
        } else {
          if (side) side.style.width = '';
          fit.style.width = '';
          fit.style.maxHeight = px(fit.clientWidth / ar);
        }
        var kid = fit.firstElementChild;
        if (kid) kid.style.width = px(Math.min(fit.clientWidth, fit.clientHeight * ar));
        // Boards that get their height from aspect-ratio (Chess, Sudoku) were 0px tall on
        // WebViews older than Chrome 88, which drop it (#790)
        if (kid && noAspect) kid.style.height = px(Math.min(fit.clientWidth, fit.clientHeight * ar) / ar);
      });
      busy = false;
    }
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { run(); });
      ro.observe(main);
      Array.prototype.forEach.call(main.querySelectorAll('.ch-fit'), function (f) { ro.observe(f); });
    } else window.addEventListener('resize', run);
    // a game that changes a board's --fit-ar asks for this: no size changes, so nothing fires (#1612)
    main.addEventListener('ch-refit', run);
    run();
    return run;
  };

  // WebViews older than Chrome 88 drop aspect-ratio (#1303). On an Android 8 phone every
  // menu icon had no height (names only), every card was a 2px line, and boards that take
  // their height from it (Lights Off, Sums, Doubles, Number Drop…) were a flat strip.
  // Seventy-odd rules in the core and the game pages use it, so instead of a pixel twin
  // for each, the rules are read here from the raw CSS (the browser's own stylesheet
  // objects no longer hold the dropped declaration) and the missing side is set in pixels.
  // The card games size their cards with a --cw written in cq units, which the same
  // WebViews (and every one before Chrome 105) drop, so the card had no width either: those
  // custom properties are worked out here in pixels from the game area's size.
  // Browsers that know aspect-ratio and container queries never run any of this.
  ui.hasAspectRatio = function () {
    return !!(window.CSS && CSS.supports && CSS.supports('aspect-ratio', '1'));
  };
  // Every rule with aspect-ratio in a stylesheet's text: its selector, its value, the @media
  // conditions around it, and which side it is worked out from. 'h' means the rule gives a
  // height but no width, so the width follows; a rule that gives both has nothing to fix.
  // @container blocks are skipped: the same WebViews drop them whole. @supports is asked of
  // the browser (supports(cond)), so a rule only for aspect-ratio browsers stays out.
  var CQ_UNIT = /\d(?:cq(?:w|h|i|b|min|max))\b/;
  // cq: an optional array that also gets the custom properties written in cq units, as
  // { sel, vars: { '--cw': 'clamp(…)' }, media }: card widths such as --cw (#1303)
  // fill: an optional array of rules that pin all four insets, as { sel, media, width, height }.
  // Such an element takes its size from the insets, not from the ratio: Peak's seat cards
  // collapsed to 2x3px, worked out from the width they had before stretching.
  // gaps: an optional array of rules that give a gap, as { sel, media }, for flex gap (#1313)
  ui.aspectRules = function (css, supports, cq, fill, gaps) {
    var out = [];
    function walk(t, media) {
      var i = 0;
      for (;;) {
        var open = t.indexOf('{', i);
        if (open < 0) return;
        var head = t.slice(i, open), semi = head.lastIndexOf(';');
        var sel = (semi >= 0 ? head.slice(semi + 1) : head).trim();
        var depth = 1, j = open + 1;
        while (j < t.length && depth) { var c = t.charAt(j); if (c === '{') depth++; else if (c === '}') depth--; j++; }
        var body = t.slice(open + 1, j - 1);
        i = j;
        if (sel.charAt(0) === '@') {
          var at = /^@(media|supports)\s+([\s\S]*)$/i.exec(sel);
          if (at && at[1].toLowerCase() === 'media') walk(body, media.concat([at[2].trim()]));
          else if (at && (!supports || supports(at[2].trim()))) walk(body, media);
          continue;
        }
        var d = {};
        body.split(';').forEach(function (s) {
          var k = s.indexOf(':');
          if (k > 0) d[s.slice(0, k).trim().toLowerCase()] = s.slice(k + 1).replace(/!important/i, '').trim();
        });
        if (cq && sel) {
          var vars = null;
          for (var name in d) if (name.indexOf('--') === 0 && CQ_UNIT.test(d[name])) (vars = vars || {})[name] = d[name];
          if (vars) cq.push({ sel: sel, vars: vars, media: media });
        }
        if (fill && sel && ['top', 'right', 'bottom', 'left'].every(function (k) { return d[k] && d[k] !== 'auto'; })) {
          // width only where the rule says auto: elsewhere the card's own --pw width stands
          var side = function (a, b) { return 'calc(100% - (' + d[a] + ') - (' + d[b] + '))'; };
          fill.push({ sel: sel, media: media, width: d.width === 'auto' ? side('left', 'right') : '', height: side('top', 'bottom') });
        }
        if (gaps && sel && ['gap', 'row-gap', 'column-gap'].some(function (k) { return d[k] && !/^(0(px)?|normal)(\s+(0(px)?|normal))?$/.test(d[k]); })) {
          gaps.push({ sel: sel, media: media });
        }
        var ar = (d['aspect-ratio'] || '').replace(/\bauto\b/, '').trim();
        if (!ar || !sel) continue;
        var hasW = !!d.width && d.width !== 'auto', hasH = !!d.height && d.height !== 'auto';
        if (hasW && hasH) continue;
        out.push({ sel: sel, ar: ar, media: media, from: hasH ? 'h' : 'w' });
      }
    }
    walk(String(css).replace(/\/\*[\s\S]*?\*\//g, ''), []);
    return out;
  };
  // A cq length turned into px for a container of content size w × h, so the rest of the
  // expression (clamp, min, calc) is left for the browser, which knows those since Chrome 79
  ui.cqPx = function (expr, w, h) {
    return String(expr).replace(/(-?(?:\d+\.?\d*|\.\d+))cq(w|h|i|b|min|max)\b/g, function (_, n, u) {
      var base = u === 'w' || u === 'i' ? w : u === 'h' || u === 'b' ? h : u === 'min' ? Math.min(w, h) : Math.max(w, h);
      return (Math.round(n * base) / 100) + 'px';
    });
  };
  // WebViews older than Chrome 79 know calc() but not clamp(), min() or max() (#1358). The
  // card games write their card width as clamp(…, min(…cqw, …cqh), …); cqPx turned the cq
  // parts into px, but the clamp() left in --cw made it invalid where it was used, so every
  // card fell back to auto width there: tiny slivers or full-width cards on an Android 8
  // phone, while FreeCell, Klondike and Spider, which set --cw in px from script, played.
  ui.hasCssMath = function () {
    try { return CSS.supports('width', 'min(1px, 2px)'); } catch (e) { return false; }
  };
  // The px value of a clamp/min/max/calc expression over px, vw, vh and plain numbers, with
  // var(--x) read by get(name). Returns NaN for anything else (%, em, a missing var), so the
  // caller keeps the text it had. A small parser, not eval: the text comes from the styles.
  ui.mathPx = function (expr, get, vw, vh) {
    var s = String(expr).replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*))?\)/g, function (_, name, fb) {
      var v = get ? String(get(name) || '').trim() : '';
      return '(' + (v || (fb || '').trim() || 'x') + ')';
    });
    var i = 0, bad = false;
    function ws() { while (s.charAt(i) === ' ' || s.charAt(i) === '\n' || s.charAt(i) === '\t') i++; }
    function eat(c) { ws(); if (s.charAt(i) === c) { i++; return true; } return false; }
    function args() {
      var out = [sum()];
      while (eat(',')) out.push(sum());
      if (!eat(')')) bad = true;
      return out;
    }
    function atom() {
      ws();
      if (eat('-')) return -atom();
      if (eat('+')) return atom();
      if (eat('(')) { var v = sum(); if (!eat(')')) bad = true; return v; }
      var fn = /^(calc|clamp|min|max)\(/.exec(s.slice(i));
      if (fn) {
        i += fn[0].length;
        var a = args();
        if (fn[1] === 'calc') return a.length === 1 ? a[0] : NaN;
        if (fn[1] === 'clamp') return a.length === 3 ? Math.max(a[0], Math.min(a[1], a[2])) : NaN;
        return Math[fn[1]].apply(Math, a);
      }
      var m = /^(\d+\.?\d*|\.\d+)(px|vw|vh)?/.exec(s.slice(i));
      if (!m || /^[a-z%]/i.test(s.charAt(i + m[0].length))) { bad = true; return NaN; }
      i += m[0].length;
      return +m[1] * (m[2] === 'vw' ? (vw || 0) / 100 : m[2] === 'vh' ? (vh || 0) / 100 : 1);
    }
    function product() {
      var v = atom();
      for (;;) {
        if (eat('*')) v *= atom();
        else if (eat('/')) v /= atom();
        else return v;
      }
    }
    function sum() {
      var v = product();
      for (;;) {
        ws();
        // a sign after a space is an operator; "-4px" right after "(" or "," is a number
        if (eat('+')) v += product();
        else if (eat('-')) v -= product();
        else return v;
      }
    }
    var v = sum();
    ws();
    return bad || i !== s.length || !isFinite(v) ? NaN : v;
  };
  // "5 / 7", "0.7", "calc(9 / 10)", with var(--x) read from the element by get(name)
  ui.aspectValue = function (v, get) {
    var s = String(v).replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)/g, function (_, name, fb) {
      return (get && String(get(name) || '').trim()) || (fb || '').trim();
    }).trim();
    var m = /^(?:calc\(\s*)?([\d.]+)\s*\/\s*([\d.]+)\s*\)?$/.exec(s);
    var r = m ? +m[1] / +m[2] : parseFloat(s);
    return r > 0 && isFinite(r) ? r : 0;
  };
  // The missing side for one measured box, in the units of the box's own box-sizing (#1303).
  // m: { w, h } border box, pad and bord as { x, y } sums, border (box-sizing is
  // border-box), maxH in px or Infinity. Returns the inline { width?, height? } in px.
  ui.aspectBox = function (from, ar, m) {
    function r(n) { return Math.max(0, Math.round(n * 100) / 100); }
    // the ratio is of the box box-sizing names, and so are the width and height written back
    if (from === 'h') return { width: r((m.border ? m.h : m.h - m.pad.y - m.bord.y) * ar) };
    var h = (m.border ? m.w : m.w - m.pad.x - m.bord.x) / ar;
    // a max-height binds the width too, as aspect-ratio does where it is known
    if (h > m.maxH) return { height: r(m.maxH), width: r(m.maxH * ar) };
    return { height: r(h) };
  };
  // A style attribute without what cannot change a box's size. A card drag writes transform
  // on every move, and a full pass per move halved the frame rate on a slow phone (#1303).
  ui.layoutStyle = function (css) {
    return String(css || '').split(';').map(function (d) { return d.trim(); }).filter(function (d) {
      return d && !/^(transform|transition|opacity|z-index|will-change)[\w-]*\s*:/i.test(d);
    }).join(';');
  };
  // classList.add of a class already there still records a change, as Spider's drag does
  // on every move, so a class is compared with what it was too.
  ui.aspectDirty = function (records) {
    return Array.prototype.some.call(records, function (m) {
      if (m.type !== 'attributes') return true;
      var now = m.target.getAttribute(m.attributeName);
      if (m.attributeName !== 'style') return m.oldValue !== now;
      return ui.layoutStyle(m.oldValue) !== ui.layoutStyle(now);
    });
  };
  // WebViews older than Chrome 84 read gap on a flex box but leave no room (#1313): rows of
  // buttons, chips and labels touched, and the menu's filter rows ran together. Over six
  // hundred rules use it, so as with aspect-ratio the boxes are found from the raw CSS and
  // the gap is given to the items as a margin. Every engine with aspect-ratio has flex gap
  // too (Chrome 88, Firefox 89, Safari 15), so only those without it measure anything.
  ui.hasFlexGap = function () {
    if (ui.hasAspectRatio()) return true;
    // a page that cannot measure gets no margins: adding them where gap works would double it
    try {
      var d = document.createElement('div');
      d.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
      d.appendChild(document.createElement('div'));
      d.appendChild(document.createElement('div'));
      (document.body || document.documentElement).appendChild(d);
      var has = d.scrollHeight === 1;
      d.parentNode.removeChild(d);
      return has;
    } catch (e) { return true; }
  };
  // Which margins stand in for a flex box's gap. box: its computed display, flexDirection,
  // flexWrap, direction, columnGap and rowGap. Returns null for a box that needs nothing,
  // else { main, gap } for the space between items on a line and, on a wrapping row,
  // { cross, crossGap } for the space between lines.
  ui.gapPlan = function (box) {
    if (!/flex$/.test(box.display)) return null;                // a grid has its gap since Chrome 66
    function len(v) { return /px$/.test(v) ? parseFloat(v) || 0 : 0; }
    var col = box.flexDirection.indexOf('column') === 0, rev = /reverse$/.test(box.flexDirection);
    var rtl = box.direction === 'rtl', cg = len(box.columnGap), rg = len(box.rowGap);
    var plan = {
      main: col ? (rev ? 'marginBottom' : 'marginTop') : (rev !== rtl ? 'marginRight' : 'marginLeft'),
      gap: col ? rg : cg,
      cross: !col && box.flexWrap === 'wrap' ? 'marginTop' : null,
      crossGap: col ? 0 : rg
    };
    return plan.gap || (plan.cross && plan.crossGap) ? plan : null;
  };
  ui.aspectFallback = function () {
    var noAr = !ui.hasAspectRatio(), noCq = !ui.hasContainerQueries();
    if (!(noAr || noCq) || ui.aspectFallback.on) return;
    ui.aspectFallback.on = true;
    var noGap = noAr && !ui.hasFlexGap(), gapRules = [], gapDone = [];
    var rules = [], cqRules = [], fillRules = [], queued = false, mo = null, texts = [];
    var supports = function (c) { try { return CSS.supports(c); } catch (e) { return false; } };
    function readStyles() {
      var all = [], cq = [], fill = [], gap = noGap ? [] : null;
      texts.concat(Array.prototype.map.call(document.querySelectorAll('style'), function (s) { return s.textContent; }))
        .forEach(function (t) { all = all.concat(ui.aspectRules(t, supports, cq, fill, gap)); });
      fillRules = fill;
      gapRules = gap || [];
      rules = noAr ? all : [];
      cqRules = noCq ? cq : [];
    }
    function matches(r) {
      for (var i = 0; i < r.media.length; i++) if (!window.matchMedia(r.media[i]).matches) return false;
      return true;
    }
    function select(sel) {
      try { return document.querySelectorAll(sel); } catch (e) { return []; }   // a selector this engine cannot parse
    }
    // cq units resolve against the nearest size container: the board slot or the game area
    var cqDone = [], noMath = !ui.hasCssMath(), cqSig = '', cqMoved = false;
    function cqVars() {
      var seen = [], stamp = {}, written = {};
      cqRules.forEach(function (r) {
        if (!matches(r)) return;
        Array.prototype.forEach.call(select(r.sel), function (el) {
          var box = el.parentNode && el.parentNode.closest ? el.parentNode.closest('.ch-fit, .ch-gamemain') : null;
          var w = window.innerWidth, h = window.innerHeight;
          if (box) {
            var bs = getComputedStyle(box);
            w = box.clientWidth - parseFloat(bs.paddingLeft) - parseFloat(bs.paddingRight);
            h = box.clientHeight - parseFloat(bs.paddingTop) - parseFloat(bs.paddingBottom);
          }
          var mine = el.__chCq || (el.__chCq = {});
          for (var name in r.vars) {
            var cur = el.style.getPropertyValue(name);
            if (cur && cur !== mine[name]) continue;        // a value the game set itself wins
            var v = ui.cqPx(r.vars[name], w, h);
            if (noMath) {
              // a later var such as --kw: min(var(--cw) * .62, ...) reads the --cw just written
              var px = ui.mathPx(v, function (n) {
                return el.style.getPropertyValue(n) || getComputedStyle(el).getPropertyValue(n);
              }, window.innerWidth, window.innerHeight);
              if (px === px) v = (Math.round(px * 100) / 100) + 'px';
            }
            if (cur !== v) el.style.setProperty(name, v);
            mine[name] = v;
            written[r.sel + ' ' + name + ' ' + v] = 1;
            (el.__chCqRun = el.__chCqRun || {})[name] = stamp;
          }
          if (seen.indexOf(el) < 0) seen.push(el);
        });
      });
      // a value whose rule no longer applies (a @media after turning the phone) is taken back
      cqDone.forEach(function (el) {
        for (var name in el.__chCq) {
          if (el.__chCqRun[name] === stamp || !el.__chCq[name]) continue;
          if (el.style.getPropertyValue(name) === el.__chCq[name]) el.style.removeProperty(name);
          el.__chCq[name] = '';
        }
      });
      cqDone = seen;
      // by rule and value, not by element: cards a game builds again must not count as new
      var sig = Object.keys(written).sort().join(';');
      cqMoved = sig !== cqSig;
      cqSig = sig;
    }
    // The flex boxes with a gap: the rules found above, and the boxes a page builds with an
    // inline gap (el(…, { style: { gap: … } })). What the last pass wrote is taken back first,
    // so every box is measured as its CSS lays it out.
    function flexGaps() {
      gapDone.forEach(function (k) {
        for (var p in k.__chGap) if (k.style[p] === k.__chGap[p]) k.style[p] = '';
        k.__chGap = null;
      });
      gapDone = [];
      if (!noGap) return;
      var boxes = [];
      function add(el) { if (el.__chGapRun !== run.n) { el.__chGapRun = run.n; boxes.push(el); } }
      gapRules.forEach(function (r) { if (matches(r)) Array.prototype.forEach.call(select(r.sel), add); });
      Array.prototype.forEach.call(select('[style*="gap"]'), add);
      function put(k, p, v) {
        k.style[p] = v + 'px';
        if (!k.__chGap) { k.__chGap = {}; gapDone.push(k); }
        k.__chGap[p] = k.style[p];
      }
      // read everything first, then write, so the page is laid out twice and not per box
      var jobs = [];
      boxes.forEach(function (el) {
        var plan = ui.gapPlan(getComputedStyle(el));
        if (!plan) return;
        var kids = Array.prototype.filter.call(el.children, function (k) {
          var ks = getComputedStyle(k);
          return ks.display !== 'none' && !/^(absolute|fixed)$/.test(ks.position);
        }).map(function (k) {
          var ks = getComputedStyle(k);
          // an item that already has a margin on that side keeps it: it is spaced on purpose
          return { el: k, main: parseFloat(ks[plan.main]) === 0, cross: plan.cross ? parseFloat(ks[plan.cross]) === 0 : false };
        });
        if (kids.length > 1) jobs.push({ plan: plan, kids: kids });
      });
      jobs.forEach(function (j) {
        if (j.plan.gap) j.kids.forEach(function (k, i) { if (i && k.main) put(k.el, j.plan.main, j.plan.gap); });
      });
      // a wrapping row: the first item of each later line starts the line, and the gap goes above it
      jobs.forEach(function (j) {
        if (!j.plan.cross) return;
        var tops = j.kids.map(function (k) { return k.el.offsetTop; });
        j.kids.forEach(function (k, i) {
          if (!i || tops[i] <= tops[i - 1] + 1) return;
          if (k.el.__chGap && k.el.__chGap[j.plan.main] && k.el.style[j.plan.main] === k.el.__chGap[j.plan.main]) {
            k.el.style[j.plan.main] = '';
            delete k.el.__chGap[j.plan.main];
          }
          if (k.cross && j.plan.crossGap) put(k.el, j.plan.cross, j.plan.crossGap);
        });
      });
    }
    function px(n) { return n + 'px'; }
    function maxHeight(el, cs) {
      var v = cs.maxHeight;
      if (!v || v === 'none') return Infinity;
      if (/px$/.test(v)) return parseFloat(v);
      var p = /%$/.test(v) && el.parentNode && el.parentNode.nodeType === 1 ? el.parentNode : null;
      if (!p) return Infinity;
      var ps = getComputedStyle(p);
      return (p.clientHeight - parseFloat(ps.paddingTop) - parseFloat(ps.paddingBottom)) * parseFloat(v) / 100 || Infinity;
    }
    function fix(el, rule) {
      var s = el.style, mine = el.__chAr || (el.__chAr = {});
      var side = rule.from === 'h' ? 'width' : 'height', other = rule.from === 'h' ? 'height' : 'width';
      // an inline size the game set itself wins, as it would over the stylesheet
      if (s[side] && s[side] !== mine[side]) return;
      if (mine[other] && s[other] === mine[other]) { s[other] = ''; mine[other] = ''; }
      var cs = getComputedStyle(el);
      if (cs.display === 'none') return;
      var ar = ui.aspectValue(rule.ar, function (n) { return cs.getPropertyValue(n); });
      if (!ar) return;
      var b = el.getBoundingClientRect();
      // offsetWidth ignores transforms (a card mid-flight); an svg has none, so its box is used
      var w = el.offsetWidth != null ? el.offsetWidth : b.width, h = el.offsetHeight != null ? el.offsetHeight : b.height;
      var out = ui.aspectBox(rule.from, ar, {
        w: w, h: h, border: cs.boxSizing === 'border-box',
        pad: { x: parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight), y: parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) },
        bord: { x: parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth), y: parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth) },
        maxH: rule.from === 'h' ? Infinity : maxHeight(el, cs)
      });
      ['width', 'height'].forEach(function (k) {
        if (out[k] == null) return;
        var v = px(out[k]);
        if (s[k] !== v) s[k] = v;
        mine[k] = v;
      });
    }
    function run() {
      queued = false;
      var list = [];
      // the card width first: the aspect-ratio pass below measures boxes sized by it
      cqVars();
      // then the gaps, which narrow the boxes on their line
      flexGaps();
      rules.forEach(function (r) {
        if (!matches(r)) return;
        var els = select(r.sel);
        for (var k = 0; k < els.length; k++) {
          var el = els[k];
          // the later rule wins, as in the cascade
          if (el.__chArRun === run.n) list[el.__chArAt].rule = r;
          else { el.__chArRun = run.n; el.__chArAt = list.length; list.push({ el: el, rule: r }); }
        }
      });
      fillRules.forEach(function (r) {
        if (!matches(r)) return;
        Array.prototype.forEach.call(select(r.sel), function (el) { el.__chFillRun = run.n; el.__chFill = r; });
      });
      list = list.filter(function (x) {
        if (x.el.__chFillRun !== run.n || !/^(absolute|fixed)$/.test(getComputedStyle(x.el).position)) return true;
        // said in CSS, so it follows the parent; a <button> does not stretch by itself
        var mine = x.el.__chAr || (x.el.__chAr = {});
        ['width', 'height'].forEach(function (k) {
          var s = x.el.style, v = x.el.__chFill[k];
          if (s[k] && s[k] !== mine[k]) return;
          if (s[k] !== v) s[k] = v;
          mine[k] = s[k];                      // as the engine serialises calc()
        });
        return false;
      });
      run.n++;
      // outer boxes first: an inner box (Trio's symbol) can take its size from an outer one
      list.sort(function (a, b) { return a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1; });
      list.forEach(function (x) { fix(x.el, x.rule); });
      if (mo) mo.takeRecords();                          // our own writes need no second pass
      // Card games lay their hand out from a measured card: while loading, and in their own
      // resize handler, both before this pass. Nain Jaune's hand stayed 2px wide until
      // something else happened to render it again (#1360), so they are told to do it now.
      // The pass this queues finds the same values, so it sends nothing more.
      if (cqMoved) {
        cqMoved = false;
        try { window.dispatchEvent(new Event('resize')); } catch (e) { /* the next real resize does it */ }
      }
    }
    run.n = 1;
    function later() {
      if (queued) return;
      queued = true;
      (window.requestAnimationFrame || setTimeout)(run);
    }
    ui.aspectFallback.run = run;
    readStyles();
    if (window.MutationObserver) {
      mo = new MutationObserver(function (records) { if (ui.aspectDirty(records)) later(); });
      mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'style'] });
    }
    window.addEventListener('resize', later);
    window.addEventListener('orientationchange', later);
    document.addEventListener('DOMContentLoaded', function () { readStyles(); later(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(later);
    // The core's own sheet is a <link>; its text is fetched once (the service worker has it offline)
    Array.prototype.forEach.call(document.querySelectorAll('link[rel="stylesheet"]'), function (l) {
      if (!/chogan\.css(\?|$)/.test(l.href) || !window.fetch) return;
      fetch(l.href).then(function (r) { return r.text(); }).then(function (t) {
        texts.push(t);
        readStyles();
        later();
      }).catch(function () { /* offline without a cache: the page keeps what it has */ });
    });
    later();
  };
  ui.aspectFallback();

  Chogan.ui = ui;

  /* ================================================ ناوبری و چرخه‌ی عمر */

  var NAV_KEY = 'chogan.nav';
  var SHORTCUT_KEY = 'chogan.shortcut';
  function ss(key, val) {
    try {
      if (val === undefined) return global.sessionStorage.getItem(key);
      global.sessionStorage.setItem(key, val);
      return val;
    } catch (e) { return null; }
  }

  // منو قبل از رفتن به بازی این را می‌گذارد تا بازگشت بداند تاریخچه دارد.
  // A game opened from the menu afterwards is part of the app again, not a shortcut (#214)
  Chogan.markNav = function () { ss(NAV_KEY, 'menu'); ss(SHORTCUT_KEY, ''); };

  Chogan.back = function () {
    audioApi.stopMusic(0.2);
    var fromMenu = ss(NAV_KEY) === 'menu';
    if (fromMenu && global.history.length > 1) global.history.back();
    else global.location.href = '../../index.html';
  };

  var pauseHooks = [];
  var resumeHooks = [];
  Chogan.onPause = function (fn) { pauseHooks.push(fn); };
  Chogan.onResume = function (fn) { resumeHooks.push(fn); };

  // #1378: 37 games timed a game with Date.now() and had no pause hook, so their clock ran on
  // while the rules were open or the app was in the background. Chogan.now() stands still
  // between a pause and its resume; a game measures play time with it instead.
  var pausedSince = 0, pausedTotal = 0;
  Chogan.now = function () { return (pausedSince || Date.now()) - pausedTotal; };
  function clockStop() { if (!pausedSince) pausedSince = Date.now(); }
  function clockGo() { if (pausedSince) { pausedTotal += Date.now() - pausedSince; pausedSince = 0; } }

  // a page whose data was replaced by an import must not autosave its old game over it
  // one resume for each pause: a return can be reported twice (visibility and pageshow), and
  // running a hook again would schedule a game's next move twice
  var resumeDone = false;
  function firePause() { resumeDone = false; clockStop(); if (restoredElsewhere()) return; for (var i = 0; i < pauseHooks.length; i++) { try { pauseHooks[i](); } catch (e) { /* یکی خراب بود بقیه بمانند */ } } }
  function fireResume() { if (resumeDone) return; resumeDone = true; clockGo(); for (var i = 0; i < resumeHooks.length; i++) { try { resumeHooks[i](); } catch (e) { /* همان */ } } }

  // The game clock kept running while the player read the rules (#1366). Help and tips now stop
  // the game the way the background does; coming back from the background with them still open
  // does not start it again.
  var reading = 0;
  function readingOpen() { reading++; if (reading === 1) firePause(); }
  function readingClosed() { if (reading > 0 && --reading === 0 && !document.hidden) fireResume(); }
  // #1366: every game opens its own help with ui.modal from the «?» button, not through
  // ctx.showHelp, so the window that button opens is marked here and ui.modal counts it.
  var readingNext = false;
  function asReading(fn) {
    return function () { readingNext = true; try { return fn.apply(this, arguments); } finally { readingNext = false; } };
  }
  Chogan.reading = function () { return reading > 0; };

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { firePause(); audioApi.stopMusic(0.25); }
    else if (stale()) global.location.reload();
    else { if (!reading) fireResume(); if (state.settings.music && audioReady && music.moodName) audioApi.music(music.moodName); }
  });
  global.addEventListener('pagehide', firePause);
  global.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    // back from the cache after an import elsewhere: its scripts hold the old profile
    // or after a switch to another player (#2079)
    if (stale()) { global.location.reload(); return; }
    Chogan.reloadState();
    Chogan.keepAwake.refresh();
    // pagehide ran the pause hooks; not every browser sends a visible visibilitychange after a
    // restore from the cache, so resume here, or the clock (#1378) and every game stopped by its
    // pause hook would stay stopped (#1382).
    if (!document.hidden && !reading) fireResume();
    if (Chogan.onRestore) Chogan.onRestore();
  });

  /* ==================================================== پوسته‌ی بازی */

  Chogan.game = function (cfg) {
    originGame = cfg.id;
    var store = Chogan.storage(cfg.id);
    // before anything below or in the game writes a key for it (#1248)
    var newcomer = Chogan.startNewcomer(cfg.id);
    Chogan.recent.touch(cfg.id);
    Chogan.keepAwake.hold();
    if (cfg.strings) Chogan.strings(cfg.strings);
    shareName = cfg.name || null;
    // a card game opts in, so its flights follow the card speed setting (#425)
    if (cfg.cardSpeed) Chogan.cards.paced = true;

    // عنوان تب هم اسم بازی و اسم اپ را نشان می‌دهد؛ در HTML فارسی نوشته شده
    // و باید با زبان عوض شود. applyLang بعد از هر تغییر زبان صدایش می‌زند.
    Chogan.pageTitle = function () {
      var n = (cfg.name && (cfg.name[state.settings.lang] || cfg.name.en || cfg.name.fa)) || '';
      return n ? (n + ' — ' + Chogan.t('appName')) : Chogan.t('appName');
    };
    Chogan.applyLang();

    // چالش روزانه و بازی عادی دو نشست جدا هستند و نباید روی هم بنویسند.
    // قبلاً هر دو کلید 'session' را می‌گرفتند، پس باز کردن روزانه بازی
    // نیمه‌کاره را پاک می‌کرد و خود روزانه هم هیچ‌وقت ادامه نمی‌شد.
    var slot = (function () {
      try {
        var d = new URLSearchParams(location.search).get('daily');
        return d ? ('session.daily.' + d) : 'session';
      } catch (e) { return 'session'; }
    })();

    // Opened from a home-screen shortcut, the game stands alone like its own app:
    // the reporter pinned single games and the back button pulled them into the
    // whole menu (#214). The flag lives for the tab, so a reload keeps it; the
    // system back button still closes the game.
    var standalone = (function () {
      try { if (new URLSearchParams(location.search).get('from') === 'shortcut') ss(SHORTCUT_KEY, cfg.id); } catch (e) { /* no URL API: never standalone */ }
      return ss(SHORTCUT_KEY) === cfg.id;
    })();

    var title = el('div', { class: 'ch-gamebar__title ch-grow', text: cfg.name[state.settings.lang] || cfg.name.en || cfg.name.fa });
    // بازگشت در راست‌چین رو به راست است، مثل پیکان‌های منو (#107)
    var backBtn = el('button', { class: 'ch-iconbtn ch-iconbtn--plain', type: 'button', 'aria-label': Chogan.t('back') }, [Chogan.icon(Chogan.isRtl() ? 'forward' : 'back', 22)]);
    backBtn.addEventListener('click', function () { Chogan.feedback('tap'); ctx.save(); Chogan.back(); });
    // #1596: Back on the bar presses this button; a shortcut's game has none
    if (!standalone) gameBack = backBtn;
    // Keyboard players had no way back to the menu but Tab to this button (#206).
    // Escape and Backspace also undo a selection or erase a cell in some games,
    // so the check waits until every game listener has run and leaves the key
    // alone if one of them consumed it. An open dialog takes Escape for itself.
    global.addEventListener('keydown', function (e) {
      if (standalone) return;
      if (e.key !== 'Escape' && e.key !== 'Backspace') return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat) return;
      var tg = e.target, tag = tg && tg.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (tg && tg.isContentEditable)) return;
      if (document.querySelector('.ch-scrim')) { ui.backAgain(false); return; }
      setTimeout(function () {
        // a press the game kept opened a dialog (a pause window): that dialog's Escape is next
        if (document.querySelector('.ch-scrim')) { ui.backAgain(false); return; }
        // #1596: a Back the game had nothing to close for goes to the bar first (ui.backToBar)
        if (ui.backToBar(e.defaultPrevented, Date.now())) return;
        if (ui.backAgain(e.defaultPrevented, Date.now())) backBtn.click();
      }, 0);
    });

    // #1592: an arrow no game listener used moves the focus over the game's controls, as in
    // the menu; a game with its own cursor (Chess, Sudoku) keeps its arrows. A text field or a
    // slider keeps them too, and so does a button the mouse focused (the page scrolls, as before).
    // Minesweeper, Flood and the other grids walk the real focus over their cells and stop at the
    // edge, so the bar was out of reach there: once a game has moved the focus itself, an arrow
    // it took without moving it is the edge, and the core carries on from there.
    // The focus is read before any game listener runs: a game that listens before this one
    // would already have moved it.
    var walks = false, arrowFrom = null;
    global.addEventListener('keydown', function () { arrowFrom = document.activeElement; }, true);
    global.addEventListener('keydown', function (e) {
      if (!/^Arrow(Left|Right|Up|Down)$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('.ch-scrim')) return;
      var cur = arrowFrom;
      if (cur && (cur.isContentEditable || /^(TEXTAREA|SELECT)$/.test(cur.tagName) ||
        (cur.tagName === 'INPUT' && !/^(button|submit|reset|checkbox|radio|color|image)$/.test(cur.type)))) return;
      var roots = kbRoots();
      var inside = !!cur && Array.prototype.some.call(roots, function (r) { return r.contains(cur); });
      if (inside && !focusVisible(cur)) return;
      setTimeout(function () {
        if (document.querySelector('.ch-scrim')) return;
        var now = document.activeElement;
        if (e.defaultPrevented) {
          if (now !== cur) { if (now && Array.prototype.some.call(roots, function (r) { return r.contains(now); })) { walks = true; walked.add(now); } return; }
          if (!walks || !inside) return;
        }
        var to = ui.gameStep(roots, inside ? cur : null, e.key);
        if (to && to !== document.activeElement) kbFocus(to);
      }, 0);
    });

    var bar = el('header', { class: 'ch-gamebar' }, standalone ? [title] : [backBtn, title]);
    // در نوار بازی هم هست چون ناوبری بین منو و بازی تمام‌صفحه را می‌بندد
    var fsBtn = Chogan.fullscreen.button('ch-iconbtn--plain');
    var main = el('main', { class: 'ch-gamemain' + (cfg.scroll ? ' ch-gamemain--scroll' : '') });
    var root = el('div', { class: 'ch-gameroot' + (cfg.rail ? ' ch-gameroot--rail' : '') }, [bar, main]);

    var stats = {};
    var saveFn = null;
    var lastFinish = null, resultBtn = null, reopenResult = null, afterBar = null, waiting = null;

    var ctx = {
      id: cfg.id,
      store: store,
      newcomer: newcomer,
      // The opponent level a game starts on when nothing is saved (#1248): Easy for a
      // first-time player, the game's old default for everyone else. A saved choice and the
      // daily challenge never come here. Levels named by number pass their easy value.
      firstLevel: function (old, easy) { return newcomer ? (arguments.length > 1 ? easy : 'easy') : old; },
      root: root,
      bar: bar,
      main: main,
      t: Chogan.t,
      num: Chogan.num,

      mount: function () {
        // آخر از همه اضافه می‌شود تا بعد از دکمه‌های خود بازی بنشیند
        // #1821: this game's awards, one tap from the game bar. The window pauses the game like
        // help does; the texts come with lib/awards.js, so the list waits for them.
        var mine = Chogan.achievements.all.filter(function (d) { return Chogan.achievements.game(d.id) === cfg.id; });
        if (mine.length) {
          var awBtn = el('button', { class: 'ch-iconbtn ch-iconbtn--plain', type: 'button', 'data-awards': '',
            'aria-label': Chogan.t('achievements') }, [Chogan.icon('trophy', 22)]);
          awBtn.addEventListener('click', asReading(function () {
            Chogan.feedback('tap');
            Chogan.achievements.ready(function () {
              var got = mine.filter(function (d) { return Chogan.achievements.has(d.id); }).length;
              var rows = mine.map(function (d) {
                var un = Chogan.achievements.has(d.id), tx = Chogan.achText(d);
                return el('div', { class: 'ch-ach' + (un ? '' : ' ch-ach--locked') }, [
                  el('div', { style: { color: un ? 'var(--c-gold)' : 'var(--c-text-faint)' } }, [Chogan.icon(d.icon, 40)]),
                  el('div', { class: 'ch-ach__body' }, [
                    el('div', { class: 'ch-ach__n', text: tx.title }),
                    el('div', { class: 'ch-ach__sub', text: tx.sub })
                  ])
                ]);
              });
              Chogan.ui.modal({
                title: Chogan.t('achievements') + ' ' + Chogan.num(got) + ' / ' + Chogan.num(mine.length),
                body: [el('div', { class: 'ch-achs ch-achs--list ch-achs--one' }, rows)],
                actions: [{ label: Chogan.t('close'), kind: 'primary' }]
              });
            });
          }));
          bar.appendChild(awBtn);
        }
        if (fsBtn) bar.appendChild(fsBtn);
        document.body.className = 'ch-noscroll';
        document.body.appendChild(root);
        Chogan.setAccent(cfg.accent, cfg.accentSoft);
        ui.fitFallback(main);
        return ctx;
      },

      setTitle: function (txt) { title.textContent = txt; },

      // نمایشگر عددی داخل سربرگ
      stat: function (key, label) {
        var b = el('b', { text: Chogan.num(0) });
        var box = el('div', { class: 'ch-gamebar__stat' }, [b, el('span', { text: label })]);
        stats[key] = { node: b, box: box, label: box.querySelector('span'), value: 0 };
        // the clock distracts some players from games that need focus (#1837); only the stat
        // named «time» is a clock, scores and move counters stay
        if (key === 'time' && Chogan.state.settings.showTimer === false) box.style.display = 'none';
        bar.appendChild(box);
        return box;
      },
      setStat: function (key, value, animate) {
        var s = stats[key];
        if (!s) return;
        if (animate && typeof value === 'number' && typeof s.value === 'number') {
          ui.countUp(s.node, value, { from: s.value, ms: 420 });
        } else {
          s.node.textContent = typeof value === 'number' ? Chogan.num(value) : value;
        }
        s.value = value;
      },
      statNode: function (key) { return stats[key] ? stats[key].node : null; },

      button: function (o) {
        var b = el('button', {
          class: 'ch-iconbtn' + (o.plain ? ' ch-iconbtn--plain' : ''),
          type: 'button',
          'aria-label': o.label
        }, [Chogan.icon(o.icon, 22)]);
        var onClick = o.icon === 'help' ? asReading(o.onClick) : o.onClick;
        b.addEventListener('click', function () { Chogan.feedback('tap'); onClick(b); });
        if (o.icon === 'help') helpButton = b;
        bar.appendChild(b);
        return b;
      },

      /* ---- ذخیره‌ی خودکار: بازی نیمه‌کاره هیچ‌وقت نمی‌سوزد ---- */
      autosave: function (fn) { saveFn = fn; },
      save: function () {
        if (!saveFn) return;
        var s = null;
        try { s = saveFn(); } catch (e) { s = null; }
        // a game with a second mode that saves itself answers { keep: true }: the slot, which
        // holds the first mode's half-played board, must not be emptied or overwritten (#1612)
        if (s && s.keep) { if (s.inProgress) hideResultBtn(); return; }
        if (s && s.inProgress !== false) {
          store.set(slot, Object.assign({ inProgress: true, at: Date.now() }, s));
          hideResultBtn(); // دور تازه شروع شده، دکمه‌ی نتیجه‌ی قبلی دیگر معنی ندارد
        } else store.remove(slot);
      },
      loadSave: function () { return store.get(slot, null); },
      clearSave: function () { store.remove(slot); },

      /* ---- آموزش و راهنما ---- */
      tutorialIfNew: function (pages) {
        if (store.get('tutSeen', false)) return false;
        readingOpen();
        ui.tutorial(pages, function () { store.set('tutSeen', true); }, readingClosed);
        return true;
      },
      showTutorial: function (pages) { readingOpen(); ui.tutorial(pages, function () { store.set('tutSeen', true); }, readingClosed); },
      showHelp: function (rows) { readingOpen(); ui.help(Chogan.t('help'), rows, readingClosed); },

      /* ---- پایان یک دور ---- */
      // o.wait: the round is recorded at once and only its dialog comes that many ms later, so a
      // last move can be seen. A game that delayed the whole call lost the result to a reload (#1986)
      finish: function (o) {
        lastFinish = o;
        var rec = statsApi.record({
          gameId: cfg.id,
          won: !!o.won,
          continued: !!o.continued,
          timeMs: o.timeMs || 0,
          points: o.points || 0,
          coins: o.coins || 0
        });
        // keepSave: the finished game was not the one in the slot (#1612)
        if (!o.keepSave) ctx.clearSave();
        var cheer = function () {
          if (o.won) { audioApi.sfx('win'); Chogan.haptic('win'); ui.confetti(); }
          else { audioApi.sfx('lose'); Chogan.haptic('error'); }
        };
        if (!o.wait) cheer();

        var lines = el('div', { class: 'ch-list' });
        (o.lines || []).forEach(function (l) {
          lines.appendChild(el('div', { class: 'ch-item' }, [
            el('div', { class: 'ch-item__label', text: l.label }),
            el('b', { class: 'ch-num', text: l.value })
          ]));
        });
        if (rec.coins) {
          lines.appendChild(el('div', { class: 'ch-item' }, [
            el('div', { class: 'ch-item__label', text: Chogan.t('coins') }),
            el('span', { class: 'ch-coin' }, [Chogan.icon('coin', 18), el('b', { text: '+' + Chogan.num(rec.coins) })])
          ]));
        }
        if (rec.points) {
          lines.appendChild(el('div', { class: 'ch-item' }, [
            el('div', { class: 'ch-item__label', text: Chogan.t('weeklyPoints') }),
            el('b', { class: 'ch-num', text: '+' + Chogan.num(rec.points) })
          ]));
        }

        var body = [];
        if (o.stars !== undefined && o.stars !== null) body.push(starsRow(o.stars));
        if (o.note) body.push(el('p', { class: 'ch-dim ch-center', text: o.note }));
        body.push(lines);
        // A reporter could not see how they lost (#315): the X in the corner that
        // shows the finished board went unnoticed, so the way back to it is named.
        var shown = null;
        body.push(el('button', { class: 'ch-btn ch-btn--ghost ch-seeboard', type: 'button', onclick: function () {
          Chogan.feedback('tap');
          if (shown) shown.close('board');
        } }, [Chogan.icon('eye', 18), el('span', { text: Chogan.t('seeBoard') })]));

        var cardLines = (o.lines || []).slice();
        if (rec.coins) cardLines.push({ label: Chogan.t('coins'), value: '+' + Chogan.num(rec.coins), gold: true });

        var actions = [];
        if (o.shareText) {
          actions.push({
            label: Chogan.t('share'), keepOpen: true, onClick: function () {
              Chogan.shareCard({
                game: (cfg.name && (cfg.name[state.settings.lang] || cfg.name.en || cfg.name.fa)) || '',
                title: o.title || (o.won ? Chogan.t('won') : Chogan.t('finished')),
                note: o.note || null,
                stars: (o.stars === undefined ? null : o.stars),
                lines: cardLines,
                paint: o.paint || null,
                text: Chogan.shareWithLink(o.shareText, cfg.id)
              });
            }
          });
        }
        if (!standalone) actions.push({ label: Chogan.t('menu'), onClick: function () { Chogan.back(); } });
        // againLabel: the primary button says what it does, e.g. "Next level"
        if (o.onAgain) actions.push({ label: o.againLabel || Chogan.t('again'), kind: 'primary', onClick: o.onAgain });

        // بستن با ضربدر تخته را همان‌طور که تمام شد نشان می‌دهد؛ دکمه‌ی «نتیجه»
        // در نوار بالا می‌ماند تا هر وقت خواست همین پنجره را برگرداند.
        reopenResult = function () {
          return (shown = ui.modal({
            title: o.title || (o.won ? Chogan.t('won') : Chogan.t('finished')),
            body: body,
            actions: actions,
            settleMs: 450,
            focusPrimary: true,
            dismissable: false,
            closeButton: true,
            onClose: function (via) { if (via !== 'action') { showResultBtn(); showAfterBar(o); } }
          }));
        };
        hideResultBtn();
        if (!o.wait) return reopenResult();
        waiting = setTimeout(function () { waiting = null; cheer(); reopenResult(); }, o.wait);
        return null;
      },

      lastResult: function () { return lastFinish; }
    };

    function showResultBtn() {
      if (!resultBtn) {
        resultBtn = ctx.button({
          icon: 'trophy',
          label: Chogan.t('result'),
          onClick: function () { if (reopenResult) reopenResult(); }
        });
        resultBtn.classList.add('ch-iconbtn--gold');
      }
      resultBtn.hidden = false;
    }
    function hideResultBtn() {
      if (resultBtn) resultBtn.hidden = true;
      if (afterBar) { afterBar.remove(); afterBar = null; afterBarRoom(); }
      // a round started while the last result was still to come: that dialog must not cover it
      if (waiting) { clearTimeout(waiting); waiting = null; }
    }
    // The bar floats, so the game area ends above it while it is up: it lay over the score,
    // next block and best of Number Drop and nothing could scroll them out (#1274)
    function afterBarRoom() {
      if (!main) return;
      // The bar's bottom counts from the screen's edge, the game area ends above the navigation
      // bar's room on .ch-gameroot (#1623): without this the room was left twice
      var below = main.parentNode ? parseFloat(getComputedStyle(main.parentNode).paddingBottom) || 0 : 0;
      main.style.paddingBottom = afterBar ? Math.max(0, afterBar.offsetHeight + parseFloat(getComputedStyle(afterBar).bottom) + 8 - below) + 'px' : '';
      window.dispatchEvent(new Event('resize'));
    }
    // Closing the result with X keeps the finished board in view, but in Way Out that
    // board is empty, so the page looked blank with no way to the next level (#306).
    // A bar under the board offers the result again and the round's main action.
    function showAfterBar(o) {
      if (afterBar) afterBar.remove();
      var go = o.onAgain ? { label: o.againLabel || Chogan.t('again'), fn: o.onAgain } :
        (standalone ? null : { label: Chogan.t('menu'), fn: function () { Chogan.back(); } });
      afterBar = el('div', { class: 'ch-afterbar' }, [
        el('button', { class: 'ch-btn', type: 'button', onclick: function () {
          Chogan.feedback('tap');
          if (afterBar) { afterBar.remove(); afterBar = null; afterBarRoom(); }
          if (reopenResult) reopenResult();
        } }, [Chogan.icon('trophy', 18), el('span', { text: Chogan.t('result') })]),
        go ? el('button', { class: 'ch-btn ch-btn--primary', type: 'button', onclick: function () {
          Chogan.feedback('tap');
          hideResultBtn();
          // games lay out 120 to 150ms after the resize the bar's removal sends; a round
          // started before that had its opening animation cut off by the repaint (#1274)
          setTimeout(go.fn, 200);
        } }, go.label) : null
      ]);
      document.body.appendChild(afterBar);
      afterBarRoom();
    }

    function starsRow(n) {
      var row = el('div', { class: 'ch-row ch-center', style: { 'justify-content': 'center', gap: '6px', margin: '4px 0 14px' } });
      for (var i = 1; i <= 3; i++) {
        var s = Chogan.icon('star', 42);
        s.style.color = i <= n ? 'var(--c-gold)' : 'var(--c-text-faint)';
        if (i > n) s.style.opacity = '.35';
        s.setAttribute('fill', i <= n ? 'currentColor' : 'none');
        if (i <= n && !ui.reduceMotion()) {
          s.style.animation = 'ch-pop 420ms var(--ease-back) backwards';
          s.style.animationDelay = (i * 110) + 'ms';
        }
        row.appendChild(s);
      }
      return row;
    }

    // ذخیره‌ی خودکار روی مکث و بستن صفحه
    Chogan.onPause(function () { ctx.save(); });

    // موسیقی و بازخورد
    if (cfg.mood) {
      var startMusic = function () { audioApi.music(cfg.mood); };
      if (audioReady) startMusic(); else Chogan.afterUnlock(startMusic);
    }
    return ctx;
  };

  /* ================================================ راه‌اندازی صفحه */

  var unlockHooks = [];
  var unlockedOnce = false;
  // بعد از اولین لمس، کالبک تازه باید فوری اجرا شود نه اینکه در آرایه‌ای
  // که دیگر خوانده نمی‌شود گم شود.
  Chogan.afterUnlock = function (fn) {
    if (unlockedOnce) { try { fn(); } catch (e) { /* یکی خراب بود بقیه بمانند */ } return; }
    unlockHooks.push(fn);
  };

  function unlockAudioOnce() {
    unlockedOnce = true;
    audioApi.unlock();
    for (var i = 0; i < unlockHooks.length; i++) { try { unlockHooks[i](); } catch (e) { /* بی‌خیال */ } }
    unlockHooks = [];
    document.removeEventListener('pointerdown', unlockAudioOnce);
    document.removeEventListener('keydown', unlockAudioOnce);
  }

  // Offer to install the web app from the menu (#557), only when the browser itself
  // offers it (Chrome and Edge fire beforeinstallprompt), never inside the Android app,
  // and a tap on the cross hides it for good.
  Chogan.installOffer = function (win) {
    if (!win || !win.addEventListener || win.Capacitor) return;
    win.addEventListener('beforeinstallprompt', function (e) {
      if (Chogan.store.get('installNo', false)) return;
      // the browser's own mini-bar would be a second one on top of ours
      e.preventDefault();
      Chogan.ui.installBar(function () {
        e.prompt();
        return e.userChoice;
      }, function () { Chogan.store.set('installNo', true); });
    });
    win.addEventListener('appinstalled', function () { Chogan.ui.installBar.close(); });
  };
  /* end of the install offer */

  // The launch question is asked once per window: sessionStorage lives as long as the app
  // is open, so moving between the menu and the games does not ask again. Where it cannot
  // be kept, asking on every page would be worse than not asking.
  var ASKED_KEY = 'chogan.profileAsked';
  function asked() { ss(ASKED_KEY, '1'); }
  // At the start of boot, before the page's own code can save anything
  function mustAsk() {
    if (!lsOk || readProfiles().list.length < 2 || ss(ASKED_KEY) === '1') return false;
    ss(ASKED_KEY, '0');
    if (ss(ASKED_KEY) !== '0') return false;
    holdSaves();
    return true;
  }
  function askProfile() {
    // a game's own script has to finish first, or its pause hooks are not there to hold it
    setTimeout(function () {
      // with no question on screen nobody could ever release the saves
      try { ui.profiles({ launch: true }); } catch (e) { releaseSaves(); throw e; }
    }, 0);
  }

  Chogan.boot = function (o) {
    o = o || {};
    var ask = mustAsk();
    // صفحه‌ی منو. صفحه‌ی بازی خودش در Chogan.game عنوان دقیق‌ترش را می‌گذارد.
    if (!Chogan.pageTitle) Chogan.pageTitle = function () { return Chogan.t('appName'); };
    Chogan.applyLang();
    Chogan.applyPattern();
    Chogan.applySlimBar();
    Chogan.applyColors(); // before applyTheme, which reads the palette's background for the bar
    Chogan.applyTheme();
    Chogan.applyMotion();
    Chogan.cards.applyBack();
    Chogan.cards.applyDeck();
    rollSeason();
    if (o.accent) Chogan.setAccent(o.accent, o.accentSoft);
    document.addEventListener('pointerdown', unlockAudioOnce, { passive: true });
    document.addEventListener('keydown', unlockAudioOnce);
    // The browser's right-click menu (back, reload, save as, inspect) broke the feel
    // of the installed app and of games played with a mouse (#228). Text fields keep
    // theirs so pasting still works, and links keep theirs.
    document.addEventListener('contextmenu', function (e) {
      var t = e.target, tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (t && t.isContentEditable) || (t && t.closest && t.closest('a[href]'))) return;
      e.preventDefault();
    });
    if (global.matchMedia) {
      var mq = global.matchMedia('(prefers-color-scheme: dark)');
      // a fixed theme is applied again too: the system bars follow the device on a change (#402)
      var onch = function () { Chogan.applyTheme(); };
      if (mq.addEventListener) mq.addEventListener('change', onch);
      else if (mq.addListener) mq.addListener(onch);
    }
    if (o.sw) Chogan.installOffer(global);
    // سرویس‌ورکر فقط برای نسخه‌ی وب و فقط از صفحه‌ی منو ثبت می‌شود.
    // داخل اپ اندروید فایل‌ها از قبل محلی‌اند و لایه‌ی کش لازم نیست.
    if (o.sw && !global.Capacitor && 'serviceWorker' in global.navigator &&
        (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      var sw = global.navigator.serviceWorker;
      // نصب اول کنترل‌کننده ندارد؛ عوض شدنِ کنترل‌کننده‌ی موجود یعنی نسخه‌ی
      // تازه جا افتاده و صفحه باید یک بار از نو بار شود.
      var hadController = !!sw.controller, reloading = false, offered = false;
      var reload = function () {
        if (reloading) return;
        reloading = true;
        location.reload();
      };
      sw.addEventListener('controllerchange', function () {
        if (!hadController) return;
        reload();
      });
      var U = Chogan.updates, regOk, regFail;
      var apply = function (worker) {
        worker.postMessage({ type: 'skipWaiting' });
        // اگر به هر دلیل کنترل‌کننده عوض نشد، دست کاربر خالی نماند
        setTimeout(reload, 2500);
      };
      var offer = function (worker) {
        if (offered || !worker) return;
        offered = true;
        ui.updateBar(function () { apply(worker); });
      };
      // the Profile's check (#788) shares this registration, its bar and its button
      U.supported = true; U.sw = sw; U.onFound = offer; U.onApply = apply;
      U.ready = new Promise(function (ok, fail) { regOk = ok; regFail = fail; });
      U.ready.catch(function () {});
      global.addEventListener('load', function () {
        sw.register('sw.js', { scope: './', updateViaCache: 'none' }).then(function (reg) {
          regOk(reg);
          if (reg.waiting) U.found(reg.waiting);
          reg.addEventListener('updatefound', function () {
            var w = reg.installing;
            if (!w) return;
            w.addEventListener('statechange', function () {
              // نصب تمام شده و کنترل‌کننده‌ای هم هست: این یک آپدیت است، نه نصب اول
              if (w.state === 'installed') U.found(w);
            });
          });
          reg.update();
          // یک تب می‌تواند روزها باز بماند. هر بار برگشتن به صفحه دوباره می‌پرسیم،
          // ولی نه بیشتر از هر پنج دقیقه یک بار.
          var last = Date.now();
          document.addEventListener('visibilitychange', function () {
            if (document.hidden || offered || Date.now() - last < 300000) return;
            last = Date.now();
            reg.update();
          });
        }).catch(function (e) { regFail(e); /* بدون سرویس‌ورکر هم اپ کار می‌کند */ });
      });
    }
    if (ask) askProfile();
    return Chogan;
  };

  /* ------------------------------------------------ Two phones: Nearby link */
  // Chogan Plus (choganhq/chogan-plus#4) lets two phones in one room play one game over
  // Nearby Connections. Only that app carries the native plugin; on the web, the PWA and
  // the F-Droid app `available()` is false, no game offers the option, and nothing here
  // touches the network (#185).
  //
  // A dropped link must not lose a move: every message carries a sequence number, each side
  // keeps what it sent, and on reconnecting both say how far they got, so the other resends
  // only what was missed. Duplicates are dropped by number.
  //
  // #752: Android kills a backgrounded app on a small phone, and the reopened game opens the
  // link from zero. Each open therefore names its session (`sid`), and a hello says whose
  // session its `got` counts. A peer with a new session has none of our old messages and
  // numbers its own from 1 again, so both counters restart and the old outbox is dropped;
  // the game resyncs its state on `connected` (info.restarted says this happened).
  function makeLink(getTransport) {
    var api = { status: 'idle' };
    var t = null, opts = null, peer = null, outbox = [], sent = 0, got = 0, said = false;
    var sid = '', peerSid = '';
    var HELLO = 'hello', DATA = 'data';
    function set(status, info) {
      api.status = status;
      if (opts && opts.onStatus) { try { opts.onStatus(status, info || null); } catch (e) { console.error(e); } }
    }
    function raw(obj) { if (t && peer) t.send(peer, JSON.stringify(obj)); }
    function hello() { said = true; raw({ k: HELLO, game: opts.game, v: opts.version || '', got: got, sid: sid, of: peerSid }); }
    function onEvent(ev) {
      if (!opts) return;
      if (ev.type === 'connected') {
        if (peer === ev.id && said) return;
        peer = ev.id; said = false;
        hello();
      } else if (ev.type === 'disconnected') {
        if (ev.id !== peer) return;
        peer = null; said = false;
        set('lost');
      } else if (ev.type === 'error') {
        // #744: one message for every failure sent a player with Bluetooth on hunting for a
        // permission (and the other way round). The plugin names the two a player can fix
        // ("permission", "bluetooth"); anything else is a Nearby ApiException, "<code>: …",
        // whose code the page shows so a report can name it.
        var msg = String(ev.message || ''), code = (msg.match(/^\s*(\d+)/) || [])[1] || '';
        set('error', { message: msg, reason: msg === 'permission' || msg === 'bluetooth' ? msg : 'other', code: code });
      } else if (ev.type === 'message') {
        var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (!m || typeof m !== 'object') return;
        // The two phones learn of the connection a moment apart, so the other side's hello can
        // come before our own "connected"; only a hello may name the peer, and only while none is
        if (peer === null && m.k === HELLO) { peer = ev.id; said = false; }
        if (ev.id !== peer) return;
        if (m.k === HELLO) {
          // Another game or another build would read our moves wrongly: stop, don't guess
          if (m.game !== opts.game || (m.v || '') !== (opts.version || '')) {
            if (!said) hello(); // so the other phone says why too, instead of waiting forever
            // Closing reports 'idle', so the mismatch is said after it: the other way round the
            // page showed "one phone hosts…" again and nobody learned to update
            var told = opts;
            api.close();
            opts = told;
            set('mismatch', { game: m.game, v: m.v });
            opts = null;
            return;
          }
          var restarted = false;
          if (m.sid !== peerSid) {
            restarted = peerSid !== '';
            if (restarted) { got = 0; sent = 0; outbox = []; }
            peerSid = String(m.sid || '');
            // our hello may have gone out with the old session's count; say it again
            said = false;
          }
          if (!said) hello();
          // a count of another session of ours (we restarted) means it has none of these
          var upto = m.of === sid ? (m.got | 0) : 0;
          for (var i = 0; i < outbox.length; i++) if (outbox[i].n > upto) raw(outbox[i]);
          set('connected', { restarted: restarted });
        } else if (m.k === DATA && (m.n | 0) === got + 1) {
          got = m.n;
          if (opts.onMessage) { try { opts.onMessage(m.d); } catch (e) { console.error(e); } }
        }
      }
    }
    api.available = function () { return !!getTransport(); };
    // role: 'host' waits to be found, 'guest' looks for a host of the same game
    api.open = function (o) {
      api.close();
      t = getTransport();
      if (!t) { set('unavailable'); return false; }
      opts = o; outbox = []; sent = 0; got = 0; peer = null; said = false; peerSid = '';
      sid = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      set('searching');
      t.start({ role: o.role, service: 'chogan.' + o.game, name: o.name || '' }, onEvent);
      return true;
    };
    api.send = function (d) {
      if (!opts) return false;
      var m = { k: DATA, n: ++sent, d: d };
      outbox.push(m);
      raw(m);
      return true;
    };
    api.close = function () {
      if (t) { try { t.stop(); } catch (e) { /* already stopped */ } }
      var had = !!opts;
      t = null; peer = null; outbox = [];
      if (had) set('idle');
      opts = null;
    };
    return api;
  }
  // The native side (chogan-plus's ChoganNearby plugin) speaks the same small transport shape
  function nativeTransport() {
    var P = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.ChoganNearby;
    if (!P) return null;
    var sub = null;
    return {
      start: function (o, cb) {
        Promise.resolve(P.addListener('link', cb)).then(function (h) { sub = h; });
        P.start(o).catch(function (e) { cb({ type: 'error', message: String(e && e.message || e) }); });
      },
      send: function (id, data) { P.send({ id: id, data: data }); },
      stop: function () { if (sub) sub.remove(); sub = null; P.stop(); }
    };
  }
  Chogan.link = makeLink(nativeTransport);

  // A turn-based board game over that link (choganhq/chogan-plus#4). Reversi, Tanks and
  // Battleship each carry their own copy of this part; a game that joins later brings only
  // its rules. Both phones hold the same list of moves, and all of it follows from three
  // things a message may carry: g counts the games of this pairing, o the options both must
  // share, moves the list so far.
  //
  // #752: Android may kill either app at any time, so on every connect both send their whole
  // board. The newer one wins: a later game, else the longer of two lists that agree; if they
  // disagree (a move lost both ways) the host's stands.
  //
  // cfg: game (id), opts() the shared options, moves() the list so far, mover() the side to
  // move (1 the host, 2 the guest), over() whether the game has ended, take(o, moves) rebuilds
  // the board from a list or returns false and changes nothing, play(m) makes the other
  // phone's move by the rules, draw() repaints, save() stores.
  function makeDuo(cfg, link) {
    var want = null, synced = false;
    var TEXT = { searching: 'duoSearching', connected: 'duoConnected', lost: 'duoLost', mismatch: 'duoMismatch', error: 'duoError' };
    var d = { on: false, side: 0, g: 0, peer: '', status: 'idle', why: null };
    function reset() { d.side = 0; d.g = 0; d.peer = ''; d.status = 'idle'; d.why = null; want = null; synced = false; }
    function sameOpts(o) { return JSON.stringify(o) === JSON.stringify(cfg.opts()); }
    function share() {
      if (d.status !== 'connected') return; // connecting sends it
      link.send({ t: 'sync', g: d.g, o: cfg.opts(), moves: cfg.moves(), name: String(Chogan.state.profile.name || '').slice(0, 16) });
    }
    function onSync(m) {
      var theirs = Array.isArray(m.moves) ? m.moves : [], mine = cfg.moves(), g = m.g | 0;
      synced = true;
      d.peer = String(m.name || '').slice(0, 16);
      var take = g > d.g;
      if (g === d.g) {
        var agree = sameOpts(m.o);
        for (var k = 0; agree && k < Math.min(mine.length, theirs.length); k++) agree = mine[k] === theirs[k];
        take = agree ? theirs.length > mine.length : d.side === 2;
        // the guest may have shared before it saw ours, so it is told which board stands
        if (!agree && d.side === 1) share();
      }
      if (take) {
        var was = d.g;
        d.g = g; // take() may save, and the save carries it
        if (cfg.take(m.o || {}, theirs) === false) d.g = was; else cfg.save();
      }
      cfg.draw();
    }
    function onMessage(m) {
      if (!d.on || !m) return;
      if (m.t === 'sync') onSync(m);
      // a move that does not fit the board both should share is ignored, not guessed
      else if (m.t === 'move' && (m.g | 0) === d.g && m.n === cfg.moves().length && !cfg.over() && cfg.mover() !== d.side) cfg.play(m.m);
    }
    d.available = function () { return link.available(); };
    // call after the board of a new game is made: the first one of a pairing waits for a role,
    // each later one is sent to the other phone
    d.fresh = function () {
      if (!d.on) { reset(); d.on = true; return; }
      if (!d.side) return;
      d.g++;
      share();
    };
    d.leave = function () { if (!d.on) return; d.on = false; reset(); link.close(); };
    d.open = function () {
      if (!d.on || !d.side) return;
      want = d.side === 1 ? 'host' : 'guest';
      synced = false; d.why = null;
      link.open({
        role: want, game: cfg.game, version: Chogan.version, name: Chogan.state.profile.name || '',
        onStatus: function (st, info) {
          if (!d.on) return;
          d.status = st;
          d.why = st === 'error' ? info : null;
          if (st === 'mismatch') want = null;
          if (st === 'lost' || (info && info.restarted)) synced = false;
          if (st === 'connected') share();
          cfg.draw();
        },
        onMessage: onMessage
      });
    };
    d.pick = function (role) {
      var side = role === 'host' ? 1 : 2;
      if (side === d.side) {
        // the same role again only retries: the board of a game under way stays
        if (d.status === 'searching' || d.status === 'connected' || d.status === 'lost') return;
      } else {
        d.g = 0; d.peer = '';
        d.side = side;
        if (cfg.moves().length) { cfg.take(cfg.opts(), []); cfg.save(); }
      }
      d.open();
      cfg.draw();
    };
    // nobody may move before both boards have been compared
    d.busy = function () { return !d.side || d.status !== 'connected' || !synced || cfg.mover() !== d.side; };
    // call once this phone's own move is in moves()
    d.sent = function (m) { link.send({ t: 'move', g: d.g, n: cfg.moves().length - 1, m: m }); };
    // "Again" on a result left open while the other phone already started the next game would
    // throw that game away
    d.again = function (start) { if (!d.on || cfg.over()) start(); };
    d.data = function () { return { side: d.side, g: d.g, peer: d.peer }; };
    // before restoring a saved two-phone board; false: no link here, so it goes on as one phone
    d.resume = function (v) {
      if (!link.available() || !v || (v.side !== 1 && v.side !== 2)) return false;
      reset();
      d.on = true; d.side = v.side; d.g = v.g | 0; d.peer = String(v.peer || '').slice(0, 16);
      return true;
    };
    d.name = function (side) {
      if (side === d.side) return Chogan.state.profile.name || Chogan.t('you');
      return d.peer || Chogan.t('pnSeat', { n: Chogan.num(side) });
    };
    // #744: a refused permission and Bluetooth switched off each say what to do; any other
    // failure carries Nearby's status code, so a player's report can name it
    d.text = function () {
      if (!d.side) return Chogan.t('duoPick');
      var why = d.status === 'error' && d.why || {};
      if (why.reason === 'permission') return Chogan.t('duoPermission');
      if (why.reason === 'bluetooth') return Chogan.t('duoBluetooth');
      return Chogan.t(TEXT[d.status] || 'duoPick') + (why.code ? ' (' + why.code + ')' : '');
    };
    // host or guest, and how the link is doing; for the options row while in this mode
    d.controls = function () {
      return [
        ui.segmented([{ value: 'host', label: Chogan.t('duoHost') }, { value: 'guest', label: Chogan.t('duoJoin') }],
          d.side ? (d.side === 1 ? 'host' : 'guest') : '', d.pick),
        el('span', { class: 'ch-badge ch-duo', role: 'status', text: d.text() })
      ];
    };
    // the entry for a game's mode chooser; none where the link does not exist
    d.modes = function (value) { return link.available() || d.on ? [{ value: value, label: Chogan.t('duoPhones') }] : []; };
    global.addEventListener('pagehide', function () { if (d.on) link.close(); });
    Chogan.onResume(function () { if (d.on && want && link.status === 'idle') d.open(); });
    return d;
  }
  Chogan.duo = function (cfg) { return makeDuo(cfg, Chogan.link); };

  // Chogan Plus keeps a copy of all progress in Play Games Saved Games (#702,
  // choganhq/chogan-plus#3), so a new phone or a reinstall starts where the old one was.
  // One snapshot of every chogan.* key. It is read back only on a fresh install, and
  // nothing is saved before that read has finished: otherwise the first hide of a new
  // install would overwrite the cloud copy with an empty one.
  var CLOUD_NAME = 'progress';
  function makeCloud(P, io) {
    var player = { authenticated: false }, last = null, settled = false;
    function snapshot() {
      var keys = {}, list = io.keys();
      for (var i = 0; i < list.length; i++) {
        if (list[i].indexOf(NS + '.') === 0) keys[list[i]] = io.get(list[i]);
      }
      return JSON.stringify({ v: 1, keys: keys });
    }
    // The same rule at launch and after a later sign-in from the profile: only an install
    // that had no progress when it opened takes the cloud copy.
    function sync(s) {
      player = s || player;
      if (!player.authenticated || !io.fresh) return 'kept';
      return P.load({ name: CLOUD_NAME }).then(function (r) {
        var d = null;
        try { d = r && r.data ? JSON.parse(r.data) : null; } catch (e) { d = null; }
        if (!d || d.v !== 1 || !d.keys || typeof d.keys !== 'object') return 'empty';
        var n = 0;
        for (var k in d.keys) {
          if (k.indexOf(NS + '.') === 0 && typeof d.keys[k] === 'string') { io.set(k, d.keys[k]); n++; }
        }
        if (!n) return 'empty';
        // A copy from before the schema stamp has no such key, and this fresh install already
        // stamped itself current; without this the old shapes would skip their migrations.
        var sk = NS + '.app.schema';
        if (!Object.prototype.hasOwnProperty.call(d.keys, sk)) io.set(sk, '0');
        io.reload();
        return 'restored';
      });
    }
    function done(how) {
      // After a restore the page reloads; this copy must not save the old state over it
      settled = how !== 'restored';
      return how;
    }
    var ready = Promise.resolve().then(function () { return P.status(); }).then(sync)
      .catch(function () { return 'failed'; }).then(done);
    return {
      ready: ready,
      player: function () { return player; },
      // A player who declined Play's prompt at launch saw "You" and no way in (#705)
      signIn: function () {
        return ready.then(function () {
          settled = false;
          return Promise.resolve(P.signIn()).then(sync);
        }).catch(function () { return 'failed'; }).then(done).then(function () { return player; });
      },
      // The league in Plus is Play's own weekly leaderboard, not generated rivals (#707).
      // The native side knows the leaderboard id; the page only sends this week's points.
      score: function (n) {
        if (!player.authenticated || !P.submitScore || !(n > 0)) return Promise.resolve(false);
        return Promise.resolve().then(function () { return P.submitScore({ score: Math.round(n) }); })
          .then(function () { return true; }, function () { return false; });
      },
      // chogan-plus#20: the owner wanted the table on the league page itself, not only behind
      // Play's own screen. Resolves to rows [{rank, name, score, me}] (the player's own row
      // added under the top when it is not in it), or null when there is nothing to show:
      // signed out, an older Plus without loadScores, or Play failing (offline).
      top: function () {
        if (!player.authenticated || !P.loadScores) return Promise.resolve(null);
        function row(x, me) {
          if (!x || typeof x !== 'object') return null;
          var rank = Math.floor(+x.rank), score = Math.floor(+x.score);
          if (!(rank >= 1) || !(score >= 0)) return null;
          var name = typeof x.name === 'string' ? x.name.trim().slice(0, 40) : '';
          return { rank: rank, name: name, score: score, me: !!(me || x.me) };
        }
        return Promise.resolve().then(function () { return P.loadScores({ max: 10 }); }).then(function (r) {
          var rows = [], list = r && Array.isArray(r.rows) ? r.rows : [];
          for (var i = 0; i < list.length; i++) { var x = row(list[i]); if (x) rows.push(x); }
          rows.sort(function (a, b) { return a.rank - b.rank; });
          var mine = row(r && r.me, true);
          if (mine && !rows.some(function (x) { return x.me; })) rows.push(mine);
          return rows;
        }, function () { return null; });
      },
      board: function () {
        if (!player.authenticated || !P.showLeaderboard) return Promise.resolve(false);
        return Promise.resolve().then(function () { return P.showLeaderboard({}); })
          .then(function () { return true; }, function () { return false; });
      },
      push: function () {
        if (!settled || !player.authenticated) return Promise.resolve(false);
        var snap = snapshot();
        if (snap === last) return Promise.resolve(false);
        last = snap;
        return P.save({ name: CLOUD_NAME, data: snap, description: 'Chogan Plus' })
          .then(function () { return true; }, function () { last = null; return false; });
      }
    };
  }
  var gamesPlugin = PLUS && global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.ChoganGames;
  // One Google account holds one copy, the first player's: another player's page would save
  // its own progress over it (#2079)
  Chogan.cloud = gamesPlugin && PROFILE === MAIN ? makeCloud(gamesPlugin, {
    fresh: FRESH, keys: lsKeys, get: rawGet, set: rawSet,
    reload: function () { global.location.reload(); }
  }) : null;
  if (Chogan.cloud && global.document) {
    // A phone may kill a hidden WebView without another event, so hiding is the save point
    global.document.addEventListener('visibilitychange', function () {
      // not while «who is playing?» is open: what is held may still be dropped (#2079)
      if (global.document.visibilityState === 'hidden' && !held) Chogan.cloud.push();
    });
    global.addEventListener('pagehide', function () { if (!held) Chogan.cloud.push(); });
    // Points earned before signing in, or on a phone that was offline, reach the board here
    Chogan.cloud.ready.then(function () { Chogan.cloud.score(Chogan.league.state().points); });
  }

  /* ------------------------------------------------ several players */

  // #2079. The list holds ids only; a player's name and mascot are read from their own saved
  // profile, so the name on the Profile page and the one in the list cannot differ. With no
  // second player the list does not exist, and the app is exactly as it was before.
  var PROFILE_NAME_MAX = 24; // the Profile page's own limit
  function cleanProfileName(v) { return typeof v === 'string' ? v.trim().slice(0, PROFILE_NAME_MAX) : ''; }
  function readOf(id, key) {
    var v = null;
    try { v = JSON.parse(global.localStorage.getItem(diskKey(id, NS + '.' + APP + '.' + key))); } catch (e) { v = null; }
    return isObj(v) ? v : {};
  }
  function writeOf(id, key, v) { global.localStorage.setItem(diskKey(id, NS + '.' + APP + '.' + key), typeof v === 'string' ? v : JSON.stringify(v)); }
  function wipeOf(id) {
    var pre = NS + '~' + id + '.', gone = [];
    for (var i = 0; i < global.localStorage.length; i++) {
      var k = global.localStorage.key(i);
      if (k && k.indexOf(pre) === 0) gone.push(k);
    }
    gone.forEach(function (x) { global.localStorage.removeItem(x); });
  }
  function saveProfiles(r) {
    if (r.list.length < 2) global.localStorage.removeItem(PROFILES_KEY);
    else global.localStorage.setItem(PROFILES_KEY, JSON.stringify({ v: 1, list: r.list, active: r.active }));
  }
  Chogan.profiles = {
    available: lsOk,
    max: PROFILE_MAX,
    current: PROFILE,
    list: function () {
      if (!lsOk) return [];
      return readProfiles().list.map(function (id) {
        var m = readOf(id, 'settings').mascot;
        return { id: id, name: cleanProfileName(readOf(id, 'profile').name), mascot: typeof m === 'string' ? m : 'fox', active: id === PROFILE };
      });
    },
    // the new id, or '' when there is no room; nothing is left behind then
    create: function (name) {
      if (!lsOk) return '';
      var r = readProfiles(), id = 'p' + randomId().slice(0, 6);
      if (r.list.length >= PROFILE_MAX || r.list.indexOf(id) >= 0) return '';
      try {
        // the welcome screen should speak the language of whoever just added them
        writeOf(id, 'settings', { lang: state.settings.lang });
        writeOf(id, 'profile', { name: cleanProfileName(name), country: '', uid: '' });
        writeOf(id, 'schema', String(SCHEMA));
        r.list.push(id);
        saveProfiles(r);
      } catch (e) { try { wipeOf(id); } catch (e2) { /* nothing was written */ } return ''; }
      return id;
    },
    rename: function (id, name) {
      if (!lsOk || readProfiles().list.indexOf(id) < 0) return false;
      name = cleanProfileName(name);
      if (id === PROFILE) {
        var was = state.profile.name;
        state.profile.name = name;
        appStore.set('profile', state.profile);
        // the store swallows a full disk, so the name is read back
        if (readOf(id, 'profile').name === name) return true;
        state.profile.name = was;
        return false;
      }
      try { var p = readOf(id, 'profile'); p.name = name; writeOf(id, 'profile', p); return true; } catch (e) { return false; }
    },
    // the page belongs to one player for its whole life, so a switch is a reload
    use: function (id) {
      var r = lsOk ? readProfiles() : { list: [] };
      if (r.list.indexOf(id) < 0) return false;
      var stay = id === PROFILE && r.active === id;
      r.active = id;
      if (!stay) { try { saveProfiles(r); } catch (e) { return false; } }
      // only once it is stored: a failed switch must leave the question unanswered
      asked();
      if (id === PROFILE) releaseSaves();
      // nobody chose the player this page was playing for: what it held is dropped, and so
      // is the save it makes on its way out
      else if (held) { held = null; frozen = true; }
      if (!stay) global.location.reload();
      return true;
    },
    remove: function (id) {
      var r = lsOk ? readProfiles() : { list: [] }, at = r.list.indexOf(id);
      if (id === MAIN || at < 0) return false;
      r.list.splice(at, 1);
      if (r.active === id) r.active = MAIN;
      // off the list first: a page still open for them stops writing before the keys go
      try { saveProfiles(r); wipeOf(id); } catch (e) { return false; }
      if (id === PROFILE) { frozen = true; global.location.reload(); }
      return true;
    }
  };

  /* ------------------------------------------------ export and import */

  // A player moving to a new phone lost everything, because progress lives only in this
  // browser's localStorage and there is no account or server to carry it (#1211). The
  // export is every chogan.* key as the exact string stored, so no game's own shape has to
  // be known here, plus the schema stamp, so an older file goes through MIGRATIONS on the
  // way in. The file is untrusted on import: anyone can hand a player a crafted one.
  var BACKUP_FORMAT = 1;
  // localStorage holds about 5 million characters per origin; JSON escaping can grow that,
  // and nothing legitimate comes near 16 MB
  var BACKUP_MAX = 16 * 1024 * 1024;
  var BACKUP_MAX_KEYS = 20000;
  // game id, then the game's own key; a daily session key carries the date from the URL
  var BACKUP_KEY_RE = /^chogan\.[A-Za-z0-9_-]{1,64}\.[!-~]{1,200}$/;
  // About this browser, not the player: whether the web install bar was dismissed here
  // (#557). A phone that never offered install should not inherit "dismissed".
  // The import's own stamp and journal are about this browser too (DEVICE_KEYS).
  function backupLocal(k) { return deviceKey(k); }

  function backupBuild(io, now) {
    var keys = {}, list = io.keys().slice().sort();
    for (var i = 0; i < list.length; i++) {
      var k = list[i];
      // the same rule parse applies, or one odd key would make the whole file unreadable
      if (!k || !BACKUP_KEY_RE.test(k) || k === SCHEMA_KEY || backupLocal(k)) continue;
      var v = io.get(k);
      if (typeof v === 'string') keys[k] = v;
    }
    var sc = parseInt(io.get(SCHEMA_KEY), 10);
    return JSON.stringify({
      app: 'chogan', kind: 'progress', format: BACKUP_FORMAT,
      schema: sc >= 0 ? sc : SCHEMA, version: Chogan.version,
      exported: new Date(now == null ? Date.now() : now).toISOString(), keys: keys
    });
  }

  // { ok: true, data } or { ok: false, error: 'size' | 'bad' | 'newer' | 'empty' }
  function backupParse(text) {
    if (typeof text !== 'string' || text.length > BACKUP_MAX) return { ok: false, error: 'size' };
    var o;
    try { o = JSON.parse(text); } catch (e) { return { ok: false, error: 'bad' }; }
    if (!o || typeof o !== 'object' || Array.isArray(o) || o.app !== 'chogan' || o.kind !== 'progress') return { ok: false, error: 'bad' };
    if (typeof o.format !== 'number' || o.format !== Math.floor(o.format) || o.format < 1) return { ok: false, error: 'bad' };
    if (typeof o.schema !== 'number' || o.schema !== Math.floor(o.schema) || o.schema < 0) return { ok: false, error: 'bad' };
    // a newer app may have reshaped keys this one cannot read back or migrate down
    if (o.format > BACKUP_FORMAT || o.schema > SCHEMA) return { ok: false, error: 'newer' };
    var src = o.keys;
    if (!src || typeof src !== 'object' || Array.isArray(src)) return { ok: false, error: 'bad' };
    var names = Object.keys(src);
    if (names.length > BACKUP_MAX_KEYS) return { ok: false, error: 'bad' };
    var keys = Object.create(null), n = 0;
    for (var i = 0; i < names.length; i++) {
      var k = names[i], v = src[k];
      // one bad entry means the file was edited or damaged; half a profile is worse than none
      if (!BACKUP_KEY_RE.test(k) || typeof v !== 'string') return { ok: false, error: 'bad' };
      if (k === SCHEMA_KEY || backupLocal(k)) continue;
      keys[k] = v; n++;
    }
    if (!n) return { ok: false, error: 'empty' };
    return { ok: true, data: {
      format: o.format, schema: o.schema, count: n, keys: keys,
      version: typeof o.version === 'string' && /^\d+\.\d+\.\d+$/.test(o.version) ? o.version : '',
      exported: typeof o.exported === 'string' && o.exported.length <= 40 ? o.exported : ''
    } };
  }

  // What the confirm dialog shows, read defensively: the values are still the file's
  function backupSummary(data) {
    function json(k) { try { return JSON.parse(data.keys[k]); } catch (e) { return null; } }
    var coins = json(NS + '.app.coins'), ach = json(NS + '.app.achievements');
    return {
      coins: typeof coins === 'number' && isFinite(coins) ? Math.max(0, Math.floor(coins)) : 0,
      awards: ach && typeof ach === 'object' && !Array.isArray(ach) ? Object.keys(ach).length : 0,
      exported: data.exported
    };
  }

  // Replaces this device's progress with the file's. The file is migrated in memory first,
  // so a failing migration writes nothing; then every write is checked, and on any failure
  // (storage full, a private window) the keys from before are put back exactly.
  // io.set must throw on failure, unlike rawSet.
  function backupRestore(data, io) {
    var mem = Object.create(null);
    for (var k in data.keys) mem[k] = data.keys[k];
    mem[SCHEMA_KEY] = String(data.schema);
    var r = migrateSaves({
      get: function (x) { return x in mem ? mem[x] : null; },
      set: function (x, v) { mem[x] = String(v); },
      del: function (x) { delete mem[x]; },
      keys: function () { return Object.keys(mem); }
    }, SCHEMA, MIGRATIONS);
    if (r.status === 'failed' || r.status === 'newer') return { ok: false, error: 'migrate' };
    var before = {}, list = io.keys();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].indexOf(NS + '.') === 0) before[list[i]] = io.get(list[i]);
    }
    function ours(x) { return x.indexOf(NS + '.') === 0 && !backupLocal(x); }
    var undo = {};
    for (var u in before) if (ours(u)) undo[u] = before[u];
    // without room for the journal nothing is touched; a kill after this is undone at start
    try { io.set(RESTORE_UNDO, JSON.stringify({ at: Date.now(), keys: undo })); }
    catch (e) { try { io.del(RESTORE_UNDO); } catch (e4) { /* it was never written */ } return { ok: false, error: 'storage' }; }
    try {
      for (var b in before) if (ours(b)) io.del(b);
      for (var m in mem) {
        if (!ours(m)) continue;
        io.set(m, mem[m]);
        if (io.get(m) !== mem[m]) throw new Error('not kept: ' + m);
      }
    } catch (e) {
      var now = io.keys();
      for (var j = 0; j < now.length; j++) if (now[j] && ours(now[j])) { try { io.del(now[j]); } catch (e2) { /* keep going */ } }
      for (var p in undo) { try { io.set(p, undo[p]); } catch (e3) { /* it fitted before */ } }
      try { io.del(RESTORE_UNDO); } catch (e5) { /* the next start puts the same keys back */ }
      return { ok: false, error: 'storage' };
    }
    io.del(RESTORE_UNDO);
    // last, so other pages hear of it only once the new data is complete
    try { io.set(RESTORE_MARK, Date.now() + '-' + randomId()); } catch (e6) { /* the import stands */ }
    return { ok: true, count: Object.keys(mem).length };
  }

  var strictIo = {
    keys: lsKeys,
    get: ls.getItem, set: ls.setItem, del: ls.removeItem
  };
  Chogan.backup = {
    format: BACKUP_FORMAT, maxBytes: BACKUP_MAX,
    // null without localStorage: the file would hold nothing, and a player would keep an
    // empty "backup" thinking it was their progress
    build: function (now) { return lsOk ? backupBuild({ keys: lsKeys, get: rawGet }, now) : null; },
    parse: backupParse,
    summary: backupSummary,
    // without localStorage nothing written now would survive the reload that follows
    restore: function (data, io) {
      if (!io && !lsOk) return { ok: false, error: 'storage' };
      var r = backupRestore(data, io || strictIo);
      // this page's memory is the old profile too, until the reload the caller does next
      if (r.ok && !io) frozen = true;
      return r;
    },
    recovery: restoreRecovery,
    fileName: function (d) { return 'chogan-progress-' + dateKey(d) + '.json'; }
  };

  /* ------------------------------------------------------- کمکی‌ها */

  Chogan.flag = function (cc) {
    if (!cc || cc.length !== 2) return '';
    var A = 0x1F1E6;
    var up = cc.toUpperCase();
    return String.fromCodePoint(A + up.charCodeAt(0) - 65) + String.fromCodePoint(A + up.charCodeAt(1) - 65);
  };

  // ISO 3166-1 countries plus Kosovo (XK). The profile asked for a two-letter code
  // in a text box, and the owner never set his because it was not clear what to
  // type (#293); a list of names in the app's language replaces it.
  var COUNTRY_CODES = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ');
  // [{ code, name }] sorted by name in the current language. Without
  // Intl.DisplayNames (old WebViews) the code stands in for the name.
  Chogan.countries = function () {
    var tag = localeOf(state.settings.lang).tag, names = null;
    try { names = new Intl.DisplayNames([tag], { type: 'region' }); } catch (e) { names = null; }
    return COUNTRY_CODES.map(function (c) {
      var n = names ? names.of(c) : c;
      return { code: c, name: n || c };
    }).sort(function (a, b) { return a.name.localeCompare(b.name, tag); });
  };

  Chogan.hasResume = function (gameId) {
    var s = Chogan.storage(gameId).get('session', null);
    return !!(s && s.inProgress);
  };

  // کلید برگرداندن، یک جا برای همه‌ی بازی‌ها: U یا Ctrl+Z (روی مک Cmd+Z).
  // بیشتر بازی‌ها فقط U را می‌شناختند (#111). با چیدمان فارسی e.key می‌شود «ع» یا
  // «ظ»، پس وقتی کلید حرف لاتین نیست جای فیزیکی‌اش (e.code) ملاک است.
  // Ctrl+Shift+Z در بیشتر برنامه‌ها «دوباره انجام بده» است و برنمی‌گرداند.
  // A letter shortcut on any layout (#341). On the Persian layout F types «ب», so
  // comparing e.key with 'f' never matched. The physical key (e.code) counts only
  // when the typed character is not a Latin letter, so AZERTY's q key is not A.
  Chogan.keyIs = function (e, letter) {
    var key = (e && e.key) || '';
    if (/^[a-z]$/i.test(key)) return key.toLowerCase() === letter;
    return !!e && e.code === 'Key' + letter.toUpperCase();
  };

  // #1822: F toggles fullscreen on the menu and in games (a Chromebook has no F11). Games
  // that type letters or own the F key stay out, or typing an F would flip the window: the
  // list is by game folder, and an unlisted game that ever claims F with preventDefault is
  // left alone too. Same letter test as the other shortcuts (#341, the Persian layout types ب).
  var F_KEY_OFF = ['chess', 'corners', 'fiveletters', 'flood', 'minesweeper', 'petals', 'tangram',
    'wordfall', 'hamlet', 'piano', 'crossword', 'morse', 'wordsearch', 'wordorbit'];
  Chogan.fullscreenKey = function (e) {
    if (!e || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.repeat) return false;
    if (!Chogan.keyIs(e, 'f')) return false;
    var m = /\/games\/([^\/]+)\//.exec(global.location ? global.location.pathname : '');
    if (m && F_KEY_OFF.indexOf(m[1]) >= 0) return false;
    var t = e.target;
    if (t && t.nodeType === 1 && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return false;
    if (document.querySelector('.ch-scrim') || !Chogan.fullscreen.available()) return false;
    e.preventDefault();
    var p = Chogan.fullscreen.toggle();
    if (p && p.catch) p.catch(function () { /* the browser said no */ });
    return true;
  };
  // bubble phase on window: a game's own handler on document runs first and can claim F
  global.addEventListener('keydown', function (e) { Chogan.fullscreenKey(e); });

  // #1715: «?» (also the Persian «؟») and F1 open the game's help once, from here, so no game
  // copies it. The game bar's help button is the one thing every game already has; the key
  // clicks it. A window already open keeps the key (Escape closes it), and typing in a field
  // is left alone, or a «?» in a name box would pop the rules up.
  var helpButton = null;
  Chogan.helpKey = function (e) {
    if (!e || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return false;
    var f1 = e.key === 'F1';
    if (!f1 && e.key !== '?' && e.key !== '\u061F') return false;
    // the browser's own help page must never open over a game
    if (f1) e.preventDefault();
    if (e.repeat) return false;
    var t = e.target;
    if (!f1 && t && t.nodeType === 1 && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return false;
    if (!helpButton || !helpButton.isConnected || document.querySelector('.ch-scrim')) return false;
    e.preventDefault();
    helpButton.click();
    return true;
  };
  document.addEventListener('keydown', function (e) { Chogan.helpKey(e); });

  Chogan.undoKey = function (e) {
    if (!e || e.altKey) return false;
    var key = e.key || '';
    var k = /^[a-z]$/i.test(key) ? key.toLowerCase()
      : (e.code === 'KeyZ' ? 'z' : (e.code === 'KeyU' ? 'u' : ''));
    if (e.ctrlKey || e.metaKey) return k === 'z' && !e.shiftKey;
    return k === 'u';
  };

  Chogan.version = (global.APP_VERSION || '0.0.0');
  // The Android app's own build and store page (#1023). APP_VERSION is the bundled games'
  // version, which in Chogan Plus is not the app's, and the web's update check needs a
  // service worker the WebView does not have. Null on the web and in older APKs.
  Chogan.appInfo = function (raw) {
    var o;
    try { o = JSON.parse(raw); } catch (e) { return null; }
    if (!o || !/^\d+\.\d+\.\d+/.test(o.version || '') || !/^[\w.]+$/.test(o.pkg || '')) return null;
    var inst = String(o.installer || '');
    var play = 'https://play.google.com/store/apps/details?id=' + o.pkg;
    o.store = /fdroid/i.test(inst) ? 'https://f-droid.org/packages/' + o.pkg + '/'
      : inst === 'com.android.vending' || /\.choganplus$/.test(o.pkg) ? play
      : 'https://github.com/choganhq/chogan/releases/latest';
    return o;
  };
  Chogan.app = null;
  try { if (global.ChoganApp && typeof global.ChoganApp.info === 'function') Chogan.app = Chogan.appInfo(global.ChoganApp.info()); } catch (e) { /* no build info: the row stays as on the web */ }
  // Bug fixes reach the web without a new version, so a screenshot of the
  // profile could not tell whether a fix was in it (#370, #387). The commit is
  // stamped only on the published build; elsewhere this stays empty.
  Chogan.commit = /^[0-9a-f]{40}$/.test(global.APP_COMMIT || '') ? global.APP_COMMIT : '';
  Chogan.build = Chogan.commit.slice(0, 7);
  // When this build reached the player: the web deploy's stamp, else the release day
  // the Android app ships with (#659). Empty when neither is a valid time.
  Chogan.builtAt = [global.APP_DEPLOYED_AT, global.APP_RELEASED].filter(function (v) { return !!parseWhen(v); })[0] || '';

  // برای تست‌های خودکار در نود
  if (typeof module !== 'undefined' && module.exports) module.exports = Chogan;
  global.Chogan = Chogan;
})(typeof window !== 'undefined' ? window : globalThis);
