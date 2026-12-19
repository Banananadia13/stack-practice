'use strict';
window.ComboGuide=(()=>{
  const key=name=>name.split(/\s+\/{1,2}\s+/)[0].normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
  const zones={B:'Battlefield',H:'Hand',G:'Graveyard',E:'Exile',L:'Library',C:'Command zone',S:'Stack'};
  const active=()=>deck&&!globalThis.Friends?.playing;
  let state;
  function storage(id,record){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('stack-practice-combos',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('decks');
      req.onerror=req.onblocked=reject;
      req.onsuccess=()=>{
        const db=req.result;
        try{
          const tx=db.transaction('decks',record===undefined?'readonly':'readwrite');
          const store=tx.objectStore('decks');
          const op=record===undefined?store.get(id):record===null?store.delete(id):store.put(record,id);
          tx.oncomplete=()=>resolve(op.result);tx.onabort=reject;
        }catch(err){reject(err)}finally{db.close()}
      };
    });
  }
  function install(s,record){
    s.data=record;s.byCard=new Map();
    for(const row of record.rows)for(const k of new Set(row.uses.map(x=>key(x.name)))){
      if(!s.byCard.has(k))s.byCard.set(k,[]);
      s.byCard.get(k).push(row);
    }
  }
  function current(){
    if(state?.deck===deck)return state;
    const s=state={deck,enabled:false,signature:JSON.stringify(deck.list.map(c=>[key(c.name),!!c.commander])),loading:true};
    storage(deck.id).then(r=>{
      if(r?.signature===s.signature)install(s,r);
    }).catch(()=>s.error='Local storage unavailable. You can still scan for this game.').finally(()=>{
      s.loading=false;update(s);
    });
    return s;
  }
  function update(s){
    if(!active()||s!==state||deck!==s.deck)return;
    if($('#comboMenu'))menu();
    const badge=$('.comboToggle');
    if(badge)badge.setAttribute('aria-pressed',String(s.enabled));
    for(const el of document.querySelectorAll('.card[data-id]'))el.classList.toggle('comboGlow',matches(+el.dataset.id));
  }
  function matches(id){
    return !!(active()&&state?.deck===deck&&state.enabled&&g.cards[id]&&!g.cards[id].token&&
      (g.board.includes(id)||g.hand.includes(id))&&state.byCard.has(key(entry(id).name)));
  }
  function button(){
    if(!active())return '';
    const s=current();
    return ib('combos','links','Combo hints','flat comboToggle','aria-pressed="'+s.enabled+'"');
  }
  function toggle(){
    const s=current();
    if(!s.data?.rows.length)return menu();
    s.enabled=!s.enabled;update(s);toast(s.enabled?'Combo hints on · tap orange cards':'Combo hints off');
  }
  function menu(){
    const s=current(),r=s.data;
    modal('Combo hints',`<div id="comboMenu">
      <strong>${esc(deck.name)}</strong>
      <p>${r? r.rows.length+' combos · '+s.byCard.size+' named cards':'Find combos using cards in this deck.'}</p>
      ${r?.rows.length?btn('comboSwitch','Orange highlights <b>'+(s.enabled?'On':'Off')+'</b>','comboSwitch full','aria-pressed="'+s.enabled+'"')+btn('comboList','Browse all combos','full'):''}
      ${r?'<small>'+(s.volatile?'Available this session only':'Saved offline · '+new Date(r.time).toLocaleDateString())+'</small>':''}
      ${s.error?'<p class="comboError">'+esc(s.error)+'</p>':''}
      ${s.loading?'<p>Checking saved combos…</p>':s.worker?'<p id="comboProgress">Checking the Spellbook index…</p>'+btn('comboCancel','Cancel','full'):btn('comboSync',icon('download')+(r?'Refresh combos':'Download & enable'),'primary full')}
      ${r&&!s.worker?btn('comboDelete','Remove saved combos','flat full'):''}
      <p>Tap an orange card for its partners and setup. Hold it for normal card actions.</p>
      <small>Matches named cards and commander requirements locally. Generic card categories are excluded. Check timing, mana and other conditions before playing.</small>
      <small>Data from <a href="https://commanderspellbook.com/" target="_blank" rel="noopener noreferrer">Commander Spellbook</a>. Your deck stays on this device.</small></div>`,'comboPanel');
  }
  function stop(s){
    clearTimeout(s.timer);s.worker?.terminate();s.worker=null;
  }
  function sync(){
    const s=current();
    if(s.loading||s.worker)return;
    s.error='';
    function fail(){
      stop(s);s.error='Could not download combos. Check your connection and retry.'+(s.data?' Previous results kept.':'');update(s);
    }
    try{
      const worker=s.worker=new Worker('spellbook-worker.js?v=16');
      s.timer=setTimeout(fail,120000);
      worker.onerror=fail;
      worker.onmessage=async({data})=>{
        if(worker!==s.worker)return;
        if(data.progress){
          if(s===state&&$('#comboProgress'))$('#comboProgress').textContent=data.progress.toLocaleString()+' combos checked…';
          return;
        }
        if(data.error)return fail();
        stop(s);s.loading=true;
        const record={signature:s.signature,time:Date.now(),rows:data.rows};
        const enable=!s.data||s.enabled||!s.data.rows.length;
        s.volatile=false;
        try{await storage(s.deck.id,record)}catch{s.volatile=true;s.error='Could not save offline. Check device storage.'}
        s.loading=false;install(s,record);s.enabled=enable&&record.rows.length>0;
        update(s);
        if(active()&&state===s&&deck===s.deck)toast(record.rows.length+' combos found'+(s.volatile?'':' · saved offline'));
      };
      worker.postMessage(deck.list);menu();
    }catch{fail()}
  }
  function locationOf(x){
    const places=[];
    for(const z of ['board','hand','command','grave','exile','library']){
      const copies=g[z].filter(id=>!g.cards[id].token&&key(entry(id).name)===key(x.name));
      if(copies.length)places.push(labels[z]+(copies.length>1?' ×'+copies.length:'')+(copies.some(i=>g.cards[i].tapped)?' (tapped)':''));
    }
    return places.join(', ')||'Check card';
  }
  function piece(x){
    const required=x.zoneLocations.map(z=>zones[z]||z).join(' or ');
    const conditions=[required,x.mustBeCommander?'Must be commander':'',x.battlefieldCardState,x.graveyardCardState,x.libraryCardState,x.exileCardState].filter(Boolean);
    return `<li><b>${x.quantity>1?x.quantity+' × ':''}${esc(x.name)}</b> <span>${esc(locationOf(x))}</span><small>Needs · ${esc(conditions.join(' · ')||'See steps')}</small></li>`;
  }
  function show(id){
    const s=current(),name=id?entry(id).name:'',rows=id?s.byCard.get(key(name)):s.data.rows;
    const block=(label,value)=>value?'<h3>'+label+'</h3><p>'+esc(value)+'</p>':'';
    const title=x=>x.uses.map(u=>u.name).filter(n=>!id||key(n)!==key(name)).join(' + ')||name;
    const items=rows.map((x,i)=>`<details ${i===0&&id?'open':''}><summary>${esc(title(x))}<small>${esc(x.results.join(' · '))}</small></summary>
      <ul>${x.uses.map(piece).join('')}</ul>
      ${block('Mana',x.mana)}${block('Conditions',[x.notable,x.easy].filter(Boolean).join('\n'))}
      ${block('Steps',x.steps)}${block('Notes',x.notes)}
      <a href="https://commanderspellbook.com/combo/${encodeURIComponent(x.id)}/" target="_blank" rel="noopener noreferrer">Commander Spellbook ↗</a></details>`).join('');
    modal(id?name:'Deck combos',`<div class="line">${id?btn('inspect:'+id,'Card actions','primary'):''}${btn('comboMenu','Combo settings')}</div>
      <p>${rows.length} combo${rows.length===1?'':'s'} · Check the setup before playing.</p>${items}`,'comboPanel');
  }
  function handle(a){
    if(!active())return false;
    if(a==='combos')toggle();
    else if(a==='comboMenu')menu();
    else if(a==='comboSwitch'){toggle();closePanel()}
    else if(a==='comboList')show();
    else if(a==='comboSync')sync();
    else if(a==='comboCancel'){stop(state);menu()}
    else if(a==='comboDelete')ask('Remove combos?','Only the combo download for this deck will be removed.','comboErase','Remove');
    else if(a==='comboErase'){
      const s=current();storage(s.deck.id,null).then(()=>{s.enabled=false;s.data=null;s.error='';s.byCard=null;update(s);if(s===state&&deck===s.deck)menu()}).catch(()=>toast('Could not remove download'));
    }else return false;
    return true;
  }
  return {matches,button,handle,show,forget:id=>storage(id,null).catch(()=>{})};
})();
