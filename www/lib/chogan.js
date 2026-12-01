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

  function lsKeys() {
    var out = [];
    try {
      if (lsOk) for (var i = 0; i < global.localStorage.length; i++) out.push(global.localStorage.key(i));
    } catch (e) { /* بی‌خیال */ }
    return out;
  }
  // Read before anything below writes a setting: a cloud restore in Chogan Plus (#702) is
  // only for an install that started with no progress at all.
  var FRESH = lsKeys().every(function (k) { return !k || k.indexOf(NS + '.') !== 0; });

  function rawGet(key) {
    try { return lsOk ? global.localStorage.getItem(key) : (memFallback[key] || null); }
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
  var DEVICE_KEYS = [NS + '.' + APP + '.installNo', RESTORE_MARK, RESTORE_UNDO];
  function deviceKey(k) { return DEVICE_KEYS.indexOf(k) >= 0; }
  var frozen = false;

  function restoreUndo() {
    if (!lsOk) return 'none';
    var ls = global.localStorage, raw, j = null;
    try { raw = ls.getItem(RESTORE_UNDO); } catch (e) { return 'none'; }
    if (raw === null) return 'none';
    try { j = JSON.parse(raw); } catch (e) { j = null; }
    try {
      if (j && j.keys && typeof j.keys === 'object') {
        var now = [];
        for (var i = 0; i < ls.length; i++) now.push(ls.key(i));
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
  var seenMark = (function () { try { return lsOk ? global.localStorage.getItem(RESTORE_MARK) : null; } catch (e) { return null; } })();
  // true once another page imported a file after this one loaded; reading the stamp on
  // every write covers the moment before the storage event arrives
  function restoredElsewhere() {
    if (frozen) return true;
    if (!lsOk) return false;
    var m;
    try { m = global.localStorage.getItem(RESTORE_MARK); } catch (e) { return false; }
    if (m !== seenMark) frozen = true;
    return frozen;
  }

  function rawSet(key, val) {
    if (restoredElsewhere()) return;
    memFallback[key] = val;
    try { if (lsOk) global.localStorage.setItem(key, val); } catch (e) { /* پر یا خصوصی */ }
  }
  function rawDel(key) {
    if (restoredElsewhere()) return;
    delete memFallback[key];
    try { if (lsOk) global.localStorage.removeItem(key); } catch (e) { /* بی‌خیال */ }
  }
  if (global.addEventListener) {
    global.addEventListener('storage', function (e) {
      if (e && e.key === RESTORE_MARK && restoredElsewhere()) global.location.reload();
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
        try {
          if (lsOk) {
            for (var i = 0; i < global.localStorage.length; i++) {
              var k = global.localStorage.key(i);
              if (k && k.indexOf(pre) === 0) return true;
            }
          }
        } catch (e) { /* unreadable storage: fall through to the memory copy */ }
        for (var m in memFallback) if (m.indexOf(pre) === 0) return true;
        return false;
      },
      // پاک کردن کامل داده‌ی همین بازی. فقط از تنظیمات صدا زده می‌شود.
      wipe: function () {
        var keys = [];
        try {
          if (lsOk) {
            for (var i = 0; i < global.localStorage.length; i++) {
              var k = global.localStorage.key(i);
              if (k && k.indexOf(pre) === 0) keys.push(k);
            }
          }
        } catch (e) { /* بی‌خیال */ }
        for (var m in memFallback) if (m.indexOf(pre) === 0) keys.push(m);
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
  var SCHEMA = 2;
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
      return 'en';
    } catch (e) { return 'fa'; }
  }

  var DEFAULT_SETTINGS = {
    lang: deviceLang(),
    theme: 'auto',   // auto | light | dark
    motion: 'auto',  // auto | on | off: Auto follows the system, On ignores its reduce-motion flag (#881)
    sfx: true,
    music: true,
    haptics: true,
    keepAwake: true,     // keep the screen on while a game is open (#1137)
    cardBack: 'carpet',  // carpet | termeh, shared by every card game (#181)
    cardSpeed: 'normal', // slow | normal | fast: the pace of every card game (#425)
    pinned: [],          // game ids pinned to the top of the menu, in pin order (#193)
    colors: 'default',   // one of COLOR_THEMES, the app's colour theme (#875)
    pattern: 'dots'      // one of MENU_PATTERNS, the faint pattern behind the menu (#883)
  };
  // the ids of the [data-colors] palettes in chogan.css; the first is the default
  var COLOR_THEMES = ['default', 'paper', 'slate', 'forest', 'rose', 'contrast'];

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
    { code: 'pt', label: 'Português', dir: 'ltr', tag: 'pt-BR',   date: 'pt-BR' }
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
      appName: 'چوگان', home: 'خانه', daily: 'روزانه', league: 'لیگ',
      achievements: 'دستاوردها', profile: 'پروفایل', settings: 'تنظیمات',
      play: 'بازی', resume: 'ادامه', newGame: 'بازی تازه', again: 'دوباره',
      cardBack: 'پشت کارت', backCarpet: 'قالی', backTermeh: 'ترمه', cardSpeed: 'سرعت بازی', speedSlow: 'آرام', speedNormal: 'معمولی', speedFast: 'تند',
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
      colors: 'رنگ‌بندی', colorsDefault: 'پیش‌فرض', colorsPaper: 'کاغذ کاهی', colorsSlate: 'خاکستری سرد', colorsForest: 'جنگل', colorsRose: 'گلبهی', colorsContrast: 'کنتراست بالا',
      pattern: 'پس‌زمینه‌ی منو', patternNone: 'ساده', patternDots: 'نقطه‌ها', patternStripes: 'راه‌راه', patternLattice: 'شبکه‌ی مورب', patternGrid: 'شطرنجی', patternWaves: 'موج', patternRings: 'حلقه‌ها',
      sfx: 'افکت صوتی', music: 'موسیقی', haptics: 'لرزش', keepAwake: 'روشن ماندن صفحه',
      resetGame: 'بازنشانی داده‌ی بازی', resetAsk: 'داده‌ی این بازی کامل پاک شود؟',
      resetWarn: 'این کار برگشت ندارد.', resetDone: 'پاک شد',
      about: 'درباره', version: 'نسخه', commitHash: 'کامیت', source: 'کد منبع', license: 'مجوز',
      issuesList: 'گزارش‌ها و پیشنهادها', reportForm: 'گزارش مشکل یا پیشنهاد', reportNote: 'فرم ما در مرورگر باز می‌شود و گزارش یا پیشنهادت را برایمان ثبت می‌کند.',
      aboutText: 'رایگان، متن‌باز، بدون تبلیغ، بدون ردیاب، کاملاً آفلاین.',
      appNamePlus: 'چوگان پلاس', aboutTextPlus: 'رایگان، بدون تبلیغ، بدون خرید درون‌برنامه‌ای. همه‌ی بازی‌ها بدون اینترنت هم کار می‌کنند.',
      name: 'نام', country: 'کشور', optional: 'اختیاری',
      hint: 'راهنمایی', hints: 'راهنمایی', notEnoughCoins: 'سکه کافی نداری', hintUsed: 'راهنمایی گرفتی',
      coinsEarned: 'سکه گرفتی', playToEarn: 'یک دور بازی کن تا سکه بگیری',
      keyboard: 'کیبورد', difficulty: 'سختی',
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
      appName: 'Chogan', home: 'Home', daily: 'Daily', league: 'League',
      achievements: 'Awards', profile: 'Profile', settings: 'Settings',
      play: 'Play', resume: 'Resume', newGame: 'New game', again: 'Again',
      cardBack: 'Card back', backCarpet: 'Carpet', backTermeh: 'Termeh', cardSpeed: 'Speed', speedSlow: 'Slow', speedNormal: 'Normal', speedFast: 'Fast',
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
      colors: 'Colours', colorsDefault: 'Default', colorsPaper: 'Warm paper', colorsSlate: 'Cool slate', colorsForest: 'Forest', colorsRose: 'Rose', colorsContrast: 'High contrast',
      pattern: 'Menu background', patternNone: 'Plain', patternDots: 'Dots', patternStripes: 'Stripes', patternLattice: 'Lattice', patternGrid: 'Grid', patternWaves: 'Waves', patternRings: 'Rings',
      sfx: 'Sound effects', music: 'Music', haptics: 'Vibration', keepAwake: 'Keep screen on',
      resetGame: 'Reset game data', resetAsk: 'Erase all data for this game?',
      resetWarn: 'This cannot be undone.', resetDone: 'Erased',
      about: 'About', version: 'Version', source: 'Source code', commitHash: 'commit', license: 'License',
      issuesList: 'Reports and suggestions', reportForm: 'Report a problem or idea', reportNote: 'Our form opens in the browser and sends us your report or idea.',
      aboutText: 'Free, open source, no ads, no trackers, fully offline.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Free, no ads, no in-app purchases. Every game also works offline.',
      name: 'Name', country: 'Country', optional: 'optional',
      hint: 'Hint', hints: 'Hints', notEnoughCoins: 'Not enough coins', hintUsed: 'Hint used',
      coinsEarned: 'coins earned', playToEarn: 'Play a round to earn coins',
      keyboard: 'Keyboard', difficulty: 'Difficulty',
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
      appName: 'Chogan', home: 'Główna', daily: 'Dziennie', league: 'Liga',
      achievements: 'Osiągnięcia', profile: 'Profil', settings: 'Ustawienia',
      play: 'Graj', resume: 'Wznów', newGame: 'Nowa gra', again: 'Jeszcze raz',
      cardBack: 'Rewers karty', backCarpet: 'Dywan', backTermeh: 'Termeh', cardSpeed: 'Prędkość', speedSlow: 'Wolno', speedNormal: 'Normalnie', speedFast: 'Szybko',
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
      colors: 'Kolorystyka', colorsDefault: 'Domyślny', colorsPaper: 'Ciepły papier', colorsSlate: 'Chłodny łupek', colorsForest: 'Las', colorsRose: 'Róż', colorsContrast: 'Wysoki kontrast',
      pattern: 'Tło menu', patternNone: 'Gładkie', patternDots: 'Kropki', patternStripes: 'Paski', patternLattice: 'Kratka ukośna', patternGrid: 'Siatka', patternWaves: 'Fale', patternRings: 'Kółka',
      sfx: 'Efekty dźwiękowe', music: 'Muzyka', haptics: 'Wibracje', keepAwake: 'Nie wygaszaj ekranu',
      resetGame: 'Resetuj dane gry', resetAsk: 'Usunąć wszystkie dane tej gry?',
      resetWarn: 'Tej operacji nie można cofnąć.', resetDone: 'Usunięto',
      about: 'O aplikacji', version: 'Wersja', source: 'Kod źródłowy', commitHash: 'commit', license: 'Licencja',
      issuesList: 'Zgłoszenia i pomysły', reportForm: 'Zgłoś problem lub pomysł', reportNote: 'Nasz formularz otwiera się w przeglądarce i przekazuje nam twoje zgłoszenie lub pomysł.',
      aboutText: 'Darmowa, otwartoźródłowa, bez reklam, bez śledzenia, w pełni offline.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Darmowa, bez reklam, bez zakupów w aplikacji. Wszystkie gry działają też offline.',
      name: 'Nazwa', country: 'Kraj', optional: 'opcjonalnie',
      hint: 'Wskazówka', hints: 'Wskazówki', notEnoughCoins: 'Za mało monet', hintUsed: 'Użyto wskazówki',
      coinsEarned: 'zdobyte monety', playToEarn: 'Zagraj rundę, aby zdobyć monety',
      keyboard: 'Klawiatura', difficulty: 'Poziom trudności',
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
      appName: 'Chogan', home: 'Accueil', daily: 'Défi', league: 'Ligue',
      achievements: 'Trophées', profile: 'Profil', settings: 'Réglages',
      play: 'Jouer', resume: 'Reprendre', newGame: 'Nouvelle partie', again: 'Rejouer',
      cardBack: 'Dos des cartes', backCarpet: 'Tapis', backTermeh: 'Termeh', cardSpeed: 'Vitesse', speedSlow: 'Lente', speedNormal: 'Normale', speedFast: 'Rapide',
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
      colors: 'Couleurs', colorsDefault: 'Par défaut', colorsPaper: 'Papier chaud', colorsSlate: 'Ardoise', colorsForest: 'Forêt', colorsRose: 'Rose', colorsContrast: 'Contraste élevé',
      pattern: 'Fond du menu', patternNone: 'Uni', patternDots: 'Points', patternStripes: 'Rayures', patternLattice: 'Treillis', patternGrid: 'Quadrillage', patternWaves: 'Vagues', patternRings: 'Anneaux',
      sfx: 'Effets sonores', music: 'Musique', haptics: 'Vibrations', keepAwake: 'Garder l\'écran allumé',
      resetGame: 'Effacer les données du jeu', resetAsk: 'Effacer toutes les données de ce jeu ?',
      resetWarn: 'Impossible de revenir en arrière.', resetDone: 'Effacé',
      about: 'À propos', version: 'Version', source: 'Code source', commitHash: 'commit', license: 'Licence',
      issuesList: 'Signalements et idées', reportForm: 'Signaler un problème ou une idée', reportNote: 'Notre formulaire s’ouvre dans le navigateur et nous envoie ton signalement ou ton idée.',
      aboutText: 'Gratuit, libre, sans pub, sans pisteurs, entièrement hors ligne.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Gratuit, sans pub, sans achats intégrés. Tous les jeux marchent aussi hors ligne.',
      name: 'Nom', country: 'Pays', optional: 'facultatif',
      hint: 'Indice', hints: 'Indices', notEnoughCoins: 'Pas assez de pièces', hintUsed: 'Indice utilisé',
      coinsEarned: 'pièces gagnées', playToEarn: 'Joue une partie pour gagner des pièces',
      keyboard: 'Clavier', difficulty: 'Difficulté',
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
      appName: 'Chogan', home: 'الرئيسية', daily: 'يومي', league: 'الدوري',
      achievements: 'الجوائز', profile: 'الملف', settings: 'الإعدادات',
      play: 'العب', resume: 'تابع', newGame: 'لعبة جديدة', again: 'مرة أخرى',
      cardBack: 'ظهر الورق', backCarpet: 'سجادة', backTermeh: 'ترمه', cardSpeed: 'السرعة', speedSlow: 'بطيء', speedNormal: 'عادي', speedFast: 'سريع',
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
      colors: 'الألوان', colorsDefault: 'افتراضي', colorsPaper: 'ورق دافئ', colorsSlate: 'أردوازي بارد', colorsForest: 'غابة', colorsRose: 'وردي', colorsContrast: 'تباين عالٍ',
      pattern: 'خلفية القائمة', patternNone: 'سادة', patternDots: 'نقاط', patternStripes: 'خطوط', patternLattice: 'شبكة مائلة', patternGrid: 'مربعات', patternWaves: 'أمواج', patternRings: 'حلقات',
      sfx: 'المؤثرات الصوتية', music: 'الموسيقى', haptics: 'الاهتزاز', keepAwake: 'إبقاء الشاشة مضاءة',
      resetGame: 'مسح بيانات اللعبة', resetAsk: 'أتمسح كل بيانات هذه اللعبة؟',
      resetWarn: 'لا يمكن التراجع عن هذا.', resetDone: 'مُسحت',
      about: 'حول', version: 'الإصدار', source: 'الشيفرة المصدرية', commitHash: 'commit', license: 'الرخصة',
      issuesList: 'البلاغات والاقتراحات', reportForm: 'أبلغ عن مشكلة أو فكرة', reportNote: 'يُفتح نموذجنا في المتصفح ويرسل إلينا بلاغك أو فكرتك.',
      aboutText: 'مجاني، مفتوح المصدر، بلا إعلانات ولا تتبّع، ويعمل كليًا دون اتصال.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'مجاني، بلا إعلانات ولا مشتريات داخل التطبيق. كل الألعاب تعمل أيضًا دون اتصال.',
      name: 'الاسم', country: 'البلد', optional: 'اختياري',
      hint: 'تلميح', hints: 'التلميحات', notEnoughCoins: 'لا تكفي العملات', hintUsed: 'استُخدم تلميح',
      coinsEarned: 'عملة مكتسبة', playToEarn: 'العب جولة لتربح عملات',
      keyboard: 'لوحة المفاتيح', difficulty: 'الصعوبة',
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
      appName: 'Chogan', home: 'होम', daily: 'रोज़ाना', league: 'लीग',
      achievements: 'पुरस्कार', profile: 'प्रोफ़ाइल', settings: 'सेटिंग्स',
      play: 'खेलें', resume: 'जारी रखें', newGame: 'नया खेल', again: 'फिर खेलें',
      cardBack: 'पत्तों की पीठ', backCarpet: 'क़ालीन', backTermeh: 'तिरमा', cardSpeed: 'गति', speedSlow: 'धीमी', speedNormal: 'सामान्य', speedFast: 'तेज़',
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
      colors: 'रंग-योजना', colorsDefault: 'सामान्य', colorsPaper: 'गर्म काग़ज़', colorsSlate: 'ठंडा स्लेटी', colorsForest: 'जंगल', colorsRose: 'गुलाबी', colorsContrast: 'उच्च कंट्रास्ट',
      pattern: 'मेनू की पृष्ठभूमि', patternNone: 'सादा', patternDots: 'बिंदु', patternStripes: 'धारियाँ', patternLattice: 'तिरछी जाली', patternGrid: 'चौखाना', patternWaves: 'लहरें', patternRings: 'छल्ले',
      sfx: 'ध्वनि प्रभाव', music: 'संगीत', haptics: 'कंपन', keepAwake: 'स्क्रीन चालू रखें',
      resetGame: 'खेल का डेटा मिटाएँ', resetAsk: 'इस खेल का सारा डेटा मिटा दें?',
      resetWarn: 'यह वापस नहीं हो सकता।', resetDone: 'मिटा दिया',
      about: 'परिचय', version: 'संस्करण', source: 'सोर्स कोड', commitHash: 'कमिट', license: 'लाइसेंस',
      issuesList: 'शिकायतें और सुझाव', reportForm: 'समस्या या सुझाव भेजें', reportNote: 'हमारा फ़ॉर्म ब्राउज़र में खुलता है और आपकी शिकायत या सुझाव हम तक पहुँचाता है।',
      aboutText: 'मुफ़्त, ओपन सोर्स, बिना विज्ञापन, बिना ट्रैकर, पूरी तरह ऑफ़लाइन।',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'मुफ़्त, बिना विज्ञापन, बिना इन-ऐप ख़रीद। हर खेल ऑफ़लाइन भी चलता है।',
      name: 'नाम', country: 'देश', optional: 'वैकल्पिक',
      hint: 'संकेत', hints: 'संकेत', notEnoughCoins: 'सिक्के कम हैं', hintUsed: 'संकेत लिया',
      coinsEarned: 'सिक्के मिले', playToEarn: 'सिक्के कमाने के लिए एक दौर खेलें',
      keyboard: 'कीबोर्ड', difficulty: 'कठिनाई',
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
      appName: 'Chogan', home: 'Главная', daily: 'Задание дня', league: 'Лига',
      achievements: 'Награды', profile: 'Профиль', settings: 'Настройки',
      play: 'Играть', resume: 'Продолжить', newGame: 'Новая игра', again: 'Ещё раз',
      cardBack: 'Рубашка карт', backCarpet: 'Ковёр', backTermeh: 'Терме', cardSpeed: 'Скорость', speedSlow: 'Медленно', speedNormal: 'Обычно', speedFast: 'Быстро',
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
      colors: 'Цвета', colorsDefault: 'Стандарт', colorsPaper: 'Тёплая бумага', colorsSlate: 'Холодный сланец', colorsForest: 'Лес', colorsRose: 'Роза', colorsContrast: 'Высокий контраст',
      pattern: 'Фон меню', patternNone: 'Без узора', patternDots: 'Точки', patternStripes: 'Полосы', patternLattice: 'Решётка', patternGrid: 'Сетка', patternWaves: 'Волны', patternRings: 'Кольца',
      sfx: 'Звуки', music: 'Музыка', haptics: 'Вибрация', keepAwake: 'Не гасить экран',
      resetGame: 'Сбросить данные игры', resetAsk: 'Стереть все данные этой игры?',
      resetWarn: 'Это нельзя отменить.', resetDone: 'Стёрто',
      about: 'О приложении', version: 'Версия', source: 'Исходный код', commitHash: 'коммит', license: 'Лицензия',
      issuesList: 'Отчёты и предложения', reportForm: 'Сообщить о проблеме или идее', reportNote: 'Наша форма откроется в браузере и отправит нам ваш отчёт или идею.',
      aboutText: 'Бесплатно, открытый код, без рекламы, без трекеров, полностью офлайн.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Бесплатно, без рекламы и встроенных покупок. Все игры работают и офлайн.',
      name: 'Имя', country: 'Страна', optional: 'необязательно',
      hint: 'Подсказка', hints: 'Подсказки', notEnoughCoins: 'Не хватает монет', hintUsed: 'Подсказка использована',
      coinsEarned: 'получено монет', playToEarn: 'Сыграйте партию, чтобы получить монеты',
      keyboard: 'Клавиатура', difficulty: 'Сложность',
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
      appName: 'Chogan', home: 'Início', daily: 'Diário', league: 'Liga',
      achievements: 'Conquistas', profile: 'Perfil', settings: 'Configurações',
      play: 'Jogar', resume: 'Continuar', newGame: 'Novo jogo', again: 'De novo',
      cardBack: 'Verso das cartas', backCarpet: 'Tapete', backTermeh: 'Termeh', cardSpeed: 'Velocidade', speedSlow: 'Lenta', speedNormal: 'Normal', speedFast: 'Rápida',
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
      colors: 'Cores', colorsDefault: 'Padrão', colorsPaper: 'Papel quente', colorsSlate: 'Ardósia fria', colorsForest: 'Floresta', colorsRose: 'Rosa', colorsContrast: 'Alto contraste',
      pattern: 'Fundo do menu', patternNone: 'Liso', patternDots: 'Bolinhas', patternStripes: 'Listras', patternLattice: 'Treliça', patternGrid: 'Grade', patternWaves: 'Ondas', patternRings: 'Anéis',
      sfx: 'Efeitos sonoros', music: 'Música', haptics: 'Vibração', keepAwake: 'Manter a tela ligada',
      resetGame: 'Apagar dados do jogo', resetAsk: 'Apagar todos os dados deste jogo?',
      resetWarn: 'Isso não pode ser desfeito.', resetDone: 'Apagado',
      about: 'Sobre', version: 'Versão', source: 'Código-fonte', commitHash: 'commit', license: 'Licença',
      issuesList: 'Relatos e sugestões', reportForm: 'Relatar um problema ou ideia', reportNote: 'Nosso formulário abre no navegador e nos envia seu relato ou ideia.',
      aboutText: 'Grátis, código aberto, sem anúncios, sem rastreadores, totalmente offline.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Grátis, sem anúncios, sem compras no app. Todos os jogos também funcionam offline.',
      name: 'Nome', country: 'País', optional: 'opcional',
      hint: 'Dica', hints: 'Dicas', notEnoughCoins: 'Moedas insuficientes', hintUsed: 'Dica usada',
      coinsEarned: 'moedas ganhas', playToEarn: 'Jogue uma partida para ganhar moedas',
      keyboard: 'Teclado', difficulty: 'Dificuldade',
      fullscreen: 'Tela cheia', exitFullscreen: 'Sair da tela cheia',
      easy: 'Fácil', medium: 'Médio', hard: 'Difícil', expert: 'Especialista',
      today: 'Hoje', dailyDone: 'Feito hoje', dailyOpen: 'Ainda não jogado',
      emptyDaily: 'Nada registrado neste dia', noAchievements: 'Nenhuma conquista ainda',
      sun: 'D', mon: 'S', tue: 'T', wed: 'Q', thu: 'Q', fri: 'S', sat: 'S',
      unlocks: 'Temas e personagens', unlockCost: 'Desbloquear', owned: 'Desbloqueado', apply: 'Escolher',
      tutorial: 'Como jogar', gotIt: 'Entendi', stars: 'estrelas'
    },
    zh: {
      pnSeat: '玩家{n}', pnRename: '玩家{n}的名字', pnShared: '这个名字会在所有游戏中用于这个座位。',
      appName: 'Chogan', home: '主页', daily: '每日', league: '联赛',
      achievements: '成就', profile: '个人', settings: '设置',
      play: '开始', resume: '继续', newGame: '新游戏', again: '再来一局',
      cardBack: '牌背', backCarpet: '波斯地毯', backTermeh: '波斯织锦', cardSpeed: '速度', speedSlow: '慢', speedNormal: '正常', speedFast: '快',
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
      colors: '配色', colorsDefault: '默认', colorsPaper: '暖纸', colorsSlate: '冷石板', colorsForest: '森林', colorsRose: '玫瑰', colorsContrast: '高对比度',
      pattern: '菜单背景', patternNone: '纯色', patternDots: '圆点', patternStripes: '条纹', patternLattice: '斜格', patternGrid: '方格', patternWaves: '波浪', patternRings: '圆环',
      sfx: '音效', music: '音乐', haptics: '振动', keepAwake: '保持屏幕常亮',
      resetGame: '重置游戏数据', resetAsk: '确定清除这个游戏的全部数据？',
      resetWarn: '此操作无法撤销。', resetDone: '已清除',
      about: '关于', version: '版本', commitHash: '提交', source: '源代码', license: '许可协议',
      issuesList: '问题与建议列表', reportForm: '报告问题或提出建议', reportNote: '我们的表单会在浏览器中打开，把你的报告或建议发给我们。',
      aboutText: '免费、开源、无广告、无追踪，完全离线。',
      appNamePlus: 'Chogan Plus', aboutTextPlus: '免费、无广告、无内购。所有游戏也可离线游玩。',
      name: '名字', country: '国家', optional: '可选',
      hint: '提示', hints: '提示', notEnoughCoins: '金币不足', hintUsed: '已使用提示',
      coinsEarned: '获得金币', playToEarn: '玩一局即可获得金币',
      keyboard: '键盘', difficulty: '难度',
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
      appName: 'Chogan', home: 'Start', daily: 'Täglich', league: 'Liga',
      achievements: 'Erfolge', profile: 'Profil', settings: 'Einstellungen',
      play: 'Spielen', resume: 'Weiter', newGame: 'Neues Spiel', again: 'Nochmal',
      cardBack: 'Kartenrücken', backCarpet: 'Teppich', backTermeh: 'Termeh-Brokat', cardSpeed: 'Tempo', speedSlow: 'Langsam', speedNormal: 'Normal', speedFast: 'Schnell',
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
      colors: 'Farbschema', colorsDefault: 'Standard', colorsPaper: 'Warmes Papier', colorsSlate: 'Kühler Schiefer', colorsForest: 'Wald', colorsRose: 'Rosé', colorsContrast: 'Hoher Kontrast',
      pattern: 'Menühintergrund', patternNone: 'Schlicht', patternDots: 'Punkte', patternStripes: 'Streifen', patternLattice: 'Gitter schräg', patternGrid: 'Karo', patternWaves: 'Wellen', patternRings: 'Ringe',
      sfx: 'Soundeffekte', music: 'Musik', haptics: 'Vibration', keepAwake: 'Bildschirm anlassen',
      resetGame: 'Spieldaten zurücksetzen', resetAsk: 'Alle Daten dieses Spiels löschen?',
      resetWarn: 'Das lässt sich nicht rückgängig machen.', resetDone: 'Gelöscht',
      about: 'Über', version: 'Version', source: 'Quellcode', commitHash: 'Commit', license: 'Lizenz',
      issuesList: 'Meldungen und Vorschläge', reportForm: 'Problem oder Idee melden', reportNote: 'Unser Formular öffnet sich im Browser und schickt uns deine Meldung oder Idee.',
      aboutText: 'Kostenlos, Open Source, ohne Werbung, ohne Tracker, komplett offline.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Kostenlos, ohne Werbung, ohne In-App-Käufe. Alle Spiele laufen auch offline.',
      name: 'Name', country: 'Land', optional: 'optional',
      hint: 'Tipp', hints: 'Tipps', notEnoughCoins: 'Nicht genug Münzen', hintUsed: 'Tipp genutzt',
      coinsEarned: 'Münzen verdient', playToEarn: 'Spiel eine Runde, um Münzen zu verdienen',
      keyboard: 'Tastatur', difficulty: 'Schwierigkeit',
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
      appName: 'Chogan', home: 'Inicio', daily: 'Diario', league: 'Liga',
      achievements: 'Logros', profile: 'Perfil', settings: 'Ajustes',
      play: 'Jugar', resume: 'Seguir', newGame: 'Nueva partida', again: 'Otra vez',
      cardBack: 'Reverso', backCarpet: 'Alfombra', backTermeh: 'Termeh', cardSpeed: 'Velocidad', speedSlow: 'Lenta', speedNormal: 'Normal', speedFast: 'Rápida',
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
      colors: 'Colores', colorsDefault: 'Predeterminado', colorsPaper: 'Papel cálido', colorsSlate: 'Pizarra fría', colorsForest: 'Bosque', colorsRose: 'Rosa', colorsContrast: 'Alto contraste',
      pattern: 'Fondo del menú', patternNone: 'Liso', patternDots: 'Puntos', patternStripes: 'Rayas', patternLattice: 'Celosía', patternGrid: 'Cuadrícula', patternWaves: 'Ondas', patternRings: 'Anillos',
      sfx: 'Efectos de sonido', music: 'Música', haptics: 'Vibración', keepAwake: 'Mantener la pantalla encendida',
      resetGame: 'Borrar datos del juego', resetAsk: '¿Borrar todos los datos de este juego?',
      resetWarn: 'No se puede deshacer.', resetDone: 'Borrado',
      about: 'Acerca de', version: 'Versión', commitHash: 'commit', source: 'Código fuente', license: 'Licencia',
      issuesList: 'Incidencias y sugerencias', reportForm: 'Informar de un problema o idea', reportNote: 'Nuestro formulario se abre en el navegador y nos envía tu informe o idea.',
      aboutText: 'Gratis, de código abierto, sin anuncios, sin rastreadores, totalmente sin conexión.',
      appNamePlus: 'Chogan Plus', aboutTextPlus: 'Gratis, sin anuncios, sin compras dentro de la app. Todos los juegos funcionan también sin conexión.',
      name: 'Nombre', country: 'País', optional: 'opcional',
      hint: 'Pista', hints: 'Pistas', notEnoughCoins: 'No tienes monedas suficientes', hintUsed: 'Pista usada',
      coinsEarned: 'monedas ganadas', playToEarn: 'Juega una partida para ganar monedas',
      keyboard: 'Teclado', difficulty: 'Dificultad',
      fullscreen: 'Pantalla completa', exitFullscreen: 'Salir de pantalla completa',
      easy: 'Fácil', medium: 'Media', hard: 'Difícil', expert: 'Experto',
      today: 'Hoy', dailyDone: 'Hecho hoy', dailyOpen: 'Aún sin jugar',
      emptyDaily: 'No hay nada guardado para este día', noAchievements: 'Aún no tienes logros',
      sun: 'D', mon: 'L', tue: 'M', wed: 'X', thu: 'J', fri: 'V', sat: 'S',
      unlocks: 'Temas y personajes', unlockCost: 'Desbloquear', owned: 'Desbloqueado', apply: 'Elegir',
      tutorial: 'Cómo se juega', gotIt: 'Entendido', stars: 'estrellas'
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
    var h = Math.floor(mins / 60);
    return Chogan.num(h) + ' ' + Chogan.t('hours');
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
  };

  // Chrome on Android reports "reduce" when the system animation scale is 0, which some
  // people set only to make the phone snappier; the app then lost every animation (#881).
  // Auto keeps following the system, On and Off are the player's own word.
  Chogan.applyMotion = function () {
    var m = state.settings.motion;
    if (m === 'on' || m === 'off') document.documentElement.setAttribute('data-motion', m);
    else document.documentElement.removeAttribute('data-motion');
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

  var MOODS = {
    menu:        { root: 261.63, scale: [0, 2, 4, 7, 9], bpm: 68, pad: 'sine',     lead: 'triangle', chords: [0, 5, 3, 4], air: 0.22 },
    'tower-defence': { root: 196.00, scale: [0, 2, 3, 5, 7, 10], bpm: 92, pad: 'sawtooth', lead: 'square', chords: [0, 3, 5, 3], air: 0.16 },
    sudoku:      { root: 220.00, scale: [0, 2, 4, 7, 11], bpm: 58, pad: 'sine',     lead: 'sine',     chords: [0, 4, 5, 2], air: 0.26 },
    minesweeper: { root: 174.61, scale: [0, 3, 5, 7, 10], bpm: 74, pad: 'triangle', lead: 'triangle', chords: [0, 5, 2, 6], air: 0.2 },
    dots:        { root: 293.66, scale: [0, 2, 4, 7, 9], bpm: 104, pad: 'triangle', lead: 'square',   chords: [0, 3, 4, 5], air: 0.18 }
  };

  var music = { timer: null, mood: null, step: 0, next: 0, playing: false };

  function noteFreq(mood, degree, octave) {
    var sc = mood.scale;
    var i = ((degree % sc.length) + sc.length) % sc.length;
    var oct = octave + Math.floor(degree / sc.length);
    return mood.root * Math.pow(2, oct + sc[i] / 12);
  }

  function scheduleMusic() {
    if (!AC || !music.playing || !music.mood) return;
    var m = music.mood;
    var spb = 60 / m.bpm / 2;          // نیم‌ضرب
    var horizon = now() + 0.6;
    while (music.next < horizon) {
      var t = music.next;
      var bar = Math.floor(music.step / 8) % m.chords.length;
      var chord = m.chords[bar];
      var inBar = music.step % 8;

      if (inBar === 0) {
        // پد آرام
        [0, 2, 4].forEach(function (d, i) {
          var o = AC.createOscillator(), g = AC.createGain();
          o.type = m.pad;
          o.frequency.value = noteFreq(m, chord + d, i === 0 ? -1 : 0);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.06, t + 0.4);
          g.gain.linearRampToValueAtTime(0.0001, t + spb * 8);
          o.connect(g); g.connect(musBus);
          o.start(t); o.stop(t + spb * 8 + 0.1);
        });
      }
      // ملودی پراکنده
      if (inBar % 2 === 0 && Math.random() < 0.55) {
        var deg = chord + [0, 2, 4, 6][Math.floor(Math.random() * 4)];
        var o2 = AC.createOscillator(), g2 = AC.createGain();
        o2.type = m.lead;
        o2.frequency.value = noteFreq(m, deg, 1);
        g2.gain.setValueAtTime(0.0001, t);
        g2.gain.exponentialRampToValueAtTime(0.035, t + 0.02);
        g2.gain.exponentialRampToValueAtTime(0.0001, t + spb * 1.6);
        o2.connect(g2); g2.connect(musBus);
        o2.start(t); o2.stop(t + spb * 2);
      }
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
      music.mood = MOODS[moodName] || MOODS.menu;
      if (!state.settings.music || !audioReady) return;
      ensureAudio();
      if (!AC) return;
      if (AC.state === 'suspended') AC.resume();
      if (music.timer) clearInterval(music.timer);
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
    return pianoBus;
  }
  // #1159: on Android, fast playing crackled and cut out. Each note ran three oscillators,
  // three gains and its own filter, and held notes piled up past a hundred oscillators. A
  // note is now one oscillator whose wave carries the partials, and only a few ring. Ten,
  // one per finger; a note already let go is dropped before one whose key is still down,
  // or a held bass note went silent under a fast run.
  var PIANO_VOICES = 10;
  var pianoRinging = [];
  var pianoWave = null, pianoWaveOf = null;
  function pianoTimbre() {
    if (pianoWave && pianoWaveOf === AC) return pianoWave;
    // sine amplitudes of harmonics 1-5: the old triangle, plus its 2nd at 0.6 and 3rd at
    // 0.3 (strong upper partials, as a phone speaker hardly plays the low fundamentals)
    var imag = new Float32Array([0, 0.81, 0.6, 0.21, 0, 0.032]);
    pianoWave = AC.createPeriodicWave(new Float32Array(imag.length), imag, { disableNormalization: true });
    pianoWaveOf = AC;
    return pianoWave;
  }
  audioApi.piano = function (freq) {
    if (!state.settings.sfx || !(freq > 0)) return null;
    // The first key is pressed before the document's unlock listener has run (the canvas
    // sees the pointerdown first), so that note was silent. Every call comes from a key
    // press, which is a user gesture, so the context may be made right here.
    if (!AC) ensureAudio();
    if (!AC) return null;
    if (AC.state === 'suspended') AC.resume();
    var t0 = now();
    // a struck string: loud at once, then fading even while held; high notes fade sooner
    var life = Math.max(1.2, Math.min(4.5, 4.5 - Math.log(freq / 130) * 1.4));
    // #1019: the first voice struck at 0.2 and sank to a whisper by the time a held key was
    // a second old, so a Nokia X20 needed full volume to hear it. It now strikes harder and
    // fades to a fifth of the strike over the note's life, and only then to silence.
    var peak = 0.5;
    var env = AC.createGain(), rel = AC.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
    env.gain.exponentialRampToValueAtTime(peak * 0.6, t0 + 0.3);
    // #1114: the old tail held a fifth of the strike for seconds and then dropped to silence in
    // 0.3 s, which a held note heard as "lower, then it just stops". Each stage now keeps
    // falling and the last one is a slow fade, so no stretch is flat and no step is a cliff.
    env.gain.exponentialRampToValueAtTime(peak * 0.3, t0 + life * 0.6);
    env.gain.exponentialRampToValueAtTime(peak * 0.1, t0 + life);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + life + 0.8);
    // the release lives on its own gain so lifting a key never has to read back where the
    // decay had got to, which an AudioParam cannot report reliably
    rel.gain.setValueAtTime(1, t0);
    var osc = AC.createOscillator();
    osc.setPeriodicWave(pianoTimbre());
    osc.frequency.setValueAtTime(freq, t0);
    osc.start(t0);
    osc.stop(t0 + life + 0.85);
    osc.connect(env); env.connect(rel); rel.connect(pianoOut());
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
        } catch (e) { /* a note that already ended has nothing to release */ }
      },
      live: function () { return ends > now(); }
    };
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
        voice.cut(0.06, 0.4);
      }
    };
  };
  /* ==== PIANO VOICE END ==== */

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
    return { title: d[l] || d.en, sub: d['d' + l] || d.den };
  };

  var ACH = [
    { id: 'first-play',  icon: 'star',    fa: 'اولین قدم',        en: 'First step',        dfa: 'اولین بازی‌ات را انجام دادی',        den: 'Play your first game', zh: '第一步', dzh: '完成第一局游戏', de: 'Erster Schritt', dde: 'Spiel dein erstes Spiel', es: 'Primer paso', des: 'Juega tu primera partida', ar: 'الخطوة الأولى', dar: 'العب أول لعبة لك', hi: 'पहला क़दम', dhi: 'अपना पहला खेल खेलें', ru: 'Первый шаг', dru: 'Сыграйте первую игру', pt: 'Primeiro passo', dpt: 'Jogue sua primeira partida' },
    { id: 'play-10',     icon: 'star',    fa: 'ده تایی',          en: 'Ten rounds',        dfa: 'ده بازی انجام دادی',                den: 'Play 10 games', zh: '十局', dzh: '玩满十局', de: 'Zehn Runden', dde: 'Spiel 10 Spiele', es: 'Diez partidas', des: 'Juega 10 partidas', ar: 'عشر جولات', dar: 'العب 10 ألعاب', hi: 'दस दौर', dhi: '10 खेल खेलें', ru: 'Десять партий', dru: 'Сыграйте 10 партий', pt: 'Dez partidas', dpt: 'Jogue 10 partidas' },
    { id: 'play-50',     icon: 'medal',   fa: 'پنجاه تایی',       en: 'Fifty rounds',      dfa: 'پنجاه بازی انجام دادی',             den: 'Play 50 games', zh: '五十局', dzh: '玩满五十局', de: 'Fünfzig Runden', dde: 'Spiel 50 Spiele', es: 'Cincuenta partidas', des: 'Juega 50 partidas', ar: 'خمسون جولة', dar: 'العب 50 لعبة', hi: 'पचास दौर', dhi: '50 खेल खेलें', ru: 'Пятьдесят партий', dru: 'Сыграйте 50 партий', pt: 'Cinquenta partidas', dpt: 'Jogue 50 partidas' },
    { id: 'play-200',    icon: 'trophy',  fa: 'دویست تایی',       en: 'Two hundred',       dfa: 'دویست بازی انجام دادی',             den: 'Play 200 games', zh: '两百局', dzh: '玩满两百局', de: 'Zweihundert', dde: 'Spiel 200 Spiele', es: 'Doscientas', des: 'Juega 200 partidas', ar: 'مئتان', dar: 'العب 200 لعبة', hi: 'दो सौ', dhi: '200 खेल खेलें', ru: 'Двести', dru: 'Сыграйте 200 партий', pt: 'Duzentas', dpt: 'Jogue 200 partidas' },
    { id: 'sampler',     icon: 'palette', fa: 'همه‌چیزخور',       en: 'Sampler',           dfa: 'چهار بازی مختلف را امتحان کردی',     den: 'Try four different games', zh: '尝鲜者', dzh: '玩过四个不同的游戏', de: 'Probierer', dde: 'Probier vier verschiedene Spiele', es: 'Curioso', des: 'Prueba cuatro juegos distintos', ar: 'المتذوق', dar: 'جرّب أربع ألعاب مختلفة', hi: 'हर रंग चखा', dhi: 'चार अलग-अलग खेल आज़माएँ', ru: 'Дегустатор', dru: 'Попробуйте четыре разные игры', pt: 'Curioso', dpt: 'Experimente quatro jogos diferentes' },
    { id: 'coins-100',   icon: 'coin',    fa: 'صد سکه',           en: 'Hundred coins',     dfa: 'در مجموع صد سکه گرفتی',             den: 'Earn 100 coins in total', zh: '一百金币', dzh: '累计获得一百金币', de: 'Hundert Münzen', dde: 'Verdiene insgesamt 100 Münzen', es: 'Cien monedas', des: 'Gana 100 monedas en total', ar: 'مئة عملة', dar: 'اجمع 100 عملة إجمالًا', hi: 'सौ सिक्के', dhi: 'कुल 100 सिक्के कमाएँ', ru: 'Сто монет', dru: 'Заработайте всего 100 монет', pt: 'Cem moedas', dpt: 'Ganhe 100 moedas no total' },
    { id: 'coins-1000',  icon: 'coin',    fa: 'هزار سکه',         en: 'Thousand coins',    dfa: 'در مجموع هزار سکه گرفتی',           den: 'Earn 1000 coins in total', zh: '一千金币', dzh: '累计获得一千金币', de: 'Tausend Münzen', dde: 'Verdiene insgesamt 1000 Münzen', es: 'Mil monedas', des: 'Gana 1000 monedas en total', ar: 'ألف عملة', dar: 'اجمع 1000 عملة إجمالًا', hi: 'हज़ार सिक्के', dhi: 'कुल 1000 सिक्के कमाएँ', ru: 'Тысяча монет', dru: 'Заработайте всего 1000 монет', pt: 'Mil moedas', dpt: 'Ganhe 1000 moedas no total' },
    { id: 'daily-1',     icon: 'calendar',fa: 'اولین روزانه',     en: 'First daily',       dfa: 'اولین چالش روزانه را زدی',           den: 'Finish your first daily', zh: '首个每日', dzh: '完成第一个每日挑战', de: 'Erstes Tagesrätsel', dde: 'Schaff dein erstes Tagesrätsel', es: 'Primer reto diario', des: 'Completa tu primer reto diario', ar: 'أول تحدٍّ يومي', dar: 'أنهِ أول تحدٍّ يومي لك', hi: 'पहली चुनौती', dhi: 'अपनी पहली रोज़ की चुनौती पूरी करें', ru: 'Первое задание дня', dru: 'Выполните первое задание дня', pt: 'Primeiro diário', dpt: 'Conclua seu primeiro desafio diário' },
    { id: 'daily-25',    icon: 'calendar',fa: 'بیست‌وپنج روزانه', en: 'Daily regular',     dfa: 'بیست‌وپنج چالش روزانه زدی',          den: 'Finish 25 daily challenges', zh: '每日常客', dzh: '完成二十五个每日挑战', de: 'Stammgast', dde: 'Schaff 25 Tagesrätsel', es: 'Habitual', des: 'Completa 25 retos diarios', ar: 'زائر يومي', dar: 'أنهِ 25 تحديًا يوميًا', hi: 'रोज़ का साथी', dhi: '25 रोज़ की चुनौतियाँ पूरी करें', ru: 'Завсегдатай', dru: 'Выполните 25 заданий дня', pt: 'Frequentador', dpt: 'Conclua 25 desafios diários' },
    { id: 'streak-3',    icon: 'flame',   fa: 'سه روز پشت هم',    en: 'Three in a row',    dfa: 'سه روز پیوسته بازی کردی',           den: 'Play three days in a row', zh: '连续三天', dzh: '连续三天玩游戏', de: 'Drei in Folge', dde: 'Spiel drei Tage in Folge', es: 'Tres seguidos', des: 'Juega tres días seguidos', ar: 'ثلاثة متتالية', dar: 'العب ثلاثة أيام متتالية', hi: 'लगातार तीन', dhi: 'लगातार तीन दिन खेलें', ru: 'Три подряд', dru: 'Играйте три дня подряд', pt: 'Três seguidos', dpt: 'Jogue três dias seguidos' },
    { id: 'streak-7',    icon: 'flame',   fa: 'یک هفته',          en: 'A full week',       dfa: 'هفت روز پیوسته بازی کردی',          den: 'Play seven days in a row', zh: '整整一周', dzh: '连续七天玩游戏', de: 'Eine ganze Woche', dde: 'Spiel sieben Tage in Folge', es: 'Una semana entera', des: 'Juega siete días seguidos', ar: 'أسبوع كامل', dar: 'العب سبعة أيام متتالية', hi: 'पूरा हफ़्ता', dhi: 'लगातार सात दिन खेलें', ru: 'Целая неделя', dru: 'Играйте семь дней подряд', pt: 'Uma semana inteira', dpt: 'Jogue sete dias seguidos' },
    { id: 'streak-30',   icon: 'flame',   fa: 'یک ماه',           en: 'A full month',      dfa: 'سی روز پیوسته بازی کردی',           den: 'Play thirty days in a row', zh: '整整一月', dzh: '连续三十天玩游戏', de: 'Ein ganzer Monat', dde: 'Spiel dreißig Tage in Folge', es: 'Un mes entero', des: 'Juega treinta días seguidos', ar: 'شهر كامل', dar: 'العب ثلاثين يومًا متتالية', hi: 'पूरा महीना', dhi: 'लगातार तीस दिन खेलें', ru: 'Целый месяц', dru: 'Играйте тридцать дней подряд', pt: 'Um mês inteiro', dpt: 'Jogue trinta dias seguidos' },
    { id: 'tier-silver', icon: 'medal',   fa: 'نقره‌ای',          en: 'Silver',            dfa: 'به رده‌ی نقره رسیدی',               den: 'Reach the Silver tier', zh: '白银', dzh: '达到白银段位', de: 'Silber', dde: 'Erreiche die Silberstufe', es: 'Plata', des: 'Llega a la división Plata', ar: 'فضي', dar: 'اصعد إلى المستوى الفضي', hi: 'रजत', dhi: 'रजत श्रेणी तक पहुँचें', ru: 'Серебро', dru: 'Дойдите до серебряной лиги', pt: 'Prata', dpt: 'Chegue à divisão Prata' },
    { id: 'tier-gold',   icon: 'medal',   fa: 'طلایی',            en: 'Gold',              dfa: 'به رده‌ی طلا رسیدی',                den: 'Reach the Gold tier', zh: '黄金', dzh: '达到黄金段位', de: 'Gold', dde: 'Erreiche die Goldstufe', es: 'Oro', des: 'Llega a la división Oro', ar: 'ذهبي', dar: 'اصعد إلى المستوى الذهبي', hi: 'स्वर्ण', dhi: 'स्वर्ण श्रेणी तक पहुँचें', ru: 'Золото', dru: 'Дойдите до золотой лиги', pt: 'Ouro', dpt: 'Chegue à divisão Ouro' },
    { id: 'tier-diamond',icon: 'gem',     fa: 'الماسی',           en: 'Diamond',           dfa: 'به رده‌ی الماس رسیدی',              den: 'Reach the Diamond tier', zh: '钻石', dzh: '达到钻石段位', de: 'Diamant', dde: 'Erreiche die Diamantstufe', es: 'Diamante', des: 'Llega a la división Diamante', ar: 'ماسي', dar: 'اصعد إلى المستوى الماسي', hi: 'हीरा', dhi: 'हीरा श्रेणी तक पहुँचें', ru: 'Алмаз', dru: 'Дойдите до алмазной лиги', pt: 'Diamante', dpt: 'Chegue à divisão Diamante' },
    { id: 'tier-legend', icon: 'crown',   fa: 'افسانه',           en: 'Legend',            dfa: 'به رده‌ی افسانه رسیدی',             den: 'Reach the Legend tier', zh: '传奇', dzh: '达到传奇段位', de: 'Legende', dde: 'Erreiche die Legendenstufe', es: 'Leyenda', des: 'Llega a la división Leyenda', ar: 'أسطورة', dar: 'اصعد إلى مستوى الأسطورة', hi: 'दिग्गज', dhi: 'दिग्गज श्रेणी तक पहुँचें', ru: 'Легенда', dru: 'Дойдите до лиги «Легенда»', pt: 'Lenda', dpt: 'Chegue à divisão Lenda' },
    { id: 'night-owl',   icon: 'moon',    fa: 'شب‌زنده‌دار',      en: 'Night owl',         dfa: 'بین دو تا پنج بامداد بازی کردی',     den: 'Play between 2 and 5 AM', zh: '夜猫子', dzh: '在凌晨两点到五点之间玩', de: 'Nachteule', dde: 'Spiel zwischen 2 und 5 Uhr nachts', es: 'Búho nocturno', des: 'Juega entre las 2 y las 5 de la madrugada', ar: 'بومة الليل', dar: 'العب بين الساعة 2 و5 فجرًا', hi: 'रात का उल्लू', dhi: 'रात 2 से 5 बजे के बीच खेलें', ru: 'Сова', dru: 'Сыграйте с 2 до 5 часов ночи', pt: 'Coruja noturna', dpt: 'Jogue entre 2 e 5 da manhã' },
    { id: 'td-win',      icon: 'tower',   fa: 'برج‌بان',          en: 'Tower keeper',      dfa: 'یک نقشه‌ی دفاع از برج را بردی',      den: 'Win a tower defence map', zh: '守塔人', dzh: '通关一张塔防地图', de: 'Turmwächter', dde: 'Gewinne eine Karte in Turmverteidigung', es: 'Guardián de la torre', des: 'Gana un mapa de Defensa de torres', ar: 'حارس البرج', dar: 'فُز بخريطة في دفاع الأبراج', hi: 'टावर रक्षक', dhi: 'टावर डिफ़ेंस का एक नक्शा जीतें', ru: 'Хранитель башни', dru: 'Выиграйте карту в «Защите башни»', pt: 'Guardião da torre', dpt: 'Vença um mapa de Defesa de Torres' },
    { id: 'td-perfect',  icon: 'shield',  fa: 'بی‌خش',            en: 'Flawless',          dfa: 'یک نقشه را بدون از دست دادن جان بردی', den: 'Win a map without losing a life', zh: '毫发无伤', dzh: '一条命都没丢就通关', de: 'Makellos', dde: 'Gewinne eine Karte, ohne ein Leben zu verlieren', es: 'Impecable', des: 'Gana un mapa sin perder ni una vida', ar: 'بلا خطأ', dar: 'فُز بخريطة دون أن تخسر حياة', hi: 'बेदाग़', dhi: 'एक भी जान गँवाए बिना नक्शा जीतें', ru: 'Безупречно', dru: 'Выиграйте карту, не потеряв ни одной жизни', pt: 'Impecável', dpt: 'Vença um mapa sem perder nenhuma vida' },
    { id: 'td-stars',    icon: 'star',    fa: 'سه ستاره',         en: 'Three stars',       dfa: 'در یک نقشه سه ستاره گرفتی',          den: 'Earn three stars on a map', zh: '三颗星', dzh: '在一张地图上拿到三星', de: 'Drei Sterne', dde: 'Hol drei Sterne auf einer Karte', es: 'Tres estrellas', des: 'Consigue tres estrellas en un mapa', ar: 'ثلاث نجوم', dar: 'احصل على ثلاث نجوم في خريطة', hi: 'तीन सितारे', dhi: 'किसी नक्शे पर तीन सितारे पाएँ', ru: 'Три звезды', dru: 'Получите три звезды на карте', pt: 'Três estrelas', dpt: 'Ganhe três estrelas num mapa' },
    { id: 'td-endless',  icon: 'infinity',fa: 'موج سی',           en: 'Wave thirty',       dfa: 'در حالت بی‌پایان به موج سی رسیدی',    den: 'Reach wave 30 in endless mode', zh: '第三十波', dzh: '无尽模式打到第三十波', de: 'Welle dreißig', dde: 'Erreiche im Endlosmodus Welle 30', es: 'Oleada treinta', des: 'Llega a la oleada 30 en el modo infinito', ar: 'الموجة الثلاثون', dar: 'ابلغ الموجة 30 في الوضع اللانهائي', hi: 'तीसवीं लहर', dhi: 'अंतहीन मोड में लहर 30 तक पहुँचें', ru: 'Тридцатая волна', dru: 'Дойдите до 30-й волны в бесконечном режиме', pt: 'Onda trinta', dpt: 'Chegue à onda 30 no modo sem fim' },
    { id: 'sd-win',      icon: 'grid',    fa: 'اولین سودوکو',     en: 'First sudoku',      dfa: 'یک سودوکو را کامل کردی',             den: 'Complete a sudoku', zh: '首个数独', dzh: '完成一局数独', de: 'Erstes Sudoku', dde: 'Löse ein Sudoku', es: 'Primer sudoku', des: 'Completa un sudoku', ar: 'أول سودوكو', dar: 'أكمل لغز سودوكو', hi: 'पहला सुडोकू', dhi: 'एक सुडोकू पूरा करें', ru: 'Первое судоку', dru: 'Решите судоку', pt: 'Primeiro sudoku', dpt: 'Complete um sudoku' },
    { id: 'sd-expert',   icon: 'brain',   fa: 'سودوکوی خبره',     en: 'Expert sudoku',     dfa: 'یک سودوکوی خبره را حل کردی',         den: 'Solve an expert sudoku', zh: '专家数独', dzh: '解开一局专家数独', de: 'Sudoku-Experte', dde: 'Löse ein Sudoku auf Experte', es: 'Sudoku experto', des: 'Resuelve un sudoku experto', ar: 'سودوكو الخبراء', dar: 'حلّ سودوكو بمستوى خبير', hi: 'विशेषज्ञ सुडोकू', dhi: 'विशेषज्ञ स्तर का सुडोकू हल करें', ru: 'Судоку для экспертов', dru: 'Решите судоку уровня «Эксперт»', pt: 'Sudoku especialista', dpt: 'Resolva um sudoku especialista' },
    { id: 'sd-clean',    icon: 'sparkle', fa: 'بی‌راهنمایی',      en: 'No help',           dfa: 'سودوکو را بدون راهنمایی و بدون خطا تمام کردی', den: 'Finish a sudoku with no hints and no mistakes', zh: '不用提示', dzh: '无提示、无错误完成数独', de: 'Ohne Hilfe', dde: 'Löse ein Sudoku ohne Tipps und ohne Fehler', es: 'Sin ayuda', des: 'Termina un sudoku sin pistas y sin errores', ar: 'بلا مساعدة', dar: 'أنهِ سودوكو دون تلميحات ودون أخطاء', hi: 'बिना मदद', dhi: 'बिना संकेत और बिना ग़लती के सुडोकू पूरा करें', ru: 'Без помощи', dru: 'Решите судоку без подсказок и без ошибок', pt: 'Sem ajuda', dpt: 'Termine um sudoku sem dicas e sem erros' },
    { id: 'sd-fast',     icon: 'bolt',    fa: 'سریع',             en: 'Speedy',            dfa: 'سودوکوی متوسط را زیر پنج دقیقه حل کردی', den: 'Solve a medium sudoku under five minutes', zh: '手快', dzh: '五分钟内解开中等数独', de: 'Flink', dde: 'Löse ein mittleres Sudoku in unter fünf Minuten', es: 'Veloz', des: 'Resuelve un sudoku medio en menos de cinco minutos', ar: 'سريع', dar: 'حلّ سودوكو متوسطًا في أقل من خمس دقائق', hi: 'फुर्तीला', dhi: 'मध्यम सुडोकू पाँच मिनट से कम में हल करें', ru: 'Быстрый ум', dru: 'Решите среднее судоку меньше чем за пять минут', pt: 'Ligeiro', dpt: 'Resolva um sudoku médio em menos de cinco minutos' },
    { id: 'sd-killer',   icon: 'sparkle', fa: 'قفس‌شکن',          en: 'Cage cracker',      dfa: 'یک سودوکوی گنج را حل کردی',         den: 'Solve a killer sudoku', zh: '破笼者', dzh: '解开一局杀手数独', de: 'Käfigknacker', dde: 'Löse ein Killer-Sudoku', es: 'Rompejaulas', des: 'Resuelve un sudoku killer', pl: 'Łamacz klatek', dpl: 'Rozwiąż sudoku killer', fr: 'Casse-cage', dfr: 'Résous un sudoku killer', ar: 'كاسر الأقفاص', dar: 'حُلّ سودوكو كيلر', hi: 'पिंजरा तोड़ने वाला', dhi: 'एक किलर सुडोकू हल करें', ru: 'Взломщик клеток', dru: 'Решите судоку-убийцу', pt: 'Quebra-gaiolas', dpt: 'Resolva um sudoku killer' },
    { id: 'ms-win',      icon: 'mine',    fa: 'مین‌یاب',          en: 'Sweeper',           dfa: 'یک مین‌روب را بردی',                 den: 'Win a minesweeper game', zh: '扫雷成功', dzh: '赢下一局扫雷', de: 'Minenräumer', dde: 'Gewinne ein Minesweeper-Spiel', es: 'Desminador', des: 'Gana una partida de Buscaminas', ar: 'الكاسح', dar: 'فُز بلعبة كاسحة الألغام', hi: 'सफ़ाईवाला', dhi: 'माइनस्वीपर का एक खेल जीतें', ru: 'Сапёр', dru: 'Выиграйте партию в «Сапёра»', pt: 'Desminador', dpt: 'Vença uma partida de Campo Minado' },
    { id: 'ms-large',    icon: 'mine',    fa: 'میدان بزرگ',       en: 'Big field',         dfa: 'مین‌روب بزرگ را بردی',               den: 'Win a large minesweeper board', zh: '大雷区', dzh: '赢下大号扫雷棋盘', de: 'Großes Feld', dde: 'Gewinne auf einem großen Minesweeper-Brett', es: 'Campo grande', des: 'Gana un tablero grande de Buscaminas', ar: 'حقل كبير', dar: 'فُز بلوحة كبيرة في كاسحة الألغام', hi: 'बड़ा मैदान', dhi: 'माइनस्वीपर का बड़ा बोर्ड जीतें', ru: 'Большое поле', dru: 'Выиграйте на большом поле «Сапёра»', pt: 'Campo grande', dpt: 'Vença um tabuleiro grande de Campo Minado' },
    { id: 'ms-fast',     icon: 'bolt',    fa: 'دست تند',          en: 'Quick hands',       dfa: 'مین‌روب کوچک را زیر سی ثانیه بردی',   den: 'Win a small board under 30 seconds', zh: '快手', dzh: '三十秒内赢下小号棋盘', de: 'Schnelle Hände', dde: 'Gewinne ein kleines Brett in unter 30 Sekunden', es: 'Manos rápidas', des: 'Gana un tablero pequeño en menos de 30 segundos', ar: 'يد سريعة', dar: 'فُز بلوحة صغيرة في أقل من 30 ثانية', hi: 'तेज़ हाथ', dhi: 'छोटा बोर्ड 30 सेकंड से कम में जीतें', ru: 'Быстрые руки', dru: 'Выиграйте на маленьком поле меньше чем за 30 секунд', pt: 'Mãos rápidas', dpt: 'Vença um tabuleiro pequeno em menos de 30 segundos' },
    { id: 'dt-win',      icon: 'box',     fa: 'جعبه‌گیر',         en: 'Box taker',         dfa: 'یک دست نقطه‌بازی را بردی',           den: 'Win a dots and boxes match', zh: '抢格子', dzh: '赢下一局点格棋', de: 'Kästchensammler', dde: 'Gewinne eine Partie Käsekästchen', es: 'Cazacajas', des: 'Gana una partida de Puntos y cajas', ar: 'جامع المربعات', dar: 'فُز بمباراة النقاط والمربعات', hi: 'डिब्बे जीते', dhi: 'डॉट्स और बॉक्स का एक मुक़ाबला जीतें', ru: 'Собиратель клеток', dru: 'Выиграйте партию в «Точки и квадраты»', pt: 'Pega-quadrados', dpt: 'Vença uma partida de Pontinhos' },
    { id: 'dt-hard',     icon: 'brain',   fa: 'مغلوب‌کننده',      en: 'Mind beater',       dfa: 'حریف سخت را شکست دادی',              den: 'Beat the hard AI', zh: '智胜', dzh: '击败困难电脑', de: 'Denkerbezwinger', dde: 'Schlag den schweren Gegner', es: 'Mente brillante', des: 'Vence a la IA difícil', ar: 'غالب العقول', dar: 'اهزم الروبوت الصعب', hi: 'दिमाग़ी जीत', dhi: 'कठिन कंप्यूटर को हराएँ', ru: 'Победитель умов', dru: 'Обыграйте сложного бота', pt: 'Mente afiada', dpt: 'Vença o robô difícil' },
    { id: 'dt-chain',    icon: 'link',    fa: 'زنجیره‌ساز',       en: 'Chain master',      dfa: 'در یک نوبت پنج مربع گرفتی',          den: 'Take five boxes in one turn', zh: '连锁高手', dzh: '一回合拿下五个格子', de: 'Kettenmeister', dde: 'Hol fünf Kästchen in einem Zug', es: 'Rey de la cadena', des: 'Cierra cinco cajas en un turno', ar: 'سيد السلاسل', dar: 'خذ خمسة مربعات في دور واحد', hi: 'कड़ियों का उस्ताद', dhi: 'एक बारी में पाँच डिब्बे लें', ru: 'Мастер цепочек', dru: 'Заберите пять квадратов за один ход', pt: 'Mestre da corrente', dpt: 'Feche cinco quadrados numa só vez' },
    { id: 'dt-shutout',  icon: 'crown',   fa: 'قلعه‌ی بسته',      en: 'Shutout',           dfa: 'حریف را بدون هیچ مربعی نگه داشتی',    den: 'Win without conceding a box', zh: '零封', dzh: '一个格子都不让对手拿', de: 'Zu null', dde: 'Gewinne, ohne ein Kästchen abzugeben', es: 'Portería a cero', des: 'Gana sin ceder ni una caja', ar: 'نظافة تامة', dar: 'فُز دون أن تتنازل عن أي مربع', hi: 'एक भी नहीं', dhi: 'एक भी डिब्बा दिए बिना जीतें', ru: 'Всухую', dru: 'Победите, не отдав ни одного квадрата', pt: 'Sem chance', dpt: 'Vença sem ceder nenhum quadrado' },
    { id: 'ng-win',      icon: 'grid',    fa: 'اولین تصویر',      en: 'First picture',     dfa: 'یک نونوگرام را حل کردی',             den: 'Solve a nonogram', zh: '第一幅图', dzh: '解开一道数织', de: 'Erstes Bild', dde: 'Löse ein Nonogramm', es: 'Primer dibujo', des: 'Resuelve un nonograma', ar: 'أول صورة', dar: 'حلّ لغز نونوغرام', hi: 'पहली तस्वीर', dhi: 'एक नॉनोग्राम हल करें', ru: 'Первая картинка', dru: 'Решите нонограмму', pt: 'Primeira imagem', dpt: 'Resolva um nonograma' },
    { id: 'ng-large',    icon: 'palette', fa: 'بوم بزرگ',         en: 'Big canvas',        dfa: 'یک نونوگرام پانزده در پانزده را حل کردی', den: 'Solve a 15×15 nonogram', zh: '大画布', dzh: '解开一道15×15数织', de: 'Große Leinwand', dde: 'Löse ein 15×15-Nonogramm', es: 'Lienzo grande', des: 'Resuelve un nonograma de 15×15', ar: 'لوحة كبيرة', dar: 'حلّ نونوغرام بحجم 15×15', hi: 'बड़ा कैनवास', dhi: '15×15 का नॉनोग्राम हल करें', ru: 'Большой холст', dru: 'Решите нонограмму 15×15', pt: 'Tela grande', dpt: 'Resolva um nonograma 15×15' },
    { id: 'ng-fast',     icon: 'bolt',    fa: 'قلم تند',          en: 'Quick brush',       dfa: 'نونوگرام ده در ده را زیر سه دقیقه حل کردی', den: 'Solve a 10×10 nonogram under three minutes', zh: '快笔', dzh: '三分钟内解开10×10数织', de: 'Schneller Pinsel', dde: 'Löse ein 10×10-Nonogramm in unter drei Minuten', es: 'Pincel rápido', des: 'Resuelve un nonograma de 10×10 en menos de tres minutos', ar: 'فرشاة سريعة', dar: 'حلّ نونوغرام بحجم 10×10 في أقل من ثلاث دقائق', hi: 'तेज़ कूची', dhi: '10×10 का नॉनोग्राम तीन मिनट से कम में हल करें', ru: 'Быстрая кисть', dru: 'Решите нонограмму 10×10 меньше чем за три минуты', pt: 'Pincel ligeiro', dpt: 'Resolva um nonograma 10×10 em menos de três minutos' },
    { id: 'mc-win',      icon: 'gem',     fa: 'دانه‌کار',          en: 'Sower',             dfa: 'یک دست منقله را از حریف بردی',        den: 'Win a mancala match against the AI', zh: '播种人', dzh: '对战电脑赢下一局播棋', de: 'Säer', dde: 'Gewinne eine Partie Mancala gegen den Computer', es: 'Sembrador', des: 'Gana una partida de Mancala contra la IA', ar: 'الزارع', dar: 'فُز بمباراة المنقلة ضد الروبوت', hi: 'बीज बोने वाला', dhi: 'मनकाला में कंप्यूटर को हराएँ', ru: 'Сеятель', dru: 'Обыграйте бота в манкалу', pt: 'Semeador', dpt: 'Vença uma partida de mancala contra o robô' },
    { id: 'mc-hard',     icon: 'brain',   fa: 'استاد منقله',      en: 'Mancala master',    dfa: 'حریف سخت منقله را شکست دادی',         den: 'Beat the hard mancala AI', zh: '播棋大师', dzh: '击败困难的播棋电脑', de: 'Mancala-Meister', dde: 'Schlag den schweren Mancala-Gegner', es: 'Maestro del Mancala', des: 'Vence a la IA difícil de Mancala', ar: 'سيد المنقلة', dar: 'اهزم الروبوت الصعب في المنقلة', hi: 'मनकाला उस्ताद', dhi: 'मनकाला में कठिन कंप्यूटर को हराएँ', ru: 'Мастер манкалы', dru: 'Обыграйте сложного бота в манкалу', pt: 'Mestre da mancala', dpt: 'Vença o robô difícil de mancala' },
    { id: 'mc-capture',  icon: 'bolt',    fa: 'درو',              en: 'Harvest',           dfa: 'با یک حرکت ده دانه یا بیشتر گرفتی',    den: 'Capture ten or more seeds in one move', zh: '大丰收', dzh: '一步吃掉十颗或更多种子', de: 'Ernte', dde: 'Fang zehn oder mehr Samen mit einem Zug', es: 'Cosecha', des: 'Captura diez semillas o más en un movimiento', ar: 'الحصاد', dar: 'التقط عشر بذور أو أكثر في حركة واحدة', hi: 'फ़सल', dhi: 'एक चाल में दस या ज़्यादा बीज जीतें', ru: 'Урожай', dru: 'Захватите десять или больше семян за один ход', pt: 'Colheita', dpt: 'Capture dez sementes ou mais numa só jogada' },
    { id: 'fc-win',      icon: 'crown',   fa: 'چهار شاه',         en: 'Four kings',        dfa: 'یک دست فری‌سل را بردی',              den: 'Win a game of FreeCell', zh: '四王归位', dzh: '赢下一局空当接龙', de: 'Vier Könige', dde: 'Gewinne eine Partie FreeCell', es: 'Cuatro reyes', des: 'Gana una partida de FreeCell', ar: 'أربعة ملوك', dar: 'فُز بلعبة فري سيل', hi: 'चार बादशाह', dhi: 'फ़्रीसेल का एक खेल जीतें', ru: 'Четыре короля', dru: 'Выиграйте партию в «Свободную ячейку»', pt: 'Quatro reis', dpt: 'Vença uma partida de FreeCell' },
    { id: 'fc-clean',    icon: 'sparkle', fa: 'بی‌برگشت',         en: 'No take-backs',     dfa: 'فری‌سل را بدون برگرداندن حتی یک حرکت بردی', den: 'Win FreeCell without undoing a move', zh: '落子无悔', dzh: '不撤销任何一步赢下空当接龙', de: 'Ohne Zurücknehmen', dde: 'Gewinne FreeCell, ohne einen Zug zurückzunehmen', es: 'Sin vuelta atrás', des: 'Gana FreeCell sin deshacer ningún movimiento', ar: 'بلا تراجع', dar: 'فُز بفري سيل دون التراجع عن أي حركة', hi: 'कोई वापसी नहीं', dhi: 'एक भी चाल वापस लिए बिना फ़्रीसेल जीतें', ru: 'Без отмены', dru: 'Выиграйте «Свободную ячейку», не отменив ни одного хода', pt: 'Sem voltar atrás', dpt: 'Vença o FreeCell sem desfazer nenhuma jogada' },
    { id: 'fc-fast',     icon: 'bolt',    fa: 'ورق‌باز تند',      en: 'Quick dealer',      dfa: 'فری‌سل را زیر چهار دقیقه بردی',       den: 'Win FreeCell in under four minutes', zh: '快手发牌', dzh: '四分钟内赢下空当接龙', de: 'Schneller Geber', dde: 'Gewinne FreeCell in unter vier Minuten', es: 'Crupier veloz', des: 'Gana FreeCell en menos de cuatro minutos', ar: 'موزّع سريع', dar: 'فُز بفري سيل في أقل من أربع دقائق', hi: 'फुर्तीला पत्तेबाज़', dhi: 'फ़्रीसेल चार मिनट से कम में जीतें', ru: 'Быстрый сдающий', dru: 'Выиграйте «Свободную ячейку» меньше чем за четыре минуты', pt: 'Carteador ágil', dpt: 'Vença o FreeCell em menos de quatro minutos' },
    { id: 'pg-win',      icon: 'sparkle', fa: 'تک‌میخ',           en: 'Last peg',          dfa: 'میخ‌پران را با یک میخ تمام کردی',     den: 'Finish peg solitaire with one peg left', zh: '仅剩一枚', dzh: '孔明棋只剩一枚棋子', de: 'Letzter Stift', dde: 'Beende Solitär mit einem einzigen Stift', es: 'Última ficha', des: 'Termina el Senku con una sola ficha', ar: 'الوتد الأخير', dar: 'أنهِ قفز الأوتاد بوتد واحد متبقٍّ', hi: 'आख़िरी गोटी', dhi: 'पेग सॉलिटेयर में सिर्फ़ एक गोटी बचाएँ', ru: 'Последний колышек', dru: 'Закончите «Колышки» с одним колышком на доске', pt: 'Só uma', dpt: 'Termine o Resta Um com uma só peça' },
    { id: 'pg-centre',   icon: 'crown',   fa: 'دل تخته',          en: 'Dead centre',       dfa: 'آخرین میخ را وسط تخته نشاندی',       den: 'Leave the last peg in the centre', zh: '正中央', dzh: '最后一枚棋子落在正中', de: 'Mittenrein', dde: 'Lass den letzten Stift in der Mitte stehen', es: 'Justo en el centro', des: 'Deja la última ficha en el centro', ar: 'في المركز تمامًا', dar: 'اترك الوتد الأخير في المركز', hi: 'ठीक बीच में', dhi: 'आख़िरी गोटी बीच के खाने में छोड़ें', ru: 'Точно в центр', dru: 'Оставьте последний колышек в центре', pt: 'Bem no centro', dpt: 'Deixe a última peça no centro' },
    { id: 'pg-clean',    icon: 'brain',   fa: 'بی‌برگشت',         en: 'No take-backs',     dfa: 'بدون برگرداندن به یک میخ رسیدی',     den: 'Get down to one peg without undoing', zh: '一步不悔', dzh: '不撤销就只剩一枚', de: 'Ohne Zurücknehmen', dde: 'Komm auf einen Stift, ohne einen Zug zurückzunehmen', es: 'Sin vuelta atrás', des: 'Llega a una sola ficha sin deshacer', ar: 'بلا تراجع', dar: 'ابلغ وتد واحد دون تراجع', hi: 'कोई वापसी नहीं', dhi: 'बिना वापस किए एक गोटी तक पहुँचें', ru: 'Без отмены', dru: 'Оставьте один колышек, не отменив ни одного хода', pt: 'Sem voltar atrás', dpt: 'Chegue a uma peça sem desfazer' },
    { id: 'rv-win',      icon: 'medal',   fa: 'برگرداننده',       en: 'Flipper',           dfa: 'یک دست ریورسی را مقابل حریف بردی',    den: 'Win a reversi match against the AI', zh: '翻盘手', dzh: '对战电脑赢下一局黑白棋', de: 'Umdreher', dde: 'Gewinne eine Partie Reversi gegen den Computer', es: 'Volteador', des: 'Gana una partida de Reversi contra la IA', ar: 'القلّاب', dar: 'فُز بمباراة ريفرسي ضد الروبوت', hi: 'पलटने वाला', dhi: 'रिवर्सी में कंप्यूटर को हराएँ', ru: 'Переворачиватель', dru: 'Обыграйте бота в реверси', pt: 'Virador', dpt: 'Vença uma partida de reversi contra o robô' },
    { id: 'rv-hard',     icon: 'brain',   fa: 'استاد محاصره',     en: 'Outflanker',        dfa: 'در ریورسی حریف سخت را شکست دادی',     den: 'Beat the hard AI at reversi', zh: '包围大师', dzh: '在黑白棋中击败困难电脑', de: 'Umzingler', dde: 'Schlag den schweren Reversi-Gegner', es: 'Flanqueador', des: 'Vence a la IA difícil en Reversi', ar: 'المحاصِر', dar: 'اهزم الروبوت الصعب في ريفرسي', hi: 'घेराबंदी', dhi: 'रिवर्सी में कठिन कंप्यूटर को हराएँ', ru: 'Мастер окружения', dru: 'Обыграйте сложного бота в реверси', pt: 'Cercador', dpt: 'Vença o robô difícil no reversi' },
    { id: 'rv-corners',  icon: 'crown',   fa: 'چهار گوشه',        en: 'Four corners',      dfa: 'با هر چهار گوشه‌ی تخته ریورسی را بردی', den: 'Win at reversi holding all four corners', zh: '四角皆占', dzh: '占据全部四个角赢下黑白棋', de: 'Vier Ecken', dde: 'Gewinne Reversi mit allen vier Ecken', es: 'Cuatro esquinas', des: 'Gana al Reversi con las cuatro esquinas', ar: 'الزوايا الأربع', dar: 'فُز في ريفرسي وأنت تملك الزوايا الأربع', hi: 'चारों कोने', dhi: 'चारों कोने अपने पास रखकर रिवर्सी जीतें', ru: 'Четыре угла', dru: 'Выиграйте в реверси, заняв все четыре угла', pt: 'Quatro cantos', dpt: 'Vença no reversi dominando os quatro cantos' },
    { id: 'gk-win',      icon: 'medal',   fa: 'پنج در یک خط',     en: 'Five in a row',     dfa: 'یک دست گوموکو را مقابل ربات بردی',    den: 'Win a gomoku game against the AI', zh: '五子连珠', dzh: '对战电脑赢下一局五子棋', de: 'Fünf in einer Reihe', dde: 'Gewinne eine Partie Gomoku gegen den Computer', es: 'Cinco en línea', des: 'Gana una partida de Gomoku contra la IA', ar: 'خمسة في صف', dar: 'فُز بلعبة غوموكو ضد الروبوت', hi: 'पाँच की कतार', dhi: 'गोमोकू में कंप्यूटर को हराएँ', ru: 'Пять в ряд', dru: 'Обыграйте бота в гомоку', pt: 'Cinco em linha', dpt: 'Vença uma partida de gomoku contra o robô' },
    { id: 'gk-hard',     icon: 'brain',   fa: 'استاد پنج‌تایی',    en: 'Gomoku master',     dfa: 'در گوموکو ربات سخت را شکست دادی',     den: 'Beat the hard AI at gomoku', zh: '五子棋大师', dzh: '在五子棋中击败困难电脑', de: 'Gomoku-Meister', dde: 'Schlag die schwere Gomoku-KI', es: 'Maestro del Gomoku', des: 'Vence a la IA difícil en Gomoku', ar: 'سيد غوموكو', dar: 'اهزم الروبوت الصعب في غوموكو', hi: 'गोमोकू उस्ताद', dhi: 'गोमोकू में कठिन कंप्यूटर को हराएँ', ru: 'Мастер гомоку', dru: 'Обыграйте сложного бота в гомоку', pt: 'Mestre do gomoku', dpt: 'Vença o robô difícil no gomoku' },
    { id: 'cr-win',      icon: 'medal',   fa: 'آخرین رنگ',         en: 'Last colour',       dfa: 'یک دست واکنش زنجیره‌ای را مقابل ربات بردی', den: 'Win a game of Chain Reaction against bots', zh: '最后的颜色', dzh: '对战电脑赢下一局连锁反应', de: 'Letzte Farbe', dde: 'Gewinne eine Partie Kettenreaktion gegen Bots', es: 'El último color', des: 'Gana una partida de Reacción en cadena contra bots', ar: 'اللون الأخير', dar: 'فُز بلعبة التفاعل المتسلسل ضد الروبوتات', hi: 'आख़िरी रंग', dhi: 'चेन रिएक्शन में बॉटों को हराएँ', ru: 'Последний цвет', dru: 'Обыграйте ботов в «Цепной реакции»', pt: 'Última cor', dpt: 'Vença uma partida de Reação em Cadeia contra robôs' },
    { id: 'cr-hard',     icon: 'brain',   fa: 'استاد انفجار',      en: 'Blast master',      dfa: 'در واکنش زنجیره‌ای ربات سخت را شکست دادی', den: 'Beat the hard bot at Chain Reaction', zh: '爆破大师', dzh: '在连锁反应中击败困难电脑', de: 'Sprengmeister', dde: 'Schlag den schweren Bot in Kettenreaktion', es: 'Maestro del estallido', des: 'Vence al bot difícil en Reacción en cadena', ar: 'سيد الانفجارات', dar: 'اهزم الروبوت الصعب في التفاعل المتسلسل', hi: 'धमाकों का उस्ताद', dhi: 'चेन रिएक्शन में कठिन बॉट को हराएँ', ru: 'Мастер взрывов', dru: 'Обыграйте сложного бота в «Цепной реакции»', pt: 'Mestre da explosão', dpt: 'Vença o robô difícil em Reação em Cadeia' },
    { id: 'cr-chain',    icon: 'bolt',    fa: 'بیست ترکیدن',       en: 'Twenty bursts',     dfa: 'با یک حرکت بیست خانه را پشت سر هم ترکاندی', den: 'Set off twenty bursts with one move', zh: '二十连爆', dzh: '一步引发二十次爆开', de: 'Zwanzig Explosionen', dde: 'Löse mit einem Zug zwanzig Explosionen aus', es: 'Veinte estallidos', des: 'Provoca veinte estallidos con una jugada', ar: 'عشرون انفجارًا', dar: 'فجّر عشرين انفجارًا بحركة واحدة', hi: 'बीस धमाके', dhi: 'एक चाल से बीस धमाके कराएँ', ru: 'Двадцать взрывов', dru: 'Вызовите двадцать взрывов одним ходом', pt: 'Vinte explosões', dpt: 'Provoque vinte explosões com uma jogada' },
    { id: 'lu-win',      icon: 'medal',   fa: 'همه در خانه',       en: 'All home',          dfa: 'یک دست منچ را مقابل ربات بردی',      den: 'Win a game of Ludo against bots', zh: '全员到家', dzh: '对战电脑赢下一局飞行棋', de: 'Alle im Ziel', dde: 'Gewinne eine Partie Ludo gegen Bots', es: 'Todos en casa', des: 'Gana una partida de ludo contra bots', ar: 'الكل في البيت', dar: 'فُز بلعبة لودو ضد الروبوتات', hi: 'सब घर पहुँचे', dhi: 'लूडो में बॉटों को हराएँ', ru: 'Все дома', dru: 'Обыграйте ботов в лудо', pt: 'Todos em casa', dpt: 'Vença uma partida de Ludo contra robôs' },
    { id: 'lu-hard',     icon: 'brain',   fa: 'استاد منچ',         en: 'Ludo master',       dfa: 'در منچ ربات سخت را شکست دادی',        den: 'Beat the hard bot at Ludo', zh: '飞行棋大师', dzh: '在飞行棋中击败困难电脑', de: 'Ludo-Meister', dde: 'Schlag den schweren Bot in Ludo', es: 'Maestro del ludo', des: 'Vence al bot difícil en ludo', ar: 'سيد لودو', dar: 'اهزم الروبوت الصعب في لودو', hi: 'लूडो उस्ताद', dhi: 'लूडो में कठिन बॉट को हराएँ', ru: 'Мастер лудо', dru: 'Обыграйте сложного бота в лудо', pt: 'Mestre do Ludo', dpt: 'Vença o robô difícil no Ludo' },
    { id: 'lu-hunter',   icon: 'bolt',    fa: 'شکارچی',            en: 'Hunter',            dfa: 'در یک دست منچ سه مهره‌ی ربات را زدی', den: 'Capture three bot tokens in one game of Ludo', zh: '猎手', dzh: '一局飞行棋吃掉电脑三枚棋子', de: 'Jäger', dde: 'Schlag in einer Partie Ludo drei Bot-Figuren', es: 'Cazador', des: 'Come tres fichas de bot en una partida de ludo', ar: 'الصياد', dar: 'اصطد ثلاث قطع للروبوتات في لعبة لودو واحدة', hi: 'शिकारी', dhi: 'लूडो के एक खेल में बॉट की तीन गोटियाँ काटें', ru: 'Охотник', dru: 'Срубите три фишки ботов за одну партию в лудо', pt: 'Caçador', dpt: 'Capture três peões dos robôs numa partida de Ludo' },
    { id: 'sl-win',      icon: 'medal',   fa: 'خانه‌ی صدم',        en: 'Square one hundred', dfa: 'یک دست مار و پله را مقابل ربات بردی', den: 'Win a game of Snakes and Ladders against bots', zh: '第一百格', dzh: '对战电脑赢下一局蛇梯棋', de: 'Feld hundert', dde: 'Gewinne eine Partie Schlangen und Leitern gegen Bots', es: 'Casilla cien', des: 'Gana una partida de Serpientes y escaleras contra bots', ar: 'المربع المئة', dar: 'فُز بلعبة السلالم والثعابين ضد الروبوتات', hi: 'सौवाँ खाना', dhi: 'साँप-सीढ़ी में बॉटों को हराएँ', ru: 'Клетка сто', dru: 'Обыграйте ботов в «Змеях и лестницах»', pt: 'Casa cem', dpt: 'Vença uma partida de Cobras e Escadas contra robôs' },
    { id: 'sl-ladder',   icon: 'star',    fa: 'بلندترین نردبان',   en: 'Longest ladder',    dfa: 'در مار و پله از بلندترین نردبان بالا رفتی', den: 'Climb the longest ladder in Snakes and Ladders', zh: '最长的梯子', dzh: '在蛇梯棋中爬上最长的梯子', de: 'Längste Leiter', dde: 'Klettere in Schlangen und Leitern die längste Leiter hinauf', es: 'La escalera más larga', des: 'Sube la escalera más larga en Serpientes y escaleras', ar: 'أطول سلّم', dar: 'اصعد أطول سلّم في السلالم والثعابين', hi: 'सबसे लंबी सीढ़ी', dhi: 'साँप-सीढ़ी में सबसे लंबी सीढ़ी चढ़ें', ru: 'Самая длинная лестница', dru: 'Поднимитесь по самой длинной лестнице в «Змеях и лестницах»', pt: 'Maior escada', dpt: 'Suba a maior escada em Cobras e Escadas' },
    { id: 'sl-snake',    icon: 'flame',   fa: 'نیش خورده، برنده',  en: 'Bitten, still won', dfa: 'بعد از سُر خوردن روی بلندترین مار، باز هم مار و پله را بردی', den: 'Win at Snakes and Ladders after sliding down the longest snake', zh: '被咬也赢了', dzh: '滑下最长的蛇之后仍赢下蛇梯棋', de: 'Gebissen und gewonnen', dde: 'Gewinne Schlangen und Leitern, nachdem du die längste Schlange hinuntergerutscht bist', es: 'Picado y ganador', des: 'Gana a Serpientes y escaleras tras bajar por la serpiente más larga', ar: 'لُدغت وفزت', dar: 'فُز في السلالم والثعابين بعد الانزلاق على أطول ثعبان', hi: 'डसे गए, फिर भी जीते', dhi: 'सबसे लंबे साँप से फिसलने के बाद भी साँप-सीढ़ी जीतें', ru: 'Укушен, но победил', dru: 'Выиграйте в «Змеях и лестницах», съехав по самой длинной змее', pt: 'Picado, mas vencedor', dpt: 'Vença em Cobras e Escadas depois de descer a maior cobra' },
    { id: 'dr-win',      icon: 'medal',   fa: 'دوبل آخر',          en: 'Double out',        dfa: 'یک دست دارت را مقابل ربات بردی',      den: 'Win a game of darts against the bot', zh: '双倍收镖', dzh: '对战电脑赢下一局飞镖', de: 'Doppel-Finish', dde: 'Gewinne eine Partie Darts gegen den Bot', es: 'Cierre doble', des: 'Gana una partida de dardos contra el bot', ar: 'الإنهاء المزدوج', dar: 'فُز بلعبة رمي السهام ضد الروبوت', hi: 'डबल से ख़त्म', dhi: 'डार्ट्स में बॉट को हराएँ', ru: 'Удвоение на финише', dru: 'Обыграйте бота в дартс', pt: 'Fecho na dupla', dpt: 'Vença uma partida de dardos contra o robô' },
    { id: 'dr-hard',     icon: 'brain',   fa: 'دست ثابت',          en: 'Steady hand',       dfa: 'در دارت ربات سخت را شکست دادی',       den: 'Beat the hard bot at darts', zh: '稳如磐石', dzh: '在飞镖中击败困难电脑', de: 'Ruhige Hand', dde: 'Schlag den schweren Bot im Darts', es: 'Pulso firme', des: 'Vence al bot difícil en dardos', ar: 'يد ثابتة', dar: 'اهزم الروبوت الصعب في رمي السهام', hi: 'सधा हुआ हाथ', dhi: 'डार्ट्स में कठिन बॉट को हराएँ', ru: 'Твёрдая рука', dru: 'Обыграйте сложного бота в дартс', pt: 'Mão firme', dpt: 'Vença o robô difícil nos dardos' },
    { id: 'dt-180',      icon: 'flame',   fa: 'صد و هشتاد!',       en: 'One hundred and eighty!', dfa: 'در یک نوبت دارت ۱۸۰ زدی',  den: 'Score 180 in one turn of darts', zh: '一百八十分！', dzh: '飞镖一轮打出180分', de: 'Hundertachtzig!', dde: 'Wirf 180 in einer Aufnahme', es: '¡Ciento ochenta!', des: 'Haz 180 en un turno de dardos', ar: 'مئة وثمانون!', dar: 'سجّل 180 في دور واحد من رمي السهام', hi: 'एक सौ अस्सी!', dhi: 'डार्ट्स की एक बारी में 180 बनाएँ', ru: 'Сто восемьдесят!', dru: 'Наберите 180 за один подход в дартс', pt: 'Cento e oitenta!', dpt: 'Marque 180 numa vez nos dardos' },
    { id: 'bw-win',      icon: 'medal',   fa: 'ده پین',            en: 'Ten pins',          dfa: 'یک دست بولینگ را مقابل ربات بردی',     den: 'Win a game of bowling against the bot', zh: '十瓶', dzh: '对战电脑赢下一局保龄球', de: 'Zehn Pins', dde: 'Gewinne eine Partie Bowling gegen den Bot', es: 'Diez bolos', des: 'Gana una partida de bolos contra el bot', ar: 'عشر قوارير', dar: 'فُز بلعبة البولينغ ضد الروبوت', hi: 'दस पिन', dhi: 'बॉलिंग में बॉट को हराएँ', ru: 'Десять кеглей', dru: 'Обыграйте бота в боулинг', pt: 'Dez pinos', dpt: 'Vença uma partida de boliche contra o robô' },
    { id: 'bw-hard',     icon: 'brain',   fa: 'استاد مسیر',        en: 'Lane master',       dfa: 'در بولینگ ربات سخت را شکست دادی',      den: 'Beat the hard bot at bowling', zh: '球道大师', dzh: '在保龄球中击败困难电脑', de: 'Bahnmeister', dde: 'Schlag den schweren Bot im Bowling', es: 'Maestro de la pista', des: 'Vence al bot difícil en bolos', ar: 'سيد المسار', dar: 'اهزم الروبوت الصعب في البولينغ', hi: 'लेन का उस्ताद', dhi: 'बॉलिंग में कठिन बॉट को हराएँ', ru: 'Мастер дорожки', dru: 'Обыграйте сложного бота в боулинг', pt: 'Mestre da pista', dpt: 'Vença o robô difícil no boliche' },
    { id: 'bw-turkey',   icon: 'flame',   fa: 'بوقلمون',           en: 'Turkey',            dfa: 'در بولینگ سه استرایک پشت سر هم زدی',    den: 'Bowl three strikes in a row', zh: '三连全中', dzh: '保龄球连续三次全中', de: 'Turkey', dde: 'Wirf drei Strikes hintereinander', es: 'Pavo', des: 'Haz tres plenos seguidos en bolos', ar: 'الديك الرومي', dar: 'حقّق ثلاث ضربات كاملة متتالية', hi: 'टर्की', dhi: 'लगातार तीन स्ट्राइक करें', ru: 'Индейка', dru: 'Выбейте три страйка подряд', pt: 'Turkey', dpt: 'Faça três strikes seguidos' },
    { id: 'sp-win',      icon: 'grid',    fa: 'سر جایشان',         en: 'Back in order',     dfa: 'یک پازل کشویی را مرتب کردی',           den: 'Solve a Sliding Puzzle', zh: '归位', dzh: '完成一局数字华容道', de: 'Wieder geordnet', dde: 'Löse ein Schiebepuzzle', es: 'De vuelta en orden', des: 'Resuelve un puzle deslizante', ar: 'عاد الترتيب', dar: 'حلّ اللغز المنزلق', hi: 'फिर से क्रम में', dhi: 'एक स्लाइडिंग पहेली हल करें', ru: 'Снова по порядку', dru: 'Соберите «Пятнашки»', pt: 'De volta à ordem', dpt: 'Resolva um desafio de Peças Deslizantes' },
    { id: 'sp-five',     icon: 'crown',   fa: 'بیست‌وچهار کاشی',   en: 'Twenty-four tiles', dfa: 'پازل کشویی ۵×۵ را مرتب کردی',          den: 'Solve a 5×5 Sliding Puzzle', zh: '二十四块', dzh: '完成一局 5×5 数字华容道', de: 'Vierundzwanzig Plättchen', dde: 'Löse ein 5×5-Schiebepuzzle', es: 'Veinticuatro fichas', des: 'Resuelve un puzle deslizante de 5×5', ar: 'أربع وعشرون قطعة', dar: 'حلّ اللغز المنزلق بحجم 5×5', hi: 'चौबीस टाइलें', dhi: '5×5 की स्लाइडिंग पहेली हल करें', ru: 'Двадцать четыре фишки', dru: 'Соберите «Пятнашки» 5×5', pt: 'Vinte e quatro peças', dpt: 'Resolva um desafio 5×5 de Peças Deslizantes' },
    { id: 'sp-tidy',     icon: 'bolt',    fa: 'دست سبک',           en: 'Light touch',       dfa: 'پازل کشویی ۳×۳ را با چهل حرکت یا کمتر مرتب کردی', den: 'Solve a 3×3 Sliding Puzzle in forty moves or fewer', zh: '轻巧', dzh: '在四十步以内完成一局 3×3 数字华容道', de: 'Leichte Hand', dde: 'Löse ein 3×3-Schiebepuzzle in höchstens vierzig Zügen', es: 'Mano ligera', des: 'Resuelve un puzle deslizante de 3×3 en cuarenta movimientos o menos', ar: 'لمسة خفيفة', dar: 'حلّ اللغز المنزلق 3×3 في أربعين حركة أو أقل', hi: 'हल्का हाथ', dhi: '3×3 की स्लाइडिंग पहेली चालीस या कम चालों में हल करें', ru: 'Лёгкая рука', dru: 'Соберите «Пятнашки» 3×3 не более чем за сорок ходов', pt: 'Toque leve', dpt: 'Resolva um 3×3 de Peças Deslizantes em quarenta jogadas ou menos' },
    { id: 'jg-win',      icon: 'grid',    fa: 'تکه‌ی آخر',          en: 'Last piece',        dfa: 'یک جورچین را کامل کردی',               den: 'Finish a jigsaw', zh: '最后一块', dzh: '完成一幅拼图', de: 'Letztes Teil', dde: 'Mach ein Puzzle fertig', es: 'Última pieza', des: 'Completa un rompecabezas', ar: 'القطعة الأخيرة', dar: 'أكمل أحجية الصور', hi: 'आख़िरी टुकड़ा', dhi: 'एक जिगसॉ पहेली पूरी करें', ru: 'Последний кусочек', dru: 'Соберите пазл', pt: 'Última peça', dpt: 'Termine um quebra-cabeça' },
    { id: 'jg-48',       icon: 'crown',   fa: 'چهل‌وهشت تکه',       en: 'Forty-eight',       dfa: 'یک جورچین ۴۸ تکه را کامل کردی',        den: 'Finish a 48-piece jigsaw', zh: '四十八块', dzh: '完成一幅 48 块的拼图', de: 'Achtundvierzig', dde: 'Mach ein 48-teiliges Puzzle fertig', es: 'Cuarenta y ocho', des: 'Completa un rompecabezas de 48 piezas', ar: 'ثمانٍ وأربعون', dar: 'أكمل أحجية صور من 48 قطعة', hi: 'अड़तालीस', dhi: '48 टुकड़ों वाली जिगसॉ पहेली पूरी करें', ru: 'Сорок восемь', dru: 'Соберите пазл из 48 кусочков', pt: 'Quarenta e oito', dpt: 'Termine um quebra-cabeça de 48 peças' },
    { id: 'jg-clean',    icon: 'sparkle', fa: 'بی خطا',             en: 'Spotless',          dfa: 'یک جورچین ۲۴ تکه یا بیشتر را بی یک اشتباه کامل کردی', den: 'Finish a jigsaw of 24 pieces or more without a miss', zh: '零失误', dzh: '零失误完成一幅 24 块或以上的拼图', de: 'Fehlerlos', dde: 'Mach ein Puzzle mit 24 oder mehr Teilen ohne Fehler fertig', es: 'Impecable', des: 'Completa un rompecabezas de 24 piezas o más sin fallos', ar: 'بلا شائبة', dar: 'أكمل أحجية صور من 24 قطعة أو أكثر دون أي خطأ', hi: 'बेदाग़', dhi: '24 या ज़्यादा टुकड़ों वाली जिगसॉ पहेली बिना चूके पूरी करें', ru: 'Без промаха', dru: 'Соберите пазл из 24 кусочков или больше без единого промаха', pt: 'Sem tropeços', dpt: 'Termine um quebra-cabeça de 24 peças ou mais sem errar' },
    { id: 'ck-win',      icon: 'medal',   fa: 'پرنده',              en: 'Leapfrog',          dfa: 'یک دست چکرز را مقابل حریف بردی',      den: 'Win a checkers game against the AI', zh: '跳跃者', dzh: '对战电脑赢下一局西洋跳棋', de: 'Springer', dde: 'Gewinne eine Partie Dame gegen den Computer', es: 'Saltarín', des: 'Gana una partida de damas contra la IA', ar: 'القفّاز', dar: 'فُز بلعبة الداما ضد الروبوت', hi: 'छलांग', dhi: 'चेकर्स में कंप्यूटर को हराएँ', ru: 'Чехарда', dru: 'Обыграйте бота в шашки', pt: 'Pula-pula', dpt: 'Vença uma partida de damas contra o robô' },
    { id: 'ck-hard',     icon: 'brain',   fa: 'استاد چکرز',         en: 'Checkmaster',       dfa: 'در چکرز حریف سخت را شکست دادی',       den: 'Beat the hard AI at checkers', zh: '跳棋大师', dzh: '在西洋跳棋中击败困难电脑', de: 'Damenmeister', dde: 'Schlag den schweren Dame-Gegner', es: 'Maestro de damas', des: 'Vence a la IA difícil en las damas', ar: 'سيد الداما', dar: 'اهزم الروبوت الصعب في الداما', hi: 'चेकर्स उस्ताद', dhi: 'चेकर्स में कठिन कंप्यूटर को हराएँ', ru: 'Мастер шашек', dru: 'Обыграйте сложного бота в шашки', pt: 'Mestre das damas', dpt: 'Vença o robô difícil nas damas' },
    { id: 'ck-clean',    icon: 'crown',   fa: 'دوازده از دوازده',   en: 'Twelve of twelve',  dfa: 'چکرز را مقابل حریف بدون از دست دادن حتی یک مهره بردی', den: 'Win at checkers against the AI without losing a piece', zh: '十二子全在', dzh: '对战电脑一子不失赢下西洋跳棋', de: 'Zwölf von zwölf', dde: 'Gewinne Dame gegen den Computer, ohne einen Stein zu verlieren', es: 'Doce de doce', des: 'Gana a las damas contra la IA sin perder una ficha', ar: 'اثنا عشر من اثني عشر', dar: 'فُز في الداما ضد الروبوت دون أن تخسر قطعة', hi: 'बारह में बारह', dhi: 'एक भी गोटी गँवाए बिना चेकर्स में कंप्यूटर को हराएँ', ru: 'Двенадцать из двенадцати', dru: 'Обыграйте бота в шашки, не потеряв ни одной шашки', pt: 'Doze de doze', dpt: 'Vença nas damas contra o robô sem perder nenhuma peça' },
    { id: 'kl-win',      icon: 'crown',   fa: 'چهار پایه',         en: 'Four foundations',  dfa: 'یک دست سالیتر را بردی',              den: 'Win a game of Klondike', zh: '四堆归位', dzh: '赢下一局克朗代克', de: 'Vier Grundstapel', dde: 'Gewinne eine Partie Klondike', es: 'Cuatro bases', des: 'Gana una partida de solitario', ar: 'أربع قواعد', dar: 'فُز بلعبة كلوندايك', hi: 'चार नींवें', dhi: 'क्लोंडाइक का एक खेल जीतें', ru: 'Четыре основания', dru: 'Выиграйте партию в «Косынку»', pt: 'Quatro fundações', dpt: 'Vença uma partida de Paciência' },
    { id: 'kl-three',    icon: 'medal',   fa: 'سه‌تا سه‌تا',         en: 'Three at a time',   dfa: 'سالیتر سه‌کارتی را بردی',            den: 'Win Klondike drawing three', zh: '三张一翻', dzh: '翻三张赢下克朗代克', de: 'Drei auf einmal', dde: 'Gewinne Klondike mit drei gezogenen Karten', es: 'De tres en tres', des: 'Gana el solitario robando tres', ar: 'ثلاث في كل مرة', dar: 'فُز في كلوندايك بسحب ثلاث أوراق', hi: 'एक बार में तीन', dhi: 'तीन-तीन पत्ते उठाकर क्लोंडाइक जीतें', ru: 'По три', dru: 'Выиграйте «Косынку», открывая по три карты', pt: 'Três de cada vez', dpt: 'Vença a Paciência virando três' },
    { id: 'kl-fast',     icon: 'bolt',    fa: 'دست سبک',            en: 'Light hands',       dfa: 'سالیتر را زیر پنج دقیقه بردی',       den: 'Win Klondike in under five minutes', zh: '手快', dzh: '五分钟内赢下克朗代克', de: 'Flinke Hände', dde: 'Gewinne Klondike in unter fünf Minuten', es: 'Manos rápidas', des: 'Gana el solitario en menos de cinco minutos', ar: 'يد خفيفة', dar: 'فُز في كلوندايك في أقل من خمس دقائق', hi: 'हल्के हाथ', dhi: 'क्लोंडाइक पाँच मिनट से कम में जीतें', ru: 'Лёгкие руки', dru: 'Выиграйте «Косынку» меньше чем за пять минут', pt: 'Mãos leves', dpt: 'Vença a Paciência em menos de cinco minutos' },
    { id: 'ce-win',      icon: 'medal',   fa: 'دست خالی',           en: 'Empty-handed',      dfa: 'یک مسابقه‌ی هفت خبیث را بردی',       den: 'Win a match of Crazy Eights', zh: '两手空空', dzh: '赢下一场疯狂八', de: 'Mit leeren Händen', dde: 'Gewinne ein Match Verrückte Acht', es: 'Manos vacías', des: 'Gana una partida de ocho loco', ar: 'يد فارغة', dar: 'فُز بمباراة السبعة الماكرة', hi: 'ख़ाली हाथ', dhi: 'क्रेज़ी एट्स का एक मुक़ाबला जीतें', ru: 'С пустыми руками', dru: 'Выиграйте матч в «Сумасшедшие восьмёрки»', pt: 'De mãos vazias', dpt: 'Vença uma partida de Oito Maluco' },
    { id: 'ce-hard',     icon: 'brain',   fa: 'دیوانه‌ی حرفه‌ای',     en: 'Seasoned crazy',    dfa: 'در هفت خبیث رباتِ سخت را شکست دادی',  den: 'Beat the hard bots at Crazy Eights', zh: '老练的疯子', dzh: '在疯狂八中击败困难电脑', de: 'Erfahrener Verrückter', dde: 'Schlag die schweren Bots bei Verrückte Acht', es: 'Loco experto', des: 'Vence a los bots difíciles en el ocho loco', ar: 'ماكر محنّك', dar: 'اهزم الروبوتات الصعبة في السبعة الماكرة', hi: 'मँजा हुआ खिलाड़ी', dhi: 'क्रेज़ी एट्स में कठिन बॉटों को हराएँ', ru: 'Бывалый безумец', dru: 'Обыграйте сложных ботов в «Сумасшедшие восьмёрки»', pt: 'Maluco experiente', dpt: 'Vença os robôs difíceis no Oito Maluco' },
    { id: 'ce-eight',    icon: 'sparkle', fa: 'هشتِ آخر',            en: 'Eight to finish',   dfa: 'دست هفت خبیث را با یک هشت تمام کردی', den: 'Finish a round of Crazy Eights with an eight', zh: '以8收尾', dzh: '用一张8结束一局疯狂八', de: 'Acht zum Schluss', dde: 'Beende eine Runde Verrückte Acht mit einer Acht', es: 'Un ocho al final', des: 'Termina una ronda de ocho loco con un ocho', ar: 'ختام بالثمانية', dar: 'أنهِ جولة من السبعة الماكرة بورقة ثمانية', hi: 'आठ से अंत', dhi: 'क्रेज़ी एट्स का दौर आठ से ख़त्म करें', ru: 'Восьмёркой в конце', dru: 'Закончите раунд «Сумасшедших восьмёрок» восьмёркой', pt: 'Oito para fechar', dpt: 'Termine uma rodada de Oito Maluco com um oito' },
    { id: 'gr-win',      icon: 'medal',   fa: 'دست بسته',           en: 'Melded out',        dfa: 'یک مسابقه‌ی جین رامی را بردی',       den: 'Win a match of Gin Rummy', zh: '组合大师', dzh: '赢下一场金拉米', de: 'Ausgelegt', dde: 'Gewinne ein Match Gin Rommé', es: 'Todo combinado', des: 'Gana una partida de gin rummy', ar: 'خرجت بالمجموعات', dar: 'فُز بمباراة جين رامي', hi: 'सब जमा दिए', dhi: 'जिन रमी का एक मुक़ाबला जीतें', ru: 'Всё в комбинациях', dru: 'Выиграйте матч в джин-рамми', pt: 'Tudo combinado', dpt: 'Vença uma partida de Gin Rummy' },
    { id: 'gr-gin',      icon: 'sparkle', fa: 'جین',                en: 'Gin',               dfa: 'در جین رامی بدون هیچ کارت آزاد بستی', den: 'Go gin: knock with no deadwood at all', zh: '金', dzh: '在金拉米中零散牌敲牌', de: 'Gin', dde: 'Klopfe ganz ohne Restkarten', es: 'Gin', des: 'Cierra sin ninguna carta suelta', ar: 'جين', dar: 'أعلن جين: اطرق دون أي أوراق زائدة', hi: 'जिन', dhi: 'जिन करें: बिना किसी फ़ालतू पत्ते के नॉक करें', ru: 'Джин', dru: 'Сделайте джин: постучите вовсе без лишних карт', pt: 'Gin', dpt: 'Faça gin: bata sem nenhuma carta solta' },
    { id: 'gr-under',    icon: 'bolt',    fa: 'آندرکات',             en: 'Undercut',          dfa: 'وقتی حریف ناک کرد، با دست پایین‌تر بردی', den: 'Win a hand when the bot knocks, with lower deadwood', zh: '反超', dzh: '电脑敲牌时以更少散牌反超', de: 'Unterboten', dde: 'Gewinne ein Spiel, in dem der Bot klopft, mit weniger Restpunkten', es: 'Contragolpe', des: 'Gana una mano en la que cierra el bot, con menos sueltas', ar: 'الضربة المضادة', dar: 'فُز بيد عندما يطرق الروبوت وأوراقك الزائدة أقل', hi: 'अंडरकट', dhi: 'बॉट के नॉक करने पर कम फ़ालतू पत्तों से बाज़ी जीतें', ru: 'Подрез', dru: 'Выиграйте раздачу, когда стучит бот, с меньшим числом очков в лишних картах', pt: 'Contra-ataque', dpt: 'Vença uma mão quando o robô bater, com menos cartas soltas' },
    { id: 'sh-win',      icon: 'trophy',  fa: 'برد در شلم',          en: 'Shelem won',        dfa: 'یک مسابقه‌ی شلم را با یارت بردی',      den: 'Win a match of Shelem with your partner', zh: '谢勒姆获胜', dzh: '和搭档赢下一场谢勒姆', de: 'Shelem gewonnen', dde: 'Gewinne ein Shelem-Spiel mit deinem Partner', es: 'Shelem ganado', des: 'Gana una partida de Shelem con tu pareja', ar: 'فوز في شِلِم', dar: 'فُز بمباراة شِلِم مع شريكك', hi: 'शेलेम जीता', dhi: 'अपने साथी के साथ शेलेम का मुक़ाबला जीतें', ru: 'Победа в шелем', dru: 'Выиграйте матч в шелем вместе с напарником', pt: 'Shelem vencido', dpt: 'Vença uma partida de Shelem com seu parceiro' },
    { id: 'sh-hard',     icon: 'brain',   fa: 'استاد شلم',          en: 'Shelem master',     dfa: 'شلم را در برابر حریف سخت بردی',        den: 'Win Shelem against the hard AI', zh: '谢勒姆大师', dzh: '战胜困难的谢勒姆电脑', de: 'Shelem-Meister', dde: 'Gewinne Shelem gegen die starke KI', es: 'Maestro del Shelem', des: 'Gana al Shelem contra la IA difícil', ar: 'سيد شِلِم', dar: 'فُز في شِلِم ضد الروبوت الصعب', hi: 'शेलेम उस्ताद', dhi: 'कठिन कंप्यूटर के ख़िलाफ़ शेलेम जीतें', ru: 'Мастер шелема', dru: 'Выиграйте в шелем у сложного бота', pt: 'Mestre do Shelem', dpt: 'Vença o Shelem contra o robô difícil' },
    { id: 'sh-shelem',   icon: 'flame',   fa: 'شلم!',               en: 'Grand slam',        dfa: 'با یارت همه‌ی دست‌های یک دست شلم را بردی', den: 'Take every trick of a Shelem hand as the bidding team', zh: '全胜', dzh: '作为叫分方赢下一局谢勒姆的所有墩', de: 'Alle Stiche', dde: 'Hole als bietendes Team alle Stiche einer Shelem-Runde', es: 'Todas las bazas', des: 'Gana todas las bazas de una mano de Shelem como equipo que apostó', ar: 'الضربة الكبرى', dar: 'خذ كل أكلات يد شِلِم وأنت في فريق المزايدة', hi: 'सारे हाथ', dhi: 'बोली वाली टीम बनकर शेलेम की बाज़ी के सारे हाथ जीतें', ru: 'Большой шлем', dru: 'Возьмите все взятки раздачи шелема командой, выигравшей торг', pt: 'Grand slam', dpt: 'Faça todas as vazas de uma mão de Shelem como a dupla do lance' },
    { id: 'spi-win',     icon: 'crown',   fa: 'هشت ردیف',           en: 'Eight runs',        dfa: 'یک دست عنکبوت را بردی',              den: 'Win a game of Spider', zh: '八组归位', dzh: '赢下一局蜘蛛纸牌', de: 'Acht Reihen', dde: 'Gewinne eine Partie Spider', es: 'Ocho escaleras', des: 'Gana una partida de Spider', ar: 'ثماني سلاسل', dar: 'فُز بلعبة العنكبوت', hi: 'आठ कतारें', dhi: 'स्पाइडर का एक खेल जीतें', ru: 'Восемь мастей', dru: 'Выиграйте партию в «Паука»', pt: 'Oito sequências', dpt: 'Vença uma partida de Paciência Spider' },
    { id: 'spi-two',     icon: 'medal',   fa: 'دو خال',             en: 'Two suits',         dfa: 'عنکبوت دوخال یا سخت‌تر را بردی',       den: 'Win Spider with two or four suits', zh: '双色', dzh: '赢下双色或四色蜘蛛纸牌', de: 'Zwei Farben', dde: 'Gewinne Spider mit zwei oder vier Farben', es: 'Dos palos', des: 'Gana Spider con dos o cuatro palos', ar: 'نوعان', dar: 'فُز في العنكبوت بنوعين أو أربعة أنواع', hi: 'दो रंग', dhi: 'दो या चार रंगों के साथ स्पाइडर जीतें', ru: 'Две масти', dru: 'Выиграйте «Паука» с двумя или четырьмя мастями', pt: 'Dois naipes', dpt: 'Vença a Paciência Spider com dois ou quatro naipes' },
    { id: 'spi-four',    icon: 'brain',   fa: 'تار کامل',           en: 'The whole web',     dfa: 'عنکبوت چهارخال را بردی',             den: 'Win Spider with four suits', zh: '整张网', dzh: '赢下四色蜘蛛纸牌', de: 'Das ganze Netz', dde: 'Gewinne Spider mit vier Farben', es: 'La telaraña entera', des: 'Gana Spider con cuatro palos', ar: 'الشبكة كلها', dar: 'فُز في العنكبوت بأربعة أنواع', hi: 'पूरा जाला', dhi: 'चार रंगों के साथ स्पाइडर जीतें', ru: 'Вся паутина', dru: 'Выиграйте «Паука» с четырьмя мастями', pt: 'A teia inteira', dpt: 'Vença a Paciência Spider com quatro naipes' },
    { id: 'pr-win',      icon: 'grid',    fa: 'همه جفت',            en: 'All paired',        dfa: 'یک میز جفت‌ها را تمام کردی',           den: 'Clear a table of Pairs', zh: '全部配对', dzh: '完成一局翻牌配对', de: 'Alle gepaart', dde: 'Räume einen Tisch bei Paare ab', es: 'Todas en pareja', des: 'Completa una mesa de Parejas', ar: 'كلها أزواج', dar: 'أفرغ طاولة الأزواج', hi: 'सब जोड़े बने', dhi: 'जोड़ियाँ की एक मेज़ ख़ाली करें', ru: 'Все пары', dru: 'Очистите стол в «Парах»', pt: 'Tudo em pares', dpt: 'Limpe uma mesa do Jogo da Memória' },
    { id: 'pr-big',      icon: 'crown',   fa: 'سی‌وشش کارت',        en: 'Thirty-six cards',  dfa: 'میز ۶×۶ جفت‌ها را تمام کردی',          den: 'Clear the 6×6 table in Pairs', zh: '三十六张牌', dzh: '完成 6×6 的翻牌配对', de: 'Sechsunddreißig Karten', dde: 'Räume den 6×6-Tisch bei Paare ab', es: 'Treinta y seis cartas', des: 'Completa la mesa de 6×6 en Parejas', ar: 'ست وثلاثون ورقة', dar: 'أفرغ طاولة 6×6 في الأزواج', hi: 'छत्तीस पत्ते', dhi: 'जोड़ियाँ में 6×6 की मेज़ ख़ाली करें', ru: 'Тридцать шесть карт', dru: 'Очистите стол 6×6 в «Парах»', pt: 'Trinta e seis cartas', dpt: 'Limpe a mesa 6×6 do Jogo da Memória' },
    { id: 'pr-sharp',    icon: 'brain',   fa: 'حافظه‌ی تیز',         en: 'Sharp memory',      dfa: 'جفت‌ها را با یک‌ونیم حرکت برای هر جفت یا کمتر تمام کردی', den: 'Finish Pairs in 1.5 moves a pair or fewer', zh: '过目不忘', dzh: '平均每对不超过 1.5 步完成翻牌配对', de: 'Scharfes Gedächtnis', dde: 'Schaffe Paare mit höchstens 1,5 Zügen pro Paar', es: 'Memoria afilada', des: 'Termina Parejas con 1,5 movimientos por pareja o menos', ar: 'ذاكرة حادة', dar: 'أنهِ الأزواج بـ1.5 حركة لكل زوج أو أقل', hi: 'तेज़ याददाश्त', dhi: 'जोड़ियाँ को हर जोड़ी पर 1.5 या कम चालों में पूरा करें', ru: 'Цепкая память', dru: 'Закончите «Пары», делая не больше 1,5 хода на пару', pt: 'Memória afiada', dpt: 'Termine o Jogo da Memória com 1,5 jogada por par ou menos' },
    { id: 'gor-win',     icon: 'trophy',  fa: 'سلطان پشت‌بام',      en: 'King of the roofs', dfa: 'یک مسابقه‌ی گوریل‌ها را مقابل ربات بردی', den: 'Win a Gorillas match against the bot', zh: '屋顶之王', dzh: '对战电脑赢下一场大猩猩比赛', de: 'König der Dächer', dde: 'Gewinne ein Gorillas-Spiel gegen den Bot', es: 'Rey de las azoteas', des: 'Gana una partida de Gorilas contra el bot', ar: 'ملك السطوح', dar: 'فُز بمباراة الغوريلات ضد الروبوت', hi: 'छतों का राजा', dhi: 'गोरिल्ला में बॉट को हराएँ', ru: 'Король крыш', dru: 'Обыграйте бота в «Гориллах»', pt: 'Rei dos telhados', dpt: 'Vença uma partida de Gorilas contra o robô' },
    { id: 'gor-hard',    icon: 'brain',   fa: 'گوریل سخت‌جان',      en: 'Tough ape',         dfa: 'گوریل‌ها را مقابل ربات سخت بردی',      den: 'Beat the hard bot at Gorillas', zh: '硬核猩猩', dzh: '在大猩猩中战胜困难电脑', de: 'Zäher Affe', dde: 'Schlage den starken Bot bei Gorillas', es: 'Gorila duro', des: 'Gana al bot difícil en Gorilas', ar: 'قرد صلب', dar: 'اهزم الروبوت الصعب في الغوريلات', hi: 'तगड़ा बंदर', dhi: 'गोरिल्ला में कठिन बॉट को हराएँ', ru: 'Крутая обезьяна', dru: 'Обыграйте сложного бота в «Гориллах»', pt: 'Macaco durão', dpt: 'Vença o robô difícil em Gorilas' },
    { id: 'gor-sharp',   icon: 'bolt',    fa: 'تیر اول',            en: 'First shot',        dfa: 'در گوریل‌ها با اولین پرتاب یک دست زدی', den: 'Hit with the first throw of a round in Gorillas', zh: '一击即中', dzh: '在大猩猩中一回合第一次投掷就命中', de: 'Erster Wurf', dde: 'Triff bei Gorillas mit dem ersten Wurf einer Runde', es: 'Primer tiro', des: 'Acierta con el primer lanzamiento de una ronda en Gorilas', ar: 'الرمية الأولى', dar: 'أصب الهدف من أول رمية في جولة من الغوريلات', hi: 'पहला निशाना', dhi: 'गोरिल्ला में किसी दौर के पहले ही थ्रो से निशाना लगाएँ', ru: 'С первого броска', dru: 'Попадите первым броском раунда в «Гориллах»', pt: 'Primeiro tiro', dpt: 'Acerte com o primeiro arremesso de uma rodada em Gorilas' },
    { id: 'hop-500',     icon: 'flag',    fa: 'پانصد متر',          en: 'Five hundred metres', dfa: 'در جهش به ۵۰۰ متر رسیدی',          den: 'Reach 500 m in Hop', zh: '五百米', dzh: '在跳跳中到达 500 米', de: 'Fünfhundert Meter', dde: 'Erreiche bei Hüpf 500 m', es: 'Quinientos metros', des: 'Llega a 500 m en Salto', ar: 'خمسمئة متر', dar: 'ابلغ 500 م في القفزة', hi: 'पाँच सौ मीटर', dhi: 'उछाल में 500 m तक पहुँचें', ru: 'Пятьсот метров', dru: 'Поднимитесь на 500 м в «Прыг»', pt: 'Quinhentos metros', dpt: 'Chegue a 500 m no Pula-Pula' },
    { id: 'hop-2k',      icon: 'crown',   fa: 'بالای ابرها',        en: 'Above the clouds',  dfa: 'در جهش بی‌پایان به ۲۰۰۰ متر رسیدی',    den: 'Reach 2,000 m in endless Hop', zh: '云层之上', dzh: '在无尽跳跳中到达 2000 米', de: 'Über den Wolken', dde: 'Erreiche im endlosen Hüpf 2000 m', es: 'Sobre las nubes', des: 'Llega a 2000 m en Salto sin fin', ar: 'فوق الغيوم', dar: 'ابلغ 2,000 م في القفزة اللانهائية', hi: 'बादलों के पार', dhi: 'अंतहीन उछाल में 2,000 m तक पहुँचें', ru: 'Над облаками', dru: 'Поднимитесь на 2000 м в бесконечном «Прыг»', pt: 'Acima das nuvens', dpt: 'Chegue a 2.000 m no Pula-Pula sem fim' },
    { id: 'hop-summit',  icon: 'trophy',  fa: 'قله',                en: 'Summit',            dfa: 'در جهش روزانه به قله رسیدی',          den: 'Reach the summit of a daily Hop', zh: '登顶', dzh: '在每日跳跳中登顶', de: 'Gipfel', dde: 'Erreiche den Gipfel eines Tages-Hüpf', es: 'Cima', des: 'Llega a la cima de un Salto diario', ar: 'القمة', dar: 'ابلغ قمة القفزة اليومية', hi: 'चोटी', dhi: 'रोज़ की उछाल चुनौती में चोटी तक पहुँचें', ru: 'Вершина', dru: 'Доберитесь до вершины в задании дня «Прыг»', pt: 'Cume', dpt: 'Chegue ao cume de um Pula-Pula diário' },
    { id: 'tnk-win',     icon: 'trophy',  fa: 'فرمانده',            en: 'Commander',         dfa: 'یک مسابقه‌ی تانک‌ها را مقابل ربات بردی', den: 'Win a Tanks match against the bot', zh: '指挥官', dzh: '对战电脑赢下一场坦克比赛', de: 'Kommandant', dde: 'Gewinne ein Panzer-Spiel gegen den Bot', es: 'Comandante', des: 'Gana una partida de Tanques contra el bot', ar: 'القائد', dar: 'فُز بمباراة الدبابات ضد الروبوت', hi: 'कमांडर', dhi: 'टैंक में बॉट को हराएँ', ru: 'Командир', dru: 'Обыграйте бота в «Танках»', pt: 'Comandante', dpt: 'Vença uma partida de Tanques contra o robô' },
    { id: 'tnk-hard',    icon: 'brain',   fa: 'زره‌پوش',            en: 'Armoured',          dfa: 'تانک‌ها را مقابل ربات سخت بردی',       den: 'Beat the hard bot at Tanks', zh: '铁甲', dzh: '在坦克中战胜困难电脑', de: 'Gepanzert', dde: 'Schlage den starken Bot bei Panzer', es: 'Blindado', des: 'Gana al bot difícil en Tanques', ar: 'مدرّع', dar: 'اهزم الروبوت الصعب في الدبابات', hi: 'बख़्तरबंद', dhi: 'टैंक में कठिन बॉट को हराएँ', ru: 'Бронированный', dru: 'Обыграйте сложного бота в «Танках»', pt: 'Blindado', dpt: 'Vença o robô difícil em Tanques' },
    { id: 'tnk-big',     icon: 'flame',   fa: 'ضربه‌ی کاری',         en: 'Direct hit',        dfa: 'در تانک‌ها با یک شلیک ۴۰ امتیاز گرفتی', den: 'Score 40 with one shot in Tanks', zh: '直接命中', dzh: '在坦克中一发打出 40 分', de: 'Volltreffer', dde: 'Hol bei Panzer 40 Punkte mit einem Schuss', es: 'Impacto directo', des: 'Consigue 40 puntos de un disparo en Tanques', ar: 'إصابة مباشرة', dar: 'سجّل 40 بطلقة واحدة في الدبابات', hi: 'सीधा वार', dhi: 'टैंक में एक गोले से 40 अंक बनाएँ', ru: 'Прямое попадание', dru: 'Наберите 40 одним выстрелом в «Танках»', pt: 'Tiro certeiro', dpt: 'Marque 40 com um tiro em Tanques' },
    { id: 'pp-win',      icon: 'trophy',  fa: 'سرویس برنده',        en: 'Winning serve',     dfa: 'یک مسابقه‌ی پینگ‌پنگ را مقابل ربات بردی', den: 'Win a Ping Pong match against the bot', zh: '制胜发球', dzh: '对战电脑赢下一场乒乓球比赛', de: 'Siegesaufschlag', dde: 'Gewinne ein Pingpong-Spiel gegen den Bot', es: 'Saque ganador', des: 'Gana una partida de Ping-pong contra el bot', ar: 'إرسال رابح', dar: 'فُز بمباراة تنس الطاولة ضد الروبوت', hi: 'जिताऊ सर्व', dhi: 'पिंग पोंग में बॉट को हराएँ', ru: 'Победная подача', dru: 'Обыграйте бота в пинг-понг', pt: 'Saque vencedor', dpt: 'Vença uma partida de Pingue-Pongue contra o robô' },
    { id: 'pp-hard',     icon: 'brain',   fa: 'دست سریع',           en: 'Quick hands',       dfa: 'پینگ‌پنگ را مقابل ربات سخت بردی',       den: 'Beat the hard bot at Ping Pong', zh: '快手', dzh: '在乒乓球中战胜困难电脑', de: 'Schnelle Hände', dde: 'Schlage den starken Bot bei Pingpong', es: 'Manos rápidas', des: 'Gana al bot difícil en Ping-pong', ar: 'يد سريعة', dar: 'اهزم الروبوت الصعب في تنس الطاولة', hi: 'तेज़ हाथ', dhi: 'पिंग पोंग में कठिन बॉट को हराएँ', ru: 'Быстрые руки', dru: 'Обыграйте сложного бота в пинг-понг', pt: 'Reflexo rápido', dpt: 'Vença o robô difícil no Pingue-Pongue' },
    { id: 'pp-rally',    icon: 'flame',   fa: 'رالی بلند',          en: 'Long rally',        dfa: 'در پینگ‌پنگ یک رالی بیست‌ضربه‌ای زدی',   den: 'Play a 20-hit rally in Ping Pong', zh: '长回合', dzh: '在乒乓球中打出 20 拍的回合', de: 'Langer Ballwechsel', dde: 'Spiel bei Pingpong einen Ballwechsel mit 20 Schlägen', es: 'Peloteo largo', des: 'Juega un peloteo de 20 golpes en Ping-pong', ar: 'تبادل طويل', dar: 'العب تبادلًا من 20 ضربة في تنس الطاولة', hi: 'लंबी रैली', dhi: 'पिंग पोंग में 20 शॉट की रैली खेलें', ru: 'Долгий розыгрыш', dru: 'Сыграйте розыгрыш из 20 ударов в пинг-понг', pt: 'Troca longa', dpt: 'Faça uma troca de 20 rebatidas no Pingue-Pongue' },
    { id: 'air-win',     icon: 'trophy',  fa: 'دروازه‌ی باز',        en: 'Open goal',         dfa: 'یک مسابقه‌ی ایرهاکی را مقابل ربات بردی', den: 'Win an Air Hockey match against the bot', zh: '空门', dzh: '对战电脑赢下一场桌上冰球比赛', de: 'Offenes Tor', dde: 'Gewinne ein Airhockey-Spiel gegen den Bot', es: 'Portería abierta', des: 'Gana una partida de Air hockey contra el bot', ar: 'مرمى مفتوح', dar: 'فُز بمباراة هوكي الهواء ضد الروبوت', hi: 'खुला गोल', dhi: 'एयर हॉकी में बॉट को हराएँ', ru: 'Пустые ворота', dru: 'Обыграйте бота в аэрохоккей', pt: 'Gol aberto', dpt: 'Vença uma partida de Hóquei de Mesa contra o robô' },
    { id: 'air-hard',    icon: 'brain',   fa: 'دست نئونی',          en: 'Neon hands',        dfa: 'ایرهاکی را مقابل ربات سخت بردی',       den: 'Beat the hard bot at Air Hockey', zh: '霓虹之手', dzh: '在桌上冰球中战胜困难电脑', de: 'Neonhände', dde: 'Schlage den starken Bot bei Airhockey', es: 'Manos de neón', des: 'Gana al bot difícil en Air hockey', ar: 'أيدي النيون', dar: 'اهزم الروبوت الصعب في هوكي الهواء', hi: 'नियॉन हाथ', dhi: 'एयर हॉकी में कठिन बॉट को हराएँ', ru: 'Неоновые руки', dru: 'Обыграйте сложного бота в аэрохоккей', pt: 'Mãos de neon', dpt: 'Vença o robô difícil no Hóquei de Mesa' },
    { id: 'air-shut',    icon: 'shield',  fa: 'دروازه‌ی بسته',       en: 'Clean sheet',       dfa: 'ایرهاکی را مقابل ربات هفت بر هیچ بردی', den: 'Win Air Hockey 7–0 against the bot', zh: '零失球', dzh: '在桌上冰球中以 7 比 0 战胜电脑', de: 'Weiße Weste', dde: 'Gewinne Airhockey 7:0 gegen den Bot', es: 'Portería a cero', des: 'Gana 7–0 al bot en Air hockey', ar: 'شباك نظيفة', dar: 'فُز في هوكي الهواء 7–0 ضد الروبوت', hi: 'क्लीन शीट', dhi: 'एयर हॉकी में बॉट को 7–0 से हराएँ', ru: 'На ноль', dru: 'Обыграйте бота в аэрохоккей со счётом 7:0', pt: 'Gol zero', dpt: 'Vença o Hóquei de Mesa por 7–0 contra o robô' },
    { id: 'smn-10',      icon: 'star',    fa: 'حافظه‌ی ده‌تایی',      en: 'Ten in a row',      dfa: 'در سایمون به دور ۱۰ رسیدی',            den: 'Reach round 10 in Echo', zh: '十连', dzh: '在闪灯记忆中到达第 10 轮', de: 'Zehn am Stück', dde: 'Erreiche bei Echo Runde 10', es: 'Diez seguidos', des: 'Llega a la ronda 10 en Eco', ar: 'عشرة متتالية', dar: 'ابلغ الجولة 10 في الصدى', hi: 'लगातार दस', dhi: 'गूँज में दौर 10 तक पहुँचें', ru: 'Десять подряд', dru: 'Дойдите до 10-го раунда в «Эхо»', pt: 'Dez seguidos', dpt: 'Chegue à rodada 10 no Eco' },
    { id: 'smn-20',      icon: 'brain',   fa: 'حافظه‌ی آهنین',       en: 'Iron memory',       dfa: 'در سایمون به دور ۲۰ رسیدی',            den: 'Reach round 20 in Echo', zh: '钢铁记忆', dzh: '在闪灯记忆中到达第 20 轮', de: 'Eisernes Gedächtnis', dde: 'Erreiche bei Echo Runde 20', es: 'Memoria de hierro', des: 'Llega a la ronda 20 en Eco', ar: 'ذاكرة حديدية', dar: 'ابلغ الجولة 20 في الصدى', hi: 'फ़ौलादी याददाश्त', dhi: 'गूँज में दौर 20 तक पहुँचें', ru: 'Железная память', dru: 'Дойдите до 20-го раунда в «Эхо»', pt: 'Memória de ferro', dpt: 'Chegue à rodada 20 no Eco' },
    { id: 'smn-daily',   icon: 'calendar', fa: 'پژواک روز',          en: 'Echo of the day',   dfa: 'در سایمون روزانه به دور ۸ رسیدی',       den: 'Reach round 8 in a daily Echo', zh: '每日回响', dzh: '在每日闪灯记忆中到达第 8 轮', de: 'Echo des Tages', dde: 'Erreiche bei einem Tages-Echo Runde 8', es: 'Eco del día', des: 'Llega a la ronda 8 en un Eco diario', ar: 'صدى اليوم', dar: 'ابلغ الجولة 8 في الصدى اليومي', hi: 'आज की गूँज', dhi: 'रोज़ की गूँज में दौर 8 तक पहुँचें', ru: 'Эхо дня', dru: 'Дойдите до 8-го раунда в задании дня «Эхо»', pt: 'Eco do dia', dpt: 'Chegue à rodada 8 num Eco diário' },
    { id: 'lit-perfect', icon: 'star',    fa: 'بی‌حرکت اضافه',      en: 'Not one too many',  dfa: 'یک خاموشی ۵×۵ یا بزرگ‌تر را با کمترین حرکت حل کردی', den: 'Solve a 5×5 or larger Lights Off in the fewest moves', zh: '一步不多', dzh: '用最少步数解开一道 5×5 或更大的关灯', de: 'Kein Zug zu viel', dde: 'Löse ein Lichter aus ab 5×5 mit den wenigsten Zügen', es: 'Ni uno de más', des: 'Resuelve un Apagón de 5×5 o más con el mínimo de movimientos', ar: 'ولا حركة زائدة', dar: 'حلّ إطفاء الأنوار 5×5 أو أكبر بأقل عدد من الحركات', hi: 'एक भी फ़ालतू नहीं', dhi: '5×5 या बड़ी बत्ती बुझाओ पहेली कम से कम चालों में हल करें', ru: 'Ни одного лишнего', dru: 'Решите «Выключатели» 5×5 или больше за наименьшее число ходов', pt: 'Nenhuma a mais', dpt: 'Resolva um Apagão 5×5 ou maior com o mínimo de jogadas' },
    { id: 'lit-big',     icon: 'brain',   fa: 'شهر خاموش',          en: 'Blackout',          dfa: 'یک خاموشی ۷×۷ را حل کردی',              den: 'Solve a 7×7 Lights Off', zh: '全城熄灯', dzh: '解开一道 7×7 的关灯', de: 'Stromausfall', dde: 'Löse ein Lichter aus in 7×7', es: 'Ciudad a oscuras', des: 'Resuelve un Apagón de 7×7', ar: 'ظلام دامس', dar: 'حلّ إطفاء الأنوار 7×7', hi: 'पूरा अँधेरा', dhi: '7×7 की बत्ती बुझाओ पहेली हल करें', ru: 'Полная темнота', dru: 'Решите «Выключатели» 7×7', pt: 'Escuridão total', dpt: 'Resolva um Apagão 7×7' },
    { id: 'lit-daily',   icon: 'calendar', fa: 'خاموشی روز',         en: 'Lights out today',  dfa: 'خاموشی روزانه را با کمترین حرکت حل کردی', den: 'Solve the daily Lights Off in the fewest moves', zh: '今日熄灯', dzh: '用最少步数解开每日关灯', de: 'Heute alles aus', dde: 'Löse das tägliche Lichter aus mit den wenigsten Zügen', es: 'Apagón del día', des: 'Resuelve el Apagón diario con el mínimo de movimientos', ar: 'أُطفئت اليوم', dar: 'حلّ إطفاء الأنوار اليومي بأقل عدد من الحركات', hi: 'आज बत्ती गुल', dhi: 'रोज़ की बत्ती बुझाओ पहेली कम से कम चालों में हल करें', ru: 'Свет погашен', dru: 'Решите задание дня «Выключатели» за наименьшее число ходов', pt: 'Luzes apagadas hoje', dpt: 'Resolva o Apagão diário com o mínimo de jogadas' },
    { id: 'cor-win',     icon: 'trophy',  fa: 'آن طرف راهرو',       en: 'Through the corridor', dfa: 'یک بازی راهرو را مقابل ربات بردی', den: 'Win a game of Corridor against the bot', zh: '穿过走廊', dzh: '对战电脑赢下一局走廊', de: 'Durch den Korridor', dde: 'Gewinne eine Partie Korridor gegen den Bot', es: 'Al otro lado', des: 'Gana una partida de Pasillo contra el bot', ar: 'عبر الممر', dar: 'فُز بلعبة الممر ضد الروبوت', hi: 'गलियारे के पार', dhi: 'गलियारे में बॉट को हराएँ', ru: 'Сквозь коридор', dru: 'Обыграйте бота в «Коридор»', pt: 'Pelo corredor', dpt: 'Vença uma partida de Corredor contra o robô' },
    { id: 'cor-hard',    icon: 'brain',   fa: 'معمار دیوارها',       en: 'Master builder',    dfa: 'راهرو را مقابل ربات سخت بردی',          den: 'Beat the hard bot at Corridor', zh: '筑墙大师', dzh: '在走廊中战胜困难电脑', de: 'Baumeister', dde: 'Schlage den starken Bot bei Korridor', es: 'Maestro de obras', des: 'Gana al bot difícil en Pasillo', ar: 'البنّاء الماهر', dar: 'اهزم الروبوت الصعب في الممر', hi: 'उस्ताद कारीगर', dhi: 'गलियारे में कठिन बॉट को हराएँ', ru: 'Мастер-строитель', dru: 'Обыграйте сложного бота в «Коридор»', pt: 'Mestre de obras', dpt: 'Vença o robô difícil no Corredor' },
    { id: 'cor-flag',    icon: 'flag',    fa: 'زیر پرچم',           en: 'Under the flag',    dfa: 'یک بازی پرچم راهرو را مقابل ربات بردی',   den: 'Win a flag game of Corridor against the bot', zh: '旗下', dzh: '对战电脑赢下一局带旗子的走廊', de: 'Unter der Fahne', dde: 'Gewinne ein Fahnenspiel Korridor gegen den Bot', es: 'Bajo la bandera', des: 'Gana una partida de Pasillo con bandera contra el bot', ar: 'تحت الراية', dar: 'فُز بلعبة الأعلام في الممر ضد الروبوت', hi: 'झंडे तले', dhi: 'गलियारे के झंडे वाले खेल में बॉट को हराएँ', ru: 'Под флагом', dru: 'Обыграйте бота в «Коридор» в игре с флагами', pt: 'Sob a bandeira', dpt: 'Vença uma partida com bandeiras no Corredor contra o robô' },
    { id: 'lnk-win',     icon: 'link',    fa: 'پل زدی',             en: 'Bridged',           dfa: 'یک بازی پل‌بند را مقابل ربات بردی', den: 'Win a game of Link Up against the bot', zh: '架桥成功', dzh: '对战电脑赢下一局连桥', de: 'Brücke geschlagen', dde: 'Gewinne eine Partie Brückenschlag gegen den Bot', es: 'Enlazado', des: 'Gana una partida de Enlaces contra el bot', pl: 'Połączone', dpl: 'Wygraj partię Połączeń z botem', fr: 'Pont jeté', dfr: 'Gagne une partie de Liaisons contre le bot', ar: 'موصول', dar: 'فُز بلعبة الوصل ضد الروبوت', hi: 'पुल बना', dhi: 'कड़ी जोड़ो में बॉट को हराएँ', ru: 'Мост построен', dru: 'Обыграйте бота в «Связку»', pt: 'Ligado', dpt: 'Vença uma partida de Conexões contra o robô' },
    { id: 'lnk-hard',    icon: 'brain',   fa: 'پل‌ساز',             en: 'Bridge builder',    dfa: 'پل‌بند را مقابل ربات سخت بردی',     den: 'Beat the hard bot at Link Up', zh: '造桥能手', dzh: '在连桥中战胜困难电脑', de: 'Brückenbauer', dde: 'Schlage den starken Bot bei Brückenschlag', es: 'Constructor de puentes', des: 'Gana al bot difícil en Enlaces', pl: 'Budowniczy mostów', dpl: 'Pokonaj trudnego bota w Połączeniach', fr: 'Bâtisseur de ponts', dfr: 'Bats le bot difficile à Liaisons', ar: 'باني الجسور', dar: 'اهزم الروبوت الصعب في الوصل', hi: 'पुल निर्माता', dhi: 'कड़ी जोड़ो में कठिन बॉट को हराएँ', ru: 'Строитель мостов', dru: 'Обыграйте сложного бота в «Связку»', pt: 'Construtor de pontes', dpt: 'Vença o robô difícil em Conexões' },
    { id: 'lnk-four',    icon: 'grid',    fa: 'چهار نفر سر یک صفحه', en: 'Four at one board', dfa: 'یک بازی چهارنفره‌ی پل‌بند را تمام کردی', den: 'Finish a four-player game of Link Up', zh: '四人一盘', dzh: '下完一局四人连桥', de: 'Vier an einem Brett', dde: 'Spiele eine Partie Brückenschlag zu viert zu Ende', es: 'Cuatro en un tablero', des: 'Termina una partida de Enlaces a cuatro', pl: 'Czworo przy planszy', dpl: 'Dokończ partię Połączeń w cztery osoby', fr: 'Quatre autour du plateau', dfr: 'Termine une partie de Liaisons à quatre', ar: 'أربعة على لوحة واحدة', dar: 'أنهِ لعبة الوصل بأربعة لاعبين', hi: 'एक बोर्ड पर चार', dhi: 'कड़ी जोड़ो का चार खिलाड़ियों वाला खेल पूरा करें', ru: 'Вчетвером за доской', dru: 'Доиграйте «Связку» на четырёх игроков', pt: 'Quatro na mesa', dpt: 'Termine uma partida de Conexões com quatro jogadores' },
    { id: 'sum-clean',   icon: 'star',    fa: 'حساب تمیز',          en: 'Clean sums',        dfa: 'یک جمع‌های ۶×۶ یا بزرگ‌تر را بدون اشتباه و راهنمایی حل کردی', den: 'Solve a 6×6 or larger Sums with no mistake and no hint', zh: '干净的和', dzh: '不出错不用提示解开一道 6×6 或更大的数和', de: 'Saubere Summen', dde: 'Löse Summen ab 6×6 ohne Fehler und ohne Tipp', es: 'Cuentas limpias', des: 'Resuelve unas Sumas de 6×6 o más sin errores ni pistas', pl: 'Czyste sumy', dpl: 'Rozwiąż Sumy 6×6 lub większe bez błędu i podpowiedzi', fr: 'Calcul propre', dfr: 'Résous des Sommes 6×6 ou plus sans erreur ni indice', ar: 'مجاميع نظيفة', dar: 'حلّ المجاميع 6×6 أو أكبر دون خطأ ودون تلميح', hi: 'साफ़ हिसाब', dhi: '6×6 या बड़ा योगफल बिना ग़लती और बिना संकेत के हल करें', ru: 'Чистые суммы', dru: 'Решите «Суммы» 6×6 или больше без ошибок и подсказок', pt: 'Somas limpas', dpt: 'Resolva um Somas 6×6 ou maior sem erros e sem dicas' },
    { id: 'sum-big',     icon: 'brain',   fa: 'جمع بزرگ',           en: 'Grand total',       dfa: 'یک جمع‌های ۷×۷ را حل کردی',            den: 'Solve a 7×7 Sums', zh: '大总和', dzh: '解开一道 7×7 的数和', de: 'Gesamtsumme', dde: 'Löse Summen in 7×7', es: 'Gran total', des: 'Resuelve unas Sumas de 7×7', pl: 'Suma całkowita', dpl: 'Rozwiąż Sumy 7×7', fr: 'Grand total', dfr: 'Résous des Sommes 7×7', ar: 'المجموع الكبير', dar: 'حلّ المجاميع 7×7', hi: 'कुल जोड़', dhi: '7×7 का योगफल हल करें', ru: 'Общий итог', dru: 'Решите «Суммы» 7×7', pt: 'Total geral', dpt: 'Resolva um Somas 7×7' },
    { id: 'sum-daily',   icon: 'calendar', fa: 'جمع روز',            en: 'Sums of the day',   dfa: 'جمع‌های روزانه را بدون اشتباه حل کردی', den: 'Solve the daily Sums with no mistake', zh: '今日之和', dzh: '不出错解开每日数和', de: 'Summen des Tages', dde: 'Löse die Summen des Tages ohne Fehler', es: 'Sumas del día', des: 'Resuelve las Sumas diarias sin errores', pl: 'Sumy dnia', dpl: 'Rozwiąż codzienne Sumy bez błędu', fr: 'Sommes du jour', dfr: 'Résous les Sommes du jour sans erreur', ar: 'مجاميع اليوم', dar: 'حلّ المجاميع اليومية دون خطأ', hi: 'आज का योगफल', dhi: 'रोज़ का योगफल बिना ग़लती के हल करें', ru: 'Суммы дня', dru: 'Решите задание дня «Суммы» без ошибок', pt: 'Somas do dia', dpt: 'Resolva o Somas diário sem erros' },
    { id: 'tw-30',       icon: 'flag',    fa: 'سی طبقه',            en: 'Thirty floors',     dfa: 'در برج‌ساز به ارتفاع ۳۰ رسیدی', den: 'Reach a height of 30 in Tower Up', zh: '三十层', dzh: '在叠高楼中盖到 30 层', de: 'Dreißig Stockwerke', dde: 'Erreiche bei Turmbau eine Höhe von 30', es: 'Treinta pisos', des: 'Llega a una altura de 30 en Torre arriba', pl: 'Trzydzieści pięter', dpl: 'Osiągnij wysokość 30 w Wieżowcu', fr: 'Trente étages', dfr: 'Atteins une hauteur de 30 au Gratte-ciel', ar: 'ثلاثون طابقًا', dar: 'ابلغ ارتفاع 30 في البرج العالي', hi: 'तीस मंज़िलें', dhi: 'ऊँचा टावर में 30 की ऊँचाई तक पहुँचें', ru: 'Тридцать этажей', dru: 'Достройте до высоты 30 в «Башне ввысь»', pt: 'Trinta andares', dpt: 'Chegue à altura 30 no Arranha-Céu' },
    { id: 'tw-perfect',  icon: 'star',    fa: 'دست ثابت',           en: 'Steady hand',       dfa: 'در برج‌ساز ده فرود بی‌نقص پشت سر هم داشتی', den: 'Make ten perfect drops in a row in Tower Up', zh: '稳如磐石', dzh: '在叠高楼中连续十次完美落下', de: 'Ruhige Hand', dde: 'Schaffe bei Turmbau zehn perfekte Treffer in Folge', es: 'Pulso firme', des: 'Logra diez encajes perfectos seguidos en Torre arriba', pl: 'Pewna ręka', dpl: 'Wykonaj dziesięć idealnych zrzutów z rzędu w Wieżowcu', fr: 'Main sûre', dfr: 'Réussis dix poses parfaites d’affilée au Gratte-ciel', ar: 'يد ثابتة', dar: 'أسقط عشر قطع مثالية متتالية في البرج العالي', hi: 'सधा हुआ हाथ', dhi: 'ऊँचा टावर में लगातार दस सटीक ब्लॉक गिराएँ', ru: 'Твёрдая рука', dru: 'Сделайте десять идеальных бросков подряд в «Башне ввысь»', pt: 'Mão de pedreiro', dpt: 'Faça dez encaixes perfeitos seguidos no Arranha-Céu' },
    { id: 'tw-daily',    icon: 'calendar', fa: 'برج روز',           en: 'Tower of the day',  dfa: 'در برج روزانه به ارتفاع ۲۵ رسیدی', den: 'Reach a height of 25 in a daily Tower Up', zh: '今日高楼', dzh: '在每日叠高楼中盖到 25 层', de: 'Turm des Tages', dde: 'Erreiche bei einem Tages-Turmbau eine Höhe von 25', es: 'Torre del día', des: 'Llega a una altura de 25 en una Torre arriba diaria', pl: 'Wieża dnia', dpl: 'Osiągnij wysokość 25 w codziennym Wieżowcu', fr: 'Tour du jour', dfr: 'Atteins une hauteur de 25 au Gratte-ciel du jour', ar: 'برج اليوم', dar: 'ابلغ ارتفاع 25 في البرج العالي اليومي', hi: 'आज का टावर', dhi: 'रोज़ के ऊँचा टावर में 25 की ऊँचाई तक पहुँचें', ru: 'Башня дня', dru: 'Достройте до высоты 25 в задании дня «Башня ввысь»', pt: 'Torre do dia', dpt: 'Chegue à altura 25 num Arranha-Céu diário' },
    { id: 'dom-win',     icon: 'trophy',  fa: 'دومینوباز',          en: 'Bones player',      dfa: 'یک مسابقه‌ی دومینو را مقابل ربات بردی', den: 'Win a game of Dominoes against the bot', zh: '骨牌高手', dzh: '对战电脑赢下一场多米诺', de: 'Steineleger', dde: 'Gewinne ein Domino-Match gegen den Bot', es: 'Fichero', des: 'Gana una partida de Dominó contra el bot', pl: 'Kościarz', dpl: 'Wygraj mecz Domina z botem', fr: 'Poseur de dominos', dfr: 'Gagne une partie de Dominos contre le bot', ar: 'لاعب الأحجار', dar: 'فُز بلعبة الدومينو ضد الروبوت', hi: 'गोटियों का खिलाड़ी', dhi: 'डोमिनो में बॉट को हराएँ', ru: 'Доминошник', dru: 'Обыграйте бота в домино', pt: 'Dominozeiro', dpt: 'Vença uma partida de Dominó contra o robô' },
    { id: 'dom-hard',    icon: 'brain',   fa: 'استاد کاشی',         en: 'Master of the tiles', dfa: 'دومینو را مقابل ربات سخت بردی',     den: 'Beat the hard bot at Dominoes', zh: '骨牌大师', dzh: '在多米诺中战胜困难电脑', de: 'Meister der Steine', dde: 'Schlage den starken Bot bei Domino', es: 'Maestro del dominó', des: 'Gana al bot difícil en Dominó', pl: 'Mistrz kostek', dpl: 'Pokonaj trudnego bota w Dominie', fr: 'Maître des dominos', dfr: 'Bats le bot difficile aux Dominos', ar: 'سيد الأحجار', dar: 'اهزم الروبوت الصعب في الدومينو', hi: 'टाइलों का उस्ताद', dhi: 'डोमिनो में कठिन बॉट को हराएँ', ru: 'Мастер костяшек', dru: 'Обыграйте сложного бота в домино', pt: 'Mestre das pedras', dpt: 'Vença o robô difícil no Dominó' },
    { id: 'dom-big',     icon: 'star',    fa: 'ضربه‌ی بیست',         en: 'Big count',         dfa: 'در دومینو با یک کاشی ۲۰ امتیاز یا بیشتر گرفتی', den: 'Score 20 or more with one tile in Dominoes', zh: '一手二十', dzh: '在多米诺中一张牌得 20 分以上', de: 'Großer Wurf', dde: 'Hol bei Domino mit einem Stein 20 Punkte oder mehr', es: 'Gran cuenta', des: 'Suma 20 o más con una ficha en Dominó', pl: 'Duża suma', dpl: 'Zdobądź 20 lub więcej punktów jedną kostką w Dominie', fr: 'Gros coup', dfr: 'Marque 20 points ou plus avec un seul domino', ar: 'حصيلة كبيرة', dar: 'سجّل 20 أو أكثر بحجر واحد في الدومينو', hi: 'बड़ी गिनती', dhi: 'डोमिनो में एक टाइल से 20 या ज़्यादा अंक बनाएँ', ru: 'Крупный счёт', dru: 'Наберите 20 или больше одной костяшкой в домино', pt: 'Grande contagem', dpt: 'Marque 20 ou mais com uma peça no Dominó' },
    { id: 'ws-perfect',  icon: 'star',    fa: 'ریزش بی‌خطا',        en: 'Clean pour',        dfa: 'یک رنگ‌ریز متوسط یا سخت را در حد هدف مرتب کردی', den: 'Sort a medium or hard Water Sort within the target', zh: '一滴不洒', dzh: '在目标步数内解开一道中等或困难的倒水排序', de: 'Sauber gegossen', dde: 'Sortiere eine mittlere oder schwere Wassersortierung im Ziel', es: 'Vertido limpio', des: 'Resuelve un Ordena el agua medio o difícil dentro de la meta', pl: 'Czyste przelanie', dpl: 'Rozwiąż średnie lub trudne Sortowanie wody w ramach celu', fr: 'Versement net', dfr: 'Résous un Tri de l’eau moyen ou difficile dans l’objectif', ar: 'سكب نظيف', dar: 'رتّب فرز الماء المتوسط أو الصعب ضمن الهدف', hi: 'सधी धार', dhi: 'मध्यम या कठिन रंग छँटाई लक्ष्य के भीतर पूरी करें', ru: 'Чистый перелив', dru: 'Решите среднюю или сложную «Сортировку воды» в пределах цели', pt: 'Despejo limpo', dpt: 'Resolva um Separa Cores médio ou difícil dentro da meta' },
    { id: 'ws-hard',     icon: 'palette', fa: 'یازده رنگ',          en: 'Eleven colours',    dfa: 'یک رنگ‌ریز سخت را بی لوله‌ی اضافه مرتب کردی', den: 'Sort a hard Water Sort without the extra tube', zh: '十一色', dzh: '不加试管解开一道困难的倒水排序', de: 'Elf Farben', dde: 'Sortiere eine schwere Wassersortierung ohne Extra-Röhrchen', es: 'Once colores', des: 'Resuelve un Ordena el agua difícil sin el tubo extra', pl: 'Jedenaście kolorów', dpl: 'Rozwiąż trudne Sortowanie wody bez dodatkowej probówki', fr: 'Onze couleurs', dfr: 'Résous un Tri de l’eau difficile sans tube en plus', ar: 'أحد عشر لونًا', dar: 'رتّب فرز الماء الصعب دون الأنبوب الإضافي', hi: 'ग्यारह रंग', dhi: 'कठिन रंग छँटाई अतिरिक्त नली के बिना पूरी करें', ru: 'Одиннадцать цветов', dru: 'Решите сложную «Сортировку воды» без запасной пробирки', pt: 'Onze cores', dpt: 'Resolva um Separa Cores difícil sem o tubo extra' },
    { id: 'ws-daily',    icon: 'calendar', fa: 'رنگ‌ریز روز',        en: 'Sorted today',      dfa: 'رنگ‌ریز روزانه را در حد هدف مرتب کردی', den: 'Sort the daily Water Sort within the target', zh: '今日排好', dzh: '在目标步数内解开每日倒水排序', de: 'Heute sortiert', dde: 'Sortiere die tägliche Wassersortierung im Ziel', es: 'Ordenado hoy', des: 'Resuelve el Ordena el agua diario dentro de la meta', pl: 'Posortowane dziś', dpl: 'Rozwiąż codzienne Sortowanie wody w ramach celu', fr: 'Trié aujourd’hui', dfr: 'Résous le Tri de l’eau du jour dans l’objectif', ar: 'مرتّب اليوم', dar: 'رتّب فرز الماء اليومي ضمن الهدف', hi: 'आज छँट गए', dhi: 'रोज़ की रंग छँटाई लक्ष्य के भीतर पूरी करें', ru: 'Разлито сегодня', dru: 'Решите задание дня «Сортировка воды» в пределах цели', pt: 'Tudo separado hoje', dpt: 'Resolva o Separa Cores diário dentro da meta' },
    { id: 'fb-win',      icon: 'trophy',  fa: 'سوت پایان',          en: 'Final whistle',     dfa: 'در فوتبال دکمه‌ای ربات را بردی', den: 'Beat the bot at Button Football', zh: '终场哨', dzh: '在按钮足球中战胜电脑', de: 'Abpfiff', dde: 'Schlag den Bot beim Knopffußball', es: 'Pitido final', des: 'Gana al bot en Fútbol de chapas', pl: 'Ostatni gwizdek', dpl: 'Pokonaj bota w Piłkarzykach guzikowych', fr: 'Coup de sifflet final', dfr: 'Bats le bot au Foot à boutons', ar: 'صافرة النهاية', dar: 'اهزم الروبوت في كرة الأزرار', hi: 'आख़िरी सीटी', dhi: 'बटन फ़ुटबॉल में बॉट को हराएँ', ru: 'Финальный свисток', dru: 'Обыграйте бота в «Пуговичный футбол»', pt: 'Apito final', dpt: 'Vença o robô no Futebol de Botão' },
    { id: 'fb-hard',     icon: 'star',    fa: 'قهرمان جام',         en: 'Cup winner',        dfa: 'در فوتبال دکمه‌ای ربات سخت را بردی', den: 'Beat the hard bot at Button Football', zh: '冠军', dzh: '在按钮足球中战胜困难电脑', de: 'Pokalsieger', dde: 'Schlag den schweren Bot beim Knopffußball', es: 'Campeón de copa', des: 'Gana al bot difícil en Fútbol de chapas', pl: 'Zdobywca pucharu', dpl: 'Pokonaj trudnego bota w Piłkarzykach guzikowych', fr: 'Vainqueur de la coupe', dfr: 'Bats le bot difficile au Foot à boutons', ar: 'بطل الكأس', dar: 'اهزم الروبوت الصعب في كرة الأزرار', hi: 'कप विजेता', dhi: 'बटन फ़ुटबॉल में कठिन बॉट को हराएँ', ru: 'Обладатель кубка', dru: 'Обыграйте сложного бота в «Пуговичный футбол»', pt: 'Campeão da taça', dpt: 'Vença o robô difícil no Futebol de Botão' },
    { id: 'fb-shut',     icon: 'shield',  fa: 'دروازه‌ی بسته',      en: 'Clean sheet',       dfa: 'در فوتبال دکمه‌ای بی‌آنکه گل بخوری ربات را بردی', den: 'Beat the bot at Button Football without letting in a goal', zh: '零失球', dzh: '在按钮足球中零失球战胜电脑', de: 'Weiße Weste', dde: 'Schlag den Bot beim Knopffußball ohne Gegentor', es: 'Portería a cero', des: 'Gana al bot en Fútbol de chapas sin recibir un gol', pl: 'Czyste konto', dpl: 'Pokonaj bota w Piłkarzykach guzikowych bez straty gola', fr: 'Cage inviolée', dfr: 'Bats le bot au Foot à boutons sans encaisser de but', ar: 'شباك نظيفة', dar: 'اهزم الروبوت في كرة الأزرار دون أن تستقبل هدفًا', hi: 'क्लीन शीट', dhi: 'एक भी गोल खाए बिना बटन फ़ुटबॉल में बॉट को हराएँ', ru: 'Сухой матч', dru: 'Обыграйте бота в «Пуговичный футбол», не пропустив ни одного гола', pt: 'Sem sofrer gol', dpt: 'Vença o robô no Futebol de Botão sem levar gol' },
    { id: 'wg-200',      icon: 'flame',   fa: 'مار دراز',           en: 'Long one',          dfa: 'در مارها به طول ۲۰۰ رسیدی', den: 'Reach a length of 200 in Wrigglers', zh: '长长的蛇', dzh: '在扭扭蛇中长到 200', de: 'Langer Schlängler', dde: 'Erreiche bei Schlängler eine Länge von 200', es: 'Muy larga', des: 'Llega a una longitud de 200 en Serpenteo', pl: 'Długi wąż', dpl: 'Osiągnij długość 200 w grze Węże', fr: 'Le plus long', dfr: 'Atteins une longueur de 200 dans Serpentins', ar: 'الطويلة', dar: 'ابلغ طول 200 في الديدان', hi: 'लंबू', dhi: 'केंचुए में 200 की लंबाई तक पहुँचें', ru: 'Длинный', dru: 'Дорастите до длины 200 в «Червячках»', pt: 'Comprida', dpt: 'Chegue ao tamanho 200 em Minhocas' },
    { id: 'wg-five',     icon: 'shield',  fa: 'دام‌گذار',           en: 'Trap setter',       dfa: 'در یک دور مارها پنج ربات به تو خوردند', den: 'Make five bots crash into you in one run of Wrigglers', zh: '设陷高手', dzh: '在一局扭扭蛇中让五条电脑蛇撞上你', de: 'Fallensteller', dde: 'Lass in einer Runde Schlängler fünf Bots in dich krachen', es: 'Trampero', des: 'Haz que cinco bots choquen contigo en una partida de Serpenteo', pl: 'Zastawiacz pułapek', dpl: 'Spraw, by w jednej rundzie Węży pięć botów wpadło na Ciebie', fr: 'Poseur de pièges', dfr: 'Fais percuter cinq bots contre toi en une partie de Serpentins', ar: 'ناصب الفخاخ', dar: 'اجعل خمسة روبوتات تصطدم بك في جولة واحدة من الديدان', hi: 'जाल बिछाने वाला', dhi: 'केंचुए की एक पारी में पाँच बॉटों को ख़ुद से टकराएँ', ru: 'Ловушка', dru: 'Заставьте пять ботов врезаться в вас за один забег в «Червячках»', pt: 'Armadilha', dpt: 'Faça cinco robôs baterem em você numa rodada de Minhocas' },
    { id: 'wg-daily',    icon: 'calendar', fa: 'مار روز',           en: 'Wriggler of the day', dfa: 'در میدان روزانه‌ی مارها به طول ۱۲۰ رسیدی', den: 'Reach a length of 120 in a daily Wrigglers arena', zh: '今日之蛇', dzh: '在每日扭扭蛇竞技场中长到 120', de: 'Schlängler des Tages', dde: 'Erreiche in einer Tagesarena von Schlängler eine Länge von 120', es: 'Serpiente del día', des: 'Llega a una longitud de 120 en una arena diaria de Serpenteo', pl: 'Wąż dnia', dpl: 'Osiągnij długość 120 na codziennej arenie Węży', fr: 'Serpentin du jour', dfr: 'Atteins une longueur de 120 dans l’arène du jour de Serpentins', ar: 'دودة اليوم', dar: 'ابلغ طول 120 في ساحة الديدان اليومية', hi: 'आज का केंचुआ', dhi: 'रोज़ के केंचुए मैदान में 120 की लंबाई तक पहुँचें', ru: 'Червячок дня', dru: 'Дорастите до длины 120 на арене дня в «Червячках»', pt: 'Minhoca do dia', dpt: 'Chegue ao tamanho 120 numa arena diária de Minhocas' },
    { id: 'tri-fast',    icon: 'bolt',    fa: 'چشم تیز',            en: 'Sharp eye',         dfa: 'ده سه‌تایی را زیر دو دقیقه پیدا کردی', den: 'Find ten trios in under two minutes', zh: '眼明手快', dzh: '两分钟内找到十组三连组', de: 'Scharfes Auge', dde: 'Finde zehn Trios in unter zwei Minuten', es: 'Ojo agudo', des: 'Encuentra diez tríos en menos de dos minutos', pl: 'Bystre oko', dpl: 'Znajdź dziesięć trójek w mniej niż dwie minuty', fr: 'Œil vif', dfr: 'Trouve dix trios en moins de deux minutes', ar: 'عين حادة', dar: 'اعثر على عشر ثلاثيات في أقل من دقيقتين', hi: 'तेज़ नज़र', dhi: 'दो मिनट से कम में दस तिकड़ियाँ ढूँढें', ru: 'Зоркий глаз', dru: 'Найдите десять троек меньше чем за две минуты', pt: 'Olho clínico', dpt: 'Encontre dez trios em menos de dois minutos' },
    { id: 'tri-deck',    icon: 'list',    fa: 'تا ته دسته',          en: 'The whole deck',    dfa: 'کل دسته‌ی سه‌تایی را تمام کردی',        den: 'Play a whole deck of Trio to the end', zh: '一副到底', dzh: '把一整副三连组打完', de: 'Das ganze Deck', dde: 'Spiele ein ganzes Trio-Deck zu Ende', es: 'La baraja entera', des: 'Juega una baraja entera de Trío hasta el final', pl: 'Cała talia', dpl: 'Rozegraj całą talię Trójki do końca', fr: 'Tout le paquet', dfr: 'Joue un paquet entier de Trio jusqu’au bout', ar: 'الرزمة كلها', dar: 'العب رزمة الثلاثية كاملة حتى النهاية', hi: 'पूरी गड्डी', dhi: 'तिकड़ी की पूरी गड्डी अंत तक खेलें', ru: 'Вся колода', dru: 'Доиграйте целую колоду «Трио» до конца', pt: 'O baralho todo', dpt: 'Jogue um baralho inteiro de Trio até o fim' },
    { id: 'tri-daily',   icon: 'calendar', fa: 'سه‌تایی روز',        en: 'Trio of the day',   dfa: 'سه‌تایی روزانه را بدون اشتباه تمام کردی', den: 'Finish the daily Trio with no mistake', zh: '今日三连组', dzh: '不出错完成每日三连组', de: 'Trio des Tages', dde: 'Beende das Trio des Tages ohne Fehler', es: 'Trío del día', des: 'Termina el Trío diario sin errores', pl: 'Trójka dnia', dpl: 'Ukończ codzienną Trójkę bez błędu', fr: 'Trio du jour', dfr: 'Termine le Trio du jour sans erreur', ar: 'ثلاثية اليوم', dar: 'أنهِ الثلاثية اليومية دون خطأ', hi: 'आज की तिकड़ी', dhi: 'रोज़ की तिकड़ी बिना ग़लती के पूरी करें', ru: 'Трио дня', dru: 'Пройдите задание дня «Трио» без ошибок', pt: 'Trio do dia', dpt: 'Termine o Trio diário sem erros' },
    { id: 'fr-win',      icon: 'trophy',   fa: 'چهار در ردیف',       en: 'Four in a line',    dfa: 'در چهار در ردیف ربات را ببر', den: 'Beat the bot at Four in a Row', zh: '四子连成', dzh: '在四子连线中战胜电脑', de: 'Vier in einer Linie', dde: 'Schlage den Bot bei Vier in einer Reihe', es: 'Cuatro en línea', des: 'Gana al bot en Cuatro en línea', pl: 'Cztery w linii', dpl: 'Pokonaj bota w Cztery w rzędzie', fr: 'Quatre alignés', dfr: 'Bats le bot à Quatre en ligne', ar: 'أربعة في خط', dar: 'اهزم الروبوت في أربعة في صف', hi: 'एक कतार में चार', dhi: 'चार की कतार में बॉट को हराएँ', ru: 'Четыре в линию', dru: 'Обыграйте бота в «Четыре в ряд»', pt: 'Quatro alinhados', dpt: 'Vença o robô no Quatro em Linha' },
    { id: 'fr-hard',     icon: 'brain',    fa: 'ستون به ستون',       en: 'Column by column',  dfa: 'در چهار در ردیف ربات سخت را ببر', den: 'Beat the hard bot at Four in a Row', zh: '步步为营', dzh: '在四子连线中战胜困难电脑', de: 'Spalte für Spalte', dde: 'Schlage den schweren Bot bei Vier in einer Reihe', es: 'Columna a columna', des: 'Gana al bot difícil en Cuatro en línea', pl: 'Kolumna po kolumnie', dpl: 'Pokonaj trudnego bota w Cztery w rzędzie', fr: 'Colonne par colonne', dfr: 'Bats le bot difficile à Quatre en ligne', ar: 'عمودًا بعد عمود', dar: 'اهزم الروبوت الصعب في أربعة في صف', hi: 'स्तंभ दर स्तंभ', dhi: 'चार की कतार में कठिन बॉट को हराएँ', ru: 'Столбец за столбцом', dru: 'Обыграйте сложного бота в «Четыре в ряд»', pt: 'Coluna a coluna', dpt: 'Vença o robô difícil no Quatro em Linha' },
    { id: 'fr-daily',    icon: 'calendar', fa: 'ردیف روز',           en: 'Row of the day',    dfa: 'چهار در ردیف روزانه را ببر', den: 'Win the daily Four in a Row', zh: '今日连线', dzh: '赢下每日四子连线', de: 'Reihe des Tages', dde: 'Gewinne Vier in einer Reihe des Tages', es: 'Línea del día', des: 'Gana el Cuatro en línea diario', pl: 'Rząd dnia', dpl: 'Wygraj codzienne Cztery w rzędzie', fr: 'Ligne du jour', dfr: 'Gagne le Quatre en ligne du jour', ar: 'صف اليوم', dar: 'فُز بتحدي أربعة في صف اليومي', hi: 'आज की कतार', dhi: 'रोज़ की चार की कतार जीतें', ru: 'Ряд дня', dru: 'Выиграйте задание дня «Четыре в ряд»', pt: 'Linha do dia', dpt: 'Vença o Quatro em Linha diário' },
    { id: 'pk-win',      icon: 'trophy',   fa: 'رسیدن به قله',       en: 'Summit',            dfa: 'یک دست قله را ببر', den: 'Win a game of Peak', zh: '登上顶峰', dzh: '赢下一局登顶', de: 'Gipfelsieg', dde: 'Gewinne eine Partie Gipfel', es: 'Cima', des: 'Gana una partida de Cumbre', pl: 'Na szczycie', dpl: 'Wygraj partię Szczytu', fr: 'Au sommet', dfr: 'Gagne une partie de Sommet', ar: 'القمة', dar: 'فُز بلعبة القمة', hi: 'शिखर पर', dhi: 'शिखर का एक खेल जीतें', ru: 'Вершина', dru: 'Выиграйте партию в «Пик»', pt: 'No topo', dpt: 'Vença uma partida de Pico' },
    { id: 'pk-hard',     icon: 'brain',    fa: 'کوهنورد کارکشته',    en: 'Seasoned climber',  dfa: 'در قله ربات‌های سخت را ببر', den: 'Win Peak against hard bots', zh: '老练登山者', dzh: '在登顶中战胜困难电脑', de: 'Bergprofi', dde: 'Gewinne Gipfel gegen schwere Bots', es: 'Alpinista curtido', des: 'Gana Cumbre contra bots difíciles', pl: 'Doświadczony wspinacz', dpl: 'Wygraj Szczyt z trudnymi botami', fr: 'Grimpeur aguerri', dfr: 'Gagne au Sommet contre des bots difficiles', ar: 'متسلق محنّك', dar: 'فُز في القمة ضد الروبوتات الصعبة', hi: 'मँजा पर्वतारोही', dhi: 'कठिन बॉटों के ख़िलाफ़ शिखर जीतें', ru: 'Бывалый альпинист', dru: 'Выиграйте «Пик» у сложных ботов', pt: 'Alpinista experiente', dpt: 'Vença o Pico contra robôs difíceis' },
    { id: 'pk-daily',    icon: 'calendar', fa: 'قله‌ی روز',          en: 'Peak of the day',   dfa: 'قله‌ی روزانه را ببر', den: 'Win the daily Peak', zh: '今日登顶', dzh: '赢下每日登顶', de: 'Gipfel des Tages', dde: 'Gewinne den Gipfel des Tages', es: 'Cumbre del día', des: 'Gana la Cumbre diaria', pl: 'Szczyt dnia', dpl: 'Wygraj codzienny Szczyt', fr: 'Sommet du jour', dfr: 'Gagne le Sommet du jour', ar: 'قمة اليوم', dar: 'فُز بالقمة اليومية', hi: 'आज का शिखर', dhi: 'रोज़ का शिखर जीतें', ru: 'Пик дня', dru: 'Выиграйте задание дня «Пик»', pt: 'Pico do dia', dpt: 'Vença o Pico diário' },
    { id: 'tr-clean',    icon: 'star',     fa: 'بی‌خطا',             en: 'Clean sweep',       dfa: 'یک قلمرو ۷×۷ یا بزرگ‌تر را بدون هیچ اشتباهی حل کردی', den: 'Solve a 7×7 or larger Territories with no mistake', zh: '零失误', dzh: '不出错解开一道 7×7 或更大的领地', de: 'Fehlerfrei', dde: 'Löse Reviere ab 7×7 ohne Fehler', es: 'Sin un fallo', des: 'Resuelve unos Territorios de 7×7 o más sin errores', pl: 'Bez błędu', dpl: 'Rozwiąż Terytoria 7×7 lub większe bez błędu', fr: 'Sans faute', dfr: 'Résous des Territoires 7×7 ou plus sans erreur', ar: 'اكتساح نظيف', dar: 'حلّ الأقاليم 7×7 أو أكبر دون خطأ', hi: 'साफ़ जीत', dhi: '7×7 या बड़ा इलाक़े बिना ग़लती के हल करें', ru: 'Чистая работа', dru: 'Решите «Территории» 7×7 или больше без ошибок', pt: 'Sem erros', dpt: 'Resolva um Territórios 7×7 ou maior sem erros' },
    { id: 'tr-big',      icon: 'brain',    fa: 'هشت قلمرو',          en: 'Eight lands',       dfa: 'یک قلمرو ۸×۸ را حل کردی',                den: 'Solve an 8×8 Territories', zh: '八方领地', dzh: '解开一道 8×8 的领地', de: 'Acht Reviere', dde: 'Löse Reviere in 8×8', es: 'Ocho tierras', des: 'Resuelve unos Territorios de 8×8', pl: 'Osiem krain', dpl: 'Rozwiąż Terytoria 8×8', fr: 'Huit terres', dfr: 'Résous des Territoires 8×8', ar: 'ثمانية أقاليم', dar: 'حلّ الأقاليم 8×8', hi: 'आठ इलाक़े', dhi: '8×8 का इलाक़े खेल हल करें', ru: 'Восемь земель', dru: 'Решите «Территории» 8×8', pt: 'Oito terras', dpt: 'Resolva um Territórios 8×8' },
    { id: 'tr-daily',    icon: 'calendar', fa: 'قلمرو روز',          en: 'Lands of the day',  dfa: 'قلمرو روزانه را بدون اشتباه حل کردی',     den: 'Solve the daily Territories with no mistake', zh: '今日领地', dzh: '不出错解开每日领地', de: 'Reviere des Tages', dde: 'Löse die Reviere des Tages ohne Fehler', es: 'Territorios del día', des: 'Resuelve los Territorios diarios sin errores', pl: 'Terytoria dnia', dpl: 'Rozwiąż codzienne Terytoria bez błędu', fr: 'Terres du jour', dfr: 'Résous les Territoires du jour sans erreur', ar: 'أقاليم اليوم', dar: 'حلّ الأقاليم اليومية دون خطأ', hi: 'आज के इलाक़े', dhi: 'रोज़ का इलाक़े खेल बिना ग़लती के हल करें', ru: 'Земли дня', dru: 'Решите задание дня «Территории» без ошибок', pt: 'Terras do dia', dpt: 'Resolva o Territórios diário sem erros' },
    { id: 'sr-win',      icon: 'trophy',   fa: 'آسمان پاک',          en: 'Clear skies',       dfa: 'هر نُه مرحله‌ی یورش را تمام کردی', den: 'Clear all nine Star Raid stages', zh: '晴朗天空', dzh: '通关星际突袭全部九个关卡', de: 'Freier Himmel', dde: 'Schaffe alle neun Etappen im Sternenangriff', es: 'Cielo despejado', des: 'Supera las nueve fases del Asalto estelar', pl: 'Czyste niebo', dpl: 'Ukończ wszystkie dziewięć etapów Gwiezdnego najazdu', fr: 'Ciel dégagé', dfr: 'Termine les neuf étapes de Raid stellaire', ar: 'سماء صافية', dar: 'أنهِ مراحل غارة النجوم التسع كلها', hi: 'साफ़ आसमान', dhi: 'अंतरिक्ष धावा के सभी नौ चरण पार करें', ru: 'Чистое небо', dru: 'Пройдите все девять этапов «Звёздного рейда»', pt: 'Céu limpo', dpt: 'Conclua as nove fases de Ataque Estelar' },
    { id: 'sr-clean',    icon: 'shield',   fa: 'بی‌خراش',            en: 'Untouched',         dfa: 'در یورش سه موج پشت سر هم بی‌آسیب ماندی', den: 'Clear three Star Raid waves in a row without losing a ship', zh: '毫发无伤', dzh: '在星际突袭中连续三波不损失飞船', de: 'Unberührt', dde: 'Schaffe im Sternenangriff drei Wellen in Folge ohne Schiffsverlust', es: 'Intacto', des: 'Supera tres oleadas seguidas del Asalto estelar sin perder naves', pl: 'Nietknięty', dpl: 'Odeprzyj trzy fale Gwiezdnego najazdu z rzędu bez utraty statku', fr: 'Intact', dfr: 'Repousse trois vagues de Raid stellaire d’affilée sans perdre de vaisseau', ar: 'بلا خدش', dar: 'أنهِ ثلاث موجات متتالية في غارة النجوم دون أن تخسر سفينة', hi: 'अछूता', dhi: 'एक भी यान गँवाए बिना अंतरिक्ष धावा की लगातार तीन लहरें पार करें', ru: 'Нетронутый', dru: 'Пройдите три волны «Звёздного рейда» подряд, не потеряв корабль', pt: 'Intocável', dpt: 'Limpe três ondas seguidas de Ataque Estelar sem perder uma nave' },
    { id: 'sr-daily',    icon: 'calendar', fa: 'یورش روز',           en: 'Raid of the day',   dfa: 'در یورش روزانه چهار موج را پاک کردی', den: 'Clear four waves of the daily Star Raid', zh: '今日突袭', dzh: '在每日星际突袭中清除四波', de: 'Angriff des Tages', dde: 'Schaffe vier Wellen im Sternenangriff des Tages', es: 'Asalto del día', des: 'Supera cuatro oleadas del Asalto estelar diario', pl: 'Najazd dnia', dpl: 'Odeprzyj cztery fale w codziennym Gwiezdnym najeździe', fr: 'Raid du jour', dfr: 'Repousse quatre vagues du Raid stellaire du jour', ar: 'غارة اليوم', dar: 'أنهِ أربع موجات من غارة النجوم اليومية', hi: 'आज का धावा', dhi: 'रोज़ के अंतरिक्ष धावा की चार लहरें पार करें', ru: 'Рейд дня', dru: 'Пройдите четыре волны в задании дня «Звёздный рейд»', pt: 'Ataque do dia', dpt: 'Limpe quatro ondas do Ataque Estelar diário' },
    { id: 'pw-clean',    icon: 'star',     fa: 'لوله‌کش دقیق',        en: 'Not a turn wasted', dfa: 'یک لوله‌کشی ۷×۷ یا بزرگ‌تر را با کمترین چرخش حل کردی', den: 'Solve a 7×7 or larger Pipeworks in the fewest turns', zh: '一转不多', dzh: '用最少转动解开 7×7 或更大的接水管', de: 'Keine Drehung zu viel', dde: 'Löse ein Rohrwerk ab 7×7 mit den wenigsten Drehungen', es: 'Ni un giro de más', des: 'Resuelve unas Cañerías de 7×7 o más con los mínimos giros', pl: 'Ani jednego obrotu za dużo', dpl: 'Rozwiąż Rury 7×7 lub większe najmniejszą liczbą obrotów', fr: 'Pas un tour de trop', dfr: 'Résous une Tuyauterie 7×7 ou plus en un minimum de rotations', ar: 'ولا دورة ضائعة', dar: 'حلّ الأنابيب 7×7 أو أكبر بأقل عدد من الدورات', hi: 'एक भी घुमाव फ़ालतू नहीं', dhi: '7×7 या बड़ी पाइपलाइन कम से कम घुमावों में हल करें', ru: 'Ни одного лишнего поворота', dru: 'Решите «Водопровод» 7×7 или больше за наименьшее число поворотов', pt: 'Nenhum giro à toa', dpt: 'Resolva um Encanamento 7×7 ou maior com o mínimo de giros' },
    { id: 'pw-big',      icon: 'trophy',   fa: 'شبکه‌ی بزرگ',          en: 'Water mains',       dfa: 'یک لوله‌کشی ۹×۹ را حل کردی',                       den: 'Solve a 9×9 Pipeworks', zh: '总水管', dzh: '解开一个 9×9 接水管', de: 'Hauptleitung', dde: 'Löse ein Rohrwerk 9×9', es: 'Red principal', des: 'Resuelve unas Cañerías de 9×9', pl: 'Magistrala', dpl: 'Rozwiąż Rury 9×9', fr: 'Grand réseau', dfr: 'Résous une Tuyauterie 9×9', ar: 'خطوط المياه', dar: 'حلّ الأنابيب 9×9', hi: 'मुख्य पाइपलाइन', dhi: '9×9 की पाइपलाइन हल करें', ru: 'Магистраль', dru: 'Решите «Водопровод» 9×9', pt: 'Rede de água', dpt: 'Resolva um Encanamento 9×9' },
    { id: 'pw-daily',    icon: 'calendar', fa: 'آب امروز',             en: 'Today\'s water',    dfa: 'لوله‌کشی روزانه را حل کردی',                       den: 'Solve the daily Pipeworks', zh: '今日之水', dzh: '解开每日接水管', de: 'Wasser des Tages', dde: 'Löse das Rohrwerk des Tages', es: 'El agua de hoy', des: 'Resuelve las Cañerías diarias', pl: 'Dzisiejsza woda', dpl: 'Rozwiąż codzienne Rury', fr: 'L’eau du jour', dfr: 'Résous la Tuyauterie du jour', ar: 'ماء اليوم', dar: 'حلّ الأنابيب اليومية', hi: 'आज का पानी', dhi: 'रोज़ की पाइपलाइन हल करें', ru: 'Вода сегодня', dru: 'Решите задание дня «Водопровод»', pt: 'Água de hoje', dpt: 'Resolva o Encanamento diário' },
    { id: 'db-2048',     icon: 'trophy',   fa: 'دو هزار و چهل و هشت', en: 'Doubled up',        dfa: 'در دوبرابر به کاشی ۲۰۴۸ رسیدی', den: 'Reach the 2048 tile in Doubles', zh: '翻倍达人', dzh: '在翻倍中合成 2048 方块', de: 'Verdoppelt', dde: 'Schaffe den Stein 2048 in Doppelt', es: 'Doblado', des: 'Llega a la ficha 2048 en Dobles', pl: 'Podwojone', dpl: 'Zdobądź kafelek 2048 w Podwójnych', fr: 'Doublé', dfr: 'Atteins la tuile 2048 dans Doubles', ar: 'ضاعفتها', dar: 'ابلغ المربع 2048 في المضاعفة', hi: 'दुगुना हुआ', dhi: 'दुगुना खेल में 2048 की टाइल तक पहुँचें', ru: 'Удвоено', dru: 'Получите плитку 2048 в «Удвоении»', pt: 'Dobrado', dpt: 'Chegue à peça 2048 no Dobro' },
    { id: 'db-4096',     icon: 'flame',    fa: 'باز هم دو برابر',     en: 'Double again',      dfa: 'در دوبرابر به کاشی ۴۰۹۶ رسیدی', den: 'Reach the 4096 tile in Doubles', zh: '再翻一倍', dzh: '在翻倍中合成 4096 方块', de: 'Noch einmal doppelt', dde: 'Schaffe den Stein 4096 in Doppelt', es: 'Otra vez doble', des: 'Llega a la ficha 4096 en Dobles', pl: 'Jeszcze raz podwójnie', dpl: 'Zdobądź kafelek 4096 w Podwójnych', fr: 'Encore le double', dfr: 'Atteins la tuile 4096 dans Doubles', ar: 'ضعف من جديد', dar: 'ابلغ المربع 4096 في المضاعفة', hi: 'फिर दुगुना', dhi: 'दुगुना खेल में 4096 की टाइल तक पहुँचें', ru: 'Ещё удвоение', dru: 'Получите плитку 4096 в «Удвоении»', pt: 'Dobrou de novo', dpt: 'Chegue à peça 4096 no Dobro' },
    { id: 'db-daily',    icon: 'calendar', fa: 'دوبرابر روز',          en: 'Doubles of the day', dfa: 'در دوبرابر روزانه به کاشی ۱۰۲۴ رسیدی', den: 'Reach the 1024 tile in the daily Doubles', zh: '今日翻倍', dzh: '在每日翻倍中合成 1024 方块', de: 'Doppelt des Tages', dde: 'Schaffe den Stein 1024 im Doppelt des Tages', es: 'Dobles del día', des: 'Llega a la ficha 1024 en Dobles diario', pl: 'Podwójne dnia', dpl: 'Zdobądź kafelek 1024 w codziennych Podwójnych', fr: 'Doubles du jour', dfr: 'Atteins la tuile 1024 dans les Doubles du jour', ar: 'مضاعفة اليوم', dar: 'ابلغ المربع 1024 في المضاعفة اليومية', hi: 'आज का दुगुना', dhi: 'रोज़ के दुगुना खेल में 1024 की टाइल तक पहुँचें', ru: 'Удвоение дня', dru: 'Получите плитку 1024 в задании дня «Удвоение»', pt: 'Dobro do dia', dpt: 'Chegue à peça 1024 no Dobro diário' },
    { id: 'sk-best',     icon: 'star',     fa: 'بی‌هل اضافه',        en: 'Not one push wasted', dfa: 'یک انبار متوسط یا بزرگ را با کمترین هل ممکن مرتب کردی', den: 'Solve a medium or large Storekeeper in the fewest pushes possible', zh: '一下不多推', dzh: '用最少推动次数完成中或大仓库', de: 'Kein Schub zu viel', dde: 'Löse ein mittleres oder großes Lager mit den wenigsten Schüben', es: 'Ni un empuje de más', des: 'Resuelve un Almacenero mediano o grande con el mínimo de empujes', pl: 'Ani jednego pchnięcia za dużo', dpl: 'Ułóż średni lub duży magazyn w najmniejszej liczbie pchnięć', fr: 'Pas une poussée de trop', dfr: 'Résous un Magasinier moyen ou grand avec le moins de poussées possible', ar: 'ولا دفعة ضائعة', dar: 'حلّ مستوى متوسطًا أو كبيرًا في أمين المخزن بأقل عدد ممكن من الدفعات', hi: 'एक भी धक्का फ़ालतू नहीं', dhi: 'मध्यम या बड़ा गोदामवाला कम से कम धक्कों में हल करें', ru: 'Ни одного лишнего толчка', dru: 'Решите средний или большой уровень «Кладовщика» за наименьшее возможное число толчков', pt: 'Nenhum empurrão à toa', dpt: 'Resolva um Estoquista médio ou grande com o mínimo possível de empurrões' },
    { id: 'sk-big',      icon: 'trophy',   fa: 'انبار بزرگ',         en: 'Big warehouse',     dfa: 'یک انبار بزرگ را مرتب کردی',             den: 'Solve a large Storekeeper', zh: '大仓库', dzh: '完成一个大仓库', de: 'Großes Lager', dde: 'Löse ein großes Lager', es: 'Gran almacén', des: 'Resuelve un Almacenero grande', pl: 'Duży magazyn', dpl: 'Ułóż duży magazyn', fr: 'Grand entrepôt', dfr: 'Résous un grand Magasinier', ar: 'مستودع كبير', dar: 'حلّ مستوى كبيرًا في أمين المخزن', hi: 'बड़ा गोदाम', dhi: 'बड़ा गोदामवाला हल करें', ru: 'Большой склад', dru: 'Решите большой уровень «Кладовщика»', pt: 'Grande depósito', dpt: 'Resolva um Estoquista grande' },
    { id: 'sk-daily',    icon: 'calendar', fa: 'انبار روز',          en: 'Storeroom of the day', dfa: 'انبار روزانه را با سه ستاره مرتب کردی', den: 'Solve the daily Storekeeper with three stars', zh: '今日仓库', dzh: '三星完成每日仓库', de: 'Lager des Tages', dde: 'Löse das Lager des Tages mit drei Sternen', es: 'Almacén del día', des: 'Resuelve el Almacenero diario con tres estrellas', pl: 'Magazyn dnia', dpl: 'Ułóż codzienny magazyn na trzy gwiazdki', fr: 'Réserve du jour', dfr: 'Résous le Magasinier du jour avec trois étoiles', ar: 'مخزن اليوم', dar: 'حلّ أمين المخزن اليومي بثلاث نجوم', hi: 'आज का गोदाम', dhi: 'रोज़ का गोदामवाला तीन सितारों के साथ हल करें', ru: 'Кладовая дня', dru: 'Решите задание дня «Кладовщик» на три звезды', pt: 'Depósito do dia', dpt: 'Resolva o Estoquista diário com três estrelas' },
    { id: 'cx-home',     icon: 'trophy',   fa: 'همه در خانه',        en: 'All home',          dfa: 'هر پنج مرحله‌ی گذرگاه را تمام کردی', den: 'Finish all five levels of Crossing', zh: '全部到家', dzh: '通过过路的全部五关', de: 'Alle zu Hause', dde: 'Schaffe alle fünf Stufen im Überweg', es: 'Todos en casa', des: 'Completa los cinco niveles de Cruce', pl: 'Wszyscy w domu', dpl: 'Ukończ wszystkie pięć poziomów Przejścia', fr: 'Tous à la maison', dfr: 'Termine les cinq niveaux de Traversée', ar: 'الكل وصل', dar: 'أنهِ المستويات الخمسة كلها في العبور', hi: 'सब घर पहुँचे', dhi: 'सड़क पार के सभी पाँच स्तर पूरे करें', ru: 'Все дома', dru: 'Пройдите все пять уровней «Перехода»', pt: 'Todos na toca', dpt: 'Termine os cinco níveis de Travessia' },
    { id: 'cx-clean',    icon: 'shield',   fa: 'بی‌زخم',             en: 'Unhurt',            dfa: 'یک مرحله‌ی گذرگاه را بدون از دست دادن جان تمام کردی', den: 'Clear a level of Crossing without losing a life', zh: '安然无恙', dzh: '在过路中不丢一条命通过一关', de: 'Unversehrt', dde: 'Schaffe eine Stufe im Überweg, ohne ein Leben zu verlieren', es: 'Ileso', des: 'Supera un nivel de Cruce sin perder una vida', pl: 'Bez szwanku', dpl: 'Ukończ poziom Przejścia bez utraty życia', fr: 'Sain et sauf', dfr: 'Termine un niveau de Traversée sans perdre de vie', ar: 'سالم', dar: 'أنهِ مستوى في العبور دون أن تخسر حياة', hi: 'बाल भी बाँका नहीं', dhi: 'एक भी जान गँवाए बिना सड़क पार का एक स्तर पूरा करें', ru: 'Невредимый', dru: 'Пройдите уровень «Перехода», не потеряв ни одной жизни', pt: 'Ileso', dpt: 'Conclua um nível de Travessia sem perder uma vida' },
    { id: 'cx-daily',    icon: 'calendar', fa: 'گذرگاه روز',         en: 'Crossing of the day', dfa: 'گذرگاه روزانه را تا آخر بردی', den: 'Win the daily Crossing', zh: '今日过路', dzh: '通关每日过路', de: 'Überweg des Tages', dde: 'Gewinne den Überweg des Tages', es: 'Cruce del día', des: 'Gana el Cruce del día', pl: 'Przejście dnia', dpl: 'Wygraj codzienne Przejście', fr: 'Traversée du jour', dfr: 'Gagne la Traversée du jour', ar: 'عبور اليوم', dar: 'فُز بالعبور اليومي', hi: 'आज की सड़क', dhi: 'रोज़ का सड़क पार जीतें', ru: 'Переход дня', dru: 'Выиграйте задание дня «Переход»', pt: 'Travessia do dia', dpt: 'Vença a Travessia diária' },
    { id: 'cm-win',      icon: 'trophy',   fa: 'صفحه‌ی تمیز',        en: 'Clean board',       dfa: 'در کاروم ربات را بردی', den: 'Beat the bot at Carrom', zh: '清台', dzh: '在克朗棋中战胜电脑', de: 'Leeres Brett', dde: 'Schlag den Bot beim Carrom', es: 'Tablero limpio', des: 'Gana al bot en Carrom', pl: 'Czysta plansza', dpl: 'Pokonaj bota w carromie', fr: 'Plateau net', dfr: 'Bats le bot au Carrom', ar: 'لوحة نظيفة', dar: 'اهزم الروبوت في الكيرم', hi: 'साफ़ बोर्ड', dhi: 'कैरम में बॉट को हराएँ', ru: 'Чистая доска', dru: 'Обыграйте бота в карром', pt: 'Mesa limpa', dpt: 'Vença o robô no Carrom' },
    { id: 'cm-hard',     icon: 'star',     fa: 'سلطان ضربه‌زن',      en: 'Striker king',      dfa: 'در کاروم ربات سخت را بردی', den: 'Beat the hard bot at Carrom', zh: '母子之王', dzh: '在克朗棋中战胜困难电脑', de: 'Strikerkönig', dde: 'Schlag den schweren Bot beim Carrom', es: 'Rey del striker', des: 'Gana al bot difícil en Carrom', pl: 'Król strikera', dpl: 'Pokonaj trudnego bota w carromie', fr: 'Roi du striker', dfr: 'Bats le bot difficile au Carrom', ar: 'ملك الضارب', dar: 'اهزم الروبوت الصعب في الكيرم', hi: 'स्ट्राइकर का राजा', dhi: 'कैरम में कठिन बॉट को हराएँ', ru: 'Король биты', dru: 'Обыграйте сложного бота в карром', pt: 'Rei do atacante', dpt: 'Vença o robô difícil no Carrom' },
    { id: 'cm-queen',    icon: 'crown',    fa: 'ملکه‌ی پوشیده',       en: 'Queen covered',     dfa: 'در کاروم ملکه را خودت پوشاندی و ربات را بردی', den: 'Cover the queen yourself and beat the bot at Carrom', zh: '保住红后', dzh: '在克朗棋中亲自保住红后并战胜电脑', de: 'Dame gedeckt', dde: 'Deck die Dame selbst und schlag den Bot beim Carrom', es: 'Reina cubierta', des: 'Cubre tú la reina y gana al bot en Carrom', pl: 'Królowa pokryta', dpl: 'Pokryj królową sam i pokonaj bota w carromie', fr: 'Reine couverte', dfr: 'Couvre toi-même la reine et bats le bot au Carrom', ar: 'الملكة مغطاة', dar: 'غطِّ الملكة بنفسك واهزم الروبوت في الكيرم', hi: 'रानी ढकी', dhi: 'कैरम में ख़ुद रानी ढकें और बॉट को हराएँ', ru: 'Ферзь закрыт', dru: 'Закройте ферзя сами и обыграйте бота в карром', pt: 'Rainha coberta', dpt: 'Cubra a rainha você mesmo e vença o robô no Carrom' },
    { id: 'nd-2048',     icon: 'trophy',   fa: 'ریزش طلایی',          en: 'Golden drop',       dfa: 'در عددریز به ۲۰۴۸ رسیدی', den: 'Make 2048 in Number Drop', zh: '金色落块', dzh: '在数字掉落中合成 2048', de: 'Goldener Fall', dde: 'Bilde 2048 im Zahlenfall', es: 'Caída dorada', des: 'Forma 2048 en Caída de números', pl: 'Złoty spadek', dpl: 'Zrób 2048 w Spadających liczbach', fr: 'Chute dorée', dfr: 'Fais 2048 dans Chute de nombres', ar: 'السقطة الذهبية', dar: 'اصنع 2048 في الأرقام المتساقطة', hi: 'सुनहरी गिरावट', dhi: 'गिरते अंक में 2048 बनाएँ', ru: 'Золотая капля', dru: 'Соберите 2048 в «Падающих числах»', pt: 'Queda de ouro', dpt: 'Faça 2048 no Queda de Números' },
    { id: 'nd-chain',    icon: 'flame',    fa: 'آبشار عدد',           en: 'Number waterfall',  dfa: 'در عددریز با یک بلوک زنجیره‌ای چهارتایی ساختی', den: 'Set off a chain of four merges with one block in Number Drop', zh: '数字瀑布', dzh: '在数字掉落中用一个方块引发四连锁', de: 'Zahlenkaskade', dde: 'Löse im Zahlenfall mit einem Block eine Kette aus vier aus', es: 'Cascada de números', des: 'Provoca una cadena de cuatro con un bloque en Caída de números', pl: 'Wodospad liczb', dpl: 'Wywołaj jednym klockiem łańcuch czterech w Spadających liczbach', fr: 'Cascade de nombres', dfr: 'Déclenche une chaîne de quatre fusions avec un bloc dans Chute de nombres', ar: 'شلال الأرقام', dar: 'أطلق سلسلة من أربعة دمج بقطعة واحدة في الأرقام المتساقطة', hi: 'अंकों का झरना', dhi: 'गिरते अंक में एक ब्लॉक से चार जोड़ों की कड़ी चलाएँ', ru: 'Числопад', dru: 'Вызовите цепочку из четырёх слияний одним блоком в «Падающих числах»', pt: 'Cachoeira de números', dpt: 'Provoque uma sequência de quatro junções com um bloco no Queda de Números' },
    { id: 'nd-daily',    icon: 'calendar', fa: 'عددریز روز',          en: 'Drop of the day',   dfa: 'در عددریز روزانه به ۵۱۲ رسیدی', den: 'Make 512 in the daily Number Drop', zh: '今日落块', dzh: '在每日数字掉落中合成 512', de: 'Fall des Tages', dde: 'Bilde 512 im Zahlenfall des Tages', es: 'Caída del día', des: 'Forma 512 en la Caída de números diaria', pl: 'Spadek dnia', dpl: 'Zrób 512 w codziennych Spadających liczbach', fr: 'Chute du jour', dfr: 'Fais 512 dans la Chute de nombres du jour', ar: 'سقطة اليوم', dar: 'اصنع 512 في الأرقام المتساقطة اليومية', hi: 'आज की गिरावट', dhi: 'रोज़ के गिरते अंक में 512 बनाएँ', ru: 'Капля дня', dru: 'Соберите 512 в задании дня «Падающие числа»', pt: 'Queda do dia', dpt: 'Faça 512 no Queda de Números diário' },
    { id: 'hr-1k',       icon: 'trophy',   fa: 'یک کیلومتر',          en: 'One kilometre',     dfa: 'در تپه‌سوار در یک دور ۱۰۰۰ متر رفتی', den: 'Drive 1,000 m in one Hillrider run', zh: '一公里', dzh: '在山丘车手中一局开出 1000 米', de: 'Ein Kilometer', dde: 'Fahr im Hügelflitzer 1000 m in einer Fahrt', es: 'Un kilómetro', des: 'Recorre 1000 m en una partida de Trepacolinas', pl: 'Jeden kilometr', dpl: 'Przejedź 1000 m w jednym przejeździe Jeźdźca wzgórz', fr: 'Un kilomètre', dfr: 'Roule 1000 m en une seule course de Grimpe-colline', ar: 'كيلومتر واحد', dar: 'قُد 1,000 م في جولة واحدة من راكب التلال', hi: 'एक किलोमीटर', dhi: 'पहाड़ी सवार की एक पारी में 1,000 m चलाएँ', ru: 'Один километр', dru: 'Проедьте 1000 м за один заезд в «Холмах»', pt: 'Um quilômetro', dpt: 'Dirija 1.000 m numa corrida de Morro Acima' },
    { id: 'hr-flip',     icon: 'sparkle',  fa: 'معلق کامل',           en: 'Full turn',         dfa: 'در تپه‌سوار یک دور کامل در هوا زدی و سالم فرود آمدی', den: 'Turn a full circle in the air in Hillrider and land on your wheels', zh: '空中一圈', dzh: '在山丘车手中空翻一整圈并安全落地', de: 'Volle Drehung', dde: 'Dreh dich im Hügelflitzer einmal ganz in der Luft und lande auf den Rädern', es: 'Vuelta completa', des: 'Da una vuelta completa en el aire en Trepacolinas y aterriza sobre las ruedas', pl: 'Pełny obrót', dpl: 'Zrób pełny obrót w powietrzu w Jeźdźcu wzgórz i wyląduj na kołach', fr: 'Tour complet', dfr: 'Fais un tour complet en l’air dans Grimpe-colline et retombe sur tes roues', ar: 'دورة كاملة', dar: 'أكمل دورة كاملة في الهواء في راكب التلال وانزل على عجلاتك', hi: 'पूरा चक्कर', dhi: 'पहाड़ी सवार में हवा में पूरा चक्कर लगाकर पहियों पर उतरें', ru: 'Полный оборот', dru: 'Сделайте полный оборот в воздухе в «Холмах» и приземлитесь на колёса', pt: 'Volta completa', dpt: 'Dê uma volta completa no ar em Morro Acima e caia sobre as rodas' },
    { id: 'hr-daily',    icon: 'calendar', fa: 'تپه‌ی روز',           en: 'Hill of the day',   dfa: 'در تپه‌سوار روزانه به پرچم رسیدی', den: 'Reach the flag in the daily Hillrider', zh: '今日山丘', dzh: '在每日山丘车手中到达旗子', de: 'Hügel des Tages', dde: 'Erreiche die Fahne im Hügelflitzer des Tages', es: 'Colina del día', des: 'Llega a la bandera en el Trepacolinas diario', pl: 'Wzgórze dnia', dpl: 'Dojedź do flagi w codziennym Jeźdźcu wzgórz', fr: 'Colline du jour', dfr: 'Atteins le drapeau dans le Grimpe-colline du jour', ar: 'تلة اليوم', dar: 'ابلغ الراية في راكب التلال اليومي', hi: 'आज की पहाड़ी', dhi: 'रोज़ के पहाड़ी सवार में झंडे तक पहुँचें', ru: 'Холм дня', dru: 'Доберитесь до флага в задании дня «Холмы»', pt: 'Morro do dia', dpt: 'Chegue à bandeira no Morro Acima diário' },
    { id: 'ci-win',      icon: 'trophy',   fa: 'پرچم شطرنجی',         en: 'Chequered flag',    dfa: 'در پیست اول شدی', den: 'Win a race in Circuit', zh: '方格旗', dzh: '在赛道中赢得一场比赛', de: 'Zielflagge', dde: 'Gewinne ein Rennen auf der Rennstrecke', es: 'Bandera a cuadros', des: 'Gana una carrera en Circuito', pl: 'Flaga w szachownicę', dpl: 'Wygraj wyścig na Torze', fr: 'Drapeau à damier', dfr: 'Gagne une course sur Circuit', ar: 'العلم المربع', dar: 'فُز بسباق في الحلبة', hi: 'चेकर्ड झंडा', dhi: 'सर्किट में एक रेस जीतें', ru: 'Клетчатый флаг', dru: 'Выиграйте гонку на «Трассе»', pt: 'Bandeira quadriculada', dpt: 'Vença uma corrida em Circuito' },
    { id: 'ci-hard',     icon: 'star',     fa: 'قهرمان پیست',         en: 'Hard charger',      dfa: 'در پیست سطح سخت اول شدی', den: 'Win a hard race in Circuit', zh: '赛道王者', dzh: '在赛道困难难度中获胜', de: 'Rennass', dde: 'Gewinne ein schweres Rennen auf der Rennstrecke', es: 'As del volante', des: 'Gana una carrera difícil en Circuito', pl: 'As kierownicy', dpl: 'Wygraj trudny wyścig na Torze', fr: 'As du volant', dfr: 'Gagne une course difficile sur Circuit', ar: 'المندفع', dar: 'فُز بسباق صعب في الحلبة', hi: 'जोशीला रेसर', dhi: 'सर्किट में कठिन रेस जीतें', ru: 'Напористый гонщик', dru: 'Выиграйте сложную гонку на «Трассе»', pt: 'Piloto de garra', dpt: 'Vença uma corrida difícil em Circuito' },
    { id: 'ci-clean',    icon: 'shield',   fa: 'رانندگی تمیز',        en: 'Clean racer',       dfa: 'یک مسابقه‌ی پیست را بی بیرون زدن از جاده تمام کن', den: 'Finish a Circuit race without leaving the road', zh: '干净驾驶', dzh: '全程不离开路面完成一场赛道比赛', de: 'Saubere Fahrt', dde: 'Beende ein Rennen, ohne die Straße zu verlassen', es: 'Conducción limpia', des: 'Termina una carrera de Circuito sin salirte de la pista', pl: 'Czysta jazda', dpl: 'Ukończ wyścig na Torze bez zjazdu z drogi', fr: 'Conduite propre', dfr: 'Termine une course de Circuit sans quitter la route', ar: 'سائق نظيف', dar: 'أنهِ سباقًا في الحلبة دون الخروج عن الطريق', hi: 'साफ़ ड्राइवर', dhi: 'सड़क छोड़े बिना सर्किट की एक रेस पूरी करें', ru: 'Чистый гонщик', dru: 'Финишируйте на «Трассе», ни разу не съехав с дороги', pt: 'Piloto limpo', dpt: 'Termine uma corrida de Circuito sem sair da pista' },
    { id: 'ci-daily',    icon: 'calendar', fa: 'مسابقه‌ی روز',         en: 'Race of the day',   dfa: 'در پیست روزانه اول شدی', den: 'Win the daily Circuit race', zh: '今日赛车', dzh: '赢得每日赛道比赛', de: 'Rennen des Tages', dde: 'Gewinne das Rennen des Tages', es: 'Carrera del día', des: 'Gana la carrera diaria de Circuito', pl: 'Wyścig dnia', dpl: 'Wygraj codzienny wyścig na Torze', fr: 'Course du jour', dfr: 'Gagne la course quotidienne de Circuit', ar: 'سباق اليوم', dar: 'فُز بسباق الحلبة اليومي', hi: 'आज की रेस', dhi: 'रोज़ की सर्किट रेस जीतें', ru: 'Гонка дня', dru: 'Выиграйте гонку дня на «Трассе»', pt: 'Corrida do dia', dpt: 'Vença a corrida diária de Circuito' },
    { id: 'fl-five',     icon: 'trophy',   fa: 'نگهبان سد',           en: 'Floodgate keeper',  dfa: 'در سیل مرحله‌ی پنج را تمام کردی', den: 'Clear level 5 in Flood', zh: '守闸人', dzh: '在洪水中完成第 5 关', de: 'Schleusenwärter', dde: 'Schaffe Level 5 in Flut', es: 'Guardián de la presa', des: 'Supera el nivel 5 en Riada', pl: 'Strażnik śluzy', dpl: 'Ukończ poziom 5 w Powodzi', fr: 'Gardien de l’écluse', dfr: 'Termine le niveau 5 dans Crue', ar: 'حارس البوابة', dar: 'أنهِ المستوى 5 في الفيضان', hi: 'फाटक का रखवाला', dhi: 'बाढ़ में स्तर 5 पार करें', ru: 'Хранитель шлюза', dru: 'Пройдите уровень 5 в «Потопе»', pt: 'Guarda das comportas', dpt: 'Conclua o nível 5 em Enchente' },
    { id: 'fl-cross',    icon: 'sparkle',  fa: 'آب ضربدری',           en: 'Crossflow',         dfa: 'در سیل آب را دوبار از یک چهارراه گذراندی', den: 'Send the water through one cross twice in Flood', zh: '交叉水流', dzh: '在洪水中让水两次穿过同一个十字管', de: 'Kreuzstrom', dde: 'Lass in Flut das Wasser zweimal durch dasselbe Kreuz fließen', es: 'Flujo cruzado', des: 'Haz que el agua pase dos veces por la misma cruz en Riada', pl: 'Przepływ krzyżowy', dpl: 'Przepuść wodę dwa razy przez ten sam krzyżak w Powodzi', fr: 'Flux croisé', dfr: 'Fais passer l’eau deux fois par la même croix dans Crue', ar: 'تدفق متقاطع', dar: 'مرّر الماء عبر تقاطع واحد مرتين في الفيضان', hi: 'आर-पार', dhi: 'बाढ़ में एक क्रॉस से पानी दो बार गुज़ारें', ru: 'Перекрёсток', dru: 'Пропустите воду через одну крестовину дважды в «Потопе»', pt: 'Fluxo cruzado', dpt: 'Faça a água passar duas vezes por um mesmo cruzamento em Enchente' },
    { id: 'fl-long',     icon: 'flame',    fa: 'خط لوله‌ی بلند',       en: 'Long pipeline',     dfa: 'در سیل در یک مرحله ۲۵ خانه را آب کردی', den: 'Fill 25 cells with water in one level of Flood', zh: '长长的管线', dzh: '在洪水的一关中让水填满 25 格', de: 'Lange Leitung', dde: 'Fülle in einem Level von Flut 25 Felder mit Wasser', es: 'Tubería larga', des: 'Llena 25 casillas de agua en un nivel de Riada', pl: 'Długi rurociąg', dpl: 'Napełnij wodą 25 pól na jednym poziomie Powodzi', fr: 'Longue conduite', dfr: 'Remplis 25 cases d’eau en un seul niveau de Crue', ar: 'خط طويل', dar: 'املأ 25 خانة بالماء في مستوى واحد من الفيضان', hi: 'लंबी पाइपलाइन', dhi: 'बाढ़ के एक स्तर में 25 खानों में पानी भरें', ru: 'Длинный трубопровод', dru: 'Заполните водой 25 клеток за один уровень «Потопа»', pt: 'Encanamento longo', dpt: 'Encha 25 casas de água num nível de Enchente' },
    { id: 'fl-daily',    icon: 'calendar', fa: 'سیل روز',             en: 'Flood of the day',  dfa: 'در سیل روزانه سه مرحله را تمام کردی', den: 'Clear three levels in the daily Flood', zh: '今日洪水', dzh: '在每日洪水中完成三关', de: 'Flut des Tages', dde: 'Schaffe drei Level in der Flut des Tages', es: 'Riada del día', des: 'Supera tres niveles en la Riada diaria', pl: 'Powódź dnia', dpl: 'Ukończ trzy poziomy w codziennej Powodzi', fr: 'Crue du jour', dfr: 'Termine trois niveaux dans la Crue du jour', ar: 'فيضان اليوم', dar: 'أنهِ ثلاثة مستويات في الفيضان اليومي', hi: 'आज की बाढ़', dhi: 'रोज़ की बाढ़ में तीन स्तर पार करें', ru: 'Потоп дня', dru: 'Пройдите три уровня в задании дня «Потоп»', pt: 'Enchente do dia', dpt: 'Conclua três níveis na Enchente diária' },
    { id: 'mo-run',      icon: 'trophy',   fa: 'جاده‌ی بلند',         en: 'Long road',         dfa: 'در موتورسوار در یک دور ده کیلومتر رفتی', den: 'Ride 10 km in one run of Moto Rush', zh: '漫漫长路', dzh: '在摩托狂飙中一局骑行 10 公里', de: 'Lange Straße', dde: 'Fahre in einem Lauf von Motorrad-Rausch 10 km', es: 'Carretera larga', des: 'Recorre 10 km en una partida de Moto veloz', pl: 'Długa droga', dpl: 'Przejedź 10 km w jednej grze Motopędu', fr: 'Longue route', dfr: 'Roule 10 km en une seule partie de Moto Express', ar: 'طريق طويل', dar: 'اقطع 10 كم في جولة واحدة من سباق الدراجة', hi: 'लंबी सड़क', dhi: 'मोटो रश की एक पारी में 10 km चलाएँ', ru: 'Долгая дорога', dru: 'Проедьте 10 км за один заезд в «Мотогонке»', pt: 'Estrada longa', dpt: 'Rode 10 km numa corrida de Moto Veloz' },
    { id: 'mo-close',    icon: 'flame',    fa: 'مو به مو',            en: 'By a hair',         dfa: 'در موتورسوار هشت بار پشت سر هم از کنار ماشین‌ها رد شدی', den: 'Make a combo of eight near misses in Moto Rush', zh: '毫厘之间', dzh: '在摩托狂飙中连续八次擦身而过', de: 'Um Haaresbreite', dde: 'Schaffe in Motorrad-Rausch eine Serie von acht knappen Manövern', es: 'Por un pelo', des: 'Encadena ocho roces en Moto veloz', pl: 'O włos', dpl: 'Zrób serię ośmiu mijanek o włos w Motopędzie', fr: 'D’un cheveu', dfr: 'Enchaîne huit frôlements d’affilée dans Moto Express', ar: 'بفارق شعرة', dar: 'حقّق سلسلة من ثمانية تفادٍ وشيك في سباق الدراجة', hi: 'बाल-बाल बचे', dhi: 'मोटो रश में आठ बाल-बाल बचावों का कॉम्बो बनाएँ', ru: 'На волосок', dru: 'Сделайте комбо из восьми опасных обгонов в «Мотогонке»', pt: 'Por um triz', dpt: 'Faça um combo de oito passadas raspando em Moto Veloz' },
    { id: 'mo-daily',    icon: 'calendar', fa: 'موتورسوار روز',       en: 'Ride of the day',   dfa: 'موتورسوار روزانه را تا خط پایان رفتی', den: 'Reach the finish of the daily Moto Rush', zh: '今日飞驰', dzh: '骑到每日摩托狂飙的终点', de: 'Fahrt des Tages', dde: 'Erreiche das Ziel von Motorrad-Rausch des Tages', es: 'Carrera del día', des: 'Llega a la meta de Moto veloz del día', pl: 'Jazda dnia', dpl: 'Dojedź do mety codziennego Motopędu', fr: 'Balade du jour', dfr: 'Atteins l’arrivée du Moto Express du jour', ar: 'رحلة اليوم', dar: 'ابلغ خط النهاية في سباق الدراجة اليومي', hi: 'आज की सवारी', dhi: 'रोज़ के मोटो रश में मंज़िल तक पहुँचें', ru: 'Заезд дня', dru: 'Доберитесь до финиша в задании дня «Мотогонка»', pt: 'Corrida diária', dpt: 'Chegue ao fim do Moto Veloz diário' },
    { id: 'mu-clear',    icon: 'trophy',   fa: 'باغ پاک',             en: 'Garden cleared',    dfa: 'در لقمه‌خور هر پنج هزارتو را تمام کردی', den: 'Clear all five mazes in Muncher', zh: '扫光花园', dzh: '在迷宫吞吞中清空全部五个迷宫', de: 'Garten leer', dde: 'Leere im Mampfer alle fünf Labyrinthe', es: 'Jardín limpio', des: 'Limpia los cinco laberintos de Comilón', pl: 'Ogród wyczyszczony', dpl: 'Zalicz wszystkie pięć labiryntów w Łakomczuchu', fr: 'Jardin nettoyé', dfr: 'Vide les cinq labyrinthes du Croqueur', ar: 'حديقة نظيفة', dar: 'أنهِ المتاهات الخمس كلها في القضّام', hi: 'बग़ीचा साफ़', dhi: 'चटोरा खेल की सभी पाँच भूलभुलैया पार करें', ru: 'Сад очищен', dru: 'Пройдите все пять лабиринтов в «Обжоре»', pt: 'Jardim limpo', dpt: 'Limpe os cinco labirintos em Comilão' },
    { id: 'mu-hard',     icon: 'star',     fa: 'گریز از سوسک',        en: 'Beetle dodger',     dfa: 'در لقمه‌خور سطح سخت هر پنج هزارتو را تمام کردی', den: 'Clear all five mazes in Muncher on hard', zh: '躲虫高手', dzh: '在迷宫吞吞困难难度中清空全部五个迷宫', de: 'Käferflitzer', dde: 'Leere im Mampfer auf Schwer alle fünf Labyrinthe', es: 'Esquivabichos', des: 'Limpia los cinco laberintos de Comilón en difícil', pl: 'Unikacz chrząszczy', dpl: 'Zalicz wszystkie pięć labiryntów w Łakomczuchu na trudnym', fr: 'As de l’esquive', dfr: 'Vide les cinq labyrinthes du Croqueur en difficile', ar: 'مراوغ الخنافس', dar: 'أنهِ المتاهات الخمس كلها في القضّام على المستوى الصعب', hi: 'भृंगों से बचे', dhi: 'चटोरा खेल की सभी पाँच भूलभुलैया कठिन पर पार करें', ru: 'Ловкач', dru: 'Пройдите все пять лабиринтов в «Обжоре» на сложном уровне', pt: 'Driblador de besouros', dpt: 'Limpe os cinco labirintos em Comilão no difícil' },
    { id: 'mu-feast',    icon: 'flame',    fa: 'سوسک‌گیر',            en: 'Beetle round-up',   dfa: 'در لقمه‌خور با یک توت هر چهار سوسک را به لانه فرستادی', den: 'Send all four beetles home on one berry in Muncher', zh: '一网打尽', dzh: '在迷宫吞吞中靠一颗浆果把四只甲虫都送回窝', de: 'Käferjagd', dde: 'Schick im Mampfer mit einer Beere alle vier Käfer heim', es: 'Redada de bichos', des: 'Manda los cuatro escarabajos al nido con una sola baya en Comilón', pl: 'Obława', dpl: 'Odeślij do domu wszystkie cztery chrząszcze na jednej jagodzie w Łakomczuchu', fr: 'Grande rafle', dfr: 'Renvoie les quatre scarabées au nid avec une seule baie dans le Croqueur', ar: 'جمع الخنافس', dar: 'أعِد الخنافس الأربع إلى بيتها بتوتة واحدة في القضّام', hi: 'भृंगों की घर वापसी', dhi: 'चटोरा खेल में एक बेर से चारों भृंगों को घर भेजें', ru: 'Облава на жуков', dru: 'Отправьте домой всех четырёх жуков за одну ягоду в «Обжоре»', pt: 'Caça aos besouros', dpt: 'Mande os quatro besouros para casa com uma só fruta em Comilão' },
    { id: 'mu-daily',    icon: 'calendar', fa: 'لقمه‌ی روز',          en: 'Feast of the day',  dfa: 'در لقمه‌خور روزانه هر پنج هزارتو را تمام کردی', den: 'Clear all five mazes in the daily Muncher', zh: '今日大餐', dzh: '在每日迷宫吞吞中清空全部五个迷宫', de: 'Festmahl des Tages', dde: 'Leere im Mampfer des Tages alle fünf Labyrinthe', es: 'Festín del día', des: 'Limpia los cinco laberintos del Comilón del día', pl: 'Uczta dnia', dpl: 'Zalicz wszystkie pięć labiryntów w Łakomczuchu dnia', fr: 'Festin du jour', dfr: 'Vide les cinq labyrinthes du Croqueur du jour', ar: 'وليمة اليوم', dar: 'أنهِ المتاهات الخمس كلها في القضّام اليومي', hi: 'आज की दावत', dhi: 'रोज़ के चटोरा खेल की सभी पाँच भूलभुलैया पार करें', ru: 'Пир дня', dru: 'Пройдите все пять лабиринтов в задании дня «Обжора»', pt: 'Banquete do dia', dpt: 'Limpe os cinco labirintos no Comilão diário' },
    { id: 'ft-1000',     icon: 'trophy',   fa: 'چیدمان هزاری',        en: 'Thousand fitted',   dfa: 'در چیدمان در یک بازی ۱۰۰۰ امتیاز گرفتی', den: 'Score 1000 in one game of Fit Ten', zh: '千分拼手', dzh: '在十格拼放中一局得到 1000 分', de: 'Tausend eingepasst', dde: 'Hol 1000 Punkte in einem Spiel Einpassen', es: 'Mil encajados', des: 'Consigue 1000 puntos en una partida de Encaje', pl: 'Tysiąc dopasowań', dpl: 'Zdobądź 1000 punktów w jednej grze Dopasuj', fr: 'Mille emboîtés', dfr: 'Marque 1000 points en une partie d’Emboîte', ar: 'ألف مُحكَم', dar: 'احصل على 1000 نقطة في جولة واحدة من «ركّب عشرة»', hi: 'हज़ार फ़िट', dhi: 'फ़िट टेन के एक खेल में 1000 अंक बनाएँ', ru: 'Тысяча', dru: 'Наберите 1000 очков за одну игру в «Десятке»', pt: 'Mil encaixes', dpt: 'Marque 1000 numa partida de Encaixa Dez' },
    { id: 'ft-triple',   icon: 'flame',    fa: 'سه خط یک‌جا',         en: 'Triple sweep',      dfa: 'در چیدمان با یک قطعه سه خط را با هم پاک کردی', den: 'Clear three lines with one piece in Fit Ten', zh: '一块三线', dzh: '在十格拼放中用一块同时消除三条线', de: 'Dreifach geräumt', dde: 'Räume im Einpassen mit einem Teil drei Linien', es: 'Barrido triple', des: 'Borra tres líneas con una pieza en Encaje', pl: 'Potrójne sprzątanie', dpl: 'Usuń trzy linie jednym klockiem w Dopasuj', fr: 'Triple balayage', dfr: 'Efface trois lignes avec une pièce dans Emboîte', ar: 'مسح ثلاثي', dar: 'امسح ثلاثة خطوط بقطعة واحدة في «ركّب عشرة»', hi: 'तिहरी सफ़ाई', dhi: 'फ़िट टेन में एक टुकड़े से तीन पंक्तियाँ साफ़ करें', ru: 'Тройная чистка', dru: 'Уберите три линии одной фигурой в «Десятке»', pt: 'Limpeza tripla', dpt: 'Limpe três linhas com uma peça em Encaixa Dez' },
    { id: 'ft-streak',   icon: 'bolt',     fa: 'پاک پشت پاک',         en: 'Clean streak',      dfa: 'در چیدمان با پنج قطعه‌ی پشت سر هم خط پاک کردی', den: 'Clear lines with five pieces in a row in Fit Ten', zh: '连消五次', dzh: '在十格拼放中连续五块都消除了线', de: 'Saubere Serie', dde: 'Räume im Einpassen mit fünf Teilen nacheinander Linien', es: 'Racha limpia', des: 'Borra líneas con cinco piezas seguidas en Encaje', pl: 'Czysta seria', dpl: 'Usuń linie pięcioma klockami z rzędu w Dopasuj', fr: 'Série nette', dfr: 'Efface des lignes avec cinq pièces d’affilée dans Emboîte', ar: 'سلسلة نظيفة', dar: 'امسح خطوطًا بخمس قطع متتالية في «ركّب عشرة»', hi: 'साफ़ सिलसिला', dhi: 'फ़िट टेन में लगातार पाँच टुकड़ों से पंक्तियाँ साफ़ करें', ru: 'Чистая серия', dru: 'Убирайте линии пятью фигурами подряд в «Десятке»', pt: 'Sequência limpa', dpt: 'Limpe linhas com cinco peças seguidas em Encaixa Dez' },
    { id: 'ft-daily',    icon: 'calendar', fa: 'چیدمان روز',          en: 'Fit of the day',    dfa: 'در چیدمان روزانه به هدف روز رسیدی', den: 'Reach the goal of the daily Fit Ten', zh: '今日拼放', dzh: '在每日十格拼放中达到当日目标', de: 'Passform des Tages', dde: 'Erreiche das Ziel im Einpassen des Tages', es: 'Encaje del día', des: 'Alcanza la meta del Encaje diario', pl: 'Dopasowanie dnia', dpl: 'Osiągnij cel w codziennym Dopasuj', fr: 'Emboîtement du jour', dfr: 'Atteins l’objectif d’Emboîte du jour', ar: 'ركّب اليوم', dar: 'حقّق هدف «ركّب عشرة» اليومي', hi: 'आज का फ़िट', dhi: 'रोज़ के फ़िट टेन का लक्ष्य पूरा करें', ru: 'Десятка дня', dru: 'Достигните цели в задании дня «Десятка»', pt: 'Encaixe do dia', dpt: 'Alcance a meta do Encaixa Dez diário' },
    { id: 'fd-250',      icon: 'trophy',   fa: 'استاد تاس',           en: 'Dice master',       dfa: 'در پنج‌تاس در یک بازی ۲۵۰ امتیاز گرفتی', den: 'Score 250 in one game of Five Dice', zh: '骰子大师', dzh: '在五骰中一局得到 250 分', de: 'Würfelmeister', dde: 'Hol 250 Punkte in einem Spiel Fünf Würfel', es: 'Maestro de los dados', des: 'Consigue 250 puntos en una partida de Cinco Dados', pl: 'Mistrz kości', dpl: 'Zdobądź 250 punktów w jednej grze Pięć Kości', fr: 'Maître des dés', dfr: 'Marque 250 points en une partie de Cinq Dés', ar: 'سيد النرد', dar: 'احصل على 250 نقطة في جولة واحدة من خمسة نرد', hi: 'पासों का उस्ताद', dhi: 'पाँच पासे के एक खेल में 250 अंक बनाएँ', ru: 'Мастер костей', dru: 'Наберите 250 очков за одну игру в «Пять костей»', pt: 'Mestre dos dados', dpt: 'Marque 250 numa partida de Cinco Dados' },
    { id: 'fd-yacht',    icon: 'star',     fa: 'هر پنج یکی',          en: 'All five alike',    dfa: 'در پنج‌تاس ردیف پنج یکسان را با ۵۰ امتیاز پر کردی', den: 'Score 50 in Five alike in Five Dice', zh: '五子同心', dzh: '在五骰中用五同得到 50 分', de: 'Alle fünf gleich', dde: 'Trag in Fünf Würfel 50 Punkte bei Fünf gleiche ein', es: 'Los cinco iguales', des: 'Anota 50 en Cinco iguales en Cinco Dados', pl: 'Wszystkie pięć', dpl: 'Zapisz 50 w Pięć takich w Pięć Kości', fr: 'Tous les cinq', dfr: 'Marque 50 en Cinq pareils dans Cinq Dés', ar: 'الخمسة سواء', dar: 'سجّل 50 في خمسة متشابهة في خمسة نرد', hi: 'पाँचों एक', dhi: 'पाँच पासे में पाँचों एक जैसे पर 50 अंक लिखें', ru: 'Все пять одинаковые', dru: 'Наберите 50 в графе «Пять одинаковых» в «Пять костей»', pt: 'Cinco iguais', dpt: 'Marque 50 em Cinco iguais no Cinco Dados' },
    { id: 'fd-bonus',    icon: 'medal',    fa: 'جایزه‌ی بالایی',      en: 'Top-row bonus',     dfa: 'در پنج‌تاس با ۶۳ امتیاز در شش ردیف بالا جایزه گرفتی', den: 'Earn the 35 bonus with 63 in the top six rows of Five Dice', zh: '上半区奖励', dzh: '在五骰上面六行拿到 63 分，赢得 35 分奖励', de: 'Bonus oben', dde: 'Hol in Fünf Würfel mit 63 in den oberen sechs Zeilen den Bonus', es: 'Bono de arriba', des: 'Gana el bono con 63 en las seis filas de arriba de Cinco Dados', pl: 'Premia za górę', dpl: 'Zdobądź premię za 63 w górnych sześciu wierszach Pięć Kości', fr: 'Bonus du haut', dfr: 'Gagne le bonus avec 63 dans les six lignes du haut de Cinq Dés', ar: 'مكافأة الأعلى', dar: 'انل المكافأة بـ63 في الأسطر الستة العليا من خمسة نرد', hi: 'ऊपर का बोनस', dhi: 'पाँच पासे की ऊपर की छह पंक्तियों में 63 से बोनस पाएँ', ru: 'Бонус за верх', dru: 'Получите бонус 35, набрав 63 в верхних шести графах «Пять костей»', pt: 'Bônus de cima', dpt: 'Ganhe o bônus de 35 com 63 nas seis linhas de cima do Cinco Dados' },
    { id: 'fd-daily',    icon: 'calendar', fa: 'تاس روز',             en: 'Dice of the day',   dfa: 'پنج‌تاس روزانه را تا آخر بازی کردی', den: 'Finish the daily Five Dice', zh: '今日之骰', dzh: '完成每日五骰', de: 'Würfel des Tages', dde: 'Spiel Fünf Würfel des Tages zu Ende', es: 'Dados del día', des: 'Termina los Cinco Dados del día', pl: 'Kości dnia', dpl: 'Dokończ codzienne Pięć Kości', fr: 'Dés du jour', dfr: 'Termine les Cinq Dés du jour', ar: 'نرد اليوم', dar: 'أكمل خمسة نرد اليومية', hi: 'आज के पासे', dhi: 'रोज़ के पाँच पासे पूरे करें', ru: 'Кости дня', dru: 'Доиграйте задание дня «Пять костей»', pt: 'Dados do dia', dpt: 'Termine o Cinco Dados diário' },
    { id: 'hc-500',      icon: 'trophy',   fa: 'پانصد شیرین',         en: 'Sweet five hundred', dfa: 'در کندو در یک بازی ۵۰۰ امتیاز گرفتی', den: 'Score 500 in one game of Honeycomb', zh: '蜜甜五百', dzh: '在蜂巢中一局得到 500 分', de: 'Süße Fünfhundert', dde: 'Hol 500 Punkte in einem Spiel Honigwabe', es: 'Quinientas dulces', des: 'Consigue 500 puntos en una partida de Panal', pl: 'Słodkie pięćset', dpl: 'Zdobądź 500 punktów w jednej grze Plaster', fr: 'Cinq cents douceurs', dfr: 'Marque 500 points en une partie d’Alvéole', ar: 'خمسمئة حلوة', dar: 'احصل على 500 نقطة في جولة واحدة من «قرص العسل»', hi: 'मीठे पाँच सौ', dhi: 'छत्ता के एक खेल में 500 अंक बनाएँ', ru: 'Сладкие пятьсот', dru: 'Наберите 500 очков за одну игру в «Сотах»', pt: 'Doce quinhentos', dpt: 'Marque 500 numa partida de Favo de Mel' },
    { id: 'hc-triple',   icon: 'flame',    fa: 'سه ردیف عسل',         en: 'Three-way honey',   dfa: 'در کندو با یک قطعه سه خط را با هم پاک کردی', den: 'Clear three lines with one piece in Honeycomb', zh: '三向蜜线', dzh: '在蜂巢中用一块同时消除三条线', de: 'Dreiwege-Honig', dde: 'Räume in Honigwabe mit einem Teil drei Linien', es: 'Miel a tres bandas', des: 'Borra tres líneas con una pieza en Panal', pl: 'Miód z trzech stron', dpl: 'Usuń trzy linie jednym klockiem w Plaster', fr: 'Miel à trois voies', dfr: 'Efface trois lignes avec une pièce dans Alvéole', ar: 'عسل بثلاث جهات', dar: 'امسح ثلاثة خطوط بقطعة واحدة في «قرص العسل»', hi: 'तीन तरफ़ शहद', dhi: 'छत्ता में एक टुकड़े से तीन रेखाएँ साफ़ करें', ru: 'Мёд с трёх сторон', dru: 'Уберите три линии одной фигурой в «Сотах»', pt: 'Mel em três direções', dpt: 'Limpe três linhas com uma peça em Favo de Mel' },
    { id: 'hc-streak',   icon: 'bolt',     fa: 'زنبور کوشا',          en: 'Busy bee',          dfa: 'در کندو با پنج قطعه‌ی پشت سر هم خط پاک کردی', den: 'Clear lines with five pieces in a row in Honeycomb', zh: '勤劳蜜蜂', dzh: '在蜂巢中连续五块都消除了线', de: 'Fleißige Biene', dde: 'Räume in Honigwabe mit fünf Teilen nacheinander Linien', es: 'Abeja afanosa', des: 'Borra líneas con cinco piezas seguidas en Panal', pl: 'Pracowita pszczoła', dpl: 'Usuń linie pięcioma klockami z rzędu w Plaster', fr: 'Abeille active', dfr: 'Efface des lignes avec cinq pièces d’affilée dans Alvéole', ar: 'نحلة نشيطة', dar: 'امسح خطوطًا بخمس قطع متتالية في «قرص العسل»', hi: 'मेहनती मधुमक्खी', dhi: 'छत्ता में लगातार पाँच टुकड़ों से रेखाएँ साफ़ करें', ru: 'Трудолюбивая пчела', dru: 'Убирайте линии пятью фигурами подряд в «Сотах»', pt: 'Abelha ocupada', dpt: 'Limpe linhas com cinco peças seguidas em Favo de Mel' },
    { id: 'hc-daily',    icon: 'calendar', fa: 'کندوی روز',           en: 'Comb of the day',   dfa: 'در کندوی روزانه به هدف روز رسیدی', den: 'Reach the goal of the daily Honeycomb', zh: '今日蜂房', dzh: '在每日蜂巢中达到当日目标', de: 'Wabe des Tages', dde: 'Erreiche das Ziel in der Honigwabe des Tages', es: 'Celdas del día', des: 'Alcanza la meta del Panal diario', pl: 'Plaster dnia', dpl: 'Osiągnij cel w codziennym Plasterze', fr: 'Rayon du jour', dfr: 'Atteins l’objectif d’Alvéole du jour', ar: 'قرص اليوم', dar: 'حقّق هدف «قرص العسل» اليومي', hi: 'आज का छत्ता', dhi: 'रोज़ के छत्ते का लक्ष्य पूरा करें', ru: 'Соты дня', dru: 'Достигните цели в задании дня «Соты»', pt: 'Favo do dia', dpt: 'Alcance a meta do Favo de Mel diário' },
    { id: 'hx-win',      icon: 'medal',    fa: 'لبه تا لبه',          en: 'Edge to edge',      dfa: 'یک دست هگز را مقابل ربات بردی', den: 'Win a game of Hex against the bot', zh: '边到边', dzh: '对战电脑赢下一局六贯棋', de: 'Rand zu Rand', dde: 'Gewinne eine Partie Hex gegen den Bot', es: 'De lado a lado', des: 'Gana una partida de Hex contra el bot', pl: 'Od brzegu do brzegu', dpl: 'Wygraj partię Hex z botem', fr: 'Bord à bord', dfr: 'Gagne une partie de Hex contre le robot', ar: 'من حافة إلى حافة', dar: 'فُز بلعبة هِكس ضد الروبوت', hi: 'किनारे से किनारे', dhi: 'बॉट के ख़िलाफ़ हेक्स का एक खेल जीतें', ru: 'От края до края', dru: 'Обыграйте бота в гекс', pt: 'De ponta a ponta', dpt: 'Vença uma partida de Hex contra o robô' },
    { id: 'hx-hard',     icon: 'crown',    fa: 'استاد کندو',          en: 'Honeycomb master',  dfa: 'در هگز ربات سخت را شکست دادی', den: 'Beat the hard bot at Hex', zh: '蜂巢大师', dzh: '在六贯棋中击败困难电脑', de: 'Wabenmeister', dde: 'Schlag den schweren Bot in Hex', es: 'Maestro del panal', des: 'Vence al bot difícil en Hex', pl: 'Mistrz plastra', dpl: 'Pokonaj trudnego bota w Hex', fr: 'Maître de la ruche', dfr: 'Bats le robot difficile au Hex', ar: 'سيد خلية النحل', dar: 'اهزم الروبوت الصعب في هِكس', hi: 'छत्ते का उस्ताद', dhi: 'हेक्स में कठिन बॉट को हराएँ', ru: 'Мастер сот', dru: 'Обыграйте сложного бота в гекс', pt: 'Mestre da colmeia', dpt: 'Vença o robô difícil no Hex' },
    { id: 'hx-lean',     icon: 'bolt',     fa: 'راه کوتاه',           en: 'Short path',        dfa: 'در هگز با هجده مهره یا کمتر ربات را بردی', den: 'Beat the bot at Hex with 18 stones or fewer', zh: '捷径', dzh: '在六贯棋中用不超过 18 颗子战胜电脑', de: 'Kurzer Weg', dde: 'Besiege den Bot in Hex mit höchstens 18 Steinen', es: 'Camino corto', des: 'Vence al bot en Hex con 18 piedras o menos', pl: 'Krótka droga', dpl: 'Pokonaj bota w Hex, używając najwyżej 18 kamieni', fr: 'Chemin court', dfr: 'Bats le robot au Hex avec 18 pierres ou moins', ar: 'طريق قصير', dar: 'اهزم الروبوت في هِكس بـ18 حجرًا أو أقل', hi: 'छोटा रास्ता', dhi: 'हेक्स में 18 या कम पत्थरों से बॉट को हराएँ', ru: 'Короткий путь', dru: 'Обыграйте бота в гекс, поставив не больше 18 камней', pt: 'Caminho curto', dpt: 'Vença o robô no Hex com 18 pedras ou menos' },
    { id: 'gs-finish',   icon: 'medal',    fa: 'دور مارپیچ',          en: 'Round the spiral',  dfa: 'یک دست بازی غاز را تا آخر بازی کردی', den: 'Finish a game of Goose Race', zh: '绕完螺旋', dzh: '下完一局鹅棋', de: 'Einmal um die Spirale', dde: 'Spiele eine Partie Gänsespiel zu Ende', es: 'Vuelta a la espiral', des: 'Termina una partida del juego de la oca', pl: 'Dookoła spirali', dpl: 'Dokończ partię Wyścigu gęsi', fr: 'Le tour de la spirale', dfr: 'Termine une partie de jeu de l’oie', ar: 'دورة الحلزون', dar: 'أكمل جولة من لعبة الإوزة', hi: 'घुमाव पूरा', dhi: 'हंस दौड़ का एक खेल पूरा करें', ru: 'По спирали', dru: 'Доиграйте партию в «Гусиные бега»', pt: 'Volta na espiral', dpt: 'Termine uma partida de Jogo do Ganso' },
    { id: 'dl-win',      icon: 'trophy',   fa: 'زمین‌دار',            en: 'Landholder',        dfa: 'در تاس‌زمین همه‌ی ربات‌ها را از نقشه بیرون کردی', den: 'Drive every bot off the map in Dicelands', zh: '大地主', dzh: '在骰子大陆中把所有电脑赶出地图', de: 'Landbesitzer', dde: 'Vertreibe in Würfelland alle Bots von der Karte', es: 'Terrateniente', des: 'Echa a todos los bots del mapa en Tierra de dados', pl: 'Władca ziemi', dpl: 'Wypchnij wszystkie boty z mapy w Krainach kości', fr: 'Propriétaire terrien', dfr: 'Chasse tous les robots de la carte dans Terres de dés', ar: 'صاحب الأرض', dar: 'أخرج كل الروبوتات من الخريطة في «أرض النرد»', hi: 'ज़मींदार', dhi: 'पासों के देश में सारे बॉट नक्शे से बाहर करें', ru: 'Землевладелец', dru: 'Вытесните всех ботов с карты в «Стране кубиков»', pt: 'Latifundiário', dpt: 'Expulse todos os robôs do mapa em Terra dos Dados' },
    { id: 'dl-hard',     icon: 'bolt',     fa: 'تاس آهنین',           en: 'Iron dice',         dfa: 'در تاس‌زمین ربات‌های سخت را بردی', den: 'Beat the hard bots in Dicelands', zh: '铁骰子', dzh: '在骰子大陆中战胜困难电脑', de: 'Eiserne Würfel', dde: 'Besiege in Würfelland die schweren Bots', es: 'Dados de hierro', des: 'Vence a los bots difíciles en Tierra de dados', pl: 'Żelazne kości', dpl: 'Pokonaj trudne boty w Krainach kości', fr: 'Dés de fer', dfr: 'Bats les robots difficiles dans Terres de dés', ar: 'نرد من حديد', dar: 'اهزم الروبوتات الصعبة في «أرض النرد»', hi: 'लोहे के पासे', dhi: 'पासों के देश में कठिन बॉटों को हराएँ', ru: 'Железные кубики', dru: 'Обыграйте сложных ботов в «Стране кубиков»', pt: 'Dados de ferro', dpt: 'Vença os robôs difíceis em Terra dos Dados' },
    { id: 'dl-crowd',    icon: 'star',     fa: 'یکی در برابر سه',     en: 'One against three', dfa: 'در تاس‌زمین مقابل سه ربات بردی', den: 'Win against three bots in Dicelands', zh: '以一敌三', dzh: '在骰子大陆中战胜三个电脑', de: 'Einer gegen drei', dde: 'Gewinne in Würfelland gegen drei Bots', es: 'Uno contra tres', des: 'Gana contra tres bots en Tierra de dados', pl: 'Jeden na trzech', dpl: 'Wygraj z trzema botami w Krainach kości', fr: 'Un contre trois', dfr: 'Gagne contre trois robots dans Terres de dés', ar: 'واحد ضد ثلاثة', dar: 'افز على ثلاثة روبوتات في «أرض النرد»', hi: 'तीन के ख़िलाफ़ एक', dhi: 'पासों के देश में तीन बॉटों के ख़िलाफ़ जीतें', ru: 'Один против трёх', dru: 'Обыграйте трёх ботов в «Стране кубиков»', pt: 'Um contra três', dpt: 'Vença três robôs em Terra dos Dados' },
    { id: 'ln-first',    icon: 'moon',     fa: 'نخستین فرود',         en: 'First touchdown',   dfa: 'در فرودگر برای اولین بار سالم روی سکو نشستی', den: 'Land safely on a pad for the first time in Lander', zh: '首次着陆', dzh: '在登月舱中第一次安全降落在着陆台上', de: 'Erstes Aufsetzen', dde: 'Lande im Mondlander zum ersten Mal sicher auf einer Plattform', es: 'Primer contacto', des: 'Aterriza a salvo en una plataforma por primera vez en Alunizador', pl: 'Pierwsze przyziemienie', dpl: 'Wyląduj bezpiecznie na lądowisku po raz pierwszy w Lądowniku', fr: 'Premier contact', dfr: 'Pose-toi sans casse sur une plateforme pour la première fois dans Alunisseur', ar: 'أول هبوط', dar: 'اهبط بسلام على منصة لأول مرة في «مركبة الهبوط»', hi: 'पहली लैंडिंग', dhi: 'लैंडर में पहली बार पैड पर सुरक्षित उतरें', ru: 'Первое касание', dru: 'Впервые мягко сядьте на площадку в «Посадке»', pt: 'Primeiro pouso', dpt: 'Pouse com segurança numa base pela primeira vez em Pouso Lunar' },
    { id: 'ln-ace',      icon: 'sparkle',  fa: 'فرود پَری',           en: 'Feather landing',   dfa: 'در فرودگر وسط سکو، صاف و بسیار نرم نشستی', den: 'Land upright, very softly, in the middle of a pad in Lander', zh: '羽毛着陆', dzh: '在登月舱中竖直、极轻地降落在着陆台中央', de: 'Federleicht', dde: 'Lande im Mondlander aufrecht und ganz sanft in der Mitte einer Plattform', es: 'Aterrizaje de pluma', des: 'Aterriza recto y muy suave en el centro de una plataforma en Alunizador', pl: 'Lądowanie jak piórko', dpl: 'Wyląduj prosto i bardzo miękko na środku lądowiska w Lądowniku', fr: 'Comme une plume', dfr: 'Pose-toi droit, tout en douceur, au milieu d’une plateforme dans Alunisseur', ar: 'هبوط كالريشة', dar: 'اهبط مستقيمًا وبلطف شديد في وسط منصة في «مركبة الهبوط»', hi: 'पंख जैसी लैंडिंग', dhi: 'लैंडर में पैड के बीच सीधे और बहुत धीरे उतरें', ru: 'Как пёрышко', dru: 'Сядьте ровно, очень мягко и в центр площадки в «Посадке»', pt: 'Pouso de pluma', dpt: 'Pouse de pé, bem suave, no meio de uma base em Pouso Lunar' },
    { id: 'ln-ten',      icon: 'trophy',   fa: 'ده سکو',              en: 'Ten pads',          dfa: 'در فرودگر در یک دور پشت سر هم روی ده سکو نشستی', den: 'Land on ten pads in one run of Lander', zh: '十台连降', dzh: '在登月舱的一局中降落在十个着陆台上', de: 'Zehn Plattformen', dde: 'Lande in einem Lauf des Mondlanders auf zehn Plattformen', es: 'Diez plataformas', des: 'Aterriza en diez plataformas en una partida de Alunizador', pl: 'Dziesięć lądowisk', dpl: 'Wyląduj na dziesięciu lądowiskach w jednej grze Lądownika', fr: 'Dix plateformes', dfr: 'Pose-toi sur dix plateformes en une partie d’Alunisseur', ar: 'عشر منصات', dar: 'اهبط على عشر منصات في جولة واحدة من «مركبة الهبوط»', hi: 'दस पैड', dhi: 'लैंडर के एक खेल में दस पैड पर उतरें', ru: 'Десять площадок', dru: 'Сядьте на десять площадок за один полёт в «Посадке»', pt: 'Dez bases', dpt: 'Pouse em dez bases numa corrida de Pouso Lunar' },
    { id: 'ln-daily',    icon: 'calendar', fa: 'فرود روز',            en: 'Landing of the day', dfa: 'در فرودگر روزانه روی هر سه سکو نشستی', den: 'Land on all three pads of the daily Lander', zh: '今日着陆', dzh: '在每日登月舱中降落在全部三个着陆台上', de: 'Landung des Tages', dde: 'Lande im täglichen Mondlander auf allen drei Plattformen', es: 'Aterrizaje del día', des: 'Aterriza en las tres plataformas del Alunizador diario', pl: 'Lądowanie dnia', dpl: 'Wyląduj na wszystkich trzech lądowiskach dziennego Lądownika', fr: 'Atterrissage du jour', dfr: 'Pose-toi sur les trois plateformes de l’Alunisseur du jour', ar: 'هبوط اليوم', dar: 'اهبط على المنصات الثلاث في «مركبة الهبوط» اليومية', hi: 'आज की लैंडिंग', dhi: 'रोज़ के लैंडर के तीनों पैड पर उतरें', ru: 'Посадка дня', dru: 'Сядьте на все три площадки в задании дня «Посадка»', pt: 'Pouso do dia', dpt: 'Pouse nas três bases do Pouso Lunar diário' },
    { id: 'cn-win',      icon: 'medal',    fa: 'گوشه‌گیر', en: 'Corner Claimer', dfa: 'یک بازی گوشه‌به‌گوشه را از ربات ببر', den: 'Win a game of Corner to Corner against the bot', zh: '占角能手', dzh: '在角对角中战胜电脑', de: 'Eckenjäger', dde: 'Gewinne Ecke an Ecke gegen den Bot', es: 'Cazaesquinas', des: 'Gana una partida de Esquina a esquina contra el bot', pl: 'Łowca rogów', dpl: 'Wygraj partię Róg w róg z botem', fr: 'Preneur de coins', dfr: 'Gagne une partie de Coin à coin contre le robot', ar: 'صائد الزوايا', dar: 'افز في زاوية بزاوية على الروبوت', hi: 'कोनों का शिकारी', dhi: 'कोने से कोना में बॉट को हराएँ', ru: 'Захватчик углов', dru: 'Обыграйте бота в «Из угла в угол»', pt: 'Dono dos cantos', dpt: 'Vença uma partida de Canto a Canto contra o robô' },
    { id: 'cn-hard',     icon: 'crown',    fa: 'استاد گوشه‌ها', en: 'Master of Corners', dfa: 'ربات سخت را در گوشه‌به‌گوشه ببر', den: 'Beat the hard bot at Corner to Corner', zh: '角对角大师', dzh: '在角对角中战胜困难电脑', de: 'Meister der Ecken', dde: 'Besiege den schweren Bot bei Ecke an Ecke', es: 'Maestro de las esquinas', des: 'Vence al bot difícil en Esquina a esquina', pl: 'Mistrz rogów', dpl: 'Pokonaj trudnego bota w Róg w róg', fr: 'Maître des coins', dfr: 'Bats le robot difficile à Coin à coin', ar: 'سيد الزوايا', dar: 'اهزم الروبوت الصعب في زاوية بزاوية', hi: 'कोनों का उस्ताद', dhi: 'कोने से कोना में कठिन बॉट को हराएँ', ru: 'Мастер углов', dru: 'Обыграйте сложного бота в «Из угла в угол»', pt: 'Mestre dos cantos', dpt: 'Vença o robô difícil no Canto a Canto' },
    { id: 'cn-all',      icon: 'star',     fa: 'همه‌ی بیست‌ویک', en: 'All Twenty-One', dfa: 'در بازی با ربات هر ۲۱ قطعه را بگذار', den: 'Place all 21 pieces in a game against the bot', zh: '二十一块全上', dzh: '对战电脑时放下全部21块', de: 'Alle einundzwanzig', dde: 'Lege alle 21 Teile in einer Partie gegen den Bot', es: 'Las veintiuna', des: 'Coloca las 21 piezas en una partida contra el bot', pl: 'Wszystkie dwadzieścia jeden', dpl: 'Połóż wszystkie 21 klocków w grze z botem', fr: 'Les vingt et une', dfr: 'Pose les 21 pièces dans une partie contre le robot', ar: 'الإحدى والعشرون كلها', dar: 'ضع القطع الـ21 كلها في لعبة ضد الروبوت', hi: 'सभी इक्कीस', dhi: 'बॉट के ख़िलाफ़ एक खेल में सभी 21 टुकड़े रखें', ru: 'Все двадцать одна', dru: 'Выставьте все 21 фигуру в игре против бота', pt: 'Todas as vinte e uma', dpt: 'Coloque as 21 peças numa partida contra o robô' },
    { id: 'fo-win',      icon: 'medal',    fa: 'وجه مشترک',           en: 'Shared trait', dfa: 'در چهارگانه ربات را شکست بده', den: 'Beat the bot in Fourfold', zh: '共同特征', dzh: '在四同棋中战胜电脑', de: 'Gemeinsames Merkmal', dde: 'Besiege den Bot in Vierfalt', es: 'Rasgo compartido', des: 'Vence al bot en Cuádruple', pl: 'Wspólna cecha', dpl: 'Pokonaj bota w Czworakach', fr: 'Caractère commun', dfr: 'Bats le robot à Quadruple', ar: 'صفة مشتركة', dar: 'اهزم الروبوت في «الرباعية»', hi: 'साझा गुण', dhi: 'चौगुना में बॉट को हराएँ', ru: 'Общий признак', dru: 'Обыграйте бота в «Четвёрку»', pt: 'Traço em comum', dpt: 'Vença o robô no Quádruplo' },
    { id: 'fo-hard',     icon: 'crown',    fa: 'استاد چهارگانه',      en: 'Fourfold master', dfa: 'در چهارگانه ربات سخت را شکست بده', den: 'Beat the hard bot in Fourfold', zh: '四同棋大师', dzh: '在四同棋中战胜困难电脑', de: 'Vierfalt-Meister', dde: 'Besiege den schweren Bot in Vierfalt', es: 'Maestro de Cuádruple', des: 'Vence al bot difícil en Cuádruple', pl: 'Mistrz Czworaków', dpl: 'Pokonaj trudnego bota w Czworakach', fr: 'Maître de Quadruple', dfr: 'Bats le robot difficile à Quadruple', ar: 'سيد الرباعية', dar: 'اهزم الروبوت الصعب في «الرباعية»', hi: 'चौगुना उस्ताद', dhi: 'चौगुना में कठिन बॉट को हराएँ', ru: 'Мастер «Четвёрки»', dru: 'Обыграйте сложного бота в «Четвёрку»', pt: 'Mestre do Quádruplo', dpt: 'Vença o robô difícil no Quádruplo' },
    { id: 'fo-quick',    icon: 'bolt',     fa: 'خط زودرس',            en: 'Early line', dfa: 'در چهارگانه با ده مهره یا کمتر روی صفحه ربات را ببر', den: 'Beat the bot in Fourfold with ten pieces or fewer on the board', zh: '早成一线', dzh: '在四同棋中盘上不超过十枚棋子时战胜电脑', de: 'Frühe Linie', dde: 'Besiege den Bot in Vierfalt mit höchstens zehn Figuren auf dem Brett', es: 'Línea temprana', des: 'Vence al bot en Cuádruple con diez piezas o menos en el tablero', pl: 'Wczesna linia', dpl: 'Pokonaj bota w Czworakach, mając najwyżej dziesięć pionków na planszy', fr: 'Ligne précoce', dfr: 'Bats le robot à Quadruple avec dix pièces ou moins sur le plateau', ar: 'خط مبكر', dar: 'اهزم الروبوت في «الرباعية» وعلى اللوح عشر قطع أو أقل', hi: 'जल्दी की रेखा', dhi: 'बोर्ड पर दस या कम मोहरों के साथ चौगुना में बॉट को हराएँ', ru: 'Ранняя линия', dru: 'Обыграйте бота в «Четвёрку», пока на доске не больше десяти фигур', pt: 'Linha precoce', dpt: 'Vença o robô no Quádruplo com dez peças ou menos no tabuleiro' },
    { id: 'snt-win',     icon: 'trophy',   fa: 'گذر از سی خانه',      en: 'Through the thirty', dfa: 'یک دست سنت را مقابل ربات بردی', den: 'Win a game of Senet against the bot', zh: '走完三十格', dzh: '对战电脑赢下一局塞尼特', de: 'Durch die dreißig', dde: 'Gewinne eine Partie Senet gegen den Bot', es: 'A través de las treinta', des: 'Gana una partida de Senet contra el bot', pl: 'Przez trzydzieści pól', dpl: 'Wygraj partię Senet z botem', fr: 'À travers les trente', dfr: 'Gagne une partie de Senet contre le robot', ar: 'عبر الثلاثين', dar: 'فُز بلعبة سينيت ضد الروبوت', hi: 'तीसों पार', dhi: 'बॉट के ख़िलाफ़ सेनेट का एक खेल जीतें', ru: 'Через тридцать клеток', dru: 'Обыграйте бота в сенет', pt: 'Pelas trinta casas', dpt: 'Vença uma partida de Senet contra o robô' },
    { id: 'snt-hard',    icon: 'crown',    fa: 'هم‌تراز فرعون',       en: 'Pharaoh’s equal',   dfa: 'در سنت ربات سخت را شکست دادی', den: 'Beat the hard bot at Senet', zh: '法老之敌', dzh: '在塞尼特中击败困难电脑', de: 'Dem Pharao ebenbürtig', dde: 'Schlag den schweren Bot in Senet', es: 'A la altura del faraón', des: 'Vence al bot difícil en Senet', pl: 'Równy faraonowi', dpl: 'Pokonaj trudnego bota w Senet', fr: 'L’égal du pharaon', dfr: 'Bats le robot difficile au Senet', ar: 'ندّ الفرعون', dar: 'اهزم الروبوت الصعب في سينيت', hi: 'फ़िरौन के बराबर', dhi: 'सेनेट में कठिन बॉट को हराएँ', ru: 'Равный фараону', dru: 'Обыграйте сложного бота в сенет', pt: 'Digno do faraó', dpt: 'Vença o robô difícil no Senet' },
    { id: 'nj-win',      icon: 'trophy',   fa: 'قهرمان کوتوله', en: 'Dwarf champion', dfa: 'یک مسابقه‌ی کوتوله‌ی زرد را بردی', den: 'Win a match of Yellow Dwarf', zh: '矮人冠军', dzh: '赢下一场黄矮人比赛', de: 'Zwergen-Champion', dde: 'Gewinne ein Spiel Gelber Zwerg', es: 'Campeón del enano', des: 'Gana una partida de Enano Amarillo', pl: 'Mistrz karła', dpl: 'Wygraj mecz Żółtego Karła', fr: 'Champion du nain', dfr: 'Gagne une partie de Nain Jaune', ar: 'بطل القزم', dar: 'فُز بمباراة القزم الأصفر', hi: 'बौना चैंपियन', dhi: 'पीला बौना का एक मैच जीतें', ru: 'Чемпион карлика', dru: 'Выиграйте матч в «Жёлтого карлика»', pt: 'Campeão do anão', dpt: 'Vença uma partida de Anão Amarelo' },
    { id: 'nj-hard',     icon: 'crown',    fa: 'استاد کوتوله', en: 'Dwarf master', dfa: 'در کوتوله‌ی زرد ربات سخت را شکست دادی', den: 'Win a match of Yellow Dwarf against the hard bots', zh: '矮人大师', dzh: '在黄矮人中击败困难电脑', de: 'Zwergen-Meister', dde: 'Gewinne ein Spiel Gelber Zwerg gegen die schweren Bots', es: 'Maestro del enano', des: 'Gana una partida de Enano Amarillo contra los bots difíciles', pl: 'Mistrz małych ludzików', dpl: 'Wygraj mecz Żółtego Karła z trudnymi botami', fr: 'Maître du nain', dfr: 'Gagne une partie de Nain Jaune contre les robots difficiles', ar: 'سيد القزم', dar: 'فُز بمباراة القزم الأصفر ضد الروبوتات الصعبة', hi: 'बौना उस्ताद', dhi: 'कठिन बॉट के ख़िलाफ़ पीला बौना का मैच जीतें', ru: 'Мастер карлика', dru: 'Выиграйте матч в «Жёлтого карлика» у сложных ботов', pt: 'Mestre do anão', dpt: 'Vença uma partida de Anão Amarelo contra os robôs difíceis' },
    { id: 'nj-dwarf',    icon: 'coin',     fa: 'گنج کوتوله', en: 'Dwarf’s treasure', dfa: 'ژتون‌های جعبه‌ی کوتوله‌ی زرد را بردی', den: 'Win the tokens in the Yellow Dwarf box', zh: '矮人的宝藏', dzh: '赢得黄矮人格子里的筹码', de: 'Der Schatz des Zwergs', dde: 'Gewinne die Chips im Feld des Gelben Zwergs', es: 'El tesoro del enano', des: 'Gana las fichas de la casilla del Enano Amarillo', pl: 'Skarb karła', dpl: 'Wygraj żetony z pola Żółtego Karła', fr: 'Le trésor du nain', dfr: 'Gagne les jetons de la case du Nain Jaune', ar: 'كنز القزم', dar: 'اربح رقائق صندوق القزم الأصفر', hi: 'बौने का ख़ज़ाना', dhi: 'पीले बौने के डिब्बे के टोकन जीतें', ru: 'Сокровище карлика', dru: 'Заберите фишки из ячейки «Жёлтый карлик»', pt: 'Tesouro do anão', dpt: 'Ganhe as fichas da caixa do Anão Amarelo' },
    { id: 'hm-big',      icon: 'trophy',   fa: 'ریش‌سفید ده',         en: 'Village elder',     dfa: 'در دهکده ۴۵ امتیاز یا بیشتر گرفتی', den: 'Score 45 or more in Hamlet', zh: '村中长者', dzh: '在小村庄中得到 45 分或更多', de: 'Dorfältester', dde: 'Erreiche in Dörfchen 45 Punkte oder mehr', es: 'Anciano de la aldea', des: 'Consigue 45 puntos o más en Aldea', pl: 'Starosta wsi', dpl: 'Zdobądź 45 punktów lub więcej w Wiosce', fr: 'Ancien du hameau', dfr: 'Marque 45 points ou plus dans Hameau', ar: 'كبير القرية', dar: 'احصل على 45 نقطة أو أكثر في «القرية»', hi: 'गाँव के बुज़ुर्ग', dhi: 'गाँव में 45 या उससे ज़्यादा अंक बनाएँ', ru: 'Деревенский старейшина', dru: 'Наберите 45 очков или больше в «Деревушке»', pt: 'Ancião da vila', dpt: 'Marque 45 ou mais em Vilarejo' },
    { id: 'hm-row',      icon: 'star',     fa: 'ردیف تمام',           en: 'Full row',          dfa: 'در دهکده یک ردیف ساختمان را کامل کردی', den: 'Fill a whole row of buildings in Hamlet', zh: '整行建满', dzh: '在小村庄中建满一整行建筑', de: 'Volle Zeile', dde: 'Fülle in Dörfchen eine ganze Gebäudezeile', es: 'Fila completa', des: 'Completa una fila entera de edificios en Aldea', pl: 'Pełny rząd', dpl: 'Wypełnij cały rząd budynków w Wiosce', fr: 'Ligne complète', dfr: 'Remplis une ligne entière de bâtiments dans Hameau', ar: 'صف كامل', dar: 'أكمل صفًّا كاملًا من المباني في «القرية»', hi: 'पूरी पंक्ति', dhi: 'गाँव में इमारतों की पूरी एक पंक्ति भरें', ru: 'Полный ряд', dru: 'Заполните целый ряд зданиями в «Деревушке»', pt: 'Linha completa', dpt: 'Preencha uma linha inteira de construções em Vilarejo' },
    { id: 'hm-bal',      icon: 'medal',    fa: 'ده متعادل',         en: 'Well rounded',      dfa: 'در دهکده از هر نوع ساختمان دست‌کم دو تا ساختی', den: 'Build at least two of every kind in Hamlet', zh: '面面俱到', dzh: '在小村庄中每种建筑至少建两座', de: 'Rundum versorgt', dde: 'Baue in Dörfchen von jeder Art mindestens zwei', es: 'Bien surtida', des: 'Construye al menos dos de cada tipo en Aldea', pl: 'Pełna zagroda', dpl: 'Zbuduj w Wiosce co najmniej po dwa budynki każdego rodzaju', fr: 'Bien pourvu', dfr: 'Construis au moins deux bâtiments de chaque sorte dans Hameau', ar: 'قرية متكاملة', dar: 'ابنِ مبنيين على الأقل من كل نوع في «القرية»', hi: 'सब कुछ पूरा', dhi: 'गाँव में हर तरह की कम से कम दो इमारतें बनाएँ', ru: 'Всего понемногу', dru: 'Постройте хотя бы по два здания каждого вида в «Деревушке»', pt: 'Equilibrado', dpt: 'Construa pelo menos duas de cada tipo em Vilarejo' },
    { id: 'hm-daily',    icon: 'calendar', fa: 'دهکده‌ی روز',         en: 'Hamlet of the day', dfa: 'دهکده‌ی روزانه را تا آخر ساختی', den: 'Finish the daily Hamlet', zh: '今日村庄', dzh: '完成每日小村庄', de: 'Dörfchen des Tages', dde: 'Spiel das tägliche Dörfchen zu Ende', es: 'Aldea del día', des: 'Termina la Aldea del día', pl: 'Wioska dnia', dpl: 'Dokończ codzienną Wioskę', fr: 'Hameau du jour', dfr: 'Termine le Hameau du jour', ar: 'قرية اليوم', dar: 'أكمل «القرية» اليومية', hi: 'आज का गाँव', dhi: 'रोज़ का गाँव पूरा करें', ru: 'Деревушка дня', dru: 'Доиграйте задание дня «Деревушка»', pt: 'Vilarejo do dia', dpt: 'Termine o Vilarejo diário' },
    { id: 'po-win',      icon: 'medal',    fa: 'لب پرتگاه',           en: 'Over the edge',     dfa: 'یک دست تیله‌ران را مقابل ربات بردی', den: 'Win a game of Push Out against the bot', zh: '推下边缘', dzh: '在推珠中战胜机器人', de: 'Über die Kante', dde: 'Gewinne eine Partie Kugelschubs gegen den Bot', es: 'Al borde', des: 'Gana una partida de Empuja Fuera contra el bot', pl: 'Za krawędź', dpl: 'Wygraj partię Wypychanki z botem', fr: 'Par-dessus bord', dfr: 'Gagne une partie de Pousse-billes contre le bot', ar: 'على الحافة', dar: 'اربح جولة «دفع الكرات» ضد الروبوت', hi: 'किनारे के पार', dhi: 'कंचा धक्का में बॉट को हराएँ', ru: 'За край', dru: 'Обыграйте бота в «Выталкивание»', pt: 'Para fora', dpt: 'Vença uma partida de Empurrão contra o robô' },
    { id: 'po-hard',     icon: 'crown',    fa: 'استاد تیله',          en: 'Marble master',     dfa: 'در تیله‌ران ربات سخت را شکست دادی', den: 'Beat the hard bot at Push Out', zh: '推珠大师', dzh: '在推珠中击败困难机器人', de: 'Kugelmeister', dde: 'Besiege in Kugelschubs den schweren Bot', es: 'Maestro de canicas', des: 'Vence al bot difícil en Empuja Fuera', pl: 'Mistrz kulek', dpl: 'Pokonaj trudnego bota w Wypychance', fr: 'Maître des billes', dfr: 'Bats le bot difficile à Pousse-billes', ar: 'سيد الكرات', dar: 'اهزم الروبوت الصعب في «دفع الكرات»', hi: 'कंचों का उस्ताद', dhi: 'कंचा धक्का में कठिन बॉट को हराएँ', ru: 'Мастер шариков', dru: 'Обыграйте сложного бота в «Выталкивание»', pt: 'Mestre das bolinhas', dpt: 'Vença o robô difícil no Empurrão' },
    { id: 'po-clean',    icon: 'star',     fa: 'بی‌کم‌وکاست',          en: 'Not one lost',      dfa: 'در تیله‌ران بدون از دست دادن حتی یک تیله ربات را بردی', den: 'Beat the bot at Push Out without losing a marble', zh: '一颗不失', dzh: '在推珠中一颗珠子都不失就战胜机器人', de: 'Keine verloren', dde: 'Besiege in Kugelschubs den Bot, ohne eine Kugel zu verlieren', es: 'Ni una perdida', des: 'Vence al bot en Empuja Fuera sin perder una canica', pl: 'Ani jednej straty', dpl: 'Pokonaj bota w Wypychance, nie tracąc ani jednej kulki', fr: 'Pas une de perdue', dfr: 'Bats le bot à Pousse-billes sans perdre une bille', ar: 'ولا كرة واحدة', dar: 'اهزم الروبوت في «دفع الكرات» دون أن تخسر كرة واحدة', hi: 'एक भी नहीं गया', dhi: 'कंचा धक्का में एक भी कंचा खोए बिना बॉट को हराएँ', ru: 'Ни одного потерянного', dru: 'Обыграйте бота в «Выталкивание», не потеряв ни одного шарика', pt: 'Nenhuma perdida', dpt: 'Vença o robô no Empurrão sem perder uma bolinha' },
    { id: 'sg-win',      icon: 'medal',    fa: 'برد شوگی',            en: 'Shogi victory',     dfa: 'یک دست شطرنج ژاپنی را مقابل رایانه بردی', den: 'Win a game of Japanese chess against the computer', zh: '将棋首胜', dzh: '在日本将棋中战胜电脑', de: 'Shogi-Sieg', dde: 'Gewinne eine Partie Shogi gegen den Computer', es: 'Victoria en shogi', des: 'Gana una partida de shogi contra el ordenador', pl: 'Zwycięstwo w shogi', dpl: 'Wygraj partię shogi z komputerem', fr: 'Victoire au shogi', dfr: 'Gagne une partie de shogi contre l’ordinateur', ar: 'نصر ياباني', dar: 'فُز بلعبة الشطرنج الياباني ضد الحاسوب', hi: 'शोगी विजय', dhi: 'कंप्यूटर के ख़िलाफ़ शोगी का एक खेल जीतें', ru: 'Победа в сёги', dru: 'Обыграйте компьютер в японские шахматы', pt: 'Vitória no shogi', dpt: 'Vença uma partida de Xadrez Japonês contra o computador' },
    { id: 'sg-hard',     icon: 'crown',    fa: 'استاد شوگی',          en: 'Shogi master',      dfa: 'در شطرنج ژاپنی رایانهٔ سخت را شکست دادی', den: 'Beat the hard computer at Japanese chess', zh: '将棋名人', dzh: '在日本将棋中击败困难电脑', de: 'Shogi-Meister', dde: 'Besiege im Shogi den schweren Computer', es: 'Maestro de shogi', des: 'Vence al ordenador difícil en shogi', pl: 'Mistrz shogi', dpl: 'Pokonaj trudny komputer w shogi', fr: 'Maître du shogi', dfr: 'Bats l’ordinateur difficile au shogi', ar: 'سيد الشوغي', dar: 'اهزم الحاسوب الصعب في الشطرنج الياباني', hi: 'शोगी उस्ताद', dhi: 'शोगी में कठिन कंप्यूटर को हराएँ', ru: 'Мастер сёги', dru: 'Обыграйте сложный компьютер в японские шахматы', pt: 'Mestre do shogi', dpt: 'Vença o computador difícil no Xadrez Japonês' },
    { id: 'sg-drop',     icon: 'star',     fa: 'مات از آسمان',        en: 'Mate from the hand', dfa: 'در شطرنج ژاپنی با گذاشتن مهره رایانه را مات کردی', den: 'Checkmate the computer with a drop in Japanese chess', zh: '打入将死', dzh: '在日本将棋中用打入将死电脑', de: 'Matt aus der Hand', dde: 'Setze im Shogi den Computer mit einer eingesetzten Figur matt', es: 'Mate desde la mano', des: 'Da mate al ordenador en shogi soltando una pieza', pl: 'Mat z ręki', dpl: 'Zamatuj komputer w shogi zrzuconą bierką', fr: 'Mat parachuté', dfr: 'Mate l’ordinateur au shogi avec une pièce parachutée', ar: 'كش من اليد', dar: 'أمِت الحاسوب في الشطرنج الياباني بإسقاط قطعة', hi: 'हाथ से मात', dhi: 'शोगी में रखे गए मोहरे से कंप्यूटर को मात दें', ru: 'Мат с руки', dru: 'Поставьте компьютеру мат сбросом в японских шахматах', pt: 'Mate da mão', dpt: 'Dê xeque-mate no computador com uma peça largada no Xadrez Japonês' },
    { id: 'pf-win',      icon: 'medal',    fa: 'باران توپ',           en: 'Ball shower',       dfa: 'در توپ‌ریز روی یک تخته دست‌کم یک ستاره گرفتی', den: 'Earn a star on a Pegfall board', zh: '弹珠雨', dzh: '在弹珠落中的一块板上获得一颗星', de: 'Kugelregen', dde: 'Hol dir auf einem Brett von Kugelfall einen Stern', es: 'Lluvia de bolas', des: 'Consigue una estrella en un tablero de Bola en caída', pl: 'Deszcz kulek', dpl: 'Zdobądź gwiazdkę na planszy Spadających kulek', fr: 'Pluie de billes', dfr: 'Gagne une étoile sur un plateau de Chute de billes', ar: 'مطر الكرات', dar: 'احصل على نجمة في لوح من «سقوط الكرة»', hi: 'गेंदों की बारिश', dhi: 'गिरती गेंद के किसी बोर्ड पर एक तारा पाएँ', ru: 'Шариковый ливень', dru: 'Получите звезду на поле «Штырьков»', pt: 'Chuva de bolas', dpt: 'Ganhe uma estrela num tabuleiro de Bola nos Pinos' },
    { id: 'pf-three',    icon: 'star',     fa: 'میخ‌به‌میخ',            en: 'Pin-sharp',         dfa: 'در توپ‌ریز روی یک تخته سه ستاره گرفتی', den: 'Earn three stars on a Pegfall board', zh: '分毫不差', dzh: '在弹珠落中的一块板上获得三颗星', de: 'Punktgenau', dde: 'Hol dir auf einem Brett von Kugelfall drei Sterne', es: 'Al milímetro', des: 'Consigue tres estrellas en un tablero de Bola en caída', pl: 'Co do milimetra', dpl: 'Zdobądź trzy gwiazdki na planszy Spadających kulek', fr: 'Au millimètre', dfr: 'Gagne trois étoiles sur un plateau de Chute de billes', ar: 'بدقة الدبوس', dar: 'احصل على ثلاث نجوم في لوح من «سقوط الكرة»', hi: 'बिल्कुल सटीक', dhi: 'गिरती गेंद के किसी बोर्ड पर तीन तारे पाएँ', ru: 'Точно в цель', dru: 'Получите три звезды на поле «Штырьков»', pt: 'Na mosca', dpt: 'Ganhe três estrelas num tabuleiro de Bola nos Pinos' },
    { id: 'pf-catch',    icon: 'sparkle',  fa: 'شکارچی ستاره',        en: 'Star catcher',      dfa: 'در توپ‌ریز سه توپ پشت هم در خانه‌ی ستاره انداختی', den: 'Drop three balls in a row into the star slot in Pegfall', zh: '摘星手', dzh: '在弹珠落中连续三颗球落入星星槽', de: 'Sternenfänger', dde: 'Lass in Kugelfall drei Kugeln hintereinander ins Sternfach fallen', es: 'Cazaestrellas', des: 'Mete tres bolas seguidas en la casilla estrella de Bola en caída', pl: 'Łowca gwiazd', dpl: 'Wrzuć trzy kulki z rzędu do gwiezdnej przegródki w Spadających kulkach', fr: 'Attrape-étoiles', dfr: 'Fais tomber trois billes d’affilée dans la case étoile de Chute de billes', ar: 'صائد النجوم', dar: 'أسقط ثلاث كرات متتالية في خانة النجمة في «سقوط الكرة»', hi: 'तारा पकड़', dhi: 'गिरती गेंद में लगातार तीन गेंदें तारे वाले खाने में गिराएँ', ru: 'Ловец звёзд', dru: 'Забросьте три шарика подряд в звёздную лунку в «Штырьках»', pt: 'Pega-estrela', dpt: 'Solte três bolas seguidas na casa da estrela em Bola nos Pinos' },
    { id: 'pf-daily',    icon: 'calendar', fa: 'توپ روزانه',          en: 'Daily drop',        dfa: 'در تخته‌ی روزانه‌ی توپ‌ریز ستاره گرفتی', den: 'Earn a star on the daily Pegfall board', zh: '每日弹珠', dzh: '在每日弹珠落板上获得一颗星', de: 'Tageskugel', dde: 'Hol dir auf dem Tagesbrett von Kugelfall einen Stern', es: 'Bola del día', des: 'Consigue una estrella en el tablero diario de Bola en caída', pl: 'Kulka dnia', dpl: 'Zdobądź gwiazdkę na dziennej planszy Spadających kulek', fr: 'Bille du jour', dfr: 'Gagne une étoile sur le plateau du jour de Chute de billes', ar: 'كرة اليوم', dar: 'احصل على نجمة في لوح «سقوط الكرة» اليومي', hi: 'आज की गेंद', dhi: 'गिरती गेंद के रोज़ के बोर्ड पर एक तारा पाएँ', ru: 'Бросок дня', dru: 'Получите звезду на поле дня в «Штырьках»', pt: 'Queda diária', dpt: 'Ganhe uma estrela no tabuleiro diário de Bola nos Pinos' },
    { id: 'ld-win',      icon: 'medal',    fa: 'آخرین تاس',           en: 'Last cup standing', dfa: 'در تاس دروغگو آخرین کسی بودی که تاس داشت', den: 'Win a game of Liar’s Dice', zh: '笑到最后', dzh: '在吹牛骰中赢下一局', de: 'Letzter Becher', dde: 'Gewinne ein Spiel Lügenwürfel', es: 'Último cubilete', des: 'Gana una partida de Dados del Mentiroso', pl: 'Ostatni kubek', dpl: 'Wygraj grę w Kości Kłamcy', fr: 'Dernier gobelet', dfr: 'Gagne une partie de Dés du Menteur', ar: 'آخر كوب', dar: 'فُز بلعبة من نرد الكذّاب', hi: 'आख़िरी प्याला', dhi: 'झूठे पासे का एक खेल जीतें', ru: 'Последний стакан', dru: 'Выиграйте партию в «Кости лжеца»', pt: 'Último copo', dpt: 'Vença uma partida de Dado Mentiroso' },
    { id: 'ld-hard',     icon: 'crown',    fa: 'دروغ‌سنج',            en: 'Lie detector',      dfa: 'در تاس دروغگو دست‌کم سه ربات سخت را بردی', den: 'Beat three or more hard bots at Liar’s Dice', zh: '测谎仪', dzh: '在吹牛骰中战胜至少三个困难机器人', de: 'Lügendetektor', dde: 'Besiege bei Lügenwürfel drei oder mehr schwere Bots', es: 'Detector de mentiras', des: 'Vence a tres o más bots difíciles en Dados del Mentiroso', pl: 'Wykrywacz kłamstw', dpl: 'Pokonaj co najmniej trzy trudne boty w Kościach Kłamcy', fr: 'Détecteur de mensonges', dfr: 'Bats au moins trois bots difficiles aux Dés du Menteur', ar: 'كاشف الكذب', dar: 'اهزم ثلاثة روبوتات صعبة أو أكثر في نرد الكذّاب', hi: 'झूठ पकड़ने वाला', dhi: 'झूठे पासे में तीन या ज़्यादा कठिन बॉट को हराएँ', ru: 'Детектор лжи', dru: 'Обыграйте трёх или больше сложных ботов в «Кости лжеца»', pt: 'Detector de mentiras', dpt: 'Vença três ou mais robôs difíceis no Dado Mentiroso' },
    { id: 'ld-edge',     icon: 'star',     fa: 'لبه‌ی تیغ',           en: 'Razor’s edge',      dfa: 'در تاس دروغگو به پیشنهادت گفتند دروغه و تعدادش دقیقاً درست بود', den: 'Have a bid called Liar! in Liar’s Dice when the count was exactly right', zh: '分毫不差', dzh: '在吹牛骰中你的叫数被喊开，而数量刚好', de: 'Auf Messers Schneide', dde: 'Dein Gebot wird bei Lügenwürfel als Lüge angezweifelt und stimmt genau', es: 'Al filo', des: 'Que te digan ¡Mentira! en Dados del Mentiroso con la cantidad justa', pl: 'Na ostrzu', dpl: 'Usłysz Kłamiesz! w Kościach Kłamcy, gdy liczba była dokładna', fr: 'Sur le fil', dfr: 'Fais crier Menteur ! aux Dés du Menteur sur une annonce pile juste', ar: 'على حد السكين', dar: 'قيل لرهانك «كاذب!» في نرد الكذّاب وكان العدد صحيحًا تمامًا', hi: 'धार पर', dhi: 'झूठे पासे में आपकी बोली को झूठ कहा गया और गिनती बिल्कुल सही थी', ru: 'На лезвии бритвы', dru: 'Получите «Не верю!» на ставку, которая была точной, в «Кости лжеца»', pt: 'No fio da navalha', dpt: 'Tenha um lance chamado de Mentira! no Dado Mentiroso quando a contagem era exata' },
    { id: 'ld-daily',    icon: 'calendar', fa: 'دروغ روزانه',         en: 'Daily bluff',       dfa: 'تاس دروغگوی روزانه را تا آخر بازی کردی', den: 'Finish the daily Liar’s Dice', zh: '每日吹牛', dzh: '完成每日吹牛骰', de: 'Bluff des Tages', dde: 'Spiel Lügenwürfel des Tages zu Ende', es: 'Farol del día', des: 'Termina los Dados del Mentiroso del día', pl: 'Blef dnia', dpl: 'Dokończ codzienne Kości Kłamcy', fr: 'Bluff du jour', dfr: 'Termine les Dés du Menteur du jour', ar: 'خدعة اليوم', dar: 'أكمل نرد الكذّاب اليومي', hi: 'आज का झांसा', dhi: 'रोज़ाना झूठे पासे पूरे करें', ru: 'Блеф дня', dru: 'Доиграйте задание дня «Кости лжеца»', pt: 'Blefe diário', dpt: 'Termine o Dado Mentiroso diário' },
    { id: 'cw-win',      icon: 'medal',    fa: 'اولین شکار',          en: 'First catch',       dfa: 'در چنگک دستگاهی را با دست‌کم یک ستاره تمام کردی', den: 'Finish a Grabber machine with at least one star', zh: '首次抓中', dzh: '在抓娃娃中以至少一颗星完成一台机器', de: 'Erster Fang', dde: 'Schließe im Greifer einen Automaten mit mindestens einem Stern ab', es: 'Primera captura', des: 'Termina una máquina de Gancho con al menos una estrella', pl: 'Pierwszy połów', dpl: 'Ukończ automat w Chwytaku z co najmniej jedną gwiazdką', fr: 'Première prise', dfr: 'Termine une machine du Grappin avec au moins une étoile', ar: 'أول صيد', dar: 'أنهِ آلة في المخلب بنجمة واحدة على الأقل', hi: 'पहली पकड़', dhi: 'पंजा में कम से कम एक तारे के साथ एक मशीन पूरी करें', ru: 'Первый улов', dru: 'Пройдите автомат в «Хваталке» хотя бы на одну звезду', pt: 'Primeira pegada', dpt: 'Termine uma máquina do Pega-Pelúcia com pelo menos uma estrela' },
    { id: 'cw-three',    icon: 'crown',    fa: 'استاد چنگک',          en: 'Claw master',       dfa: 'در چنگک دستگاهی را با سه ستاره تمام کردی', den: 'Finish a Grabber machine with three stars', zh: '抓娃娃大师', dzh: '在抓娃娃中以三颗星完成一台机器', de: 'Greifmeister', dde: 'Schließe im Greifer einen Automaten mit drei Sternen ab', es: 'Maestro del gancho', des: 'Termina una máquina de Gancho con tres estrellas', pl: 'Mistrz chwytaka', dpl: 'Ukończ automat w Chwytaku z trzema gwiazdkami', fr: 'Maître de la pince', dfr: 'Termine une machine du Grappin avec trois étoiles', ar: 'سيد المخلب', dar: 'أنهِ آلة في المخلب بثلاث نجوم', hi: 'पंजा उस्ताद', dhi: 'पंजा में तीन तारों के साथ एक मशीन पूरी करें', ru: 'Мастер клешни', dru: 'Пройдите автомат в «Хваталке» на три звезды', pt: 'Mestre da garra', dpt: 'Termine uma máquina do Pega-Pelúcia com três estrelas' },
    { id: 'cw-daily',    icon: 'calendar', fa: 'شکار روزانه',         en: 'Daily catch',       dfa: 'دستگاه روزانه‌ی چنگک را با دست‌کم یک ستاره تمام کردی', den: 'Finish the daily Grabber machine with at least one star', zh: '每日一抓', dzh: '以至少一颗星完成每日抓娃娃机', de: 'Tagesfang', dde: 'Schließe den Tagesautomaten im Greifer mit mindestens einem Stern ab', es: 'Captura del día', des: 'Termina la máquina diaria de Gancho con al menos una estrella', pl: 'Połów dnia', dpl: 'Ukończ automat dnia w Chwytaku z co najmniej jedną gwiazdką', fr: 'Prise du jour', dfr: 'Termine la machine du jour du Grappin avec au moins une étoile', ar: 'صيد اليوم', dar: 'أنهِ آلة اليوم في المخلب بنجمة واحدة على الأقل', hi: 'आज की पकड़', dhi: 'पंजा की आज की मशीन कम से कम एक तारे के साथ पूरी करें', ru: 'Улов дня', dru: 'Пройдите автомат дня в «Хваталке» хотя бы на одну звезду', pt: 'Pegada diária', dpt: 'Termine a máquina diária do Pega-Pelúcia com pelo menos uma estrela' },
    { id: 'cw-star',     icon: 'star',     fa: 'ستاره‌گیر',           en: 'Star grab',         dfa: 'در چنگک عروسک ستاره را به دریچه رساندی', den: 'Deliver the star toy to the chute in Grabber', zh: '摘星', dzh: '在抓娃娃中把星星玩偶送进出口', de: 'Sternengriff', dde: 'Bringe im Greifer das Sternchen-Plüschtier in den Schacht', es: 'Estrella atrapada', des: 'Lleva el peluche estrella a la rampa en Gancho', pl: 'Złapana gwiazdka', dpl: 'Dostarcz gwiazdkę do zsypu w Chwytaku', fr: 'Étoile attrapée', dfr: 'Amène la peluche étoile à la trappe du Grappin', ar: 'خطف النجمة', dar: 'أوصِل دمية النجمة إلى الفتحة في المخلب', hi: 'तारा पकड़ा', dhi: 'पंजा में तारे वाले खिलौने को ढलान तक पहुँचाएँ', ru: 'Звёздный улов', dru: 'Доставьте игрушку-звезду в лоток в «Хваталке»', pt: 'Pega a estrela', dpt: 'Leve a pelúcia estrela até a saída no Pega-Pelúcia' },
    { id: 'mz-win',      icon: 'medal',    fa: 'راه‌یاب',              en: 'Pathfinder',        dfa: 'از یک هزارتو بیرون آمدی', den: 'Find the way out of a Maze', zh: '寻路者', dzh: '走出一个迷宫', de: 'Pfadfinder', dde: 'Finde den Ausgang aus einem Labyrinth', es: 'Rastreador', des: 'Encuentra la salida de un Laberinto', pl: 'Tropiciel', dpl: 'Znajdź wyjście z Labiryntu', fr: 'Éclaireur', dfr: 'Trouve la sortie d’un Labyrinthe', ar: 'مستكشف الطريق', dar: 'اعثر على مخرج متاهة', hi: 'राह खोजी', dhi: 'किसी भूलभुलैया से बाहर का रास्ता ढूँढें', ru: 'Следопыт', dru: 'Найдите выход из «Лабиринта»', pt: 'Desbravador', dpt: 'Encontre a saída de um Labirinto' },
    { id: 'mz-big',      icon: 'trophy',   fa: 'هزارتوپیما',           en: 'Labyrinth walker',  dfa: 'از هزارتوی ۱۶×۱۶ بیرون آمدی', den: 'Find the way out of a 16×16 Maze', zh: '大迷宫行者', dzh: '走出 16×16 的迷宫', de: 'Labyrinthwanderer', dde: 'Finde den Ausgang aus einem 16×16-Labyrinth', es: 'Caminante del laberinto', des: 'Sal de un Laberinto de 16×16', pl: 'Wędrowiec labiryntu', dpl: 'Znajdź wyjście z Labiryntu 16×16', fr: 'Arpenteur de dédales', dfr: 'Sors d’un Labyrinthe de 16×16', ar: 'جوّال المتاهات', dar: 'اخرج من متاهة 16×16', hi: 'भूलभुलैया यात्री', dhi: '16×16 की भूलभुलैया से बाहर निकलें', ru: 'Бродяга лабиринта', dru: 'Найдите выход из «Лабиринта» 16×16', pt: 'Andarilho do labirinto', dpt: 'Encontre a saída de um Labirinto 16×16' },
    { id: 'mz-clean',    icon: 'crown',    fa: 'بی‌انحراف',             en: 'Straight there',    dfa: 'هزارتوی ۱۲×۱۲ یا بزرگ‌تر را با سه ستاره تمام کردی', den: 'Finish a 12×12 or larger Maze with three stars', zh: '直奔出口', dzh: '以三星完成 12×12 或更大的迷宫', de: 'Ohne Umweg', dde: 'Schaffe ein Labyrinth ab 12×12 mit drei Sternen', es: 'Sin rodeos', des: 'Termina un Laberinto de 12×12 o mayor con tres estrellas', pl: 'Bez zbaczania', dpl: 'Ukończ Labirynt 12×12 lub większy z trzema gwiazdkami', fr: 'Sans détour', dfr: 'Termine un Labyrinthe de 12×12 ou plus avec trois étoiles', ar: 'بلا انعطاف', dar: 'أنهِ متاهة 12×12 أو أكبر بثلاث نجوم', hi: 'सीधे मंज़िल', dhi: '12×12 या बड़ी भूलभुलैया तीन सितारों से पूरी करें', ru: 'Прямо к цели', dru: 'Пройдите «Лабиринт» 12×12 или больше на три звезды', pt: 'Direto ao ponto', dpt: 'Termine um Labirinto 12×12 ou maior com três estrelas' },
    { id: 'mz-daily',    icon: 'calendar', fa: 'هزارتوی روز',          en: 'Maze of the day',   dfa: 'از هزارتوی روزانه بیرون آمدی', den: 'Find the way out of the daily Maze', zh: '今日迷宫', dzh: '走出每日迷宫', de: 'Labyrinth des Tages', dde: 'Finde den Ausgang aus dem Tageslabyrinth', es: 'Laberinto del día', des: 'Sal del Laberinto del día', pl: 'Labirynt dnia', dpl: 'Znajdź wyjście z Labiryntu dnia', fr: 'Dédale du jour', dfr: 'Sors du Labyrinthe du jour', ar: 'متاهة اليوم', dar: 'اخرج من متاهة اليوم', hi: 'आज की भूलभुलैया', dhi: 'रोज़ की भूलभुलैया से बाहर निकलें', ru: 'Лабиринт дня', dru: 'Найдите выход в задании дня «Лабиринт»', pt: 'Labirinto do dia', dpt: 'Encontre a saída do Labirinto diário' },
    { id: 'spd-win',     icon: 'trophy',   fa: 'انگشت‌های فرز',       en: 'Nimble fingers',    dfa: 'در سرعت از ربات زودتر کارت‌هایت را تمام کردی', den: 'Beat the bot at Speed', zh: '指尖飞快', dzh: '在快手接龙中战胜机器人', de: 'Fixe Finger', dde: 'Besiege den Bot in Speed', es: 'Dedos ágiles', des: 'Vence al bot en Speed', pl: 'Zwinne palce', dpl: 'Pokonaj bota w Szybkości', fr: 'Doigts agiles', dfr: 'Bats le robot au Speed', ar: 'أصابع خفيفة', dar: 'اهزم الروبوت في السرعة', hi: 'फुर्तीली उँगलियाँ', dhi: 'स्पीड में बॉट को हराएँ', ru: 'Ловкие пальцы', dru: 'Обыграйте бота в «Скорость»', pt: 'Dedos ágeis', dpt: 'Vença o robô na Corrida de Cartas' },
    { id: 'spd-hard',    icon: 'bolt',     fa: 'دست برق‌آسا',          en: 'Lightning hands',   dfa: 'در سرعت ربات سخت را بردی', den: 'Beat the hard bot at Speed', zh: '闪电之手', dzh: '在快手接龙中战胜困难机器人', de: 'Blitzhände', dde: 'Besiege den schweren Bot in Speed', es: 'Manos de rayo', des: 'Vence al bot difícil en Speed', pl: 'Błyskawiczne dłonie', dpl: 'Pokonaj trudnego bota w Szybkości', fr: 'Mains éclair', dfr: 'Bats le robot difficile au Speed', ar: 'يدان كالبرق', dar: 'اهزم الروبوت الصعب في السرعة', hi: 'बिजली जैसे हाथ', dhi: 'स्पीड में कठिन बॉट को हराएँ', ru: 'Молниеносные руки', dru: 'Обыграйте сложного бота в «Скорость»', pt: 'Mãos relâmpago', dpt: 'Vença o robô difícil na Corrida de Cartas' },
    { id: 'spd-daily',   icon: 'calendar', fa: 'دوی روزانه',          en: 'Daily dash',        dfa: 'دست روزانه‌ی سرعت را بردی', den: 'Win the daily Speed deal', zh: '每日冲刺', dzh: '赢下每日快手接龙牌局', de: 'Tagessprint', dde: 'Gewinne das Tagesspiel in Speed', es: 'Sprint del día', des: 'Gana el reparto diario de Speed', pl: 'Sprint dnia', dpl: 'Wygraj rozdanie dnia w Szybkości', fr: 'Sprint du jour', dfr: 'Gagne la donne du jour au Speed', ar: 'عدوة اليوم', dar: 'افز بتوزيعة اليوم في السرعة', hi: 'आज की दौड़', dhi: 'स्पीड का आज का बँटवारा जीतें', ru: 'Рывок дня', dru: 'Выиграйте раздачу дня в «Скорость»', pt: 'Arrancada diária', dpt: 'Vença a Corrida de Cartas diária' },
    { id: 'pc-win',      icon: 'medal',    fa: 'توپ به جیب',          en: 'In the pocket',     dfa: 'در بارون توپ یک تخته را با دست‌کم یک ستاره تمام کردی', den: 'Finish a Ball Rain board with at least one star', zh: '球入袋中', dzh: '在钢珠雨中以至少一颗星完成一板', de: 'Eingelocht', dde: 'Schaff ein Kugelflut-Brett mit mindestens einem Stern', es: 'Al bolsillo', des: 'Termina un tablero de Cascada de bolas con al menos una estrella', pl: 'Do kieszeni', dpl: 'Ukończ planszę w Ulewie kulek z co najmniej jedną gwiazdką', fr: 'Dans la poche', dfr: 'Termine un plateau d’Averse de billes avec au moins une étoile', ar: 'في الجيب', dar: 'أنهِ لوحًا في وابل الكرات بنجمة واحدة على الأقل', hi: 'जेब में', dhi: 'गेंदों की झड़ी का एक बोर्ड कम से कम एक तारे के साथ पूरा करें', ru: 'В лузе', dru: 'Пройдите поле «Шарикового дождя» хотя бы на одну звезду', pt: 'Na caçapa', dpt: 'Termine um tabuleiro de Cascata de Bolas com pelo menos uma estrela' },
    { id: 'pc-three',    icon: 'star',     fa: 'دست برنجی',           en: 'Brass touch',       dfa: 'در بارون توپ یک تخته را با سه ستاره تمام کردی', den: 'Finish a Ball Rain board with three stars', zh: '黄铜手感', dzh: '在钢珠雨中以三颗星完成一板', de: 'Messinghand', dde: 'Schaff ein Kugelflut-Brett mit drei Sternen', es: 'Toque de latón', des: 'Termina un tablero de Cascada de bolas con tres estrellas', pl: 'Mosiężna ręka', dpl: 'Ukończ planszę w Ulewie kulek z trzema gwiazdkami', fr: 'Main de laiton', dfr: 'Termine un plateau d’Averse de billes avec trois étoiles', ar: 'لمسة نحاسية', dar: 'أنهِ لوحًا في وابل الكرات بثلاث نجوم', hi: 'पीतल का हाथ', dhi: 'गेंदों की झड़ी का एक बोर्ड तीन तारों के साथ पूरा करें', ru: 'Латунное касание', dru: 'Пройдите поле «Шарикового дождя» на три звезды', pt: 'Toque de latão', dpt: 'Termine um tabuleiro de Cascata de Bolas com três estrelas' },
    { id: 'pc-tulip',    icon: 'sparkle',  fa: 'لاله‌ی پربار',        en: 'Full bloom',        dfa: 'در بارون توپ دو توپ را در یک بار باز شدن لاله انداختی', den: 'Land two balls in the tulip while it is open once in Ball Rain', zh: '盛放', dzh: '在钢珠雨中郁金香一次张开时打进两个球', de: 'Volle Blüte', dde: 'Triff in Kugelflut zwei Kugeln in die Tulpe, während sie einmal offen ist', es: 'En plena flor', des: 'Mete dos bolas en el tulipán mientras está abierto una vez en Cascada de bolas', pl: 'Pełny rozkwit', dpl: 'Traf dwiema kulkami do tulipana podczas jednego otwarcia w Ulewie kulek', fr: 'Pleine floraison', dfr: 'Mets deux billes dans la tulipe pendant une seule ouverture dans Averse de billes', ar: 'تفتّح كامل', dar: 'أدخل كرتين في زهرة التوليب خلال فتحة واحدة في وابل الكرات', hi: 'पूरा खिला', dhi: 'गेंदों की झड़ी में ट्यूलिप के एक बार खुलने पर दो गेंदें डालें', ru: 'Полный расцвет', dru: 'Забросьте два шарика в тюльпан, пока он открыт, в «Шариковом дожде»', pt: 'Flor aberta', dpt: 'Acerte duas bolas na tulipa durante uma abertura em Cascata de Bolas' },
    { id: 'pc-daily',    icon: 'calendar', fa: 'بارون روزانه',        en: 'Daily downpour',    dfa: 'تخته‌ی روزانه‌ی بارون توپ را با دست‌کم یک ستاره تمام کردی', den: 'Finish the daily Ball Rain board with at least one star', zh: '今日钢珠雨', dzh: '以至少一颗星完成每日钢珠雨', de: 'Tagesguss', dde: 'Schaff das Kugelflut-Tagesbrett mit mindestens einem Stern', es: 'Lluvia del día', des: 'Termina el tablero del día de Cascada de bolas con al menos una estrella', pl: 'Ulewa dnia', dpl: 'Ukończ planszę dnia w Ulewie kulek z co najmniej jedną gwiazdką', fr: 'Averse du jour', dfr: 'Termine le plateau du jour d’Averse de billes avec au moins une étoile', ar: 'وابل اليوم', dar: 'أنهِ لوح اليوم في وابل الكرات بنجمة واحدة على الأقل', hi: 'आज की झड़ी', dhi: 'गेंदों की झड़ी का आज का बोर्ड कम से कम एक तारे के साथ पूरा करें', ru: 'Ливень дня', dru: 'Пройдите поле дня «Шарикового дождя» хотя бы на одну звезду', pt: 'Aguaceiro diário', dpt: 'Termine o tabuleiro diário de Cascata de Bolas com pelo menos uma estrela' },
    { id: 'pn-tune',     icon: 'music',    fa: 'اولین آهنگ',          en: 'First tune',        dfa: 'در پیانو یک آهنگ تمرینی را تا آخر زدی', den: 'Play a practice tune to the end in Piano', zh: '第一首曲子', dzh: '在钢琴中把一首练习曲弹到最后', de: 'Erste Melodie', dde: 'Spiele im Klavier ein Übungsstück bis zum Ende', es: 'Primera melodía', des: 'Toca una melodía de práctica hasta el final en Piano', pl: 'Pierwsza melodia', dpl: 'Zagraj ćwiczebną melodię do końca w Pianinie', fr: 'Premier air', dfr: 'Joue un air d’entraînement jusqu’au bout dans Piano', ar: 'أول لحن', dar: 'اعزف لحن تدريب حتى نهايته في البيانو', hi: 'पहली धुन', dhi: 'पियानो में अभ्यास की एक धुन अंत तक बजाएँ', ru: 'Первая мелодия', dru: 'Сыграйте учебную мелодию до конца в «Пианино»', pt: 'Primeira música', dpt: 'Toque uma música de prática até o fim no Piano' },
    { id: 'pn-all',      icon: 'crown',    fa: 'دفتر آهنگ کامل',      en: 'Whole songbook',    dfa: 'در پیانو همه‌ی آهنگ‌های تمرینی را زدی', den: 'Play every practice tune in Piano', zh: '全部曲目', dzh: '在钢琴中弹完所有练习曲', de: 'Ganzes Liederbuch', dde: 'Spiele im Klavier jedes Übungsstück', es: 'Cancionero completo', des: 'Toca todas las melodías de práctica en Piano', pl: 'Cały śpiewnik', dpl: 'Zagraj każdą ćwiczebną melodię w Pianinie', fr: 'Recueil complet', dfr: 'Joue tous les airs d’entraînement dans Piano', ar: 'كتاب الألحان كاملًا', dar: 'اعزف كل ألحان التدريب في البيانو', hi: 'पूरी गीत-पुस्तिका', dhi: 'पियानो में अभ्यास की हर धुन बजाएँ', ru: 'Весь песенник', dru: 'Сыграйте все учебные мелодии в «Пианино»', pt: 'Repertório completo', dpt: 'Toque todas as músicas de prática no Piano' },
    { id: 'hu-win',      icon: 'palette',  fa: 'طیف کامل', en: 'Full spectrum', dfa: 'یک مسابقه‌ی رنگارنگ را بردی', den: 'Win a match of Hues', zh: '全光谱', dzh: '赢下一场彩色牌比赛', de: 'Volles Spektrum', dde: 'Gewinne ein Match Farbenspiel', es: 'Espectro completo', des: 'Gana una partida de Matices', pl: 'Pełne spektrum', dpl: 'Wygraj mecz w Barwy', fr: 'Spectre complet', dfr: 'Gagne une partie de Nuances', ar: 'الطيف الكامل', dar: 'فُز بمباراة في ألوان', hi: 'पूरा स्पेक्ट्रम', dhi: 'रंगारंग का एक मैच जीतें', ru: 'Полный спектр', dru: 'Выиграйте матч в «Оттенки»', pt: 'Espectro completo', dpt: 'Vença uma partida de Matizes' },
    { id: 'hu-hard',     icon: 'crown',    fa: 'توفان رنگ', en: 'Colour storm', dfa: 'در رنگارنگ ربات‌های سخت را شکست دادی', den: 'Win a match of Hues against the hard bots', zh: '色彩风暴', dzh: '在彩色牌中击败困难电脑', de: 'Farbsturm', dde: 'Gewinne ein Match Farbenspiel gegen die schweren Bots', es: 'Tormenta de color', des: 'Gana una partida de Matices contra los bots difíciles', pl: 'Burza barw', dpl: 'Wygraj mecz w Barwy z trudnymi botami', fr: 'Tempête de couleurs', dfr: 'Gagne une partie de Nuances contre les robots difficiles', ar: 'عاصفة الألوان', dar: 'فُز بمباراة في ألوان ضد الروبوتات الصعبة', hi: 'रंगों का तूफ़ान', dhi: 'कठिन बॉट के ख़िलाफ़ रंगारंग का मैच जीतें', ru: 'Буря красок', dru: 'Выиграйте матч в «Оттенки» у сложных ботов', pt: 'Tempestade de cores', dpt: 'Vença uma partida de Matizes contra os robôs difíceis' },
    { id: 'hu-four',     icon: 'bolt',     fa: 'چهارتای آخر', en: 'Parting gift', dfa: 'در رنگارنگ دست را با همه‌رنگِ چهارتا تمام کردی', den: 'Finish a round of Hues with a wild draw four', zh: '临别赠礼', dzh: '在彩色牌中用万能摸四出完最后一张', de: 'Abschiedsgeschenk', dde: 'Beende eine Runde Farbenspiel mit einem Joker „zieh vier“', es: 'Regalo de despedida', des: 'Termina una ronda de Matices con un comodín roba cuatro', pl: 'Prezent na pożegnanie', dpl: 'Zakończ rundę w Barwy dziką kartą „weź cztery”', fr: 'Cadeau d’adieu', dfr: 'Termine une manche de Nuances avec un joker pioche quatre', ar: 'هدية الوداع', dar: 'أنهِ جولة في ألوان بجوكر اسحب أربعًا', hi: 'विदाई का तोहफ़ा', dhi: 'रंगारंग का दौर वाइल्ड चार उठाओ से ख़त्म करें', ru: 'Прощальный подарок', dru: 'Закончите раунд в «Оттенки» дикой картой «возьми четыре»', pt: 'Presente de despedida', dpt: 'Termine uma rodada de Matizes com um coringa compre quatro' },
    { id: 'dk-win',      icon: 'trophy',   fa: 'دوراک نیستم', en: 'Not the fool', dfa: 'در دوراک یک بازی را بی آن‌که دوراک شوی تمام کردی', den: 'Finish a game of Durak without being the durak', zh: '不是傻瓜', dzh: '在杜拉克中打完一局且不当杜拉克', de: 'Kein Narr', dde: 'Beende ein Spiel Durak, ohne der Durak zu sein', es: 'No soy el tonto', des: 'Termina una partida de Durak sin ser el durak', pl: 'Nie dureń', dpl: 'Skończ grę w Dureń i nie zostań durniem', fr: 'Pas le dindon', dfr: 'Termine une partie de Durak sans être le durak', ar: 'لست الأحمق', dar: 'أنهِ لعبة دوراك دون أن تكون الدوراك', hi: 'मूर्ख नहीं', dhi: 'दुराक का खेल दुराक बने बिना ख़त्म करें', ru: 'Не дурак', dru: 'Доиграйте партию в «Дурак» и не останьтесь дураком', pt: 'Bobo não', dpt: 'Termine uma partida de Durak sem ser o durak' },
    { id: 'dk-hard',     icon: 'crown',    fa: 'کارکشته', en: 'Card shark', dfa: 'در دوراک ربات‌های سخت را بردی', den: 'Win a game of Durak against hard bots', zh: '牌桌老手', dzh: '在杜拉克中战胜困难机器人', de: 'Kartenhai', dde: 'Gewinne Durak gegen schwere Bots', es: 'Tiburón de cartas', des: 'Gana una partida de Durak contra bots difíciles', pl: 'Rekin karciany', dpl: 'Wygraj w Dureń z trudnymi botami', fr: 'Requin des cartes', dfr: 'Gagne une partie de Durak contre des robots difficiles', ar: 'قرش الورق', dar: 'افز في دوراك على منافسين صعبين', hi: 'पत्तों का उस्ताद', dhi: 'दुराक में कठिन बॉट को हराएँ', ru: 'Картёжник', dru: 'Выиграйте в «Дурак» у сложных соперников', pt: 'Tubarão das cartas', dpt: 'Vença uma partida de Durak contra robôs difíceis' },
    { id: 'dk-trans',    icon: 'bolt',     fa: 'برو بعدی', en: 'Pass it on', dfa: 'در دوراک حمله را به نفر بعد دادی', den: 'Pass the attack on in the Durak transfer game', zh: '转给下家', dzh: '在杜拉克转移玩法中把进攻转给下家', de: 'Weitergereicht', dde: 'Schieb in Durak einen Angriff weiter', es: 'Pásalo', des: 'Pasa el ataque al siguiente en Durak', pl: 'Podaj dalej', dpl: 'Przekaż atak dalej w Dureń', fr: 'Passe-le', dfr: 'Passe l’attaque au suivant au Durak', ar: 'مرّرها', dar: 'مرّر الهجوم إلى التالي في دوراك', hi: 'आगे बढ़ाओ', dhi: 'दुराक में हमला अगले खिलाड़ी को दें', ru: 'Переведи', dru: 'Переведите ход в переводном «Дураке»', pt: 'Passa adiante', dpt: 'Passe o ataque adiante no modo de transferência do Durak' },
    { id: 'kk-win',      icon: 'trophy',   fa: 'گل‌چین', en: 'Flower picker', dfa: 'در کوی‌کوی ربات را بردی', den: 'Win a game of Koi-Koi', zh: '摘花人', dzh: '赢下一局花札来来', de: 'Blumenleser', dde: 'Gewinne eine Partie Koi-Koi', es: 'Recolector de flores', des: 'Gana una partida de Koi-Koi', pl: 'Zbieracz kwiatów', dpl: 'Wygraj partię Koi-Koi', fr: 'Cueilleur de fleurs', dfr: 'Gagne une partie de Koi-Koi', ar: 'قاطف الأزهار', dar: 'افز بلعبة كوي كوي', hi: 'फूल चुनने वाला', dhi: 'कोई-कोई का एक खेल जीतें', ru: 'Собиратель цветов', dru: 'Выиграйте партию в кой-кой', pt: 'Colhedor de flores', dpt: 'Vença uma partida de Koi-Koi' },
    { id: 'kk-hard',     icon: 'crown',    fa: 'استاد هانافودا', en: 'Hanafuda master', dfa: 'در کوی‌کوی ربات سخت را بردی', den: 'Win a game of Koi-Koi against the hard bot', zh: '花札大师', dzh: '在花札来来中战胜困难电脑', de: 'Hanafuda-Meister', dde: 'Gewinne Koi-Koi gegen den schweren Bot', es: 'Maestro del hanafuda', des: 'Gana al Koi-Koi contra el bot difícil', pl: 'Mistrz hanafudy', dpl: 'Wygraj Koi-Koi z trudnym botem', fr: 'Maître du hanafuda', dfr: 'Gagne au Koi-Koi contre le robot difficile', ar: 'أستاذ الهانافودا', dar: 'افز في كوي كوي على الروبوت الصعب', hi: 'हानाफ़ुदा उस्ताद', dhi: 'कठिन बॉट से कोई-कोई जीतें', ru: 'Мастер ханафуда', dru: 'Победите сложного бота в кой-кой', pt: 'Mestre do hanafuda', dpt: 'Vença uma partida de Koi-Koi contra o robô difícil' },
    { id: 'kk-five',     icon: 'star',     fa: 'پنج روشن', en: 'All five lights', dfa: 'در کوی‌کوی هر پنج کارت روشن را بردی', den: 'Capture all five brights in Koi-Koi', zh: '五光齐聚', dzh: '在花札来来中拿齐五张光牌', de: 'Alle fünf Lichter', dde: 'Nimm in Koi-Koi alle fünf Lichter', es: 'Las cinco luces', des: 'Llévate las cinco luces en Koi-Koi', pl: 'Pięć świateł', dpl: 'Zbierz w Koi-Koi wszystkie pięć świateł', fr: 'Les cinq lumières', dfr: 'Prends les cinq lumières au Koi-Koi', ar: 'الأضواء الخمسة', dar: 'اجمع المضيئات الخمس في كوي كوي', hi: 'पाँचों चमक', dhi: 'कोई-कोई में पाँचों चमक वाले पत्ते जीतें', ru: 'Все пять светов', dru: 'Соберите в кой-кой все пять светов', pt: 'As cinco luzes', dpt: 'Capture as cinco luzes no Koi-Koi' },
    { id: 'ql-win',      icon: 'medal',    fa: 'لحاف‌دوز', en: 'Quilter', dfa: 'چهل‌تکه را با سه ستاره تمام کردی', den: 'Finish a Quilt with three stars', zh: '缝被人', dzh: '以三星完成一床百衲被', de: 'Quilterin', dde: 'Schaffe eine Flickendecke mit drei Sternen', es: 'Colchera', des: 'Termina una Colcha con tres estrellas', pl: 'Krawcowa kołder', dpl: 'Ukończ Patchwork z trzema gwiazdkami', fr: 'Courtepointier', dfr: 'Termine un Patchwork avec trois étoiles', ar: 'خائط اللحاف', dar: 'أنهِ اللحاف المرقّع بثلاث نجوم', hi: 'गुदड़ी सिलने वाला', dhi: 'गुदड़ी तीन सितारों से पूरी करें', ru: 'Швея', dru: 'Пройдите «Лоскутное одеяло» на три звезды', pt: 'Costureiro', dpt: 'Termine uma Colcha com três estrelas' },
    { id: 'ql-full',     icon: 'crown',    fa: 'لحاف تمام', en: 'Not a hole left', dfa: 'همه‌ی خانه‌های چهل‌تکه را دوختی', den: 'Fill every cell of a Quilt', zh: '一针不漏', dzh: '缝满百衲被的每一格', de: 'Kein Loch mehr', dde: 'Fülle jedes Feld einer Flickendecke', es: 'Ni un hueco', des: 'Llena todas las casillas de una Colcha', pl: 'Ani jednej dziury', dpl: 'Wypełnij każde pole Patchworku', fr: 'Pas un trou', dfr: 'Remplis toutes les cases d’un Patchwork', ar: 'بلا ثغرة', dar: 'املأ كل خانات اللحاف المرقّع', hi: 'एक भी छेद नहीं', dhi: 'गुदड़ी का हर खाना भरें', ru: 'Ни одной дыры', dru: 'Заполните все клетки «Лоскутного одеяла»', pt: 'Sem nenhum buraco', dpt: 'Preencha todas as casas de uma Colcha' },
    { id: 'ql-big',      icon: 'star',     fa: 'وصله‌ی بزرگ', en: 'Grand patch', dfa: 'در چهل‌تکه وصله‌ای با ۲۰ مثلث یا بیشتر بستی', den: 'Close a patch of 20 or more triangles in Quilt', zh: '大补丁', dzh: '在百衲被中合上 20 个以上三角形的补丁', de: 'Großer Flicken', dde: 'Schließe in Flickendecke einen Flicken aus 20 oder mehr Dreiecken', es: 'Gran retal', des: 'Cierra en Colcha un retal de 20 triángulos o más', pl: 'Wielka łata', dpl: 'Zamknij w Patchworku łatę z 20 lub więcej trójkątów', fr: 'Grande pièce', dfr: 'Ferme au Patchwork une pièce de 20 triangles ou plus', ar: 'رقعة كبرى', dar: 'أغلق في اللحاف المرقّع رقعة من 20 مثلثًا أو أكثر', hi: 'बड़ा पैबंद', dhi: 'गुदड़ी में 20 या ज़्यादा त्रिभुजों का पैबंद बंद करें', ru: 'Большой лоскут', dru: 'Закройте в «Лоскутном одеяле» лоскут из 20 и более треугольников', pt: 'Retalho gigante', dpt: 'Feche um retalho de 20 triângulos ou mais na Colcha' },
    { id: 'ql-daily',    icon: 'calendar', fa: 'لحاف روز', en: 'Quilt of the day', dfa: 'چهل‌تکه‌ی روزانه را تمام کردی', den: 'Finish the daily Quilt', zh: '今日百衲被', dzh: '完成每日百衲被', de: 'Decke des Tages', dde: 'Schaffe die Decke des Tages', es: 'Colcha del día', des: 'Termina la Colcha del día', pl: 'Kołdra dnia', dpl: 'Ukończ Patchwork dnia', fr: 'Patchwork du jour', dfr: 'Termine le Patchwork du jour', ar: 'لحاف اليوم', dar: 'أنهِ لحاف اليوم', hi: 'आज की गुदड़ी', dhi: 'रोज़ की गुदड़ी पूरी करें', ru: 'Одеяло дня', dru: 'Пройдите задание дня «Лоскутное одеяло»', pt: 'Colcha do dia', dpt: 'Termine a Colcha diária' },
    { id: 'wp-win',      icon: 'medal',    fa: 'باغبان واژه', en: 'Word gardener', dfa: 'در گل‌واژه دست‌کم سه واژه از پنج را پیدا کردی', den: 'Find at least three of five words in Word Petals', zh: '词语园丁', dzh: '在猜词花中猜中五个词里的至少三个', de: 'Wortgärtnerin', dde: 'Finde in Wortblüte mindestens drei von fünf Wörtern', es: 'Jardinero de palabras', des: 'Encuentra al menos tres de cinco palabras en Palabra en flor', pl: 'Ogrodnik słów', dpl: 'Znajdź co najmniej trzy z pięciu słów w Płatkach słów', fr: 'Jardinier des mots', dfr: 'Trouve au moins trois mots sur cinq dans Mot en fleur', ar: 'بستاني الكلمات', dar: 'اعثر على ثلاث كلمات من خمس على الأقل في زهرة الكلمات', hi: 'शब्दों का माली', dhi: 'शब्दों का फूल में पाँच में से कम से कम तीन शब्द ढूँढें', ru: 'Садовник слов', dru: 'Угадайте хотя бы три слова из пяти в «Лепестках слов»', pt: 'Jardineiro de palavras', dpt: 'Ache pelo menos três de cinco palavras em Palavra em Flor' },
    { id: 'wp-hard',     icon: 'star',     fa: 'پنج گلبرگ بس است', en: 'Five petals are enough', dfa: 'گل‌واژه را در سطح سخت بردی', den: 'Win Word Petals on hard', zh: '五瓣足矣', dzh: '在困难难度下赢得猜词花', de: 'Fünf Blätter genügen', dde: 'Gewinne Wortblüte auf schwer', es: 'Con cinco pétalos basta', des: 'Gana Palabra en flor en difícil', pl: 'Pięć płatków wystarczy', dpl: 'Wygraj Płatki słów na poziomie trudnym', fr: 'Cinq pétales suffisent', dfr: 'Gagne Mot en fleur en difficile', ar: 'خمس بتلات تكفي', dar: 'افز في زهرة الكلمات على المستوى الصعب', hi: 'पाँच पंखुड़ियाँ काफ़ी', dhi: 'शब्दों का फूल कठिन स्तर पर जीतें', ru: 'Хватит пяти лепестков', dru: 'Выиграйте «Лепестки слов» на сложном уровне', pt: 'Cinco pétalas bastam', dpt: 'Vença Palavra em Flor no difícil' },
    { id: 'wp-all',      icon: 'crown',    fa: 'دسته‌گل کامل', en: 'Full bouquet', dfa: 'در گل‌واژه هر پنج واژه را پیدا کردی', den: 'Find all five words in a game of Word Petals', zh: '满满一束', dzh: '在一局猜词花中猜中全部五个词', de: 'Voller Strauß', dde: 'Finde in einem Spiel Wortblüte alle fünf Wörter', es: 'Ramo completo', des: 'Encuentra las cinco palabras en una partida de Palabra en flor', pl: 'Pełny bukiet', dpl: 'Znajdź wszystkie pięć słów w jednej grze Płatki słów', fr: 'Bouquet complet', dfr: 'Trouve les cinq mots d’une partie de Mot en fleur', ar: 'باقة كاملة', dar: 'اعثر على الكلمات الخمس كلها في لعبة زهرة الكلمات', hi: 'पूरा गुलदस्ता', dhi: 'शब्दों का फूल के एक खेल में पाँचों शब्द ढूँढें', ru: 'Полный букет', dru: 'Угадайте все пять слов за одну игру «Лепестки слов»', pt: 'Buquê completo', dpt: 'Ache as cinco palavras numa partida de Palavra em Flor' },
    { id: 'wp-daily',    icon: 'calendar', fa: 'گل امروز', en: 'Flower of the day', dfa: 'دسته‌گل روزانه‌ی گل‌واژه را بردی', den: 'Win the daily Word Petals', zh: '今日之花', dzh: '赢得每日猜词花', de: 'Blume des Tages', dde: 'Gewinne die Wortblüte des Tages', es: 'Flor del día', des: 'Gana el ramo del día de Palabra en flor', pl: 'Kwiat dnia', dpl: 'Wygraj bukiet dnia w Płatkach słów', fr: 'Fleur du jour', dfr: 'Gagne le bouquet du jour de Mot en fleur', ar: 'زهرة اليوم', dar: 'افز بباقة اليوم في زهرة الكلمات', hi: 'आज का फूल', dhi: 'शब्दों का फूल का आज का गुलदस्ता जीतें', ru: 'Цветок дня', dru: 'Выиграйте букет дня в «Лепестках слов»', pt: 'Flor do dia', dpt: 'Vença o buquê do dia de Palavra em Flor' },
    { id: 'tt-song',     icon: 'medal',    fa: 'نخستین نغمه', en: 'First melody', dfa: 'یک آهنگ کاشی‌نوا را تا آخر بنواز', den: 'Play a Tile Tunes song to the end', zh: '第一段旋律', dzh: '在音乐方块中弹完一首曲子', de: 'Erstes Kachelstück', dde: 'Spiel ein Stück in Melodiekacheln bis zum Ende', es: 'Primera canción', des: 'Toca una canción de Baldosas musicales hasta el final', pl: 'Pierwszy kafelkowy utwór', dpl: 'Zagraj utwór w Kafelkowych melodiach do końca', fr: 'Première mélodie', dfr: 'Joue un morceau de Tuiles en musique jusqu’au bout', ar: 'أول نغمة', dar: 'اعزف لحنًا في بلاط النغم حتى النهاية', hi: 'टाइलों की पहली धुन', dhi: 'धुन की टाइलें में एक धुन पूरी बजाएँ', ru: 'Первый мотив', dru: 'Сыграйте мелодию в «Музыкальных плитках» до конца', pt: 'Primeira melodia', dpt: 'Toque uma música de Blocos Musicais até o fim' },
    { id: 'tt-clean',    icon: 'star',     fa: 'بی‌لغزش', en: 'Not one slip', dfa: 'یک آهنگ کاشی‌نوا را بدون هیچ لغزشی بنواز', den: 'Play a Tile Tunes song without a single slip', zh: '一次不失', dzh: '在音乐方块中零失误弹完一首曲子', de: 'Kein einziger Patzer', dde: 'Spiel ein Stück in Melodiekacheln ohne einen Patzer', es: 'Ni un fallo', des: 'Toca una canción de Baldosas musicales sin un solo fallo', pl: 'Ani jednej pomyłki', dpl: 'Zagraj utwór w Kafelkowych melodiach bez żadnej pomyłki', fr: 'Pas un faux pas', dfr: 'Joue un morceau de Tuiles en musique sans un seul faux pas', ar: 'بلا هفوة', dar: 'اعزف لحنًا في بلاط النغم دون أي هفوة', hi: 'एक भी चूक नहीं', dhi: 'धुन की टाइलें में बिना किसी चूक के एक धुन बजाएँ', ru: 'Ни одного промаха', dru: 'Сыграйте мелодию в «Музыкальных плитках» без единого промаха', pt: 'Nenhum deslize', dpt: 'Toque uma música de Blocos Musicais sem nenhum deslize' },
    { id: 'tt-fast',     icon: 'crown',    fa: 'تندنواز', en: 'Quick fingers', dfa: 'یک آهنگ کاشی‌نوا را با سرعت تند تمام کن', den: 'Finish a Tile Tunes song at fast speed', zh: '飞快的手指', dzh: '在音乐方块中以快速弹完一首曲子', de: 'Flinke Finger', dde: 'Schaffe ein Stück in Melodiekacheln im schnellen Tempo', es: 'Dedos veloces', des: 'Completa una canción de Baldosas musicales en velocidad rápida', pl: 'Szybkie palce', dpl: 'Ukończ utwór w Kafelkowych melodiach w szybkim tempie', fr: 'Doigts de fée', dfr: 'Termine un morceau de Tuiles en musique en vitesse rapide', ar: 'أصابع سريعة', dar: 'أنهِ لحنًا في بلاط النغم بالسرعة العالية', hi: 'तेज़ उँगलियाँ', dhi: 'धुन की टाइलें में तेज़ रफ़्तार पर एक धुन पूरी करें', ru: 'Быстрые пальцы', dru: 'Сыграйте мелодию в «Музыкальных плитках» в быстром темпе', pt: 'Dedos ligeiros', dpt: 'Conclua uma música de Blocos Musicais na velocidade rápida' },
    { id: 'tt-all',      icon: 'trophy',   fa: 'دفتر نغمه‌ها', en: 'Every tile tune', dfa: 'همه‌ی آهنگ‌های کاشی‌نوا را تمام کن', den: 'Finish every song in Tile Tunes', zh: '曲目全通', dzh: '弹完音乐方块的所有曲子', de: 'Alle Kachelstücke', dde: 'Schaffe alle Stücke in Melodiekacheln', es: 'Todas las baldosas', des: 'Completa todas las canciones de Baldosas musicales', pl: 'Wszystkie melodie', dpl: 'Ukończ wszystkie utwory w Kafelkowych melodiach', fr: 'Tous les airs', dfr: 'Termine tous les morceaux de Tuiles en musique', ar: 'كل الألحان', dar: 'أنهِ كل ألحان بلاط النغم', hi: 'सारी धुनें', dhi: 'धुन की टाइलें की सारी धुनें पूरी करें', ru: 'Все мелодии', dru: 'Сыграйте все мелодии в «Музыкальных плитках»', pt: 'Todas as melodias', dpt: 'Conclua todas as músicas de Blocos Musicais' },
    { id: 'tt-daily',    icon: 'calendar', fa: 'نغمه‌ی امروز', en: 'Today’s tune', dfa: 'آهنگ روز کاشی‌نوا را تمام کن', den: 'Finish the Tile Tunes song of the day', zh: '今日旋律', dzh: '弹完音乐方块的每日一曲', de: 'Melodie des Tages', dde: 'Schaffe das Stück des Tages in Melodiekacheln', es: 'Melodía del día', des: 'Completa la canción del día de Baldosas musicales', pl: 'Melodia dnia', dpl: 'Ukończ utwór dnia w Kafelkowych melodiach', fr: 'Air du jour', dfr: 'Termine le morceau du jour de Tuiles en musique', ar: 'نغمة اليوم', dar: 'أنهِ لحن اليوم في بلاط النغم', hi: 'आज का सुर', dhi: 'धुन की टाइलें की आज की धुन पूरी करें', ru: 'Мотив дня', dru: 'Сыграйте мелодию дня в «Музыкальных плитках»', pt: 'Melodia do dia', dpt: 'Conclua a música do dia de Blocos Musicais' },
    { id: 'pi-win',      icon: 'medal',    fa: 'کمترین امتیاز',       en: 'Lowest wins',       dfa: 'در پاس با کمترین امتیاز بردی', den: 'Win a game of Pass It', zh: '最低者胜', dzh: '赢下一局传下去', de: 'Wenigste gewinnt', dde: 'Gewinne ein Spiel Gib weiter', es: 'Gana el menor', des: 'Gana una partida de Pásala', pl: 'Najniższy wygrywa', dpl: 'Wygraj grę w Podaj dalej', fr: 'Le plus bas gagne', dfr: 'Gagne une partie de Fais passer', ar: 'الأقل يفوز', dar: 'فُز بلعبة من مرّرها', hi: 'सबसे कम जीता', dhi: 'आगे बढ़ाओ का एक खेल जीतें', ru: 'Меньше — лучше', dru: 'Выиграйте партию в «Передай»', pt: 'O menor vence', dpt: 'Vença uma partida de Passa Adiante' },
    { id: 'pi-hard',     icon: 'crown',    fa: 'خونسرد',              en: 'Cool head',         dfa: 'در پاس دست‌کم سه ربات سخت را بردی', den: 'Beat three or more hard bots at Pass It', zh: '冷静头脑', dzh: '在传下去中战胜至少三个困难机器人', de: 'Kühler Kopf', dde: 'Besiege bei Gib weiter drei oder mehr schwere Bots', es: 'Cabeza fría', des: 'Vence a tres o más bots difíciles en Pásala', pl: 'Zimna krew', dpl: 'Pokonaj co najmniej trzy trudne boty w Podaj dalej', fr: 'Sang-froid', dfr: 'Bats au moins trois bots difficiles à Fais passer', ar: 'أعصاب باردة', dar: 'اهزم ثلاثة روبوتات صعبة أو أكثر في مرّرها', hi: 'ठंडा दिमाग़', dhi: 'आगे बढ़ाओ में तीन या ज़्यादा कठिन बॉट को हराएँ', ru: 'Холодная голова', dru: 'Обыграйте трёх или больше сложных ботов в «Передай»', pt: 'Cabeça fria', dpt: 'Vença três ou mais robôs difíceis no Passa Adiante' },
    { id: 'pi-run',      icon: 'star',     fa: 'نردبان بلند',         en: 'Long ladder',       dfa: 'در پاس چهار کارت پشت سر هم جمع کردی', den: 'End a game of Pass It with a run of four cards or more', zh: '长梯子', dzh: '在传下去中以四张或更多连号结束一局', de: 'Lange Leiter', dde: 'Beende Gib weiter mit einer Reihe von vier oder mehr Karten', es: 'Escalera larga', des: 'Termina Pásala con una escalera de cuatro cartas o más', pl: 'Długa drabina', dpl: 'Zakończ Podaj dalej z ciągiem co najmniej czterech kart', fr: 'Longue échelle', dfr: 'Finis Fais passer avec une suite de quatre cartes ou plus', ar: 'سلّم طويل', dar: 'أنهِ مرّرها بسلسلة من أربع أوراق أو أكثر', hi: 'लंबी सीढ़ी', dhi: 'आगे बढ़ाओ को चार या ज़्यादा लगातार पत्तों के साथ ख़त्म करें', ru: 'Длинная лестница', dru: 'Закончите «Передай» с рядом из четырёх или больше карт', pt: 'Escada longa', dpt: 'Termine o Passa Adiante com uma sequência de quatro cartas ou mais' },
    { id: 'pi-daily',    icon: 'calendar', fa: 'هر روز یک پاس',       en: 'A pass a day',      dfa: 'پاس روزانه را تا آخر بازی کردی', den: 'Finish the daily Pass It', zh: '每日一传', dzh: '完成每日传下去', de: 'Täglich weiter', dde: 'Spiel Gib weiter des Tages zu Ende', es: 'Un pase al día', des: 'Termina la Pásala del día', pl: 'Podanie dnia', dpl: 'Dokończ codzienne Podaj dalej', fr: 'Une passe par jour', dfr: 'Termine le Fais passer du jour', ar: 'تمريرة كل يوم', dar: 'أكمل مرّرها اليومية', hi: 'रोज़ एक पास', dhi: 'रोज़ाना आगे बढ़ाओ पूरा करें', ru: 'Пас дня', dru: 'Доиграйте задание дня «Передай»', pt: 'Um passe por dia', dpt: 'Termine o Passa Adiante diário' },
    { id: 'py-win',      icon: 'medal',    fa: 'تا ریگ بیابان',       en: 'Down to the Sand',  dfa: 'یک هرم را تا کارت آخر پاک کردی', den: 'Clear a whole Pyramid', zh: '直到黄沙', dzh: '清空一整座金字塔', de: 'Bis auf den Sand', dde: 'Räume eine ganze Pyramide ab', es: 'Hasta la arena', des: 'Despeja una Pirámide entera', pl: 'Aż do piasku', dpl: 'Oczyść całą Piramidę', fr: 'Jusqu’au sable', dfr: 'Vide une Pyramide entière', ar: 'حتى الرمال', dar: 'أفرغ هرمًا كاملًا', hi: 'रेत तक', dhi: 'पूरा पिरामिड साफ़ करें', ru: 'До самого песка', dru: 'Разберите всю Пирамиду', pt: 'Até a areia', dpt: 'Limpe uma Pirâmide inteira' },
    { id: 'py-clean',    icon: 'star',     fa: 'آسمان صاف',           en: 'Clear Sky',         dfa: 'هرم را بی برگرداندن هیچ حرکتی پاک کردی', den: 'Clear a Pyramid without undoing a move', zh: '晴空', dzh: '不撤销任何一步清空金字塔', de: 'Klarer Himmel', dde: 'Räume eine Pyramide ab, ohne einen Zug zurückzunehmen', es: 'Cielo despejado', des: 'Despeja una Pirámide sin deshacer ningún movimiento', pl: 'Czyste niebo', dpl: 'Oczyść Piramidę bez cofania ruchów', fr: 'Ciel dégagé', dfr: 'Vide une Pyramide sans annuler un seul coup', ar: 'سماء صافية', dar: 'أفرغ الهرم دون التراجع عن أي نقلة', hi: 'साफ़ आसमान', dhi: 'एक भी चाल वापस लिए बिना पिरामिड साफ़ करें', ru: 'Чистое небо', dru: 'Разберите Пирамиду, не отменив ни одного хода', pt: 'Céu limpo', dpt: 'Limpe uma Pirâmide sem desfazer nenhuma jogada' },
    { id: 'py-one',      icon: 'crown',    fa: 'یک‌نفس',              en: 'One Pass',          dfa: 'هرم را بی برگرداندن دسته پاک کردی', den: 'Clear a Pyramid without turning the stock over', zh: '一轮通关', dzh: '不重新翻牌堆就清空金字塔', de: 'Ein Durchgang', dde: 'Räume eine Pyramide ab, ohne den Stapel umzudrehen', es: 'Una vuelta', des: 'Despeja una Pirámide sin dar la vuelta al mazo', pl: 'Jedno przejście', dpl: 'Oczyść Piramidę bez odwracania stosu', fr: 'Un seul passage', dfr: 'Vide une Pyramide sans retourner le talon', ar: 'دورة واحدة', dar: 'أفرغ الهرم دون قلب المخزون', hi: 'एक ही चक्कर', dhi: 'गड्डी पलटे बिना पिरामिड साफ़ करें', ru: 'За один проход', dru: 'Разберите Пирамиду, не переворачивая колоду', pt: 'Uma só volta', dpt: 'Limpe uma Pirâmide sem virar o monte' },
    { id: 'py-daily',    icon: 'calendar', fa: 'هرم هر روز',          en: 'Daily Pyramid',     dfa: 'هرم روزانه را پاک کردی', den: 'Clear the daily Pyramid', zh: '每日金字塔', dzh: '清空每日金字塔', de: 'Pyramide des Tages', dde: 'Räume die Tagespyramide ab', es: 'Pirámide del día', des: 'Despeja la Pirámide del día', pl: 'Piramida dnia', dpl: 'Oczyść codzienną Piramidę', fr: 'Pyramide quotidienne', dfr: 'Vide la Pyramide du jour', ar: 'هرم كل يوم', dar: 'أفرغ الهرم اليومي', hi: 'रोज़ का पिरामिड', dhi: 'रोज़ का पिरामिड साफ़ करें', ru: 'Пирамида дня', dru: 'Разберите Пирамиду дня', pt: 'Pirâmide do dia', dpt: 'Limpe a Pirâmide do dia' },
    { id: 'wd-win',      icon: 'medal',    fa: 'کارآگاه کلمه', en: 'Word sleuth', dfa: 'یک جدول کلمه‌یاب را کامل کن', den: 'Finish a Word Search puzzle', zh: '找词侦探', dzh: '完成一局找单词', de: 'Wortdetektiv', dde: 'Löse ein Wortsuche-Rätsel', es: 'Detective de palabras', des: 'Completa una sopa de letras', pl: 'Detektyw słów', dpl: 'Ukończ wykreślankę', fr: 'Détective des mots', dfr: 'Termine une grille de mots mêlés', ar: 'محقق الكلمات', dar: 'أكمل شبكة في البحث عن الكلمات', hi: 'शब्द जासूस', dhi: 'शब्द खोज की एक पहेली पूरी करें', ru: 'Словесный сыщик', dru: 'Решите головоломку «Поиск слов»', pt: 'Detetive de palavras', dpt: 'Complete um caça-palavras' },
    { id: 'wd-sharp',    icon: 'brain',    fa: 'چشم عقاب', en: 'Eagle eye', dfa: 'جدول ۱۲×۱۲ کلمه‌یاب را با همه‌ی جهت‌ها و بدون راهنمایی کامل کن', den: 'Finish a 12×12 Word Search with every direction on and no hints', zh: '鹰眼', dzh: '在所有方向模式下不用提示完成 12×12 找单词', de: 'Adlerauge', dde: 'Löse eine 12×12-Wortsuche mit allen Richtungen ohne Tipp', es: 'Ojo de águila', des: 'Completa una sopa de 12×12 en todas las direcciones sin pistas', pl: 'Sokole oko', dpl: 'Ukończ wykreślankę 12×12 we wszystkich kierunkach bez podpowiedzi', fr: 'Œil de lynx', dfr: 'Termine des mots mêlés 12×12 dans tous les sens sans indice', ar: 'عين الصقر', dar: 'أكمل شبكة 12×12 بكل الاتجاهات دون تلميح', hi: 'बाज़ की नज़र', dhi: 'हर दिशा वाली 12×12 शब्द खोज बिना संकेत पूरी करें', ru: 'Орлиный глаз', dru: 'Решите «Поиск слов» 12×12 во всех направлениях без подсказок', pt: 'Olho de águia', dpt: 'Complete um caça-palavras 12×12 em todas as direções sem dicas' },
    { id: 'wd-daily',    icon: 'calendar', fa: 'جوینده‌ی هر روز', en: 'Daily seeker', dfa: 'کلمه‌یاب روزانه را کامل کن', den: 'Finish the daily Word Search', zh: '每日寻词', dzh: '完成每日找单词', de: 'Täglicher Sucher', dde: 'Löse die Wortsuche des Tages', es: 'Buscador diario', des: 'Completa la sopa de letras del día', pl: 'Codzienny poszukiwacz', dpl: 'Ukończ wykreślankę dnia', fr: 'Chercheur du jour', dfr: 'Termine les mots mêlés du jour', ar: 'باحث كل يوم', dar: 'أكمل كلمات اليوم', hi: 'रोज़ का खोजी', dhi: 'आज की शब्द खोज पूरी करें', ru: 'Ежедневный искатель', dru: 'Решите «Поиск слов» дня', pt: 'Caçador diário', dpt: 'Complete o caça-palavras do dia' },
    { id: 'ap-win',      icon: 'trophy',   fa: 'زنبوردار', en: 'Beekeeper', dfa: 'در زنبورستان ملکه‌ی ربات را محاصره کردی', den: 'Surround the bot’s queen in Apiary', zh: '养蜂人', dzh: '在蜂场中围住电脑的蜂后', de: 'Imker', dde: 'Umzingle in Bienenstand die Königin des Bots', es: 'Apicultor', des: 'Rodea a la reina del bot en Colmenar', pl: 'Pszczelarz', dpl: 'Otocz królową bota w Pasiece', fr: 'Apiculteur', dfr: 'Entoure la reine du robot au Rucher', ar: 'النحّال', dar: 'حاصر ملكة الروبوت في المنحل', hi: 'मधुमक्खी पालक', dhi: 'मधुवाटिका में बॉट की रानी को घेरें', ru: 'Пчеловод', dru: 'Окружите матку бота в «Пасеке»', pt: 'Apicultor', dpt: 'Cerque a rainha do robô no Apiário' },
    { id: 'ap-hard',     icon: 'crown',    fa: 'ژله‌ی شاهی', en: 'Royal jelly', dfa: 'در زنبورستان ربات سخت را بردی', den: 'Beat the hard bot in Apiary', zh: '蜂王浆', dzh: '在蜂场中战胜困难电脑', de: 'Gelée royale', dde: 'Besiege in Bienenstand den schweren Bot', es: 'Jalea real', des: 'Gana al bot difícil en Colmenar', pl: 'Mleczko pszczele', dpl: 'Pokonaj trudnego bota w Pasiece', fr: 'Gelée royale', dfr: 'Bats le robot difficile au Rucher', ar: 'غذاء الملكات', dar: 'اهزم الروبوت الصعب في المنحل', hi: 'रॉयल जेली', dhi: 'मधुवाटिका में कठिन बॉट को हराएँ', ru: 'Маточное молочко', dru: 'Победите сложного бота в «Пасеке»', pt: 'Geleia real', dpt: 'Vença o robô difícil no Apiário' },
    { id: 'ap-beetle',   icon: 'shield',   fa: 'تاج سوسک', en: 'Beetle crown', dfa: 'در زنبورستان با سوسکی روی ملکه‌ی ربات ببر', den: 'Win in Apiary with your beetle on top of the bot’s queen', zh: '甲虫王冠', dzh: '在蜂场中让你的甲虫压在电脑蜂后上时获胜', de: 'Käferkrone', dde: 'Gewinne in Bienenstand mit deinem Käfer auf der Königin des Bots', es: 'Corona de escarabajo', des: 'Gana en Colmenar con tu escarabajo sobre la reina del bot', pl: 'Korona żuka', dpl: 'Wygraj w Pasiece z żukiem na królowej bota', fr: 'Couronne du scarabée', dfr: 'Gagne au Rucher avec ton scarabée sur la reine du robot', ar: 'تاج الخنفساء', dar: 'افز في المنحل وخنفساؤك فوق ملكة الروبوت', hi: 'भृंग का ताज', dhi: 'मधुवाटिका में अपना भृंग बॉट की रानी पर रखकर जीतें', ru: 'Жучья корона', dru: 'Победите в «Пасеке», когда ваш жук сидит на матке бота', pt: 'Coroa de besouro', dpt: 'Vença no Apiário com seu besouro em cima da rainha do robô' },
    { id: 'hs-win',      icon: 'trophy',   fa: 'فاتح تپه‌ها', en: 'Hill conqueror', dfa: 'در تپه‌ماهور ربات را بردی', den: 'Beat the bot in Hillside', zh: '征服山丘', dzh: '在丘陵中战胜电脑', de: 'Hügelbezwinger', dde: 'Besiege in Hügelland den Bot', es: 'Conquistador de colinas', des: 'Gana al bot en Lomas', pl: 'Zdobywca wzgórz', dpl: 'Pokonaj bota w Pagórkach', fr: 'Conquérant des collines', dfr: 'Bats le robot dans Coteaux', ar: 'فاتح التلال', dar: 'اهزم الروبوت في التلال', hi: 'पहाड़ियों का विजेता', dhi: 'पहाड़ी में बॉट को हराएँ', ru: 'Покоритель холмов', dru: 'Победите бота в «Холмогорье»', pt: 'Conquistador da colina', dpt: 'Vença o robô em Encosta' },
    { id: 'hs-hard',     icon: 'crown',    fa: 'سردار کوهستان', en: 'Mountain warlord', dfa: 'در تپه‌ماهور ربات سخت را بردی', den: 'Beat the hard bot in Hillside', zh: '山地统帅', dzh: '在丘陵中战胜困难电脑', de: 'Bergfürst', dde: 'Besiege in Hügelland den schweren Bot', es: 'Señor de la montaña', des: 'Gana al bot difícil en Lomas', pl: 'Władca gór', dpl: 'Pokonaj trudnego bota w Pagórkach', fr: 'Seigneur des montagnes', dfr: 'Bats le robot difficile dans Coteaux', ar: 'سيد الجبال', dar: 'اهزم الروبوت الصعب في التلال', hi: 'पर्वतों का सरदार', dhi: 'पहाड़ी में कठिन बॉट को हराएँ', ru: 'Горный вождь', dru: 'Победите сложного бота в «Холмогорье»', pt: 'Senhor da montanha', dpt: 'Vença o robô difícil em Encosta' },
    { id: 'hs-flag',     icon: 'flag',     fa: 'پرچم بر تپه', en: 'Flag on the hill', dfa: 'در تپه‌ماهور سردارت را به پرچم تپه‌ی ربات رساندی', den: 'Win in Hillside by bringing your chief onto the bot’s flag hilltop', zh: '插旗山顶', dzh: '在丘陵中让首领抵达电脑插旗的山顶而获胜', de: 'Fahne auf dem Hügel', dde: 'Gewinne in Hügelland, indem dein Häuptling den Fahnenhügel des Bots erreicht', es: 'Bandera en la colina', des: 'Gana en Lomas llevando a tu jefe a la colina con la bandera del bot', pl: 'Flaga na wzgórzu', dpl: 'Wygraj w Pagórkach, wprowadzając wodza na wzgórze z flagą bota', fr: 'Drapeau sur la colline', dfr: 'Gagne dans Coteaux en amenant ton chef sur la colline au drapeau du robot', ar: 'راية على التلّ', dar: 'فُز في التلال بإيصال زعيمك إلى تلة الروبوت ذات الراية', hi: 'पहाड़ी पर झंडा', dhi: 'पहाड़ी में अपने सरदार को बॉट की झंडे वाली पहाड़ी पर पहुँचाकर जीतें', ru: 'Флаг на холме', dru: 'Победите в «Холмогорье», приведя вождя на холм с флагом бота', pt: 'Bandeira no morro', dpt: 'Vença em Encosta levando seu chefe até o morro da bandeira do robô' },
    { id: 'wf-win',       icon: 'trophy',  fa: 'واژه‌گیر',          en: 'Word catcher',      dfa: 'در واژه‌باران از هر هشت موج گذشتی', den: 'Get through all eight waves of Word Shower', zh: '捕词手', dzh: '在单词雨中撑过全部八波', de: 'Wortfänger', dde: 'Übersteh alle acht Wellen im Wörterregen', es: 'Atrapapalabras', des: 'Supera las ocho oleadas de Lluvia de palabras', pl: 'Łowca słów', dpl: 'Przetrwaj wszystkie osiem fal w Deszczu słów', fr: 'Attrape-mots', dfr: 'Passe les huit vagues de Pluie de mots', ar: 'صائد الكلمات', dar: 'اجتز الموجات الثماني في مطر الكلمات', hi: 'शब्द पकड़ने वाला', dhi: 'शब्द वर्षा की आठों लहरें पार करें', ru: 'Ловец слов', dru: 'Пройдите все восемь волн в «Дожде слов»', pt: 'Caçador de palavras', dpt: 'Passe pelas oito ondas de Chuva de Palavras' },
    { id: 'wf-hard',      icon: 'bolt',    fa: 'از دل طوفان',       en: 'Through the storm',     dfa: 'واژه‌باران را با سرعت زیاد بردی', den: 'Win Word Shower at hard speed', zh: '穿越风暴', dzh: '在快速模式下赢得单词雨', de: 'Durch den Sturm', dde: 'Gewinne den Wörterregen im schweren Tempo', es: 'A través de la tormenta', des: 'Gana Lluvia de palabras a velocidad difícil', pl: 'Przez burzę', dpl: 'Wygraj Deszcz słów na trudnej szybkości', fr: 'Dans la tempête', dfr: 'Gagne Pluie de mots à vitesse difficile', ar: 'وسط العاصفة', dar: 'افز في مطر الكلمات بالسرعة الصعبة', hi: 'तूफ़ान के पार', dhi: 'शब्द वर्षा कठिन गति पर जीतें', ru: 'Сквозь бурю', dru: 'Победите в «Дожде слов» на сложной скорости', pt: 'Através da tempestade', dpt: 'Vença a Chuva de Palavras na velocidade difícil' },
    { id: 'wf-clean',     icon: 'sparkle', fa: 'باغ دست‌نخورده',    en: 'Unbroken garden',   dfa: 'واژه‌باران را با هر پنج گل و دقت ۹۵ درصد بردی', den: 'Win Word Shower with all five flowers and 95% accuracy', zh: '完好的花园', dzh: '保住五朵花并以 95% 准确率赢得单词雨', de: 'Unberührter Garten', dde: 'Gewinne den Wörterregen mit allen fünf Blumen und 95 % Genauigkeit', es: 'Jardín intacto', des: 'Gana Lluvia de palabras con las cinco flores y un 95 % de precisión', pl: 'Nietknięty ogród', dpl: 'Wygraj Deszcz słów z pięcioma kwiatami i celnością 95%', fr: 'Jardin intact', dfr: 'Gagne Pluie de mots avec les cinq fleurs et 95 % de précision', ar: 'حديقة سليمة', dar: 'افز في مطر الكلمات بالزهور الخمس ودقة 95٪', hi: 'अछूता बगीचा', dhi: 'पाँचों फूलों और 95% सटीकता के साथ शब्द वर्षा जीतें', ru: 'Нетронутый сад', dru: 'Победите в «Дожде слов» со всеми пятью цветами и точностью 95%', pt: 'Jardim intacto', dpt: 'Vença a Chuva de Palavras com as cinco flores e 95% de precisão' },
    { id: 'tl-win',      icon: 'trophy',  fa: 'هر دو رسیدند',      en: 'Both made it',      dfa: 'هر پنج مرحله‌ی دوقلو را تمام کردی', den: 'Finish all five stages of Twin Lanes', zh: '双双抵达', dzh: '跑完双车道的全部五段', de: 'Beide am Ziel', dde: 'Schaffe alle fünf Etappen der Zwillingsspur', es: 'Llegaron los dos', des: 'Termina las cinco etapas de Carriles gemelos', pl: 'Oba u celu', dpl: 'Ukończ wszystkie pięć etapów Bliźniaczych pasów', fr: 'Arrivées ensemble', dfr: 'Termine les cinq étapes de Voies jumelles', ar: 'وصلتا معًا', dar: 'أنهِ المراحل الخمس في المساران التوأم', hi: 'दोनों पहुँचीं', dhi: 'जुड़वाँ लेन के पाँचों चरण पूरे करें', ru: 'Обе на финише', dru: 'Пройдите все пять этапов «Двойной трассы»', pt: 'Os dois chegaram', dpt: 'Termine as cinco etapas de Pistas gêmeas' },
    { id: 'tl-clean',    icon: 'shield',  fa: 'دو شست',            en: 'Two thumbs',        dfa: 'دوقلو را بی‌آنکه جانی از دست بدهی بردی', den: 'Win Twin Lanes without losing a life', zh: '双手稳稳', dzh: '一条生命都不丢地赢得双车道', de: 'Zwei sichere Daumen', dde: 'Gewinne die Zwillingsspur, ohne ein Leben zu verlieren', es: 'Dos pulgares', des: 'Gana Carriles gemelos sin perder una vida', pl: 'Dwa pewne kciuki', dpl: 'Wygraj Bliźniacze pasy bez utraty życia', fr: 'Deux pouces sûrs', dfr: 'Gagne Voies jumelles sans perdre de vie', ar: 'إبهامان ثابتان', dar: 'افز في المساران التوأم دون أن تخسر روحًا', hi: 'दो पक्के अंगूठे', dhi: 'एक भी जान खोए बिना जुड़वाँ लेन जीतें', ru: 'Два пальца', dru: 'Победите в «Двойной трассе», не потеряв ни одной жизни', pt: 'Dois polegares', dpt: 'Vença Pistas gêmeas sem perder nenhuma vida' },
    { id: 'tl-daily',    icon: 'calendar', fa: 'دوقلوی روز',       en: 'Twins of the day',  dfa: 'دوقلوی روزانه را تا آخر راندی', den: 'Finish the daily Twin Lanes run', zh: '今日双车', dzh: '跑完每日双车道', de: 'Zwillinge des Tages', dde: 'Schaffe die Zwillingsspur des Tages', es: 'Gemelos del día', des: 'Termina los Carriles del día', pl: 'Bliźniaki dnia', dpl: 'Ukończ Bliźniaki dnia', fr: 'Jumelles du jour', dfr: 'Termine les Voies jumelles du jour', ar: 'توأم اليوم', dar: 'أنهِ توأم اليوم حتى النهاية', hi: 'आज के जुड़वाँ', dhi: 'आज की जुड़वाँ दौड़ पूरी करें', ru: 'Близнецы дня', dru: 'Пройдите двойную трассу дня', pt: 'Gêmeos do dia', dpt: 'Termine as Pistas gêmeas do dia' },
    { id: 'snt-dry',     icon: 'shield',   fa: 'پای خشک',             en: 'Dry feet',          dfa: 'در سنت ربات متوسط یا سخت را بردی، بی‌آنکه مهره‌ای در آب بیفتد', den: 'Beat the medium or hard bot at Senet without a piece falling into the water', zh: '滴水不沾', dzh: '在塞尼特中战胜中等或困难电脑，且没有棋子落水', de: 'Trockene Füße', dde: 'Besiege den mittleren oder schweren Bot in Senet, ohne dass ein Stein ins Wasser fällt', es: 'Pies secos', des: 'Vence al bot medio o difícil en Senet sin que ninguna pieza caiga al agua', pl: 'Suche stopy', dpl: 'Pokonaj bota średniego lub trudnego w Senet, nie wpadając ani razu do wody', fr: 'Pieds au sec', dfr: 'Bats le robot moyen ou difficile au Senet sans qu’aucun pion tombe à l’eau', ar: 'أقدام جافة', dar: 'اهزم الروبوت المتوسط أو الصعب في سينيت دون أن يسقط حجر في الماء', hi: 'सूखे पाँव', dhi: 'सेनेट में मध्यम या कठिन बॉट को हराएँ, बिना कोई गोटी पानी में गिरे', ru: 'Сухие ноги', dru: 'Обыграйте среднего или сложного бота в сенет, не уронив ни одной фишки в воду', pt: 'Pés secos', dpt: 'Vença o robô médio ou difícil no Senet sem nenhuma peça cair na água' },
    { id: 'go-win',      icon: 'medal',   fa: 'زمین‌گیر',          en: 'Territory',         dfa: 'یک دست گو را مقابل ربات بردی',        den: 'Win a game of go against the AI', zh: '围地', dzh: '对战电脑赢下一局围棋', de: 'Gebietsherr', dde: 'Gewinne eine Partie Go gegen den Computer', es: 'Territorio', des: 'Gana una partida de Go contra la IA', ar: 'الأرض', dar: 'فُز بلعبة غو ضد الروبوت', hi: 'इलाक़ा', dhi: 'गो में कंप्यूटर को हराएँ', ru: 'Территория', dru: 'Обыграйте бота в го', pt: 'Território', dpt: 'Vença uma partida de go contra o robô' },
    { id: 'go-hard',     icon: 'brain',   fa: 'دو چشم',            en: 'Two eyes',          dfa: 'در گو ربات سخت را شکست دادی',         den: 'Beat the hard AI at go', zh: '两只眼', dzh: '在围棋中击败困难电脑', de: 'Zwei Augen', dde: 'Schlag die schwere Go-KI', es: 'Dos ojos', des: 'Vence a la IA difícil en Go', ar: 'عينان', dar: 'اهزم الروبوت الصعب في غو', hi: 'दो आँखें', dhi: 'गो में कठिन कंप्यूटर को हराएँ', ru: 'Два глаза', dru: 'Обыграйте сложного бота в го', pt: 'Dois olhos', dpt: 'Vença o robô difícil no go' },
    { id: 'bj-win',      icon: 'trophy',  fa: 'دیلر را بردی',      en: 'Beat the dealer',   dfa: 'یک مسابقه‌ی ده‌دستی بیست‌ویک را بردی', den: 'Win a ten-hand blackjack match', zh: '赢过庄家', dzh: '赢下一场十手的二十一点比赛', de: 'Croupier geschlagen', dde: 'Gewinne eine Blackjack-Partie aus zehn Händen', es: 'Vence a la banca', des: 'Gana una partida de Blackjack de diez manos', ar: 'هزمت الموزّع', dar: 'فُز بمباراة واحد وعشرون من عشر أيادٍ', hi: 'डीलर को हराया', dhi: 'ब्लैकजैक का दस बाज़ियों वाला मुक़ाबला जीतें', ru: 'Дилер побит', dru: 'Выиграйте матч в блэкджек из десяти раздач', pt: 'Vença a banca', dpt: 'Vença uma partida de Vinte e Um de dez mãos' },
    { id: 'bj-21',       icon: 'sparkle', fa: 'بلک‌جک',           en: 'Natural',           dfa: 'با دو کارت اول بیست‌ویک آوردی',       den: 'Get a blackjack with your first two cards', zh: '天生黑杰克', dzh: '前两张牌凑成二十一点', de: 'Natural', dde: 'Hol einen Blackjack mit den ersten zwei Karten', es: 'Natural', des: 'Consigue un blackjack con tus dos primeras cartas', ar: 'طبيعي', dar: 'احصل على 21 بأول ورقتين', hi: 'नैचुरल', dhi: 'पहले दो पत्तों से ब्लैकजैक बनाएँ', ru: 'Натуральный', dru: 'Соберите блэкджек с первых двух карт', pt: 'Natural', dpt: 'Faça um blackjack com suas duas primeiras cartas' },
    { id: 'eb-win',      icon: 'trophy',  fa: 'برنده‌ی میز',      en: 'Frame won',         dfa: 'یک دست بیلیارد را مقابل ربات بردی',   den: 'Win a frame of 8-ball against the AI', zh: '赢下一局', dzh: '对战电脑赢下一局八球', de: 'Partie gewonnen', dde: 'Gewinne ein Spiel 8-Ball gegen den Computer', es: 'Partida ganada', des: 'Gana una partida de bola 8 contra la IA', ar: 'فوز بالإطار', dar: 'فُز بإطار في بلياردو الثمانية ضد الروبوت', hi: 'फ़्रेम जीता', dhi: '8-बॉल पूल में कंप्यूटर से एक फ़्रेम जीतें', ru: 'Фрейм выигран', dru: 'Выиграйте фрейм в «восьмёрку» у бота', pt: 'Partida ganha', dpt: 'Vença uma partida de Sinuca contra o robô' },
    { id: 'eb-hard',     icon: 'brain',   fa: 'استاد میز',         en: 'Table master',      dfa: 'در بیلیارد ربات سخت را شکست دادی',     den: 'Beat the hard AI at 8-ball', zh: '球台大师', dzh: '在八球中击败困难电脑', de: 'Tischmeister', dde: 'Schlag die schwere 8-Ball-KI', es: 'Maestro de la mesa', des: 'Vence a la IA difícil en bola 8', ar: 'سيد الطاولة', dar: 'اهزم الروبوت الصعب في بلياردو الثمانية', hi: 'मेज़ का उस्ताद', dhi: '8-बॉल पूल में कठिन कंप्यूटर को हराएँ', ru: 'Хозяин стола', dru: 'Обыграйте сложного бота в «восьмёрку»', pt: 'Dono da mesa', dpt: 'Vença o robô difícil na Sinuca' },
    { id: 'eb-run',      icon: 'sparkle', fa: 'پشت سر هم',         en: 'On a run',          dfa: 'در بیلیارد پنج توپ خودت را در یک نوبت انداختی', den: 'Pot five of your balls in one visit at 8-ball', zh: '连续进球', dzh: '在八球中一轮连续打进五个自己的球', de: 'Serie', dde: 'Versenke beim 8-Ball fünf eigene Kugeln in einer Aufnahme', es: 'Racha', des: 'Mete cinco de tus bolas en un mismo turno en bola 8', ar: 'في انطلاقة', dar: 'أدخل خمس كرات من كراتك في دور واحد في بلياردو الثمانية', hi: 'लगातार', dhi: '8-बॉल पूल में एक बारी में अपनी पाँच गेंदें पॉकेट में डालें', ru: 'В ударе', dru: 'Забейте пять своих шаров за один подход в «восьмёрке»', pt: 'Embalado', dpt: 'Encaçape cinco das suas bolas numa só vez na Sinuca' },
    { id: 'sn-win',      icon: 'trophy',  fa: 'فریم را بردی',      en: 'Frame winner',      dfa: 'یک فریم اسنوکر را مقابل ربات بردی',   den: 'Win a frame of snooker against the AI', zh: '赢下一局', dzh: '对战电脑赢下一局斯诺克', de: 'Frame gewonnen', dde: 'Gewinne einen Snooker-Frame gegen den Computer', es: 'Partida ganada', des: 'Gana una partida de snooker contra la IA', ar: 'فائز بالإطار', dar: 'فُز بإطار سنوكر ضد الروبوت', hi: 'फ़्रेम विजेता', dhi: 'स्नूकर में कंप्यूटर से एक फ़्रेम जीतें', ru: 'Победитель фрейма', dru: 'Выиграйте фрейм в снукер у бота', pt: 'Vencedor da partida', dpt: 'Vença uma partida de snooker contra o robô' },
    { id: 'sn-hard',     icon: 'brain',   fa: 'استاد اسنوکر',      en: 'Snooker master',    dfa: 'در اسنوکر ربات سخت را شکست دادی',     den: 'Beat the hard AI at snooker', zh: '斯诺克大师', dzh: '在斯诺克中击败困难电脑', de: 'Snookermeister', dde: 'Schlag die schwere Snooker-KI', es: 'Maestro del snooker', des: 'Vence a la IA difícil en snooker', ar: 'سيد السنوكر', dar: 'اهزم الروبوت الصعب في السنوكر', hi: 'स्नूकर उस्ताद', dhi: 'स्नूकर में कठिन कंप्यूटर को हराएँ', ru: 'Мастер снукера', dru: 'Обыграйте сложного бота в снукер', pt: 'Mestre do snooker', dpt: 'Vença o robô difícil no snooker' },
    { id: 'sn-break',    icon: 'sparkle', fa: 'بریک بیستی',        en: 'Twenty break',      dfa: 'در اسنوکر در یک نوبت بیست امتیاز یا بیشتر گرفتی', den: 'Make a break of 20 or more at snooker', zh: '单杆二十', dzh: '在斯诺克中打出 20 分以上的单杆', de: 'Zwanziger-Break', dde: 'Spiel beim Snooker ein Break von 20 oder mehr', es: 'Tacada de veinte', des: 'Haz una tacada de 20 o más en snooker', ar: 'سلسلة العشرين', dar: 'حقّق سلسلة من 20 نقطة أو أكثر في السنوكر', hi: 'बीस का ब्रेक', dhi: 'स्नूकर में 20 या ज़्यादा का ब्रेक बनाएँ', ru: 'Серия на двадцать', dru: 'Сделайте серию в 20 очков или больше в снукере', pt: 'Break de vinte', dpt: 'Faça um break de 20 ou mais no snooker' },
    { id: 'gl-win',      icon: 'flag',    fa: 'از پارکینگ بیرون',  en: 'Out of the lot',    dfa: 'یک مرحله‌ی راه‌بندان را تمام کردی',      den: 'Clear a Gridlock level', zh: '驶出停车场', dzh: '通过一关堵车', de: 'Raus aus dem Stau', dde: 'Schaff ein Stau-Level', es: 'Fuera del aparcamiento', des: 'Supera un nivel de Atasco', ar: 'خارج الموقف', dar: 'أنهِ مستوى في زحمة السير', hi: 'पार्किंग से बाहर', dhi: 'ट्रैफ़िक जाम का एक स्तर पार करें', ru: 'Выезд с парковки', dru: 'Пройдите уровень «Пробки»', pt: 'Fora do estacionamento', dpt: 'Conclua um nível de Engarrafamento' },
    { id: 'gl-deep',     icon: 'crown',   fa: 'راه دراز',         en: 'Long haul',         dfa: 'مرحله‌ی پنجاه راه‌بندان را تمام کردی',    den: 'Clear level 50 of Gridlock', zh: '长途跋涉', dzh: '通过堵车第五十关', de: 'Langstrecke', dde: 'Schaff Level 50 in Stau', es: 'Largo recorrido', des: 'Supera el nivel 50 de Atasco', ar: 'مشوار طويل', dar: 'أنهِ المستوى 50 في زحمة السير', hi: 'लंबा सफ़र', dhi: 'ट्रैफ़िक जाम का स्तर 50 पार करें', ru: 'Долгий путь', dru: 'Пройдите уровень 50 в «Пробке»', pt: 'Longa jornada', dpt: 'Conclua o nível 50 de Engarrafamento' },
    { id: 'gl-clean',    icon: 'shield',  fa: 'پارک بی‌نقص',      en: 'Perfect park',      dfa: 'مرحله‌ای با دست‌کم ده حرکت را با کمترین حرکت ممکن و بدون راهنمایی تمام کردی', den: 'Clear a level that needs ten moves or more in the fewest possible, without a hint', zh: '完美停车', dzh: '不用提示，以最少步数通过一个至少需要十步的关卡', de: 'Perfekt eingeparkt', dde: 'Schaff ein Level, das mindestens zehn Züge braucht, im Minimum und ohne Tipp', es: 'Aparcamiento perfecto', des: 'Supera un nivel de diez o más movimientos con el mínimo posible y sin pistas' , ar: 'ركن مثالي', dar: 'أنهِ مستوى يحتاج عشر حركات أو أكثر بأقل عدد ممكن ودون تلميح', hi: 'सटीक पार्किंग', dhi: 'दस या ज़्यादा चालों वाला स्तर बिना संकेत के कम से कम चालों में पार करें', ru: 'Идеальная парковка', dru: 'Пройдите уровень от десяти ходов за наименьшее их число и без подсказки', pt: 'Baliza perfeita', dpt: 'Conclua com o mínimo possível de jogadas e sem dica um nível que exija dez ou mais' },
    { id: 'bg-win',      icon: 'medal',   fa: 'نردباز',           en: 'Backgammon player', dfa: 'یک دست تخته‌نرد را از حریف بردی',     den: 'Win a backgammon game against the AI', zh: '双陆棋手', dzh: '对战电脑赢下一局双陆棋', de: 'Backgammon-Spieler', dde: 'Gewinne eine Partie Backgammon gegen den Computer', es: 'Jugador de Backgammon', des: 'Gana una partida de Backgammon contra la IA', ar: 'لاعب الطاولة', dar: 'فُز بلعبة طاولة الزهر ضد الروبوت', hi: 'बैकगैमन खिलाड़ी', dhi: 'बैकगैमन में कंप्यूटर को हराएँ', ru: 'Нардист', dru: 'Обыграйте бота в нарды', pt: 'Jogador de gamão', dpt: 'Vença uma partida de gamão contra o robô' },
    { id: 'bg-hard',     icon: 'brain',   fa: 'استاد تخته',       en: 'Board master',      dfa: 'حریف سخت تخته‌نرد را بردی',           den: 'Beat the hard backgammon AI', zh: '棋盘大师', dzh: '击败困难难度的双陆棋电脑', de: 'Brettmeister', dde: 'Schlag den schweren Backgammon-Gegner', es: 'Maestro del tablero', des: 'Vence a la IA difícil de Backgammon', ar: 'سيد الطاولة', dar: 'اهزم الروبوت الصعب في طاولة الزهر', hi: 'बोर्ड का उस्ताद', dhi: 'बैकगैमन में कठिन कंप्यूटर को हराएँ', ru: 'Хозяин доски', dru: 'Обыграйте сложного бота в нарды', pt: 'Mestre do tabuleiro', dpt: 'Vença o robô difícil de gamão' },
    { id: 'bg-gammon',   icon: 'crown',   fa: 'مارس',             en: 'Gammon',            dfa: 'تخته‌نرد را با مارس یا بک‌گمون بردی', den: 'Win a gammon or a backgammon', zh: '全胜', dzh: '以全胜或完胜赢下双陆棋', de: 'Gammon', dde: 'Gewinne ein Gammon oder Backgammon', es: 'Gammon', des: 'Gana con un gammon o un backgammon', ar: 'مارس', dar: 'فُز بمارس أو مارس مضاعف', hi: 'गैमन', dhi: 'गैमन या बैकगैमन से जीतें', ru: 'Марс', dru: 'Выиграйте с марсом или с домашним марсом', pt: 'Gamão duplo', dpt: 'Vença com um gammon ou um backgammon' },
    { id: 'mr-win',      icon: 'medal',   fa: 'دوزباز',           en: 'Morris winner',     dfa: 'یک دست دوز را از هوش مصنوعی بردی',    den: 'Win a game of morris against the AI', zh: '九子棋胜者', dzh: '在九子棋中战胜电脑', de: 'Mühlensieger', dde: 'Gewinne eine Partie Mühle gegen den Computer', es: 'Ganador del Molino', des: 'Gana una partida de Molino contra la IA', ar: 'فائز الطاحونة', dar: 'فُز بلعبة الطاحونة ضد الروبوت', hi: 'नौ गोटी विजेता', dhi: 'नौ गोटी में कंप्यूटर को हराएँ', ru: 'Победа в мельнице', dru: 'Обыграйте бота в мельницу', pt: 'Vencedor da trilha', dpt: 'Vença uma partida de trilha contra o robô' },
    { id: 'mr-hard',     icon: 'brain',   fa: 'استاد دوز',        en: 'Morris master',     dfa: 'حریف سخت دوز را شکست دادی',          den: 'Beat the hard morris AI', zh: '九子棋大师', dzh: '击败九子棋困难电脑', de: 'Mühlenmeister', dde: 'Schlag den schweren Mühle-Gegner', es: 'Maestro del Molino', des: 'Vence a la IA difícil de Molino', ar: 'سيد الطاحونة', dar: 'اهزم الروبوت الصعب في الطاحونة', hi: 'नौ गोटी उस्ताद', dhi: 'नौ गोटी में कठिन कंप्यूटर को हराएँ', ru: 'Мастер мельницы', dru: 'Обыграйте сложного бота в мельницу', pt: 'Mestre da trilha', dpt: 'Vença o robô difícil de trilha' },
    { id: 'mr-clean',    icon: 'shield',  fa: 'بی‌تلفات',          en: 'Not a scratch',     dfa: 'دوز را بدون از دست دادن حتی یک مهره بردی', den: 'Win at morris without losing a piece', zh: '全身而退', dzh: '一枚棋子都没丢就赢下九子棋', de: 'Ohne Kratzer', dde: 'Gewinne Mühle, ohne einen Stein zu verlieren', es: 'Sin un rasguño', des: 'Gana al Molino sin perder ninguna ficha', ar: 'ولا خدش', dar: 'فُز في الطاحونة دون أن تخسر قطعة', hi: 'खरोंच तक नहीं', dhi: 'एक भी गोटी गँवाए बिना नौ गोटी जीतें', ru: 'Ни царапины', dru: 'Выиграйте в мельницу, не потеряв ни одной фишки', pt: 'Sem um arranhão', dpt: 'Vença na trilha sem perder nenhuma peça' },
    { id: 'bs-win',      icon: 'flag',    fa: 'دریاسالار',        en: 'Admiral',           dfa: 'یک نبرد دریایی را بردی',              den: 'Win a battleship match', zh: '海军上将', dzh: '赢下一局海战棋', de: 'Admiral', dde: 'Gewinne eine Partie Schiffe versenken', es: 'Almirante', des: 'Gana una partida de Batalla naval', ar: 'أميرال', dar: 'فُز بمباراة معركة بحرية', hi: 'एडमिरल', dhi: 'युद्धपोत का एक मुक़ाबला जीतें', ru: 'Адмирал', dru: 'Выиграйте партию в морской бой', pt: 'Almirante', dpt: 'Vença uma partida de Batalha Naval' },
    { id: 'bs-hard',     icon: 'brain',   fa: 'ناخدای زیرک',      en: 'Sharp captain',     dfa: 'حریف سخت نبرد دریایی را شکست دادی',   den: 'Beat the hard battleship AI', zh: '精明舰长', dzh: '击败困难海战棋电脑', de: 'Scharfer Kapitän', dde: 'Schlag den schweren Gegner bei Schiffe versenken', es: 'Capitán astuto', des: 'Vence a la IA difícil de Batalla naval', ar: 'قبطان حاذق', dar: 'اهزم الروبوت الصعب في معركة بحرية', hi: 'चतुर कप्तान', dhi: 'युद्धपोत में कठिन कंप्यूटर को हराएँ', ru: 'Зоркий капитан', dru: 'Обыграйте сложного бота в морской бой', pt: 'Capitão afiado', dpt: 'Vença o robô difícil de Batalha Naval' },
    { id: 'bs-intact',   icon: 'shield',  fa: 'ناوگان سالم',      en: 'Fleet intact',      dfa: 'بدون از دست دادن هیچ کشتی‌ای بردی',   den: 'Win without losing a ship', zh: '舰队完好', dzh: '一艘船都没损失就获胜', de: 'Flotte intakt', dde: 'Gewinne, ohne ein Schiff zu verlieren', es: 'Flota intacta', des: 'Gana sin perder ningún barco', ar: 'أسطول سليم', dar: 'فُز دون أن تخسر سفينة', hi: 'बेड़ा सलामत', dhi: 'एक भी जहाज़ गँवाए बिना जीतें', ru: 'Флот цел', dru: 'Победите, не потеряв ни одного корабля', pt: 'Frota intacta', dpt: 'Vença sem perder nenhum navio' },
    { id: 'br-win',      icon: 'link',    fa: 'پل‌ساز',           en: 'Bridge builder',    dfa: 'یک پازل پل‌ها را حل کردی',            den: 'Solve a bridges puzzle', zh: '架桥人', dzh: '解开一道数桥', de: 'Brückenbauer', dde: 'Löse ein Brücken-Rätsel', es: 'Constructor de puentes', des: 'Resuelve un puzle de Puentes', ar: 'باني الجسور', dar: 'حلّ لغز الجسور', hi: 'पुल निर्माता', dhi: 'पुल खेल की एक पहेली हल करें', ru: 'Строитель мостов', dru: 'Решите головоломку «Мосты»', pt: 'Construtor de pontes', dpt: 'Resolva um desafio de Pontes' },
    { id: 'br-large',    icon: 'grid',    fa: 'مجمع‌الجزایر',     en: 'Archipelago',       dfa: 'پازل پل‌های یازده در یازده را حل کردی', den: 'Solve an 11×11 bridges puzzle', zh: '群岛', dzh: '解开一道 11×11 数桥', de: 'Archipel', dde: 'Löse ein 11×11-Brücken-Rätsel', es: 'Archipiélago', des: 'Resuelve un puzle de Puentes de 11×11', ar: 'أرخبيل', dar: 'حلّ لغز الجسور بحجم 11×11', hi: 'द्वीपसमूह', dhi: '11×11 की पुल पहेली हल करें', ru: 'Архипелаг', dru: 'Решите «Мосты» 11×11', pt: 'Arquipélago', dpt: 'Resolva um desafio de Pontes 11×11' },
    { id: 'br-clean',    icon: 'sparkle', fa: 'یک‌نفس',           en: 'In one go',         dfa: 'پازل پل‌ها را بدون برگرداندن حل کردی', den: 'Solve a bridges puzzle without undo', zh: '一气呵成', dzh: '不撤销解开一道数桥', de: 'In einem Rutsch', dde: 'Löse ein Brücken-Rätsel ohne Rückgängig', es: 'De una vez', des: 'Resuelve un puzle de Puentes sin deshacer', ar: 'دفعة واحدة', dar: 'حلّ لغز الجسور دون تراجع', hi: 'एक ही बार में', dhi: 'बिना वापस किए पुल खेल की पहेली हल करें', ru: 'С первого раза', dru: 'Решите «Мосты» без отмены ходов', pt: 'De uma vez', dpt: 'Resolva um desafio de Pontes sem desfazer' },
    { id: 'cb-win',      icon: 'lock',    fa: 'رمزگشا',           en: 'Codebreaker',       dfa: 'یک رمز را شکستی',                    den: 'Crack a code', zh: '解码者', dzh: '破解一个密码', de: 'Codeknacker', dde: 'Knack einen Code', es: 'Descifrador', des: 'Descifra un código', ar: 'كاسر الشيفرة', dar: 'اكسر شيفرة', hi: 'कोड तोड़ने वाला', dhi: 'एक कोड तोड़ें', ru: 'Взломщик кодов', dru: 'Разгадайте код', pt: 'Decifrador', dpt: 'Descubra um código' },
    { id: 'cb-hard',     icon: 'brain',   fa: 'قفل سخت',          en: 'Hard lock',         dfa: 'رمز سخت را شکستی',                   den: 'Crack a hard code', zh: '硬锁', dzh: '破解一个困难密码', de: 'Hartes Schloss', dde: 'Knack einen schweren Code', es: 'Cerrojo duro', des: 'Descifra un código difícil', ar: 'قفل صعب', dar: 'اكسر شيفرة صعبة', hi: 'कठिन ताला', dhi: 'एक कठिन कोड तोड़ें', ru: 'Крепкий замок', dru: 'Разгадайте сложный код', pt: 'Cadeado difícil', dpt: 'Descubra um código difícil' },
    { id: 'cb-quick',    icon: 'bolt',    fa: 'چهار حدس',         en: 'Four guesses',      dfa: 'رمز معمولی یا سخت را در چهار حدس یا کمتر شکستی', den: 'Crack a normal or hard code in four guesses or fewer', zh: '四次破解', dzh: '四次以内破解普通或困难密码', de: 'Vier Versuche', dde: 'Knack einen normalen oder schweren Code in höchstens vier Versuchen', es: 'Cuatro intentos', des: 'Descifra un código normal o difícil en cuatro intentos o menos', ar: 'أربع محاولات', dar: 'اكسر شيفرة عادية أو صعبة في أربع محاولات أو أقل', hi: 'चार अनुमान', dhi: 'सामान्य या कठिन कोड चार या कम अनुमानों में तोड़ें', ru: 'Четыре попытки', dru: 'Разгадайте обычный или сложный код не более чем за четыре попытки', pt: 'Quatro palpites', dpt: 'Descubra um código normal ou difícil em quatro palpites ou menos' },
    { id: 'bo-first',    icon: 'grid',    fa: 'دیوار اول',        en: 'First wall',        dfa: 'یک مرحله‌ی آجرشکن را تمام کردی',      den: 'Clear a breakout level', zh: '第一面墙', dzh: '通关一关打砖块', de: 'Erste Mauer', dde: 'Räum ein Breakout-Level ab', es: 'Primer muro', des: 'Supera un nivel de Rompeladrillos', ar: 'الجدار الأول', dar: 'أنهِ مستوى في كاسر الطوب', hi: 'पहली दीवार', dhi: 'ईंट तोड़ का एक स्तर पार करें', ru: 'Первая стена', dru: 'Пройдите уровень «Кирпичей»', pt: 'Primeira parede', dpt: 'Conclua um nível de Quebra-Tijolos' },
    { id: 'bo-flawless', icon: 'shield',  fa: 'بی‌افت',           en: 'Not a ball lost',   dfa: 'یک مرحله را بدون از دست دادن توپ تمام کردی', den: 'Clear a level without losing a ball', zh: '一球不丢', dzh: '一个球都没丢就通关一关', de: 'Kein Ball verloren', dde: 'Räum ein Level ab, ohne einen Ball zu verlieren', es: 'Ni una bola perdida', des: 'Supera un nivel sin perder ninguna bola', ar: 'ولا كرة ضائعة', dar: 'أنهِ مستوى دون أن تخسر كرة', hi: 'एक भी गेंद नहीं गई', dhi: 'एक भी गेंद गँवाए बिना स्तर पार करें', ru: 'Ни одного мяча', dru: 'Пройдите уровень, не потеряв ни одного мяча', pt: 'Nenhuma bola perdida', dpt: 'Conclua um nível sem perder nenhuma bola' },
    { id: 'bo-all',      icon: 'trophy',  fa: 'دیوارشکن',         en: 'Wall breaker',      dfa: 'هر دوازده مرحله‌ی آجرشکن را تمام کردی', den: 'Clear all twelve breakout levels', zh: '破墙者', dzh: '通关全部十二关打砖块', de: 'Mauerbrecher', dde: 'Räum alle zwölf Breakout-Level ab', es: 'Derribamuros', des: 'Supera los doce niveles de Rompeladrillos', ar: 'هادم الجدران', dar: 'أنهِ مستويات كاسر الطوب الاثني عشر كلها', hi: 'दीवार तोड़', dhi: 'ईंट तोड़ के सभी बारह स्तर पार करें', ru: 'Разрушитель стен', dru: 'Пройдите все двенадцать уровней «Кирпичей»', pt: 'Quebra-paredes', dpt: 'Conclua os doze níveis de Quebra-Tijolos' },
    { id: 'ps-win',      icon: 'trophy',  fa: 'یازده‌باز',        en: 'Eleven up',         dfa: 'یک دست پاسور را از حریف بردی',        den: 'Win a game of pasur against the AI', zh: '凑十一', dzh: '在帕苏尔中战胜电脑', de: 'Elf gemacht', dde: 'Gewinne eine Partie Pasur gegen den Computer', es: 'Once arriba', des: 'Gana una partida de Pasur contra la IA', ar: 'أحد عشر', dar: 'فُز بلعبة باسور ضد الروبوت', hi: 'ग्यारह पार', dhi: 'पासुर में कंप्यूटर को हराएँ', ru: 'Одиннадцать', dru: 'Обыграйте бота в пасур', pt: 'Onze na mesa', dpt: 'Vença uma partida de pasur contra o robô' },
    { id: 'ps-hard',     icon: 'brain',   fa: 'استاد پاسور',      en: 'Pasur master',      dfa: 'حریف سخت پاسور را شکست دادی',         den: 'Beat the hard pasur AI', zh: '帕苏尔大师', dzh: '击败困难的帕苏尔电脑', de: 'Pasur-Meister', dde: 'Schlag den starken Pasur-Gegner', es: 'Maestro del Pasur', des: 'Vence a la IA difícil de Pasur', ar: 'سيد باسور', dar: 'اهزم الروبوت الصعب في باسور', hi: 'पासुर उस्ताद', dhi: 'पासुर में कठिन कंप्यूटर को हराएँ', ru: 'Мастер пасура', dru: 'Обыграйте сложного бота в пасур', pt: 'Mestre do pasur', dpt: 'Vença o robô difícil de pasur' },
    { id: 'ps-surs',     icon: 'sparkle', fa: 'سه سور',           en: 'Three surs',        dfa: 'در یک دست پاسور سه بار سور زدی',      den: 'Score three surs in one game of pasur', zh: '三次清台', dzh: '在一局帕苏尔中清台三次', de: 'Drei Surs', dde: 'Schaff drei Surs in einem Pasur-Spiel', es: 'Tres surs', des: 'Consigue tres surs en una partida de Pasur', ar: 'ثلاث سورات', dar: 'سجّل ثلاث سورات في لعبة باسور واحدة', hi: 'तीन सूर', dhi: 'पासुर के एक खेल में तीन सूर बनाएँ', ru: 'Три сура', dru: 'Сделайте три сура за одну партию в пасур', pt: 'Três surs', dpt: 'Marque três surs numa partida de pasur' },
    { id: 'hk-win',      icon: 'trophy',  fa: 'حکم بُردی',         en: 'Trump taken',       dfa: 'یک بازی حکم را با یارت بردی',          den: 'Win a game of hokm with your partner', zh: '霍克姆获胜', dzh: '和搭档赢下一局霍克姆', de: 'Trumpf geholt', dde: 'Gewinne eine Partie Hokm mit deinem Partner', es: 'Triunfo ganado', des: 'Gana una partida de Hokm con tu compañero', ar: 'أخذت الحكم', dar: 'فُز بلعبة حُكم مع شريكك', hi: 'तुरुप हमारी', dhi: 'अपने साथी के साथ हुक्म का एक खेल जीतें', ru: 'Козырь взят', dru: 'Выиграйте партию в хокм вместе с напарником', pt: 'Trunfo garantido', dpt: 'Vença uma partida de hokm com seu parceiro' },
    { id: 'hk-hard',     icon: 'brain',   fa: 'استاد حکم',         en: 'Hokm master',       dfa: 'حکم را در برابر حریف سخت بردی',        den: 'Win hokm against the hard AI', zh: '霍克姆大师', dzh: '战胜困难的霍克姆电脑', de: 'Hokm-Meister', dde: 'Gewinne Hokm gegen die starke KI', es: 'Maestro del Hokm', des: 'Gana al Hokm contra la IA difícil', ar: 'سيد حُكم', dar: 'فُز في حُكم ضد الروبوت الصعب', hi: 'हुक्म उस्ताद', dhi: 'कठिन कंप्यूटर के ख़िलाफ़ हुक्म जीतें', ru: 'Мастер хокма', dru: 'Выиграйте в хокм у сложного бота', pt: 'Mestre do hokm', dpt: 'Vença o hokm contra o robô difícil' },
    { id: 'hk-kot',      icon: 'flame',   fa: 'کُت',               en: 'Kot',               dfa: 'یک دست حکم را هفت به صفر بردی',         den: 'Win a hand of hokm seven to nothing', zh: '完胜', dzh: '以七比零赢下一局霍克姆', de: 'Kot', dde: 'Gewinne eine Hokm-Runde sieben zu null', es: 'Kot', des: 'Gana una mano de Hokm por siete a cero', ar: 'كُت', dar: 'فُز بيد في حُكم سبعة مقابل لا شيء', hi: 'कोट', dhi: 'हुक्म की एक बाज़ी सात-शून्य से जीतें', ru: 'Кот', dru: 'Выиграйте раздачу в хокм со счётом семь — ноль', pt: 'Kot', dpt: 'Vença uma mão de hokm por sete a zero' },
    { id: 'bd-sprint',   icon: 'bolt',    fa: 'دونده',            en: 'Sprinter',          dfa: 'چهل خط بلوک‌ریز را تمام کردی',          den: 'Finish a 40-line Block Drop sprint', zh: '竞速者', dzh: '完成一次 40 行落块竞速', de: 'Sprinter', dde: 'Schaff einen 40-Reihen-Sprint im Blocksturz', es: 'Velocista', des: 'Termina un sprint de 40 líneas en Lluvia de bloques', ar: 'العدّاء', dar: 'أنهِ سباق 40 سطرًا في الكتل المتساقطة', hi: 'फ़र्राटा', dhi: 'गिरते ब्लॉक की 40 पंक्तियों वाली दौड़ पूरी करें', ru: 'Спринтер', dru: 'Пройдите спринт на 40 линий в «Блокопаде»', pt: 'Velocista', dpt: 'Termine um sprint de 40 linhas em Chuva de Blocos' },
    { id: 'bd-tetris',   icon: 'flame',   fa: 'چهار با هم',       en: 'Four at once',      dfa: 'در بلوک‌ریز چهار خط را با هم پاک کردی',   den: 'Clear four lines at once in Block Drop', zh: '一次四行', dzh: '在落块中一次消除四行', de: 'Vier auf einmal', dde: 'Räum im Blocksturz vier Reihen auf einmal ab', es: 'Cuatro de golpe', des: 'Borra cuatro líneas a la vez en Lluvia de bloques', ar: 'أربعة دفعة واحدة', dar: 'امسح أربعة أسطر دفعة واحدة في الكتل المتساقطة', hi: 'एक साथ चार', dhi: 'गिरते ब्लॉक में एक साथ चार पंक्तियाँ साफ़ करें', ru: 'Четыре сразу', dru: 'Уберите четыре линии разом в «Блокопаде»', pt: 'Quatro de uma vez', dpt: 'Limpe quatro linhas de uma vez em Chuva de Blocos' },
    { id: 'bd-marathon', icon: 'trophy',  fa: 'ماراتن‌رو',        en: 'Marathoner',        dfa: 'ماراتن صدخطی بلوک‌ریز را تمام کردی',    den: 'Finish the 100-line Block Drop marathon', zh: '马拉松选手', dzh: '完成 100 行落块马拉松', de: 'Marathonläufer', dde: 'Schaff den 100-Reihen-Marathon im Blocksturz', es: 'Maratoniano', des: 'Termina el maratón de 100 líneas en Lluvia de bloques', ar: 'عدّاء الماراثون', dar: 'أنهِ ماراثون 100 سطر في الكتل المتساقطة', hi: 'मैराथन धावक', dhi: 'गिरते ब्लॉक की 100 पंक्तियों वाली मैराथन पूरी करें', ru: 'Марафонец', dru: 'Пройдите марафон на 100 линий в «Блокопаде»', pt: 'Maratonista', dpt: 'Termine a maratona de 100 linhas em Chuva de Blocos' },
    { id: 'mj-win',      icon: 'gem',     fa: 'جفت‌جور',          en: 'Pair finder',       dfa: 'یک دست ماهجونگ را تمام کردی',         den: 'Clear a mahjong board', zh: '配对高手', dzh: '清空一局麻将', de: 'Paarfinder', dde: 'Räum ein Mahjong-Brett ab', es: 'Buscaparejas', des: 'Despeja un tablero de Mahjong', ar: 'صائد الأزواج', dar: 'أفرغ لوحة ماهجونغ', hi: 'जोड़ी खोजी', dhi: 'माहजोंग का एक बोर्ड साफ़ करें', ru: 'Искатель пар', dru: 'Очистите поле в маджонге', pt: 'Achador de pares', dpt: 'Limpe um tabuleiro de mahjong' },
    { id: 'mj-turtle',   icon: 'crown',   fa: 'لاک‌پشت',          en: 'Turtle',            dfa: 'چیدمان لاک‌پشت را کامل خالی کردی',      den: 'Clear the turtle layout', zh: '乌龟', dzh: '清空乌龟布局', de: 'Schildkröte', dde: 'Räum die Schildkröte ab', es: 'Tortuga', des: 'Despeja la disposición de la tortuga', ar: 'السلحفاة', dar: 'أفرغ تشكيلة السلحفاة', hi: 'कछुआ', dhi: 'कछुए वाली बनावट साफ़ करें', ru: 'Черепаха', dru: 'Очистите раскладку «Черепаха»', pt: 'Tartaruga', dpt: 'Limpe o tabuleiro da tartaruga' },
    { id: 'mj-clean',    icon: 'sparkle', fa: 'بی‌کمک',           en: 'On your own',       dfa: 'بدون راهنمایی، بُر یا برگرداندن ماهجونگ را بردی', den: 'Clear mahjong without hints, shuffles or undo', zh: '全凭自己', dzh: '不用提示、洗牌或撤销清空麻将', de: 'Ganz allein', dde: 'Räum Mahjong ohne Tipp, Mischen oder Zurück ab', es: 'Por tu cuenta', des: 'Despeja el Mahjong sin pistas, mezclas ni deshacer', ar: 'بمفردك', dar: 'أفرغ ماهجونغ دون تلميحات أو خلط أو تراجع', hi: 'अपने दम पर', dhi: 'बिना संकेत, फेंटने या वापसी के माहजोंग साफ़ करें', ru: 'Своими силами', dru: 'Очистите маджонг без подсказок, перемешиваний и отмены', pt: 'Por conta própria', dpt: 'Limpe o mahjong sem dicas, embaralhadas nem desfazer' },
    { id: 'wo-win',      icon: 'forward', fa: 'راه باز',          en: 'Clear path',        dfa: 'یک مرحله‌ی راه دررو را تمام کردی',      den: 'Clear a Way Out level', zh: '畅通无阻', dzh: '通过一关出路', de: 'Freie Bahn', dde: 'Schaff ein Ausweg-Level', es: 'Camino libre', des: 'Supera un nivel de Salida', ar: 'طريق مفتوح', dar: 'أنهِ مستوى في طريق الخروج', hi: 'रास्ता साफ़', dhi: 'निकास का एक स्तर पार करें', ru: 'Путь свободен', dru: 'Пройдите уровень «Выхода»', pt: 'Caminho livre', dpt: 'Conclua um nível de Saída' },
    { id: 'wo-deep',     icon: 'crown',   fa: 'سی مرحله',         en: 'Thirty deep',       dfa: 'مرحله‌ی سی راه دررو را تمام کردی',      den: 'Clear level 30 of Way Out', zh: '深入三十关', dzh: '通过出路第三十关', de: 'Dreißig tief', dde: 'Schaff Level 30 in Ausweg', es: 'Treinta niveles', des: 'Supera el nivel 30 de Salida', ar: 'ثلاثون عمقًا', dar: 'أنهِ المستوى 30 في طريق الخروج', hi: 'तीस गहरे', dhi: 'निकास का स्तर 30 पार करें', ru: 'Тридцать вглубь', dru: 'Пройдите уровень 30 в «Выходе»', pt: 'Trinta adentro', dpt: 'Conclua o nível 30 de Saída' },
    { id: 'wo-clean',    icon: 'shield',  fa: 'فرار تمیز',        en: 'Clean getaway',     dfa: 'مرحله‌ای با بیست پیکان یا بیشتر را بدون از دست دادن جان و بدون راهنمایی تمام کردی', den: 'Clear a level of 20 or more arrows without losing a heart or using a hint', zh: '干净利落', dzh: '不丢一颗心、不用提示通过一关有二十个以上箭头的关卡', de: 'Sauber entkommen', dde: 'Schaff ein Level mit 20 oder mehr Pfeilen, ohne ein Herz zu verlieren und ohne Tipp', es: 'Fuga limpia', des: 'Supera un nivel de 20 flechas o más sin perder un corazón ni usar pistas', ar: 'هروب نظيف', dar: 'أنهِ مستوى فيه 20 سهمًا أو أكثر دون أن تخسر قلبًا أو تستخدم تلميحًا', hi: 'साफ़ निकले', dhi: '20 या ज़्यादा तीरों वाला स्तर बिना दिल गँवाए और बिना संकेत के पार करें', ru: 'Чистый побег', dru: 'Пройдите уровень от 20 стрелок, не потеряв сердце и без подсказки', pt: 'Fuga limpa', dpt: 'Conclua um nível de 20 setas ou mais sem perder coração nem usar dica' },
    { id: 'cs-mate',     icon: 'crown',   fa: 'کیش و مات',        en: 'Checkmate',         dfa: 'یک بازی شطرنج با مات تمام شد',         den: 'Finish a game of chess with checkmate', zh: '将死', dzh: '以将死结束一局国际象棋', de: 'Schachmatt', dde: 'Beende eine Partie Schach mit Matt', es: 'Jaque mate', des: 'Termina una partida de Ajedrez con jaque mate', ar: 'كش مات', dar: 'أنهِ مباراة شطرنج بكش مات', hi: 'शह और मात', dhi: 'शतरंज का खेल शह और मात से ख़त्म करें', ru: 'Мат', dru: 'Закончите партию в шахматы матом', pt: 'Xeque-mate', dpt: 'Termine uma partida de xadrez com xeque-mate' },
    { id: 'cs-bot',      icon: 'trophy',  fa: 'از ربات بردی',      en: 'Beat the machine',  dfa: 'ربات شطرنج را در سطح سخت بردی',        den: 'Beat the chess AI on hard', zh: '战胜电脑', dzh: '在困难难度下战胜国际象棋电脑', de: 'Maschine besiegt', dde: 'Besiege die Schach-KI auf Schwer', es: 'Vence a la máquina', des: 'Vence a la IA de Ajedrez en difícil', ar: 'هزمت الآلة', dar: 'اهزم روبوت الشطرنج على المستوى الصعب', hi: 'मशीन को हराया', dhi: 'शतरंज में कठिन कंप्यूटर को हराएँ', ru: 'Машина побеждена', dru: 'Обыграйте шахматного бота на сложном уровне', pt: 'Vença a máquina', dpt: 'Vença o robô de xadrez no difícil' },
    { id: 'xq-win',      icon: 'crown',   fa: 'برد شطرنج چینی',    en: 'Xiangqi victory',   dfa: 'یک بازی شطرنج چینی را بردی',           den: 'Win a game of Chinese chess', zh: '象棋首胜', dzh: '赢下一局中国象棋', de: 'Xiangqi-Sieg', dde: 'Gewinne eine Partie Chinesisches Schach', es: 'Victoria de xiangqi', des: 'Gana una partida de ajedrez chino', ar: 'نصر صيني', dar: 'فُز بلعبة الشطرنج الصيني', hi: 'चीनी शतरंज विजय', dhi: 'चीनी शतरंज का एक खेल जीतें', ru: 'Победа в сянци', dru: 'Выиграйте партию в китайские шахматы', pt: 'Vitória no xiangqi', dpt: 'Vença uma partida de Xadrez Chinês' },
    { id: 'xq-fast',     icon: 'bolt',    fa: 'دست سبک',           en: 'Quick general',     dfa: 'شطرنج چینی را زیر پنج دقیقه بردی',      den: 'Win Chinese chess in under five minutes', zh: '快棋', dzh: '五分钟内赢下一局中国象棋', de: 'Schneller Feldherr', dde: 'Gewinne Chinesisches Schach in unter fünf Minuten', es: 'General rápido', des: 'Gana al ajedrez chino en menos de cinco minutos', ar: 'جنرال سريع', dar: 'فُز بالشطرنج الصيني في أقل من خمس دقائق', hi: 'फुर्तीला सेनापति', dhi: 'चीनी शतरंज पाँच मिनट से कम में जीतें', ru: 'Быстрый генерал', dru: 'Выиграйте в китайские шахматы меньше чем за пять минут', pt: 'General ligeiro', dpt: 'Vença o Xadrez Chinês em menos de cinco minutos' },
    { id: 'xq-clean',    icon: 'sparkle', fa: 'بی برگشت',          en: 'No second thoughts', dfa: 'شطرنج چینی را بدون برگرداندن حرکت بردی', den: 'Win Chinese chess without undoing a move', zh: '不悔棋', dzh: '不撤销任何一步赢下中国象棋', de: 'Ohne Rückzieher', dde: 'Gewinne Chinesisches Schach ohne einen Zug zurückzunehmen', es: 'Sin marcha atrás', des: 'Gana al ajedrez chino sin deshacer ninguna jugada', ar: 'بلا تردد', dar: 'فُز بالشطرنج الصيني دون التراجع عن أي حركة', hi: 'कोई पछतावा नहीं', dhi: 'एक भी चाल वापस लिए बिना चीनी शतरंज जीतें', ru: 'Без сомнений', dru: 'Выиграйте в китайские шахматы, не отменив ни одного хода', pt: 'Sem arrependimentos', dpt: 'Vença o Xadrez Chinês sem desfazer nenhuma jogada' },
    { id: 'pet-hundred',  icon: 'star',    fa: 'شکارچی کوچولو',     en: 'Little hunter',     dfa: 'در بازی حیوانات خانگی صد جانور کوچک را ترکاندی', den: 'Pop 100 critters in Pet Game', zh: '小猎手', dzh: '在宠物游戏中戳破 100 只小动物', de: 'Kleiner Jäger', dde: 'Fang im Tierspiel 100 Krabbeltiere', es: 'Pequeño cazador', des: 'Atrapa 100 bichitos en el Juego para mascotas', pl: 'Mały łowca', dpl: 'Złap 100 stworków w Grze dla zwierząt', fr: 'Petit chasseur', dfr: 'Attrape 100 petites bêtes dans le Jeu pour animaux', ar: 'صيّاد صغير', dar: 'اصطد 100 مخلوق صغير في لعبة الحيوانات الأليفة', hi: 'नन्हा शिकारी', dhi: 'पालतू खेल में 100 छोटे जीव पकड़ें', ru: 'Маленький охотник', dru: 'Лопните 100 зверушек в «Питомце»', pt: 'Pequeno caçador', dpt: 'Estoure 100 bichinhos em Jogo para Pets' }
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
    spi: 'spider', pr: 'pairs', gor: 'gorillas', hop: 'hop', tnk: 'tanks', xq: 'xiangqi', pp: 'pingpong',
    air: 'airhockey', smn: 'simon', lit: 'lights', cor: 'corridor', lnk: 'linkup', sum: 'sums',
    tw: 'towerup', dom: 'dominoes', ws: 'watersort', fb: 'football', wg: 'wrigglers', tri: 'trio',
    fr: 'fourrow', pk: 'peak', tr: 'territories', pw: 'pipes', db: 'doubles', sk: 'storekeeper',
    sr: 'starraid', cx: 'crossing', cm: 'carrom', nd: 'numberdrop', ci: 'circuit',
    hr: 'hillrider', fl: 'flood', mo: 'motorush', mu: 'muncher', ft: 'fitten', fd: 'fivedice', hx: 'hex', ln: 'lander', gs: 'goose', dl: 'dicelands', cn: 'corners', fo: 'fourfold', snt: 'senet', pet: 'petgame', hc: 'honeycomb', nj: 'nainjaune', hm: 'hamlet', po: 'pushout', sg: 'shogi', pf: 'pegfall', ld: 'liarsdice', cw: 'claw', mz: 'maze', spd: 'speed', pc: 'pachinko', pn: 'piano', hu: 'hues', wf: 'wordfall', dk: 'durak', ap: 'apiary', hs: 'hillside', kk: 'koikoi', ql: 'quilt', wp: 'petals', tl: 'twinlanes', tt: 'tiletunes', pi: 'passit', py: 'pyramid', wd: 'wordsearch',
  };
  // Darts kept Dots' prefix for this one award when #464 renamed the others
  var ACH_GAME_ID = { 'dt-180': 'darts' };
  function achGame(id) {
    if (Object.prototype.hasOwnProperty.call(ACH_GAME_ID, id)) return ACH_GAME_ID[id];
    var p = String(id).split('-')[0];
    return Object.prototype.hasOwnProperty.call(ACH_GAME, p) ? ACH_GAME[p] : null;
  }

  var achApi = {
    all: ACH,
    game: achGame,
    def: function (id) { for (var i = 0; i < ACH.length; i++) if (ACH[i].id === id) return ACH[i]; return null; },
    has: function (id) { return !!state.achievements[id]; },
    count: function () { return Object.keys(state.achievements).length; },
    unlock: function (id) {
      if (state.achievements[id]) return false;
      var d = achApi.def(id);
      if (!d) return false;
      mutate('achievements', function (a) { a[id] = Date.now(); return a; });
      // Awards come at the end of a game, often several at once next to the result
      // window, so they stay long enough to read (#234)
      Chogan.ui.toast({
        icon: d.icon,
        title: Chogan.achText(d).title,
        sub: Chogan.achText(d).sub,
        ms: 7000
      });
      audioApi.sfx('coin');
      Chogan.haptic('success');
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
      if (at >= 0) p.splice(at, 1); else p.push(id);
      state.settings.pinned = p;
      appStore.set('settings', state.settings);
      return at < 0;
    }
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
      g.fillText(rtl ? 'چوگان' : 'Chogan', xs, 150);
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
    // a gear holding only the speed, for card games with no other options (#409, #425)
    function speedGear() {
      var g = el('button', { class: 'ch-iconbtn', type: 'button', 'aria-label': Chogan.t('settings'), title: Chogan.t('settings') }, [Chogan.icon('gear', 20)]);
      g.addEventListener('click', function () {
        Chogan.ui.modal({ title: Chogan.t('settings'), body: [el('div', { class: 'ch-list' }, [speedRow()])], actions: [{ label: Chogan.t('done'), kind: 'primary' }] });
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
      return el('button', { class: 'ch-pcard' + (isRed(c) ? ' ch-pcard--red' : '') + (extra ? ' ' + extra : ''),
        type: 'button', 'aria-label': label(c) }, kids);
    }
    return { GLYPH: GLYPH, RANKS: RANKS, rankText: rankText, BACKS: BACKS, rank: rank, suit: suit, isRed: isRed, label: label, faceSvg: faceSvg,
      backSvg: backSvg, setBack: setBack, applyBack: applyBack, backPicker: backPicker, el: cardEl, back: back,
      SPEEDS: SPEEDS, speed: speed, pace: pace, setSpeed: setSpeed, speedRow: speedRow, speedGear: speedGear, paced: false };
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
    if (!top || !top.run) return false;
    top.run();
    return true;
  };

  ui.modal = function (o) {
    var reads = readingNext;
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
    scrim.appendChild(box);
    document.body.appendChild(scrim);
    backStack.push(entry);
    function watch() {
      try {
        watcher = new global.CloseWatcher();
        watcher.onclose = function () {
          // a locked dialog on top has no watcher, so the gesture lands here: do not close
          // the hidden dialog underneath, and listen again (a used watcher is dead)
          if (backStack[backStack.length - 1] !== entry) watch();
          else entry.run();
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
    if (focusable) setTimeout(function () { focusable.focus(); }, 40);
    return { close: close, box: box };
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
        $$('button', wrap).forEach(function (x) { x.setAttribute('aria-selected', 'false'); });
        b.setAttribute('aria-selected', 'true');
        Chogan.feedback('select');
        onChange(o.value);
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
    var cqDone = [];
    function cqVars() {
      var seen = [], stamp = {};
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
            if (cur !== v) el.style.setProperty(name, v);
            mine[name] = v;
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
  function firePause() { clockStop(); if (restoredElsewhere()) return; for (var i = 0; i < pauseHooks.length; i++) { try { pauseHooks[i](); } catch (e) { /* یکی خراب بود بقیه بمانند */ } } }
  function fireResume() { clockGo(); for (var i = 0; i < resumeHooks.length; i++) { try { resumeHooks[i](); } catch (e) { /* همان */ } } }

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
    else if (restoredElsewhere()) global.location.reload();
    else { if (!reading) fireResume(); if (state.settings.music && audioReady && music.moodName) audioApi.music(music.moodName); }
  });
  global.addEventListener('pagehide', firePause);
  global.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    // back from the cache after an import elsewhere: its scripts hold the old profile
    if (restoredElsewhere()) { global.location.reload(); return; }
    // pagehide stopped the play clock; not every browser sends a visible visibilitychange after a
    // restore from the cache, so start it here, or the timer would stand still for good (#1378).
    if (!document.hidden && !reading) clockGo();
    Chogan.reloadState();
    Chogan.keepAwake.refresh();
    if (Chogan.onRestore) Chogan.onRestore();
  });

  /* ==================================================== پوسته‌ی بازی */

  Chogan.game = function (cfg) {
    var store = Chogan.storage(cfg.id);
    // before anything below or in the game writes a key for it (#1248)
    var newcomer = Chogan.startNewcomer(cfg.id);
    Chogan.recent.touch(cfg.id);
    Chogan.keepAwake.hold();
    if (cfg.strings) Chogan.strings(cfg.strings);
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
      if (document.querySelector('.ch-scrim')) return;
      setTimeout(function () {
        if (!e.defaultPrevented && !document.querySelector('.ch-scrim')) backBtn.click();
      }, 0);
    });

    var bar = el('header', { class: 'ch-gamebar' }, standalone ? [title] : [backBtn, title]);
    // در نوار بازی هم هست چون ناوبری بین منو و بازی تمام‌صفحه را می‌بندد
    var fsBtn = Chogan.fullscreen.button('ch-iconbtn--plain');
    var main = el('main', { class: 'ch-gamemain' + (cfg.scroll ? ' ch-gamemain--scroll' : '') });
    var root = el('div', { class: 'ch-gameroot' }, [bar, main]);

    var stats = {};
    var saveFn = null;
    var lastFinish = null, resultBtn = null, reopenResult = null, afterBar = null;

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
        bar.appendChild(b);
        return b;
      },

      /* ---- ذخیره‌ی خودکار: بازی نیمه‌کاره هیچ‌وقت نمی‌سوزد ---- */
      autosave: function (fn) { saveFn = fn; },
      save: function () {
        if (!saveFn) return;
        var s = null;
        try { s = saveFn(); } catch (e) { s = null; }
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
        ctx.clearSave();
        if (o.won) { audioApi.sfx('win'); Chogan.haptic('win'); ui.confetti(); }
        else { audioApi.sfx('lose'); Chogan.haptic('error'); }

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
            focusPrimary: true,
            dismissable: false,
            closeButton: true,
            onClose: function (via) { if (via !== 'action') { showResultBtn(); showAfterBar(o); } }
          }));
        };
        hideResultBtn();
        return reopenResult();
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
    }
    // The bar floats, so the game area ends above it while it is up: it lay over the score,
    // next block and best of Number Drop and nothing could scroll them out (#1274)
    function afterBarRoom() {
      if (!main) return;
      main.style.paddingBottom = afterBar ? (afterBar.offsetHeight + parseFloat(getComputedStyle(afterBar).bottom) + 8) + 'px' : '';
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

  Chogan.boot = function (o) {
    o = o || {};
    // صفحه‌ی منو. صفحه‌ی بازی خودش در Chogan.game عنوان دقیق‌ترش را می‌گذارد.
    if (!Chogan.pageTitle) Chogan.pageTitle = function () { return Chogan.t('appName'); };
    Chogan.applyLang();
    Chogan.applyPattern();
    Chogan.applyColors(); // before applyTheme, which reads the palette's background for the bar
    Chogan.applyTheme();
    Chogan.applyMotion();
    Chogan.cards.applyBack();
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
            set('mismatch', { game: m.game, v: m.v });
            api.close();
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
  Chogan.cloud = gamesPlugin ? makeCloud(gamesPlugin, {
    fresh: FRESH, keys: lsKeys, get: rawGet, set: rawSet,
    reload: function () { global.location.reload(); }
  }) : null;
  if (Chogan.cloud && global.document) {
    // A phone may kill a hidden WebView without another event, so hiding is the save point
    global.document.addEventListener('visibilitychange', function () {
      if (global.document.visibilityState === 'hidden') Chogan.cloud.push();
    });
    global.addEventListener('pagehide', function () { Chogan.cloud.push(); });
    // Points earned before signing in, or on a phone that was offline, reach the board here
    Chogan.cloud.ready.then(function () { Chogan.cloud.score(Chogan.league.state().points); });
  }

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
    get: function (k) { return global.localStorage.getItem(k); },
    set: function (k, v) { global.localStorage.setItem(k, v); },
    del: function (k) { global.localStorage.removeItem(k); }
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
