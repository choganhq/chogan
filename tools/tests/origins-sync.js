'use strict';
// Land Lasso's origin sat nested inside Word Fold's entry in tools/origins.json: the built files
// still had it, so nothing failed until the next tools/origins.py run would have dropped it.
module.exports = (T) => {
  const { ok, head, fs, path, ROOT } = T;
  function testOriginsSync() {
    head('origins source and built files list the same games');
    const src = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/origins.json'), 'utf8'));
    const built = fs.readFileSync(path.join(ROOT, 'www/lib/origins/en.js'), 'utf8');
    const ids = [...built.matchAll(/^ {2}"([a-z0-9]+)":/gm)].map((m) => m[1]);
    ok(ids.length > 100, 'read the built list (' + ids.length + ' games)');
    const lost = ids.filter((id) => !src[id]);
    ok(lost.length === 0, 'every built origin has a top-level source entry (' + (lost.join() || 'none lost') + ')');
    const odd = Object.keys(src).filter((k) => Object.keys(src[k]).some((f) => !['wiki', 'text', 'ink'].includes(f)));
    ok(odd.length === 0, 'no entry carries another game inside it (' + (odd.join() || 'none') + ')');
  }
  return { testOriginsSync };
};
