'use strict';
module.exports = function (T) {
  const { ok, head, fs, path, ROOT } = T;
  // #1329: typing in the menu search scrolls the field to the top so the results show
  // below it; focusing it (a Tab through the menu) must not move the page
  function testMenuSearchScrolls() {
    head('Menu: typing a search brings the field to the top (#1329)');
    const html = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');
    const css = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.css'), 'utf8');
    const m = /searchIn\.addEventListener\('input', function \(\) \{([\s\S]*?)\n    \}\);/.exec(html);
    ok(!!m, 'the search field has its own input handler');
    const body = m ? m[1] : '';
    ok(/onSearch\(\)/.test(body) && /search\.scrollIntoView\(\{ block: 'start'/.test(body), 'the input handler filters, then scrolls the field to the top');
    ok(/if \(!fold\(query\)\) return;/.test(body), 'an emptied field does not scroll');
    // from below the field, Chrome's own caret scroll on the same key cut a smooth scroll
    // short and left the field 10px above the edge
    ok(/var still = r\.top < 0 \|\| r\.bottom > window\.innerHeight/.test(body) && /behavior: still \? 'auto' : 'smooth'/.test(body),
      'a field off screen jumps to the top instead of a smooth scroll');
    ok(!/searchIn\.addEventListener\('focus/.test(html), 'focusing the field does not scroll');
    ok(/\n\.ch-search \{ scroll-margin-top: calc\(var\(--safe-t\) \+ \d+px\); \}/.test(css), 'the field stops below the status bar');
    ok(/box\.classList\.toggle\('ch-cats__games--found', !!fold\(query\)\)/.test(html) && /\n\.ch-cats__games--found \{ min-height: calc\(100vh - \d+px\); \}/.test(css),
      'a short result list still leaves room to scroll the field up');
  }
  return { testMenuSearchScrolls };
};
