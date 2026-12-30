// The service worker installs everything with one Cache.addAll, and the browser rejects the
// whole call when an address is listed twice. Hatchling named its page and icon again under
// `files`, so no web player could update and new ones had no offline copy (2026-12-30).
'use strict';

module.exports = function (T) {
  const { ok, head, fs, path, vm } = T;

  async function testPrecacheList() {
    head('Service worker: the install list names every address once');
    const read = (f) => fs.readFileSync(path.join(T.ROOT, f), 'utf8');
    const games = JSON.parse(read('www/games.json'));
    const twice = (list) => [...new Set(list.filter((u, i) => list.indexOf(u) !== i))];
    async function listFor(data) {
      const handlers = {};
      let got = null;
      const self = { APP_VERSION: '0', addEventListener: (n, f) => { handlers[n] = f; } };
      vm.runInNewContext(read('www/sw.js'), {
        self, importScripts() {}, fetch: async () => ({ json: async () => data }),
        Request: function (u) { this.url = u; },
        caches: { open: async () => ({ addAll: async (l) => { got = l.map((r) => r.url); } }) }
      });
      let done;
      handlers.install({ waitUntil: (p) => { done = p; } });
      await done;
      return got;
    }
    const list = await listFor(games);
    ok(list.length > 100 && !twice(list).length, 'the shipped list has no address twice (' + list.length + '; ' + twice(list).join(', ') + ')');
    const doubled = await listFor({ games: [{ path: 'a.html', icon: 'a.svg', files: ['a.html', 'a.svg'] }] });
    ok(doubled.indexOf('./a.html') >= 0 && !twice(doubled).length, 'a doubled games.json entry cannot break the install');
  }

  return { testPrecacheList };
};
