'use strict';
// Private cards stay in this tab. The room carries only the public projection.
const Friends=(()=>{
  let lan=null;
  let session=null,room=null,peer=null,uplink=null,ready=false,playing=false,host=false;
  let links=new Map(),pending=new Map(),inbox=[],watch,view='',privateLook=null;
  const linkId=code=>'stackpractice14-'+code;
  const random=()=>crypto.randomUUID();
  const me=()=>room?.players.find(p=>p.id===session.id);
  const player=id=>room.players.find(p=>p.id===id);
  const active=()=>room.players[room.index];
  const action=(key,label,cls='')=>btn('mp:'+esc(key),label,cls);
  const row=(title,body)=>`<div class="mpRow"><strong>${esc(title)}</strong><div class="line">${body}</div></div>`;
  const reminders=new Map([
    ['Rhystic Study','Whenever an opponent casts a spell, ask whether they pay 1. If they decline, you may draw.'],
    ['Smothering Tithe','Whenever an opponent draws a card, ask whether they pay 2. If they decline, create a Treasure.'],
    ['Mystic Remora','When an opponent casts a noncreature spell, ask whether they pay 4. If they decline, you may draw.'],
    ['Esper Sentinel','Check the first noncreature spell each opponent casts each turn. The payment is this creature’s power.'],
    ['Rule of Law','Each player may cast only one spell each turn.'],
    ['Deafening Silence','Each player may cast only one noncreature spell each turn.'],
    ['Propaganda','Pay 2 for each creature attacking this player.'],
    ['Rest in Peace','Exile cards and tokens that would enter a graveyard.'],
    ['Torpor Orb','Creatures entering do not cause abilities to trigger.'],
    ['Drannith Magistrate','Opponents may cast spells only from their hands.']
  ]);
  const stages=['Upkeep','Draw','Main 1','Combat','Main 2','End'];
  const pack=(id)=>{
    const c=g.cards[id],e=entry(id),part=info(id);
    return {id,row:Table.rowFor(c,e,part.type),name:e.name,pt:e.pt||'',type:part.type||'',text:part.text||'',art:face(id)||'',
      tapped:!!c.tapped,counters:c.counters||{},effect:c.effect??(g.board.includes(id)?reminders.get(e.name)||'':''),goad:c.goad||'',borrowed:c.borrowed||'',
      attachment:c.parent&&g.board.includes(c.parent)?entry(c.parent).name:''};
  };
  function visible(){
    return {board:g.board.map(pack),command:g.command.map(pack),grave:g.grave.map(pack),exile:g.exile.map(pack),
      hand:g.hand.length,library:g.library.length,opening:g.opening};
  }
  function checkpoint(){
    if(!session)return;
    if(playing)session.game=g;
    if(host)session.room=room;
    save(session.local?'localFriends':'friends',session);
  }
  function send(c,m){if(c?.open)c.send(m)}
  function broadcast(){
    checkpoint();
    for(const c of links.values())send(c,{type:'state',room});
    display();
  }
  function log(s){room.log.unshift(s);room.log.length=Math.min(room.log.length,40)}
  function publish(){
    if(!playing)return;
    checkpoint();
    post({type:'board',state:visible()});
  }
  function post(m){
    if(host)receive(session.id,m);
    else if(ready)send(uplink,m);
    else toast('Reconnecting to host…');
  }
  function deliver(id,m){
    if(id===session.id)message(m);else send(links.get(id),m);
  }
  function receive(id,m){
    const p=player(id);
    if(!p||!m||!room.started)return;
    const target=player(m.to);
    if(lan&&m.type==='sealed'&&target?.online){
      deliver(target.id,{type:'sealed',from:id,iv:m.iv,body:m.body});return;
    }
    if(m.type==='board'&&room.started){
      if(!['board','grave','command','exile'].every(z=>Array.isArray(m.state?.[z])))return;
      if(m.state.board.concat(m.state.grave,m.state.command,m.state.exile).some(c=>!c||!Number.isSafeInteger(c.id)||typeof c.name!=='string'||typeof c.art!=='string'))return;
      if(!Number.isSafeInteger(m.state.hand)||!Number.isSafeInteger(m.state.library))return;
      if(p.state){
        for(const c of m.state.board.filter(c=>!p.state.board.some(x=>x.id===c.id)))log(p.name+' played '+c.name);
        if(p.state.opening&&!m.state.opening)log(p.name+' kept their hand');
      }
      p.state=m.state;
    }else if(m.type==='phase'&&p===active()){
      room.phase=(room.phase+1)%stages.length;
      log(p.name+' · '+stages[room.phase]);
    }else if(m.type==='damage'&&target&&Number.isInteger(m.delta)&&Math.abs(m.delta)<=999){
      const before=target.damage[id]||0;
      target.damage[id]=Math.max(0,before+m.delta);
      target.life-=target.damage[id]-before;
      log(target.name+' · '+target.damage[id]+' commander damage from '+p.name);
    }else if(m.type==='stack'&&m.text){
      room.stack.unshift({id:random(),name:p.name,text:String(m.text).slice(0,150)});
      log(p.name+' added '+room.stack[0].text);
    }else if(m.type==='resolve'&&room.stack[0]?.id===m.item){
      log(p.name+' cleared '+room.stack.shift().text);
    }else if(m.type==='life'&&target&&Number.isSafeInteger(m.delta)){
      target.life+=m.delta;
      log(p.name+' changed '+target.name+' to '+target.life+' life');
    }else if(m.type==='pass'&&room.started&&m.turn===room.turn&&(p===active()||id===room.owner)){
      room.index=(room.index+1)%room.players.length;room.turn++;room.phase=0;
      log(active().name+' starts turn '+room.turn);
    }else if(m.type==='request'&&target&&target.online){
      deliver(target.id,{...m,from:id});return;
    }else if(m.type==='note'){
      log(p.name+' · '+String(m.text).slice(0,160));
    }else return;
    broadcast();
  }
  function message(m){
    if(!m||!session)return;
    if(lan&&m.type==='sealed'&&playing){
      const origin=player(m.from),local=lan;
      if(origin)local.unseal(origin.pub,m).then(({cards})=>{
        if(lan!==local||!Array.isArray(cards))return;
        privateLook={from:origin.id,cards};paint();toast('Private reveal · open Table');
      }).catch(()=>toast('Request a new reveal.'));
      return;
    }
    if(m.type==='state'){
      if(!Array.isArray(m.room?.players)||!m.room.players.every(p=>/^[-a-f0-9]{36}$/.test(p.id)))return;
      room=m.room;ready=true;if(lan)session.code=room.code;
      if(!me())return;
      const first=room.started&&!playing;
      display();
      if(first)publish();
    }else if(m.type==='request'){
      if(m.op==='receive'&&typeof m.card?.name!=='string')return;
      inbox.push(m);paint();
      toast((player(m.from)?.name||'Player')+' sent a request · open Table');
    }else if(m.type==='end'){leave(true);toast('The host ended this room.')}
    else if(m.type==='deny'){leave(false);toast('Room full, locked or request declined.')}
  }
  function display(){
    if(!room.started)return lobby();
    if(!playing){
      playing=true;closePanel();deck=lookup(session.deck);
      g=session.game||Table.game(deck);undo=[];redo=[];handMode=1;magnifying=false;zoomMode=false;
      session.seen??=room.turn;
      render();resolveDeck(deck);
    }
    g.life=me().life;g.turn=room.turn;
    if(room.turn!==session.seen){
      session.seen=room.turn;
      if(active()===me()&&!g.opening){
        Table.next(g,autoDraw);g.turn=room.turn;
        for(const id of g.board)if(g.cards[id].goad===session.id)delete g.cards[id].goad;
        undo=[];redo=[];render();publish();
      }
      const fx=effects().filter(({p})=>p!==active());
      toast(active().name+'’s turn'+(fx.length?' · '+fx.map(({c})=>c.name).join(', '):''));
    }
    for(const id of g.board){
      const c=g.cards[id];
      if(c.goad===active().id&&room.turn>c.goadTurn){delete c.goad;render();publish()}
    }
    checkpoint();paint();
  }
  function accept(c,hello){
    const existing=player(hello.id);
    if(existing&&session.keys[hello.id]!==hello.secret)return c.close();
    if(!existing&&(room.started||room.players.length>=6))return send(c,{type:'deny'});
    const p=existing||{id:hello.id,name:hello.name,commander:hello.commander,life:room.life,damage:{}};
    if(!existing){room.players.push(p);session.keys[p.id]=hello.secret}
    p.online=true;p.address=c.peer;if(lan)p.pub=hello.pub;
    const old=links.get(p.id);links.set(p.id,c);old?.close();
    c.on('data',m=>{if(links.get(p.id)===c)receive(p.id,m)});
    c.on('close',()=>{if(links.get(p.id)===c){links.delete(p.id);p.online=false;broadcast()}});
    broadcast();
  }
  function incoming(c){
    if(c.metadata?.kind==='private'){
      c.on('data',m=>{
        const p=room?.players.find(p=>p.address===c.peer);
        if(!playing||!p||!Array.isArray(m?.cards)||!m.cards.every(c=>Number.isSafeInteger(c?.id)&&typeof c.name==='string'))return;
        privateLook={from:p.id,cards:m.cards};paint();toast('Private reveal · open Table');
      });return;
    }
    if(!host)return c.close();
    c.on('data',function hello(m){
      if(m?.type!=='hello'||!c.open||!session||!host||typeof m.name!=='string'||typeof m.commander!=='string'||!/^[-a-f0-9]{36}$/.test(m.id)||typeof m.secret!=='string'||m.id===room.owner)return;
      c.off('data',hello);
      if(player(m.id))return accept(c,m);
      if(room.started||pending.size>=8)return send(c,{type:'deny'});
      pending.set(m.id,{c,m});
      c.on('close',()=>{if(pending.get(m.id)?.c===c){pending.delete(m.id);if(!playing&&session)lobby()}});
      lobby();
    });
  }
  function pair(){
    const local=lan;
    view='';
    local.pair(host,c=>{
      if(host){
        incoming(c);
        if(playing)control();else lobby();
        return;
      }
      uplink=c;
      c.on('data',m=>{if(c===uplink)message(m)});
      c.on('close',()=>{
        if(c!==uplink)return;
        uplink=null;ready=false;
        if(playing){paint();toast('Disconnected · Table → Reconnect')}else lobby();
      });
      send(c,{type:'hello',id:session.id,name:session.name,secret:session.secret,commander:session.commander,pub:local.pub});
      if(playing)closePanel();else lobby();
      if(playing)send(c,{type:'board',state:visible()});
    },()=>playing?control():lobby());
  }
  function connect(){
    if(!peer?.open||host||ready||uplink)return;
    const c=uplink=peer.connect(linkId(session.code),{reliable:true});
    c.on('open',()=>send(c,{type:'hello',id:session.id,secret:session.secret,name:session.name,commander:session.commander}));
    c.on('data',m=>{
      if(c!==uplink)return;
      const back=!ready&&playing&&m.type==='state';
      message(m);if(back)publish();
    });
    const lost=()=>{if(uplink!==c)return;uplink=null;ready=false;if(playing)paint();else if(session)lobby()};
    c.on('close',lost);c.on('error',lost);
    setTimeout(()=>{if(c===uplink&&!c.open){lost();c.close()}},12000);
  }
  function script(src){
    return new Promise((ok,fail)=>{
      const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=fail;
      document.head.append(s);
    });
  }
  async function boot(s){
    if(session)return;
    session=s;host=s.host;room=s.room||null;ready=false;
    if(host)for(const p of room.players)p.online=p.id===s.id;
    checkpoint();lobby();
    try{
      if(s.local){
        const local=await LocalTable.create();
        if(s!==session)return local.destroy();
        peer=lan=local;
        if(host){ready=true;me().pub=lan.pub;display();if(playing)publish()}
        else pair();
        return;
      }
      if(!window.Peer)await script('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js');
      if(s!==session)return;
      const node=peer=new Peer(host?linkId(s.code):random(),{secure:true});
      node.on('connection',incoming);
      node.on('open',()=>{
        if(node!==peer)return;
        if(host){ready=true;me().address=node.id;display();if(playing)publish()}
        else connect();
      });
      node.on('error',e=>{
        if(node!==peer)return;
        if(e.type==='unavailable-id'||node.destroyed){leave(false);toast('Could not open room. Retry or create a new code.')}
        else toast('Connection issue · check room code and Wi-Fi');
      });
      watch=setInterval(()=>{
        if(node.disconnected&&!node.destroyed)node.reconnect();
        if(!host)connect();
      },4000);
    }catch{leave(false);toast(s.local?'Local pairing needs a browser with WebRTC support.':'Could not load multiplayer. Check your internet connection.')}
  }
  function leave(clear){
    if(!session)return;
    if(reader.open)reader.close();
    if(clear&&host)for(const c of links.values())send(c,{type:'end'});
    if(clear)save(session.local?'localFriends':'friends',null);else checkpoint();
    clearInterval(watch);
    session=null;room=null;playing=ready=host=false;view='';links.clear();pending.clear();inbox=[];privateLook=null;
    const node=peer;lan=peer=uplink=null;node?.destroy();home();
  }
  function setup(code='',local=false){
    const previous=read(local?'localFriends':'friends',null);
    modal('Multiplayer Table',`
    <div class="grid lanModes">${action('setup','Online',local?'':'primary')}${action('local','Local Wi-Fi',local?'primary':'')}</div>
    ${local?'<p id="lanSetup">Experimental · 2–6 players</p><small>Use the same Wi-Fi or hotspot. Download the app and decks on every phone before going offline. The host pairs each guest separately.</small>':''}
    ${previous&&lookup(previous.deck)?action(local?'resumeLocal':'resume','Resume room '+esc(previous.code),'full'):''}
    <label>Display name<input id="mpName" maxlength="20" value="${esc(previous?.name||'')}" placeholder="Your name"></label>
    <label>Choose a deck<select id="mpDeck">${[...decks,sample].map(d=>`<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')}</select></label>
    ${local?action('guest','Join local table','full'):`<div class="line"><input id="mpCode"  inputmode="numeric" maxlength="6" placeholder="Room code" value="${esc(code)}">${action('join','Join','primary')}</div>`}
    <div class="line"><label>Starting life<input id="mpLife" type="number" value="40"></label>${action(local?'host':'create',local?'Host local table':'Create room','full')}</div>
    <small>${local?'No internet required.':'2–6 friends · Internet required.'} The host keeps the table running. Starting another room replaces your saved multiplayer session. Solo saves stay separate.</small>`);
  }
  function enter(create,local=false){
    const name=$('#mpName').value.trim(),d=lookup($('#mpDeck').value);
    const code=create||local?String(100000+Math.floor(Math.random()*900000)):$('#mpCode').value.trim();
    if(!name)return toast('Enter your display name.');
    if(!/^\d{6}$/.test(code))return toast('Enter a name and a six-digit room code.');
    const life=Math.max(1,Math.min(999,Math.floor(+$('#mpLife').value)||40));
    const id=random(),commander=d.list.filter(c=>c.commander).map(c=>c.name).join(' & ')||'No commander';
    const s={local,host:create,id,code,name,deck:d.id,secret:random(),commander};
    if(create){
      s.keys={};s.room={owner:id,started:false,life,index:0,turn:1,phase:0,stack:[],log:[],players:[{id,name,commander,life,online:true,damage:{}}]};
    }
    boot(s);
  }
  function lobby(){
    if(!session||playing||lan?.pairing)return;
    const url=location.origin+location.pathname+'#room-'+session.code;
    modal(session.local?'Local Wi-Fi':'Room '+session.code,`
      ${session.local?(lan?(host?action('pair','Pair player','primary full'):uplink?'<p>Connected · waiting for host</p>':action('pair','Reconnect','primary full')):'Preparing…'):`<div class="mpInvite"><div><small>${ready?'ROOM CODE':host?'CONNECTING…':'WAITING FOR HOST…'}</small><b>${session.code}</b></div>${action('invite','Copy link')}</div>
      ${host&&ready?'<div id="mpQR"></div>':''}`}
      ${[...pending].map(([id,{m}])=>row(m.name,action('approve:'+id,'Admit','primary')+action('reject:'+id,'Decline'))).join('')}
      ${room?.players.map(p=>row(p.name,`<small>${esc(p.commander)} · ${p.online?'Ready':'Away'}</small>`)).join('')||''}
      ${host&&ready&&room.players.filter(p=>p.online).length>=2?action('begin','Shuffle order & start','primary full'):''}
      <small>Choose your deck before joining. Keep the host screen open.</small>
      ${action('exit','Leave room','full')}`,'mpLobby');
    if($('#mpQR')){
      const el=$('#mpQR');
      const show=()=>{if(el.isConnected&&window.QRCode)new QRCode(el,{text:url,width:116,height:116})};
      if(window.QRCode)show();else script('https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js').then(show).catch(()=>{});
    }
  }
  function imageOf(c){
    return /^https:\/\/(cards|c\d+)\.scryfall\.io\//.test(c.art)?`<img src="${esc(c.art)}" alt="" loading="lazy">`:'';
  }
  function effects(){
    return room.players.flatMap(p=>(p.state?.board||[]).filter(c=>c.effect).map(c=>({p,c})));
  }
  function paint(){
    if(!playing||!$('#mat'))return;
    let bar=$('#mpBar');
    if(!bar){
      bar=document.createElement('div');bar.id='mpBar';
      $('#mat').append(bar);
      bar.style.top=($('#mat .bar').offsetTop+$('#mat .bar').offsetHeight+2)+'px';
    }
    const n=inbox.length+Number(!!privateLook),fx=effects();
    bar.innerHTML=action('control',!ready?(lan?'Table · Offline':'Reconnecting…'):n?'Table • '+n:'Table','mpMain')+
      (room.stack.length?action('control','Stack '+room.stack.length,'mpFx'):'')+
      (fx.length?action('effects',esc(fx[0].c.name)+(fx.length>1?' +'+(fx.length-1):''),'mpFx'):'')+
      room.players.map(p=>action('board:'+p.id,`${p.online?'':'○ '}${p===active()?'▶ ':''}${esc(p===me()?'You':p.name)} <b>${p.life}</b> <small>${esc(p.state?.hand??'–')} in hand</small>`,p===active()?'mpActive':'')).join('');
    $('.lifeToggle').textContent=me().life;
    $('.turn').textContent='T'+room.turn;
    const next=$('[data-a="next"]');
    next.disabled=!ready||active()!==me();
    next.innerHTML=icon('next')+(active()===me()?'Pass turn':'Waiting');
    if(view&&sheet.open&&$('#mpLive')){
      const pos=sheet.querySelector('section').scrollTop;
      if(view==='life')life();else if(view==='fx')showEffects();else if(view==='table')control();else board(view);
      sheet.querySelector('section').scrollTop=pos;
    }
  }
  function live(id,title,content){
    view=id;modal(title,'<div id="mpLive">'+content+'</div>','mpWide');
  }
  function life(){
    live('life','Life totals',room.players.map(p=>`<div class="lifeRow"><strong>${esc(p.name)}</strong>${[-5,-1,0,1,5].map(n=>action('life:'+p.id+':'+n,n?(n>0?'+':'')+n:String(p.life),n?'':'lifeNumber')).join('')}</div>`).join('')+'<small>Tap a total to set it directly.</small>');
  }
  function control(){
    const requests=inbox.map((m,i)=>row((player(m.from)?.name||'Player')+' · '+requestLabel(m),
      action('yes:'+i,'Allow','primary')+action('no:'+i,'Decline'))).join('');
    live('table',lan?'Local Wi-Fi':'Table · '+session.code,`
      <p>${esc(active().name)}’s turn · ${room.turn} ${ready?'':'· Reconnecting'}</p>
      <div class="line">${action('phase',stages[room.phase]+(me()===active()?' →':''))}${action('stack','Add to stack')}</div>
      ${room.stack.map((item,i)=>row(item.name+' · '+item.text,i?'':action('resolve:'+item.id,'Clear top'))).join('')}
      ${requests}${privateLook?action('look','View private reveal','primary full'):''}
      <div class="grid">${action('totals','Life totals')}${action('effects','Active effects')}
      ${room.players.map(p=>action('board:'+p.id,esc(p.name)+' · '+p.life)).join('')}
      ${host?action('pass','Advance turn'):''}${lan?(host?action('pair','Re-pair player'):!ready?action('pair','Reconnect'):''):action('invite','Copy link')}</div>
      <p>Recent actions</p>${room.log.slice(0,12).map(t=>'<small>'+esc(t)+'</small>').join('')}
      ${action('pause','Return home & save','full')}${action('exit',host?'End room':'Leave room','danger full')}`);
  }
  function battlefield(id,cards){
    const lanes=[[],[],[]];
    for(const c of cards){
      const lane=[0,1,2].includes(c.row)?c.row:Table.rowFor(c.pt?{token:c}:{},c,String(c.type||''));
      lanes[lane].push(c);
    }
    return '<div class="mpMat">'+lanes.map((lane,i)=>
      '<div class="mpLane"><div class="mpHeading">'+['Creatures','Other permanents','Lands'][i]+' · '+lane.length+'</div>'+
      '<div class="mpStrip">'+lane.map(c=>{
        const states=[c.tapped?'Tapped':'',c.goad?'Goaded':'',c.attachment?'On '+c.attachment:'',
          ...Object.entries(c.counters||{}).map(([k,n])=>k+' ×'+n)].filter(Boolean);
        return action('inspect:'+id+':'+c.id,
          '<span class="mpFace">'+imageOf(c)+'</span><span class="mpCaption">'+esc(c.name)+(c.pt?' '+esc(c.pt):'')+'</span>'+
          (states.length?'<span class="mpStatus">'+esc(states.join(' · '))+'</span>':''),
          'mpPermanent'+(c.tapped?' mpTapped':''));
      }).join('')+'</div></div>').join('')+'</div>';
  }
  function board(id){
    const p=player(id),s=p?.state;
    if(!s)return toast('Waiting for that board.');
    const offsets=view===id?[...sheet.querySelectorAll('.mpStrip')].map(el=>el.scrollLeft):[];
    const zones=['command','grave','exile'].map(z=>s[z].length?`
      <strong>${labels[z]} · ${s[z].length}</strong>
      <div class="mpCards">${s[z].map(c=>action('inspect:'+id+':'+c.id,
        imageOf(c)+'<span>'+esc(c.name)+' '+esc(c.pt||'')+'</span>'+
        (c.tapped?'<b>Tapped</b>':'')+(c.goad?'<b>Goaded</b>':'')+
        (c.attachment?'<small>Attached to '+esc(c.attachment)+'</small>':'')+
        Object.entries(c.counters||{}).map(([k,n])=>'<small>'+esc(k)+' ×'+esc(n)+'</small>').join(''))).join('')}</div>`:'').join('');
    live(id,p.name+' · '+p.life+' life',`
      <div class="line">${action('totals','Life')}${action('control','Table')}${action('back','My board')}</div>
      <p>${esc(s.hand)} in hand · ${esc(s.library)} in library ${s.opening?'· Mulligan':''}</p>
      ${battlefield(id,s.board)}
      <small>Commander damage · ${room.players.filter(o=>o!==p).map(o=>esc(o.name)+' '+(p.damage[o.id]||0)+'/21').join(' · ')}</small>
      ${p!==me()?action('damage:'+id,'My commander damage','full'):''}
      ${p!==me()&&s.hand?action('reveal:'+id,'Request hand reveal','full'):''}
      ${zones}`);
    sheet.querySelectorAll('.mpStrip').forEach((el,i)=>el.scrollLeft=offsets[i]||0);
  }
  const options={receive:'Put borrowed card into play',destroy:'Destroy',exile:'Exile',bounce:'Return to hand',tap:'Tap / untap',goad:'Goad',cast:'Cast with permission',discard:'Discard',reveal:'Reveal cards'};
  function requestLabel(m){
    return (options[m.op]||'Request')+(m.op==='reveal'?' · '+m.count+' random from hand':' · '+m.name);
  }
  function detail(p,c,z){
    if(!c)return toast('Card moved.');
    const ops=z==='board'?['destroy','exile','bounce','tap','goad']:z==='hand'?['discard','cast']:['cast'];
    modal(c.name,`<div class="mpDetail">${imageOf(c)}<div><strong>${esc(c.type)}</strong><p class="rules">${esc(c.text||c.pt)}</p>
      ${c.tapped?'<p>Tapped</p>':''}
      ${c.attachment?'<p>Attached to '+esc(c.attachment)+'</p>':''}
      ${Object.entries(c.counters||{}).map(([k,n])=>'<small>'+esc(k)+' ×'+esc(n)+'</small>').join('')}
      ${c.borrowed?'<p>Owner · '+esc(c.borrowed)+'</p>':''}
      ${c.goad?'<p>Goaded by '+esc(player(c.goad)?.name||'opponent')+'</p>':''}
      ${p!==me()?'<div class="grid">'+ops.map(op=>action('ask:'+p.id+':'+c.id+':'+z+':'+op,options[op])).join('')+'</div>':''}
      ${action(z==='hand'?'look':'board:'+p.id,'Back','full')}</div></div>`,'mpWide');
  }
  function showEffects(){
    live('fx','Active effects',effects().map(({p,c})=>`<h3>${esc(c.name)}</h3><small>${esc(p.name)}</small><p class="rules">${esc(c.effect)}</p>`).join('')||'<p>Hold a permanent on your board and choose Track effect to share a reminder.</p>');
  }
  function effect(id){
    const c=g.cards[id];
    modal('Track effect',`<strong>${esc(entry(id).name)}</strong><textarea id="mpText" rows="4" maxlength="800">${esc(c.effect||reminders.get(entry(id).name)||info(id).text||'')}</textarea>
      ${action('track:'+id,'Show at table','primary full')}${action('clear:'+id,'Stop tracking','full')}`);
  }
  function privateSend(p,m){
    if(lan){
      const local=lan;
      local.seal(p.pub,m).then(box=>{if(local===lan)post({type:'sealed',to:p.id,...box})}).catch(()=>toast('Could not send private reveal.'));
      return;
    }
    const c=peer.connect(p.address,{reliable:true,metadata:{kind:'private'}});
    c.on('open',()=>{send(c,m);setTimeout(()=>c.close(),8000)});
    c.on('error',()=>toast('Direct connection failed. Request again.'));
  }
  function allow(m){
    const p=player(m.from);
    if(!p?.online)return toast('Player disconnected.');
    if(m.op==='reveal'){
      const cards=Table.shuffle([...g.hand]).slice(0,Math.max(1,Math.min(g.hand.length,Number(m.count)||1))).map(pack);
      privateSend(p,{cards});return;
    }
    const id=m.id;
    if(!Number.isSafeInteger(id)||!['board','hand','grave','command','exile'].includes(m.zone)||Table.zone(g,id)!==m.zone||entry(id).name!==m.name)return toast('That card moved.');
    if(m.op==='cast'){
      const c=pack(id);
      change(()=>Table.move(g,id,'exile'),true);
      post({type:'request',to:p.id,op:'receive',card:c,name:c.name});return;
    }
    change(()=>{
      if(m.op==='tap')g.cards[id].tapped=!g.cards[id].tapped;
      if(m.op==='goad'){g.cards[id].goad=p.id;g.cards[id].goadTurn=room.turn}
      const z={destroy:'grave',discard:'grave',bounce:'hand',exile:'exile'}[m.op];
      if(z)Table.move(g,id,z);
    },true);
    post({type:'note',text:requestLabel(m)});
  }
  function handle(button){
    const [key,a,b,c,d,op]=button.dataset.a.split(':');
    if(lan?.pairing&&key==='close'){lan.handle('back');return true}
    if(key!=='mp'){
      if(session&&!playing&&key==='close'){leave(false);return true}
      if(!playing)return false;
      if(key==='offline'||key==='import'||key==='go'){toast('Return home to manage decks');return true}
      if(key==='home'){control();return true}
      if(key==='lifeSet'){life();return true}
      if(key==='life'){post({type:'life',to:session.id,delta:+a});return true}
      if(key==='next'){handle({dataset:{a:'mp:pass'}});return true}
      if(['restart','fresh','undo','redo'].includes(key)){toast('Unavailable at a shared table');return true}
      return false;
    }
    if(a==='setup')setup();
    else if(a==='local')setup('',true);
    else if(a==='host'||a==='guest')enter(a==='host',true);
    else if(a==='resumeLocal')boot(read('localFriends',null));
    else if(a==='pair')pair();
    else if(a==='lan')lan?.handle(b);
    else if(a==='join'||a==='create')enter(a==='create');
    else if(a==='resume')boot(read('friends',null));
    else if(a==='exit')ask('Leave table?',host?'This will end the room for everyone.':'Your seat will stay offline.','mp:confirm','Confirm');
    else if(a==='confirm')leave(true);
    else if(a==='pause')leave(false);
    else if(a==='invite')navigator.clipboard.writeText(location.origin+location.pathname+'#room-'+session.code).then(()=>toast('Invite link copied')).catch(()=>toast('Room '+session.code));
    else if(a==='approve'||a==='reject'){
      const q=pending.get(b);if(q){pending.delete(b);if(a==='approve')accept(q.c,q.m);else send(q.c,{type:'deny'});lobby()}
    }else if(a==='begin'&&host){
      room.players=Table.shuffle(room.players.filter(p=>p.online));room.started=true;
      for(const {c} of pending.values())send(c,{type:'deny'});pending.clear();
      log(active().name+' starts');broadcast();publish();
    }else if(a==='control')control();
    else if(a==='back')closePanel();
    else if(a==='pass'){
      if(!ready)return true;
      if(active()===me()&&room.players.some(p=>p.online&&(!p.state||p.state.opening)))return toast('Waiting for opening hands.');
      closePanel();post({type:'pass',turn:room.turn});
    }else if(a==='board')board(b);
    else if(a==='phase'){
      if(active()===me())post({type:'phase'});else toast('Only the active player can advance phases');
    }else if(a==='damage'){
      const delta=Number(prompt('Damage from your commander. Life is adjusted too. Use a negative number to correct it.','1'));
      if(delta)post({type:'damage',to:b,delta});
    }else if(a==='stack'){
      const text=prompt('Spell or ability and targets');
      if(text)post({type:'stack',text});
    }else if(a==='resolve')post({type:'resolve',item:b});
    else if(a==='totals')life();
    else if(a==='life'){
      let delta=+c;
      if(!delta){const n=prompt('Set life for '+player(b).name,player(b).life);if(!n?.trim())return true;delta=Number(n)-player(b).life}
      if(Number.isSafeInteger(delta))post({type:'life',to:b,delta});
    }else if(a==='effects')showEffects();
    else if(a==='effect')effect(+b);
    else if(a==='track'||a==='clear')change(()=>g.cards[b].effect=a==='clear'?'':$('#mpText').value.trim(),true);
    else if(a==='inspect'){
      const p=player(b),s=p.state;
      const zone=['board','grave','command','exile'].find(z=>s[z].some(x=>x.id===+c));
      if(zone)detail(p,s[zone].find(x=>x.id===+c),zone);
    }else if(a==='reveal'){
      const count=Math.min(player(b).state.hand,Math.floor(+prompt('How many random cards? Enter the full count for the whole hand.',player(b).state.hand)));
      if(count>0){post({type:'request',op:'reveal',count,to:b});closePanel();toast('Permission requested')}
    }else if(a==='look'&&privateLook){
      modal('Private reveal',`<div class="mpCards">${privateLook.cards.map((c,i)=>action('private:'+i,imageOf(c)+esc(c.name))).join('')}</div>${action('forget','Finish reveal','primary full')}`);
    }else if(a==='private'&&privateLook)detail(player(privateLook.from),privateLook.cards[b],'hand');
    else if(a==='forget'){privateLook=null;closePanel();paint()}
    else if(a==='ask'){
      const item=(d==='hand'?privateLook?.cards:player(b).state[d])?.find(x=>x.id===+c);
      if(item&&player(b).online){
        post({type:'request',to:b,op,id:+c,zone:d,name:item.name});
        privateLook=null;closePanel();paint();toast('Permission requested');
      }else toast('Player away or card moved.');
    }else if(a==='yes'||a==='no'){
      const [m]=inbox.splice(+b,1);
      closePanel();
      if(a==='yes'&&m){
        if(m.op==='receive'){
          const original=m.card;
          change(()=>{
            const id=++g.seq;
            g.cards[id]={token:{name:original.name,pt:original.pt},borrowed:player(m.from).name,remote:original};
            g.board.push(id);
          },true);
          toast('Borrowed card in play. Owner keeps original in exile.');
        }else allow(m);
      }
      paint();
    }
    return true;
  }
  const api={get waiting(){return !!lan?.pairing||!!session&&!playing},cancel:()=>lan?.pairing?lan.handle('back'):leave(false),setup,handle,publish,paint,visible,get playing(){return playing}};
  return api;
})();
window.Friends=Friends;
if(/^#room-\d{6}$/.test(location.hash))Friends.setup(location.hash.slice(6));
