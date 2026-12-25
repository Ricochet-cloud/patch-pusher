/* Patch Pusher — service worker (오프라인 셸 + 안드로이드 공유 대상) */
const SHELL_CACHE = 'pp-shell-v10';
const SHARE_CACHE = 'pp-share';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'patchlib.js', 'glossary.js', 'rules.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== SHARE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    e.respondWith(handleShare(e.request));
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // 네트워크 우선 → 업데이트가 바로 반영되고, 오프라인이면 캐시
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./')))
  );
});

async function handleShare(req) {
  const scope = self.registration.scope;
  try {
    const fd = await req.formData();
    const files = fd.getAll('patch').filter((f) => f && typeof f !== 'string');
    const text = String(fd.get('text') || '');
    const c = await caches.open(SHARE_CACHE);
    for (const k of await c.keys()) await c.delete(k);
    for (let i = 0; i < files.length; i++) {
      await c.put(new URL(`__share__/${i}`, scope).href, new Response(files[i], {
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Name': encodeURIComponent(files[i].name || 'shared.patch') },
      }));
    }
    await c.put(new URL('__share__/meta', scope).href, new Response(JSON.stringify({ count: files.length, text }), {
      headers: { 'Content-Type': 'application/json' },
    }));
  } catch (err) {
    // 실패해도 앱은 열어 줌
  }
  return Response.redirect(new URL('./?shared=1', scope).href, 303);
}
