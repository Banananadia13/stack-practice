'use strict';
window.Practice=(()=>{
  const E=PracticeEngine;
  const act=(k,label,cls='')=>btn('vp:'+k,label,cls);
  const opt=(v,l,chosen)=>`<option value="${esc(v)}" ${v==chosen?'selected':''}>${esc(l)}</option>`;
  const select=(id,choices,chosen)=>`<select id="vp${id}">${choices.map(([v,l])=>opt(v,l,chosen)).join('')}</select>`;
  const val=id=>$('#vp'+id).value;
  const decksHere=()=>[...decks,sample];
  const page=(title,html)=>modal(title,html,'vpPanel');
  const tag=i=>'P'+(i+2);
  const game=()=>g?.practice;
  const saved=()=>read('virtualPractice',null);
  let cfg,editing;
  function defaults(){
    return {mine:decksHere()[0].id,life:40,count:3,style:'draw',seats:Array.from({length:3},()=>({id:'',bracket:3,pressure:2}))};
  }
  function setup(load=false){
    if(load)cfg=read('practicePod',null)||defaults();
    const previous=saved(),list=decksHere().map(d=>[d.id,d.name]);
    const row=(s,i)=>`<div class="vpSeat" id="vpSeat${i}" ${i>=cfg.count?'hidden':''}>
      <div class="line"><b>${tag(i)}</b>${select('Deck'+i,[['','Generic opponent'],...list],s.id)}${act('review:'+i,'Review')}</div>
      <div class="grid">${select('B'+i,[[2,'B2 · Core'],[3,'B3 · Upgraded'],[4,'B4 · Optimised'],[5,'B5 · cEDH']],s.bracket)}
      ${select('P'+i,[[1,'Low aggression'],[2,'Moderate'],[3,'High aggression']],s.pressure)}</div></div>`;
    page('Virtual Practice',`
      ${previous&&lookup(previous.id)?act('resume','Resume '+esc(lookup(previous.id).name)+' · Turn '+previous.game.turn,'primary full'):''}
      <label>Your deck${select('Mine',list,cfg.mine)}</label>
      <div class="grid"><label>Players${select('Count',[[1,'2 players'],[2,'3 players'],[3,'4 players']],cfg.count)}</label>
      <label>Starting life<input type="number" id="vpLife" min="1" max="999" value="${cfg.life}"></label></div>
      <label>Opponent behaviour${select('CPU',[[0,'Classic · encounters'],[1,'Strategic CPU · saved decks']],+!!cfg.cpu)}</label>
      <small id="vpGuide"></small>
      <label id="vpMode">Deck opponents${select('Style',[['draw','Realistic · draw seven, then one per turn'],['train','Training · all deck cards available']],cfg.style)}</label>
      ${cfg.seats.map(row).join('')}
      <small>Generic seats use the Physical Practice pool. Deck seats use their own list. Review cards before playing. Mana and timing are estimates. You resolve card effects.</small>
      ${act('start','Start practice','primary full')}${act('preset','Save pod preset','full')}`);
    function behaviour(){
      const cpu=+val('CPU');
      $('#vpMode').hidden=!!cpu;
      $('#vpGuide').textContent=cpu?'Bots plan both main phases and discard down at cleanup. Review each deck to check offline card data. Tap a rival to attack. Preview combat and supported wipes before resolving.':'';
      cfg.seats.forEach((s,i)=>{
        const el=$('#vpDeck'+i);
        el.options[0].disabled=!!cpu;
        if(cpu&&!el.value)el.value=list.filter(([id])=>id!==val('Mine'))[i]?.[0]||list[0][0];
      });
    }
    $('#vpCPU').onchange=behaviour;behaviour();
    $('#vpCount').onchange=()=>cfg.seats.forEach((_,i)=>$('#vpSeat'+i).hidden=i>=+val('Count'));
  }
  function collect(){
    cfg.mine=val('Mine');cfg.life=Math.min(999,Math.max(1,Math.trunc(+val('Life'))||40));cfg.count=+val('Count');cfg.cpu=!!+val('CPU');cfg.style=cfg.cpu?'draw':val('Style');
    cfg.seats=cfg.seats.map((_,i)=>({id:val('Deck'+i),bracket:+val('B'+i),pressure:+val('P'+i)}));
  }
  function profile(d,all=false){
    if(!d)return E.generic;
    const edits=read('profile.'+d.id,{});
    if(cfg.cpu)Object.assign(edits,read('cpuProfile.'+d.id,{}));
    return d.list.map(c=>{
      const r=data[K(c)],card=E.classify(c,r,edits[K(c)]);
      return cfg.cpu?PracticeCPU.analyse({...card,overridden:!!edits[K(c)]&&edits[K(c)].trigger!=='rules',ignored:edits[K(c)]?.trigger==='skip'},r):card;
    }).filter(c=>all||c.trigger!=='skip');
  }
  function support(c){
    const label=PracticeRules.status(c);
    const names={grow:'+1/+1 counters',burn:'damage to a player',burnAll:'damage to each opponent',drain:'life lost by each opponent',recover:'graveyard to hand',borrow:'borrow a CPU creature',basic:'find a basic land',gain:'life gained',lose:'life lost',treasure:'Treasure',mana:'colourless mana'};
    const describe=ops=>ops.map(x=>(names[x.op]||x.op)+(x.n?' × '+x.n:'')).join(', ');
    const actions=c.rules?[describe(c.rules.ops),...c.rules.hooks.map(h=>h.on+' → '+describe(h.ops)),...c.rules.actions.map(a=>'activate → '+describe(a.ops)),...c.rules.static.map(a=>a.line)].filter(Boolean).join(' / '):'';
    return '<small>'+esc(label)+(actions?' · '+esc(actions):'')+'</small>';
  }
  function identity(profile){
    if(!profile)return '';
    const [primary,secondary]=profile.plans;
    return `<article><strong>Deck plan · ${esc(primary.name)}</strong>
      <small>${esc(primary.goal)}</small>
      <details><summary>${secondary?'Secondary · '+esc(secondary.name)+' · ':''}Why this plan?</summary>
      ${secondary?'<p>'+esc(secondary.goal)+'</p>':''}
      ${profile.plans.map(x=>x.examples.length?'<small>'+esc(x.name)+' · '+esc(x.examples.join(', '))+'</small>':'').join('')}
      <p>Known nonlands by mana value</p>
      <small>0–2 · ${profile.curve[0]} &nbsp; 3–5 · ${profile.curve[1]} &nbsp; 6+ · ${profile.curve[2]}</small>
      <small>${profile.known} of ${profile.total} active cards have full type and cost data. ${profile.known<profile.total?'Provisional plan using the available data and known card names.':''}</small>
      </details></article>`;
  }
  function goadInfo(c){
    return [c.suspected?'Suspected · menace, cannot block':'',c.provoked?.length?'Goaded by '+c.provoked.map(k=>tag(k-1)).join(', '):''].filter(Boolean).join(' · ');
  }
  function review(i){
    const d=lookup(cfg.seats[i].id),items=profile(d,true);
    const missing=d?.list.filter(c=>!data[K(c)]?.type||cfg.cpu&&data[K(c)]?.costText==null).length;
    const refs=cfg.cpu&&d?read('refs',{}):null;
    const pending=refs?d.list.filter(c=>!refs[K(c)]?.type||refs[K(c)].costText==null):[];
    const ignored=items.filter(c=>c.trigger==='skip');
    page(tag(i)+' · '+(d?.name||'Generic'),`
      ${act('setup','Back to setup','full')}
      ${cfg.cpu&&d?identity(PracticeStrategy.infer(items)):''}
      <p>${items.filter(x=>x.trigger!=='skip').length} ${cfg.cpu?'playable cards':'recognised encounters'} · ${items.length} cards</p>
      ${refs?`<p>Offline CPU data · ${items.length-pending.length} / ${items.length} saved</p>
        <small>${pending.length?'Missing types or costs. Update online before travelling.':'Card types and costs saved on this device.'} Some abilities need manual resolution.</small>
        <details><summary>CPU support by card</summary>${PracticeRules.labels.map(label=>'<p>'+label+' · '+items.filter(x=>PracticeRules.status(x)===label).length+'</p>').join('')}<small>Support describes saved effects. Check unusual costs and targeting manually.</small></details>
      ${pending.length?`<details><summary>Missing data (${pending.length})</summary><small>${esc(pending.map(c=>c.name).join(' · '))}</small></details>`:''}
        ${ignored.length?`<details><summary>Skipped by CPU (${ignored.length})</summary><small>${esc(ignored.map(c=>c.name).join(' · '))}</small></details>`:''}`:''}
      ${d?`<small>Tap a card to change its role or cost. Edits apply to future games with this deck. ${missing&&!cfg.cpu?missing+' cards lack full rules or cost data. Download card data online for better matches.':''}</small>
      ${act('load:'+i,'Update card data','full')}`:''}
      <div class="rows">${items.map((c,j)=>({c,j})).sort((a,b)=>Number(a.c.trigger==='skip')-Number(b.c.trigger==='skip')).map(({c,j})=>
        act('edit:'+i+':'+j,'<span>'+esc(c.name)+'<small>'+esc(c.kind)+' · '+c.mana+' mana</small>'+(cfg.cpu?support(c):'')+'</span>','deckrow')).join('')}</div>`);
  }
  function edit(i,j){
    const d=lookup(cfg.seats[i].id),c=profile(d,true)[j];
    editing={d,i,c};
    page(c.name,`${cfg.cpu?support(c):''}<p class="rules">${esc(c.text||'No rules text saved.')}</p>
      ${d?`<label>Encounter or trigger${select('Role',Object.entries({...E.categories,...(cfg.cpu?{...(c.goadMode?{goad:'Goad'}:{}),...(c.rules?.ops.length?{rules:'Automatic effects'}:{}),tokens:'Create tokens',tutor:'Tutor',revive:'Reanimate',develop:'Permanent or land',ramp:'Ramp',draw:'Draw'}:{})}),c.trigger)}</label>
      <label>Estimated mana<input type="number" id="vpMana" value="${c.mana}"></label>
      <div class="grid"><label>Power<input id="vpPower" value="${esc(c.power??'')}"></label><label>Toughness<input id="vpTough" value="${esc(c.toughness??'')}"></label></div>
      ${act('saveEdit','Save role','primary full')}${act('clearEdit','Restore automatic role','full')}`:''}
      ${act('review:'+i,'Back','full')}`);
  }
  function create(){
    const seats=cfg.seats.slice(0,cfg.count).map((s,i)=>{
      const d=lookup(s.id);
      if(cfg.cpu)return PracticeCPU.init({...s,name:d.name,generic:false},profile(d,true));
      const cards=profile(d,true).map(c=>c.trigger==='skip'?{name:c.name,ref:c.ref,type:c.type,commander:c.commander,trigger:'skip'}:c);
      return E.seat({...s,name:d?.name||'Opponent '+(i+1),generic:!d},cards,cfg.style);
    });
    const fresh=Table.game(lookup(cfg.mine));fresh.life=cfg.life;fresh.opponents=seats.map(()=>cfg.life);
    fresh.practice={cfg,seats,queue:[],log:[],plans:[],passing:false};
    if(cfg.cpu)for(const s of seats)fresh.practice.log.push(s.name+' · '+(s.strategy.join(' / ')||'Midrange')+(s.mulligan?' · free mulligan':''));
    open({id:cfg.mine,game:fresh});
  }
  function open(session){
    closePanel();deck=lookup(session.id);g=session.game;undo=[];redo=[];handMode=1;zoomMode=magnifying=false;
    persist();render();resolveDeck(deck);if(game().queue.length)event();
  }
  function paint(){
    const p=game();if(!p)return;
    const strip=document.createElement('div');strip.id='vpBar';
    strip.innerHTML=act('table',p.queue.length?'Respond · '+p.queue.length:p.passing?'Finish round':'Practice',p.queue.length?'vpAlert':'vpMain')+
      p.seats.map((s,i)=>act('seat:'+i,`<span>${esc(s.name)}</span> <b>${g.opponents[i]}</b> <small>${s.field.length} in play</small>`,E.live(i)?'':'vpOut')).join('');
    $('#mat').append(strip);
    $('[data-a="next"]').innerHTML=icon('next')+(p.queue.length?'Respond':p.passing?'Next turn':'End turn');
  }
  function hub(){
    const p=game();
    const limits=p.cfg.cpu?p.seats.flatMap((s,i)=>E.live(i)?s.field.flatMap(c=>(c.rules?.static||[]).filter(a=>a.kind==='limit').map(a=>c.name+' · '+a.line)):[]):[];
    page('Practice · Turn '+g.turn,`
      ${p.cfg.cpu?g.board.filter(id=>goadInfo(g.cards[id])).map(id=>'<p>'+esc(entry(id).name)+' · '+esc(goadInfo(g.cards[id]))+'</p>').join(''):''}
      ${limits.map(l=>'<p>'+esc(l)+' Apply this restriction to your own plays.</p>').join('')}
      ${p.queue.length?act('event','Pending · '+esc(current().name),'vpAlert full'):''}
      ${p.seats.map((s,i)=>act('seat:'+i,tag(i)+' · '+esc(s.name)+' · '+g.opponents[i]+' life · '+s.field.length+' in play','full')).join('')}
      <div class="grid">${btn('lifeSet','Life totals')}${act('plans','Plan encounter')}</div>
      ${!p.passing&&!p.queue.length?`<p>Check for a response</p><div class="grid">${Object.entries(E.triggers).map(([k,l])=>act('trigger:'+k,l)).join('')}</div>`:''}
      ${btn('next',p.queue.length?'Return to encounter':p.passing?'Start next turn':'End turn','primary full')}
      <p>Recent actions</p>${p.log.map(l=>'<small>'+esc(l)+'</small>').join('')||'<small>No actions yet</small>'}`);
  }
  function browse(i,zone){
    const s=game().seats[i],lib=zone==='library',ids=lib?E.library(i):s.spent.slice().reverse();
    const pool=lib&&(s.generic||game().cfg.style==='train');
    page(tag(i)+' · '+(lib?'Library':'Graveyard')+' · '+ids.length,`
      <div class="line">${act('seat:'+i,'Back')}${lib&&ids.length?act('take:'+i+':'+(pool?ids[Math.floor(Math.random()*ids.length)]:ids[0])+':library',pool?'Steal random card':'Steal top card','primary'):''}</div>
      <p>${esc(s.name)} · ${pool?'Remaining encounter pool, excluding commanders.':lib?'Undrawn cards in library order.':'Resolved spells, countered spells and removed permanents.'}</p>
      <input id="vpSearch" type="search" placeholder="Find a card" aria-label="Find a card">
      <div class="rows" id="vpResults"></div>`);
    function list(){
      const query=$('#vpSearch').value.toLowerCase().trim();
      $('#vpResults').innerHTML=ids.map((n,k)=>{
        const c=s.cards[n];if(!c.name.toLowerCase().includes(query))return '';
        const r=reference(s,c),art=data[r]?.faces?.[0];
        return act('take:'+i+':'+n+':'+zone,`${/^https:\/\/cards\.scryfall\.io\//.test(art)?'<img alt="" loading="lazy" src="'+esc(art)+'">':''}<span>${lib&&!pool?k+1+'. ':''}${esc(c.name)}<small>${esc(data[r]?.type||c.type||'')}</small></span><b>Steal</b>`,'vpTake');
      }).join('')||'<small>No cards found.</small>';
    }
    $('#vpSearch').oninput=list;list();
  }
  function reference(s,c){
    if(c.ref)return c.ref;
    const original=lookup(s.id)?.list[c.cid];
    if(original?.name===c.name)return K(original);
    return Object.keys(data).find(k=>k.split('|')[0]===c.name);
  }
  function seat(i){
    const s=game().seats[i];
    page(tag(i)+' · '+s.name,`<div class="line">${btn('lifeSet',g.opponents[i]+' life')}${act('damage:'+i,s.damage+'/21 commander')}${act('table','Table')}</div>
      ${s.cpu?identity(s.identity):''}
      ${s.cpu?`<p>Strategic CPU · ${esc(s.strategy.join(' / ')||'Midrange')}</p>
      <small>${s.hand.length} in hand · ${s.field.filter(c=>c.land).length} lands · ${s.command.map(n=>esc(s.cards[n].name)+' in command (+'+2*(s.casts[n]||0)+')').join(', ')}</small>
      ${s.cards.some(c=>c.partial)?'<small>Partial card data · update via Review before your next game.</small>':''}`:''}
      <p>Bracket ${s.bracket} · ${s.mana} estimated mana · ${E.live(i)?'Active':'Out'}</p>
      ${s.cpu&&E.live(i)&&!game().passing&&!game().queue.length?act('attack:'+i,'Attack this opponent','primary full'):''}
      <div class="grid">${act('library:'+i,'Library · '+E.library(i).length)}${act('grave:'+i,'Graveyard · '+s.spent.length)}</div>
      ${s.field.map(c=>`<article><strong>${esc(c.name)} ${c.creature?esc((c.power??'?')+'/'+(c.toughness??'?')):''}</strong>
      <small>${c.creature?[c.tapped?'Tapped':'Untapped',c.goaded?'Goaded':s.cpu?'Creature':c.blockerOnly?'Blocker':'Attacker'].join(' · '):s.cpu?esc(c.type||c.kind)+(c.tapped?' · Tapped':' · Untapped'):'Ongoing effect'}</small>
      ${s.cpu&&goadInfo(c)?'<small>'+esc(goadInfo(c))+'</small>':''}
      ${s.cpu&&c.plus?'<small>+1/+1 counters × '+c.plus+'</small>':''}
      ${s.cpu&&c.bonus?'<small>Ongoing boost +'+c.bonus.power+'/+'+c.bonus.toughness+'</small>':''}
      ${s.cpu&&c.rules?.static.length?'<small>Ongoing · '+esc(c.rules.static.map(a=>a.line).join(' '))+'</small>':''}
      ${c.granted?'<small>Equipped · '+esc(c.granted)+'</small>':''}
      ${s.cpu&&c.rules&&(c.rules.actions.length||c.rules.hooks.length)?support(c):''}
      <p class="rules">${esc(c.text)}</p><div class="line">${c.creature?act('goad:'+i+':'+c.cid,c.goaded?'Ungoad':'Goad')+act('stats:'+i+':'+c.cid,'Edit P/T'):''}
      ${c.borrowed?'Borrowed until cleanup':act('take:'+i+':'+c.cid+':field','Steal','primary')}${act('remove:'+i+':'+c.cid,'Remove','danger')}</div></article>`).join('')||'<p>Nothing in play yet.</p>'}
      <details><summary>Exiled · ${s.exiled?.length||0}</summary>${(s.exiled||[]).map(n=>'<p>'+esc(s.cards[n].name)+'</p>').join('')}</details>`);
  }
  function plans(){
    const p=game(),choices=[];
    p.seats.forEach((s,i)=>s.cards.forEach(c=>{
      if(c.trigger!=='skip'&&(!s.cpu||!c.land)&&(s.hand.includes(c.cid)||s.lib.includes(c.cid)))choices.push([i+'-'+c.cid,tag(i)+' · '+c.name]);
    }));
    page('Plan encounter',`<p>Schedule an opponent action during a future end turn. ${p.cfg.cpu?'Bots prioritise playable main-phase cards in hand.':'Costs and draw restrictions still apply. Use Training for reliable access.'}</p>
      <label>Turn<input type="number" id="vpTurn" value="${g.turn+Number(p.passing)}"></label>
      ${select('Plan',choices,'')}${act('add','Schedule','primary full')}
      ${p.plans.map((x,j)=>x.turn>=g.turn?act('drop:'+j,'T'+x.turn+' · '+tag(x.i)+' · '+esc(p.seats[x.i].cards[x.id].name)+' ×','full'):'').join('')}${act('table','Back','full')}`);
  }
  function current(){
    const e=game().queue[0];return game().seats[e.i].cards[e.id];
  }
  function prediction(f){
    const names=f.blocks.map(x=>esc(x.name)+' '+esc(x.power)+'/'+esc(x.toughness)+(f.killed.includes(x.cid)?' (dies)':''));
    return `<article><strong>${names.length?'Blocked by '+names.join(' and '):'Unblocked'}</strong>
      <p>${f.loss} damage to defender · Attacker ${f.dies?'dies':'survives'}</p>
      ${f.gain||f.heal?'<small>Life gained · attacking player +'+f.gain+' · defending player +'+f.heal+'</small>':''}</article>`;
  }
  function attackMenu(i,id){
    const s=game().seats[i],cpu=PracticeCPU;
    if(id!==undefined){
      const f=cpu.preview(i,id);if(!f)return attackMenu(i);
      page(entry(id).name,`<small>Attacking ${esc(s.name)}</small>${prediction(f)}
        ${act('swing:'+i+':'+id,'Confirm combat','primary full')}${act('attack:'+i,'Choose another creature','full')}`);
      return;
    }
    const rows=g.board.filter(n=>cpu.preview(i,n)).map(n=>{
      const a=cpu.mine(n);
      return act('vs:'+i+':'+n,esc(a.name)+(a.provoked?.length?' · Goaded':'')+' · '+esc(a.power)+'/'+esc(a.toughness),'full');
    });
    page('Attack '+s.name,`<small>Choose one attacker at a time. Check summoning sickness and unusual abilities yourself. The CPU chooses up to two blockers per attacker.</small>
      ${rows.join('')||'<p>No available attackers.</p>'}${act('seat:'+i,'Back','full')}`);
  }
  function guidance(e,c){
    const cpu=PracticeCPU,p=game(),role=cpu.special(c);
    if(e.activate)return 'Resolve applies this ability. Countered still pays the costs. Not applicable refunds the payment.';
    if(e.equip)return 'Resolve to attach the equipment and grant haste plus shroud or hexproof. The equipment stays in play if the ability is countered.';
    if(e.reply)return 'Resolve this response first. Pending · '+p.queue.slice(1).map(x=>esc(p.seats[x.i].cards[x.id].name)).join(' → ');
    if(e.attack)return 'Use the preview or handle combat manually.';
    if(role==='wipe'){
      const hits=cpu.swept(e.i,c).filter(h=>!e.shield?.includes(h.j));
      return 'Resolve applies this wipe to all listed cards, including yours. '+(hits.map(h=>(h.j<0?'You':'P'+(h.j+2))+' · '+esc(h.x.name)).join(', ')||'No affected cards.')+(c.name==='Sunfall'?' Incubate manually.':'');
    }
    if(e.shield?.length)return 'The target is protected.';
    if(role==='revive')return p.seats[e.i].spent.includes(e.aim?.uid)?'Resolve returns the selected creature to the CPU battlefield.':'Target has left the graveyard.';
    if(role==='tutor')return 'The CPU searches and shuffles its library on resolution.';
    if(role==='tokens')return 'Resolve creates the tokens.';
    if(c.goadMode)return 'Resolve applies goad until this opponent’s next turn. Check Practice for affected creatures.';
    if(c.perm&&c.rules?.hooks.length)return 'Resolve places this card and runs its listed triggers automatically. Apply remaining text manually.';
    if(c.trigger==='rules')return 'Resolve applies the listed effects automatically. Choose Handled manually if you already applied them.';
    if(e.aim?.who)return 'Resolve removes the targeted CPU permanent.'+(['Swords to Plowshares',"Nature's Claim",'Beast Within','Generous Gift','Pongify','Rapid Hybridization'].includes(c.name)?' Life gain or replacement tokens apply automatically.':' Apply other effects manually.');
    if(c.trigger==='wipe')return 'Apply this wipe manually to all affected boards.';
    return 'Manage your own board and any additional effects manually.';
  }
  function event(){
    const p=game(),e=p.queue[0],c=current(),s=p.seats[e.i],art=data[c.ref]?.faces?.[0];
    const attacker=e.attack&&s.field.find(x=>x.cid===e.id);
    const combat=s.cpu&&e.attack&&attacker?PracticeCPU.defend(attacker,PracticeCPU.boards()[e.defender]):null;
    page(e.activate?'Activated ability':e.equip?'Equip':e.attack?'Incoming attack':c.kind,`<small>${tag(e.i)} · ${esc(s.name)} · Turn ${g.turn}${s.cpu&&p.passing?' · '+(PracticeCPU.phaseNames[p.phase]||''):''}</small>
      <article>${/^https:\/\/cards\.scryfall\.io\//.test(art)?'<img src="'+esc(art)+'" alt="">':''}
      <h2>${esc(c.name)}</h2>${s.cpu&&!e.attack?support(c):''}
      ${e.suspect?'<p>Suspected · '+esc(e.suspect)+'. All suspected creatures are goaded.</p>':''}
      ${attacker?`<p>${esc(attacker.power??'?')}/${esc(attacker.toughness??'?')} attacking ${e.defender?esc(p.seats[e.defender-1].name):'you'}</p>`:''}
      ${e.target?'<p>Target · '+esc(e.target)+'</p>':''}
      <p class="rules">${esc(e.activate?.line||c.text)}</p></article>
      ${combat?prediction(combat)+act('result:auto','Apply combat preview','primary full'):''}
      <small>${s.cpu?guidance(e,c):'Resolve effects on your board manually.'} Respond returns to your cards and keeps this event pending.</small>
      ${act('back','Respond on my board','primary full')}
      <div class="grid">${e.attack?act('result:damage','Deal full damage')+act('result:destroy','Attacker dies')+act('result:handled','Handled manually'):act('result:resolve','Resolve')+act('result:counter','Countered')+act('result:skip','Not applicable')}
      ${s.cpu&&!e.attack&&(!c.perm||e.activate)&&!e.reply?act('result:handled','Handled manually'):''}
      ${act('seat:'+e.i,'View opponent')}</div>`);
  }
  function after(){
    if(game().queue.length)event();
    else if(game().cfg.cpu&&[g.life>0,...game().seats.map((s,i)=>E.live(i))].filter(Boolean).length<=1){
      const winner=game().seats.find((s,i)=>E.live(i));
      page('Practice complete','<p>'+esc(winner?winner.name+' wins':g.life>0?'You win':'Draw')+'</p>'+act('table','Review game','full')+btn('restart','Play again','primary full'));
    }else if(game().passing)toast('Round complete · tap Next turn');
  }
  function handle(button){
    const [a,k,v,w]=button.dataset.a.split(':'),i=+v,j=+w;
    const p=game();
    if(a!=='vp'){
      if(!p)return false;
      if(a==='next'){
        if(p.queue.length)event();
        else if(p.passing&&p.cfg.cpu&&p.cursor<p.seats.length){change(PracticeCPU.advance);after()}
        else if(p.passing)change(E.finish);
        else{change(E.round);after()}
        return true;
      }
      if(a==='fresh'){cfg=p.cfg;create();return true}
      if(a==='restart'){ask('Restart practice?','Reset your board and all opponents.','fresh','Restart');return true}
      return false;
    }
    switch(k){
      case 'new':setup(true);break;
      case 'setup':setup();break;
      case 'review':if($('#vpMine'))collect();review(i);break;
      case 'load':{
        const d=lookup(cfg.seats[i].id);if(navigator.onLine===false)return toast('Reconnect to update. Existing roles are available offline.');
        button.disabled=true;button.textContent='Updating…';
        resolveDeck(d,true).then(()=>{if(button.isConnected)review(i)});break;
      }
      case 'edit':edit(i,j);break;
      case 'saveEdit':case 'clearEdit':{
        const {d,c,i:seatIndex}=editing,key=(cfg.cpu?'cpuProfile.':'profile.')+d.id,edits=read(key,{});
        if(k==='clearEdit')delete edits[c.ref];
        else edits[c.ref]={trigger:val('Role'),mana:Math.max(0,+val('Mana')),power:val('Power'),toughness:val('Tough')};
        save(key,edits);review(seatIndex);break;
      }
      case 'preset':collect();save('practicePod',cfg);toast('Pod saved');break;
      case 'start':{
        collect();
        const empty=cfg.seats.slice(0,cfg.count).findIndex(s=>s.id&&!profile(lookup(s.id)).length);
        if(!cfg.cpu&&empty>=0)return toast(tag(empty)+' has no encounters. Review its roles first.');
        if(cfg.cpu){
          const seats=cfg.seats.slice(0,cfg.count);
          const invalid=seats.findIndex(s=>!lookup(s.id)||!profile(lookup(s.id),true).some(c=>c.land));
          if(invalid>=0)return toast(tag(invalid)+' needs a deck with recognised lands. Review and update card data.');
          const missing=seats.some(s=>lookup(s.id).list.some(c=>!data[K(c)]?.type||data[K(c)]?.costText==null));
          if(missing)return ask('Limited CPU data','Some costs or card types are missing. Bots estimate mana and skip unknown cards. Use Review → Update card data online for better play.'+(saved()?' Starting replaces your practice save.':''),'vp:confirm','Play anyway');
        }
        if(saved())ask('New practice game?','Replace the previous Virtual Practice game? Other saves stay separate.','vp:confirm','Start');
        else create();break;
      }
      case 'confirm':create();break;
      case 'resume':open(saved());break;
      case 'table':hub();break;
      case 'seat':seat(i);break;
      case 'attack':attackMenu(i);break;
      case 'vs':attackMenu(i,j);break;
      case 'swing':change(()=>PracticeCPU.swing(i,j),true);after();break;
      case 'library':case 'grave':browse(i,k);break;
      case 'take':{
        const zone=button.dataset.a.split(':')[4],s=p.seats[i];
        let uid;
        change(()=>{uid=E.steal(i,zone,j,reference(s,s.cards[j]))},true);
        toast(uid?s.cards[j].name+' · now on your battlefield':'Card no longer available');
        break;
      }
      case 'return':change(()=>E.giveBack(i,'field'),true);break;
      case 'event':event();break;
      case 'back':closePanel();break;
      case 'result':change(()=>E.resolve(v));after();break;
      case 'plans':plans();break;
      case 'add':{
        if(!val('Plan'))break;
        const [who,id]=val('Plan').split('-').map(Number),turn=Math.max(g.turn+Number(p.passing),Math.floor(+val('Turn')));
        change(()=>p.plans.push({i:who,id,turn}),true);plans();break;
      }
      case 'drop':change(()=>p.plans.splice(i,1),true);plans();break;
      case 'trigger':{
        let offered;change(()=>{offered=E.react(v,'',true)},true);
        if(offered)event();else toast('No available response for this action.');break;
      }
      case 'damage':{
        const n=Number(prompt('Commander damage to add (adjusts life too). Use a negative number to correct.','1'));
        if(Number.isSafeInteger(n)&&n)change(()=>{const s=p.seats[i],delta=Math.max(-s.damage,n);s.damage+=delta;g.opponents[i]-=delta},true);
        seat(i);break;
      }
      case 'goad':case 'stats':case 'remove':{
        const c=p.seats[i].field.find(x=>x.cid===j);
        if(k==='stats'){
          const pt=prompt('Power/toughness',c.power+'/'+c.toughness);
          if(pt&&/^-?\d+\/-?\d+$/.test(pt))change(()=>{[c.power,c.toughness]=pt.split('/').map(Number)},true);
        }else change(()=>{if(k==='remove')E.remove(i,j);else c.goaded=!c.goaded},true);
        seat(i);break;
      }
    }
    return true;
  }
  function watch(before){
    const p=game();if(!p||p.queue.length||p.passing)return false;
    const id=g.board.find(n=>!before.board.includes(n)&&(before.hand.includes(n)||before.command.includes(n)));
    if(!id)return false;
    const type=(info(id).type||'').split(' // ')[0];
    if(/Land/.test(type))return false;
    const name=entry(id).name;
    return E.react(/Creature/.test(type)||!type?'spell':/Enchantment|Instant|Sorcery/.test(type)?'eis':'noncreature',name)
      ||E.react(/Creature/.test(type)?'creature':/Artifact|Enchantment/.test(type)?'engine':'permanent',name);
  }
  return {paint,handle,watch,event};
})();
