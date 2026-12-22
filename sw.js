/*
 * sw.js — Service worker tự viết cho Nói Mỗi Ngày (thay cho Workbox sinh tự động).
 *
 * Chiến lược:
 *  - Điều hướng (HTML): network-first → không có mạng thì trả bản index.html đã cache
 *    (app shell), không có nữa thì trang offline dự phòng trong file này.
 *  - fonts.css / fonts / icons / ảnh tĩnh: cache-first, bổ sung nền (stale-while-revalidate
 *    được thực hiện bằng cách trả cache ngay và cập nhật cache ở hậu cảnh cho fonts.css).
 *  - JS/CSS đã băm tên trong assets/ + dữ liệu (.json/.webmanifest): stale-while-revalidate
 *    (HTML và dữ liệu luôn thử mạng trước theo đúng yêu cầu; riêng .json thử mạng trước).
 *  - Chỉ xử lý GET cùng origin; bỏ qua request._ không cache được (range, consumer...).
 *
 * Mọi đường dẫn đều tính theo self.registration.scope nên chạy đúng ở root domain
 * lẫn subpath (ví dụ GitHub Pages /<repo>/).
 *
 * Khi phát hành bản mới: tăng CACHE_VERSION ở dưới — cache cũ theo phiên bản
 * trước sẽ tự bị xóa ở bước activate, người dùng không cần xóa tay.
 */
const CACHE_VERSION = 'noimoiday-v9-20261222-security';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;
const CURRENT_CACHES = [STATIC_CACHE, RUNTIME_CACHE];

const SCOPE = new URL('./', self.registration.scope).href;
const url = (path) => new URL(path, SCOPE).href;

// Plugin trong vite.config.ts thay token này bằng danh sách JS/CSS thật của bản build
// (ví dụ ["./assets/index-AbC.js", ...]) để precache đầy đủ ngay lần cài đầu —
// offline mở lại được ngay cả khi service worker mới đăng ký ở lần tải đầu.
// Khi chạy dev (không qua build), token được thay bằng [] ở bước phục vụ nếu cần.
const PRECACHE_ASSETS = ["/assets/index-CQqKfS8f.css","/assets/index-C6hfVmO_.js","/assets/PracticeView--rHLRRGN.js","/assets/ShadowingView-BP82qevc.js","/assets/RoleplayView-f1Bq5ixA.js","/assets/MockExamView-D7Zkh8F0.js","/assets/timer-BN7xLgZG.js","/assets/RouletteView-jjOWauME.js","/assets/heart-DhBWNCXY.js","/assets/exam-r6u7UqMI.js","/assets/CustomTopicView-ZAaRVupY.js","/assets/ForecastView-BPRksbdg.js","/assets/DubbingView-C9OGRDa_.js","/assets/textDiff-CStoVR-_.js","/assets/audioMerge-DktNnNd1.js","/assets/AiEvaluationCard-YyZJs308.js","/assets/VocabView-B_9KHNLl.js","/assets/keyboard-bkHzNENP.js","/assets/shuffle-Dlhn1POF.js","/assets/square-B-HtsE-g.js","/assets/ProgressView-CNpbafWg.js","/assets/chevron-up-BeTlai1G.js","/assets/award-D2RnnLzq.js","/assets/RoadmapView-BjaPtgjM.js","/assets/repeat-Rlhi_Flz.js","/assets/HistoryView-NHJGvj28.js","/assets/rotate-ccw-clock-DZT6M2xq.js","/assets/ErrorReviewView-B1gthM1q.js","/assets/questions-CiN93Szr.js","/assets/SettingsView-PBKoO_6n.js","/assets/StudyNotesView-CWpUwbC6.js","/assets/check-B9kkMWto.js","/assets/WrappedView-DuDZLSu5.js","/assets/circle-exclamation-point-Dlb_Ph9G.js","/assets/PrivacyView-CScO803c.js","/assets/ResourcesView-Diz_NcQK.js","/assets/graduation-cap-D36F81Nm.js","/assets/csv-6TuP5RC5.js","/assets/WordLookup-DX_SSgMM.js","/assets/vocabLibrary-CkWq6T-x.js","/assets/audio-BjtENnty.js","/assets/ai-CCoAEayB.js","/assets/upload-D0xriRkF.js","/assets/triangle-exclamation-point-CHhd6qZY.js","/assets/plus-gotFKbwc.js","/assets/pencil-CDf21Bo2.js","/assets/save-EE4WJld8.js","/assets/bookmark-plus-K5qAGneF.js","/assets/trash-CIOrwMy3.js","/assets/IntroView-DoFqzZlK.js","/assets/TermsView-CayeKMTB.js","/assets/ContactView-g3DGRQLt.js","/assets/arrow-left-AQZPhfIY.js","/assets/NotFoundView-CYi0EgK_.js"];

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
<title>Nói Mỗi Ngày — Ngoại tuyến</title></head>
<body style="font-family:system-ui,sans-serif;padding:2rem;line-height:1.6;color:#0f172a;background:#f8fafc">
<h1 style="font-size:1.25rem">Bạn đang ngoại tuyến</h1>
<p>Chưa tải được ứng dụng và cũng chưa có bản đã lưu trong bộ nhớ đệm.</p>
<p>Hãy kết nối lại mạng rồi tải lại trang — sau lần mở đầu tiên thành công, ứng dụng sẽ luyện được ngoại tuyến.</p>
</body></html>`;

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
        const results = await Promise.allSettled(toPrecache.map((u) => cache.add(u)));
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

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  // Tra mọi cache (kể cả bản precache ở STATIC_CACHE) — không chỉ cache đích.
  const cached = await caches.match(request, { ignoreSearch: true, ignoreVary: true });
  const network = fetch(request)
    .then((response) => {
      if (response && response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => undefined);
  return cached || network;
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

  // 4) JS/CSS/ảnh còn lại: stale-while-revalidate (ghi vào STATIC_CACHE — cùng nơi precache —
  //     để offline dùng lại được ngay; cache này bị dọn theo CACHE_VERSION khi có bản mới).
  if (/\.(js|css|png|jpg|jpeg|svg|ico|webp|avif)$/i.test(path)) {
    event.respondWith(staleWhileRevalidate(request, STATIC_CACHE));
  }
});
