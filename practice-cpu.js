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
    const role=special(c);
    if(role){c.trigger=role;c.kind=({tokens:'Create tokens',revive:'Reanimate',tutor:'Tutor',wipe:'Board wipe'})[role]}
    return c;
  }
  // Combat uses the same preview for CPU decisions and the confirmation screen.
  const protectedNow=c=>c.safeUntil===stamp();
  const has=(c,k)=>k==='indestructible'&&protectedNow(c)||new RegExp('\\b'+k+'\\b','i').test(c.text||c.keywords||'');
  function mine(id){
    const c=g.cards[id],r=info(id),a=entry(id),pt=(a.pt||'').split('/');
    const delta=(c.counters?.['+1/+1']||0)-(c.counters?.['−1/−1']||0);
    return {...r,name:a.name,cid:id,creature:/Creature/.test(r.type)||!!a.pt,
      power:(Number(pt[0]||r.power)||0)+delta,toughness:(Number(pt[1]||r.toughness)||0)+delta,
      tapped:c.tapped,blocked:c.blocked,commander:a.commander,land:/Land/.test(r.type)};
  }
  const stamp=()=>g.turn+'-'+(pod().passing?pod().cursor:'you');
  function ready(a,b){
    return b.creature&&!b.tapped&&b.blocked!==stamp()&&!/can['’]t block/i.test(b.text)&&
      !/can['’]t be blocked/i.test(a.text)&&(!has(a,'flying')||has(b,'flying|reach'));
  }
  function fight(a,blocks){
    const make=x=>({x,hp:Math.max(1,+x.toughness||1),dead:false});
    const atk=make(a),def=blocks.map(make);
    let loss=0,gain=0,heal=0;
    const lethal=(from,to)=>has(from.x,'deathtouch')?1:Math.max(0,to.hp);
    const hurt=(from,to,n)=>{
      to.hp-=n;
      if(n>0&&(to.hp<=0||has(from.x,'deathtouch'))&&!has(to.x,'indestructible'))to.dead=true;
    };
    for(const first of [true,false]){
      const strikes=u=>!u.dead&&(has(u.x,'double strike')||has(u.x,'first strike')===first);
      const defenders=def.filter(strikes);
      if(strikes(atk)){
        let left=Math.max(0,+a.power||0),dealt=0;
        const live=def.filter(d=>!d.dead);
        for(const d of live){
          const n=d===live.at(-1)&&!has(a,'trample')?left:Math.min(left,lethal(atk,d));
          hurt(atk,d,n);left-=n;dealt+=n;
        }
        if(!blocks.length||has(a,'trample')){loss+=left;dealt+=left}
        if(has(a,'lifelink'))gain+=dealt;
      }
      if(!atk.dead)for(const d of defenders){
        const n=Math.max(0,+d.x.power||0);hurt(d,atk,n);if(has(d.x,'lifelink'))heal+=n;
      }
    }
    return {loss,gain,heal,dies:atk.dead,killed:def.filter(x=>x.dead).map(x=>x.x.cid),blocks};
  }
  function defend(a,b){
    const legal=b.field.filter(x=>ready(a,x)).sort((x,y)=>value(x)-value(y));
    let best=fight(a,[]),score=0;
    const full=best.loss;
    function test(blocks){
      const f=fight(a,blocks);
      const saved=full-f.loss+f.heal;
      const n=(full>=b.life&&f.loss-f.heal<b.life?1000:0)+saved*(b.life<12?12:5)+(f.dies?value(a):0)
        -blocks.reduce((v,x)=>v+(f.killed.includes(x.cid)?value(x):1),0);
      if(n>score){best=f;score=n}
    }
    for(const [i,x] of legal.entries()){
      if(!has(a,'menace'))test([x]);
      if(i<10)for(const y of legal.slice(i+1,12))test([x,y]);
    }
    return best;
  }
  function preview(i,id){
    const a=mine(id),b=boards()[i+1];
    if(!a.creature||a.tapped||/can['’]t attack/i.test(a.text)||has(a,'defender')||g.cards[id].attacked===g.turn||!b.alive)return;
    return defend(a,b);
  }
  function loseCard(id,zone='spent'){
    if(g.cards[id].owner)E.giveBack(id,zone==='spent'?'grave':zone==='exiled'?'exile':zone);
    else if(g.cards[id].token||g.cards[id].copy){Table.move(g,id,'exile');g.exile.pop();delete g.cards[id]}
    else Table.move(g,id,entry(id).commander?'command':zone==='spent'?'grave':zone==='exiled'?'exile':zone);
  }
  function combat(i,a,j,f){
    const p=pod(),s=p.seats[i],b=p.seats[j];
    const adjust=(k,n)=>{if(k<0)g.life+=n;else g.opponents[k]+=n};
    adjust(i,f.gain);adjust(j,f.heal-f.loss);
    if(a.commander){
      if(s){
        const dealt=(s.dealt??={})[a.cid]??={};
        dealt[j+1]=(dealt[j+1]||0)+f.loss;
        if(dealt[j+1]>=21){if(b)g.opponents[j]=0;else g.life=0}
      }else if(b)b.damage+=f.loss;
    }
    for(const x of f.blocks){
      if(f.killed.includes(x.cid)){if(b)E.remove(j,x.cid);else loseCard(x.cid)}
      else if(b)x.blocked=stamp();else g.cards[x.cid].blocked=stamp();
    }
    if(f.dies){if(s)E.remove(i,a.cid);else loseCard(a.cid)}
    log(a.name+' → '+(b?.name||'you')+' · '+f.loss+' damage'+(f.blocks.length?' · blocked by '+f.blocks.map(x=>x.name).join(', '):''));
  }
  function swing(i,id){
    const f=preview(i,id);if(!f)return;
    const a=mine(id);g.cards[id].attacked=g.turn;
    if(!has(a,'vigilance'))g.cards[id].tapped=true;
    combat(-1,a,i,f);
  }
  function token(s,pt,name,keywords=''){
    const [power,toughness]=pt.split('/').map(Number);
    const c={name:name+' token',type:'Token Creature',power,toughness,text:keywords,token:true,creature:true,
      cid:s.cards.length,roles:[],mana:0,trigger:'body',kind:'Creature',perm:true};
    s.cards.push(c);place(s,c);log(s.name+' creates '+pt+' '+name);
  }
  const counts={a:1,an:1,one:1,two:2,three:3,four:4,five:5};
  function simple(s,text){
    const m=text.match(/^create (a|an|one|two|three|four|five) (\d+\/\d+) (.+?) (?:creature )?tokens?(?: with ([^.]+))?\.?$/i);
    if(m){
      for(let n=0;n<counts[m[1].toLowerCase()];n++)token(s,m[2],m[3],m[4]);
      return true;
    }
    const d=text.match(/^draw (a|two|three) cards?\.?$/i);
    if(d){for(let n=0;n<counts[d[1].toLowerCase()];n++)draw(s);log(s.name+' draws from an ability');return true}
    return false;
  }
  function trigger(s,c,kind){
    if(kind==='enter'&&c.creature){
      for(const src of s.field.slice()){
        if(src.name==='Vaultborn Tyrant'&&+c.power>=4){
          g.opponents[pod().seats.indexOf(s)]+=3;draw(s);log('Vaultborn Tyrant · gain 3 and draw one');
        }
        if(src.name==='Elemental Bond'&&+c.power>=3||src.name==="Garruk's Uprising"&&+c.power>=4||
            src.name==='Tribute to the World Tree'&&+c.power>=3){
          draw(s);log(src.name+' · draw one');
        }
        if(src.name==='Tribute to the World Tree'&&+c.power<3){
          c.power=+c.power+2;c.toughness=+c.toughness+2;log(src.name+' · +2/+2 on '+c.name);
        }
      }
    }
    if(c.token)return;
    if(kind==='enter'&&c.name==='Karmic Guide'){
      const x=s.spent.map(id=>s.cards[id]).filter(x=>x.creature).sort((a,b)=>value(b)-value(a))[0];
      if(x){s.spent.splice(s.spent.indexOf(x.cid),1);log(c.name+' returns '+x.name);place(s,x)}
    }
    if(kind==='enter'&&c.name==='Bojuka Bog'){
      const b=rivals(pod().seats.indexOf(s)).filter(b=>b.k).sort((a,b)=>pod().seats[b.k-1].spent.length-pod().seats[a.k-1].spent.length)[0];
      const other=b&&pod().seats[b.k-1];
      if(other?.spent.length){(other.exiled??=[]).push(...other.spent.splice(0));log('Bojuka Bog exiles '+other.name+' graveyard')}
    }
    for(const line of (c.text||'').split('\n')){
      const m=line.match(/^When (.+?) (enters(?: the battlefield)?|dies), (.+)$/i);
      if(m&&[c.name,c.name.split(',')[0],'this creature','this artifact','this enchantment'].includes(m[1])&&m[2].startsWith(kind))simple(s,m[3]);
    }
  }
  function special(c){
    const t=c.text||'';
    if(c.perm||c.ignored)return;
    if(c.name==='Reanimate'||/^(?:return|put) target creature card from your graveyard (?:to|onto) the battlefield\.?$/i.test(t))return 'revive';
    if(['Demonic Tutor','Vampiric Tutor','Worldly Tutor','Mystical Tutor','Enlightened Tutor','Entomb'].includes(c.name)||
      /^Search your library for a card, put (?:it|that card) into your hand/i.test(t))return 'tutor';
    if(/^create (a|an|one|two|three|four|five) \d+\/\d+ .+? tokens?(?: with [^.]+)?\.?$/i.test(t))return 'tokens';
    if(['Wrath of God','Damnation','Blasphemous Act','Sunfall','Ruinous Ultimatum'].includes(c.name)||/^Destroy all creatures\.$/i.test(t))return 'wipe';
  }
  function findPick(s,c,role){
    const revive=role==='revive',entomb=c.name==='Entomb';
    const pool=revive?s.spent:s.lib;
    const need=s.field.filter(x=>x.land).length<3&&!s.hand.some(id=>s.cards[id].land);
    const legal=x=>{
      if(revive||entomb||c.name==='Worldly Tutor')return x.creature&&!(revive&&c.name==='Reanimate'&&x.mana>=g.opponents[pod().seats.indexOf(s)]);
      if(c.name==='Mystical Tutor')return /Instant|Sorcery/.test(x.type);
      if(c.name==='Enlightened Tutor')return /Enchantment|Artifact/.test(x.type);
      return x.trigger!=='skip';
    };
    const rate=x=>value(x)+(revive||entomb?0:x.land&&need?130:x.mana<=s.mana+1?28:0)+
      (x.roles?.some(r=>s.strategy.includes(r))?20:0)+(special(x)==='revive'&&s.spent.some(id=>s.cards[id].creature)?60:0);
    return pool.map(id=>s.cards[id]).filter(legal).sort((a,b)=>rate(b)-rate(a))[0];
  }
  function retrieve(s,c,role,aim){
    const x=role==='revive'?(s.spent.includes(aim?.uid)?s.cards[aim.uid]:null):findPick(s,c,role);if(!x)return;
    const pool=role==='revive'?s.spent:s.lib;
    pool.splice(pool.indexOf(x.cid),1);
    if(role==='revive'){
      place(s,x);
      if(c.name==='Reanimate')g.opponents[pod().seats.indexOf(s)]-=x.mana;
      log(s.name+' reanimates '+x.name);
    }else{
      Table.shuffle(s.lib);
      if(c.name==='Entomb'){s.spent.push(x.cid);log(s.name+' buries '+x.name)}
      else if(['Vampiric Tutor','Worldly Tutor','Mystical Tutor','Enlightened Tutor'].includes(c.name)){
        if(c.name==='Vampiric Tutor')g.opponents[pod().seats.indexOf(s)]-=2;
        s.lib.unshift(x.cid);log(s.name+' tutors to the top');
      }else{s.hand.push(x.cid);log(s.name+' tutors to hand')}
    }
  }
  function swept(i,c){
    const hits=[];
    for(const b of boards()){
      if(!b.alive||c.name==='Ruinous Ultimatum'&&b.k===i+1)continue;
      for(const x of b.field){
        if(c.name==='Ruinous Ultimatum'?x.land:!x.creature)continue;
        if(c.name!=='Sunfall'&&(has(x,'indestructible')||c.name==='Blasphemous Act'&&+x.toughness>13))continue;
        hits.push({j:b.k-1,x});
      }
    }
    return hits;
  }
  function wipe(i,c,e){
    const zone=c.name==='Sunfall'?'exiled':'spent';
    for(const {j,x} of swept(i,c)){
      if(e.shield?.includes(j))continue;
      if(j<0)loseCard(x.cid,zone);else E.remove(j,x.cid,zone);
    }
  }
  // Pending replies are ordinary serialisable events. Resolve the top one first.
  function respond(e,c){
    const p=pod();
    if(p.queue.length>=4||e.reaction&&!e.reply)return;
    const threatened=e.reply?[p.queue[1].i]:e.aim?.who?[e.aim.who-1]:
      special(c)==='wipe'?[...new Set(swept(e.i,c).map(h=>h.j))]:
      value(c)>=60?p.seats.map((_,j)=>j):[];
    for(const j of threatened){
      const s=p.seats[j];
      if(!s||j===e.i||!E.live(j)||e.shield?.includes(j))continue;
      for(const x of s.hand.map(id=>s.cards[id]).sort((a,b)=>a.mana-b.mana)){
        if(x.ignored||x.perm||/Sorcery/.test(x.type))continue;
        const shield=['Heroic Intervention','Boros Charm','Flawless Maneuver'].includes(x.name);
        if(shield){
          if(e.reply||!e.aim?.who&&special(c)!=='wipe'||c.name==='Sunfall')continue;
          if(e.aim?.who&&!/destroy/i.test(c.text)&&x.name!=='Heroic Intervention')continue;
          if(x.name==='Flawless Maneuver'&&(e.aim?.who&&!s.field.find(y=>y.cid===e.aim.uid)?.creature||c.name==='Ruinous Ultimatum'))continue;
        }else{
          if(has(c,'can.t be countered')||!(x.trigger==='spell'||x.trigger==='noncreature'&&!c.creature||x.trigger==='eis'&&/Instant|Sorcery|Enchantment/.test(c.type)))continue;
          if(!e.reply&&!e.aim?.who&&special(c)!=='wipe'&&value(c)<threshold(s))continue;
        }
        const pay=payment(s,x);if(!pay)continue;
        offer(j,{c:x,pay,aim:{label:c.name},reply:shield?'protect':'counter'},true);return;
      }
    }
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
    refresh(s);trigger(s,s.field.at(-1),"enter");
  }
  function leave(s,id,zone='spent',fromBoard=false){
    const c=s.cards[id];
    if(fromBoard&&zone==='spent')trigger(s,c,'dies');
    if(c.token){refresh(s);return}
    if(c.commander)s.command.push(id);else (s[zone]??=[]).push(id);
    refresh(s);
  }
  function boards(){
    const own=g.board.map(mine);
    return [own,...pod().seats.map(s=>s.field)].map((field,k)=>({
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
      if(x.land||protectedNow(x)&&x.hexproof||/\b(hexproof|shroud)\b/i.test(x.text)||(/destroy/i.test(c.text)&&has(x,'indestructible')))continue;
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
      if(c.land||s.skipped.includes(c.cid)||c.trigger==='skip'&&!special(c)||c.ignored)continue;
      const pay=payment(s,c);if(!pay)continue;
      let score=0,aim;
      const role=special(c);
      if(role==='revive'||role==='tutor'){
        if(c.name==='Vampiric Tutor'&&g.opponents[i]<=2)continue;
        const pick=findPick(s,c,role);if(!pick)continue;
        score=role==='revive'?50+value(pick):50;
        if(role==='revive')aim={label:pick.name,uid:pick.cid};
      }else if(role==='tokens')score=44+c.mana*4;
      else if(role==='wipe'){
        const hits=swept(i,c);
        score=hits.reduce((v,h)=>v+value(h.x)*(h.j===i?-1.35:1),0);
        if(score<threshold(s))continue;
      }else if(removal.includes(c.trigger)){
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
  function offer(i,{c,aim,pay,reply},reaction=false){
    const s=pod().seats[i],cmd=s.command.includes(c.cid),pile=cmd?s.command:s.hand;
    pile.splice(pile.indexOf(c.cid),1);
    if(cmd)s.casts[c.cid]=(s.casts[c.cid]||0)+1;
    const prev=s.float;s.float=pay.left;
    for(const x of s.field)if(pay.ids.includes(x.cid))x.tapped=true;
    refresh(s);
    const e={i,id:c.cid,cmd,prev,paid:pay.ids,target:aim?.label,aim,reaction,reply};
    pod().queue.unshift(e);
    log(s.name+' casts '+c.name+(aim?' → '+aim.label:''));
    respond(e,c);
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
        const f=defend(c,b);
        const lethal=f.loss-f.heal>=b.life||c.commander&&(s.dealt?.[c.cid]?.[b.k]||0)+f.loss>=21;
        return (lethal?500:0)+Math.min(28,b.threat/6)+f.loss*5+s.pressure*6+(f.killed.length*14)-(f.dies?value(c)+30:0);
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
      if(x&&['damage','auto'].includes(outcome)){
        const f=outcome==='auto'?defend(x,boards()[e.defender]):fight(x,[]);
        combat(e.i,x,e.defender-1,f);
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
        const role=special(c);
        if(e.reply==='counter'&&p.queue.length)p.queue[0].cancelled=true;
        else if(e.reply==='protect'&&p.queue.length){
          (p.queue[0].shield??=[]).push(e.i);
          for(const x of s.field)if(x.creature||c.name!=='Flawless Maneuver'){
            x.hexproof=c.name==='Heroic Intervention'||protectedNow(x)&&x.hexproof;
            x.safeUntil=stamp();
          }
        }
        else if(role==='wipe')wipe(e.i,c,e);
        else if(role==='revive'||role==='tutor')retrieve(s,c,role,e.aim);
        else if(role==='tokens')simple(s,c.text);
        if(e.aim?.who&&!e.shield?.includes(e.aim.who-1)&&removal.includes(c.trigger)){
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
    if(e.reaction&&(!p.passing||e.i!==p.cursor))s.float=0;
    refresh(s);log(c.name+' · '+outcome);
    if(p.queue[0]?.cancelled)return resolve('counter');
    if(e.reply==='protect'&&outcome==='resolve'&&p.queue[0]){
      const root=p.queue[0],spell=p.seats[root.i].cards[root.id];
      if(special(spell)==='wipe')respond(root,spell);
    }
    if(p.passing&&!p.queue.length)advance();
  }
  return {mine,defend,boards,fight,preview,swing,special,swept,init,analyse,round,finish,resolve,react,refresh,leave,advance,payment,choose};
})();
