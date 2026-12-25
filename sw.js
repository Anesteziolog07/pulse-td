'use strict';
// Весь код игры и графика находятся в одном HTML. Проверяем его до смены версии.
const release='4.23.10+529ef163';
const root=new URL('./',self.registration.scope).href;
const namespace='pulse-td-shell:'+new URL(root).pathname+':';
const cacheName=namespace+release;
const urls=['./','./manifest.webmanifest','./apple-touch-icon.png','./icon-192.png','./icon-512.png','./icon-maskable.png'].map(file=>new URL(file,root).href);

async function prepare(){
  const files=await Promise.all(urls.map(async url=>{
    const response=await fetch(url,{cache:'reload',credentials:'omit'});
    if(!response.ok||response.redirected)throw new Error('Сборка пока недоступна');
    const bytes=await response.arrayBuffer();
    if(url===root){
      const page=new TextDecoder().decode(bytes);
      if(!page.includes('<meta name="pulse-release" content="'+release+'">')||!page.trimEnd().endsWith('</html>'))throw new Error('Неполная сборка');
    }
    return [url,new Response(bytes,{headers:{'Content-Type':response.headers.get('Content-Type')}})];
  }));
  const cache=await caches.open(cacheName);
  await Promise.all(files.map(([url,response])=>cache.put(url,response)));
}
self.addEventListener('install',event=>event.waitUntil(prepare().then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await self.clients.claim();
  const old=(await caches.keys()).filter(key=>key.startsWith(namespace)&&key!==cacheName);
  await Promise.all(old.map(name=>caches.delete(name)));
})()));
self.addEventListener('message',event=>{
  if(event.data!=='pulse-status'||!event.ports[0])return;
  event.waitUntil((async()=>{
    let ready=false;
    try{
      const cache=await caches.open(cacheName);
      ready=!!(await cache.match(root));
      if(!ready){await prepare();ready=true;}
    }catch{}
    event.ports[0].postMessage({release,ready});
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  url.search='';url.hash='';
  const key=url.href===root+'index.html'?root:url.href;
  if(!urls.includes(key))return;
  event.respondWith((async()=>{
    try{
      const cached=await caches.match(key,{cacheName});
      if(cached)return cached;
    }catch{}
    return fetch(request);
  })());
});
