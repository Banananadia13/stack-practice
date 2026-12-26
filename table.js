'use strict';
const $=s=>document.querySelector(s), app=$('#app'), sheet=$('#sheet');
const esc=s=>String(s??'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]));
const paths={
  links:'M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2',
  download:'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',back:'M14 5l-7 7 7 7',close:'M6 6l12 12M6 18L18 6',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  deck:'M3 16l9 5 9-5M3 12l9 5 9-5M3 8l9-5 9 5-9 5z',arrow:'M4 12h16m-7-7 7 7-7 7',
  next:'M4 17v-3a6 6 0 0 1 6-6h10m-5-5 5 5-5 5',draw:'M6 3h12v18H6zM12 7v9m-4-4 4 4 4-4',
  tokens:'M5 7H3v14h12v-2M8 3h13v14H8zM11 10h7m-3.5-3.5v7',
  undo:'M4 4v6h6M4 10a8 8 0 1 1 1 7',redo:'M20 4v6h-6m6 0a8 8 0 1 0-1 7',
  tidy:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  more:'M5 12h.2m6.8 0h.2m6.8 0h.2',hand:'M7 19 3 6l4-1m3 13L8 4l4-1m2 16 1-15 7 1-1 15z',
  grave:'M3 20h18M6 20V9a6 6 0 0 1 12 0v11M10 10h4m-2-2v6',exile:'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M6 18 18 6',
  command:'M4 17 2 6l6 5 4-8 4 8 6-5-2 11zM5 21h14',help:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M9 9a3 3 0 1 1 4 3l-1 1v1m0 3v.2',
  down:'M6 9l6 6 6-6',up:'M6 15l6-6 6 6',trash:'M3 6h18M9 3h6M6 6l1 15h10l1-15M10 10v7m4-7v7',
  play:'M7 4v16l13-8z',file:'M4 15v5h16v-5M12 16V3m-5 5 5-5 5 5',search:'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0m12 5 6 6',
  dice:'M3 3h18v18H3zM7 7v.2m10 0V7m-5 5v.2M7 17v.2m10 0V17'
};
const icon=k=>`<svg aria-hidden="true" class="ico ${k}" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`;
const btn=(a,label,cl='',attrs='')=>`<button class="${cl}" data-a="${a}" ${attrs}>${label}</button>`;
const ib=(a,k,name,cl='',attrs='')=>btn(a,icon(k),cl,`aria-label="${name}" title="${name}" ${attrs}`);
let tm;
function toast(t){const el=$('#toast');if(sheet.open)sheet.append(el);el.textContent=t;el.classList.add('show');clearTimeout(tm);tm=setTimeout(()=>el.classList.remove('show'),2300)}
function read(k,d){try{return JSON.parse(localStorage.getItem('sp2.'+k))??d}catch{return d}}
function save(k,v){try{localStorage.setItem('sp2.'+k,JSON.stringify(v));return true}catch{toast('Storage full or unavailable. Changes may not save.');return false}}
const modal=(name,content,cl='')=>{
  resetGesture();
  document.body.append($('#toast'));sheet.className=cl;
  sheet.innerHTML=`<header><h2>${esc(name)}</h2>${ib('close','close','Close')}</header><section>${content}</section>`;
  if(!sheet.open)sheet.showModal();
  sheet.querySelector('section').scrollTop=0;
};
function closePanel(){resetGesture();sheet.close();document.body.append($('#toast'));sheet.innerHTML=''}
function dismissSheet(){if(globalThis.Friends?.waiting)Friends.cancel();else closePanel()}
sheet.onclick=e=>{if(e.target===sheet){const b=sheet.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dismissSheet()}};
sheet.addEventListener('cancel',e=>{e.preventDefault();dismissSheet()});
function ask(title,msg,a,label){modal(title,`<p>${esc(msg)}</p><div class="grid">${btn("close","Cancel")}${btn(a,label,"primary")}</div>`)}
let decks=read('decks',[]), deck,g, undo=[],redo=[], handMode=1, size=read('size',1), autoDraw=read('draw',true);
const data=read('refs',{}), K=c=>[c.name,c.set,c.number].join('|');
const sample={id:'demo',name:'Tides & Embers',list:Table.parse(`Commander
1 Balmor, Battlemage Captain
Deck
14 Island
12 Mountain
1 Command Tower
1 Izzet Boilerworks
1 Swiftwater Cliffs
1 Shivan Reef
1 Temple of Epiphany
1 Sulfur Falls
1 Evolving Wilds
1 Terramorphic Expanse
1 Stormcarved Coast
1 Spirebluff Canal
1 Sol Ring
1 Arcane Signet
1 Izzet Signet
1 Mind Stone
1 Thought Vessel
1 Talisman of Creativity
1 Wayfarer's Bauble
1 Swiftfoot Boots
1 Lightning Greaves
1 Skullclamp
1 Young Pyromancer
1 Storm-Kiln Artist
1 Talrand, Sky Summoner
1 Murmuring Mystic
1 Goblin Electromancer
1 Guttersnipe
1 Archmage Emeritus
1 Third Path Iconoclast
1 Delver of Secrets
1 Sprite Dragon
1 Electrostatic Field
1 Monastery Swiftspear
1 Thermo-Alchemist
1 Crackling Drake
1 Niv-Mizzet, Parun
1 Baral, Chief of Compliance
1 Electrostatic Infantry
1 Kessig Flamebreather
1 Deliberate
1 Brainstorm
1 Opt
1 Preordain
1 Ponder
1 Consider
1 Faithless Looting
1 Frantic Search
1 Windfall
1 Seize the Spoils
1 Treasure Cruise
1 Expressive Iteration
1 Counterspell
1 Negate
1 Arcane Denial
1 Dispel
1 Spell Pierce
1 Lightning Bolt
1 Abrade
1 Blasphemous Act
1 Pongify
1 Rapid Hybridization
1 Chaos Warp
1 Into the Roil
1 Izzet Charm
1 Reality Shift
1 Renegade Tactics
1 Expedite
1 Crash Through
1 Slip Through Space
1 Ancestral Anger
1 Temur Battle Rage
1 Dragon Fodder
1 Krenko's Command
1 Shark Typhoon`).list};
const lookup=id=>id==='demo'?sample:decks.find(d=>d.id===id);
function home(){
  closePanel();deck=g=null;document.body.className='';
  let last=lookup(read('last','')), resume=last&&read('game.'+last.id,null);
  app.innerHTML=`<div class="home">
    <header><div class="brand"><img src="mark.svg" alt="">Stack Practice</div>
    <div class="line">${btn('offline',icon('download')+'<span>Offline</span>','offlineButton','aria-label="Offline"')}${btn('decks',icon('deck')+'My decks')}${ib('guide','help','How to play','flat')}</div></header>
    <div class="welcome"><h1>Choose your table</h1></div>
    <div class="modes">
    <article class="vMode"><img src="virtual.svg" alt=""><section><h2>Virtual Playtest</h2>
    <p>Draw a hand and play your deck solo.</p>
    ${btn(last&&resume?'go:'+last.id:decks.length?'decks':'import',(last&&resume?'Resume playtest':decks.length?'Choose deck':'Import deck')+icon('arrow'),'primary')}
    </section></article>
    <article class="pMode"><img src="physical.svg" alt=""><section><h2>Physical Practice</h2>
    <p>Play real cards against simulated opponents.</p>
    <a class="primary" href="physical.html">Open table ${icon('arrow')}</a></section></article>
    </div>
    <button class="mpHome vpHome" data-a="vp:new">${icon('deck')}<span>Virtual Practice<small>Play your deck against simulated opponents</small></span>${icon('arrow')}</button>
    <button class="mpHome"  data-a="mp:setup">${icon('hand')}<span>Multiplayer Table<small>2–6 friends · Online or local Wi-Fi</small></span>${icon('arrow')}</button>
    <div class="recent">${last&&resume?`<span>${esc(last.name)} · Turn ${resume.turn}</span>${btn('import',icon('plus')+'Import deck','flat')}`:decks.length?`<span>${decks.length} saved deck${decks.length===1?'':'s'}</span>${btn('import',icon('plus')+'Import deck','flat')}`:`<span>No deck handy?</span>${btn('go:demo',icon('play')+'Try a sample deck','flat')}`}</div>
    </div>`;
}
function shelf(){
  modal('My decks',`${btn('offline',icon('download')+'Offline & transfer','full')}<div class="rows">${[...decks,sample].map(d=>{
    const game=read('game.'+d.id,null);
    return `<div class="line">${btn('go:'+d.id,`<span><strong>${esc(d.name)}</strong><small>${d.id==='demo'?'Sample · ':''}${d.list.length} cards · ${game?'Resume turn '+game.turn:'Play'}</small></span>${icon('play')}`,'deckrow')}${d.id==='demo'?'':ib('delete:'+d.id,'trash','Delete deck','flat')}</div>`
  }).join('')}</div>${btn('import',icon('plus')+'Import deck','primary full')}<p class="hint">Decks and games are saved in this browser on this device.</p>`);
}
function importer(){
  const fromOffline=!!$('#offlineState');
  modal('Import deck',`<label>Deck name<input id="name" maxlength="60" placeholder="Optional"></label>
  <div class="line between"><b>Moxfield list</b><label class="pick">${icon('file')}Open file<input id="file" type="file" accept=".txt,text/plain"></label></div>
  <textarea id="list" spellcheck="false" placeholder="Paste your exported list here&#10;&#10;1 Sol Ring (CMM) 396&#10;12 Island"></textarea>
  <p class="hint" id="count">Include quantities and your commander. Use a deck list instead of a URL.</p>
  <div class="grid"><label>Commander<select id="cmd"></select></label><label>Partner<select id="partner"></select></label></div>
  <label class="check"><input id="art" type="checkbox" checked> Show card images via Scryfall</label>
  <small>Looks up card names or set numbers. Your saved deck stays on this device.</small>
  ${btn('save',fromOffline?'Save & return to Offline':'Save & play','primary full',fromOffline?'data-return-offline':'')}`);
  const counts=()=>{
    const {list,bad}=Table.parse($('#list').value);
    $('#count').textContent=list.length+' cards'+(list.length===100?' · Complete count':' · Commander decks normally have 100')+(bad.length?' · Check line “'+bad[0].slice(0,44)+'”':'');
    const cmd=list.filter(c=>c.commander);
    const names=[...new Set(list.map(c=>c.name))].sort();
    for (const [i,k] of ['#cmd','#partner'].entries()){
      const select=$(k),value=select.value;
      select.innerHTML='<option value="">None</option>'+names.map(n=>`<option>${esc(n)}</option>`).join('');
      select.value=names.includes(value)?value:cmd[i]?.name||'';
    }
    $('[data-a="save"]').disabled=!!bad.length||!list.length;
  };
  $('#list').oninput=counts;
  $('#file').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    if(f.size>150000)return toast('Please choose a smaller text deck list.');
    $('#list').value=await f.text();
    if(!$('#name').value)$('#name').value=f.name.replace(/\.txt$/i,'').slice(0,60);
    counts();
  };
  counts();
}
function importDeck(){
  const {list,bad}=Table.parse($('#list').value);
  if(!list.length||bad.length)return;
  const a=$('#cmd').value,b=$('#partner').value;
  if(b&&(!a||a===b))return toast('Select two different commanders.');
  list.forEach(c=>c.commander=false);
  for(const n of [a,b])if(n)list.find(c=>c.name===n).commander=true;
  const d={id:Date.now().toString(36),name:$('#name').value.trim()||a||'Deck '+(decks.length+1),list,art:$('#art').checked};
  // An updated printing of the same list can reuse all existing instance IDs.
  const same=decks.find(old=>old.name===d.name&&old.list.length===list.length&&
    list.every((c,i)=>c.name===old.list[i].name&&c.commander===old.list[i].commander));
  if(same)d.id=same.id;
  const next=[d,...decks.filter(x=>x.id!==d.id)];
  if(save('decks',next)){
    decks=next;
    if($('[data-return-offline]')){
      offlinePanel();
      if(shell&&!job)saveOffline(d.id);
    }else{
      start(d);
      if(same)toast('Same deck · saved game restored');
    }
  }
}

// Resolve a deck in batches, keeping just reference URLs and text on device.
let loading=new Set();
async function resolveDeck(d,profile=false) {
  if((d.art===false&&!profile) || loading.has(d.id) || navigator.onLine===false)return;
  const missing=[...new Map(d.list.filter(c=>!data[K(c)]||profile&&(!data[K(c)].type||data[K(c)].costText==null)).map(c=>[K(c),c])).values()];
  if(!missing.length)return;
  loading.add(d.id);
  const norm=n=>n.normalize('NFD').toLowerCase().split(' // ')[0].replace(/[^a-z0-9]/g,'');
  try {
    let queue=missing;
    for(let pass=0;pass<2&&queue.length;pass++){
      const retry=[];
      for(let i=0;i<queue.length;i+=70){
        const part=queue.slice(i,i+70);
        const identifiers=part.map(c=>!pass&&c.set&&c.number?{set:c.set,collector_number:c.number}:{name:c.name.split(' // ')[0]});
        const resp=await fetch('https://api.scryfall.com/cards/collection',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({identifiers}),signal:AbortSignal.timeout(15000)});
        if(!resp.ok)throw Error(resp.status);
        const result=await resp.json();
        for(const c of part){
          const match=result.data.find(v=>!pass&&c.set&&c.number?v.set===c.set&&v.collector_number===c.number:
            [v.name,v.flavor_name,...(v.card_faces||[]).flatMap(f=>[f.name,f.flavor_name])].some(n=>n&&norm(n)===norm(c.name)));
          if(!match){if(!pass&&c.set&&c.number)retry.push(c);continue}
          const faces=match.image_uris?[match]:match.card_faces||[];
          data[K(c)]={mv:match.cmc,costText:match.mana_cost??match.card_faces?.[0]?.mana_cost??"",production:match.produced_mana,power:match.power??match.card_faces?.[0]?.power,toughness:match.toughness??match.card_faces?.[0]?.toughness,faces:faces.map(f=>f.image_uris?.normal).filter(Boolean),type:match.type_line||'',text:match.oracle_text||match.card_faces?.map(f=>f.oracle_text).join('\n')||''};
        }
        if(deck===d){refreshImages();arrange();if(globalThis.Friends?.playing)Friends.publish()}
        await new Promise(r=>setTimeout(r,180));
      }
      queue=retry;
    }
    save('refs',data);
    if(deck===d&&missing.some(c=>!data[K(c)]))toast('Some printings are unavailable. Named cards remain playable.');
  }catch{
    if(deck===d)toast('Card lookup unavailable. Play by name or retry in More.');
  }finally{loading.delete(d.id)}
}
const labels={board:'Battlefield',library:'Library',hand:'Hand',grave:'Graveyard',exile:'Exile',command:'Command'};
const entry=id=>g.cards[id].foreign||g.cards[id].token||deck.list[g.cards[id].ref];
const info=id=>{
  const f=g.cards[id].foreign;
  if(f)return {type:f.type,text:f.text,...data[f.key]};
  const r=g.cards[id].remote;
  return r?{type:r.type,text:r.text,faces:[r.art]}:deck.art===false?{}:data[K(entry(id))]||{};
};
const face=id=>info(id).faces?.[+!!g.cards[id].flip]||info(id).faces?.[0];
function refreshImages(){
  if(reader.open)updateReading(+$('#reader [data-picture]').dataset.picture);
  for(const el of document.querySelectorAll('[data-picture]')){
    const id=+el.dataset.picture;
    if(!g.cards[id]||el.querySelector('img'))continue;
    const url=face(id);
    if(/^https:\/\/(cards|c\d+)\.scryfall\.io\//.test(url)){
      const img=new Image();img.alt='';img.draggable=false;img.referrerPolicy='no-referrer';
      img.onerror=()=>img.remove();img.src=url;el.append(img);
    }
  }
}
function picture(id){
  const c=g.cards[id],e=entry(id);
  const hue=Array.from(e.name).reduce((n,v)=>(n*19+v.charCodeAt(0))%360,170);
  return `<span class="picture" data-picture="${id}" style="--h:${hue}"><b>${esc(e.name)}</b><i>✦</i><strong>${esc(e.pt||'')}</strong></span>`;
}
function card(id,cls=''){
  const c=g.cards[id],name=entry(id).name;
  const badges=Object.entries(c.counters||{}).filter(([,v])=>v).map(([k,v])=>esc(k)+' ×'+v);
  if(c.parent)badges.push('↳ '+esc(entry(c.parent).name));
  if(c.goad)badges.push('Goaded');
  if(c.effect)badges.push('Effect');
  if(c.owner)badges.push('Stolen · P'+(c.owner.i+2));
  if(c.copy)badges.push('Copy');
  if(c.flip&&!info(id).faces?.[1])badges.push('Flipped');
  return btn('card:'+id,picture(id)+(badges.length?`<em>${badges.join(' · ')}</em>`:''),'card '+cls+(globalThis.ComboGuide?.matches(id)?' comboGlow':'')+(c.tapped?' tapped':'')+(c.flip&&!info(id).faces?.[1]?' flipped':''),`aria-label="${esc(name+(c.tapped?', tapped':''))}" data-id="${id}"`);
}
// Keep reading separate from the game's undo stack and any open zone picker.
let magnifying=false;
const reader=$('#reader');
function updateReading(id){
  const part=info(id),card=entry(id);
  $('#readType').textContent=part.type||'';
  $('#readRules').textContent=part.text||card.pt||'';
}
function magnify(id,source){
  resetGesture();
  const selection=source.hasAttribute('data-bottom')||/^(mark|bindTo):/.test(source.dataset.a||'');
  reader.innerHTML=`
    <button class="readImage" aria-label="Close enlarged card">${picture(id)}</button>
    <section>
      <header><h2 id="readTitle">${esc(entry(id).name)}</h2>
        <button class="flat exitRead" aria-label="Close card reader" autofocus>${icon('close')}</button>
      </header>
      <div class="readText"><strong id="readType"></strong><p id="readRules" class="rules"></p></div>
      <button class="readAction">${selection?'Toggle selection':'Card actions'}</button>
    </section>`;
  $('.readAction').onclick=()=>{
    reader.close();
    if(selection){
      if(source.hasAttribute('data-bottom'))source.onclick();
      else doAction(source);
      return;
    }
    afterSearch=!!$('#after')?.checked;
    inspect(id);
  };
  reader.showModal();
  refreshImages();
}
reader.onclick=e=>{
  if(e.target===reader||e.target.closest('.exitRead,.readImage'))reader.close();
};
reader.onclose=()=>{if(!reader.open)reader.replaceChildren()};
function persist(){if(g?.practice)return save('virtualPractice',{id:deck.id,game:g});if(globalThis.Friends?.playing)return Friends.publish();save('game.'+deck.id,g)}
function start(d,fresh=false){
  closePanel();magnifying=false;zoomMode=false;deck=d;g=(!fresh&&read('game.'+d.id,null))||Table.game(d);undo=[];redo=[];handMode=1;
  g.opponents??=[40,40,40];
  save('last',d.id);persist();render();resolveDeck(d);
}
function record(before){
  undo.push(before);if(undo.length>80)undo.shift();redo=[];
}
function change(fn,keepOpening=false){
  const before=JSON.stringify(g);
  if(!keepOpening)g.opening=false;
  fn();
  const encounter=g.practice&&!keepOpening&&Practice.watch(JSON.parse(before));
  if(before!==JSON.stringify(g)){
    record(before);
  }
  closePanel();persist();render();if(encounter)Practice.event();
}
function travel(src,dst){
  if(!src.length)return;
  dst.push(JSON.stringify(g));g=JSON.parse(src.pop());closePanel();persist();render();
}
const widePrefs={axis:'auto',density:2,compact:true,collapse:true,...read('widePrefs',{})};
let wideHand=null,focusBoard=false;
const wideTable=()=>laneMode&&window.innerWidth>window.innerHeight;
const handView=()=>wideTable()?wideHand??(widePrefs.collapse||focusBoard?0:handMode):handMode;
function showHand(mode){
  if(wideTable())wideHand=mode;else handMode=mode;
  render();
}
function render(){
  const prev=$('#pan');
  if(!prev||!wideTable()){wideHand=null;focusBoard=false}
  const handState=handView(),wide=wideTable();
  const view=prev && {x:prev.scrollLeft,y:prev.scrollTop,ids:prev.boardIds};
  document.body.className='playing';
  const old=$('.handcards')?.scrollLeft||0;
  const tile=(z,k)=>btn('zone:'+z,icon(k)+'<span>'+labels[z]+'</span><b>'+g[z].length+'</b>','tile '+z);
  app.innerHTML=`<div class="table hand${handState}${wide?' wideTable':''}${wide&&widePrefs.compact?' compactWide':''}${focusBoard?' boardFocus':''}">
  <div class="playarea">
    <div id="mat">
  <header class="bar">
    <div class="line tableInfo">
    ${ib('home','back','Home','flat')}<strong class="deckname">${esc(deck.name)}</strong>
    <b class="turn">Turn ${g.turn}</b>
    <div class="life">${ib('life:-1','minus','Lose life','flat')}${btn('lifeSet',g.life,'flat lifeToggle','title="All life totals" aria-haspopup="dialog"')}${ib('life:1','plus','Gain life','flat')}</div>
    </div>
    <div class="line right">${ib('undo','undo','Undo','flat',undo.length?'':'disabled')}${ib('redo','redo','Redo','flat',redo.length?'':'disabled')}${ib('tidy','tidy','Tidy battlefield','flat')}${globalThis.ComboGuide?.button()||''}${ib('zoom','search','Battlefield zoom','flat magnifier','aria-pressed="'+magnifying+'"')}</div>
  </header>
    <div id="pan" tabindex="0" role="region" aria-label="Battlefield, swipe to explore">
      <div id="surface">${g.board.map(id=>card(id,'permanent')).join('')}</div>
    </div>
    <button id="pinchLevel" data-a="lockZoom" hidden>Done</button>
    <i class="scrollX" aria-hidden="true"></i><i class="scrollY" aria-hidden="true"></i>
    ${g.opening?`<div class="opening"><small>OPENING HAND</small><div class="line">${btn('mull','Mulligan'+(g.mulls?'':' · Free'))}${btn('keep','Keep '+Math.max(0,g.hand.length-Math.max(0,g.mulls-1)),'primary')}</div></div>`:!g.board.length?'<span class="matlabel">Tap a card to play or drag it here</span>':''}</div>
    <nav>${[['next','Next turn'],['draw','Draw'],['tokens','Tokens'],['more','More']].map(([k,t])=>btn(k,icon(k)+t,k==='next'?'primary':'')).join('')}</nav>
  </div>
  <footer>
    <div class="handtools">${btn('expand',icon(handState===2?'down':'hand')+'<b>'+g.hand.length+'</b>','flat','aria-label="Expand hand"')}${ib('hide',handState?'down':'up',handState?'Hide hand':'Show hand','flat')}</div>
    <div class="handcards" data-zone="hand">${g.hand.map(id=>card(id,'inhand')).join('')}</div>
    <div class="tiles">${tile('library','deck')}${tile('grave','grave')}${tile('exile','exile')}${tile('command','command')}</div>
  </footer></div>`;
  if(wide){
    const tools=$('.handtools');
    tools.insertAdjacentHTML('beforeend',btn('boardFocus',focusBoard?'↙':'⛶','flat focusSwitch','aria-label="'+(focusBoard?'Exit focus':'Focus battlefield')+'"'));
    let origin;
    const foot=$('.table footer');
    foot.onpointerdown=e=>{if(e.isPrimary&&!e.target.closest('.card')){origin=e.clientY;e.target.setPointerCapture(e.pointerId)}};
    foot.onpointercancel=()=>{origin=null};
    foot.onpointerup=e=>{
      if(origin==null)return;
      const dy=e.clientY-origin;origin=null;
      if(Math.abs(dy)>22)showHand(dy<0?1:0);
    };
  }
  const matPan=$('#pan');
  matPan.manualView=prev?.manualView;
  matPan.lanes=laneMode;matPan.wide=wide;
  matPan.offsets=prev?.rails?.map(r=>r.offsetCards);
  matPan.freeView=prev?.lanes?prev.freeView:view;
  if(globalThis.Friends?.playing)Friends.paint();
  if(g.practice)Practice.paint();
  $('.handcards').scrollLeft=old;refreshImages();arrange(view);
}
let autoFit=read('autoFit',false),laneMode=read('laneMode',false);
function zoomMenu(){
  resetDrag();
  modal('Battlefield zoom',`
    <label class="check"><input id="laneMode" type="checkbox" ${laneMode?'checked':''}> Three lanes</label>
    ${laneMode?`<fieldset class="wideOptions"><legend>Landscape</legend>
      <label>Direction<select id="laneAxis"><option value="auto">Automatic</option><option value="horizontal">Horizontal rows</option><option value="vertical">Vertical columns</option></select></label>
      <label>Cards<select id="laneDensity"><option value="3">Small · 3 across</option><option value="2">Medium · 2 across</option><option value="1">Large · 1 across</option></select></label>
      <label class="check"><input type="checkbox" id="compactWide" ${widePrefs.compact?'checked':''}> Compact controls</label>
      <label class="check"><input type="checkbox" id="collapseWide" ${widePrefs.collapse?'checked':''}> Collapse hand on rotation</label>
      ${wideTable()?btn('boardFocus',focusBoard?'Exit focus':'Focus battlefield','full'):''}
    </fieldset>`:''}
    ${laneMode?'<small>Swipe each lane separately. Turn lanes off to restore zoom controls.</small>':`${btn('enableZoom','Enable pinch zoom','primary full')}
    <div class="line zoomLine">${ib('zoomOut','minus','Zoom out')}
      <input id="scale" aria-label="Battlefield zoom" type="range" min="5" max="200" step="1">
      ${ib('zoomIn','plus','Zoom in')}</div>
    <div class="line zoomModes">${btn('fit','Auto-fit')}${btn('resetZoom','Reset')}<output id="percent" for="scale"></output></div>`}
    <label class="check"><input id="readMode" type="checkbox" ${magnifying?'checked':''}> Tap cards to read</label>`,'zoomMenu');
  $('#laneMode').onchange=e=>{
    save('laneMode',laneMode=e.target.checked);
    closePanel();render();
  };
  if(laneMode){
    for(const [id,key] of [['laneAxis','axis'],['laneDensity','density'],['compactWide','compact'],['collapseWide','collapse']]){
      const input=$('#'+id);
      if(input.tagName==='SELECT')input.value=widePrefs[key];
      input.onchange=()=>{
        widePrefs[key]=input.type==='checkbox'?input.checked:key==='density'?+input.value:input.value;
        save('widePrefs',widePrefs);
        if(key==='collapse')wideHand=null;
        render();$('#laneDensity').disabled=widePrefs.axis==='horizontal';
      };
    }
    $('#laneDensity').disabled=widePrefs.axis==='horizontal';
  }
  if(!laneMode)$('#scale').oninput=e=>setZoom(+e.target.value/100,false);
  $('#readMode').onchange=e=>{
    magnifying=e.target.checked;
    $('.magnifier').setAttribute('aria-pressed',String(magnifying));
    closePanel();
  };
  syncZoom();
}
function syncZoom(){
  updateZoomMode();
  const pan=$('#pan'),slider=$('#scale');
  if(!pan||!slider)return;
  const pct=Math.round(pan.zoom*100);
  slider.value=pct;
  slider.setAttribute('aria-valuetext',pct+' percent');
  $('#percent').value=pct+'%';
  $('[data-a="fit"]').setAttribute('aria-pressed',String(autoFit));
  $('[data-a="zoomOut"]').disabled=pct<=5;
  $('[data-a="zoomIn"]').disabled=pct>=200;
}
function setZoom(value,animate=true,focus=null,fit=false){
  const pan=$('#pan');
  if(!pan)return;
  const smooth=animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cards=smooth?[...$('#surface').children]:[];
  const before=smooth?cards.map(c=>c.getBoundingClientRect()):null;
  if(fit&&!autoFit)pan.manualView={x:pan.scrollLeft,y:pan.scrollTop,zoom:size};
  const restore=autoFit&&!fit&&!focus&&pan.manualView?.zoom===value ? pan.manualView : null;
  if(autoFit!==fit)save('autoFit',autoFit=fit);
  if(!fit){
    size=Math.max(.05,Math.min(2,Math.round(value*100)/100));
    if(!focus)save('size',size);
  }
  arrange(restore,focus);
  if(smooth){
    const after=cards.map(c=>c.getBoundingClientRect());
    cards.forEach((c,i)=>{
      const a=before[i],b=after[i];
      if(!b.height)return;
      const dx=a.left-b.left+(a.width-b.width)/2,dy=a.top-b.top+(a.height-b.height)/2;
      c.animate([{transform:`translate(-50%,-50%) translate(${dx}px,${dy}px) scale(${a.height/b.height})`},
        {transform:'translate(-50%,-50%)'}],{duration:180,easing:'ease-out'});
    });
  }
}
// Retain fractional card offsets through redraws and device rotation.
function arrangeLanes(pan,surface,cards,w,h,view){
  const offsets=pan.rails?.map(r=>r.offsetCards)||pan.offsets||[];
  const previous=view?.ids||pan.boardIds;
  const nodes=new Map([...surface.querySelectorAll('.permanent')].map(el=>[+el.dataset.id,el]));
  surface.replaceChildren();
  const vertical=pan.wide&&widePrefs.axis!=='horizontal',cols=vertical?widePrefs.density:4;
  surface.className=vertical?'lanes columns':'lanes';
  surface.style.setProperty('--across',cols);
  pan.boardIds=new Set(g.board);
  pan.zoom=size;
  pan.rails=['Creatures','Other permanents','Lands'].map((name,row)=>{
    const entries=cards.filter(c=>c.row===row),count=entries.length;
    const lane=document.createElement('div');
    lane.className='battleLane';
    lane.innerHTML='<div class="laneTitle">'+name+' <span></span></div><div class="laneRail" role="region" tabindex="0" aria-label="'+name+'"></div>';
    surface.append(lane);
    const rail=lane.lastElementChild,label=lane.querySelector('span');
    const pitch=rail.clientWidth/cols;
    const height=vertical?Math.max(46,Math.min((pitch-9)*1.4,rail.clientHeight-7)):0;
    const stride=height+7;
    rail.style.setProperty('--stride',stride+'px');
    rail.pitch=pitch;
    for(const c of entries){
      const slot=document.createElement('div'),el=nodes.get(c.id);
      slot.className='laneSlot';
      const height=Math.min(vertical?stride-7:rail.clientHeight-6,(pitch-8)*(c.tapped?1:1.4));
      el.style.cssText='height:'+Math.max(1,height)+'px';
      slot.append(el);rail.append(slot);
    }
    const added=previous?entries.findLastIndex(c=>!previous.has(c.id)):-1;
    let offset=offsets[row]||0;
    if(vertical){
      const visible=Math.max(1,Math.floor(rail.clientHeight/stride));
      if(added>=0)offset=cols*Math.max(Math.floor(added/cols)-visible+1,Math.min(Math.floor(offset/cols),Math.floor(added/cols)));
      rail.scrollTop=Math.floor(offset/cols)*stride;
      rail.onscroll=()=>{
        rail.offsetCards=Math.round(rail.scrollTop/stride)*cols;
        const first=Math.floor((rail.scrollTop+1)/stride)*cols;
        const last=Math.min(count,Math.ceil((rail.scrollTop+rail.clientHeight-1)/stride)*cols);
        label.textContent=count<=visible*cols?count:(first?'↑ ':'')+(first+1)+'–'+last+' / '+count+(last<count?' ↓':'');
      };
      rail.onscroll();return rail;
    }
    if(added>=0)offset=Math.max(added-3,Math.min(offset,added));
    rail.scrollLeft=offset*pitch;
    rail.onscroll=()=>{
      rail.offsetCards=rail.scrollLeft/pitch;
      const first=Math.max(0,Math.round(rail.offsetCards));
      label.textContent=count<=4?count:(first?'‹ ':'')+(first+1)+'–'+Math.min(count,first+4)+' of '+count+(first+4<count?' ›':'');
    };
    rail.onscroll();
    rail.onwheel=e=>{
      if(!e.ctrlKey&&count>4&&Math.abs(e.deltaY)>Math.abs(e.deltaX)){
        e.preventDefault();rail.scrollLeft+=e.deltaY;
      }
    };
    return rail;
  });
  syncZoom();
}
function arrange(view,focus=null){
  const pan=$('#pan');if(!pan)return;
  const surface=$('#surface'),bar=$('#mat .bar');
  let top=bar.offsetTop+bar.offsetHeight+3;
  const strip=$('#mpBar')||$('#vpBar');
  if(strip){strip.style.top=top+'px';top+=strip.offsetHeight+3}
  pan.style.top=top+'px';
  const w=pan.clientWidth,h=pan.clientHeight;
  if(!w||!h)return;
  const cards=g.board.map(id=>{
    const c=g.cards[id];
    return {id,xy:c.xy,tapped:c.tapped,row:Table.rowFor(c,entry(id),info(id).type)};
  });
  if(pan.lanes)return arrangeLanes(pan,surface,cards,w,h,view);
  if(pan.offsets&&pan.freeView)view=pan.freeView;
  const anchor=focus||(pan.board&&!view&&anchorAt(pan,w/2,h/2));
  const board=(autoFit?Table.fit:Table.layout)(cards,w,h,size);
  const {positions,scale,width,height,step}=board;
  const point=anchor&&positions.get(anchor.id);
  const x=point ? point[0]+anchor.dx*step-anchor.x : view?.x||0;
  const y=point ? point[1]+anchor.dy*step-anchor.y : view?.y||0;
  pan.board=board;
  pan.zoom=autoFit ? scale/Table.baseSize(h) : size;
  syncZoom();
  pan.step=step;
  pan.boardIds=new Set(g.board);
  surface.style.cssText=`width:${width}px;height:${height}px`;
  for(const el of surface.children){
    const [cx,cy]=positions.get(+el.dataset.id);
    el.style.cssText=`height:${scale}px;left:${cx}px;top:${cy}px`;
  }
  pan.scrollLeft=autoFit?0:x;pan.scrollTop=autoFit?0:y;
  // Follow new plays only far enough to see them. Taps, draws and life
  // changes retain the exact viewport, including when using the magnifier.
  const added=view?.ids && g.board.filter(id=>!view.ids.has(id)).pop();
  if(!autoFit&&added!==undefined){
    const [cx,cy]=positions.get(added);
    const reveal=(mid,len,offset)=>len<step ? mid-len/2 :
      Math.max(mid+step/2-len,Math.min(offset,mid-step/2));
    pan.scrollLeft=reveal(cx,w,pan.scrollLeft);
    pan.scrollTop=reveal(cy,h,pan.scrollTop);
  }
  const across=$('.scrollX'),down=$('.scrollY');
  pan.onscroll=()=>{
    across.style.cssText=width>w ? `width:${w*w/width}px;left:${pan.scrollLeft*w/width}px` : 'display:none';
    down.style.cssText=height>h ? `height:${h*h/height}px;top:${top+pan.scrollTop*h/height}px` : 'display:none';
  };
  pan.onscroll();
  if((width>w||height>h)&&!read('panHint',false)&&!sheet.open){
    toast('Swipe to explore the battlefield');
    save('panHint',true);
  }
}
window.addEventListener('resize',()=>{
  const pan=$('#pan');
  if(pan&&pan.wide!==wideTable())render();else arrange();
});
function inspect(id,details=false){
  const c=g.cards[id],z=Table.zone(g,id),on=z==='board',part=info(id);
  let acts='';
  const move=(to,t,cl='')=>btn('move:'+id+':'+to,t,cl);
  if(!on)acts+=move('board','Play','primary')+move('tapped','Play tapped');
  if(on)acts+=btn('tap:'+id,c.tapped?'Untap':'Tap','primary')+btn('count:'+id,'Counters')+btn('copy:'+id,'Copy')+btn('flip:'+id,'Flip');
  if(c.owner){
    acts+=btn('vp:return:'+id,'Return control')+move('grave','Owner’s graveyard')+move('hand','Owner’s hand')+move('exile','Exile')+move('top','Owner’s library top')+move('bottom','Owner’s library bottom');
  }else{
  if(z!=='hand')acts+=move('hand','To hand');
  if(z!=='grave')acts+=move('grave',z==='hand'?'Discard':'Graveyard');
  if(z!=='exile')acts+=move('exile','Exile');
  if(entry(id).commander&&z!=='command')acts+=move('command','Command zone');
  if(c.token||c.copy)acts+=btn('remove:'+id,'Remove','danger');
  acts+=move('top','Library top')+move('bottom','Library bottom')+move('position','Library position');
  }
  if(on&&globalThis.Friends?.playing)acts+=btn('mp:effect:'+id,c.effect?'Edit effect':'Track effect');
  if(on&&g.board.length>1)acts+=btn('attach:'+id,c.parent?'Detach':'Attach');
  if(part.text||face(id))acts+=btn('text:'+id,'Read card');
  const attached=c.parent?'Attached to '+esc(entry(c.parent).name):'';
  modal(entry(id).name,`<div class="focus">${btn((details?'inspect:':'text:')+id,picture(id),'preview','aria-label="Card details"')}<div class="actions">${details?`<strong>${esc(part.type)}</strong><p class="rules">${esc(part.text||entry(id).pt||entry(id).name)}</p>${btn('inspect:'+id,'Card actions','full')}`:`<small>${labels[z]} ${attached}</small><div class="grid">${acts}</div>`}</div></div>`,'viewer');
  refreshImages();
}
function gallery(z,ids=g[z],pick='inspect',title=labels[z]){
  const search=ids.length>6||z==='library';
  modal(title+' ('+ids.length+')',`${search?'<input type="search" placeholder="Search by name or type" id="query">':''}
  ${z==='library'?'<label class="check"><input type="checkbox" id="after" checked> Shuffle after taking a card</label>':''}
  <div id="results" class="gallery"></div>`,'wide');
  const fill=()=>{
    const q=$('#query')?.value.trim().toLowerCase()||'';
    const match=ids.filter(id=>(entry(id).name+' '+(info(id).type||'')).toLowerCase().includes(q));
    $('#results').innerHTML=match.map(id=>btn(pick+':'+id,picture(id)+'<span>'+esc(entry(id).name)+'</span>','result')).join('')||'<p>No cards</p>';refreshImages();
  };
  if(search)$('#query').oninput=fill;
  fill();
}
let afterSearch=false;
function library(){
  modal('Library · '+g.library.length,`<div class="grid">${btn('search',icon('search')+'Search','primary')}${btn('shuffle','Shuffle')}</div>
  <label>Number of cards<input id="qty" type="number" inputmode="numeric" min="1" max="${g.library.length}" value="${Math.min(3,g.library.length)}"></label>
  <div class="grid">${[['draw','Draw'],['mill','Mill'],['scry','Scry'],['reveal','Reveal'],['surveil','Surveil'],['exile','Exile']].map(([v,l])=>btn('many:'+v,l)).join('')}</div>`);
}
let batch;
function review(){
  const {ids,top,away,kind}=batch;
  const dest=kind==='scry'?'bottom':'graveyard';
  modal(kind[0].toUpperCase()+kind.slice(1)+' · '+ids.length,`
  ${kind==='reveal'?'<p class="hint">Top card first. Select a card to move it.</p>':`<p class="hint">Tap cards to send them to the ${dest}. Use arrows to reorder. Top card first.</p>`}
  <div class="gallery">${[...top,...away].map(id=>`<div>${btn((kind==='reveal'?'inspect':'mark')+':'+id,picture(id)+'<span>'+esc(entry(id).name)+'</span>','result '+(away.includes(id)?'marked':''))}
  ${kind==='reveal'?'':`<div class="line">${ib('left:'+id,'back','Earlier')}${ib('right:'+id,'arrow','Later')}</div><small>${away.includes(id)?dest:'Top '+(top.indexOf(id)+1)}</small>`}</div>`).join('')}</div>
  ${btn('commitReview','Done','primary full')}`,'wide');refreshImages();
}
function tokenPanel(){
  modal('Create tokens',`<div class="grid">${['Treasure','Clue','Food','Soldier','Goblin','Spirit'].map(t=>btn('preset:'+t,t)).join('')}</div>
    <label>Name<input maxlength="45" id="tokenName" placeholder="Custom token"></label>
    <div class="grid"><label>Power / toughness<input id="pt" maxlength="12" placeholder="1/1"></label><label>Quantity<input type="number" min="1" max="99" id="qty" value="1"></label></div>${btn('addToken','Create','primary full')}`);
}
function counterPanel(id){
  const counters=g.cards[id].counters||{};
  modal('Counters',`<div class="rows">${[...new Set(['+1/+1','−1/−1','Loyalty','Charge',...Object.keys(counters)])].map(k=>`<div class="line"><strong>${esc(k)}</strong><div class="life right">${ib('adjust:'+id+':-1','minus','Remove counter','',`data-k="${esc(k)}"`)}<b>${counters[k]||0}</b>${ib('adjust:'+id+':1','plus','Add counter','',`data-k="${esc(k)}"`)}</div></div>`).join('')}</div>
    <div class="line"><input id="custom" maxlength="22" placeholder="Custom counter">${btn('custom:'+id,'Add')}</div>${btn('close','Done','primary full')}`);
}
const seats=['You','Opponent 1','Opponent 2','Opponent 3'];
function totalAt(seat){return seat===0?g.life:g.opponents[seat-1]}
function lifePanel(){
  const rows=seats.slice(0,g.opponents.length+1).map((name,i)=>{
    if(g.practice&&i)name=esc(g.practice.seats[i-1].name);
    const adjust=n=>btn('lifeStep:'+i+':'+n,n<0?'−'+Math.abs(n):'+'+n,'',
      `aria-label="${name}, ${n<0?'lose':'gain'} ${Math.abs(n)} life"`);
    return `<div class="lifeRow"><strong>${name}</strong>${adjust(-5)}${adjust(-1)}
      ${btn('exactLife:'+i,totalAt(i),'lifeNumber',`aria-label="Set life for ${name}, currently ${totalAt(i)}"`)}
      ${adjust(1)}${adjust(5)}</div>`;
  }).join('');
  modal('Life totals',rows+'<small>Tap a total to enter an exact number.</small>','lifePanel');
}
function setTotal(seat,value){
  if(!Number.isSafeInteger(value))return toast('Enter a whole number.');
  if(totalAt(seat)===value)return;
  const before=JSON.stringify(g);
  if(seat===0)g.life=value;
  else g.opponents[seat-1]=value;
  record(before);
  persist();
  // Keep the dialog and battlefield in place during repeated taps.
  const total=$('[data-a="exactLife:'+seat+'"]');
  if(total){
    total.textContent=value;
    total.setAttribute('aria-label','Set life for '+seats[seat]+', currently '+value);
  }
  if(g.practice){$('#vpBar').remove();Practice.paint();arrange()}
  $('[data-a="lifeSet"]').textContent=g.life;
  $('[data-a="undo"]').disabled=false;
  $('[data-a="redo"]').disabled=true;
}
function exactLife(seat){
  modal(seat===0?'Your life':seats[seat]+' life',`<form id="lifeForm">
    <input id="lifeValue" type="number" aria-label="Life total" required step="1" value="${totalAt(seat)}">
    <button class="primary full" type="submit">Set life</button></form>`);
  $('#lifeForm').onsubmit=e=>{
    e.preventDefault();
    const value=$('#lifeValue').valueAsNumber;
    if(!Number.isSafeInteger(value))return toast('Enter a whole number.');
    setTotal(seat,value);
    lifePanel();
  };
  $('#lifeValue').focus();$('#lifeValue').select();
}
function more(){
  modal('Table tools',`<div class="grid">${[['library','Library'],['lifeSet','Life totals'],['offline','Offline'],['shuffle','Shuffle'],['untap','Untap all'],['tidy','Tidy board'],['dice','Dice & coin'],['guide','Controls'],['refresh','Load images'],['restart','Restart']].map(([k,l])=>btn(k,l)).join('')}</div>
    <label class="check"><input id="drawToggle" type="checkbox" ${autoDraw?'checked':''}> Draw a card on next turn</label>
    ${globalThis.ComboGuide&&!globalThis.Friends?.playing?btn('comboMenu',icon('links')+'Combo hints & downloads','full'):''}
    ${btn('zoom','Battlefield zoom','full')}
    <small>Images and card information via Scryfall. Unofficial fan tool, unaffiliated with Wizards of the Coast.</small>`);
  $('#drawToggle').onchange=e=>save('draw',autoDraw=e.target.checked);

}

function transfer(id,to,pos=0){
  if(g.cards[id].owner)return change(()=>PracticeEngine.giveBack(id,to),true);
  const z=Table.zone(g,id),shuffle=z==='library'&&afterSearch;
  change(()=>{
    if(to==='bottom')pos=g.library.length;
    Table.move(g,id,to==='tapped'?'board':['top','bottom','position'].includes(to)?'library':to,to==='tapped',pos);
    if(shuffle&&!['top','bottom','position'].includes(to))Table.shuffle(g.library);
  });
  afterSearch=false;
}
function drawMany(n,to='hand'){
  if(!g.library.length)return toast('Library empty');
  change(()=>g.library.slice(0,n).forEach(id=>Table.move(g,id,to)));
  if(to==='hand')$('.handcards').scrollLeft=1e5;
}
function addCount(id,k,delta){
  if(!k||Object.hasOwn(Object.prototype,k))return;
  change(()=>{
    const counts=g.cards[id].counters??={};
    counts[k]=Math.max(0,(counts[k]||0)+delta);
  });
  counterPanel(id);
}
function doAction(button){
  if(globalThis.Practice?.handle(button)||globalThis.Friends?.handle(button)||globalThis.ComboGuide?.handle(button.dataset.a))return;
  const [a,v,t]=button.dataset.a.split(':'), id=Number(v);
  const qty=()=>Math.max(1,Math.floor(Number($('#qty').value)||1));
  switch(a){
    case 'home':home();break;
    case 'close':closePanel();break;
    case 'decks':shelf();break;
    case 'offline':offlinePanel();break;
    case 'saveOffline':saveOffline(v);break;
    case 'exportLists':exportLists();break;
    case 'go':start(lookup(v));break;
    case 'delete':ask('Delete deck?','Remove '+lookup(v).name+' and its saved game from this browser?','removeDeck:'+v,'Delete');break;
    case 'removeDeck':
      if(save('decks',decks.filter(d=>d.id!==v))){decks=decks.filter(d=>d.id!==v);localStorage.removeItem('sp2.game.'+v);globalThis.ComboGuide?.forget(v);home();shelf()}break;
    case 'import':importer();break;
    case 'save':importDeck();break;
    case 'guide':modal('How to play',`<h3>Virtual Playtest</h3><p>Paste a Moxfield export or open a text file. Choose your commander and keep a hand. You handle costs and card effects.</p>
      <p>Tap your life total to track all three opponents. Use the buttons to adjust by 1 or 5, or tap a number to set it directly.</p>
      <p><b>Tap a hand card</b> for actions, or drag it into play. Tap a permanent to turn it sideways. Hold it or right-click to inspect, attach, copy or move it.</p><p>Pinch zoom starts locked. Open the <b>magnifying glass</b> and choose <b>Enable pinch zoom</b>. Swipe to pan or pinch with two fingers. Card taps and holds pause until you tap <b>Done</b> or the magnifying glass again. Three horizontal lanes shows four cards at a time in each row. Swipe each row sideways. Rotate to landscape for vertical columns. Swipe up or down on the hand controls to show or hide your cards. Auto-fit shows the entire board. Turn Auto-fit off to return to your preferred size. Reset returns to 100%. Enable <b>Tap cards to read</b> in the zoom menu for individual previews.</p>
      <p>Drag a card onto a zone to move it there. Tap the hand count to expand. Creatures enter at the top, lands at the bottom and other cards in the middle. Swipe across the battlefield in any direction, even over cards.</p>
      <p>To move a permanent, pause until its border lights up, then drag. Keep holding still for card actions. With a mouse, drag directly. Tidy restores the rows and returns to the top left. Next turn untaps everything and draws unless disabled in More.</p>
      <p>Library includes search, scry, mill and reveal. Undo works until you leave the table. Games save automatically in this browser.</p>
      <h3>Physical Practice</h3><p>Use your real deck and track the table while simulated opponents interact. The two modes save separately.</p>${btn('close','Got it','primary full')}`);break;
    case 'more':more();break;
    case 'refresh':deck.art=true;save('decks',decks);closePanel();render();resolveDeck(deck);break;
    case 'restart':ask('New opening hand?','Shuffle the entire deck and reset this playtest.','fresh','Restart');break;
    case 'fresh':start(deck,true);break;
    case 'zoom':
      if(zoomMode)setZoomMode(false);else zoomMenu();
      break;
    case 'enableZoom':closePanel();setZoomMode(true);break;
    case 'lockZoom':setZoomMode(false);break;
    case 'zoomIn':setZoom($('#pan').zoom+.1);break;
    case 'zoomOut':setZoom($('#pan').zoom-.1);break;
    case 'resetZoom':setZoom(1);break;
    case 'fit':setZoom(size,true,null,!autoFit);break;
    case 'undo':travel(undo,redo);break;
    case 'redo':travel(redo,undo);break;
    case 'boardFocus':closePanel();focusBoard=!focusBoard;wideHand=focusBoard?0:null;render();break;
    case 'hide':showHand(handView()?0:1);break;
    case 'expand':showHand(handView()===2?1:2);break;
    case 'life':change(()=>g.life+=id,true);break;
    case 'lifeSet':lifePanel();break;
    case 'lifeStep':setTotal(id,totalAt(id)+Number(t));break;
    case 'exactLife':exactLife(id);break;
    case 'mull':if(g.mulls<=g.hand.length)change(()=>Table.mull(g),true);break;
    case 'keep':
      if(g.mulls>1){bottomHand([]);break}
      change(()=>{});break;
    case 'next':change(()=>Table.next(g,autoDraw));$('.handcards').scrollLeft=1e5;break;
    case 'draw':drawMany(1);break;
    case 'tidy':change(()=>g.board.forEach(i=>delete g.cards[i].xy),true);$('#pan').scrollTo(0,0);toast('Battlefield tidied');break;
    case 'untap':change(()=>g.board.forEach(i=>g.cards[i].tapped=false),true);break;
    case 'card':if(globalThis.ComboGuide?.matches(id)){ComboGuide.show(id);break}if(g.board.includes(id)){change(()=>g.cards[id].tapped=!g.cards[id].tapped);break}inspect(id);break;
    case 'tap':change(()=>g.cards[id].tapped=!g.cards[id].tapped);break;
    case 'flip':change(()=>g.cards[id].flip=!g.cards[id].flip);break;
    case 'inspect':afterSearch=!!$('#after')?.checked;inspect(id);break;
    case 'text':inspect(id,true);break;
    case 'attach':if(g.cards[id].parent)change(()=>delete g.cards[id].parent);
      else gallery('board',g.board.filter(i=>i!==id),'bindTo:'+id,'Attach to');break;
    case 'bindTo':change(()=>g.cards[id].parent=Number(t));break;
    case 'move':
      if(t==='position'){modal('Position from top',`<input id="qty" type="number" value="1" min="1" max="${g.library.length+1}">${btn('pos:'+id,'Move','primary full')}`);break}
      transfer(id,t);break;
    case 'pos':transfer(id,'position',qty()-1);break;
    case 'copy':change(()=>{g.cards[++g.seq]={ref:g.cards[id].ref,token:g.cards[id].token,foreign:g.cards[id].foreign,copy:true};g.board.push(g.seq)});break;
    case 'remove':change(()=>{Table.move(g,id,'exile');g.exile.pop();delete g.cards[id]});break;
    case 'count':counterPanel(id);break;
    case 'custom':addCount(id,$('#custom').value.trim(),1);break;
    case 'adjust':addCount(id,button.dataset.k,+t);break;
    case 'zone':afterSearch=false;if(v==='library')library();else if(g[v].length===1)inspect(g[v][0]);else gallery(v);break;
    case 'library':library();break;
    case 'search':gallery('library',[...g.library].sort((a,b)=>entry(a).name.localeCompare(entry(b).name)));break;
    case 'shuffle':change(()=>Table.shuffle(g.library),true);toast('Library shuffled');break;
    case 'many':
      if(!g.library.length)return toast('Library empty');
      if(['draw','mill','exile'].includes(v))drawMany(qty(),{draw:'hand',mill:'grave',exile:'exile'}[v]);
      else {const ids=g.library.slice(0,qty());batch={ids,kind:v,top:[...ids],away:[]};review()}break;
    case 'mark':case 'left':case 'right':{
      const {top,away}=batch,src=top.includes(id)?top:away,i=src.indexOf(id);
      src.splice(i,1);
      if(a==='mark')(src===top?away:top).push(id);
      else src.splice(Math.max(0,i+(a==='left'?-1:1)),0,id);
      review();break;
    }
    case 'commitReview':change(()=>{
      const {top,away,ids,kind}=batch;
      g.library.splice(0,ids.length,...top);
      (kind==='surveil'?g.grave:g.library).push(...away);
    });break;
    case 'tokens':tokenPanel();break;
    case 'preset':$('#tokenName').value=v;$('#pt').value=['Soldier','Goblin','Spirit'].includes(v)?'1/1':'';break;
    case 'addToken':change(()=>{
      const token={name:$('#tokenName').value.trim()||'Token',pt:$('#pt').value};
      for(let i=0;i<Math.min(qty(),99);i++){g.cards[++g.seq]={token};g.board.push(g.seq)}
    });break;
    case 'dice':case 'roll':modal('Dice & coin',`<h1 class="roll">${id===2?(Math.random()>.5?'Heads':'Tails'):id?1+Math.floor(Math.random()*id):icon('dice')}</h1><div class="grid">${[2,6,8,10,12,20].map(n=>btn('roll:'+n,n===2?'Flip coin':'D'+n)).join('')}</div>`);break;
  }
}
function bottomHand(ids){
  const left=g.mulls-1-ids.length;
  modal('Put '+left+' on the bottom',`<div class="gallery">${g.hand.map(i=>`<button class="result ${ids.includes(i)?'marked':''}" data-bottom="${i}">${picture(i)}${esc(entry(i).name)}</button>`).join('')}</div>${btn('bottomDone','Keep hand','primary full',left?'disabled':'')}`,'wide');
  refreshImages();
  sheet.querySelectorAll('[data-bottom]').forEach(el=>el.onclick=()=>{
    const i=+el.dataset.bottom;
    if(ids.includes(i))bottomHand(ids.filter(v=>v!==i));else if(left)bottomHand([...ids,i]);
  });
  $('[data-a="bottomDone"]').onclick=()=>change(()=>ids.forEach(i=>Table.move(g,i,'library',false,g.library.length)));
}
let drag,blockClick=0,zoomMode=false;
function updateZoomMode(){
  const button=$('.magnifier'),level=$('#pinchLevel');
  if(!button||!level)return;
  button.setAttribute('aria-pressed',String(zoomMode||magnifying));
  button.setAttribute('aria-label',zoomMode?'Lock zoom and resume play':'Battlefield zoom');
  level.hidden=!zoomMode;
  if(zoomMode)level.textContent='Done · '+Math.round($('#pan').zoom*100)+'%';
}
// A dialog can take the pointer release away from the battlefield.
// Clear transient contacts without changing the chosen zoom or scroll offset.
function resetGesture(){
  resetDrag();
  if(pinch?.changed)save('size',size);
  fingers.clear();pinch=null;
}
function setZoomMode(enabled){
  resetGesture();
  zoomMode=enabled;
  updateZoomMode();
}
// Capture before selection handlers so viewing a card cannot choose it for a mulligan.
document.addEventListener('click',e=>{
  if((zoomMode||pinch||performance.now()<blockClick)&&e.target.closest('#pan')){e.stopPropagation();return}
  if(!magnifying||reader.open||e.target.closest('.comboGlow'))return;
  const source=e.target.closest('button.card,button.result,button.tile');
  if(!source)return;
  const zone=source.dataset.a?.split(':')[1];
  const id=source.classList.contains('tile')
    ? (zone!=='library'&&g[zone]?.length===1?g[zone][0]:null)
    : Number(source.querySelector('[data-picture]')?.dataset.picture);
  if(!id)return;
  e.stopPropagation();
  magnify(id,source);
},true);
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');
  if(!b||b.disabled)return;
  if(performance.now()<blockClick&&b.classList.contains('card'))return;
  if(g?.opening&&g.mulls>1&&!sheet.open&&/^(card|draw|next|tokens|zone|more)/.test(b.dataset.a))return bottomHand([]);
  doAction(b);
});
function resetDrag(){
  if(!drag)return;
  clearTimeout(drag.arm);clearTimeout(drag.timer);drag.ghost?.remove();drag.el.classList.remove('held','lift');drag=null;
  $('.target')?.classList.remove('target');
}
app.oncontextmenu=e=>{
  const card=e.target.closest('[data-id]');
  if(card){e.preventDefault();if(pinch||zoomMode&&card.closest('#pan'))return;resetDrag();inspect(+card.dataset.id)}
};
// Own touches only within the battlefield. A second finger cancels every
// pending tap, long press or drag until both fingers have lifted.
const fingers=new Map();
let pinch=null;
function measure(pan){
  const [a,b]=fingers.values(),rect=pan.getBoundingClientRect();
  return {distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),
    x:(a.x+b.x)/2-rect.left,y:(a.y+b.y)/2-rect.top};
}
function anchorAt(pan,x,y){
  let best=null,dist=Infinity;
  for(const [id,[left,top]] of pan.board.positions){
    const dx=pan.scrollLeft+x-left,dy=pan.scrollTop+y-top;
    if(dx*dx+dy*dy<dist){
      dist=dx*dx+dy*dy;
      best={id,dx:dx/pan.step,dy:dy/pan.step,x,y};
    }
  }
  return best;
}
app.addEventListener('pointerdown',e=>{
  const pan=e.target.closest('#pan');
  if(e.pointerType!=='touch'||sheet.open||reader.open)return;
  // A new primary touch starts a new sequence, even if the browser
  // dropped an earlier pointerup or pointercancel during a view change.
  if(e.isPrimary&&(fingers.size||pinch))resetGesture();
  if(!pan)return;
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(fingers.size===2){
    resetDrag();
    // While locked, consume the contact without dispatching a tap or a zoom.
    if(!zoomMode){pinch={blocked:true};return}
    const m=measure(pan);
    pinch={pan,start:m.distance,zoom:pan.zoom,anchor:anchorAt(pan,m.x,m.y)};
  }
},true);
app.addEventListener('pointermove',e=>{
  if(!fingers.has(e.pointerId))return;
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(!zoomMode||!pinch||pinch.blocked||fingers.size!==2)return;
  const m=measure(pinch.pan);
  if(!pinch.changed&&Math.abs(m.distance-pinch.start)<Math.max(10,pinch.start*.05))return;
  pinch.changed=true;
  setZoom(pinch.zoom*m.distance/pinch.start,false,{...pinch.anchor,x:m.x,y:m.y});

},true);
function endFinger(e){
  if(!fingers.delete(e.pointerId)||!pinch)return;
  blockClick=performance.now()+400;
  if(!fingers.size){
    if(pinch.changed)save('size',size);
    pinch=null;
  }
}
// Also catch releases retargeted to another element outside #app.
window.addEventListener('pointerup',endFinger,true);
window.addEventListener('pointercancel',endFinger,true);
window.addEventListener('blur',()=>{
  setZoomMode(false);
});
app.onpointerdown=e=>{
  const el=e.target.closest('[data-id]');
  if(pinch||!e.isPrimary||e.button!==0||sheet.open)return;
  blockClick=0;
  const pan=e.target.closest('#pan');
  if(!pan && (magnifying||!el))return;
  const rail=pan?.lanes&&e.target.closest('.laneRail');
  if(pan?.lanes&&!rail)return;
  const navigating=pan&&zoomMode;
  resetDrag();
  const id=el ? +el.dataset.id : null;
  drag={id,el:el||pan,x:e.clientX,y:e.clientY,hand:g.hand.includes(id),pan:rail||pan,rail,
    left:(rail||pan)?.scrollLeft,top:pan?.scrollTop,move:!rail&&!navigating&&e.pointerType==='mouse'&&!magnifying&&!!el};
  drag.el.setPointerCapture(e.pointerId);
  if(!el||navigating)return;
  if(pan&&!rail&&!magnifying&&!drag.move)drag.arm=setTimeout(()=>{
    drag.move=true;el.classList.add('lift');
  },380);
  drag.timer=setTimeout(()=>{
    blockClick=performance.now()+450;resetDrag();
    if(g.opening&&g.mulls>1)bottomHand([]);else inspect(id);
  },pan?720:425);
};
const under=e=>document.elementFromPoint(e.clientX,e.clientY)?.closest('#mat,.tile,[data-zone]');
app.onpointermove=e=>{
  if(!drag||!e.isPrimary)return;
  const d=drag,dx=e.clientX-d.x,dy=e.clientY-d.y;
  if(d.pan&&!d.move){
    if(!d.panning&&Math.hypot(dx,dy)<7){
      if(Math.hypot(dx,dy)>=4)clearTimeout(d.arm);
      return;
    }
    clearTimeout(d.arm);clearTimeout(d.timer);d.panning=true;
    if(d.rail&&e.pointerType==='touch')return;
    d.pan.scrollLeft=d.left-dx;d.pan.scrollTop=d.top-dy;
    return;
  }
  if(!d.ghost){
    if(Math.hypot(dx,dy)<9)return;
    if(d.hand&&Math.abs(dx)>Math.abs(dy)&&e.pointerType==='touch'){resetDrag();return}
    clearTimeout(d.timer);
    if(g.opening&&g.mulls>1){resetDrag();bottomHand([]);return}
    d.ghost=d.el.cloneNode(true);d.ghost.className='card ghost';document.body.append(d.ghost);d.el.classList.add('held');
  }
  d.ghost.style.cssText='left:'+e.clientX+'px;top:'+e.clientY+'px';
  $('.target')?.classList.remove('target');under(e)?.classList.add('target');
};
app.onpointercancel=resetDrag;
app.onpointerup=e=>{
  if(!drag||!e.isPrimary)return;
  const {id,ghost,panning}=drag;resetDrag();
  if(panning){blockClick=performance.now()+300;return}
  if(!ghost)return;
  blockClick=performance.now()+300;
  const target=under(e);if(!target)return;
  if(target.id==='mat'){
    const b=$('#surface').getBoundingClientRect(),step=$('#pan').step;
    change(()=>{
      if(!g.board.includes(id))return Table.move(g,id,'board');
      g.board.splice(g.board.indexOf(id),1);g.board.push(id);
      const {ox=0,oy=0}=$('#pan').board;
      g.cards[id].xy=[(e.clientX-b.left-ox)/step,(e.clientY-b.top-oy)/step,1];
    });
  }else{
    const z=target.dataset.zone||target.dataset.a.split(':')[1];
    if(z==='command'&&!entry(id).commander)return toast('Only your commander can go here');
    transfer(id,z);
  }
};
home();
if(location.hash==='#import')importer();
if(location.hash==='#demo')start(sample);


