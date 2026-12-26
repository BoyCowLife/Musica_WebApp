/* Uso offline. Cambia il numero quando pubblichi una nuova versione. */
const CACHE='musica-webapp-v2';
const FILES=['./','./index.html','./style.css','./music.js','./core.js','./trainer.js','./sections.js','./games.js','./main.js','./manifest.json','./icon-180.png','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('musica-webapp-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
/* Prima la rete, così gli aggiornamenti arrivano subito; la copia salvata serve offline */
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();e.waitUntil(caches.open(CACHE).then(x=>x.put(e.request,c)))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('./index.html'):Response.error()))));
});
