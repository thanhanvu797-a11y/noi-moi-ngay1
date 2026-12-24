/*
 * sw.js — Service worker tự viết cho My Daily English (thay cho Workbox sinh tự động).
 *
 * Chiến lược:
 *  - Điều hướng (HTML): network-first → không có mạng thì trả bản index.html đã cache
 *    (app shell), không có nữa thì trang offline dự phòng trong file này.
 *  - fonts.css / fonts / icons / ảnh tĩnh: cache-first, bổ sung nền (stale-while-revalidate
 *    được thực hiện bằng cách trả cache ngay và cập nhật cache ở hậu cảnh cho fonts.css).
 *  - JS/CSS đã băm tên trong assets/: cache-first (vẫn kiểm tra MIME type để tránh cache HTML fallback).
 *  - Dữ liệu (.json/.webmanifest) và điều hướng HTML: network-first.
 *  - Chỉ xử lý GET cùng origin; bỏ qua request._ không cache được (range, consumer...).
 *
 * Mọi đường dẫn đều tính theo self.registration.scope nên chạy đúng ở root domain
 * lẫn subpath (ví dụ GitHub Pages /<repo>/).
 *
 * Khi phát hành bản mới: tăng CACHE_VERSION ở dưới — cache cũ theo phiên bản
 * trước sẽ tự bị xóa ở bước activate, người dùng không cần xóa tay.
 */
const CACHE_VERSION = 'mydailyenglish-v15-20261224-fixes-resources';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;
const CURRENT_CACHES = [STATIC_CACHE, RUNTIME_CACHE];

const SCOPE = new URL('./', self.registration.scope).href;
const url = (path) => new URL(path, SCOPE).href;

// Plugin trong vite.config.ts thay token này bằng danh sách JS/CSS thật của bản build
// (ví dụ ["./assets/index-AbC.js", ...]) để precache đầy đủ ngay lần cài đầu —
// offline mở lại được ngay cả khi service worker mới đăng ký ở lần tải đầu.
// Khi chạy dev (không qua build), token được thay bằng [] ở bước phục vụ nếu cần.
const PRECACHE_ASSETS = ["/assets/index-pAi7s9Df.css","/assets/index-d082be59.js","/assets/GoalsView-C-CCQzPV.js","/assets/PracticeView-CmPaLmLL.js","/assets/SpeakingHubView-VG27GL85.js","/assets/ShadowingView-5a9ee9b8.js","/assets/RoleplayView-E0Qzn5JM.js","/assets/MockExamView-BKH9GL6a.js","/assets/timer-BBedHGvz.js","/assets/RouletteView-CjKfIshk.js","/assets/heart-BoLniv1R.js","/assets/exam-BXcHOLQI.js","/assets/CustomTopicView-C9xDguyk.js","/assets/ForecastView-0f26091e.js","/assets/DubbingView-75214565.js","/assets/textDiff-CStoVR-_.js","/assets/audioMerge-DktNnNd1.js","/assets/AiEvaluationCard-DI63Lz12.js","/assets/VocabView-BYpT-yuz.js","/assets/keyboard-BVuzercO.js","/assets/square-C0535kJR.js","/assets/ProgressView-hBtP0hUf.js","/assets/chevron-up-0K6YqADx.js","/assets/award-DtsveqcH.js","/assets/RoadmapView-RwU5zuw1.js","/assets/repeat-BYmUMCRT.js","/assets/chevron-right-BYs7W04M.js","/assets/HistoryView-DxpPd0qs.js","/assets/rotate-ccw-clock-CGZ2D0qr.js","/assets/ErrorReviewView-DX0jPvRd.js","/assets/questions-CiN93Szr.js","/assets/SettingsView-497b6d3c.js","/assets/RemindersView-gjVqHzYw.js","/assets/StudyNotesView-BOAaQo1u.js","/assets/check-CKTdbmvp.js","/assets/WrappedView-ieCQoX15.js","/assets/circle-exclamation-point-DJUCmOyU.js","/assets/PrivacyView-DwZ7xJdA.js","/assets/ResourcesView-b900c693.js","/assets/graduation-cap-BYfwdGip.js","/assets/csv-CnmMvDrk.js","/assets/WordLookup-cOuLawQi.js","/assets/vocabLibrary-CkWq6T-x.js","/assets/audio-CwJSoTgo.js","/assets/ai-D4raxQG2.js","/assets/upload-54gp-rOH.js","/assets/triangle-exclamation-point-BBcOWHeR.js","/assets/pencil-BvVEaLri.js","/assets/save-DHYPLoPT.js","/assets/bookmark-plus-CTAm5pHQ.js","/assets/PageToc-DayHbZFN.js","/assets/trash-DOIA5OXG.js","/assets/plus-CXz85xrm.js","/assets/IntroView-9K0RnaC5.js","/assets/TermsView-CoXuaslW.js","/assets/ContactView-G3CtZ20X.js","/assets/arrow-left-KhWrbMCF.js","/assets/NotFoundView-D13M49YL.js"];

const CORE_PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/fonts.css',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-192.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

const OFFLINE_HTML = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>My Daily English — Ngoại tuyến</title></head>
<body style="font-family:system-ui,sans-serif;padding:2rem;line-height:1.6;color:#0f172a;background:#f8fafc">
<h1 style="font-size:1.25rem">Bạn đang ngoại tuyến</h1>
<p>Chưa tải được ứng dụng và cũng chưa có bản đã lưu trong bộ nhớ đệm.</p>
<p>Hãy kết nối lại mạng rồi tải lại trang — sau lần mở đầu tiên thành công, ứng dụng sẽ luyện được ngoại tuyến.</p>
</body></html>`;

// Kiểm tra phản hồi có đúng loại file không. Host SPA trả index.html cho đường dẫn
// thiếu (HTTP 200) — không được cache HTML dưới URL của file .js/.css, nếu không
// trình duyệt sẽ báo "MIME type text/html" và màn hình không tải được.
function isAssetContentOk(assetUrl, response) {
  if (!response || !response.ok) return false;
  let path = '';
  try {
    path = new URL(assetUrl).pathname;
  } catch {
    return true;
  }
  const ct = (response.headers.get('content-type') || '').toLowerCase();
  if (/\.css$/i.test(path)) return ct.includes('text/css');
  if (/\.js$/i.test(path)) return ct.includes('javascript') || ct.includes('ecmascript');
  return true;
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  const toPrecache = [...CORE_PRECACHE, ...PRECACHE_ASSETS.map((path) => url(path))];
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then(async (cache) => {
        // Cache TỪNG file thay cho cache.addAll ("tất cả hoặc không gì cả"):
        // một asset thiếu (vd icon đổi tên sau build lại) không được làm hỏng
        // toàn bộ precache — phần còn lại vẫn giúp app mở ngoại tuyến ngay,
        // runtime cache sẽ bổ sung các file còn thiếu khi dùng.
        // Với JS/CSS: bỏ qua phản hồi không đúng MIME (trang HTML fallback).
        const results = await Promise.allSettled(
          toPrecache.map(async (u) => {
            const res = await fetch(u, { cache: 'no-store' });
            if (!res || !res.ok) throw new Error(`HTTP ${res ? res.status : 'error'}`);
            if (!isAssetContentOk(u, res)) throw new Error('sai loại nội dung');
            await cache.put(u, res);
          }),
        );
        const failed = results.filter((r) => r.status === 'rejected').length;
        if (failed > 0) {
          console.warn(`[sw] Bỏ qua ${failed}/${toPrecache.length} file không precache được; sẽ bổ sung bởi runtime cache.`);
        }
      })
      .catch(() => undefined),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => !CURRENT_CACHES.includes(key)).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response && response.ok && !response.redirected) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response && (response.ok || response.type === 'opaque')) {
    cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let requestUrl;
  try {
    requestUrl = new URL(request.url);
  } catch {
    return;
  }
  if (requestUrl.origin !== self.location.origin) return;
  if (request.headers.has('range')) return;

  const path = requestUrl.pathname;

  // 1) Điều hướng trang (HTML): network-first, fallback app shell đã cache, cuối cùng trang offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      networkFirst(request, STATIC_CACHE).catch(async () => {
        const cache = await caches.open(STATIC_CACHE);
        return (
          (await cache.match(url('/'))) ||
          new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
        );
      }),
    );
    return;
  }

  // 2) Fonts chữ + icons + fonts.css: cache-first (fonts.css cũng được làm tươi ở hậu cảnh).
  if (
    /\.(woff2?|ttf|otf)$/i.test(path) ||
    path.includes('/fonts/') ||
    path.includes('/icons/') ||
    path.endsWith('/fonts.css')
  ) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request, { ignoreSearch: true, ignoreVary: true });
        if (cached) {
          if (path.endsWith('/fonts.css')) {
            // Làm tươi fonts.css ở hậu cảnh để lần mở sau luôn mới, nhưng lần này dùng cache.
            fetch(request)
              .then((r) => r && r.ok && caches.open(STATIC_CACHE).then((c) => c.put(request, r.clone())))
              .catch(() => undefined);
          }
          return cached;
        }
        return cacheFirst(request, STATIC_CACHE);
      })(),
    );
    return;
  }

  // 3) Dữ liệu (JSON/manifest): network-first như HTML.
  if (/\.(json|webmanifest)$/i.test(path)) {
    event.respondWith(networkFirst(request, RUNTIME_CACHE));
    return;
  }

  // 4) JS/CSS đã băm tên trong /assets/: cache-first (tải nhanh ngay cả mạng yếu),
  //     vẫn kiểm tra MIME type để không cache/phục vụ trang HTML fallback.
  if (/^\/assets\/.+\.(js|css)$/i.test(path)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        const cached = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
        if (cached && isAssetContentOk(request.url, cached)) return cached;
        const response = await fetch(request);
        if (isAssetContentOk(request.url, response) && !response.redirected) {
          cache.put(request, response.clone()).catch(() => undefined);
        }
        return response;
      })(),
    );
    return;
  }

  // 5) JS/CSS/ảnh còn lại ngoài /assets/: network-first để luôn lấy bản mới khi có mạng.
  if (/\.(js|css|png|jpg|jpeg|svg|ico|webp|avif)$/i.test(path)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        const isCode = /\.(js|css)$/i.test(path);
        try {
          const response = await fetch(request);
          if (!isCode || isAssetContentOk(request.url, response)) {
            if (response && response.ok && !response.redirected) {
              cache.put(request, response.clone()).catch(() => undefined);
            }
            return response;
          }
          const cached = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
          if (cached && isAssetContentOk(request.url, cached)) return cached;
          return response;
        } catch (error) {
          const cached = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
          if (cached && (!isCode || isAssetContentOk(request.url, cached))) return cached;
          throw error;
        }
      })(),
    );
  }
});
