'use strict';
// Strategic games keep all durable state on the pod, including the paused turn.
const PracticeCPU=(()=>{
  const E=PracticeEngine, pod=()=>g.practice, log=E.log;
  const basics={Plains:'W',Island:'U',Swamp:'B',Mountain:'R',Forest:'G',Wastes:'C'};
  const lands=new Set(("Ancient Tomb|Blast Zone|Bonders' Enclave|Buried Ruin|Cavern of Souls|City of Traitors|Command Beacon|Crystal Vein|Darksteel Citadel|Deserted Temple|Eldrazi Temple|Emergence Zone|Eye of Ugin|Fabled Passage|Gemstone Caverns|Ghost Town|Inventors' Fair|Mishra's Workshop|Prismatic Vista|Sanctum of Ugin|Scavenger Grounds|The Mycosynth Gardens|Treasure Vault|Urza's Saga|War Room|Wasteland|Academy Ruins|Archway of Innovation|Cascade Bluffs|Castle Doom|Command Tower|Fiery Islet|Great Furnace|Inkmoth Nexus|Karn's Bastion|Mines of Moria|Riverglide Pathway|Seat of the Synod|Shivan Reef|Spirebluff Canal|Steam Vents|Stormcarved Coast|Sulfur Falls|Training Center|Blood Crypt|Bloodstained Mire|Bojuka Bog|Dragonskull Summit|Luxury Suite|Mosswort Bridge|Nurturing Peatland|Overgrown Tomb|Reliquary Tower|Rootbound Crag|Spire Garden|Stomping Ground|Thornspire Verge|Undergrowth Stadium|Verdant Catacombs|Wastewood Verge|Wooded Foothills|Woodland Cemetery|Yavimaya, Cradle of Growth|Ziatora's Proving Ground|Arena of Glory|Arid Mesa|Battlefield Forge|Bleachbone Verge|Caves of Koilos|City of Brass|Godless Shrine|Lazotep Quarry|Marsh Flats|Phyrexian Tower|Plaza of Heroes|Reflecting Pool|Savai Triome|Shadowy Backstreet|Shizo, Death's Storehouse|Silent Clearing|Spectator Seating|Spymaster's Vault|Sulfurous Springs|Takenuma, Abandoned Mire|Turbulent Moor|Urborg, Tomb of Yawgmoth|Vault of Champions").split('|'));
  const rocks={'Sol Ring':[1,2],'Arcane Signet':[2,1],'Mind Stone':[2,1],'Thran Dynamo':[4,3],'Worn Powerstone':[3,2],'Hedron Archive':[4,2],'Thought Vessel':[2,1]};
  const removal=['creature','permanent','engine','artifact'];
  function analyse(card,r={}){
    const c={...card},n=c.name,t=c.text||'';
    c.partial=!r.type||r.costText==null;
    if(!c.type){
      if(Object.hasOwn(basics,n)||lands.has(n))c.type='Land';
      else if(Object.hasOwn(rocks,n)){c.type='Artifact';c.mana=rocks[n][0]}
      else if(c.trigger==='body')c.type='Creature';
    }
    c.land=/\bLand\b/.test(c.type);
    c.creature=/Creature/.test(c.type);
    c.perm=c.land||c.creature||/Artifact|Enchantment|Planeswalker|Battle/.test(c.type)||!!c.persistent;
    c.mana=c.land?0:Math.ceil(+c.mana||0);
    c.pips=Array.from((r.costText||'').split(' // ')[0].matchAll(/\{([WUBRGC])\}/g),m=>m[1]);
    const add=t.match(/\{T\}: Add ((?:\{[WUBRGC]\})+)/i);
    c.yield=Object.hasOwn(rocks,n)?rocks[n][1]:n==='Ancient Tomb'?2:add?add[1].length/3:
      c.land&&n!=='Eye of Ugin'||/\{T\}: Add (one mana|an amount)/i.test(t)||/^(Birds of Paradise|Devoted Druid|Bloom Tender)$/.test(n)?1:0;
    c.colours=r.production?.join('')||basics[n]||(/^(Sol Ring|Ancient Tomb|Worn Powerstone|Mind Stone|Thran Dynamo|Thought Vessel|Hedron Archive)$/.test(n)?'C':'WUBRGC');
    c.roles=[];
    for(const [role,re] of Object.entries({
      Recursion:/from (?:your|a|the) graveyard|mill |reanimate/i,
      Counters:/\+1\/\+1 counter/i,Tokens:/create .*token/i,Artifacts:/artifact/i,
      Sacrifice:/sacrifice (?:a|another)|creature .*dies/i,Spells:/instant or sorcery/i,
      Draw:/draw (?:a|two|three|X) cards?/i,Ramp:/search your library for .*land/i
    }))if(re.test(t+' '+c.type+' '+n))c.roles.push(role);
    if(c.yield&&!c.land)c.roles.push('Ramp');
    if(c.trigger==='skip'&&c.perm&&!c.ignored){c.trigger='develop';c.kind=c.land?'Land':'Permanent'}
    if(c.trigger==='skip'&&!c.ignored&&/^(?:You )?draw (?:a|two|three) cards?\./i.test(t)){c.trigger='draw';c.kind='Draw'}
    if(c.trigger==='skip'&&!c.ignored&&c.roles.includes('Ramp')){c.trigger='ramp';c.kind='Ramp'}
    return c;
  }
  function init(cfg,cards){
    const s=E.seat(cfg,cards,'draw'),weights={};
    for(const c of s.cards)for(const role of c.roles)weights[role]=(weights[role]||0)+(c.commander?6:1);
    s.strategy=Object.keys(weights).sort((a,b)=>weights[b]-weights[a]).slice(0,2);
    s.command=s.hand.filter(id=>s.cards[id].commander);
    s.hand=s.hand.filter(id=>!s.command.includes(id));
    const count=s.hand.filter(id=>s.cards[id].land).length;
    if(count<2||count>5){
      s.lib=Table.shuffle(s.lib.concat(s.hand));s.hand=s.lib.splice(0,7);s.mulligan=true;
    }
    s.skipped=[];s.casts={};s.mana=0;s.float=0;s.cpu=true;
    return s;
  }
  const sources=s=>s.field.filter(c=>c.yield&&!c.tapped&&(!c.creature||c.ready||/\bhaste\b/i.test(c.text)));
  function refresh(s){s.mana=s.float+sources(s).reduce((a,c)=>a+c.yield,0)}
  function cost(s,c){return c.mana+(s.command.includes(c.cid)?2*(s.casts[c.cid]||0):0)}
  // Reserve narrow sources for matching pips first. Excess production pays generic costs this phase.
  function payment(s,c){
    let need=cost(s,c),pool=sources(s).sort((a,b)=>a.colours.length-b.colours.length||a.yield-b.yield);
    if(need>s.mana)return;
    const ids=[],pips=c.pips.slice(0,need),available=p=>pool.filter(x=>x.colours.includes(p)).length;
    pips.sort((a,b)=>available(a)-available(b));
    let extra=s.float;
    while(pips.length){
      const pip=pips.shift(),idx=pool.findIndex(x=>x.colours.includes(pip));
      if(idx<0)return;
      const [x]=pool.splice(idx,1);ids.push(x.cid);need--;
      for(let j=1;j<x.yield;j++){
        const k=pips.indexOf(pip);
        if(k<0)extra++;else{pips.splice(k,1);need--}
      }
    }
    while(extra<need&&pool.length){const x=pool.shift();ids.push(x.cid);extra+=x.yield}
    if(extra>=need)return {ids,left:extra-need};
  }
  function draw(s){
    if(s.lib.length)s.hand.push(s.lib.shift());
    else {g.opponents[pod().seats.indexOf(s)]=0;log(s.name+' draws from an empty library and loses')}
  }
  function place(s,c,tapped=false){
    s.field.push({...c,op:pod().seats.indexOf(s)+1,born:g.turn,keywords:c.text,abilityText:c.text,
      tapped:tapped||/enters (?:the battlefield )?tapped\./i.test(c.text)||c.name==='Worn Powerstone'});
    refresh(s);
  }
  function leave(s,id,zone='spent'){
    const c=s.cards[id];
    if(c.commander)s.command.push(id);else (s[zone]??=[]).push(id);
    refresh(s);
  }
  function boards(){
    const mine=g.board.map(id=>{
      const r=info(id),a=entry(id),pt=(a.pt||'').split('/');
      return {...r,name:a.name,creature:/Creature/.test(r.type)||!!a.pt,power:+pt[0]||+r.power||0,
        commander:a.commander,tapped:g.cards[id].tapped,land:/Land/.test(r.type)};
    });
    return [mine,...pod().seats.map(s=>s.field)].map((field,k)=>({
      k,field,life:k?g.opponents[k-1]:g.life,alive:k?E.live(k-1):g.life>0,
      threat:field.reduce((sum,c)=>sum+value(c),0)
    }));
  }
  function value(c){
    return c.land?2:10+Math.min(35,(+c.power||0)*6)+(+c.mana||+c.mv||0)*4+
      (c.commander?28:0)+(/whenever|draw a card|at the beginning/i.test(c.text)?22:0);
  }
  function rivals(i){return boards().filter(b=>b.alive&&b.k!==i+1).sort((a,b)=>b.threat-a.threat)}
  function target(i,c){
    const choices=[];
    for(const b of rivals(i))for(const x of b.field){
      if(x.land||/\b(hexproof|shroud)\b/i.test(x.text)||(/destroy/i.test(c.text)&&/indestructible/i.test(x.text)))continue;
      if(c.trigger==='creature'&&!x.creature||c.trigger==='engine'&&!/Artifact|Enchantment/.test(x.type)||c.trigger==='artifact'&&!/Artifact/.test(x.type))continue;
      choices.push({who:b.k,uid:x.cid,label:x.name+' · '+(b.k?'P'+(b.k+1):'you'),score:value(x)+Math.min(24,b.threat/8)});
    }
    return choices.sort((a,b)=>b.score-a.score)[0];
  }
  const threshold=s=>[0,80,60,40][s.pressure]-4*(s.bracket-3);
  function choose(i){
    const s=pod().seats[i],options=[],hand=s.hand.concat(s.command).map(id=>s.cards[id]);
    const reserve=s.bracket>=3&&hand.some(c=>['spell','noncreature','eis','answer'].includes(c.trigger)&&payment(s,c));
    for(const c of hand){
      if(c.land||s.skipped.includes(c.cid)||c.trigger==='skip'||c.ignored)continue;
      const pay=payment(s,c);if(!pay)continue;
      let score=0,aim;
      if(removal.includes(c.trigger)){
        aim=target(i,c);if(!aim||aim.score<threshold(s))continue;
        score=aim.score+8*s.pressure;
      }else if(c.trigger==='wipe'){
        const totals=boards().map(b=>b.alive?b.field.filter(x=>x.creature).reduce((v,x)=>v+value(x),0):0);
        const own=totals.splice(i+1,1)[0];score=Math.max(...totals)-own;
        if(score<threshold(s))continue;
      }else if(c.perm||['draw','ramp'].includes(c.trigger)){
        score=25+c.mana*3+Math.min(30,(+c.power||0)*4)+(c.commander?28:0);
        if(c.yield||c.trigger==='ramp')score+=g.turn<5?68:9;
        if(c.roles.includes('Draw'))score+=25;
        score+=c.roles.filter(r=>s.strategy.includes(r)).length*12;
        if(s.bracket>=4){
          const remaining=s.mana-cost(s,c);
          const follow=hand.filter(x=>x!==c&&!x.land&&x.perm&&cost(s,x)<=remaining);
          if(follow.length)score+=Math.min(18,Math.max(...follow.map(x=>cost(s,x)*4)));
          if(c.yield&&!c.creature&&hand.some(x=>x!==c&&cost(s,x)>remaining&&cost(s,x)<=remaining+c.yield))score+=20;
        }
        if(reserve&&s.mana-cost(s,c)<2)score-=(s.bracket-2)*12;
      }else continue;
      if(pod().plans.some(x=>x.turn===g.turn&&x.i===i&&x.id===c.cid))score+=500;
      if(score>0)options.push({c,aim,pay,score:score+Math.random()*(5-s.bracket)*9});
    }
    return options.sort((a,b)=>b.score-a.score)[0];
  }
  function offer(i,{c,aim,pay},reaction=false){
    const s=pod().seats[i],cmd=s.command.includes(c.cid),pile=cmd?s.command:s.hand;
    pile.splice(pile.indexOf(c.cid),1);
    if(cmd)s.casts[c.cid]=(s.casts[c.cid]||0)+1;
    const prev=s.float;s.float=pay.left;
    for(const x of s.field)if(pay.ids.includes(x.cid))x.tapped=true;
    refresh(s);
    pod().queue.push({i,id:c.cid,cmd,prev,paid:pay.ids,target:aim?.label,aim,reaction});
    log(s.name+' casts '+c.name+(aim?' → '+aim.label:''));
  }
  function react(trigger,label,force){
    const p=pod();
    if(p.queue.length||p.passing)return;
    const card=g.board.find(id=>entry(id).name===label);
    const danger=trigger==='win'?100:card!=null?value({...info(card),commander:entry(card).commander}):65;
    for(const [i,s] of p.seats.entries()){
      if(!E.live(i)||!force&&danger<threshold(s))continue;
      const options=s.hand.map(id=>s.cards[id]).filter(c=>!c.ignored&&!/Sorcery/.test(c.type)).filter(c=>c.trigger===trigger||
        c.trigger==='spell'&&['eis','noncreature','win'].includes(trigger)||
        c.trigger==='noncreature'&&trigger==='eis').sort((a,b)=>a.mana-b.mana);
      for(const c of options){
        const pay=payment(s,c);if(!pay)continue;
        offer(i,{c,pay,aim:{label:label||E.triggers[trigger],who:0}},true);return true;
      }
    }
  }
  function start(i,s){
    s.skipped=[];s.float=0;s.attacked=[];
    for(const c of s.field){c.tapped=false;c.ready=true}
    draw(s);refresh(s);
    if(!E.live(i))return;
    const hand=s.hand.map(n=>s.cards[n]);
    const missing=hand.flatMap(c=>c.pips).filter(p=>!sources(s).some(x=>x.colours.includes(p)));
    const rank=c=>c.yield*10+missing.filter(p=>c.colours.includes(p)).length*5-(/enters .*tapped/i.test(c.text)?4:0);
    const land=hand.filter(c=>c.land&&!c.ignored).sort((a,b)=>rank(b)-rank(a))[0];
    if(land){
      s.hand.splice(s.hand.indexOf(land.cid),1);place(s,land);log(s.name+' plays '+land.name);
    }else log(s.name+' · no land to play');
  }
  function attack(i,s){
    for(const c of s.field){
      if(!c.creature||s.attacked.includes(c.cid)||!StackCombat.canAttack(c,g.turn))continue;
      let targets=rivals(i);
      if(c.goaded&&targets.some(b=>b.k))targets=targets.filter(b=>b.k);
      const power=+c.power||0;
      const rank=b=>{
        const blocked=b.field.some(x=>x.creature&&!x.tapped&&(!/flying/i.test(c.text)||/flying|reach/i.test(x.text))&&+x.power>=+c.toughness);
        return (b.life<=power||c.commander&&(s.dealt?.[c.cid]?.[b.k]||0)+power>=21?500:0)+Math.min(40,b.threat/6)+power*5+s.pressure*6-(blocked?65:0);
      };
      const b=targets.sort((a,b)=>rank(b)-rank(a))[0];
      if(!b||!c.goaded&&(!power||rank(b)<=0||c.yield&&power<2&&b.life>power))continue;
      s.attacked.push(c.cid);if(!StackCombat.keyword(c,'vigilance'))c.tapped=true;
      refresh(s);pod().queue.push({i,id:c.cid,attack:true,defender:b.k});
      log(s.name+' attacks '+(b.k?'P'+(b.k+1):'you')+' with '+c.name);
      return true;
    }
  }
  function advance(){
    const p=pod();
    while(p.cursor<p.seats.length&&!p.queue.length){
      const i=p.cursor,s=p.seats[i];
      if(!E.live(i)||!rivals(i).length){p.cursor++;p.phase='start';continue}
      if(p.phase==='start'){start(i,s);p.phase='main';continue}
      if(p.phase==='main'){
        const action=choose(i);
        if(action){offer(i,action);return}
        s.float=0;refresh(s);p.phase='combat';
      }
      if(attack(i,s))return;
      p.cursor++;p.phase='start';
    }
  }
  function round(){
    const p=pod();p.passing=true;p.cursor=0;p.phase='start';advance();
  }
  function finish(){
    const p=pod();p.passing=false;
    Table.next(g,autoDraw);
    for(const s of p.seats)for(const c of s.field)c.goaded=false;
    log('Your turn');
  }
  function resolve(outcome){
    const p=pod(),e=p.queue.shift(),s=p.seats[e.i],c=s.cards[e.id];
    if(e.attack){
      const x=s.field.find(x=>x.cid===e.id);
      if(x&&outcome==='damage'){
        const loss=Math.max(0,+x.power||0);
        if(e.defender)g.opponents[e.defender-1]-=loss;else g.life-=loss;
        if(x.commander){
          const totals=(s.dealt??={})[x.cid]??={};
          totals[e.defender]=(totals[e.defender]||0)+loss;
          if(totals[e.defender]>=21){
            if(e.defender)g.opponents[e.defender-1]=0;else g.life=0;
            log('Lethal commander damage from '+x.name);
          }
        }
      }else if(x&&outcome==='destroy')E.remove(e.i,e.id);
    }else if(outcome==='skip'){
      (e.cmd?s.command:s.hand).push(e.id);
      if(e.cmd)s.casts[e.id]--;
      s.float=e.prev;
      for(const x of s.field)if(e.paid.includes(x.cid))x.tapped=false;
      if(!e.reaction)s.skipped.push(c.cid);
    }else if(outcome==='resolve'&&c.perm)place(s,c);
    else{
      leave(s,c.cid);
      if(outcome==='resolve'){
        if(e.aim?.who&&removal.includes(c.trigger)){
          const j=e.aim.who-1,id=e.aim.uid;
          if(p.seats[j].field.some(x=>x.cid===id))E.remove(j,id,/^exile/i.test(c.text)?'exiled':/^return/i.test(c.text)?'hand':'spent');
        }
        if(c.trigger==='draw'){
          const n=/^.*three cards/i.test(c.text)?3:/two cards/i.test(c.text)?2:1;
          for(let k=0;k<n&&E.live(e.i);k++)draw(s);
        }
        if(c.trigger==='ramp'){
          const k=s.lib.findIndex(id=>s.cards[id].land&&(!/basic land/i.test(c.text)||Object.hasOwn(basics,s.cards[id].name)));
          if(k>=0){
            const [id]=s.lib.splice(k,1);
            if(/onto the battlefield/i.test(c.text))place(s,s.cards[id],true);else s.hand.push(id);
            s.lib=Table.shuffle(s.lib);
          }
        }
      }
    }
    if(e.reaction)s.float=0;
    refresh(s);log(c.name+' · '+outcome);
    if(p.passing)advance();
  }
  return {init,analyse,round,finish,resolve,react,refresh,leave,advance,payment,choose};
})();
