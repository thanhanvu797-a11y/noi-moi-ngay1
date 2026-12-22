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
const CACHE_VERSION = 'noimoiday-v8-20261222-swfix';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;
const CURRENT_CACHES = [STATIC_CACHE, RUNTIME_CACHE];

const SCOPE = new URL('./', self.registration.scope).href;
const url = (path) => new URL(path, SCOPE).href;

// Plugin trong vite.config.ts thay token này bằng danh sách JS/CSS thật của bản build
// (ví dụ ["./assets/index-AbC.js", ...]) để precache đầy đủ ngay lần cài đầu —
// offline mở lại được ngay cả khi service worker mới đăng ký ở lần tải đầu.
// Khi chạy dev (không qua build), token được thay bằng [] ở bước phục vụ nếu cần.
const PRECACHE_ASSETS = ["/assets/index-CQqKfS8f.css","/assets/index-B0wgzzYf.js","/assets/PracticeView-D_MhGgh4.js","/assets/ShadowingView-F7cCy1-f.js","/assets/RoleplayView-CnxQrfJ9.js","/assets/MockExamView-C7sfu2nE.js","/assets/timer-wIyzdQWh.js","/assets/RouletteView-UuKtt7_-.js","/assets/heart-4nQlicQQ.js","/assets/exam-CkM0xwrh.js","/assets/CustomTopicView-DEZ20zYO.js","/assets/ForecastView-C2cZ0OzO.js","/assets/DubbingView-CKMT7AZb.js","/assets/textDiff-CStoVR-_.js","/assets/audioMerge-DktNnNd1.js","/assets/AiEvaluationCard-3lpJ7CDt.js","/assets/VocabView-CX7VtvhH.js","/assets/keyboard-tas9EBRt.js","/assets/shuffle-DsgBjlBF.js","/assets/square-Kv0b9E9z.js","/assets/ProgressView-CE67bG2x.js","/assets/chevron-up-C1Z6vuad.js","/assets/award-DM9NzH9x.js","/assets/RoadmapView-_2mVXF0F.js","/assets/repeat-CL4CPLcg.js","/assets/HistoryView-BlxdmkHh.js","/assets/rotate-ccw-clock-Dmk8fYP8.js","/assets/ErrorReviewView-Dt96VJuo.js","/assets/questions-CiN93Szr.js","/assets/SettingsView-BwfF5bb1.js","/assets/StudyNotesView-DIRNgVAG.js","/assets/check-yBsTbaR2.js","/assets/WrappedView-CueW9jrQ.js","/assets/circle-exclamation-point-B1CHQhhT.js","/assets/PrivacyView-Db8GvGvW.js","/assets/ResourcesView-CxTHJakt.js","/assets/graduation-cap-vk0z6lZ3.js","/assets/csv-vAJDcQNP.js","/assets/WordLookup-Cu4LxYpV.js","/assets/vocabLibrary-CkWq6T-x.js","/assets/audio-hNeCJpZI.js","/assets/ai-Cf2Gt29q.js","/assets/upload-t0eWpXXN.js","/assets/triangle-exclamation-point-fdo4nM0g.js","/assets/plus-C17lOZ7d.js","/assets/pencil-CxYiyma5.js","/assets/save-BKtHrdiQ.js","/assets/bookmark-plus-DM_4IQyc.js","/assets/trash-Dl4agzBz.js","/assets/IntroView-DPgAidXk.js","/assets/TermsView-BQ--XwH6.js","/assets/ContactView-qoHP7nLk.js","/assets/arrow-left-B_2_URxD.js","/assets/NotFoundView-rE3YHuoC.js"];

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
