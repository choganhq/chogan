#!/usr/bin/env bash
# Opens the menu and every game in headless Chrome and reports console errors.
# Usage: tools/browser-check.sh [path to Chrome]
#
# Exit 0: every listed page loaded without errors.
# Exit 1: at least one page errored or came back empty, or fewer pages were
#   checked than listed.
# Exit 2: cannot test. A missing Chrome used to "skip" with exit 0, and an
#   unreadable games.json left the page list empty and printed success without
#   checking a single page. Both were green (#53).
set -uo pipefail

# Headless Chrome looks up Google update and sign-in hosts on every fresh profile; many runs
# flooded the network's DNS (#1375). These pages are local, so nothing else is resolved.
QUIET=(--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1" --disable-background-networking --disable-component-update --no-first-run)
cd "$(dirname "$0")/.."

cannot() { echo "browser-check: cannot test: $1" >&2; exit 2; }

CHROME="${1:-$(command -v google-chrome || command -v chromium || command -v chromium-browser || true)}"
[ -n "$CHROME" ] || cannot "Chrome or Chromium not found"
[ -x "$CHROME" ] || command -v "$CHROME" >/dev/null 2>&1 || cannot "Chrome is not executable at this path: $CHROME"

# The page list is built before the server starts, so its failure leaves nothing half-started
if ! PAGES=$(python3 -c "
import json, sys
d = json.load(open('www/games.json'))
games = d.get('games') or []
if not games:
    sys.exit('games.json lists no games')
print('index.html')
for g in games:
    print(g['path'])
" 2>&1); then
  cannot "Could not build the page list from www/games.json: $(printf '%s' "$PAGES" | tail -n 1)"
fi
EXPECTED=$(printf '%s\n' "$PAGES" | grep -c .)
[ "$EXPECTED" -ge 2 ] || cannot "Page list is shorter than the menu plus one game ($EXPECTED) — check games.json"

# One test run at a time on a machine: several at once, each already using every core,
# took the load on a 4-core host past 50 (#1375). tools/test.js takes the same lock and
# sets CHOGAN_TEST_LOCK so the runs it starts itself don't wait for their parent.
if [ -z "${CHOGAN_TEST_LOCK:-}" ] && command -v flock >/dev/null 2>&1; then
  exec 9>>"${CHOGAN_LOCK_FILE:-/tmp/chogan-tests.lock}"
  flock -n 9 || { echo "browser-check: waiting for another test run to finish"; flock 9; }
fi

PORT="${PORT:-8731}"
python3 -m http.server "$PORT" -d www --bind 127.0.0.1 >/dev/null 2>&1 9>&- &
SRV=$!
TMP=$(mktemp -d)
trap 'kill $SRV 2>/dev/null; rm -rf "$TMP"' EXIT
sleep 1
kill -0 "$SRV" 2>/dev/null || cannot "Local server did not start on port $PORT"

# A Chrome that never exits held the CI job for 18 minutes with no output (#581), and
# with no limit it would have held it for GitHub's six hours. Each load gets LIMIT
# seconds and one retry; a page that hangs twice fails the run by name.
LIMIT="${CHROME_TIMEOUT:-60}"
load() {
  timeout -k 5 "$LIMIT" "$CHROME" "${QUIET[@]}" --headless --disable-gpu --no-sandbox --enable-logging=stderr --log-level=0 \
    --virtual-time-budget=6000 --window-size=420,900 \
    --dump-dom "http://127.0.0.1:$PORT/$1" >"$TMP/dom.html" 2>"$2"
}

FAIL=0
CHECKED=0
for p in $PAGES; do
  ERR="$TMP/$(echo "$p" | tr '/' '_').log"
  load "$p" "$ERR"; RC=$?
  if [ "$RC" = 124 ] || [ "$RC" = 137 ]; then
    echo "Page $p did not finish loading within ${LIMIT}s, trying once more"
    load "$p" "$ERR"; RC=$?
  fi
  if [ "$RC" = 124 ] || [ "$RC" = 137 ]; then
    echo "Page $p did not finish loading within ${LIMIT}s, twice"
    FAIL=1
    CHECKED=$((CHECKED + 1))
    continue
  fi
  BAD=$(grep -E "CONSOLE" "$ERR" | grep -viE "MARK-|Download the React|favicon" | grep -iE "uncaught|error|failed|refused|denied" || true)
  SIZE=$(wc -c < "$TMP/dom.html")
  if [ -n "$BAD" ]; then
    echo "Error in $p:"
    echo "$BAD" | sed 's/^/    /' | head -8
    FAIL=1
  elif [ "$SIZE" -lt 400 ]; then
    echo "Page $p came back almost empty ($SIZE bytes)"
    FAIL=1
  else
    echo "ok  $p  (${SIZE} bytes rendered)"
  fi
  CHECKED=$((CHECKED + 1))
done

if [ "$CHECKED" -ne "$EXPECTED" ]; then
  echo "browser-check: did not finish: $CHECKED of $EXPECTED pages" >&2
  exit 1
fi
if [ "$FAIL" = 0 ]; then echo "All pages loaded without console errors ($CHECKED of $EXPECTED)"; fi
exit $FAIL
