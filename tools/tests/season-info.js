// The occasion note on the menu (#1764): every occasion has a text and a Wikipedia link
// in every language, and the note is wired to the button, Escape and an outside-the-app link.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const FILE = path.join(ROOT, 'www/lib/season.js');

  function testSeasonInfo() {
    head('Seasonal looks: a note on the active occasion (#1764)');
    const code = fs.readFileSync(FILE, 'utf8');
    const got = {};
    const win = {
      location: { search: '' }, document: { documentElement: { getAttribute: () => null } },
      Chogan: { state: { settings: {} }, strings: (o) => Object.assign(got, o) }
    };
    vm.runInNewContext(code, { window: win, Intl, Math, Date, Object, Number });
    const S = win.ChoganSeason;
    ok(!!S && !!S.INFO && !!S.WIKI && S.IDS.length === 9, 'season.js exports the notes and the Wikipedia table for all 9 occasions');
    if (!S || !S.INFO || !S.WIKI) return;
    ok(LOCALE_CODES.length > 0, 'the language list is not empty (' + LOCALE_CODES.length + ')');
    const bad = [];
    for (const id of S.IDS) for (const l of LOCALE_CODES) {
      const i = S.INFO[l] && S.INFO[l][id];
      if (!i || !i[0] || i[1].length < 20) bad.push('text ' + id + '/' + l);
      const u = S.WIKI[id] && S.WIKI[id][l];
      if (!/^https:\/\/[a-z]+\.wikipedia\.org\/wiki\/[^\s'"]+$/.test(u || '')) bad.push('url ' + id + '/' + l);
      for (const k of ['szInfoBtn', 'szInfoClose', 'szInfoMore', 'szInfo_' + id + '_t', 'szInfo_' + id + '_b'])
        if (!got[l] || !got[l][k]) bad.push('string ' + k + '/' + l);
    }
    ok(!bad.length, 'every occasion has a text, a string and a wikipedia.org URL in every language' + (bad.length ? ': ' + bad.slice(0, 8).join(', ') : ''));
    const src = code;
    ok(/target = '_blank'; a\.rel = 'noopener'/.test(src), 'the link opens outside the app, as the other external links do');
    ok(/C\.ui\.modal\(/.test(src) && !/insertBefore\(card/.test(src), 'the note opens in the core modal window (Escape, scrim, focus), not in a card that pushes the games down');
    ok(/head\.appendChild\(btn\)/.test(src) && !/\(p \|\| box\)\.appendChild\(btn\)/.test(src), 'the i button sits in the header row, not inside the slogan where it wrapped on phones');
    ok(/addInfo\(head, ids\)/.test(src), 'the note is added only by decorate(), so only while a look is on');
    ok(!/focus-visible/.test(src), 'no :focus-visible, which WebView 79 lacks');
  }
  return { testSeasonInfo };
};
