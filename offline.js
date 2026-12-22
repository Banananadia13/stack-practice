'use strict';
const packVersion=2;
let autoSaving=false,attempted=false;
const automatic=()=>read('autoPack',true);
const cardStore='stack-practice-cards-v1';
const validArt=url=>/^https:\/\/(cards|c\d+)\.scryfall\.io\//.test(url);
const pause=ms=>new Promise(done=>setTimeout(done,ms));
let job=null, progress='',problem='',shell=false,checked=false;
let downloaded=new Set(),savedRefs={};
const offlineDecks=()=>decks.length?(deck===sample?[...decks,sample]:decks):[sample];

async function checkShell(){
  if(!('serviceWorker' in navigator)||!('caches' in window))return false;
  const sw=navigator.serviceWorker;
  // An existing worker remains usable on a flight, even when checking for updates fails.
  if(!sw.controller)await Promise.race([sw.ready,pause(15000)]);
  if(!sw.controller)await Promise.race([
    new Promise(r=>sw.addEventListener('controllerchange',r,{once:true})),pause(2500)
  ]);
  if(!sw.controller)return false;
  return new Promise(resolve=>{
    const channel=new MessageChannel();
    const end=ok=>{clearTimeout(timer);channel.port1.close();resolve(ok)};
    const timer=setTimeout(()=>end(false),5000);
    channel.port1.onmessage=e=>end(e.data===true);
    sw.controller.postMessage('check-shell',[channel.port2]);
  });
}
async function inventory(){
  savedRefs=read('refs',{});
  const cache=await caches.open(cardStore);
  downloaded=new Set((await cache.keys()).map(k=>k.url));
}
function statusOf(d){
  if(d.art===false)return {ready:true,detail:'Names only · images switched off'};
  let ready=0,missing=0;
  for(const c of d.list){
    const item=savedRefs[K(c)];
    if(!item?.faces?.length){missing++;continue}
    if(item.faces.every(u=>downloaded.has(u)))ready++;
  }
  return {ready:ready===d.list.length,detail:ready+' / '+d.list.length+' cards'+(missing?' · '+missing+' need lookup':'')};
}
function displayOffline(){
  const list=offlineDecks();
  const ready=shell&&list.every(d=>statusOf(d).ready);
  $('.offlineButton')?.classList.toggle('complete',ready);
  if(!$('#offlineState'))return;
  const title=job?'Saving for offline play…':!checked?'Checking this device…':!shell?'App not saved yet':ready?'Ready offline':'App saved · decks pending';
  $('#offlineState').textContent=title;
  $('#offlineState').classList.toggle('complete',ready&&!job);
  $('#offlineNote').textContent=progress||problem||(!checked?'':!shell?'Connect to Wi-Fi and reopen the app in a regular browser window.':ready?'Both practice modes are available on this device.':'Use Wi-Fi and keep this screen open while your cards download.');
  $('#offlineRows').innerHTML=list.map(d=>{
    const s=statusOf(d);
    const missing=problem&&d.art!==false?[...new Set(d.list.filter(c=>{
      const faces=savedRefs[K(c)]?.faces;
      return !faces?.length||faces.some(url=>!downloaded.has(url));
    }).map(c=>c.name))]:[];
    return `<div class="line"><div><strong>${esc(d.name)}</strong><small>${d.id==='demo'?'Sample · ':''}${esc(s.detail)}</small>${missing.length?`<details><summary>Missing cards (${missing.length})</summary><small>${esc(missing.join(' · '))}</small></details>`:''}</div>${
      checked&&s.ready&&shell?'<span class="readyTag">Ready</span>':ib('saveOffline:'+d.id,'download','Save this deck','flat',job||!checked||!shell?'disabled':'')
    }</div>`;
  }).join('');
  const all=$('[data-a="saveOffline"]');
  all.disabled=!!job||!checked||!shell;
  all.textContent=job?'Saving…':ready?'Check downloads':'Save all offline';
  $('#loadLists').disabled=!!job;
  $('#offlineImport').disabled=!!job;
  const pack=$('#downloadPack');
  if(pack){pack.disabled=!!job;pack.textContent=autoSaving?'Saving default decks…':'Download all '+starterDecks.length+' decks'}
}
async function scanOffline(){
  try{
    shell=await checkShell();
    await inventory();
  }catch{shell=false}
  checked=true;
  displayOffline();
  if(shell&&typeof starterDecks!=='undefined'&&!job&&!attempted&&automatic()&&navigator.onLine!==false&&!navigator.connection?.saveData){
    const keys=new Set(packLists().map(deckKey));
    const pending=decks.filter(d=>keys.has(deckKey(d))&&!statusOf(d).ready);
    if(pending.length){
      attempted=true;
      await saveOffline(null,pending,true);
    }
  }
}
function offlinePanel(){
  modal('Offline play',`
    <div class="offlineSummary"><strong id="offlineState" role="status"></strong><small id="offlineNote"></small></div>
    ${packControls()}
    <div class="rows" id="offlineRows"></div>
    ${btn('saveOffline','Save all offline','primary full','disabled')}
    ${btn('import',icon('plus')+'Import deck','full')}
    <label class="pick full">Import &amp; save offline<input id="offlineImport" type="file" accept=".json,application/json"></label>
    <small>Choose a Stack Practice JSON file to load all its decks and download their cards on this device.</small>
    <details class="transfer" ${decks.length?'':'open'}><summary>Transfer decks between devices</summary>
    <p class="hint">Export your lists on the original device. Open the file here, then save offline on this device. Games stay on the original device.</p>
    <div class="grid">${btn('exportLists','Export lists','',decks.length?'':'disabled')}
    <label class="pick">Import lists<input id="loadLists" type="file" accept=".json,application/json"></label></div>
    </details>
    <p class="hint">On iPhone, add Stack Practice to your Home Screen first. Open it there to save your cards. Clearing site data removes downloads.</p>`);
  const pack=$('#downloadPack');
  const toggle=$('#autoPack');
  if(toggle)toggle.onchange=()=>{
    save('autoPack',toggle.checked);
    if(toggle.checked&&!job){attempted=false;scanOffline()}
  };
  if(pack)pack.onclick=()=>loadStarterDecks(true);
  $('#offlineImport').onchange=e=>importLists(e.target.files[0],true);
  $('#loadLists').onchange=e=>importLists(e.target.files[0]);
  displayOffline();
  if(!job)scanOffline();
}

// A regular fetch and an image element do not always receive the same CORS
// permissions. Store the opaque equivalent only after verifying it can display.
async function cacheFace(cache,url){
  if(!validArt(url))throw Error('Invalid image reference');
  const options={credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)};
  let response;
  try{response=await fetch(url,options)}
  catch(err){
    if(err.name!=='TypeError'||navigator.onLine===false)throw err;
    response=await fetch(url,{...options,mode:'no-cors'});
  }
  if(response.type!=='opaque'&&(!response.ok||!response.headers.get('content-type')?.startsWith('image/')))throw Error('Image unavailable');
  await cache.put(url,response);
  try{
    const img=new Image();
    img.referrerPolicy='no-referrer';
    img.src=url;
    let timer;
    try{
      await Promise.race([img.decode(),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('Image timeout')),20000);
      })]);
    }finally{clearTimeout(timer)}
    if(!img.naturalWidth)throw Error('Invalid image');
  }catch(e){await cache.delete(url);throw e}
  downloaded.add(url);
}
async function saveOffline(id,selection=null,background=false){
  if(job||!shell)return;
  const list=selection||(id?[lookup(id)]:[...offlineDecks()]);
  job=list;autoSaving=background;
  problem='';
  progress='Checking saved cards…';displayOffline();
  try{
    if(!background&&navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
    await inventory();
    const cache=await caches.open(cardStore);
    let failed=0;
    for(const d of list){
      if(background&&!automatic())return;
      if(d.art===false||statusOf(d).ready)continue;
      if(navigator.onLine===false)throw Error('Reconnect to finish downloading. Your saved cards are still available.');
      progress='Looking up '+d.name+'…';displayOffline();
      while(loading.has(d.id))await pause(150);
      await resolveDeck(d);
      if(!save('refs',data))throw Error('Storage is full. Free up some space and try again.');
      savedRefs=read('refs',{});
      const urls=[...new Set(d.list.flatMap(c=>savedRefs[K(c)]?.faces||[]))].filter(u=>!downloaded.has(u));
      let done=0;
      // Small batches keep memory usage low on mobile and allow interrupted saves to resume.
      for(let i=0;i<urls.length;i+=3){
        if(background&&!automatic())return;
        if(navigator.onLine===false)throw Error('Connection lost. Reconnect and tap Save all offline to resume.');
        const results=await Promise.allSettled(urls.slice(i,i+3).map(u=>cacheFace(cache,u)));
        for(const result of results){
          if(result.status==='rejected'){
            if(result.reason?.name==='QuotaExceededError')throw Error('Storage is full. Free up space and try again.');
            failed++;
          }
        }
        done+=results.length;
        progress=d.name+' · checked '+done+' of '+urls.length+' images';
        displayOffline();
      }
    }
    await inventory();
    if(failed||list.some(d=>!statusOf(d).ready))problem='Some cards are missing. Retry on Wi-Fi or check the names and printing numbers in your list.';
  }catch(e){
    problem=e.name==='Error'?e.message:'Could not complete the save. Check your connection and available storage.';
  }finally{
    job=null;autoSaving=false;progress='';displayOffline();
    if(!background&&!$('#offlineState'))toast(problem||'Offline save complete');
  }
}
function exportLists(){
  const file=new Blob([JSON.stringify({format:'stack-practice-1',decks:decks.map(({name,list,art})=>({name,list,art}))})],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(file);a.download='Stack-Practice-decks.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function cleanLists(bundle){
  if(bundle?.format!=='stack-practice-1'||!Array.isArray(bundle.decks)||!bundle.decks.length)throw Error();
  return bundle.decks.map((d,i)=>{
    if(!Array.isArray(d.list)||!d.list.length||d.list.length>500||typeof d.name!=='string')throw Error();
    const list=d.list.map(c=>{
      if(typeof c.name!=='string'||!c.name.trim()||c.name.length>160)throw Error();
      return {name:c.name,set:typeof c.set==='string'?c.set.slice(0,10):undefined,
        number:typeof c.number==='string'?c.number.slice(0,30):undefined,commander:c.commander===true};
    });
    return {id:Date.now().toString(36)+'x'+i,name:d.name.slice(0,160),list,art:d.art!==false};
  });
}
const deckKey=d=>JSON.stringify([d.name,d.list.map(c=>[K(c),!!c.commander])]);
function addDecks(lists){
  const key=deckKey;
  const known=new Map(decks.map(d=>[key(d),d]));
  const additions=[],selected=new Set();
  for(const d of lists){
    const k=key(d);
    if(!known.has(k)){known.set(k,d);additions.push(d)}
    selected.add(known.get(k));
  }
  if(additions.length){
    const updated=[...additions,...decks];
    if(!save('decks',updated))return null;
    decks=updated;

  }
  return {count:additions.length,selected:[...selected]};
}
async function downloadDecks(selected){
  problem='';
  if(!deck)home();
  offlinePanel();
  await scanOffline();
  if(!shell)return toast('Lists saved. Reconnect and tap Save all offline.');
  await saveOffline(null,selected);
}
async function importLists(file,download=false){
  if(!file||job)return;
  try{
    if(file.size>4000000)throw Error();
    const result=addDecks(cleanLists(JSON.parse(await file.text())));
    if(!result)return;
    if(download)return await downloadDecks(result.selected);
    if(!deck)home();
    problem='';
    offlinePanel();
    toast(result.count?'Imported '+result.count+' deck list(s). Tap Save all offline.':'These decks are already here.');
  }catch{toast('Choose a Stack Practice deck export (.json).')}
}

function packControls(){
  if(typeof starterDecks==='undefined')return '';
  return `<div style="margin:14px 0">
    <button class="primary full" id="downloadPack">${icon('download')}Download all ${starterDecks.length} decks</button>
    <label class="check"><input type="checkbox" id="autoPack" ${automatic()?'checked':''}> Automatically save default decks offline</label>
    <small>Artwork can use substantial data. Keep the app open on Wi-Fi until each deck says Ready.</small>
    <small>${starterDecks.map(([name])=>esc(name)).join(' · ')}</small>
  </div>`;
}
function packLists(){
  return starterDecks.map(([name,raw],i)=>{
    const {list,bad}=Table.parse(raw);
    if(bad.length||!list.length||![1,2].includes(list.filter(c=>c.commander).length))throw Error('Invalid preloaded list');
    return {id:Date.now().toString(36)+'p'+i,name,list,art:true};
  });
}
async function loadStarterDecks(download){
  if(job||typeof starterDecks==='undefined')return;
  const lists=packLists();
  // Preserve deliberate removals from the previous pack during migration.
  const result=addDecks(!download&&read('starterPack',0)===1?lists.slice(4):lists);
  if(!result)return;
  save('starterPack',packVersion);
  if(download)return downloadDecks(result.selected);
  if(result.count&&!deck&&!sheet.open)home();
}
window.addEventListener?.('online',()=>{attempted=false;if(!job)scanOffline()});
if('serviceWorker' in navigator){
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!job)scanOffline()});
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{}).finally(scanOffline);
}else{checked=true}
if(typeof starterDecks!=='undefined'&&(read('starterPack',0)||0)<packVersion)loadStarterDecks(false);
if(location.hash==='#offline')offlinePanel();
