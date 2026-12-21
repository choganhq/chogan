'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;

  // #1790: playchogan.com has a games index and one page per game in every language, a sitemap that
  // lists them, and the Greek and Catalan home pages that the live site answered with a redirect.
  async function testLandingSeo() {
    head('playchogan.com game pages and sitemap (#1790)');
    const dir = path.join(ROOT, 'worker/landing');
    // no early return: a missing module must fail the group, not hide every check after it
    if (!fs.existsSync(path.join(dir, 'seo.js'))) throw new Error('worker/landing/seo.js does not exist');
    const load = (f) => import(require('url').pathToFileURL(path.join(dir, f)).href);
    const mod = await load('index.js');
    const R = await load('render.js');
    const S = await load('seo.js');
    const I = (await load('seo-i18n.js')).default;
    const html = fs.readFileSync(path.join(dir, 'public/index.html'), 'utf8');
    const env = { ASSETS: { fetch: async (req) => {
      const u = new URL(req.url || req);
      return u.pathname === '/index.html' ? new Response(html, { headers: { 'Content-Type': 'text/html' } }) : new Response('asset ' + u.pathname);
    } } };
    const get = (p) => mod.default.fetch(new Request('https://playchogan.com' + p), env);
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    ok(games.length >= 100 && S.GAMES.length === games.length && S.GAMES.every((g, i) => g.id === games[i].id), 'the Worker reads the same games as www/games.json (' + games.length + ')');
    ok(R.CODES.length === 14 && Object.keys(I).length === 14 && R.CODES.every((c) => I[c] && I[c].suffix && I[c].play), 'the page texts cover all 14 languages');

    // The Greek and Catalan home pages answered 301 on the live site while this code listed them:
    // the live Worker was an older deploy. Pin that the code itself serves them with their own lang.
    for (const l of ['el', 'ca']) {
      const r = await get('/' + l + '/');
      const b = await r.text();
      ok(r.status === 200 && b.includes('<html lang="' + l + '" dir="ltr">') && b.includes('<link rel="canonical" href="https://playchogan.com/' + l + '/">') &&
        b.includes('hreflang="' + l + '"'), l + ': the home page is served (200), in its own language, with its canonical and hreflang');
    }

    const pages = []; // [lang, id|null, body]
    let fell = 0;
    for (const l of R.CODES) {
      const r = await get('/' + l + '/games/');
      ok(r.status === 200, l + ': the games index answers 200');
      pages.push([l, null, await r.text()]);
      for (const g of games) {
        const rr = await get('/' + l + '/games/' + g.id + '/');
        if (rr.status !== 200) { ok(false, l + '/' + g.id + ' answered ' + rr.status); continue; }
        pages.push([l, g.id, await rr.text()]);
        // the fallback to English for a missing summary or name is allowed but must stay visible here
        if (!g.summary[l] || !g.name[l]) fell++;
      }
    }
    ok(fell === 0, 'every game has its own summary and name in every language, so no page falls back to English (' + fell + ' gaps)');
    ok(pages.length === 14 * (games.length + 1), 'a page exists for every game and every index in every language (' + pages.length + ')');

    const abs = (u) => u.replace('https://playchogan.com', '');
    const titles = {};
    let bad = [];
    const noteBad = (name, cond, what) => { if (!cond) bad.push(what); return cond; };
    for (const [l, id, b] of pages) {
      const tag = l + '/' + (id || 'index');
      const meta = (re) => (b.match(re) || [])[1];
      const title = meta(/<title>([^<]*)<\/title>/);
      const desc = meta(/<meta name="description" content="([^"]*)"/);
      const own = 'https://playchogan.com/' + l + '/games/' + (id ? id + '/' : '');
      const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
      noteBad(0, (b.match(/<h1[ >]/g) || []).length === 1, tag + ' h1 count');
      noteBad(0, title && unesc(title).length <= 70 && unesc(title).length >= 10 && / \| Chogan$/.test(unesc(title)), tag + ' title length ' + (title || '').length);
      noteBad(0, desc && unesc(desc).length >= 70 && unesc(desc).length <= 160, tag + ' description length ' + unesc(desc || '').length);
      noteBad(0, meta(/<link rel="canonical" href="([^"]+)"/) === own, tag + ' canonical');
      noteBad(0, new RegExp('<html lang="' + l + '" dir="' + (l === 'fa' || l === 'ar' ? 'rtl' : 'ltr') + '">').test(b), tag + ' lang and dir');
      noteBad(0, meta(/og:url" content="([^"]+)"/) === own && meta(/og:title" content="([^"]*)"/) === title && meta(/twitter:title" content="([^"]*)"/) === title &&
        meta(/og:description" content="([^"]*)"/) === desc && /twitter:card" content="summary_large_image"/.test(b) && b.includes('og:image" content="https://playchogan.com/og/' + l + '.png"'), tag + ' og and twitter tags');
      noteBad(0, !/<script[^>]* src=/.test(b) && !/https?:\/\/[^"' ]*(analytics|gtag|googletagmanager)/.test(b), tag + ' loads a script');
      noteBad(0, b.includes('href="/' + l + '/"') && b.includes('href="/' + l + '/games/"'), tag + ' links home and the index');
      if (id) {
        noteBad(0, b.includes('href="https://choganhq.github.io/chogan/games/' + id + '/"') && b.includes('play.google.com/store/apps/details?id=io.github.choganhq.chogan') && b.includes('f-droid.org/packages/io.github.choganhq.chogan/'), tag + ' play button and store links');
        (titles[l] = titles[l] || {})[title] = (titles[l][title] || 0) + 1;
      }
      // JSON-LD parses and has the right types
      const lds = [...b.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => { try { return JSON.parse(m[1]); } catch (e) { return null; } });
      const graph = lds.length === 1 && lds[0] ? lds[0]['@graph'] : null;
      if (!noteBad(0, !!graph, tag + ' JSON-LD parses')) continue;
      const types = graph.map((n) => n['@type']);
      const crumbs = graph.find((n) => n['@type'] === 'BreadcrumbList');
      noteBad(0, crumbs && crumbs.itemListElement.length === (id ? 3 : 2) && crumbs.itemListElement.every((e, i) => e.position === i + 1 && /^https:\/\/playchogan\.com\//.test(e.item)), tag + ' breadcrumb');
      if (id) {
        const v = graph.find((n) => n['@type'] === 'VideoGame');
        const g = games.find((x) => x.id === id);
        noteBad(0, v && v.name === (g.name[l] || g.name.en).replace(/­/g, '') && v.url === own && v.inLanguage === l && v.isAccessibleForFree === true && v.offers.price === '0' && v.gamePlatform === 'Web, Android' &&
          v.applicationCategory === 'Game' && v.publisher.name === 'Chogan' && typeof v.genre === 'string' && v.genre.length > 2, tag + ' VideoGame fields');
      } else {
        noteBad(0, types.includes('ItemList') && graph.find((n) => n['@type'] === 'ItemList').itemListElement.length === games.length, tag + ' ItemList');
      }
    }
    ok(bad.length === 0, 'every page: one h1, title <= 70, description 70-160, canonical, lang and dir, og and twitter, no script, links, JSON-LD' + (bad.length ? ' (' + bad.length + ' failures, first: ' + bad.slice(0, 5).join('; ') + ')' : ''));
    for (const l of R.CODES) {
      const t = titles[l] || {};
      const dup = Object.entries(t).filter(([, n]) => n > 1).map(([k]) => k);
      ok(Object.keys(t).length === games.length && dup.length === 0, l + ': ' + games.length + ' game titles, none repeated' + (dup.length ? ' (' + dup[0] + ')' : ''));
    }

    // hreflang is symmetrical: A lists B exactly when B lists A, and every page lists itself and x-default
    const hrefs = new Map(); // url -> Map(hreflang -> url)
    for (const [l, id, b] of pages) {
      const own = 'https://playchogan.com/' + l + '/games/' + (id ? id + '/' : '');
      hrefs.set(own, new Map([...b.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]])));
    }
    let asym = [];
    for (const [url, m] of hrefs) {
      if (m.size !== 15 || !R.CODES.every((c) => m.has(c)) || !m.has('x-default') || ![...m.values()].includes(url)) asym.push('shape ' + url);
      for (const [lang, other] of m) {
        if (lang === 'x-default') continue;
        const back = hrefs.get(other);
        if (!back || ![...back.values()].includes(url)) asym.push(url + ' -> ' + other);
      }
    }
    ok(hrefs.size === pages.length && asym.length === 0, 'hreflang is symmetrical on all ' + hrefs.size + ' pages' + (asym.length ? ', first break: ' + asym[0] : ''));

    // sitemap: an index, one file per language, every page listed once, alternates in the pages' own form
    let r = await get('/sitemap.xml');
    const idx = await r.text();
    const files = [...idx.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => abs(m[1]));
    ok(r.status === 200 && /xml/.test(r.headers.get('Content-Type')) && /<sitemapindex/.test(idx) && files.length === 14 && R.CODES.every((c) => files.includes('/sitemap-' + c + '.xml')), 'sitemap.xml indexes one sitemap per language');
    ok(r.headers.get('Cache-Control') === 'public, max-age=3600', 'the sitemap is cached for an hour');
    const listed = [];
    let tooBig = 0, tooMany = 0;
    for (const f of files) {
      const rr = await get(f);
      const xml = await rr.text();
      if (Buffer.byteLength(xml) > 50 * 1024 * 1024) tooBig++;
      const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
      if (locs.length > 50000) tooMany++;
      listed.push(...locs);
      ok(rr.status === 200 && (xml.match(/<xhtml:link /g) || []).length === locs.length * 15, f + ': every URL carries 14 alternates and x-default');
    }
    ok(tooBig === 0 && tooMany === 0, 'no sitemap exceeds 50 MB or 50,000 URLs');
    const want = pages.map(([l, id]) => 'https://playchogan.com/' + l + '/games/' + (id ? id + '/' : ''))
      .concat(R.CODES.map((c) => 'https://playchogan.com/' + c + '/'), ['https://playchogan.com/']);
    ok(listed.length === want.length && new Set(listed).size === listed.length && want.every((u) => listed.includes(u)),
      'the sitemaps list the home pages, the games indexes and every game page once (' + listed.length + ' URLs)');
    ok(!(await (await get('/sitemap-xx.xml')).text()).includes('<urlset'), 'an unknown sitemap is not served');

    // routes
    r = await get('/en/games');
    ok(r.status === 301 && r.headers.get('Location') === 'https://playchogan.com/en/games/', '/en/games redirects to the slash form');
    r = await get('/en/games/chess?x=1');
    ok(r.status === 301 && r.headers.get('Location') === 'https://playchogan.com/en/games/chess/?x=1', 'a game page without the slash redirects, keeping the query');
    r = await get('/en/games/not-a-game/');
    ok(r.status === 301 && r.headers.get('Location') === 'https://choganhq.github.io/chogan/en/games/not-a-game/', 'an unknown game id keeps the old redirect to the app');
    r = await get('/xx/games/');
    ok(r.status === 301, 'an unknown language has no games page');
    for (const p of ['/games/chess/', '/games/chess/?x=1', '/games/', '/games/chess/index.html']) {
      r = await get(p);
      ok(r.status === 301 && r.headers.get('Location') === 'https://choganhq.github.io/chogan' + p, 'the old path ' + p + ' still redirects to the app');
    }
    r = await get('/en/games/chess/');
    ok(r.headers.get('Cache-Control') === 'public, max-age=0, must-revalidate' && /max-age=\d+/.test(r.headers.get('Strict-Transport-Security')) && r.headers.get('X-Content-Type-Options') === 'nosniff', 'game pages carry the same cache and security headers as the home page');

    // the home pages link to the games index and still carry WebSite and SoftwareApplication data
    for (const l of R.CODES) {
      const b = await (await get('/' + l + '/')).text();
      const ld = JSON.parse(b.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
      ok(b.includes('href="/' + l + '/games/"') && ld.some((n) => n['@type'] === 'WebSite' && n.publisher) && ld.some((n) => n['@type'] === 'SoftwareApplication' && n.offers.price === '0'), l + ': the home page links to its games index and has WebSite and SoftwareApplication data');
    }
    // the shots exist only for some games; those pages show them, the rest use the icon
    const shots = { hokm: 1, eightball: 2, airhockey: 3, chess: 4, sudoku: 5 };
    ok(Object.keys(shots).every((id) => games.some((g) => g.id === id)), 'every game that has a screenshot is a game in games.json');
    const withShot = pages.filter(([l, id, b]) => id && /class="shot"/.test(b)).length;
    ok(withShot === 14 * Object.keys(shots).length, 'only the games that have a screenshot show one (' + withShot + ')');

    // the web app names the landing page as its canonical home (one tag, in index.html only)
    const app = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    ok((app.match(/<link rel="canonical" href="https:\/\/playchogan\.com\/">/g) || []).length === 1, 'www/index.html has one canonical pointing at playchogan.com');
    // a game's own page in the web app names its playchogan.com page, so a search engine that finds
    // choganhq.github.io/chogan/games/<id>/ credits the landing page instead of a duplicate. The URL is
    // protocol-relative on purpose: some two dozen per-game guards forbid any http(s):// in a game page.
    const badCanon = games.filter((g) => {
      const t = fs.readFileSync(path.join(ROOT, 'www/games', g.id, 'index.html'), 'utf8');
      return (t.match(/<link rel="canonical"[^>]*>/g) || []).join('') !== '<link rel="canonical" href="//playchogan.com/en/games/' + g.id + '/">';
    }).map((g) => g.id);
    ok(games.length > 100 && badCanon.length === 0, 'every game page has one canonical pointing at its playchogan.com page' + (badCanon.length ? ' (missing: ' + badCanon.slice(0, 5).join(', ') + ')' : ''));
  }
  return { testLandingSeo };
};
