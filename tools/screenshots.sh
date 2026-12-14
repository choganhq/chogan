#!/usr/bin/env bash
# Takes the F-Droid and Google Play metadata screenshots with headless Chrome.
# Output goes straight into fastlane/metadata/android/*/images/phoneScreenshots/.
# Usage: tools/screenshots.sh
set -euo pipefail

# Headless Chrome looks up Google update and sign-in hosts on every fresh profile; many runs
# flooded the network's DNS (#1375). These pages are local, so nothing else is resolved.
QUIET=(--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1" --disable-background-networking --disable-component-update --no-first-run)
cd "$(dirname "$0")/.."

CHROME="${CHROME:-$(command -v google-chrome || command -v chromium || command -v chromium-browser || true)}"
if [ -z "$CHROME" ]; then echo "Chrome not found"; exit 1; fi
PORT="${PORT:-8770}"
# IOS=1 takes only the App Store set (#1110): 430x932 at 3x is 1290x2796, a size App Store
# Connect accepts for the 6.9-inch slot; Play's 1080x2160 is refused there.
WIN=450,900; DPR=2.4
# IOS=ipad takes the 13-inch iPad set, which an app that runs on iPad must have (#1476).
if [ -n "${IOS:-}" ]; then WIN=430,932; DPR=3; LANGS="${LANGS:-en}"; fi
if [ "${IOS:-}" = ipad ]; then WIN=1032,1376; DPR=2; fi
OUT=$(mktemp -d)

# Temporary page: sets a few storage keys so the screenshots show a used app,
# not an empty one, then goes to the target page.
cat > www/_shot.html <<'HTML'
<!doctype html><meta charset=utf-8><title>shot</title>
<script>
var p = new URLSearchParams(location.search);
['tower-defence','sudoku','minesweeper','dots','hokm','eightball','airhockey','chess'].forEach(function(g){
  try { localStorage.setItem('chogan.'+g+'.tutSeen','true'); } catch(e){}
});
// The welcome screen would cover every shot unless asked for explicitly
try { if (!p.get('welcome')) localStorage.setItem('chogan.app.welcomeSeen','true'); } catch(e){}
// The web install bar (#557) would sit on every menu shot of a store page for the app
try { localStorage.setItem('chogan.app.installNo','true'); } catch(e){}
try {
  localStorage.setItem('chogan.app.settings', JSON.stringify({lang:p.get('lang')||'fa',theme:p.get('theme')||'light',sfx:true,music:true,haptics:true}));
  localStorage.setItem('chogan.app.coins','245');
  localStorage.setItem('chogan.app.league', JSON.stringify({season:'2026-08-29',tier:2,points:412,history:[],lastResult:null}));
  localStorage.setItem('chogan.app.counters', JSON.stringify({coinsEarned:640,dailyDone:12}));
  localStorage.setItem('chogan.app.stats', JSON.stringify({plays:37,timeMs:5400000,byGame:{'tower-defence':{plays:12,wins:6,timeMs:2400000,best:{wave:20}},'sudoku':{plays:14,wins:11,timeMs:2100000,best:{'time-medium':412000}},'minesweeper':{plays:7,wins:5,timeMs:600000,best:{'time-medium':233000}},'dots':{plays:4,wins:3,timeMs:300000,best:{margin:7}}},daily:{},streak:{count:5,best:9,last:new Date().toISOString().slice(0,10)}}));
  localStorage.setItem('chogan.app.achievements', JSON.stringify({'first-play':1,'play-10':1,'sd-win':1,'ms-win':1,'dt-win':1,'td-win':1,'streak-3':1,'coins-100':1,'sampler':1,'daily-1':1,'tier-silver':1}));
} catch(e){}
location.replace(p.get('to'));
</script>
HTML

# Google Play's feature graphic (1024×500), drawn from the app's own icon and the
# first eight game icons so it never drifts from what the app looks like (#163)
cat > www/_feature.html <<'HTML'
<!doctype html><meta charset=utf-8><title>feature</title>
<link rel="stylesheet" href="lib/chogan.css">
<style>
  html, body { margin: 0; width: 1024px; height: 500px; overflow: hidden; }
  body { background: linear-gradient(135deg, #FBF6EF 0%, #F6E3D6 100%); font-family: Vazirmatn, system-ui, sans-serif;
    display: flex; align-items: center; gap: 48px; padding: 0 64px; box-sizing: border-box; }
  .logo { width: 168px; height: 168px; border-radius: 40px; box-shadow: 0 12px 32px rgba(120, 70, 40, .18); }
  h1 { margin: 0; font-size: 72px; line-height: 1; color: #2B2622; letter-spacing: -1px; }
  h1 span { font-size: 56px; margin-inline-start: 18px; color: #E07A5F; }
  p { margin: 14px 0 26px; font-size: 26px; color: #5C524A; }
  .games { display: grid; grid-template-columns: repeat(8, 56px); gap: 12px; }
  .games img { width: 56px; height: 56px; border-radius: 14px; background: #fff; box-shadow: 0 4px 12px rgba(120, 70, 40, .12); }
</style>
<img class="logo" src="icon-512.png" alt="">
<div>
  <h1>Chogan<span>چوگان</span></h1>
  <p>Short, finishable games. Free, offline, no ads.</p>
  <div class="games" id="g"></div>
</div>
<script>
fetch('games.json').then(function (r) { return r.json(); }).then(function (d) {
  d.games.slice(0, 8).forEach(function (g) { var i = new Image(); i.src = g.icon; document.getElementById('g').appendChild(i); });
});
</script>
HTML

python3 -m http.server "$PORT" -d www --bind 127.0.0.1 >/dev/null 2>&1 &
SRV=$!
cleanup() { kill $SRV 2>/dev/null || true; rm -f www/_shot.html www/_feature.html www/_tvbanner.html; }
trap cleanup EXIT
sleep 1

shot() {
  "$CHROME" "${QUIET[@]}" --headless --disable-gpu --no-sandbox --hide-scrollbars \
    --force-prefers-reduced-motion \
    --virtual-time-budget=8000 --window-size="$WIN" --force-device-scale-factor="$DPR" \
    --screenshot="$OUT/$4/$1.png" \
    "http://127.0.0.1:$PORT/_shot.html?theme=$3&lang=$4${5:+&welcome=1}&to=$2" >/dev/null 2>&1
  echo "  $4/$1.png"
}

# Each language gets its own screenshots; a Persian UI inside the English
# metadata only confuses people. 450×900 at 2.4 gives 1080×2160, exactly the
# 2:1 Google Play allows; 440 wide gave 1056×2160, which Play rejects (#163).
TODAY=$(date +%Y-%m-%d)
# LANGS picks some languages, e.g. LANGS=pl for a new store listing without
# re-shooting (and re-committing) every other one
LANGS="${LANGS:-fa en zh de es pl fr ar hi ru pt it el ca}"
for lang in $LANGS; do
  mkdir -p "$OUT/$lang"
  # the menu, then one game of each kind (cards, table physics, a neon arcade game,
  # board, puzzle, strategy): the first set showed only the four oldest games, and
  # a store page six weeks and forty games later still looked like that (#536)
  shot 1 "index.html" light "$lang"
  shot 2 "games%2Fhokm%2Findex.html" light "$lang"
  shot 3 "games%2Feightball%2Findex.html" light "$lang"
  shot 4 "games%2Fairhockey%2Findex.html" dark "$lang"
  shot 5 "games%2Fchess%2Findex.html" light "$lang"
  shot 6 "games%2Fsudoku%2Findex.html%3Fdaily%3D$TODAY" light "$lang"
  shot 7 "games%2Ftower-defence%2Findex.html" light "$lang"
  shot 8 "index.html" dark "$lang"
done

if [ -n "${IOS:-}" ]; then
  for lang in $LANGS; do
    dir="fastlane/metadata/ios/${lang/en/en-US}/screenshots"
    [ "$IOS" = ipad ] && dir="$dir/ipad"
    mkdir -p "$dir" && rm -f "$dir"/*.png && cp "$OUT/$lang"/*.png "$dir/"
    # the repository takes no file over 1 MB, and a neon iPad page is; recompressed losslessly
    for f in "$dir"/*.png; do
      [ "$(stat -c %s "$f")" -lt 900000 ] || { ffmpeg -v error -y -i "$f" -compression_level 9 -pred mixed "$f.tmp.png" && mv "$f.tmp.png" "$f"; }
    done
  done
  echo "App Store screenshots placed in fastlane/metadata/ios/"
  exit 0
fi

copy_to() {
  [ -d "$OUT/$2" ] || return 0
  dir="fastlane/metadata/android/$1/images/phoneScreenshots"
  mkdir -p "$dir"
  rm -f "$dir"/*.png
  cp "$OUT/$2"/*.png "$dir/"
}
copy_to fa fa
copy_to en-US en
copy_to zh-CN zh
copy_to de-DE de
copy_to es-ES es
copy_to pl-PL pl
copy_to fr-FR fr
copy_to ar ar
copy_to hi-IN hi
copy_to ru-RU ru
copy_to pt-BR pt
copy_to it-IT it
copy_to el-GR el
copy_to ca ca
mkdir -p fastlane/metadata/android/en-US/images
"$CHROME" "${QUIET[@]}" --headless --disable-gpu --no-sandbox --hide-scrollbars --virtual-time-budget=5000 \
  --window-size=1024,500 --screenshot="fastlane/metadata/android/en-US/images/featureGraphic.png" \
  "http://127.0.0.1:$PORT/_feature.html" >/dev/null 2>&1
echo "  en-US/images/featureGraphic.png"

# Android TV listing (#1585): Play wants a 1280x720 banner and at least one 16:9 TV
# screenshot (1920x1080) in every listing before the TV form factor can be opted into.
cat > www/_tvbanner.html <<'HTML'
<!doctype html><meta charset=utf-8><title>tv</title>
<link rel="stylesheet" href="lib/chogan.css">
<style>
  html, body { margin: 0; width: 1280px; height: 720px; overflow: hidden; }
  body { background: linear-gradient(135deg, #FBF6EF 0%, #F6E3D6 100%); font-family: Vazirmatn, system-ui, sans-serif;
    display: flex; align-items: center; justify-content: center; gap: 64px; box-sizing: border-box; }
  .logo { width: 260px; height: 260px; border-radius: 60px; box-shadow: 0 16px 40px rgba(120, 70, 40, .2); }
  h1 { margin: 0; font-size: 120px; line-height: 1; color: #2B2622; letter-spacing: -2px; }
  h1 span { display: block; font-size: 84px; margin-top: 10px; color: #E07A5F; }
  p { margin: 22px 0 0; font-size: 34px; color: #5C524A; }
</style>
<img class="logo" src="icon-512.png" alt="">
<div><h1>Chogan<span>&#x0686;&#x0648;&#x06AF;&#x0627;&#x0646;</span></h1><p>Short, finishable games. Free, offline, no ads.</p></div>
HTML
"$CHROME" "${QUIET[@]}" --headless --disable-gpu --no-sandbox --hide-scrollbars --virtual-time-budget=5000 \
  --window-size=1280,720 --screenshot="$OUT/tvBanner.png" "http://127.0.0.1:$PORT/_tvbanner.html" >/dev/null 2>&1
for lang in $LANGS; do
  mkdir -p "$OUT/tv-$lang"
  "$CHROME" "${QUIET[@]}" --headless --disable-gpu --no-sandbox --hide-scrollbars --force-prefers-reduced-motion \
    --virtual-time-budget=8000 --window-size=1920,1080 --force-device-scale-factor=1 \
    --screenshot="$OUT/tv-$lang/1.png" "http://127.0.0.1:$PORT/_shot.html?theme=dark&lang=$lang&to=index.html" >/dev/null 2>&1
  d=fastlane/metadata/android/$(case $lang in en) echo en-US;; zh) echo zh-CN;; de) echo de-DE;; es) echo es-ES;; pl) echo pl-PL;; fr) echo fr-FR;; hi) echo hi-IN;; ru) echo ru-RU;; pt) echo pt-BR;; it) echo it-IT;; el) echo el-GR;; *) echo "$lang";; esac)/images
  mkdir -p "$d/tvScreenshots" && rm -f "$d/tvScreenshots"/*.png && cp "$OUT/tv-$lang/1.png" "$d/tvScreenshots/1.png"
  cp "$OUT/tvBanner.png" "$d/tvBanner.png"
  echo "  $lang TV banner and screenshot"
done
echo "Screenshots taken per language and placed in the metadata"
