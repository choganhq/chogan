/* Seasonal looks for the menu (#1407): a band along the top, an icon and a character
   beside the app name, a hat on the wordmark and a few slow particles behind the content,
   for Christmas, Yalda, Nowruz, the Chinese New Year and Diwali. The menu only: games
   never load this file. Everything is drawn here in code; nothing is fetched.

   The occasion comes from the device date, offline. Jalali dates come from the browser's
   own Persian calendar (Intl), the same source the menu uses for its Persian dates. The
   lunar and lunisolar dates cannot be computed cheaply, so they come from the tables
   below; tools/tests/season.js fails when a table is within a year of running out.

   ?season=<id> forces a look (or ?season=off none) so a look can be previewed on any day.
   The player can turn the looks off in Profile (settings.seasonal). */
(function (root) {
  'use strict';

  var IDS = ['christmas', 'yalda', 'nowruz', 'cny', 'diwali'];

  // Chinese New Year: [month, day] of the first day of the first lunar month and of the
  // Lantern Festival (day 15). Source: Hong Kong Observatory, Gregorian-Lunar Calendar
  // Conversion Tables (hko.gov.hk/en/gts/time/conversion.htm), checked 2026-12-01.
  var CNY = {
    2027: [2, 6, 2, 20], 2028: [1, 26, 2, 9], 2029: [2, 13, 2, 27], 2030: [2, 3, 2, 17],
    2031: [1, 23, 2, 6], 2032: [2, 11, 2, 25], 2033: [1, 31, 2, 14], 2034: [2, 19, 3, 5],
    2035: [2, 8, 2, 22], 2036: [1, 28, 2, 11]
  };
  // Diwali (Lakshmi Puja), the main day, as India's gazetted holiday. Source:
  // timeanddate.com/holidays/india/<year>, checked 2026-12-01 (2027 and 2028 also
  // match Wikipedia's Diwali article).
  var DIWALI = {
    2027: [10, 29], 2028: [10, 17], 2029: [11, 5], 2030: [10, 26], 2031: [11, 14],
    2032: [11, 2], 2033: [10, 22], 2034: [11, 10], 2035: [10, 30], 2036: [10, 18]
  };
  // two days either side: the five days from Dhanteras to Bhai Dooj, roughly
  var DIWALI_SPAN = 2;

  function dayNum(y, m, d) { return Date.UTC(y, m - 1, d) / 864e5; }

  // Jalali month and day of a date, or null where the browser has no Persian calendar
  var jfmt = null;
  function jalali(date) {
    try {
      if (!jfmt) jfmt = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { month: 'numeric', day: 'numeric' });
      // an engine without it silently formats Gregorian, which would move Yalda and Nowruz
      if (!jfmt.resolvedOptions || jfmt.resolvedOptions().calendar !== 'persian') return null;
      var parts = jfmt.formatToParts(date), m = 0, d = 0;
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].type === 'month') m = +parts[i].value;
        if (parts[i].type === 'day') d = +parts[i].value;
      }
      return m && d ? { m: m, d: d } : null;
    } catch (e) { return null; }
  }

  // The occasion on a date, by the device's local day. Yalda wins over Christmas.
  function at(date) {
    var y = date.getFullYear(), mo = date.getMonth() + 1, d = date.getDate(), n = dayNum(y, mo, d);
    var j = jalali(date);
    if (j && j.m === 9 && (j.d === 29 || j.d === 30)) return 'yalda';
    if (j && ((j.m === 12 && j.d >= 24) || (j.m === 1 && j.d <= 13))) return 'nowruz';
    if ((mo === 12 && d >= 10) || (mo === 1 && d <= 6)) return 'christmas';
    var c = CNY[y];
    if (c && n >= dayNum(y, c[0], c[1]) - 1 && n <= dayNum(y, c[2], c[3])) return 'cny';
    var w = DIWALI[y];
    if (w && Math.abs(n - dayNum(y, w[0], w[1])) <= DIWALI_SPAN) return 'diwali';
    return null;
  }

  // The last day both tables cover, so a test can warn before they run out
  function coveredUntil() {
    var cy = Math.max.apply(null, Object.keys(CNY).map(Number)), dy = Math.max.apply(null, Object.keys(DIWALI).map(Number));
    var c = CNY[cy], w = DIWALI[dy];
    return Math.min(dayNum(cy, c[2], c[3]), dayNum(dy, w[0], w[1]) + DIWALI_SPAN);
  }

  var api = { IDS: IDS, CNY: CNY, DIWALI: DIWALI, DIWALI_SPAN: DIWALI_SPAN, at: at, jalali: jalali, coveredUntil: coveredUntil, dayNum: dayNum };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  var global = root, doc = global && global.document;
  if (!doc) return;
  global.ChoganSeason = api;

  // ---------------------------------------------------------------- page side

  function forced() {
    var m = /[?&]season=([a-z]+)/.exec(global.location.search || '');
    if (!m) return undefined;
    return IDS.indexOf(m[1]) >= 0 ? m[1] : null;
  }
  // The look to show now, or null: the player's switch first, then a preview, then the date
  function current() {
    var C = global.Chogan;
    if (C && C.state && C.state.settings && C.state.settings.seasonal === false) return null;
    var f = forced();
    return f === undefined ? at(new Date()) : f;
  }
  api.current = current;

  function reduce() {
    var C = global.Chogan;
    if (C && C.ui && C.ui.reduceMotion) return C.ui.reduceMotion();
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function dark() {
    var t = doc.documentElement.getAttribute('data-theme');
    return t === 'dark' || (t !== 'light' && !!global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  // The body's own background would paint over a canvas at z-index -1, so while a look is
  // on the menu pattern moves to <html> and the body goes clear. The canvas then sits
  // between the page background and all content without giving #app a stacking context,
  // which would trap dialogs and popovers under the bottom bar.
  var CSS = [
    'html.ch-season { background-image: var(--pat-img); background-size: var(--pat-size); }',
    'html.ch-season body.ch-menu { background: transparent; }',
    '.ch-sz-canvas { position: fixed; top: 0; left: 0; width: 100%; height: 100%; z-index: -1; pointer-events: none; }',
    '.ch-sz-wrap { pointer-events: none; margin: calc(-1 * var(--s-2)) 0 var(--s-1); }',
    '.ch-sz-band { display: block; width: 100%; height: 36px; overflow: visible; }',
    '.ch-head h1.ch-sz-h1 { display: flex; align-items: center; gap: 6px; padding-top: .3em; }',
    '.ch-sz-word { position: relative; display: inline-block; }',
    '.ch-sz-hat { position: absolute; top: -.4em; width: .9em; height: .72em; pointer-events: none; overflow: visible; }',
    '.ch-sz-word--ltr .ch-sz-hat { left: -.24em; transform: rotate(-18deg); }',
    '.ch-sz-word--rtl .ch-sz-hat { right: -.2em; transform: scaleX(-1) rotate(-18deg); }',
    '.ch-sz-icon, .ch-sz-char { flex: none; pointer-events: none; }',
    '.ch-sz-icon { width: 30px; height: 30px; }',
    '.ch-sz-char { width: 40px; height: 44px; margin-top: -6px; margin-bottom: -6px; }',
    // On a phone the coins and the full-screen button leave the title about 130 to 190px:
    // at full size the coin pill was drawn over the character (all LTR languages).
    '@media (max-width: 389px) { html.ch-season .ch-head { gap: var(--s-2); } .ch-head h1.ch-sz-h1 { font-size: 1.5rem; gap: 3px; } .ch-sz-icon { width: 24px; height: 24px; } .ch-sz-char { width: 30px; height: 33px; } }',
    '@media (max-width: 339px) { .ch-head h1.ch-sz-h1 { font-size: 1.25rem; gap: 2px; } .ch-sz-icon { width: 18px; height: 18px; } .ch-sz-char { width: 24px; height: 27px; } }',
    '.ch-sz-flame { transform-box: fill-box; transform-origin: 50% 100%; animation: chSzFlicker 1.6s ease-in-out infinite alternate; }',
    '.ch-sz-tw { animation: chSzTwinkle 2.4s ease-in-out infinite alternate; }',
    '.ch-sz-sway { transform-box: fill-box; transform-origin: 50% 0; animation: chSzSway 4s ease-in-out infinite alternate; }',
    '@keyframes chSzFlicker { 0% { transform: scale(1, 1); } 50% { transform: scale(.92, 1.08); } 100% { transform: scale(1.04, .94); } }',
    '@keyframes chSzTwinkle { from { opacity: 1; } to { opacity: .45; } }',
    '@keyframes chSzSway { from { transform: rotate(-3deg); } to { transform: rotate(3deg); } }',
    // the core stops every animation under reduced motion; these must not even run once
    '@media (prefers-reduced-motion: reduce) { :root:not([data-motion="on"]) .ch-sz-flame, :root:not([data-motion="on"]) .ch-sz-tw, :root:not([data-motion="on"]) .ch-sz-sway { animation: none; } }',
    ':root[data-motion="off"] .ch-sz-flame, :root[data-motion="off"] .ch-sz-tw, :root[data-motion="off"] .ch-sz-sway { animation: none; }'
  ].join('\n');

  var NS = 'http://www.w3.org/2000/svg';
  function svg(w, h, inner, cls) {
    return '<svg xmlns="' + NS + '" class="' + cls + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  function grad(id, col) {
    return '<radialGradient id="' + id + '"><stop offset="0" stop-color="' + col + '" stop-opacity=".55"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></radialGradient>';
  }
  function r(n) { return Math.round(n * 10) / 10; }

  // Swags hung from the top edge, and the height of the wire at any x, so things hung
  // on it can be spaced evenly along the width (the mock bunched bulbs in threes).
  function swags(W, span, dip, top) {
    var n = Math.max(2, Math.round(W / span)), s = W / n, d = 'M0 ' + top;
    for (var i = 0; i < n; i++) d += ' Q' + r(i * s + s / 2) + ' ' + r(top + dip * 2) + ' ' + r(i * s + s) + ' ' + top;
    return { d: d, n: n, s: s, y: function (x) { var t = (x % s) / s; return top + 4 * dip * t * (1 - t); } };
  }
  function evenly(W, gap) {
    var n = Math.max(3, Math.round(W / gap)), xs = [];
    for (var i = 0; i < n; i++) xs.push((i + 0.5) * W / n);
    return xs;
  }

  var BAND = {
    christmas: function (W, dk) {
      var sw = swags(W, 96, 7, 3), out = '<path d="' + sw.d + '" fill="none" stroke="' + (dk ? '#6B5D4C' : '#7A6A58') + '" stroke-width="1.4"/>';
      var cols = ['#D64545', '#2F9E5B', '#E8B53A', '#3B7DD8'];
      if (dk) out = '<defs>' + cols.map(function (c, i) { return grad('szg' + i, c); }).join('') + '</defs>' + out;
      evenly(W, 30).forEach(function (x, i) {
        var c = cols[i % 4], y = sw.y(x) + 1;
        if (dk) out += '<circle cx="' + r(x) + '" cy="' + r(y + 7) + '" r="12" fill="url(#szg' + (i % 4) + ')"/>';
        out += '<g' + (i % 3 === 0 ? ' class="ch-sz-tw" style="animation-delay:-' + (i * 0.7 % 2.4).toFixed(1) + 's"' : '') + '>' +
          '<rect x="' + r(x - 2) + '" y="' + r(y - 1) + '" width="4" height="3.5" rx="1" fill="' + (dk ? '#A39478' : '#6E6250') + '"/>' +
          '<ellipse cx="' + r(x) + '" cy="' + r(y + 7) + '" rx="4" ry="5.8" fill="' + c + '"/>' +
          '<ellipse cx="' + r(x - 1.3) + '" cy="' + r(y + 5) + '" rx="1.1" ry="1.8" fill="#fff" opacity=".55"/></g>';
      });
      return out;
    },
    yalda: function (W, dk) {
      var sw = swags(W, 92, 6, 3), ink = dk ? '#7A6650' : '#8C7660', out = '<path d="' + sw.d + '" fill="none" stroke="' + ink + '" stroke-width="1.3"/>';
      evenly(W, 46).forEach(function (x, i) {
        var top = sw.y(x), len = 4 + (i % 2) * 5, y = top + len;
        out += '<line x1="' + r(x) + '" y1="' + r(top) + '" x2="' + r(x) + '" y2="' + r(y) + '" stroke="' + ink + '" stroke-width="1"/>';
        out += i % 2 === 0 ? pomegranate(x, y + 8, 7.5) : melon(x, y + 1, 9);
      });
      return out;
    },
    nowruz: function (W, dk) {
      // a blossoming branch along the top edge
      var n = Math.max(2, Math.round(W / 120)), s = W / n, d = 'M-4 10', out = '', bl = '', bark = dk ? '#9C7E62' : '#7E5E44';
      for (var i = 0; i < n; i++) {
        var x0 = i * s;
        d += ' C' + r(x0 + s * 0.3) + ' ' + (i % 2 ? 4 : 20) + ' ' + r(x0 + s * 0.7) + ' ' + (i % 2 ? 22 : 2) + ' ' + r(x0 + s) + ' 12';
        var tx = x0 + s * 0.5, ty = 12, ex = tx + (i % 2 ? -14 : 14), ey = 27;
        out += '<path d="M' + r(tx) + ' ' + ty + ' Q' + r((tx + ex) / 2) + ' ' + (ty + 12) + ' ' + r(ex) + ' ' + ey + '" fill="none" stroke="' + bark + '" stroke-width="1.4" stroke-linecap="round"/>';
        out += leaf(tx + (i % 2 ? 8 : -8), 16, i % 2 ? 30 : 150, dk);
        bl += blossom(ex, ey + 2, 6.6, dk) + blossom(x0 + s * 0.15, 12, 5.4, dk) + bud(x0 + s * 0.85, 9, dk) + blossom(x0 + s * 0.66, 19, 4.6, dk) + bud(ex + (i % 2 ? -7 : 7), ey - 6, dk);
      }
      return '<path d="' + d + '" fill="none" stroke="' + bark + '" stroke-width="2.2" stroke-linecap="round"/>' + out + bl;
    },
    cny: function (W, dk) {
      var out = (dk ? '<defs>' + grad('szlg', '#FF6A3D') + '</defs>' : '') + '<line x1="0" y1="2" x2="' + W + '" y2="2" stroke="' + (dk ? '#7A6650' : '#8C7660') + '" stroke-width="1.3"/>';
      evenly(W, 66).forEach(function (x, i) { out += lantern(x, 2, [6, 12, 3, 9][i % 4], i % 2 ? 0.8 : 1, i, dk); });
      return out;
    },
    diwali: function (W, dk) {
      // a marigold toran: the swag itself is made of flowers, with a strand at each joint
      var sw = swags(W, 84, 7, 2), out = '', c = ['#F39C12', '#F5C518', '#E8731A'];
      for (var i = 0; i < sw.n; i++) {
        for (var k = 0; k <= 12; k++) {
          var x = i * sw.s + sw.s * k / 12;
          out += '<circle cx="' + r(x) + '" cy="' + r(sw.y(x) + 2) + '" r="3.4" fill="' + c[(i * 13 + k) % 3] + '"/>';
        }
        var hx = i * sw.s;
        if (i > 0) {
          out += '<line x1="' + r(hx) + '" y1="4" x2="' + r(hx) + '" y2="22" stroke="' + (dk ? '#8B7356' : '#8C7660') + '" stroke-width="1"/>' +
            '<circle cx="' + r(hx) + '" cy="10" r="3.4" fill="#F5C518"/><circle cx="' + r(hx) + '" cy="16.5" r="3.4" fill="#E8731A"/><circle cx="' + r(hx) + '" cy="23" r="3.4" fill="#F39C12"/>' +
            '<path d="M' + r(hx) + ' 26 q4 5 0 11 q-4 -6 0 -11z" fill="#4E9A43"/>';
        }
      }
      return out;
    }
  };

  function pomegranate(x, y, R) {
    return '<g><circle cx="' + r(x) + '" cy="' + r(y) + '" r="' + R + '" fill="#B3263A"/>' +
      '<path d="M' + r(x - 3) + ' ' + r(y - R + 1) + ' l1 -4 l2 2.5 l2 -2.5 l1 4z" fill="#8E1C2C"/>' +
      '<ellipse cx="' + r(x - R * 0.35) + '" cy="' + r(y - R * 0.3) + '" rx="' + r(R * 0.25) + '" ry="' + r(R * 0.4) + '" fill="#fff" opacity=".28"/></g>';
  }
  function melon(x, y, R) {
    // a slice, point down: rind, white, flesh, seeds
    function arc(q) { return 'M' + r(x - q) + ' ' + r(y) + ' A' + q + ' ' + q + ' 0 0 0 ' + r(x + q) + ' ' + r(y) + 'z'; }
    return '<g transform="rotate(180 ' + r(x) + ' ' + r(y + R / 2) + ')"><path d="' + arc(R) + '" fill="#3D8B4A"/><path d="' + arc(R - 1.8) + '" fill="#F3EEDC"/><path d="' + arc(R - 3) + '" fill="#E0475B"/>' +
      '<circle cx="' + r(x - 2.5) + '" cy="' + r(y + 2.2) + '" r=".9" fill="#2A1A1A"/><circle cx="' + r(x + 2.5) + '" cy="' + r(y + 2.2) + '" r=".9" fill="#2A1A1A"/><circle cx="' + r(x) + '" cy="' + r(y + 3.8) + '" r=".9" fill="#2A1A1A"/></g>';
  }
  function blossom(x, y, R, dk) {
    var p = '', fill = dk ? '#F6CFDA' : '#F7C9D6', st = dk ? '#E9A3B7' : '#DE8FA6';
    for (var k = 0; k < 5; k++) {
      var a = k * Math.PI * 2 / 5 - Math.PI / 2;
      p += '<circle cx="' + r(x + Math.cos(a) * R * 0.55) + '" cy="' + r(y + Math.sin(a) * R * 0.55) + '" r="' + r(R * 0.5) + '" fill="' + fill + '" stroke="' + st + '" stroke-width=".6"/>';
    }
    return p + '<circle cx="' + r(x) + '" cy="' + r(y) + '" r="' + r(R * 0.22) + '" fill="#E3A41F"/>';
  }
  function bud(x, y, dk) { return '<circle cx="' + r(x) + '" cy="' + r(y) + '" r="2.4" fill="' + (dk ? '#EBA5BA' : '#E592AA') + '"/>'; }
  function leaf(x, y, ang, dk) {
    return '<path transform="rotate(' + ang + ' ' + r(x) + ' ' + r(y) + ')" d="M' + r(x) + ' ' + r(y) + ' q5 -4 10 0 q-5 4 -10 0z" fill="' + (dk ? '#86BF6B' : '#6FAA55') + '"/>';
  }
  function lantern(x, top, len, k, i, dk) {
    var y = top + len, w = 11 * k, h = 9 * k, cy = y + 3 + h;
    return '<g class="ch-sz-sway" style="animation-delay:-' + (i * 1.3 % 4).toFixed(1) + 's">' +
      '<line x1="' + r(x) + '" y1="' + top + '" x2="' + r(x) + '" y2="' + r(y) + '" stroke="' + (dk ? '#C9A24A' : '#9C7A2E') + '" stroke-width="1"/>' +
      (dk ? '<circle cx="' + r(x) + '" cy="' + r(cy) + '" r="' + r(w * 2) + '" fill="url(#szlg)"/>' : '') +
      '<rect x="' + r(x - w * 0.45) + '" y="' + r(y) + '" width="' + r(w * 0.9) + '" height="3" rx="1" fill="#E8B53A"/>' +
      '<ellipse cx="' + r(x) + '" cy="' + r(cy) + '" rx="' + r(w) + '" ry="' + r(h) + '" fill="#D7261E"/>' +
      '<ellipse cx="' + r(x) + '" cy="' + r(cy) + '" rx="' + r(w * 0.5) + '" ry="' + r(h) + '" fill="none" stroke="#A81812" stroke-width=".9"/>' +
      '<line x1="' + r(x) + '" y1="' + r(cy - h) + '" x2="' + r(x) + '" y2="' + r(cy + h) + '" stroke="#A81812" stroke-width=".9"/>' +
      '<ellipse cx="' + r(x - w * 0.45) + '" cy="' + r(cy - h * 0.25) + '" rx="' + r(w * 0.18) + '" ry="' + r(h * 0.45) + '" fill="#fff" opacity=".22"/>' +
      '<rect x="' + r(x - w * 0.45) + '" y="' + r(cy + h - 1) + '" width="' + r(w * 0.9) + '" height="3" rx="1" fill="#E8B53A"/>' +
      '<path d="M' + r(x) + ' ' + r(cy + h + 2) + ' v' + r(7 * k) + '" stroke="#E8B53A" stroke-width="2" stroke-linecap="round"/></g>';
  }

  // The occasion's object beside the name, 34 units square
  var ICON = {
    christmas: function () {
      return '<rect x="15" y="27" width="4" height="5" rx="1" fill="#8A5A3B"/>' +
        '<path d="M17 6 L27 18 H22 L29 28 H5 L12 18 H7z" fill="#2F8F55"/>' +
        '<circle cx="13" cy="22" r="1.8" fill="#D64545"/><circle cx="21" cy="25" r="1.8" fill="#E8B53A"/><circle cx="18" cy="16" r="1.6" fill="#3B7DD8"/>' +
        '<path class="ch-sz-tw" d="M17 1.5 l1.4 3 3.2 .3 -2.4 2.1 .8 3.1 -3 -1.7 -3 1.7 .8 -3.1 -2.4 -2.1 3.2 -.3z" fill="#E8B53A"/>';
    },
    yalda: function () {
      // a candle beside half a pomegranate
      var seeds = [[14, 24], [20, 24], [17, 21.4], [17, 26.6], [14.5, 21], [19.5, 27]].map(function (p) {
        return '<circle cx="' + (p[0] + 9) + '" cy="' + p[1] + '" r="1.4" fill="#C8243E"/>';
      }).join('');
      return '<rect x="3.5" y="14" width="6" height="16" rx="1.5" fill="#F1DFC0" stroke="#C9AE84" stroke-width=".8"/>' +
        '<line x1="6.5" y1="14" x2="6.5" y2="11.5" stroke="#4A3A2A" stroke-width="1"/>' +
        '<path class="ch-sz-flame" d="M6.5 3.5 C9.5 7.5 10 10 6.5 12.3 C3 10 3.5 7.5 6.5 3.5z" fill="#F5A623"/>' +
        '<path d="M22 15.6 l.8 -3.2 1.4 1.8 .8 -2.2 .8 2.2 1.4 -1.8 .8 3.2z" fill="#8E1C2C"/>' +
        '<circle cx="25" cy="24" r="8" fill="#B3263A"/><circle cx="25" cy="24" r="6" fill="#EED3C3"/>' + seeds.replace(/cx="(\d+(?:\.\d+)?)"/g, function (_, v) { return 'cx="' + (+v - 1) + '"'; });
    },
    nowruz: function () {
      // sabzeh in a bowl with a red ribbon
      var s = '';
      for (var i = 0; i < 9; i++) {
        var x = 7 + i * 2.5, h = 11 + (i * 7 % 5) * 2, lean = (i - 4) * 0.8;
        s += '<path d="M' + x + ' 24 q' + r(lean / 2) + ' -' + r(h / 2) + ' ' + r(lean) + ' -' + h + '" stroke="' + (i % 2 ? '#5DAE4B' : '#7CC35F') + '" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
      }
      return s + '<path d="M4 23.5 H30 C29.5 29 25 32 17 32 C9 32 4.5 29 4 23.5z" fill="#2E6DA4"/><ellipse cx="17" cy="23.6" rx="13" ry="1.6" fill="#5B93C7"/>' +
        '<path d="M4.6 26.4 C10 27.6 24 27.6 29.4 26.4" stroke="#D63C3C" stroke-width="1.8" fill="none"/><circle cx="17" cy="27.3" r="1.6" fill="#D63C3C"/>';
    },
    cny: function () {
      // a red decorative knot on a cord, with a gold bead and tassel (the mock's coin read as a pin)
      return '<path d="M17 0 v5" stroke="#B81D17" stroke-width="1.4"/><circle cx="17" cy="6" r="1.8" fill="#E8B53A"/>' +
        '<circle cx="8" cy="16" r="2.6" fill="none" stroke="#D7261E" stroke-width="1.6"/><circle cx="26" cy="16" r="2.6" fill="none" stroke="#D7261E" stroke-width="1.6"/>' +
        '<path d="M17 7.5 L25.5 16 L17 24.5 L8.5 16z" fill="#D7261E"/>' +
        '<path d="M14 10.5 L22.5 19 M11.2 13.2 L19.8 21.8 M20 10.5 L11.5 19 M22.8 13.2 L14.2 21.8" stroke="#F0C04A" stroke-width=".9" opacity=".9"/>' +
        '<circle cx="17" cy="26.5" r="1.8" fill="#E8B53A"/><path d="M15 28 h4 l1 6 h-6z" fill="#D7261E"/>';
    },
    diwali: function () {
      return '<defs>' + grad('szdg', '#F5A623') + '</defs><circle cx="17" cy="11" r="9" fill="url(#szdg)"/>' +
        '<path class="ch-sz-flame" d="M17 4 C20 9 20.5 12 17 15 C13.5 12 14 9 17 4z" fill="#F5A623"/>' +
        '<path d="M17 8.5 C18.4 11 18.4 12.6 17 14 C15.6 12.6 15.6 11 17 8.5z" fill="#FCE38A"/>' +
        '<path d="M4 17 H30 C29 25 24 29 17 29 C10 29 5 25 4 17z" fill="#C0622B"/>' +
        '<path d="M4 17 H30" stroke="#8E431B" stroke-width="1.6" stroke-linecap="round"/>' +
        '<circle cx="11" cy="22" r="1.2" fill="#F5C518"/><circle cx="17" cy="23.5" r="1.2" fill="#F5C518"/><circle cx="23" cy="22" r="1.2" fill="#F5C518"/>';
    }
  };

  // A character for each occasion, 40 by 44 units. No deities and no religious dress.
  function eyes(y, a, b) {
    return '<circle cx="' + a + '" cy="' + y + '" r="1.3" fill="#2B1D16"/><circle cx="' + b + '" cy="' + y + '" r="1.3" fill="#2B1D16"/>';
  }
  var CHAR = {
    // Santa: red coat and hat, white beard
    christmas: function () {
      return '<path d="M4 44 C5 36 10 33 14 33 H26 C30 33 35 36 36 44z" fill="#D23A3A"/>' +
        '<path d="M18.5 33 V44" stroke="#fff" stroke-width="3"/>' +
        '<circle cx="20" cy="23" r="7.5" fill="#F3C9A6"/>' +
        '<path d="M11.5 23 C11 34 15 40 20 40 C25 40 29 34 28.5 23 C26.5 28.5 23.5 29.5 20 29.5 C16.5 29.5 13.5 28.5 11.5 23z" fill="#fff" stroke="#DCDCDC" stroke-width=".6"/>' +
        '<ellipse cx="17.3" cy="27.2" rx="3.2" ry="1.7" fill="#fff" stroke="#DCDCDC" stroke-width=".5"/><ellipse cx="22.7" cy="27.2" rx="3.2" ry="1.7" fill="#fff" stroke="#DCDCDC" stroke-width=".5"/>' +
        '<circle cx="20" cy="25.4" r="1.6" fill="#E58C7A"/>' + eyes(22, 17.2, 22.8) +
        '<circle cx="15.2" cy="24.6" r="1.4" fill="#F2A08F" opacity=".7"/><circle cx="24.8" cy="24.6" r="1.4" fill="#F2A08F" opacity=".7"/>' +
        '<path d="M11 17 C12 7 21 3 30 7 C33 9 34 13 34 17 L30 14 C26 12 20 13 19 17z" fill="#D23A3A"/>' +
        '<rect x="10" y="15.4" width="20" height="4.8" rx="2.4" fill="#fff"/>' +
        '<circle cx="34" cy="18" r="3" fill="#fff"/>';
    },
    // Amu Nowruz: a long white beard, a felt cap and a colourful cloak, with a walking stick
    nowruz: function () {
      return '<path d="M33 18 C33 14 37 14 37 17" stroke="#7A4E2C" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M33 18 V44" stroke="#7A4E2C" stroke-width="1.8"/>' +
        '<path d="M3 44 C4 36 9 32 13 32 H25 C29 32 32 36 33 44z" fill="#2F7D5B"/>' +
        '<path d="M6 44 C8 38 10 35 13 33 M30 44 C28 38 27 35 25 33" stroke="#E8B53A" stroke-width="1.6" fill="none"/>' +
        '<path d="M8.5 37 l2 2 M28 37 l-2 2 M7 41 l2 2 M30 41 l-2 2" stroke="#D63C3C" stroke-width="1.4"/>' +
        '<circle cx="19" cy="20" r="7" fill="#EBC3A0"/>' +
        '<path d="M11.5 20 C10.5 33 14 43 19 44 C24 43 27.5 33 26.5 20 C25 25.5 22.5 27 19 27 C15.5 27 13 25.5 11.5 20z" fill="#fff" stroke="#DCDCDC" stroke-width=".6"/>' +
        '<path d="M14.5 25 C16 23.6 18 23.8 19 24.6 C20 23.8 22 23.6 23.5 25 C21.5 25.8 20 25.6 19 25 C18 25.6 16.5 25.8 14.5 25z" fill="#fff" stroke="#DCDCDC" stroke-width=".5"/>' +
        '<path d="M14.5 17.2 q2 -1.4 4 0 M19.5 17.2 q2 -1.4 4 0" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
        eyes(19.6, 16.6, 21.4) + '<circle cx="19" cy="22.5" r="1.4" fill="#D98E72"/>' +
        '<path d="M11 15.5 C10.5 4.5 27.5 4.5 27 15.5z" fill="#8B5E3C"/>' +
        '<path d="M14 9 C16 6.5 22 6.5 24 9" stroke="#A97A52" stroke-width="1.2" fill="none"/>' +
        '<rect x="10" y="13.6" width="18" height="3.4" rx="1.7" fill="#6E4528"/>';
    },
    // Naneh Sarma, the winter grandmother: grey bun, round glasses, a shawl, a pomegranate
    yalda: function () {
      return '<path d="M4 44 C5 36 10 32 14 32 H26 C30 32 35 36 36 44z" fill="#7E3557"/>' +
        '<path d="M8 44 L20 33 L32 44" stroke="#A85479" stroke-width="1.4" fill="none"/>' +
        '<circle cx="20" cy="33.5" r="2" fill="#E8B53A"/>' +
        '<circle cx="20" cy="7.5" r="4.6" fill="#BFC0C7"/>' +
        '<path d="M11.2 21 C10 11 30 11 28.8 21 C27 15.5 13 15.5 11.2 21z" fill="#C9CAD1"/>' +
        '<circle cx="20" cy="22" r="8" fill="#F0CBAA"/>' +
        '<path d="M12 19.5 C13 13 27 13 28 19.5 C25 16.4 15 16.4 12 19.5z" fill="#D3D4DA"/>' +
        '<circle cx="16.6" cy="21.6" r="2.8" fill="none" stroke="#6B4E3D" stroke-width="1"/><circle cx="23.4" cy="21.6" r="2.8" fill="none" stroke="#6B4E3D" stroke-width="1"/>' +
        '<path d="M19.4 21.4 h1.2" stroke="#6B4E3D" stroke-width="1"/>' + eyes(21.8, 16.6, 23.4) +
        '<circle cx="14.6" cy="25.6" r="1.6" fill="#EE9A8E" opacity=".7"/><circle cx="25.4" cy="25.6" r="1.6" fill="#EE9A8E" opacity=".7"/>' +
        '<path d="M17.4 26.6 q2.6 2 5.2 0" stroke="#9A5A48" stroke-width="1" fill="none" stroke-linecap="round"/>' +
        '<circle cx="31" cy="38" r="5" fill="#B3263A"/><path d="M29 33.6 l.6 -2.4 1.4 1.4 1.4 -1.4 .6 2.4z" fill="#8E1C2C"/>' +
        '<ellipse cx="29.4" cy="36.4" rx="1.2" ry="1.8" fill="#fff" opacity=".3"/>' +
        '<circle cx="27" cy="40" r="2.2" fill="#F0CBAA"/>';
    },
    // a lion-dance head: big eyes, a fluffy mane and a wide mouth
    cny: function () {
      var mane = '';
      for (var k = 0; k < 14; k++) {
        var a = Math.PI * (0.95 + k / 13 * 1.1) + 0, x = 20 + Math.cos(a) * 17, y = 23 + Math.sin(a) * 15;
        mane += '<circle cx="' + r(x) + '" cy="' + r(y) + '" r="3.6" fill="' + (k % 2 ? '#FBEFC8' : '#F4DA8A') + '"/>';
      }
      return mane +
        '<path d="M4 25 C4 12 11 7 20 7 C29 7 36 12 36 25 C36 32 30 36 20 36 C10 36 4 32 4 25z" fill="#D7261E"/>' +
        '<path d="M20 4 l2.6 5 h-5.2z" fill="#E8B53A"/><circle cx="20" cy="11" r="2.4" fill="#E8B53A"/><circle cx="20" cy="11" r="1.1" fill="#3B7DD8"/>' +
        '<ellipse cx="13.2" cy="18.5" rx="5.2" ry="4.6" fill="#fff"/><ellipse cx="26.8" cy="18.5" rx="5.2" ry="4.6" fill="#fff"/>' +
        '<circle cx="14" cy="19.2" r="2.4" fill="#1E1A18"/><circle cx="26" cy="19.2" r="2.4" fill="#1E1A18"/>' +
        '<circle cx="14.7" cy="18.4" r=".8" fill="#fff"/><circle cx="26.7" cy="18.4" r=".8" fill="#fff"/>' +
        '<path d="M7.6 16 C9 12.4 17 12.4 18.8 15.4 M21.2 15.4 C23 12.4 31 12.4 32.4 16" stroke="#E8B53A" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
        '<rect x="16.6" y="21.6" width="6.8" height="4.6" rx="2.3" fill="#E8B53A"/>' +
        '<path d="M8 27.6 C13 33.6 27 33.6 32 27.6 C27 30 13 30 8 27.6z" fill="#7A0F0B"/>' +
        '<path d="M11 28.6 l1.4 2 1.4 -1.6 M26.2 29 l1.4 1.6 1.4 -2" stroke="#fff" stroke-width="1.1" fill="none"/>' +
        '<path d="M6 30 C9 36 31 36 34 30" stroke="#E8B53A" stroke-width="1.8" fill="none"/>';
    },
    // a child holding a diya in both hands
    diwali: function () {
      return '<path d="M5 44 C6 36 11 32 14 32 H26 C29 32 34 36 35 44z" fill="#E8731A"/>' +
        '<path d="M20 32 V40" stroke="#F5C518" stroke-width="1.6"/><circle cx="20" cy="35" r=".9" fill="#F5C518"/><circle cx="20" cy="38" r=".9" fill="#F5C518"/>' +
        '<circle cx="20" cy="21" r="8" fill="#C98E62"/>' +
        '<path d="M11.6 21 C10 12 18 10 22 11 C27 11.6 30 15 28.4 21 C27.4 17 25 15.6 22 15.4 C19 17 15 17.6 11.6 21z" fill="#1F1712"/>' +
        eyes(21, 17, 23) + '<path d="M17.6 25 q2.4 1.8 4.8 0" stroke="#6E3B22" stroke-width="1" fill="none" stroke-linecap="round"/>' +
        '<circle cx="14.8" cy="24" r="1.4" fill="#E28A6A" opacity=".55"/><circle cx="25.2" cy="24" r="1.4" fill="#E28A6A" opacity=".55"/>' +
        '<defs>' + grad('szcg', '#F5A623') + '</defs><circle cx="20" cy="33" r="8" fill="url(#szcg)"/>' +
        '<path class="ch-sz-flame" d="M20 27.4 C22 30.6 22.3 32.4 20 34 C17.7 32.4 18 30.6 20 27.4z" fill="#F5A623"/>' +
        '<path d="M13 35 H27 C26.4 39 23.6 41 20 41 C16.4 41 13.6 39 13 35z" fill="#C0622B"/>' +
        '<path d="M13 35 H27" stroke="#8E431B" stroke-width="1.2" stroke-linecap="round"/>' +
        '<circle cx="12.4" cy="38.4" r="2.4" fill="#C98E62"/><circle cx="27.6" cy="38.4" r="2.4" fill="#C98E62"/>';
    }
  };

  // A hat for the wordmark, 30 by 24 units, drawn for a word that starts on the left;
  // the CSS mirrors it for a right-to-left word. No religious headwear.
  var HAT = {
    christmas: '<path d="M3 20 C5 8 14 2 24 4 C28 5 29 10 28 15 L25 11 C21 9 15 10 13 20z" fill="#D23A3A"/>' +
      '<rect x="1" y="17.5" width="15" height="5" rx="2.5" fill="#fff" stroke="#E2E2E2" stroke-width=".5"/><circle cx="28" cy="16" r="3" fill="#fff" stroke="#E2E2E2" stroke-width=".5"/>',
    // half a pomegranate worn as a cap, its crown on top
    yalda: '<path d="M3 21 C3 9 27 9 27 21z" fill="#B3263A"/><path d="M10.5 10.6 l1.6 -6 2 3 1 -4.2 1 4.2 2 -3 1.6 6z" fill="#8E1C2C"/>' +
      '<ellipse cx="9.5" cy="15" rx="2" ry="3.2" fill="#fff" opacity=".3"/><rect x="2" y="19.4" width="26" height="3" rx="1.5" fill="#8E1C2C"/>',
    // Amu Nowruz's felt cap
    nowruz: '<path d="M5 21 C4 5 26 5 25 21z" fill="#8B5E3C"/><path d="M9 11 C12 8 18 8 21 11" stroke="#A97A52" stroke-width="1.2" fill="none"/>' +
      '<rect x="3.5" y="18" width="23" height="4.2" rx="2.1" fill="#6E4528"/>',
    // a six-panel skullcap with a red knot
    cny: '<path d="M3 21 C3 9 27 9 27 21z" fill="#2A2420" stroke="#C9A24A" stroke-width="1"/><path d="M15 9.4 V21 M9 11.6 C10 15 10.4 18 10.4 21 M21 11.6 C20 15 19.6 18 19.6 21" stroke="#4A403A" stroke-width=".9" fill="none"/>' +
      '<rect x="2.4" y="19" width="25.2" height="3.4" rx="1.4" fill="#1A1512"/><circle cx="15" cy="8" r="2.8" fill="#D7261E"/>',
    // a ring of marigolds
    diwali: (function () {
      var s = '<path d="M3 19 C5 9 25 9 27 19" stroke="#4E9A43" stroke-width="1.6" fill="none"/>', c = ['#F39C12', '#F5C518', '#E8731A'];
      for (var k = 0; k <= 6; k++) {
        var t = k / 6, x = 3 + 24 * t, y = 19 - 4 * 3 * t * (1 - t) * 1.33 * 1.5;
        s += '<circle cx="' + r(x) + '" cy="' + r(y) + '" r="3.2" fill="' + c[k % 3] + '"/><circle cx="' + r(x) + '" cy="' + r(y) + '" r="1" fill="#B8560F"/>';
      }
      return s;
    })()
  };

  // Particles fall (or rise) behind the content, so they never cover a button or a name
  var PARTS = {
    christmas: { dir: 1, speed: [14, 30], size: [1.8, 3.8], light: ['rgba(96,132,178,.75)', 'rgba(140,172,210,.9)'], dark: ['rgba(255,255,255,.75)'], shape: 'dot' },
    yalda:     { dir: 1, speed: [16, 28], size: [2, 3.2],   light: ['rgba(179,38,58,.55)', 'rgba(200,36,62,.45)'], dark: ['rgba(224,71,91,.7)', 'rgba(200,36,62,.6)'], shape: 'seed', density: 0.55 },
    nowruz:    { dir: 1, speed: [12, 22], size: [3, 4.6],   light: ['rgba(231,140,168,.6)', 'rgba(240,180,198,.75)'], dark: ['rgba(246,207,218,.7)', 'rgba(233,163,183,.65)'], shape: 'petal', density: 0.6 },
    cny:       { dir: 1, speed: [8, 16],  size: [2, 3.6],   light: ['rgba(208,150,30,.7)', 'rgba(215,38,30,.45)'], dark: ['rgba(240,195,80,.8)', 'rgba(230,80,60,.6)'], shape: 'spark', density: 0.6 },
    diwali:    { dir: -1, speed: [10, 20], size: [1.4, 2.8], light: ['rgba(232,115,26,.6)', 'rgba(220,160,20,.7)'], dark: ['rgba(255,170,60,.8)', 'rgba(255,215,110,.75)'], shape: 'ember', density: 0.7 }
  };
  function rnd(a) { return a[0] + Math.random() * (a[1] - a[0]); }

  var run = null; // the running particle layer, so a second render never starts another

  function startParticles(kind) {
    var P = PARTS[kind];
    if (!P || reduce() || run) return;
    var cv = doc.createElement('canvas');
    cv.className = 'ch-sz-canvas';
    cv.setAttribute('aria-hidden', 'true');
    doc.body.insertBefore(cv, doc.body.firstChild);
    var ctx = cv.getContext('2d');
    if (!ctx) { cv.remove(); return; }
    var W = 0, H = 0, dpr = Math.min(global.devicePixelRatio || 1, 1.5), list = [], last = 0, dk = dark(), raf = 0;
    function make(any) {
      var cols = dk ? P.dark : P.light;
      return { x: Math.random() * W, y: any ? Math.random() * H : (P.dir > 0 ? -10 : H + 10),
        v: rnd(P.speed), s: rnd(P.size), ph: Math.random() * 6.28, rot: Math.random() * 6.28,
        c: cols[(Math.random() * cols.length) | 0], life: any ? Math.random() : 0 };
    }
    function size() {
      W = global.innerWidth; H = global.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      var want = Math.min(48, Math.round(W * H / 11000 * (P.density || 1)));
      while (list.length < want) list.push(make(true));
      list.length = want;
    }
    function draw(p) {
      ctx.fillStyle = p.c;
      if (P.shape === 'dot') { ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.283); ctx.fill(); return; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      if (P.shape === 'seed' || P.shape === 'petal') {
        ctx.beginPath();
        if (ctx.ellipse) ctx.ellipse(0, 0, p.s * (P.shape === 'petal' ? 1 : 0.75), p.s * (P.shape === 'petal' ? 0.55 : 1), 0, 0, 6.283);
        else ctx.arc(0, 0, p.s, 0, 6.283);
        ctx.fill();
      } else if (P.shape === 'spark') {
        ctx.globalAlpha = 0.55 + 0.45 * Math.sin(p.ph * 2); ctx.beginPath();
        ctx.moveTo(0, -p.s * 1.6); ctx.lineTo(p.s * 0.4, 0); ctx.lineTo(0, p.s * 1.6); ctx.lineTo(-p.s * 0.4, 0); ctx.closePath();
        ctx.moveTo(-p.s * 1.6, 0); ctx.lineTo(0, p.s * 0.4); ctx.lineTo(p.s * 1.6, 0); ctx.lineTo(0, -p.s * 0.4); ctx.closePath();
        ctx.fill();
      } else {
        ctx.globalAlpha = Math.max(0, 1 - p.life); // an ember fades as it rises
        ctx.beginPath(); ctx.arc(0, 0, p.s, 0, 6.283); ctx.fill();
      }
      ctx.restore();
    }
    function frame(t) {
      raf = 0;
      if (doc.hidden) { last = 0; return; } // visibilitychange starts it again
      // about 30 frames a second is plenty for a slow drift and halves the work on a weak phone
      if (last && t - last < 32) { raf = global.requestAnimationFrame(frame); return; }
      var dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        p.ph += dt; p.y += p.v * dt * P.dir; p.x += Math.sin(p.ph * 0.8) * 8 * dt; p.rot += dt * 0.6;
        if (P.shape === 'ember') p.life += dt / (H / p.v) * 1.6;
        if ((P.dir > 0 && p.y > H + 10) || (P.dir < 0 && (p.y < -10 || p.life >= 1))) list[i] = p = make(false);
        draw(p);
      }
      raf = global.requestAnimationFrame(frame);
    }
    function vis() { if (!doc.hidden && run && !raf) raf = global.requestAnimationFrame(frame); }
    size();
    global.addEventListener('resize', size);
    doc.addEventListener('visibilitychange', vis);
    raf = global.requestAnimationFrame(frame);
    run = {
      stop: function () {
        if (raf) global.cancelAnimationFrame(raf);
        raf = 0;
        global.removeEventListener('resize', size);
        doc.removeEventListener('visibilitychange', vis);
        if (cv.parentNode) cv.parentNode.removeChild(cv);
      }
    };
  }

  // Leaving the home view, or turning the looks off, takes everything down again
  function stop() {
    try {
      if (run) run.stop();
      run = null;
      doc.documentElement.classList.remove('ch-season');
    } catch (e) { /* a decoration must never break the menu */ }
  }

  var styled = false;
  // Dresses the home view's header. Any failure leaves the plain menu.
  function decorate(head) {
    try {
      var id = current();
      if (!id || !head) { stop(); return null; }
      if (!styled) {
        var st = doc.createElement('style');
        st.id = 'ch-season-css';
        st.textContent = CSS;
        doc.head.appendChild(st);
        styled = true;
      }
      doc.documentElement.classList.add('ch-season');
      var dk = dark(), h1 = head.querySelector('h1');
      if (h1) {
        var text = h1.textContent;
        var word = doc.createElement('span');
        // the hat sits on the word's first letter: the right end of a Persian word
        word.className = 'ch-sz-word ' + (/[֐-ࣿ]/.test(text) ? 'ch-sz-word--rtl' : 'ch-sz-word--ltr');
        word.textContent = text;
        word.insertAdjacentHTML('beforeend', svg(30, 24, HAT[id], 'ch-sz-hat'));
        h1.textContent = '';
        h1.appendChild(word);
        h1.classList.add('ch-sz-h1');
        h1.insertAdjacentHTML('beforeend', svg(34, 34, ICON[id](), 'ch-sz-icon') + svg(40, 44, CHAR[id](), 'ch-sz-char'));
      }
      var band = doc.createElement('div');
      band.className = 'ch-sz-wrap';
      band.setAttribute('aria-hidden', 'true');
      head.parentNode.insertBefore(band, head);
      var fill = function () {
        try {
          var W = Math.max(200, Math.round(band.getBoundingClientRect().width || head.getBoundingClientRect().width || 360));
          band.innerHTML = svg(W, 36, BAND[id](W, dk), 'ch-sz-band');
          band.firstChild.setAttribute('width', W);
          band.firstChild.setAttribute('height', 36);
        } catch (e) { /* keep the menu */ }
      };
      fill();
      global.requestAnimationFrame(fill); // the width is known only once the page is attached
      startParticles(id);
      return id;
    } catch (e) {
      stop();
      return null;
    }
  }

  api.decorate = decorate;
  api.stop = stop;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
