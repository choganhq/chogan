// #1375: test browsers resolved Google hosts on every load and flooded the network's DNS.
module.exports = function (T) {
  const { ok, head, fs, path, os, spawnSync, ROOT } = T;
  return {
    testQuietChrome() {
      head('Test browsers look up nothing outside (#1375)');
      const tools = path.join(ROOT, 'tools');
      let launches = 0;
      for (const f of fs.readdirSync(tools).filter((n) => n.endsWith('.sh'))) {
        for (const line of fs.readFileSync(path.join(tools, f), 'utf8').split('\n')) {
          if (!/"\$CHROME" .*--/.test(line) || /^\s*(\[|#|command)/.test(line)) continue;
          launches++;
          ok(line.includes('"${QUIET[@]}"') || line.includes('--disable-background-networking'),
            f + ' starts Chrome with the quiet flags: ' + line.trim().slice(0, 60));
        }
      }
      ok(launches >= 8, 'the Chrome launches in tools/*.sh were found (' + launches + ')');

      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'quiet-'));
      try {
        const fake = path.join(tmp, 'chrome');
        const log = path.join(tmp, 'args');
        fs.writeFileSync(fake, '#!/usr/bin/env bash\nprintf "%s\\n" "$@" >> "' + log + '"\n', { mode: 0o755 });
        const script = path.join(tools, 'browser-check.sh');
        const lock = path.join(tmp, 'lock');
        // A fixed port was once another project's server, and Chrome was never started
        const port = spawnSync('python3', ['-c', 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1])'], { encoding: 'utf8' }).stdout.trim();
        const env = Object.assign({}, process.env, { PORT: port, CHOGAN_LOCK_FILE: lock });
        delete env.CHOGAN_TEST_LOCK;
        // Someone else holds the lock for longer than the run is given
        const held = spawnSync('flock', ['-o', lock, 'timeout', '4', 'bash', script, fake], { encoding: 'utf8', env, timeout: 15000 });
        ok(/waiting for another test run/.test(held.stdout || ''), 'a second browser check waits for the first');
        ok(!fs.existsSync(log), 'and starts no Chrome while it waits');
        // The fake page is empty, so the run fails; only the arguments matter here
        spawnSync('bash', [script, fake], { encoding: 'utf8', env, timeout: 60000 });
        const args = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n') : [];
        ok(args.includes('--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'), 'browser-check resolves no outside host');
        ok(args.includes('--disable-background-networking'), 'browser-check turns background networking off');
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    }
  };
};
