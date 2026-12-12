// The watcher must not be held back by a forgotten worktree (2026-12-11: one merged worktree made
// every hourly run skip for a day). Runs the real watch.sh against a throwaway repo and state folder.
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
module.exports = function (T) {
  const { ok, head, ROOT } = T;
  return {
    testWatchWorktree() {
      head('The watcher is not held back by a forgotten worktree');
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'watchwt-'));
      const sh = (cmd, cwd) => cp.execSync(cmd, { cwd, stdio: 'pipe', env: Object.assign({}, process.env, { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' }) }).toString();
      const repo = path.join(tmp, 'repo'), state = path.join(tmp, 'state'), bin = path.join(tmp, 'bin');
      fs.mkdirSync(repo); fs.mkdirSync(path.join(state, 'logs'), { recursive: true }); fs.mkdirSync(bin);
      sh('git init -q -b main && git commit -q --allow-empty -m init', repo);
      sh('git worktree add -q ../old -b old', repo);
      // a run past the gate stops at the missing remote or the GitHub checks (the script resets PATH, so the real gh may answer)
      fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
      let runs = 0;
      const run = () => {
        // a state folder per run: the script holds a lock in it, and a slow first run on CI left it held
        const st = path.join(tmp, 'state' + (++runs)); fs.mkdirSync(path.join(st, 'logs'), { recursive: true });
        const r = cp.spawnSync('bash', [path.join(ROOT, 'tools/watch/watch.sh')], { encoding: 'utf8',
          env: Object.assign({}, process.env, { FORCE: '1', GH_RETRY_WAIT: '0', WATCH_REPO: repo, WATCH_STATE: st, PATH: bin + ':' + process.env.PATH }) });
        return (r.stdout || '') + (r.stderr || '');
      };
      try {
        const long = Date.now() / 1000 - 6 * 3600;
        const idle = path.join(repo, '.git/worktrees/old');
        for (const f of ['index', 'HEAD', 'logs/HEAD']) { const p = path.join(idle, f); if (fs.existsSync(p)) fs.utimesSync(p, long, long); }
        const stale = run();
        ok(/gh failed|could not fast-forward|busy on GitHub/.test(stale) && !/worktree\(s\) touched/.test(stale), 'a worktree untouched for hours does not stop the watcher: ' + stale.trim().slice(0, 120));
        fs.utimesSync(path.join(idle, 'HEAD'), new Date(), new Date());
        const fresh = run();
        ok(/1 worktree\(s\) touched in the last 30 minutes/.test(fresh) && !/gh failed|could not fast-forward|busy on GitHub/.test(fresh), 'a worktree touched a minute ago still stops it: ' + fresh.trim().slice(0, 120));
      } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    }
  };
};
