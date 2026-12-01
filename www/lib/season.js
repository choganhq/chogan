/* Seasonal looks for the menu (#1407): a band along the top, an icon and a character
   beside the app name, a hat on the wordmark and a few slow particles behind the content,
   for Christmas, Yalda, Nowruz, the Chinese New Year and Diwali, and since #1416 Easter,
   Tirgan, the Mid-Autumn Festival and Halloween. The menu only: games never load this
   file. Everything is drawn here in code; nothing is fetched.

   Occasions that fall on the same days are shown together (#1416), not one over the
   other: Halloween with Diwali, Easter with Nowruz. at() and current() therefore answer
   a look id that may name several occasions, joined by commas in IDS order, such as
   'nowruz,easter'. Yalda and Christmas never combine: Yalda takes its two nights.

   The occasion comes from the device date, offline. Jalali dates come from the browser's
   own Persian calendar (Intl), the same source the menu uses for its Persian dates. The
   lunar and lunisolar dates cannot be computed cheaply, so they come from the tables
   below; tools/tests/season.js fails when a table is within a year of running out.

   ?season=<id> forces a look (or ?season=off none) so a look can be previewed on any day;
   ?season=diwali,halloween previews a combined one. A comma survives being typed into
   a URL, shared or pasted; '+' and an encoded space are accepted too, because a query
   string turns a space into '+'.
   The player can turn the looks off in Profile (settings.seasonal). */
(function (root) {
  'use strict';

  var IDS = ['christmas', 'yalda', 'nowruz', 'cny', 'diwali', 'easter', 'tirgan', 'midautumn', 'halloween'];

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
  // Mid-Autumn Festival, the 15th day of the 8th lunar month. Source: Hong Kong
  // Observatory, Gregorian-Lunar Calendar Conversion Tables
  // (hko.gov.hk/en/gts/time/calendar/text/files/T<year>e.txt), checked 2026-12-01.
  var MIDAUTUMN = {
    2027: [9, 15], 2028: [10, 3], 2029: [9, 22], 2030: [9, 12], 2031: [10, 1],
    2032: [9, 19], 2033: [9, 8], 2034: [9, 27], 2035: [9, 16], 2036: [10, 4]
  };
  var MIDAUTUMN_SPAN = 2;
  // Halloween: the last week of October, ending on the 31st
  var HALLOWEEN_FROM = 25;

  function dayNum(y, m, d) { return Date.UTC(y, m - 1, d) / 864e5; }

  // Western Easter Sunday as [month, day]: the anonymous Gregorian computus (Meeus,
  // Jones, Butcher). It is exact for every Gregorian year, so Easter needs no table.
  function easter(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var n = h + l - 7 * m + 114;
    return [Math.floor(n / 31), n % 31 + 1];
  }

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

  // Every occasion on a date, by the device's local day, in IDS order. Yalda takes
  // Christmas's place on its two nights instead of joining it, as it did before #1416.
  function all(date) {
    var y = date.getFullYear(), mo = date.getMonth() + 1, d = date.getDate(), n = dayNum(y, mo, d), out = [];
    var j = jalali(date);
    var yalda = !!j && j.m === 9 && (j.d === 29 || j.d === 30);
    if (!yalda && ((mo === 12 && d >= 10) || (mo === 1 && d <= 6))) out.push('christmas');
    if (yalda) out.push('yalda');
    if (j && ((j.m === 12 && j.d >= 24) || (j.m === 1 && j.d <= 13))) out.push('nowruz');
    var c = CNY[y];
    if (c && n >= dayNum(y, c[0], c[1]) - 1 && n <= dayNum(y, c[2], c[3])) out.push('cny');
    var w = DIWALI[y];
    if (w && Math.abs(n - dayNum(y, w[0], w[1])) <= DIWALI_SPAN) out.push('diwali');
    // Good Friday to Easter Monday
    var e = easter(y), en = dayNum(y, e[0], e[1]);
    // Easter takes Nowruz's place on its days instead of joining it (owner, 2026-12-01)
    if (n >= en - 2 && n <= en + 1) { out.push('easter'); var ni = out.indexOf('nowruz'); if (ni >= 0) out.splice(ni, 1); }
    if (j && j.m === 4 && j.d >= 11 && j.d <= 15) out.push('tirgan');
    var ma = MIDAUTUMN[y];
    if (ma && Math.abs(n - dayNum(y, ma[0], ma[1])) <= MIDAUTUMN_SPAN) out.push('midautumn');
    if (mo === 10 && d >= HALLOWEEN_FROM) out.push('halloween');
    return out;
  }
  // The look on a date: one id, several joined by commas, or null
  function at(date) {
    var l = all(date);
    return l.length ? l.join(',') : null;
  }

  // The last day every table covers, so a test can warn before one runs out
  function coveredUntil() {
    function last(t) { return Math.max.apply(null, Object.keys(t).map(Number)); }
    var cy = last(CNY), dy = last(DIWALI), my = last(MIDAUTUMN);
    var c = CNY[cy], w = DIWALI[dy], m = MIDAUTUMN[my];
    return Math.min(dayNum(cy, c[2], c[3]), dayNum(dy, w[0], w[1]) + DIWALI_SPAN, dayNum(my, m[0], m[1]) + MIDAUTUMN_SPAN);
  }

  var api = { IDS: IDS, CNY: CNY, DIWALI: DIWALI, DIWALI_SPAN: DIWALI_SPAN, MIDAUTUMN: MIDAUTUMN, MIDAUTUMN_SPAN: MIDAUTUMN_SPAN,
    easter: easter, all: all, at: at, jalali: jalali, coveredUntil: coveredUntil, dayNum: dayNum };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  var global = root, doc = global && global.document;
  if (!doc) return;
  global.ChoganSeason = api;

  // ---------------------------------------------------------------- page side

  function forced() {
    var q = global.location.search || '';
    try { q = decodeURIComponent(q); } catch (e) { /* a broken escape: read it as typed */ }
    var m = /[?&]season=([a-z,+ ]+)/.exec(q);
    if (!m) return undefined;
    var want = m[1].split(/[,+ ]/).filter(Boolean);
    // one unknown name (or 'off') shows nothing, like an unknown single id always did
    for (var i = 0; i < want.length; i++) if (IDS.indexOf(want[i]) < 0) return null;
    var ids = IDS.filter(function (id) { return want.indexOf(id) >= 0; });
    // a date never shows more than two looks, so a preview of three would show a header no real day has
    return ids.length ? ids.slice(0, 2).join(',') : null;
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
    '.ch-sz-hat--l { left: -.24em; transform: rotate(-18deg); }',
    '.ch-sz-hat--r { right: -.2em; transform: scaleX(-1) rotate(-18deg); }',
    '.ch-sz-icon, .ch-sz-char { flex: none; pointer-events: none; }',
    '.ch-sz-icon { width: 30px; height: 30px; }',
    '.ch-sz-char { width: 40px; height: 44px; margin-top: -6px; margin-bottom: -6px; }',
    // On a phone the coins and the full-screen button leave the title about 130 to 190px:
    // at full size the coin pill was drawn over the character (all LTR languages).
    // Two occasions put two icons and two characters there: at 390px the second character
    // ran under the coin pill (#1416), so a combined look takes the phone sizes up to 429px.
    '@media (min-width: 390px) and (max-width: 429px) { html.ch-season .ch-head { gap: var(--s-2); } .ch-head h1.ch-sz-h1--two { font-size: 1.5rem; gap: 3px; } .ch-sz-h1--two .ch-sz-icon { width: 24px; height: 24px; } .ch-sz-h1--two .ch-sz-char { width: 30px; height: 33px; } }',
    '@media (max-width: 389px) { html.ch-season .ch-head { gap: var(--s-2); } .ch-head h1.ch-sz-h1 { font-size: 1.5rem; gap: 3px; } .ch-sz-icon { width: 24px; height: 24px; } .ch-sz-char { width: 30px; height: 33px; } }',
    '@media (max-width: 339px) { .ch-head h1.ch-sz-h1 { font-size: 1.25rem; gap: 2px; } .ch-sz-icon { width: 18px; height: 18px; } .ch-sz-char { width: 24px; height: 27px; } }',
    '.ch-sz-flame { transform-box: fill-box; transform-origin: 50% 100%; animation: chSzFlicker 1.6s ease-in-out infinite alternate; }',
    '.ch-sz-tw { animation: chSzTwinkle 2.4s ease-in-out infinite alternate; }',
    '.ch-sz-blink { animation: chSzBlink 1.8s steps(1, end) infinite; }',
    '.ch-sz-sway { transform-box: fill-box; transform-origin: 50% 0; animation: chSzSway 4s ease-in-out infinite alternate; }',
    '@keyframes chSzFlicker { 0% { transform: scale(1, 1); } 50% { transform: scale(.92, 1.08); } 100% { transform: scale(1.04, .94); } }',
    '@keyframes chSzTwinkle { from { opacity: 1; } to { opacity: .45; } }',
    '@keyframes chSzBlink { 0% { opacity: 1; } 50% { opacity: .12; } }',
    '@keyframes chSzSway { from { transform: rotate(-3deg); } to { transform: rotate(3deg); } }',
    // the core stops every animation under reduced motion; these must not even run once
    '@media (prefers-reduced-motion: reduce) { :root:not([data-motion="on"]) .ch-sz-flame, :root:not([data-motion="on"]) .ch-sz-tw, :root:not([data-motion="on"]) .ch-sz-blink, :root:not([data-motion="on"]) .ch-sz-sway { animation: none; } }',
    ':root[data-motion="off"] .ch-sz-flame, :root[data-motion="off"] .ch-sz-tw, :root[data-motion="off"] .ch-sz-blink, :root[data-motion="off"] .ch-sz-sway { animation: none; }'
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
        // every bulb goes on and off, in two alternating groups, and its glow with it (owner, 2026-12-01)
        out += '<g class="ch-sz-blink" style="animation-delay:-' + (i % 2 ? '0.9' : '0') + 's">' +
          (dk ? '<circle cx="' + r(x) + '" cy="' + r(y + 7) + '" r="12" fill="url(#szg' + (i % 4) + ')"/>' : '') +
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
    },
    easter: function (W, dk) {
      // painted eggs hung from a ribbon, with a daisy at every joint
      var sw = swags(W, 104, 6, 3), out = '<path d="' + sw.d + '" fill="none" stroke="' + (dk ? '#B9A3DA' : '#A58CC9') + '" stroke-width="1.6"/>';
      var cols = ['#F29BBE', '#8FCBE6', '#F5CF5B', '#A8D98F', '#C3A8EE'];
      evenly(W, 38).forEach(function (x, i) {
        var top = sw.y(x), cy = top + 3 + (i % 2) * 4 + 7;
        out += '<line x1="' + r(x) + '" y1="' + r(top) + '" x2="' + r(x) + '" y2="' + r(cy - 6) + '" stroke="' + (dk ? '#9C8AB8' : '#8F7BAE') + '" stroke-width=".9"/>';
        out += egg(x, cy + 1, 5.6, 7.2, cols[i % 5], i % 2 ? 8 : -8);
      });
      for (var k = 0; k <= sw.n; k++) out += daisy(k * sw.s, 4.5, 4.2);
      return out;
    },
    tirgan: function (W, dk) {
      // a cord twisted from the coloured threads of Tirgan's wristband, with water drops hung on it
      var sw = swags(W, 110, 6, 3), out = '<path d="' + sw.d + '" fill="none" stroke="' + (dk ? '#ECE6DA' : '#6A5D50') + '" stroke-width="2.4" stroke-linecap="round"/>';
      THREADS.forEach(function (c, k) {
        out += '<path d="' + sw.d + '" fill="none" stroke="' + c + '" stroke-width="1.6" stroke-dasharray="3.2 19.2" stroke-dashoffset="' + r(-3.2 * k) + '"/>';
      });
      evenly(W, 40).forEach(function (x, i) {
        var top = sw.y(x) + 2, len = 3 + (i % 3) * 3, y = top + len + 6;
        out += '<line x1="' + r(x) + '" y1="' + r(top) + '" x2="' + r(x) + '" y2="' + r(y - 5) + '" stroke="' + (dk ? '#7FB7DE' : '#5C93BE') + '" stroke-width=".9"/>';
        out += '<g' + (i % 2 ? ' class="ch-sz-tw" style="animation-delay:-' + (i * 0.9 % 2.4).toFixed(1) + 's"' : '') + '>' + drop(x, y, 3.6, dk) + '</g>';
      });
      for (var k = 1; k < sw.n; k++) out += tassel(k * sw.s, 4);
      return out;
    },
    midautumn: function (W, dk) {
      // round paper lanterns in many colours (the New Year's are tall red ones), stars between
      var sw = swags(W, 120, 4, 2), out = (dk ? '<defs>' + grad('szmg', '#FFC46B') + '</defs>' : '') +
        '<path d="' + sw.d + '" fill="none" stroke="' + (dk ? '#8F8070' : '#7C6D5E') + '" stroke-width="1.2"/>';
      var cols = [['#F5B342', '#D98A1C'], ['#F28C6B', '#CF6146'], ['#7CCBC0', '#46A396'], ['#F5DE8A', '#D4B451'], ['#B9A0E8', '#8E72C9']];
      evenly(W, 48).forEach(function (x, i) {
        out += moonLantern(x, sw.y(x), [4, 9, 6, 11][i % 4], cols[i % 5], i, dk);
        if (i % 2) out += star(x + 24, 8 + (i % 3) * 3, 2.2, dk);
      });
      return out;
    },
    halloween: function (W, dk) {
      // friendly jack-o'-lanterns on a string, little bats in between
      var sw = swags(W, 100, 6, 3), out = '<path d="' + sw.d + '" fill="none" stroke="' + (dk ? '#8A7AA8' : '#5E4C7A') + '" stroke-width="1.3"/>';
      var xs = evenly(W, 46);
      xs.forEach(function (x, i) {
        var top = sw.y(x), cy = top + 4 + (i % 2) * 4 + 7;
        out += '<line x1="' + r(x) + '" y1="' + r(top) + '" x2="' + r(x) + '" y2="' + r(cy - 7) + '" stroke="' + (dk ? '#8A7AA8' : '#5E4C7A') + '" stroke-width=".9"/>';
        out += pumpkin(x, cy, 7, dk);
        if (i < xs.length - 1) out += bat((x + xs[i + 1]) / 2, 22 + (i % 2) * 5, 1, i, dk);
      });
      return out;
    }
  };
  var THREADS = ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#1E88E5', '#3949AB'];

  // Several occasions share the band in turns of about 200px, each segment drawn as a
  // band of its own, so every look keeps its own spacing and the joins fall on the top edge
  function bandFor(ids, W, dk) {
    if (ids.length === 1) return BAND[ids[0]](W, dk);
    var n = Math.max(ids.length, Math.round(W / 200)), s = W / n, out = '';
    for (var i = 0; i < n; i++) {
      out += '<svg x="' + r(i * s) + '" y="0" width="' + r(s) + '" height="36" viewBox="0 0 ' + r(s) + ' 36" overflow="visible">' + BAND[ids[i % ids.length]](s, dk) + '</svg>';
    }
    return out;
  }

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
  // a painted egg: a white zigzag round its middle and two thin stripes
  function egg(x, y, rx, ry, col, tilt) {
    var zz = 'M' + r(x - rx + 0.3) + ' ' + r(y);
    for (var k = 0; k < 6; k++) zz += ' l' + r((2 * rx - 0.6) / 6) + ' ' + (k % 2 ? 1.6 : -1.6);
    var sx = rx * 0.82;
    return '<g transform="rotate(' + tilt + ' ' + r(x) + ' ' + r(y) + ')"><ellipse cx="' + r(x) + '" cy="' + r(y) + '" rx="' + rx + '" ry="' + ry + '" fill="' + col + '"/>' +
      '<path d="' + zz + '" fill="none" stroke="#fff" stroke-width="1.1" stroke-linejoin="round"/>' +
      '<path d="M' + r(x - sx) + ' ' + r(y - ry * 0.5) + ' H' + r(x + sx) + ' M' + r(x - sx) + ' ' + r(y + ry * 0.5) + ' H' + r(x + sx) + '" stroke="#fff" stroke-width=".7" opacity=".75"/>' +
      '<ellipse cx="' + r(x - rx * 0.4) + '" cy="' + r(y - ry * 0.45) + '" rx="' + r(rx * 0.22) + '" ry="' + r(ry * 0.22) + '" fill="#fff" opacity=".5"/></g>';
  }
  function daisy(x, y, R) {
    var p = '';
    for (var k = 0; k < 8; k++) {
      var a = k * Math.PI / 4;
      p += '<ellipse cx="' + r(x + Math.cos(a) * R * 0.55) + '" cy="' + r(y + Math.sin(a) * R * 0.55) + '" rx="' + r(R * 0.42) + '" ry="' + r(R * 0.2) + '" transform="rotate(' + (k * 45) + ' ' + r(x + Math.cos(a) * R * 0.55) + ' ' + r(y + Math.sin(a) * R * 0.55) + ')" fill="#fff" stroke="#D9CFE6" stroke-width=".4"/>';
    }
    return p + '<circle cx="' + r(x) + '" cy="' + r(y) + '" r="' + r(R * 0.3) + '" fill="#F2B632"/>';
  }
  // a water drop, point up
  function drop(x, y, R, dk) {
    return '<path d="M' + r(x) + ' ' + r(y - R * 1.7) + ' C' + r(x + R * 0.3) + ' ' + r(y - R * 0.9) + ' ' + r(x + R) + ' ' + r(y - R * 0.4) + ' ' + r(x + R) + ' ' + r(y + R * 0.15) +
      ' A' + R + ' ' + R + ' 0 0 1 ' + r(x - R) + ' ' + r(y + R * 0.15) + ' C' + r(x - R) + ' ' + r(y - R * 0.4) + ' ' + r(x - R * 0.3) + ' ' + r(y - R * 0.9) + ' ' + r(x) + ' ' + r(y - R * 1.7) + 'z" fill="' + (dk ? '#5DB8F2' : '#3A9BE0') + '"/>' +
      '<ellipse cx="' + r(x - R * 0.38) + '" cy="' + r(y) + '" rx="' + r(R * 0.22) + '" ry="' + r(R * 0.42) + '" fill="#fff" opacity=".6"/>';
  }
  // a knot of the coloured threads, hanging at a join of the cord
  function tassel(x, y) {
    var out = '<circle cx="' + r(x) + '" cy="' + y + '" r="2.4" fill="#E53935"/>';
    THREADS.forEach(function (c, k) {
      var dx = (k - 2.5) * 1.1;
      out += '<path d="M' + r(x) + ' ' + (y + 1) + ' q' + r(dx * 0.6) + ' 5 ' + r(dx) + ' 11" stroke="' + c + '" stroke-width="1" fill="none" stroke-linecap="round"/>';
    });
    return out;
  }
  function moonLantern(x, top, len, col, i, dk) {
    var y = top + len, R = 7.4, cy = y + 2 + R;
    return '<g class="ch-sz-sway" style="animation-delay:-' + (i * 1.1 % 4).toFixed(1) + 's">' +
      '<line x1="' + r(x) + '" y1="' + r(top) + '" x2="' + r(x) + '" y2="' + r(y) + '" stroke="' + (dk ? '#8F8070' : '#7C6D5E') + '" stroke-width=".9"/>' +
      (dk ? '<circle cx="' + r(x) + '" cy="' + r(cy) + '" r="' + r(R * 2.2) + '" fill="url(#szmg)"/>' : '') +
      '<rect x="' + r(x - 3) + '" y="' + r(y) + '" width="6" height="2.4" rx=".8" fill="#5B4636"/>' +
      '<circle cx="' + r(x) + '" cy="' + r(cy) + '" r="' + R + '" fill="' + col[0] + '"/>' +
      '<ellipse cx="' + r(x) + '" cy="' + r(cy) + '" rx="' + r(R * 0.55) + '" ry="' + R + '" fill="none" stroke="' + col[1] + '" stroke-width=".8"/>' +
      '<line x1="' + r(x) + '" y1="' + r(cy - R) + '" x2="' + r(x) + '" y2="' + r(cy + R) + '" stroke="' + col[1] + '" stroke-width=".8"/>' +
      '<ellipse cx="' + r(x - R * 0.42) + '" cy="' + r(cy - R * 0.35) + '" rx="' + r(R * 0.2) + '" ry="' + r(R * 0.36) + '" fill="#fff" opacity=".35"/>' +
      '<rect x="' + r(x - 3) + '" y="' + r(cy + R - 1) + '" width="6" height="2.4" rx=".8" fill="#5B4636"/>' +
      '<path d="M' + r(x) + ' ' + r(cy + R + 1.4) + ' v5" stroke="' + col[1] + '" stroke-width="1.6" stroke-linecap="round"/></g>';
  }
  function star(x, y, R, dk) {
    return '<path class="ch-sz-tw" d="M' + r(x) + ' ' + r(y - R * 2) + ' Q' + r(x) + ' ' + r(y) + ' ' + r(x + R * 2) + ' ' + r(y) + ' Q' + r(x) + ' ' + r(y) + ' ' + r(x) + ' ' + r(y + R * 2) +
      ' Q' + r(x) + ' ' + r(y) + ' ' + r(x - R * 2) + ' ' + r(y) + ' Q' + r(x) + ' ' + r(y) + ' ' + r(x) + ' ' + r(y - R * 2) + 'z" fill="' + (dk ? '#FFE08A' : '#D9A520') + '"/>';
  }
  // a smiling pumpkin: three lobes, a stem, round eyes and a wide grin (friendly, not scary)
  function pumpkin(x, y, R, dk) {
    var face = dk ? '#FFD86B' : '#5B2A0B';
    return '<path d="M' + r(x) + ' ' + r(y - R * 0.8) + ' q.4 -2.4 2 -3" stroke="#4E8A3A" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="' + r(x - R * 0.42) + '" cy="' + r(y) + '" rx="' + r(R * 0.62) + '" ry="' + r(R * 0.82) + '" fill="#E07A1F"/>' +
      '<ellipse cx="' + r(x + R * 0.42) + '" cy="' + r(y) + '" rx="' + r(R * 0.62) + '" ry="' + r(R * 0.82) + '" fill="#E07A1F"/>' +
      '<ellipse cx="' + r(x) + '" cy="' + r(y) + '" rx="' + r(R * 0.6) + '" ry="' + r(R * 0.86) + '" fill="#F08C2A"/>' +
      '<circle cx="' + r(x - R * 0.34) + '" cy="' + r(y - R * 0.16) + '" r="' + r(R * 0.15) + '" fill="' + face + '"/><circle cx="' + r(x + R * 0.34) + '" cy="' + r(y - R * 0.16) + '" r="' + r(R * 0.15) + '" fill="' + face + '"/>' +
      '<path d="M' + r(x - R * 0.48) + ' ' + r(y + R * 0.18) + ' Q' + r(x) + ' ' + r(y + R * 0.72) + ' ' + r(x + R * 0.48) + ' ' + r(y + R * 0.18) + 'z" fill="' + face + '"/>';
  }
  function bat(x, y, k, i, dk) {
    var c = dk ? '#A08CC8' : '#4B3A63';
    return '<g class="ch-sz-sway" style="animation-delay:-' + (i * 1.7 % 4).toFixed(1) + 's"><path transform="translate(' + r(x) + ' ' + r(y) + ') scale(' + k + ')" d="M0 -1.6 C1.6 -1.6 2 -.4 2 .4 C3.2 -2.4 6 -3.4 8 -2 C6.8 -1.4 6.6 0 7 1 C5.8 .2 4.6 .4 4 1.6 C3.2 .6 2.2 .8 1.4 1.8 L0 2.6 L-1.4 1.8 C-2.2 .8 -3.2 .6 -4 1.6 C-4.6 .4 -5.8 .2 -7 1 C-6.6 0 -6.8 -1.4 -8 -2 C-6 -3.4 -3.2 -2.4 -2 .4 C-2 -.4 -1.6 -1.6 0 -1.6z" fill="' + c + '"/>' +
      '<circle cx="' + r(x - 0.7) + '" cy="' + r(y - 0.2) + '" r=".45" fill="#fff"/><circle cx="' + r(x + 0.7) + '" cy="' + r(y - 0.2) + '" r=".45" fill="#fff"/></g>';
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
    },
    easter: function () {
      // a woven basket of painted eggs
      return '<path d="M6.5 19 C6.5 5 27.5 5 27.5 19" stroke="#A8743F" stroke-width="2" fill="none" stroke-linecap="round"/>' +
        egg(11.5, 17.5, 4.2, 5.4, '#F29BBE', -14) + egg(22.5, 17.5, 4.2, 5.4, '#8FCBE6', 14) + egg(17, 15.6, 4.4, 5.8, '#F5CF5B', 0) +
        '<path d="M5 19.5 l2 -2.6 2 2.6 2 -2.6 2 2.6 2 -2.6 2 2.6 2 -2.6 2 2.6 2 -2.6 2 2.6 2 -2.6 2 2.6z" fill="#7CC35F"/>' +
        '<path d="M4 19.5 H30 L27 30.5 C26.4 32.2 7.6 32.2 7 30.5z" fill="#C8935A"/>' +
        '<path d="M5.2 23.4 H28.8 M6.3 27.2 H27.7 M11 19.5 L12 31.6 M17 19.5 V32 M23 19.5 L22 31.6" stroke="#9C6A38" stroke-width="1"/>';
    },
    tirgan: function () {
      // a rainbow over splashing water
      var cols = ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#1E88E5'], out = '';
      cols.forEach(function (c, k) {
        var R = 14 - k * 2.3;
        out += '<path d="M' + r(17 - R) + ' 21 A' + r(R) + ' ' + r(R) + ' 0 0 1 ' + r(17 + R) + ' 21" stroke="' + c + '" stroke-width="2.4" fill="none"/>';
      });
      return out + '<path d="M3 27 C7 23.6 10 23.6 13 26 C16 28.4 19 28.4 22 26 C25 23.6 28 23.6 31 27 V33 H3z" fill="#3A9BE0"/>' +
        '<path d="M3 27 C7 23.6 10 23.6 13 26 C16 28.4 19 28.4 22 26 C25 23.6 28 23.6 31 27" stroke="#A9DCFA" stroke-width="1.2" fill="none"/>' +
        drop(9, 21, 1.8) + drop(25, 20, 1.8) + drop(17, 23, 1.5);
    },
    midautumn: function () {
      // the full moon behind a mooncake
      var edge = '';
      for (var k = 0; k < 12; k++) {
        var a = k * Math.PI / 6;
        edge += '<circle cx="' + r(15 + Math.cos(a) * 7.6) + '" cy="' + r(23 + Math.sin(a) * 7.6) + '" r="2.4" fill="#C07F35"/>';
      }
      return '<circle cx="21" cy="12" r="11" fill="#F7DC8C"/><circle cx="24.5" cy="8" r="2.2" fill="#EBC769"/><circle cx="27" cy="14" r="1.4" fill="#EBC769"/><circle cx="18" cy="6.5" r="1.2" fill="#EBC769"/>' +
        edge + '<circle cx="15" cy="23" r="7.8" fill="#C98A3E"/><circle cx="15" cy="23" r="5.6" fill="#DDA45A"/>' +
        '<path d="M15 19 V27 M11 23 H19 M12.2 20.2 L17.8 25.8 M17.8 20.2 L12.2 25.8" stroke="#B7772F" stroke-width=".9"/><circle cx="15" cy="23" r="1.6" fill="#B7772F"/>';
    },
    halloween: function () {
      return '<path d="M17 9 C16.6 5.5 18 3.6 21 3" stroke="#4E8A3A" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
        '<path d="M21.5 4.5 C24.5 3 27 4.4 27.6 6.6 C25 7.4 23 6.6 21.5 4.5z" fill="#6BAE4F"/>' +
        '<ellipse cx="10.5" cy="20" rx="8" ry="11" fill="#E07A1F"/><ellipse cx="23.5" cy="20" rx="8" ry="11" fill="#E07A1F"/><ellipse cx="17" cy="20" rx="8" ry="11.6" fill="#F08C2A"/>' +
        '<path d="M10.5 11 C8 14 8 26 10.5 30 M23.5 11 C26 14 26 26 23.5 30" stroke="#C9661A" stroke-width=".9" fill="none"/>' +
        '<ellipse cx="12.2" cy="17.6" rx="2.2" ry="2.6" fill="#5B2A0B"/><ellipse cx="21.8" cy="17.6" rx="2.2" ry="2.6" fill="#5B2A0B"/>' +
        '<circle cx="12.8" cy="16.8" r=".8" fill="#FFD86B"/><circle cx="22.4" cy="16.8" r=".8" fill="#FFD86B"/>' +
        '<path d="M9.5 22 Q17 31 24.5 22 Q17 26 9.5 22z" fill="#5B2A0B"/><path d="M15.6 24.6 h2.8 v1.6 h-2.8z" fill="#F08C2A"/>';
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
    },
    // a chick hatching from a painted egg, the top of the shell still on its head
    easter: function () {
      return '<circle cx="20" cy="24" r="10.5" fill="#F9D649"/>' +
        '<path d="M10.2 26 C6.4 24.6 6.4 30 9.8 30.6z M29.8 26 C33.6 24.6 33.6 30 30.2 30.6z" fill="#EDBE2C"/>' +
        eyes(22.6, 16.6, 23.4) + '<path d="M18 25.2 L22 25.2 L20 28.2z" fill="#F08A24"/>' +
        '<circle cx="14.4" cy="26" r="1.6" fill="#F39A7A" opacity=".6"/><circle cx="25.6" cy="26" r="1.6" fill="#F39A7A" opacity=".6"/>' +
        '<path d="M12.6 16.4 C13 9.6 27 9.6 27.4 16.4 l-2 -1.8 -2 1.8 -2 -1.8 -2 1.8 -2 -1.8 -2 1.8 -2 -1.8 -1.4 1.8z" fill="#C3A8EE" transform="rotate(-12 20 14)"/>' +
        '<path d="M15 12.6 C17 11.2 21 11 24 12" stroke="#fff" stroke-width=".9" fill="none" transform="rotate(-12 20 14)"/>' +
        '<path d="M5.5 31 l3 -2.6 3 2.6 3 -2.6 3 2.6 3 -2.6 3 2.6 3 -2.6 3 2.6 3 -2.6 2.5 2.4 C35 39 29 44 20 44 C11 44 5 39 5.5 31z" fill="#C3A8EE"/>' +
        '<path d="M6.6 36.4 l2.3 -1.8 2.3 1.8 2.3 -1.8 2.3 1.8 2.3 -1.8 2.3 1.8 2.3 -1.8 2.3 1.8 2.3 -1.8 2.3 1.8 2.3 -1.8 2.3 1.8" stroke="#fff" stroke-width="1.2" fill="none" stroke-linejoin="round"/>' +
        '<circle cx="12" cy="40.4" r="1.1" fill="#F5CF5B"/><circle cx="20" cy="41.4" r="1.1" fill="#F29BBE"/><circle cx="28" cy="40.4" r="1.1" fill="#8FCBE6"/>';
    },
    // a child at Tirgan, splashing water, the thread band on the raised wrist
    tirgan: function () {
      return '<path d="M4 44 C5 36 10 32 14 32 H26 C30 32 35 36 36 44z" fill="#2E9C8F"/>' +
        '<path d="M14 32 L20 37 L26 32" stroke="#fff" stroke-width="1.2" fill="none" opacity=".7"/>' +
        '<path d="M28 34 C31 30 32 24 32.6 18.6" stroke="#E2AE85" stroke-width="3.6" fill="none" stroke-linecap="round"/>' +
        '<path d="M30.7 25.6 l3.6 .6 M30.9 24.4 l3.6 .6 M31.1 23.2 l3.6 .6" stroke-width="1" fill="none"/>' +
        '<path d="M30.6 25.4 l3.6 .6" stroke="#E53935" stroke-width="1"/><path d="M30.8 24.2 l3.6 .6" stroke="#FDD835" stroke-width="1"/><path d="M31 23 l3.6 .6" stroke="#1E88E5" stroke-width="1"/>' +
        '<path d="M32.4 16 C31 10 33.6 5.4 38.6 5" stroke="#5DB8F2" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
        drop(28.6, 8.4, 1.6) + drop(36, 11.6, 1.4) + drop(34.4, 2.8, 1.3) +
        '<circle cx="19" cy="21" r="7.6" fill="#E2AE85"/>' +
        '<path d="M11.2 20.4 C10.4 12 17 10.6 20.4 11.4 C25 12 27.4 15 26.8 20 C25.6 16.6 22.6 15.4 20 15.8 C17 17.6 14 17.8 11.2 20.4z" fill="#3A2A20"/>' +
        eyes(21, 16.2, 21.8) + '<path d="M16.2 24.4 Q19 27.6 21.8 24.4z" fill="#8E3B2E"/>' +
        '<circle cx="13.8" cy="23.6" r="1.4" fill="#EE8E76" opacity=".6"/><circle cx="24.2" cy="23.6" r="1.4" fill="#EE8E76" opacity=".6"/>' +
        drop(12, 30, 1.3) + drop(8, 26.6, 1.1);
    },
    // the jade rabbit of the moon, holding a mooncake
    midautumn: function () {
      return '<ellipse cx="14.6" cy="9" rx="3.4" ry="8.6" transform="rotate(-10 14.6 9)" fill="#FBFAF6" stroke="#C9C3D4" stroke-width=".8"/>' +
        '<ellipse cx="25.4" cy="9" rx="3.4" ry="8.6" transform="rotate(10 25.4 9)" fill="#FBFAF6" stroke="#C9C3D4" stroke-width=".8"/>' +
        '<ellipse cx="14.6" cy="9.6" rx="1.5" ry="6" transform="rotate(-10 14.6 9.6)" fill="#F4B6C2"/><ellipse cx="25.4" cy="9.6" rx="1.5" ry="6" transform="rotate(10 25.4 9.6)" fill="#F4B6C2"/>' +
        '<path d="M7 44 C7 36 12 32 20 32 C28 32 33 36 33 44z" fill="#FBFAF6" stroke="#C9C3D4" stroke-width=".8"/>' +
        '<ellipse cx="20" cy="23.5" rx="9" ry="8" fill="#FBFAF6" stroke="#C9C3D4" stroke-width=".8"/>' +
        eyes(22.4, 16.4, 23.6) + '<path d="M18.9 25.4 h2.2 l-1.1 1.2z" fill="#E58FA3"/>' +
        '<path d="M20 26.6 v.8 M20 27.4 q-1.4 1.2 -2.4 .2 M20 27.4 q1.4 1.2 2.4 .2" stroke="#8C7A86" stroke-width=".8" fill="none" stroke-linecap="round"/>' +
        '<circle cx="14.2" cy="26.2" r="1.6" fill="#F4B6C2" opacity=".7"/><circle cx="25.8" cy="26.2" r="1.6" fill="#F4B6C2" opacity=".7"/>' +
        '<circle cx="20" cy="38" r="6.2" fill="#C98A3E"/><circle cx="20" cy="38" r="4.4" fill="#DDA45A"/><path d="M20 34.8 V41.2 M16.8 38 H23.2" stroke="#B7772F" stroke-width=".8"/>' +
        '<circle cx="13.6" cy="38.6" r="2.4" fill="#FBFAF6" stroke="#C9C3D4" stroke-width=".7"/><circle cx="26.4" cy="38.6" r="2.4" fill="#FBFAF6" stroke="#C9C3D4" stroke-width=".7"/>';
    },
    // a friendly little ghost with a pumpkin bucket
    halloween: function () {
      return '<path d="M7 41 C7 20 10 7 20 7 C30 7 33 20 33 41 q-2.2 -3.4 -4.4 0 q-2.2 -3.4 -4.4 0 q-2.2 -3.4 -4.4 0 q-2.2 -3.4 -4.4 0 q-2.2 -3.4 -4.4 0 q-2.2 -3.4 -4.4 0z" fill="#FBFAFF" stroke="#B9B2CC" stroke-width="1"/>' +
        '<ellipse cx="16" cy="20" rx="2" ry="2.7" fill="#2B2238"/><ellipse cx="24" cy="20" rx="2" ry="2.7" fill="#2B2238"/>' +
        '<circle cx="16.6" cy="19.2" r=".7" fill="#fff"/><circle cx="24.6" cy="19.2" r=".7" fill="#fff"/>' +
        '<path d="M17.4 25 Q20 27.6 22.6 25" stroke="#2B2238" stroke-width="1.1" fill="none" stroke-linecap="round"/>' +
        '<circle cx="12.6" cy="24.4" r="1.7" fill="#F6A6B8" opacity=".7"/><circle cx="27.4" cy="24.4" r="1.7" fill="#F6A6B8" opacity=".7"/>' +
        '<path d="M24 31 C26 29 33 29 34 32" stroke="#6B5B3E" stroke-width="1" fill="none"/>' +
        '<path d="M24.4 32 H34 C34 38 32 40 29.2 40 C26.4 40 24.4 38 24.4 32z" fill="#F08C2A"/>' +
        '<circle cx="27.4" cy="34.6" r=".9" fill="#5B2A0B"/><circle cx="31" cy="34.6" r=".9" fill="#5B2A0B"/><path d="M26.8 36.6 Q29.2 38.8 31.6 36.6" stroke="#5B2A0B" stroke-width=".9" fill="none"/>' +
        '<path d="M24 34 C22 33 21 31 21.6 29.6" stroke="#B9B2CC" stroke-width="1" fill="#FBFAFF"/>';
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
    })(),
    // the painted top of an eggshell, its broken edge zigzagged
    easter: '<path d="M3 21 C3 6 27 6 27 21 l-2.4 -2.6 -2.4 2.6 -2.4 -2.6 -2.4 2.6 -2.4 -2.6 -2.4 2.6 -2.4 -2.6 -2.4 2.6 -2.4 -2.6 -2.4 2.6 -2.4 -2.6 -1.2 2.6z" fill="#C3A8EE" stroke="#9D82CF" stroke-width=".7"/>' +
      '<path d="M5.6 15 l2.4 -2.2 2.4 2.2 2.4 -2.2 2.4 2.2 2.4 -2.2 2.4 2.2 2.4 -2.2 2.4 2.2 2.4 -2.2" stroke="#fff" stroke-width="1.3" fill="none" stroke-linejoin="round"/>' +
      '<circle cx="10" cy="9.6" r="1.2" fill="#F5CF5B"/><circle cx="15" cy="8" r="1.2" fill="#F29BBE"/><circle cx="20" cy="9.6" r="1.2" fill="#8FCBE6"/>',
    // a straw sun hat with a band of Tirgan's coloured threads
    tirgan: '<ellipse cx="15" cy="19.4" rx="14" ry="3.4" fill="#E2B866" stroke="#B98C3E" stroke-width=".7"/>' +
      '<path d="M7.6 19 C7.6 7.6 22.4 7.6 22.4 19z" fill="#EAC676" stroke="#B98C3E" stroke-width=".7"/>' +
      '<path d="M7.7 15.4 H22.3" stroke="#E53935" stroke-width="1.1"/><path d="M7.6 16.5 H22.4" stroke="#FDD835" stroke-width="1.1"/><path d="M7.6 17.6 H22.4" stroke="#43A047" stroke-width="1.1"/><path d="M7.6 18.6 H22.4" stroke="#1E88E5" stroke-width="1"/>',
    // rabbit ears on a band, for the jade rabbit
    midautumn: '<ellipse cx="10.5" cy="10" rx="3.6" ry="8.4" transform="rotate(-14 10.5 10)" fill="#FBFAF6" stroke="#B7AFC4" stroke-width=".8"/>' +
      '<ellipse cx="20" cy="9.4" rx="3.6" ry="8.4" transform="rotate(10 20 9.4)" fill="#FBFAF6" stroke="#B7AFC4" stroke-width=".8"/>' +
      '<ellipse cx="10.5" cy="10.6" rx="1.6" ry="5.8" transform="rotate(-14 10.5 10.6)" fill="#F4B6C2"/><ellipse cx="20" cy="10" rx="1.6" ry="5.8" transform="rotate(10 20 10)" fill="#F4B6C2"/>' +
      '<path d="M3 21.5 C7 16.4 23 16.4 27 21.5" stroke="#E8A23A" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="15" cy="17.6" r="2.4" fill="#F7DC8C" stroke="#D9A520" stroke-width=".6"/>',
    // a friendly witch's hat in purple, with an orange band and a star
    halloween: '<path d="M7.5 19.5 C10 14 11 9 17 3 C19.2 1.2 22 1.6 23 3.6 C20.2 3 19 4.6 18.6 7.6 C18.2 11 19.6 15 22.5 19.5z" fill="#6B4BA0"/>' +
      '<ellipse cx="15" cy="20.2" rx="14" ry="2.9" fill="#55397F"/>' +
      '<path d="M8.4 17.4 C12 18.4 18 18.4 21.4 17.2 L22.2 19 C18 20.2 12 20.2 7.6 19.2z" fill="#F39C12"/>' +
      '<path d="M15 9.4 l.8 1.7 1.9 .2 -1.4 1.3 .4 1.9 -1.7 -1 -1.7 1 .4 -1.9 -1.4 -1.3 1.9 -.2z" fill="#FFD86B"/>'
  };

  // Particles fall (or rise) behind the content, so they never cover a button or a name
  var PARTS = {
    christmas: { dir: 1, speed: [14, 30], size: [1.8, 3.8], light: ['rgba(96,132,178,.75)', 'rgba(140,172,210,.9)'], dark: ['rgba(255,255,255,.75)'], shape: 'dot' },
    yalda:     { dir: 1, speed: [16, 28], size: [2, 3.2],   light: ['rgba(179,38,58,.55)', 'rgba(200,36,62,.45)'], dark: ['rgba(224,71,91,.7)', 'rgba(200,36,62,.6)'], shape: 'seed', density: 0.55 },
    nowruz:    { dir: 1, speed: [12, 22], size: [3, 4.6],   light: ['rgba(231,140,168,.6)', 'rgba(240,180,198,.75)'], dark: ['rgba(246,207,218,.7)', 'rgba(233,163,183,.65)'], shape: 'petal', density: 0.6 },
    cny:       { dir: 1, speed: [8, 16],  size: [2, 3.6],   light: ['rgba(208,150,30,.7)', 'rgba(215,38,30,.45)'], dark: ['rgba(240,195,80,.8)', 'rgba(230,80,60,.6)'], shape: 'spark', density: 0.6 },
    diwali:    { dir: -1, speed: [10, 20], size: [1.4, 2.8], light: ['rgba(232,115,26,.6)', 'rgba(220,160,20,.7)'], dark: ['rgba(255,170,60,.8)', 'rgba(255,215,110,.75)'], shape: 'ember', density: 0.7 },
    easter:    { dir: 1, speed: [12, 22], size: [3, 4.4],   light: ['rgba(214,168,40,.5)', 'rgba(150,120,205,.5)', 'rgba(105,175,115,.5)'], dark: ['rgba(245,215,120,.65)', 'rgba(200,180,240,.65)', 'rgba(170,220,160,.6)'], shape: 'petal', density: 0.55 },
    tirgan:    { dir: 1, speed: [22, 36], size: [2, 3],     light: ['rgba(47,143,216,.5)', 'rgba(80,170,230,.45)'], dark: ['rgba(120,200,255,.6)', 'rgba(170,220,255,.55)'], shape: 'drop', density: 0.5 },
    midautumn: { dir: -1, speed: [6, 12],  size: [1.8, 3],  light: ['rgba(225,150,40,.55)', 'rgba(230,110,80,.45)'], dark: ['rgba(255,205,100,.75)', 'rgba(255,165,120,.6)'], shape: 'lamp', density: 0.45 },
    halloween: { dir: 1, speed: [14, 26], size: [2.6, 4],   light: ['rgba(210,105,30,.55)', 'rgba(165,80,40,.5)', 'rgba(200,150,40,.5)'], dark: ['rgba(240,140,60,.65)', 'rgba(225,175,75,.6)'], shape: 'leaf', density: 0.5 }
  };
  function rnd(a) { return a[0] + Math.random() * (a[1] - a[0]); }

  var run = null; // the running particle layer, so a second render never starts another

  // A combined look mixes its occasions' particles in one layer, each keeping its own kind
  function startParticles(ids) {
    var Ps = ids.map(function (k) { return PARTS[k]; }).filter(Boolean), P = Ps[0];
    if (!P || reduce() || run) return;
    var cv = doc.createElement('canvas');
    cv.className = 'ch-sz-canvas';
    cv.setAttribute('aria-hidden', 'true');
    doc.body.insertBefore(cv, doc.body.firstChild);
    var ctx = cv.getContext('2d');
    if (!ctx) { cv.remove(); return; }
    var W = 0, H = 0, dpr = Math.min(global.devicePixelRatio || 1, 1.5), list = [], last = 0, dk = dark(), raf = 0;
    function make(any, k) {
      var Q = k || Ps[(Math.random() * Ps.length) | 0], cols = dk ? Q.dark : Q.light;
      return { P: Q, x: Math.random() * W, y: any ? Math.random() * H : (Q.dir > 0 ? -10 : H + 10),
        v: rnd(Q.speed), s: rnd(Q.size), ph: Math.random() * 6.28, rot: Math.random() * 6.28,
        c: cols[(Math.random() * cols.length) | 0], life: any ? Math.random() : 0 };
    }
    var density = Ps.reduce(function (a, Q) { return a + (Q.density || 1); }, 0) / Ps.length;
    function size() {
      W = global.innerWidth; H = global.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      var want = Math.min(48, Math.round(W * H / 11000 * density));
      while (list.length < want) list.push(make(true));
      list.length = want;
    }
    function draw(p) {
      var P = p.P;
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
      } else if (P.shape === 'drop') {
        ctx.rotate(-p.rot); ctx.beginPath(); // a drop falls point up, never tumbling
        ctx.moveTo(0, -p.s * 1.8); ctx.quadraticCurveTo(p.s, -p.s * 0.2, p.s, p.s * 0.3);
        ctx.arc(0, p.s * 0.3, p.s, 0, Math.PI); ctx.quadraticCurveTo(-p.s, -p.s * 0.2, 0, -p.s * 1.8);
        ctx.fill();
      } else if (P.shape === 'leaf') {
        ctx.beginPath(); ctx.moveTo(-p.s * 1.3, 0);
        ctx.quadraticCurveTo(0, -p.s, p.s * 1.3, 0); ctx.quadraticCurveTo(0, p.s, -p.s * 1.3, 0);
        ctx.fill();
      } else if (P.shape === 'lamp') {
        // a far-off lantern: a soft halo round a small light
        ctx.globalAlpha = 0.3; ctx.beginPath(); ctx.arc(0, 0, p.s * 2.4, 0, 6.283); ctx.fill();
        ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(0, 0, p.s, 0, 6.283); ctx.fill();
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
        var Q = p.P;
        p.ph += dt; p.y += p.v * dt * Q.dir; p.x += Math.sin(p.ph * 0.8) * 8 * dt; p.rot += dt * 0.6;
        if (Q.shape === 'ember') p.life += dt / (H / p.v) * 1.6;
        if ((Q.dir > 0 && p.y > H + 10) || (Q.dir < 0 && (p.y < -10 || p.life >= 1))) list[i] = p = make(false, Q);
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
      var ids = id.split(',');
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
        var text = h1.textContent, rtl = /[֐-ࣿ]/.test(text);
        var word = doc.createElement('span');
        // the hat sits on the word's first letter: the right end of a Persian word. A second
        // occasion's hat sits on the last letter, so the two never stack on one corner.
        word.className = 'ch-sz-word ' + (rtl ? 'ch-sz-word--rtl' : 'ch-sz-word--ltr') + (ids.length > 1 ? ' ch-sz-word--two' : '');
        word.textContent = text;
        ids.slice(0, 2).forEach(function (k, i) {
          word.insertAdjacentHTML('beforeend', svg(30, 24, HAT[k], 'ch-sz-hat ' + ((i === 0) === rtl ? 'ch-sz-hat--r' : 'ch-sz-hat--l')));
        });
        h1.textContent = '';
        h1.appendChild(word);
        h1.classList.add('ch-sz-h1');
        if (ids.length > 1) h1.classList.add('ch-sz-h1--two');
        h1.insertAdjacentHTML('beforeend', ids.map(function (k) {
          return svg(34, 34, ICON[k](), 'ch-sz-icon') + svg(40, 44, CHAR[k](), 'ch-sz-char');
        }).join(''));
      }
      var band = doc.createElement('div');
      band.className = 'ch-sz-wrap';
      band.setAttribute('aria-hidden', 'true');
      head.parentNode.insertBefore(band, head);
      var fill = function () {
        try {
          var W = Math.max(200, Math.round(band.getBoundingClientRect().width || head.getBoundingClientRect().width || 360));
          band.innerHTML = svg(W, 36, bandFor(ids, W, dk), 'ch-sz-band');
          band.firstChild.setAttribute('width', W);
          band.firstChild.setAttribute('height', 36);
        } catch (e) { /* keep the menu */ }
      };
      fill();
      global.requestAnimationFrame(fill); // the width is known only once the page is attached
      startParticles(ids);
      return id;
    } catch (e) {
      stop();
      return null;
    }
  }

  api.decorate = decorate;
  api.stop = stop;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
