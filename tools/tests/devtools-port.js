// Page tests read Chrome's port file as soon as it existed; a file seen before its
// first line was written gave an empty port and "fetch failed" (#1962).
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  function testDevToolsPortWait() {
    head('devtools port wait');
    const dir = path.join(ROOT, 'tools', 'tests');
    const users = fs.readdirSync(dir).filter((f) => f.endsWith('.js') && f !== 'devtools-port.js')
      .map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')])
      .filter(([, s]) => s.includes('DevToolsActivePort'));
    const early = users.filter(([, s]) => !s.includes("readFileSync(portFile, 'utf8').includes('\\n')")).map(([f]) => f);
    ok(users.length > 0 && !early.length, 'every page test waits for the whole port line (' + users.length + ' files)' +
      (early.length ? '; not: ' + early.join(', ') : ''));
  }
  return { testDevToolsPortWait };
};
