// The games index and one page per game, in every language (#1790). They are built at request
// time from www/games.json, so a game added to the app needs no second copy here and no build
// step; only a deploy of this Worker. Nothing on these pages loads a third-party script.
import GAMES_JSON from '../../www/games.json' with { type: 'json' };
import T from './seo-i18n.js';
import SHOTS from './shots-data.js';
import { ORIGIN, APP, CODES, LANGS, tr } from './render.js';

export const GAMES = GAMES_JSON.games;
export const CATS = ['puzzle', 'board', 'cards', 'skill'];
const GENRE = { puzzle: 'Puzzle', board: 'Board game', cards: 'Card game', skill: 'Skill game' };
// The phone screenshots show these games (after the menu shot); every other game gets the app icon.
const SHOT_OF = { hokm: 1, eightball: 2, airhockey: 3, chess: 4, sudoku: 5 };
const NATIVE = { fa: 'فارسی', en: 'English', zh: '中文', de: 'Deutsch', es: 'Español', pl: 'Polski', fr: 'Français', ar: 'العربية',
  hi: 'हिन्दी', ru: 'Русский', pt: 'Português', it: 'Italiano', el: 'Ελληνικά', ca: 'Català' };
const TITLE_MAX = 70;
const DESC_MIN = 70;
const DESC_MAX = 160;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rtl = (l) => l === 'fa' || l === 'ar';
// German names carry soft hyphens for the menu's narrow buttons; they are noise in a title.
const clean = (s) => s.replace(/­/g, '');
// A language without its own text falls back to English; tools/tests/landing-seo.js lists any that do.
const pick = (o, l) => clean(o[l] || o.en);

export const indexUrl = (l) => ORIGIN + '/' + l + '/games/';
export const gameUrl = (l, id) => indexUrl(l) + id + '/';
export const playUrl = (id) => APP + '/games/' + id + '/';
export const byId = (id) => GAMES.find((g) => g.id === id);

const gname = (g, l) => pick(g.name, l);
const gsum = (g, l) => pick(g.summary, l);
const ender = (l) => (l === 'zh' ? '。' : '.');

function cut(s, max) {
  if (s.length <= max) return s;
  const head = s.slice(0, max - 1);
  const sp = head.lastIndexOf(' ');
  return (sp > max * 0.5 ? head.slice(0, sp) : head).replace(/[\s,.;:،、，]+$/, '') + '…';
}

export function titleOf(g, l) {
  const name = gname(g, l);
  const first = gsum(g, l).split(/(?<=[.!?؟。！？।])\s*/)[0].replace(/[.。]+$/, '');
  const budget = TITLE_MAX - name.length - ' — '.length - ' | Chogan'.length;
  const tag = budget >= 10 ? cut(first, budget) : '';
  return name + (tag ? ' — ' + tag : '') + ' | Chogan';
}

export function descOf(g, l) {
  let base = gsum(g, l);
  if (!/[.!?؟。！？।…]$/.test(base)) base += ender(l);
  const full = base + ' ' + T[l].suffix;
  if (full.length <= DESC_MAX) return full;
  return cut(base, DESC_MAX);
}

const indexTitleOf = (l) => T[l].indexTitle + ' | Chogan';

// ---- structured data and head
const ldScript = (o) => '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, '\\u003c') + '</script>';
const ORG = { '@type': 'Organization', '@id': ORIGIN + '/#org', name: 'Chogan', url: ORIGIN + '/' };

function crumbs(l, last) {
  const items = [[T[l].home, ORIGIN + '/' + l + '/'], [T[l].games, indexUrl(l)]];
  if (last) items.push(last);
  return { '@type': 'BreadcrumbList', itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url })) };
}

function shotOf(id, l) {
  const i = SHOT_OF[id];
  return i === undefined ? null : SHOTS[l === 'fa' ? 'fa' : 'en'][i];
}

function head(l, { title, desc, own, urlFor, ld }) {
  const [locale, , , , ogAlt] = LANGS[l];
  const card = ORIGIN + '/og/' + l + '.png';
  const alts = CODES.map((c) => '<link rel="alternate" hreflang="' + c + '" href="' + urlFor(c) + '">').join('\n') +
    '\n<link rel="alternate" hreflang="x-default" href="' + urlFor('en') + '">';
  return [
    '<title>' + esc(title) + '</title>',
    '<meta name="description" content="' + esc(desc) + '">',
    '<link rel="canonical" href="' + own + '">',
    alts,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Chogan · چوگان">',
    '<meta property="og:locale" content="' + locale + '">',
    ...CODES.filter((c) => c !== l).map((c) => '<meta property="og:locale:alternate" content="' + LANGS[c][0] + '">'),
    '<meta property="og:url" content="' + own + '">',
    '<meta property="og:title" content="' + esc(title) + '">',
    '<meta property="og:description" content="' + esc(desc) + '">',
    '<meta property="og:image" content="' + card + '">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="' + esc(ogAlt) + '">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + esc(title) + '">',
    '<meta name="twitter:description" content="' + esc(desc) + '">',
    '<meta name="twitter:image" content="' + card + '">',
    ldScript(ld),
  ].join('\n');
}

// ---- page shell
const CSS = `
@font-face { font-family: Vazirmatn; src: url(/vazirmatn-variable.woff2) format('woff2'); font-weight: 100 900; font-display: swap;
  unicode-range: U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF, U+200C-200F; }
@font-face { font-family: Nunito; src: url(/nunito-latin.woff2) format('woff2'); font-weight: 200 1000; font-display: swap;
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }
:root { --bg: #FBF6EF; --card: #FFFFFF; --ink: #2A2520; --dim: #6B6257; --line: #E8DDD0; --accent: #B5532F; --accent-ink: #FFFFFF; --soft: #F6E6DC; --soft-ink: #8E3E21; }
@media (prefers-color-scheme: dark) { :root:not([data-theme=light]) { --bg: #1A1714; --card: #26221E; --ink: #F3ECE3; --dim: #B5AA9C; --line: #3A342E;
  --accent: #E58A68; --accent-ink: #1A1714; --soft: #3A2A22; --soft-ink: #F0B89F; color-scheme: dark; } }
:root[data-theme=dark] { --bg: #1A1714; --card: #26221E; --ink: #F3ECE3; --dim: #B5AA9C; --line: #3A342E;
  --accent: #E58A68; --accent-ink: #1A1714; --soft: #3A2A22; --soft-ink: #F0B89F; color-scheme: dark; }
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--bg); color: var(--ink); line-height: 1.7; font-family: Vazirmatn, Nunito, system-ui, sans-serif; }
html:not([lang=fa]) body { font-family: Nunito, Vazirmatn, system-ui, sans-serif; }
html:not([lang=fa]):not([lang=ar]) .langnav { font-family: Nunito, system-ui, sans-serif; }
a { color: var(--accent); }
a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
.wrap { max-width: 720px; margin: 0 auto; padding: 16px 20px 48px; }
.crumbs { display: flex; flex-wrap: wrap; gap: 4px 8px; font-size: .9rem; color: var(--dim); margin: 0 0 16px; }
.crumbs a { color: var(--dim); }
.crumbs span[aria-hidden] { opacity: .6; }
h1 { font-size: 2rem; line-height: 1.25; margin: 0 0 4px; text-wrap: balance; }
h2 { font-size: 1.2rem; margin: 28px 0 8px; }
p { margin: 0 0 12px; }
.gh { display: flex; align-items: center; gap: 16px; margin-bottom: 12px; }
.gh img { width: 72px; height: 72px; border-radius: 16px; flex: none; }
.meta { color: var(--dim); font-size: .95rem; margin: 0; }
.sum { font-size: 1.1rem; }
.shot { display: block; width: 200px; max-width: 60%; height: auto; border-radius: 18px; border: 1px solid var(--line); margin: 8px 0 16px; }
.btn { display: inline-flex; align-items: center; text-decoration: none; font-weight: 700; border-radius: 14px; padding: 10px 22px;
  background: var(--card); color: var(--ink); border: 1px solid var(--line); }
.btn.primary { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); font-size: 1.1rem; }
.links { display: flex; flex-wrap: wrap; gap: 8px; list-style: none; padding: 0; margin: 0; }
.links a { display: inline-block; background: var(--soft); color: var(--soft-ink); text-decoration: none; border-radius: 999px; padding: 4px 14px; font-size: .95rem; }
.list { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.list li { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 8px 14px; }
.list a { font-weight: 700; text-decoration: none; }
.list small { display: block; color: var(--dim); font-size: .88rem; line-height: 1.5; }
footer { margin-top: 36px; padding-top: 16px; border-top: 1px solid var(--line); color: var(--dim); font-size: .9rem; }
.langnav { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 8px; }
`;

function shell(l, headHtml, bodyHtml, selfFor) {
  const langs = CODES.map((c) => '<a href="' + selfFor(c) + '" hreflang="' + c + '" lang="' + c + '">' + NATIVE[c] + '</a>').join(' ');
  const label = l === 'fa' ? 'زبان' : tr('Language', l);
  return '<!doctype html>\n<html lang="' + l + '" dir="' + (rtl(l) ? 'rtl' : 'ltr') + '">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' + headHtml + '\n' +
    '<meta name="robots" content="index, follow, max-image-preview:large">\n' +
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n<link rel="icon" href="/favicon.ico" sizes="48x48">\n' +
    '<meta name="theme-color" content="#FBF6EF">\n' +
    (rtl(l) ? '<link rel="preload" href="/vazirmatn-variable.woff2" as="font" type="font/woff2" crossorigin>\n' : '') +
    '<script>try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}</script>\n' +
    '<style>' + CSS + '</style>\n</head>\n<body>\n<div class="wrap">\n' + bodyHtml +
    '\n<footer>MIT · <a href="https://github.com/choganhq">choganhq</a><nav class="langnav" aria-label="' + esc(label) + '">' + langs + '</nav></footer>\n</div>\n</body>\n</html>\n';
}

function crumbNav(l, last) {
  const sep = '<span aria-hidden="true">' + (rtl(l) ? '‹' : '›') + '</span>';
  return '<nav class="crumbs" aria-label="Breadcrumb"><a href="/' + l + '/">' + esc(T[l].home) + '</a> ' + sep + ' ' +
    (last ? '<a href="/' + l + '/games/">' + esc(T[l].games) + '</a> ' + sep + ' <span>' + esc(last) + '</span>' : '<span>' + esc(T[l].games) + '</span>') + '</nav>';
}

// ---- the pages
export function gamePage(l, id) {
  const g = byId(id);
  if (!g) return null;
  const t = T[l];
  const name = gname(g, l);
  const title = titleOf(g, l);
  const desc = descOf(g, l);
  const own = gameUrl(l, id);
  const shot = shotOf(id, l);
  const genre = GENRE[g.cat];
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      crumbs(l, [name, own]),
      { '@type': 'VideoGame', '@id': own + '#game', name, description: gsum(g, l), url: own, inLanguage: l, genre,
        gamePlatform: 'Web, Android', applicationCategory: 'Game', operatingSystem: 'Android, Web',
        isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        image: ORIGIN + (shot ? shot[800] : '/icon.png'), playMode: g.people > 1 ? 'MultiPlayer' : 'SinglePlayer',
        numberOfPlayers: { '@type': 'QuantitativeValue', value: g.people },
        publisher: ORG, sameAs: playUrl(id) },
    ],
  };
  const headHtml = head(l, { title, desc, own, urlFor: (c) => gameUrl(c, id), ld });
  const more = GAMES.filter((x) => x.cat === g.cat && x.id !== id).slice(0, 8)
    .map((x) => '<li><a href="/' + l + '/games/' + x.id + '/">' + esc(gname(x, l)) + '</a></li>').join('\n    ');
  const picture = shot
    ? '<img class="shot" src="' + shot[400] + '" srcset="' + shot[400] + ' 400w, ' + shot[800] + ' 800w" sizes="200px" width="540" height="1080" decoding="async" alt="' + esc(name) + '">'
    : '';
  const body = crumbNav(l, name) + '\n<main>\n<article>\n' +
    '<header class="gh"><img src="/icon.png" width="72" height="72" alt=""><div><h1>' + esc(name) + '</h1>' +
    '<p class="meta">' + esc(t[g.cat]) + (t['p' + g.people] ? ' · ' + esc(t['p' + g.people]) : '') + '</p></div></header>\n' +
    '<p class="sum">' + esc(gsum(g, l)) + '</p>\n' + picture +
    '<p><a class="btn primary" href="' + playUrl(id) + '">' + esc(t.play) + '</a></p>\n' +
    '<h2>' + esc(t.getApp) + '</h2>\n<ul class="links">\n' +
    '    <li><a href="https://play.google.com/store/apps/details?id=io.github.choganhq.chogan">Google Play</a></li>\n' +
    '    <li><a href="https://f-droid.org/packages/io.github.choganhq.chogan/">F-Droid</a></li>\n' +
    '    <li><a href="https://github.com/choganhq/chogan/releases/latest">GitHub</a></li>\n</ul>\n' +
    '<h2>' + esc(t.more) + '</h2>\n<ul class="links">\n    ' + more + '\n    <li><a href="/' + l + '/games/">' + esc(t.indexTitle) + '</a></li>\n</ul>\n' +
    '</article>\n</main>';
  return shell(l, headHtml, body, (c) => '/' + c + '/games/' + id + '/');
}

export function indexPage(l) {
  const t = T[l];
  const own = indexUrl(l);
  const title = indexTitleOf(l);
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      crumbs(l),
      { '@type': 'ItemList', name: t.indexH1, numberOfItems: GAMES.length,
        itemListElement: GAMES.map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: gameUrl(l, g.id), name: gname(g, l) })) },
    ],
  };
  const headHtml = head(l, { title, desc: t.indexDesc, own, urlFor: indexUrl, ld });
  const groups = CATS.map((c) => {
    const rows = GAMES.filter((g) => g.cat === c).map((g) =>
      '<li><a href="/' + l + '/games/' + g.id + '/">' + esc(gname(g, l)) + '</a><small>' + esc(gsum(g, l)) + '</small></li>').join('\n');
    return '<h2>' + esc(t[c]) + '</h2>\n<ul class="list">\n' + rows + '\n</ul>';
  }).join('\n');
  const body = crumbNav(l) + '\n<main>\n<h1>' + esc(t.indexH1) + '</h1>\n<p>' + esc(t.indexDesc) + '</p>\n' +
    '<p><a class="btn primary" href="' + APP + '/">' + esc(t.play) + '</a></p>\n' + groups + '\n</main>';
  return shell(l, headHtml, body, (c) => '/' + c + '/games/');
}

// ---- sitemaps: an index plus one file per language, so none comes near 50,000 URLs or 50 MB
const XML = '<?xml version="1.0" encoding="UTF-8"?>\n';
function entry(loc, urlFor, xdef, lastmod) {
  const alts = CODES.map((c) => '    <xhtml:link rel="alternate" hreflang="' + c + '" href="' + urlFor(c) + '"/>').join('\n') +
    '\n    <xhtml:link rel="alternate" hreflang="x-default" href="' + xdef + '"/>';
  return '  <url>\n    <loc>' + loc + '</loc>\n' + (lastmod ? '    <lastmod>' + lastmod + '</lastmod>\n' : '') + alts + '\n  </url>';
}
export function sitemapIndex() {
  return XML + '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    CODES.map((l) => '  <sitemap><loc>' + ORIGIN + '/sitemap-' + l + '.xml</loc></sitemap>').join('\n') + '\n</sitemapindex>\n';
}
export function sitemapOf(l) {
  const home = (c) => ORIGIN + '/' + c + '/';
  const rows = [];
  // "/" is the English page and the x-default of every home page; it sits with the English file
  if (l === 'en') rows.push(entry(ORIGIN + '/', home, ORIGIN + '/'));
  rows.push(entry(home(l), home, ORIGIN + '/'));
  rows.push(entry(indexUrl(l), indexUrl, indexUrl('en')));
  for (const g of GAMES) rows.push(entry(gameUrl(l, g.id), (c) => gameUrl(c, g.id), gameUrl('en', g.id), g.updated));
  return XML + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + rows.join('\n') + '\n</urlset>\n';
}
