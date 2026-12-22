// Exercise the actual worker handlers, including an offline restart, without
// requiring network access, a user's decks or external image services.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const load=name=>fs.readFileSync(__dirname+'/../'+name,'utf8');
const root='https://example.org/stack-practice/';
const stores=new Map();
let connected=true;
const caches={
  open:async name=>{
    if(!stores.has(name))stores.set(name,new Map());
    const cache=stores.get(name);
    return {
      addAll:async reqs=>reqs.forEach(req=>{
        if(!connected)throw Error("Offline");
        const path=req.url.slice(root.length).split('?')[0];
        cache.set(req.url,new Response(load(path)));
      }),
      keys:async()=>Array.from(cache.keys()).map(url=>new Request(url)),
      match:async key=>cache.get(key)?.clone(),
      put:async (key,value)=>cache.set(key,value),
      delete:async key=>cache.delete(key)
    };
  },
  keys:async()=>[...stores.keys()],
  delete:async k=>stores.delete(k)
};
const handlers={};
const self={
  registration:{scope:root},location:new URL(root),skipWaiting:async()=>{},
  clients:{claim:async()=>{}},addEventListener:(k,f)=>handlers[k]=f
};
async function runWorker(){
  vm.runInNewContext(load('sw.js'),{self,Request,URL,caches,fetch:()=>{throw Error('No network')}});
}
async function dispatch(k,props={}){
  let pending;
  handlers[k]({...props,waitUntil:p=>pending=p,respondWith:p=>pending=p});
  return await pending;
}
const get=(url,destination='document')=>dispatch('fetch',{request:{url,method:'GET',destination}});
const meta=new Map();
const storage={getItem:k=>meta.get(k)||null,setItem:(k,v)=>meta.set(k,v)};
const missing='https://cards.scryfall.io/test/back.jpg';
let broken=true,fetches=0;
function testUI(){
  const app=vm.createContext({
    Table:require('../engine'),localStorage:storage,location:{hash:''},navigator:{onLine:true},window:{},caches,
    AbortSignal,Response,console,setTimeout,clearTimeout,
    document:{querySelector:()=>null},toast:()=>{},
    fetch:async url=>{
      fetches++;
      if(broken&&url===missing)return new Response(null,{status:502});
      return new Response('fixture',{headers:{'content-type':'image/jpeg'}});
    },
    Image:class {async decode(){assert.equal(await (await get(this.src,'image')).text(),'fixture');this.naturalWidth=488}}
  });
  const code=load('table.js');
  const input=code.slice(code.indexOf('function read('),code.indexOf('const modal='))+
    code.slice(code.indexOf('let decks='),code.indexOf('const sample='))+
    code.slice(code.indexOf('let loading='),code.indexOf('const labels='))+
    'const sample={id:"demo"},$=()=>null,lookup=id=>decks.find(d=>d.id===id);';
  vm.runInContext(input+load('offline.js'),app);
  return s=>vm.runInContext(s,app);
}
(async()=>{
  await runWorker();
  await dispatch('install');await dispatch('activate');
  const Table=require('../engine');
  const list=process.argv[2]?Table.parse(fs.readFileSync(process.argv[2],'utf8')).list:
    [{name:'A'},{name:'B'},{name:'B'},{name:'C'}];
  const decks=[{name:'Test',list,id:'a'},{name:'Duplicate',list:list.slice(-1),id:'b'}];
  const refs={};
  for(const c of list){
    const key=[c.name,c.set,c.number].join('|');
    refs[key]={faces:['https://cards.scryfall.io/test/'+encodeURIComponent(key)+'.jpg'],type:'Creature',text:'Test text'};
  }
  Object.values(refs)[0].faces.push(missing);
  meta.set('sp2.decks',JSON.stringify(decks));meta.set('sp2.refs',JSON.stringify(refs));
  const run=testUI();
  await run('shell=true;saveOffline()');
  assert.equal(run('statusOf(decks[0]).ready'),false);
  assert.equal(fetches,Object.keys(refs).length+1);
  broken=false;
  await run('saveOffline()');
  assert.equal(fetches,Object.keys(refs).length+2,'retry downloads only missing face');
  assert.equal(run('statusOf(decks[0]).ready'),true);
  connected=false;
  await runWorker(); // Fresh worker, same storage. All outgoing requests throw.
  const fresh=testUI();
  await fresh('navigator.onLine=false;inventory()');
  assert(fresh('decks.every(d=>statusOf(d).ready)'));
  assert.equal(fresh('data[K(decks[0].list[0])].text'),'Test text');
  assert.equal(fresh('cleanLists({format:"stack-practice-1",decks})[0].list.length'),list.length);
  assert.throws(()=>fresh('cleanLists({format:"other"})'));
  const index=await (await get(root+'?v=6')).text();
  assert(index.includes('id="app"'));
  for(const page of [index,await (await get(root+'physical.html')).text()]){
    for(const [,file] of page.matchAll(/(?:href|src)="([^"]+)"/g)){
      assert((await get(new URL(file,root).href)).ok,file);
    }
  }
  for(const item of Object.values(refs)){
    for(const face of item.faces)assert.equal(await (await get(face,'image')).text(),'fixture');
  }
  let ready;const check=async()=>dispatch('message',{data:'check-shell',ports:[{postMessage:v=>ready=v}]});
  await check();assert(ready);
  stores.get([...stores.keys()].find(k=>k.includes('shell'))).delete(root+'physical.html');
  await check();assert(!ready);
  connected=true;await check();assert(ready);
  meta.clear();
  const pack=testUI();
  pack(load('preloaded.js')+';const sheet={open:false};function home(){};checkShell=async()=>true;');
  await pack('loadStarterDecks(false)');
  assert.equal(pack('decks.length'),11);
  assert.equal(pack('decks.flatMap(d=>d.list).length'),1106);
  pack('for(const d of decks)for(const c of d.list)data[K(c)]={type:"Artifact",faces:["https://cards.scryfall.io/test/pack-"+encodeURIComponent(K(c))+".jpg"]};save("refs",data)');
  await pack('scanOffline()');
  assert(pack('decks.every(d=>statusOf(d).ready)'));
  connected=false;
  const reboot=testUI();
  await reboot('navigator.onLine=false;inventory()');
  assert(reboot('decks.length===11&&decks.every(d=>statusOf(d).ready)'));
  console.log('Default pack automatic caching and offline reboot passed');
  console.log('Offline launch, both modes, '+list.length+' cards, transfer, deduplication, partial failure, recovery and eviction checks passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
