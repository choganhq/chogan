// Play reviews could only be read and answered by hand in Play Console (#2093).
// The script runs against a mock Play; the token is handed in, the JWT exchange is
// already covered by the main Play API group.
module.exports = function ({ ok, head, fs, path, ROOT }) {
  function testPlayReviews() {
    head('Google Play reviews');
    const http = require('http');
    const { execFile } = require('child_process');
    const script = path.join(ROOT, 'tools/play-api.sh');
    const y = fs.readFileSync(path.join(ROOT, '.github/workflows/play.yml'), 'utf8');
    ok(/options: \[check, upload, listing, promote, reviews, reply\]/.test(y), 'play.yml offers reviews and reply');
    ok(/REVIEW_ID: \$\{\{ inputs\.review_id \}\}/.test(y) && /REPLY_TEXT: \$\{\{ inputs\.reply_text \}\}/.test(y) && /run: bash tools\/play-api\.sh reply "\$REVIEW_ID" "\$REPLY_TEXT"$/m.test(y),
      'play.yml: review id and reply text reach the script through env only');
    let calls = [];
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        calls.push({ m: req.method, u: req.url, body });
        res.writeHead(200, { 'content-type': 'application/json' });
        if (req.method === 'GET') {
          return res.end(JSON.stringify({ reviews: [{ reviewId: 'rev-1', authorName: 'Secret Author', comments: [{ userComment: {
            text: 'Great game ##[add-mask]x', originalText: 'Super jeu', reviewerLanguage: 'fr', starRating: 5, appVersionName: '1.18.0',
            lastModified: { seconds: '1798761600' }, deviceMetadata: { productName: 'secretphone' } } }] }] }));
        }
        res.end(JSON.stringify({ result: { replyText: 'ok' } }));
      });
    });
    const run = (args) => new Promise((resolve) => {
      calls = [];
      execFile('bash', [script].concat(args), { env: Object.assign({}, process.env, { PLAY_TOKEN: 't', PLAY_API: 'http://127.0.0.1:' + server.address().port }) },
        (err, stdout, stderr) => resolve({ code: err ? err.code : 0, out: stdout + stderr }));
    });
    return new Promise((r) => server.listen(0, '127.0.0.1', r)).then(async () => {
      let r = await run(['reviews']);
      ok(r.code === 0 && calls.length === 1 && calls[0].m === 'GET' && /\/reviews\?/.test(calls[0].u), 'reviews: one read, no edit opened (' + r.code + ')');
      ok(['rev-1', '5★', 'fr', '1.18.0', '2027-01-01', 'Super jeu', 'Great game', 'no reply'].every((s) => r.out.indexOf(s) >= 0), 'reviews: id, stars, language, version, date and both texts are printed');
      ok(r.out.indexOf('rev-1') >= 0 && r.out.indexOf('Secret Author') < 0 && r.out.indexOf('secretphone') < 0, 'reviews: no author name or device in the public log');
      // the runner obeys "##[command]" anywhere in a log line, so a reviewer could drive it
      ok(r.out.indexOf('add-mask') >= 0 && r.out.indexOf('##[') < 0, 'reviews: review text cannot issue a runner command');
      r = await run(['reply', 'rev-1', 'Merci "beaucoup" !']);
      ok(r.code === 0 && calls.length === 1 && calls[0].u.endsWith('/reviews/rev-1:reply') && JSON.parse(calls[0].body).replyText === 'Merci "beaucoup" !', 'reply: the exact text goes to that review (' + r.code + ')');
      r = await run(['reply', 'rev-1', 'é'.repeat(351)]);
      ok(r.code === 2 && calls.length === 0, 'reply: over 350 characters is refused before any call (' + r.code + ')');
      r = await run(['reply', '../x', 'hi']);
      ok(r.code === 2 && calls.length === 0, 'reply: a review id with a path is refused (' + r.code + ')');
      server.close();
    });
  }
  return { testPlayReviews };
};
