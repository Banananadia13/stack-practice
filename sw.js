// Bump the shell revision on each release. Downloaded decks survive shell upgrades.
'use strict';
const SHELL='stack-practice-shell-31';
const ART='stack-practice-cards-v1';
const root=self.registration.scope;
const files=[
  'index.html','practice-cards.js','practice-engine.js?v=31','practice-rules.js?v=31','practice-strategy.js?v=31','practice-cpu.js?v=31','practice.js?v=31','qr.js?v=17','jsQR.js?v=17','local-table.js?v=18','combos.js?v=16','spellbook-worker.js?v=16','multiplayer.js?v=17','manifest.webmanifest','mark.svg','mat.svg','physical.svg','virtual.svg',
  'engine.js?v=31','table.js?v=25','table.css?v=23','preloaded.js?v=24','offline.js?v=24',
  'physical.html','upgrade.js','trackers.js','compact.js','battlefield.js',
  'effects.js','blockers.js','creature-editor.js','combat-rules.js','combat.js'
];
const paths=new Map(files.map(f=>[new URL(f,root).pathname,new URL(f,root).href]));
paths.set(new URL(root).pathname,new URL('index.html',root).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(SHELL);
  await cache.addAll(files.map(f=>new Request(new URL(f,root),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await self.clients.claim();
  for(const name of await caches.keys()){
    if(name.startsWith('stack-practice-shell-')&&name!==SHELL)await caches.delete(name);
  }
})()));
self.addEventListener('message',event=>{
  if(event.data!=='check-shell'||!event.ports[0])return;
  event.waitUntil((async()=>{
    const cache=await caches.open(SHELL);
    const keys=new Set((await cache.keys()).map(k=>k.url));
    const missing=files.map(f=>new URL(f,root).href).filter(url=>!keys.has(url));
    if(missing.length){
      try{await cache.addAll(missing.map(url=>new Request(url,{cache:'reload'})))}
      catch{event.ports[0].postMessage(false);return}
    }
    event.ports[0].postMessage(true);
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  const local=url.origin===self.location.origin&&paths.get(url.pathname);
  const image=request.destination==='image'&&/^https:\/\/(cards|c\d+)\.scryfall\.io\//.test(url.href);
  if(!local&&!image)return;
  event.respondWith((async()=>{
    let cached;
    try{
      const cache=await caches.open(local?SHELL:ART);
      cached=await cache.match(local||url.href,{ignoreVary:true});
    }catch{}
    return cached||fetch(request);
  })());
});
