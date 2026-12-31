// Network first, so that new prices arrive at once; the saved copy serves when there is no connection.
const C='kedai-5',F=["./", "data.json", "engine.js", "icon-180.png", "icon-192.png", "icon-512.png", "icon-mask.png", "index.html", "manifest.webmanifest", "plex-hebrew-400.woff2", "plex-hebrew-600.woff2", "plex-hebrew-700.woff2", "plex-latin-400.woff2", "plex-latin-600.woff2", "plex-latin-700.woff2"];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F)))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('kedai-')&&x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request,k)))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||Response.error())))});
