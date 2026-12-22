/* IO Capital PWA service worker.
   Precaches the app shell (no data in it) under a versioned cache name. Pages (the app, the questionnaire, the client
   portal, the privacy page): network first, the cached copy of that same page when offline – each page is cached
   under its own address, never one in place of another. Other shell files: cache first. Anything that is not a
   same-origin GET of a shell file is left to the network and never cached (v9.2: any other in-scope page address falls
   back to the cached app only when the network fails, so the installed desktop window opens offline too): Google APIs, Supabase, alpha-engine, sign-in,
   fonts, the card renderer, and every data response. The data itself lives encrypted in IndexedDB.
   Push (Supabase mode, after the owner turned it on): the payload has counts only ({ t: "io", counts }), never names. */
const VERSION = '9.10-a1709ecd5b';
const CACHE = 'io-pwa-' + VERSION;
const SHELL = ["./","./index.html","./config.js?v=a1709ecd5b","./shim.js?v=a1709ecd5b","./app.js?v=a1709ecd5b","./manifest.webmanifest","./icons/icon-180.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./icons/bg-aurora.jpg","./icons/bg-aurora-wide.jpg","./icons/bg-space.jpg","./pages.css?v=a1709ecd5b","./qshared.js?v=a1709ecd5b","./q/","./q/q.js?v=a1709ecd5b","./portal/","./portal/portal.js?v=a1709ecd5b","./privacy.html"];
const PAGES = ["./","./q/","./portal/","./privacy.html"]; // shell pages: './', './q/', './portal/', './privacy.html'
const scopeUrl = (p) => new URL(p, self.registration ? self.registration.scope : self.location.href).href;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.indexOf('io-pwa-') === 0 && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// the shell page an address stands for ('./q/' for /q/ and /q/index.html), or '' when it is not one
function pageOf(url) {
  const u = new URL(url); u.hash = ''; u.search = '';
  for (const p of PAGES) {
    const base = scopeUrl(p);
    if (u.href === base) return p;
    if (base.endsWith('/') && u.href === base + 'index.html') return p;
  }
  return '';
}
// an app route under the scope: a path with no file name extension (/app/clients, /app/close/), not the public pages
// (q/, portal/); file addresses (other.html, data.json) stay with the network
function inAppScope(u) {
  const scope = scopeUrl('./');
  if (u.href.indexOf(scope) !== 0) return false;
  const rest = u.pathname.slice(new URL(scope).pathname.length);
  if (/^(q|portal)(\/|$)/.test(rest)) return false;
  return !/\.[A-Za-z0-9]{1,8}$/.test(rest.replace(/\/+$/, ''));
}
function isShell(url) { const u = new URL(url); u.hash = ''; return SHELL.some((p) => scopeUrl(p) === u.href); }
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Google, Supabase, alpha-engine, fonts, CDN: straight to the network, never cached
  const page = pageOf(req.url);
  if (page) {
    const key = scopeUrl(page);
    e.respondWith(fetch(req.url, { cache: 'no-store', credentials: 'same-origin' }).then((res) => {
      if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); }
      return res;
    }).catch(() => caches.open(CACHE).then((c) => c.match(key)).then((r) => r || new Response('אין חיבור לרשת', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))));
    return;
  }
  if (req.mode === 'navigate') {
    // v9.2: another address inside the app's scope (an old link, a shortcut the browser rewrote, a link opened in the
    // installed window): the network as is, and only when that fails the cached app (index.html), so the desktop and
    // phone app still open offline. Never for the questionnaire or the portal (each serves only its own page), never cached.
    if (!inAppScope(url)) return;
    e.respondWith(fetch(req).catch(() => caches.open(CACHE).then((c) => c.match(scopeUrl('./'))).then((r) => r || new Response('אין חיבור לרשת', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))));
    return;
  }
  if (!isShell(req.url)) return; // not part of the shell: not cached
  e.respondWith(caches.open(CACHE).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => { if (res && res.ok && res.type === 'basic') c.put(req, res.clone()); return res; }))));
});

// the same keys as backend push_core.COUNT_KEYS
const COUNT_TEXT = { leads: 'פניות מדף הנחיתה', questionnaires: 'שאלונים חדשים', whatsapp: 'הודעות וואטסאפ', tasks: 'משימות', meetings: 'פגישות', exceptions: 'חריגות', mail: 'מיילים', backup: 'גיבוי' };
self.addEventListener('push', (e) => {
  let j = {};
  try { j = e.data ? e.data.json() : {}; } catch (err) { j = {}; }
  const c = (j && j.t === 'io' && j.counts && typeof j.counts === 'object') ? j.counts : {};
  const parts = Object.keys(COUNT_TEXT).filter((k) => +c[k] > 0).map((k) => (+c[k]) + ' ' + COUNT_TEXT[k]);
  e.waitUntil(self.registration.showNotification('IO Capital', { body: parts.length ? 'חדש: ' + parts.join(' · ') : 'יש עדכון חדש', tag: 'io-push', renotify: true, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', lang: 'he', dir: 'rtl' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const home = scopeUrl('./');
    const w = list.find((c) => c.url.indexOf(home) === 0 && pageOf(c.url) === './');
    return w ? w.focus() : self.clients.openWindow(home);
  }));
});
