// Offline support: each version's files are cached together when it installs and
// served from that cache, so the app opens instantly (even offline) and never mixes
// files from two versions. A new version arrives as a new service worker: it
// downloads all of SHELL into its own cache (all or nothing), then waits until the
// page says to take over ('activate'): js/app.js shows that an update is ready
// and waits for the user to choose "Update now". The cache is named after the app version in
// js/version.js; bump that on release, and keep SHELL in step when files are
// added or removed.
importScripts('js/version.js');
const CACHE = 'worldatlas-' + self.WA_VERSION;
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'css/features.css', 'css/graph.css',
  'css/maps.css', 'js/app.js', 'js/auth.js', 'js/backgrounds.js', 'js/preview.js', 'js/contextmenu.js', 'js/picker.js', 'js/duplicates.js', 'js/views/duplicates.js', 'js/focus.js', 'js/scripts.js', 'js/dropzone.js', 'js/calendar.js', 'js/config.js', 'js/db.js', 'js/example.js',
  'js/guidance.js', 'js/icons.js', 'js/importer.js', 'js/mapview.js', 'js/markdown.js', 'js/prompts.js', 'js/relations.js', 'js/store.js', 'js/sync.js', 'js/syncfolder.js', 'js/worldfile.js', 'js/lightbox.js', 'js/templates.js',
  'js/ui.js', 'js/util.js', 'js/version.js', 'js/views/article.js', 'js/views/calendar.js', 'js/views/conflict.js', 'js/views/editor.js', 'js/views/tpleditor.js', 'js/versions.js',
  'js/views/graph.js', 'js/views/history.js', 'js/views/home.js', 'js/views/list.js', 'js/views/maps.js', 'js/views/prompts.js',
  'js/views/settings.js', 'js/views/timeline.js', 'js/views/tree.js', 'vendor/marked.min.js',
  'vendor/purify.min.js', 'vendor/live-editor.js', 'fonts/alegreya-latin-400-italic.woff2', 'fonts/alegreya-latin-400-normal.woff2',
  'fonts/alegreya-latin-700-italic.woff2', 'fonts/alegreya-latin-700-normal.woff2',
  'fonts/alegreya-sans-latin-400-italic.woff2', 'fonts/alegreya-sans-latin-400-normal.woff2',
  'fonts/alegreya-sans-latin-500-normal.woff2', 'fonts/alegreya-sans-latin-700-normal.woff2',
  'fonts/cormorant-garamond-latin-500-italic.woff2', 'fonts/cormorant-garamond-latin-500-normal.woff2',
  'fonts/cormorant-garamond-latin-600-normal.woff2', 'fonts/cormorant-garamond-latin-700-normal.woff2',
  'fonts/cedarville-cursive-latin-400-normal.woff2', 'fonts/kalam-latin-400-normal.woff2',
  'fonts/cormorant-garamond-latin-400-normal.woff2', 'fonts/cormorant-garamond-latin-400-italic.woff2',
  'fonts/alegreya-latin-500-normal.woff2', 'fonts/alegreya-latin-500-italic.woff2',
  'fonts/alegreya-sans-latin-300-normal.woff2', 'fonts/alegreya-sans-latin-300-italic.woff2',
  'assets/demo/map.svg', 'assets/demo/cover.svg', 'assets/demo/varenhold.svg', 'assets/demo/gloamwood.svg', 'assets/backgrounds/parchment.png', 'assets/backgrounds/noise.png', 'assets/edges/torn.png', 'assets/edges/mist.svg', 'js/edges.js', 'js/tables.js', 'js/statblocks.js', 'js/updates.js', 'js/book.js', 'js/views/book.js', 'css/book.css', 'css/print/base.css', 'css/print/tome.css', 'css/print/ink.css', 'css/print/app.css', 'vendor/paged.min.js', 'assets/print/parchment.jpg', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' bypasses the browser's HTTP cache, so a new version never
  // installs with stale copies of files from the previous one.
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
    .then(fromOldVersion)
    .then((old) => { if (old) return self.skipWaiting(); }));
});

// Pages before 1.59 never ask a waiting version to take over, so an update
// from one of those takes over by itself, as they expect.
const older = (a, b) => {
  const x = a.split(/[.-]/).map(Number), y = b.split(/[.-]/).map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
};
const fromOldVersion = async () => (await caches.keys())
  .filter((k) => k.startsWith('worldatlas-') && k !== CACHE)
  .some((k) => older(k.slice('worldatlas-'.length), '1.59.0'));

self.addEventListener('message', (e) => { if (e.data === 'activate') self.skipWaiting(); });

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('worldatlas-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Only handle our own static files; Microsoft login/Graph traffic goes straight to the network.
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // Update checks must always reach the network and never be cached.
  if (url.searchParams.has('check')) return;
  // Sign-in redirects come back as ./?code=… — serve the shell for any navigation.
  const key = req.mode === 'navigate' ? './' : req;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const cached = await cache.match(key, { ignoreSearch: req.mode === 'navigate' });
    if (cached) return cached;
    // Not part of the shell (or not cached yet): fetch it, and keep a copy for offline use.
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') cache.put(key, res.clone());
    return res;
  }));
});
