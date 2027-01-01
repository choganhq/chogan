/* سرویس‌ورکر چوگان — کش-اول، اسم کش گره‌خورده به نسخه.
   importScripts باعث می‌شود مرورگر با تغییر version.js سرویس‌ورکر را دوباره نصب کند. */
importScripts('./version.js');

// APP_BUILD فقط روی نسخه‌ی گیت‌هاب پیجز هست و ورک‌فلو انتشار آن را می‌گذارد.
// بدون آن، انتشار وب بین دو نسخه‌ی اندروید اسم کش را عوض نمی‌کرد و کاربرِ
// برگشته فایل‌های قدیمی را از کش می‌گرفت.
const CACHE = 'chogan-v' + self.APP_VERSION + (self.APP_BUILD ? '-' + self.APP_BUILD : '');

// پوسته‌ی اپ. فهرست بازی‌ها از games.json موقع نصب خوانده می‌شود
// تا اضافه کردن بازی جدید هیچ دستکاری‌ای در این فایل نخواهد.
const SHELL = [
  './',
  './index.html',
  './version.js',
  './games.json',
  './whatsnew.json',
  './whatsnew/ids.json',
  './whatsnew-next.json',
  './manifest.webmanifest',
  './favicon.svg',
  './privacy.html',
  './privacy-plus.html',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './lib/chogan.css',
  './lib/early.js',
  './lib/chogan.js',
  './lib/awards.js',
  './lib/origins/fa.js',
  './lib/origins/en.js',
  './lib/origins/pl.js',
  './lib/origins/fr.js',
  './lib/origins/ar.js',
  './lib/origins/hi.js',
  './lib/origins/ru.js',
  './lib/origins/pt.js',
  './lib/origins/it.js',
  './lib/origins/el.js',
  './lib/origins/ca.js',
  './lib/origins/zh.js',
  './lib/origins/de.js',
  './lib/origins/es.js',
  './lib/cue.js',
  './lib/season.js',
  './lib/pause.js',
  './fonts/vazirmatn-variable.woff2',
  './fonts/nunito-latin.woff2',
  './fonts/noto-devanagari.woff2',
  './fonts/nunito-cyrillic.woff2',
  './fonts/noto-greek.woff2',
  // Gem Flow left games.json for a mode of Gem Rows (#1916); its old address forwards there,
  // and a home-screen shortcut to it must also open offline
  './games/gemflow/index.html'
];

async function buildList() {
  const list = SHELL.slice();
  try {
    const res = await fetch('./games.json', { cache: 'no-store' });
    const data = await res.json();
    (data.games || []).forEach(function (g) {
      if (g.path) list.push('./' + g.path);
      if (g.icon) list.push('./' + g.icon);
      (g.files || []).forEach(function (f) { list.push('./' + f); });
    });
  } catch (e) {
    // اگر فهرست بازی‌ها نیامد، نصب شکست می‌خورد و مرورگر بعداً دوباره تلاش می‌کند.
    throw e;
  }
  // addAll rejects the whole install for one address listed twice, which froze every web
  // player on the previous build (2026-12-30)
  return Array.from(new Set(list));
}

// Every file comes from the network, not the browser's HTTP cache: GitHub Pages lets
// that cache keep a file ten minutes, so a deploy soon after another filled the new
// build's cache with the old games.json and the new game was missing (#482).
self.addEventListener('install', (event) => {
  event.waitUntil(
    buildList()
      .then((list) => caches.open(CACHE).then((c) => c.addAll(list.map((u) => new Request(u, { cache: 'reload' })))))
  );
});

// عمداً skipWaiting در نصب نیست: نسخه‌ی تازه منتظر می‌ماند تا صفحه به کاربر
// خبر بدهد و او خودش بزند. جای‌گزینی بی‌خبر یعنی صفحه زیر دست کاربر ریلود شود.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  // ignoreSearch لازم است: منو بازی‌ها را با ?daily=YYYY-MM-DD صدا می‌زند و
  // بدون این گزینه، درخواستِ چالش روزانه هیچ‌وقت با نسخه‌ی کش‌شده جور نمی‌شد
  // و آفلاین کاربر را به منو برمی‌گرداند.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(function () {
        // آفلاین و بیرون از کش: برای ناوبری، منو را بده
        if (req.mode === 'navigate') return caches.match('./index.html');
        throw new Error('offline');
      });
    })
  );
});
