// A merge left conflict markers and doubled lines in the store descriptions, and
// releases 1.16.0 and 1.17.0 carried them: no check read the text as a whole.
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testStoreTextClean() {
    head('store text is clean');
    const base = path.join(ROOT, 'fastlane', 'metadata', 'android');
    const texts = fs.readdirSync(base).map((l) => [l, path.join(base, l, 'full_description.txt')])
      .filter(([, f]) => fs.existsSync(f)).map(([l, f]) => [l, fs.readFileSync(f, 'utf8').split('\n')]);
    const marked = texts.filter(([, a]) => a.some((s) => /^(<{7}|={7}$|>{7})/.test(s))).map(([l]) => l);
    const doubled = texts.filter(([, a]) => { const s = a.map((x) => x.trim()).filter(Boolean); return new Set(s).size !== s.length; }).map(([l]) => l);
    // one game listed twice under two descriptions passes the check above
    const name = (s) => s.slice(2).split(/ — |（|\(| - |：/)[0].trim();
    const twice = texts.filter(([, a]) => { const n = a.filter((s) => s.startsWith('* ')).map(name); return new Set(n).size !== n.length; }).map(([l]) => l);
    ok(texts.length > 0 && !marked.length, 'no conflict markers in ' + texts.length + ' descriptions' + (marked.length ? '; in: ' + marked.join(', ') : ''));
    ok(texts.length > 0 && !doubled.length, 'no line appears twice' + (doubled.length ? '; in: ' + doubled.join(', ') : ''));
    ok(texts.length > 0 && !twice.length, 'no game is listed twice' + (twice.length ? '; in: ' + twice.join(', ') : ''));
  }
  return { testStoreTextClean };
};
