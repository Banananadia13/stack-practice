'use strict';
// Strategic games keep all durable state on the pod, including the paused turn.
const PracticeCPU=(()=>{
  const E=PracticeEngine, pod=()=>g.practice, log=E.log;
  const basics={Plains:'W',Island:'U',Swamp:'B',Mountain:'R',Forest:'G',Wastes:'C'};
  const lands=new Set(("Ancient Tomb|Blast Zone|Bonders' Enclave|Buried Ruin|Cavern of Souls|City of Traitors|Command Beacon|Crystal Vein|Darksteel Citadel|Deserted Temple|Eldrazi Temple|Emergence Zone|Eye of Ugin|Fabled Passage|Gemstone Caverns|Ghost Town|Inventors' Fair|Mishra's Workshop|Prismatic Vista|Sanctum of Ugin|Scavenger Grounds|The Mycosynth Gardens|Treasure Vault|Urza's Saga|War Room|Wasteland|Academy Ruins|Archway of Innovation|Cascade Bluffs|Castle Doom|Command Tower|Fiery Islet|Great Furnace|Inkmoth Nexus|Karn's Bastion|Mines of Moria|Riverglide Pathway|Seat of the Synod|Shivan Reef|Spirebluff Canal|Steam Vents|Stormcarved Coast|Sulfur Falls|Training Center|Blood Crypt|Bloodstained Mire|Bojuka Bog|Dragonskull Summit|Luxury Suite|Mosswort Bridge|Nurturing Peatland|Overgrown Tomb|Reliquary Tower|Rootbound Crag|Spire Garden|Stomping Ground|Thornspire Verge|Undergrowth Stadium|Verdant Catacombs|Wastewood Verge|Wooded Foothills|Woodland Cemetery|Yavimaya, Cradle of Growth|Ziatora's Proving Ground|Arena of Glory|Arid Mesa|Battlefield Forge|Bleachbone Verge|Caves of Koilos|City of Brass|Godless Shrine|Lazotep Quarry|Marsh Flats|Phyrexian Tower|Plaza of Heroes|Reflecting Pool|Savai Triome|Shadowy Backstreet|Shizo, Death's Storehouse|Silent Clearing|Spectator Seating|Spymaster's Vault|Sulfurous Springs|Takenuma, Abandoned Mire|Turbulent Moor|Urborg, Tomb of Yawgmoth|Vault of Champions").split('|'));
  const rocks={'Sol Ring':[1,2],'Arcane Signet':[2,1],'Mind Stone':[2,1],'Thran Dynamo':[4,3],'Worn Powerstone':[3,2],'Hedron Archive':[4,2],'Thought Vessel':[2,1]};
  const removal=['creature','permanent','engine','artifact'];
  const R=PracticeRules,S=PracticeStrategy;
  function prepare(s,ops){
    const i=pod().seats.indexOf(s);
    for(const a of ops){
      if(a.target==='rival'){
        const b=rivals(i).sort((x,y)=>x.life-y.life)[0];
        if(!b)return;
        return {who:b.k,label:b.k?'P'+(b.k+1):'you',lethal:b.life<=a.n};
      }
      if(a.target==='enemy'){
        // Borrow only other bots' noncommander creatures. Player cards remain manual.
        for(const b of rivals(i).filter(b=>b.k)){
          const x=b.field.filter(x=>x.creature&&!x.commander&&!x.borrowed&&!x.token&&legalTarget({trigger:'creature'},x))
            .sort((x,y)=>strength(y)-strength(x))[0];
          if(x)return {who:b.k,uid:x.cid,label:x.name+' · P'+(b.k+1)};
        }
        return;
      }
      if(a.target==='ally'||a.target==='grave'){
        const pool=a.target==='ally'?s.field.filter(x=>x.creature&&!has(x,'shroud')):
          s.spent.map(id=>s.cards[id]).filter(x=>!a.type||x.type.toLowerCase().includes(a.type));
        const x=pool.sort((x,y)=>value(y)-value(x))[0];
        if(!x)return;
        return {uid:x.cid,label:x.name};
      }
    }
    return {};
  }
  function treasure(s){
    const x={name:'Treasure token',type:'Token Artifact — Treasure',token:true,treasure:true,perm:true,
      yield:1,colours:'WUBRG',mana:0,roles:['Ramp'],text:'Sacrifice for one mana of any colour.',cid:s.cards.length};
    s.cards.push(x);place(s,x);
  }
  function borrow(s,aim){
    const owner=pod().seats[aim.who-1],x=owner.field.find(y=>y.cid===aim.uid);
    if(!x||!legalTarget({trigger:'creature'},x))return;
    detach(owner,x.cid);R.strip(x);owner.field=owner.field.filter(y=>y!==x);refresh(owner);
    const proxy={...x,borrowed:{seat:aim.who-1,id:x.cid},cid:s.cards.length,op:pod().seats.indexOf(s)+1,
      tapped:false,ready:true,combatReadyRound:g.turn,keywords:(x.keywords||'')+' Haste'};
    s.cards.push({...proxy});s.field.push(proxy);refresh(s);
  }
  function returnLoans(s){
    for(const x of s.field.slice().filter(x=>x.borrowed)){
      const {seat,id}=x.borrowed,owner=pod().seats[seat];
      detach(s,x.cid);R.strip(x);s.field=s.field.filter(y=>y!==x);
      const returned={...x,cid:id,op:seat+1,keywords:x.text};
      delete returned.borrowed;delete returned.combatReadyRound;
      owner.field.push(returned);refresh(owner);
    }
    refresh(s);
  }
  // Snapshot eligible triggers before resolution. A cascade shares one
  // finite budget. No stack frame or transient target survives a save.
  let cascade=null;
  function emit(s,on,subject){
    const root=!cascade;
    if(root)cascade={left:48,depth:0,warned:false};
    try{
      const sources=s.field.slice();
      if(on==='dies'&&subject&&!sources.some(x=>x.cid===subject.cid))sources.push(subject);
      const pending=[];
      for(const src of sources)for(const h of src.rules?.hooks||[]){
        if(h.on!==on||h.self&&src.cid!==subject?.cid||h.other&&src.cid===subject?.cid)continue;
        if(h.only&&!!subject?.token!==(h.only==='token'))continue;
        if(h.type&&h.type!=='permanent'){
          const type=(subject?.type||'').toLowerCase();
          if(h.type==='noncreature'?subject.creature:h.type==='instant or sorcery'?!/instant|sorcery/.test(type):!type.includes(h.type))continue;
        }
        pending.push([src,h]);
      }
      for(const [src,h] of pending){
        if(cascade.left--<=0||cascade.depth>=12){
          if(!cascade.warned)log('Trigger limit reached · finish remaining effects manually');
          cascade.warned=true;break;
        }
        cascade.depth++;
        try{execute(s,h.ops,src)}finally{cascade.depth--}
      }
    }finally{if(root)cascade=null}
  }
  function execute(s,ops,src,aim=prepare(s,ops)){
    const i=pod().seats.indexOf(s);
    if(!aim||ops.some(a=>a.target==='ally'&&!s.field.some(x=>x.cid===aim.uid&&x.creature&&!has(x,'shroud'))||
       a.target==='grave'&&!s.spent.includes(aim.uid)||a.target==='rival'&&!rivals(i).some(b=>b.k===aim.who))){
      log(src.name+' · no legal target');return;
    }
    const adjust=(k,n)=>{if(k)g.opponents[k-1]+=n;else g.life+=n};
    for(const a of ops){
      const n=a.n||1;
      switch(a.op){
        case 'draw':for(let j=0;j<n&&E.live(i);j++)draw(s);break;
        case 'discard':for(let j=0;j<n&&s.hand.length;j++)discardOne(s);break;
        case 'mill':s.spent.push(...s.lib.splice(0,n));break;
        case 'scry':case 'surveil':{
          // Only examine the cards revealed by this instruction, after resolution.
          const wantLand=s.field.filter(x=>x.land).length<4&&!s.hand.some(id=>s.cards[id].land);
          const rank=id=>{const x=s.cards[id];return x.land?(wantLand?150:0):x.trigger==='skip'?0:value(x)};
          const top=s.lib.splice(0,n).sort((a,b)=>rank(b)-rank(a));
          s.lib.unshift(...top.filter(rank));
          (a.op==='scry'?s.lib:s.spent).push(...top.filter(id=>!rank(id)));break;
        }
        case 'gain':case 'lose':adjust(i+1,a.op==='gain'?n:-n);if(a.op==='gain')emit(s,'gain',src);break;
        case 'burn':adjust(aim.who,-n);break;
        case 'drain':case 'burnAll':for(const b of rivals(i))adjust(b.k,-n);break;
        case 'treasure':for(let j=0;j<n;j++)treasure(s);break;
        case 'token':for(let j=0;j<n;j++)token(s,a.pt,a.name,a.keywords);break;
        case 'grow':for(const x of s.field.filter(x=>x.creature&&(a.target==='all'||x.cid===(a.target==='self'?src.cid:aim.uid)))){
          x.plus=(x.plus||0)+n;x.power=(+x.power||0)+n;x.toughness=(+x.toughness||0)+n;
        }break;
        case 'recover':if(s.spent.includes(aim.uid)){s.spent.splice(s.spent.indexOf(aim.uid),1);s.hand.push(aim.uid)}break;
        case 'basic':{
          const k=s.lib.findIndex(id=>Object.hasOwn(basics,s.cards[id].name));
          if(k>=0)place(s,s.cards[s.lib.splice(k,1)[0]],a.tapped);
          Table.shuffle(s.lib);break;
        }
        case 'mana':s.float+=n;break;
        case 'borrow':borrow(s,aim);break;
      }
      log(src.name+' · '+a.op+' '+n+(aim.label?' → '+aim.label:''));
    }
    refresh(s);
  }
  function analyse(card,r={}){
    const c={...card},n=c.name,t=c.text||'';
    c.partial=!r.type||r.costText==null;
    if(!c.type){
      if(nelly(c)&&!c.overridden){
        Object.assign(c,{type:'Legendary Creature',mana:4,power:2,toughness:4,text:'Vigilance',trigger:'body',kind:'Creature'});
        r={...r,costText:'{2}{R}{W}'};
      }else if(n==='Disrupt Decorum'&&!c.overridden){
        Object.assign(c,{type:'Sorcery',mana:4});r={...r,costText:'{2}{R}{R}'};
      }else if(Object.hasOwn(basics,n)||lands.has(n))c.type='Land';
      else if(boots(c)){c.type='Artifact — Equipment';c.mana=2}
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
    if(c.trigger==='skip'&&!c.ignored&&/^(?:You )?draw (?:a|two|three) cards?\.\s*$/i.test(t)){c.trigger='draw';c.kind='Draw'}
    if(c.trigger==='skip'&&!c.ignored&&c.roles.includes('Ramp')){c.trigger='ramp';c.kind='Ramp'}
    const role=special(c);
    if(role){c.trigger=role;c.kind=({tokens:'Create tokens',revive:'Reanimate',tutor:'Tutor',wipe:'Board wipe'})[role]}
    c.rules=R.compile(c,r);
    c.rules.complex=/\{(?:X|[^}]*\/[^}]*)\}| \/\/ /.test(r.costText||'')||/ \/\/ /.test(r.type||'');
    c.colourless=!c.partial&&!c.rules.complex&&!/[WUBRG]/.test(r.costText||'');
    if(c.creature&&r.text)c.baseWords=r.text.split('\n').filter(line=>!/^((?:other )?(?:artifact |token )?creatures you control |when|at the beginning|equipped |enchanted )/i.test(line)&&!line.includes(':')).join(' ');
    if(c.rules.ops.length&&!c.ignored&&!c.overridden){
      c.trigger='rules';c.kind='Spell';
    }else c.rules.ops=[];
    if(!c.ignored&&(!c.overridden||card.trigger==='goad')&&!c.perm&&(/^(Goad target creature|Goad all creatures you don.t control)\.(?: \(.*\))?$/i.test(t)||n==='Disrupt Decorum')){
      c.goadMode=n==='Disrupt Decorum'||/^Goad all/i.test(t)?'all':'single';
      c.trigger='goad';c.kind='Goad';
    }
    c.traits=S.tags(c);
    return c;
  }
  // Combat uses the same preview for CPU decisions and the confirmation screen.
  const protectedNow=c=>c.safeUntil===stamp();
  const patterns=new Map();
  function has(c,k){
    if(k==='indestructible'&&protectedNow(c))return true;
    if(!patterns.has(k))patterns.set(k,new RegExp('\\b(?:'+k+')\\b','i'));
    return patterns.get(k).test(c.keywords??c.baseWords??c.text??'');
  }
  function mine(id){
    const c=g.cards[id],r=info(id),a=entry(id),pt=(a.pt||'').split('/');
    const delta=(c.counters?.['+1/+1']||0)-(c.counters?.['−1/−1']||0);
    return {...r,name:a.name,cid:id,creature:/Creature/.test(r.type)||!!a.pt,
      power:(Number(pt[0]||r.power)||0)+delta,toughness:(Number(pt[1]||r.toughness)||0)+delta,
      suspected:c.suspected,provoked:c.provoked,tapped:c.tapped,blocked:c.blocked,commander:a.commander,land:/Land/.test(r.type)};
  }
  const stamp=()=>g.turn+'-'+(pod().passing?pod().cursor:'you');
  function ready(a,b,future=false){
    return b.creature&&!b.suspected&&!b.tapped&&(future||b.blocked!==stamp())&&!/can['’]t block/i.test(b.text)&&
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
  function damageTo(a,k){
    if(!a.commander||k==null)return -Infinity;
    if(a.op)return pod().seats[a.op-1]?.dealt?.[a.cid]?.[k]||0;
    return k?pod().seats[k-1].damage:0;
  }
  function defend(a,b){
    const prior=damageTo(a,b.k);
    const legal=b.field.filter(x=>ready(a,x,b.future)).sort((x,y)=>value(x)-value(y));
    // No more than two identical tokens can participate in a block.
    // Keep the other copies available for subsequent attackers.
    if(legal.length>2){
      const counts=new Map();
      for(let i=legal.length-1;i>=0;i--){
        const x=legal[i];
        if(!x.token||x.commander)continue;
        const key=JSON.stringify([x.name,x.power,x.toughness,x.text,x.keywords,x.safeUntil]);
        const count=counts.get(key)||0;
        if(count>=2)legal.splice(i,1);
        else counts.set(key,count+1);
      }
    }
    let best=fight(a,[]),score=0;
    const full=best.loss;
    function test(blocks){
      const f=fight(a,blocks);
      const saved=full-f.loss+f.heal;
      const n=((full>=b.life||prior+full>=21)&&f.loss-f.heal<b.life&&prior+f.loss<21?1000:0)+saved*(b.life<12?12:5)+(f.dies?value(a):0)
        -blocks.reduce((v,x)=>v+(f.killed.includes(x.cid)?value(x):1),0);
      if(n>score){best=f;score=n}
    }
    for(const [i,x] of legal.entries()){
      if(!a.suspected&&!has(a,'menace'))test([x]);
      if(i<10)for(const y of legal.slice(i+1,12))test([x,y]);
    }
    return best;
  }
  const nelly=x=>x.name==='Nelly Borca, Impulsive Accuser';
  const forcedBy=x=>[...new Set([...(x.goaded?[0]:[]),...(x.provoked||[])])];
  const compelled=x=>forcedBy(x).length>0;
  function allowedDefender(x,k,others){
    const by=forcedBy(x);
    return !by.includes(k)||others.every(b=>by.includes(b.k));
  }
  function expireGoad(i){
    for(const b of boards())for(const x of b.field){
      const state=b.k?x:g.cards[x.cid];
      if(state.provoked)state.provoked=state.provoked.filter(k=>k!==i+1);
    }
  }
  function goadTarget(i){
    const picks=[];
    for(const b of rivals(i))for(const x of b.field){
      if(!x.creature||!legalTarget({trigger:'creature'},x))continue;
      const score=(x.suspected?-100:0)+(has(x,'defender')?-50:0)+strength(x)*6+(has(x,'flying|trample')?12:0);
      picks.push({uid:x.cid,who:b.k,label:x.name+' · '+(b.k?'P'+(b.k+1):'you'),score});
    }
    return picks.sort((a,b)=>b.score-a.score)[0];
  }
  function provoke(i,mode,aim){
    const all=boards();
    if(mode!=='all'){
      const x=all[aim?.who]?.field.find(y=>y.cid===aim.uid);
      if(!x||!legalTarget({trigger:'creature'},x))return;
      if(mode==='suspect')(aim.who?x:g.cards[x.cid]).suspected=true;
    }
    for(const b of all.filter(b=>b.alive))for(const x of b.field){
      if(!x.creature)continue;
      const state=b.k?x:g.cards[x.cid];
      if(mode==='all'?b.k===i+1:mode==='suspect'?!state.suspected:b.k!==aim.who||x.cid!==aim.uid)continue;
      state.provoked=[...new Set([...(state.provoked||[]),i+1])];
    }
    log(pod().seats[i].name+' · '+(mode==='suspect'?'suspects '+aim.label+' and goads suspected creatures':mode==='all'?'goads opposing creatures':'goads '+aim.label));
  }
  function rewardRivals(attacker,defender){
    for(const [i,s] of pod().seats.entries()){
      if(!E.live(i)||i===attacker||i===defender)continue;
      for(const x of s.field.filter(nelly)){
        if(x.rewarded===stamp())continue;
        x.rewarded=stamp();draw(s);
        if(attacker>=0)draw(pod().seats[attacker]);
        else if(g.library.length)Table.move(g,g.library[0],'hand');
        log('Nelly Borca · '+s.name+' and the attacking player draw');
      }
    }
  }
  function preview(i,id){
    const a=mine(id),b=boards()[i+1];
    if(!allowedDefender(a,i+1,boards().filter(x=>x.k&&x.alive)))return;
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
    if(f.loss)rewardRivals(i,j);
    if(s&&f.loss)emit(s,'hit',a);
    if(s&&f.gain)emit(s,'gain',a);
    if(b&&f.heal)emit(b,'gain');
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
    emit(s,kind,c);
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
    if(c.rules?.hooks.length)return;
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
      (s.identity?S.affinity(s,x)+(S.is(s,'Reanimator')&&entomb?x.mana*6:0)+
        (S.is(s,'Ramp')&&S.tagged(x,'ramp')&&s.mana<5?40:0):
        x.roles?.some(r=>s.strategy.includes(r))?20:0)+(special(x)==='revive'&&s.spent.some(id=>s.cards[id].creature)?60:0);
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
          if(c.trigger==='rules'&&e.aim?.uid==null)continue;
          if(c.goadMode==='all')continue;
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
    const s=E.seat(cfg,cards,'draw');
    s.identity=S.infer(s.cards);
    s.strategy=s.identity.plans.map(p=>p.name);
    s.command=s.hand.filter(id=>s.cards[id].commander);
    s.hand=s.hand.filter(id=>!s.command.includes(id));
    if(!keepOpening(s)){
      s.lib=Table.shuffle(s.lib.concat(s.hand));s.hand=s.lib.splice(0,7);s.mulligan=true;
    }
    s.skipped=[];s.casts={};s.mana=0;s.float=0;s.cpu=true;
    return s;
  }
  const sources=s=>s.field.filter(c=>c.yield&&!c.pendingSacrifice&&!c.tapped&&(!c.creature||c.ready||has(c,'haste')));
  function refresh(s){
    if(typeof g!=='undefined'&&g?.practice?.seats?.includes(s))R.update(s.field);
    s.mana=s.float+sources(s).reduce((a,c)=>a+c.yield,0)}
  function cost(s,c){
    const base=c.mana+(s.command.includes(c.cid)?2*(s.casts[c.cid]||0):0);
    return Math.max(Math.min(base,c.pips?.length||0),base-R.discount(c,s.field));
  }
  function limited(s,c){
    if(!s.turnCasts||!c.type||s.turnCasts.stamp!==stamp())return false;
    return pod().seats.some((seat,i)=>E.live(i)&&seat.field.some(x=>x.rules?.static.some(a=>
      a.kind==='limit'&&(!a.noncreature||!c.creature&&s.turnCasts.noncreature))));
  }
  // One free redraw. Assess actual colours and early plays, including the commander.
  function keepOpening(s){
    const cards=s.hand.map(id=>s.cards[id]),lands=cards.filter(x=>x.land);
    if(lands.length<2||lands.length>5)return false;
    const early=cards.concat(s.command.map(id=>s.cards[id])).filter(x=>!x.land&&x.trigger!=='skip'&&x.mana<=3);
    if(lands.length===2&&S.is(s,'Ramp')&&!early.some(x=>S.tagged(x,'ramp')||S.tagged(x,'draw'))&&cards.filter(x=>S.tagged(x,'big')).length>=2)return false;
    if(!early.length)return lands.length>=3&&lands.length<=4;
    const test={...s,field:lands,float:0,casts:{}};
    refresh(test);
    return early.some(x=>payment(test,x));
  }
  const instantAnswer=c=>!c.ignored&&!c.perm&&!/Sorcery/.test(c.type)&&
    ['spell','noncreature','eis','answer',...removal].includes(c.trigger);
  // Spend surplus colours first. Backtrack on competing coloured requirements.
  function payment(s,c){
    const need=cost(s,c);
    if(need>s.mana||limited(s,c))return;
    const pool=sources(s),pips=c.pips.slice(0,need);
    const demand={};
    for(const id of s.hand){
      const x=s.cards[id];
      if(!x||x.cid===c.cid||x.ignored||x.trigger==='skip')continue;
      for(const p of x.pips||[])demand[p]=(demand[p]||0)+(instantAnswer(x)?8:1);
    }
    const priority=x=>x.colours.length+Number(x.creature)*4+
      Array.from(x.colours).reduce((n,p)=>n+(demand[p]||0),0);
    pool.sort((a,b)=>priority(a)-priority(b)||a.yield-b.yield);
    const available=p=>pool.filter(x=>x.colours.includes(p)).length;
    pips.sort((a,b)=>available(a)-available(b));
    const used=new Set();
    let budget=256;
    function assign(left,paid){
      if(--budget<0)return;
      if(!left.length){
        const ids=[...used];
        for(const x of pool){
          if(paid>=need)break;
          if(!used.has(x.cid)){ids.push(x.cid);paid+=x.yield}
        }
        return paid>=need?{ids,left:paid-need}:undefined;
      }
      const [pip,...rest]=left,seen=new Set();
      for(const x of pool){
        const key=x.colours+x.yield;
        if(used.has(x.cid)||!x.colours.includes(pip)||seen.has(key))continue;
        seen.add(key);used.add(x.cid);
        const next=rest.slice();
        for(let n=1;n<x.yield&&next.includes(pip);n++)next.splice(next.indexOf(pip),1);
        const result=assign(next,paid+x.yield);
        used.delete(x.cid);
        if(result)return result;
      }
    }
    return assign(pips,s.float);
  }
  function draw(s){
    if(s.lib.length){s.hand.push(s.lib.shift());emit(s,'draw',s.cards[s.hand.at(-1)])}
    else {g.opponents[pod().seats.indexOf(s)]=0;log(s.name+' draws from an empty library and loses')}
  }
  function place(s,c,tapped=false){
    s.field.push({...c,op:pod().seats.indexOf(s)+1,born:g.turn,keywords:c.text,abilityText:c.text,
      tapped:tapped||tappedOnEntry(c)});
    refresh(s);trigger(s,s.field.at(-1),"enter");
  }
  function leave(s,id,zone='spent',fromBoard=false){
    const c=s.cards[id];
    if(c.borrowed){
      const owner=pod().seats[c.borrowed.seat];
      if(fromBoard&&zone==='spent')trigger(s,c,'dies');
      leave(owner,c.borrowed.id,zone,false);refresh(s);return;
    }
    if(fromBoard&&zone==='spent')trigger(s,c,'dies');
    if(c.token){refresh(s);return}
    if(c.commander)s.command.push(id);else (s[zone]??=[]).push(id);
    refresh(s);
  }
  function boards(){
    const own=g.board.map(mine);
    return [own,...pod().seats.map(s=>s.field)].map((field,k)=>({
      k,field,life:k?g.opponents[k-1]:g.life,alive:k?E.live(k-1):g.life>0,
      threat:field.reduce((sum,c)=>sum+value(c)+(c.yield||0)*3+
        (c.creature&&!c.tapped?Math.max(0,+c.power||0)*2:0),0)+
        Math.min(16,(k?pod().seats[k-1].hand:g.hand).length*2)+
        Math.min(10,(k?pod().seats[k-1].spent:g.grave).length)
    }));
  }
  function value(c){
    return c.land?2:10+Math.min(35,(+c.power||0)*6)+(+c.mana||+c.mv||0)*4+
      (c.commander?28:0)+(/whenever|draw a card|at the beginning/i.test(c.text)?22:0);
  }
  function rivals(i){return boards().filter(b=>b.alive&&b.k!==i+1).sort((a,b)=>b.threat-a.threat)}
  function legalTarget(c,x){
    if(x.land||protectedNow(x)&&x.hexproof||has(x,'hexproof|shroud'))return false;
    if(/destroy/i.test(c.text)&&has(x,'indestructible'))return false;
    if(c.trigger==='creature'&&!x.creature||c.trigger==='artifact'&&!/Artifact/.test(x.type))return false;
    if(c.trigger==='engine'){
      if(!/Artifact|Enchantment/.test(x.type))return false;
      if(/target artifact\b(?! or enchantment)/i.test(c.text)&&!/Artifact/.test(x.type))return false;
      if(/target enchantment\b(?! or artifact)/i.test(c.text)&&!/Enchantment/.test(x.type))return false;
    }
    if(/target tapped creature/i.test(c.text)&&!x.tapped||/target attacking creature/i.test(c.text))return false;
    if(/target nonartifact creature/i.test(c.text)&&/Artifact/.test(x.type))return false;
    return true;
  }
  function target(i,c){
    const choices=[],me=boards()[i+1],foes=rivals(i),s=pod().seats[i];
    const redirect=S.is(s,'Goad')&&foes.length>1;
    for(const b of foes){
      const danger=incoming(b,me);
      for(const x of b.field){
        if(!legalTarget(c,x))continue;
        const urgent=danger.lethal&&danger.hit.has(x.cid);
        const score=value(x)+Math.min(24,b.threat/8)+(urgent?300:0)+
          (x.commander?Math.max(0,damageTo(x,me.k)):0)+
          (/^exile/i.test(c.text)&&has(x,'indestructible')?16:0);
        // Keep useful attackers alive when a different rival can absorb the hit.
        const save=redirect&&x.creature&&+x.power>=3&&!has(x,'defender')&&!urgent&&
          (forcedBy(x).includes(i+1)||s.field.some(y=>S.tagged(y,'goad'))||s.hand.some(id=>s.cards[id].goadMode));
        choices.push({who:b.k,uid:x.cid,label:x.name+' · '+(b.k?'P'+(b.k+1):'you'),score:score-(save?65:0)});
      }
    }
    return choices.sort((a,b)=>b.score-a.score)[0];
  }
  const threshold=s=>[0,80,60,40][s.pressure]-4*(s.bracket-3);
  // Project payments and known permanents only. Unknown draws are never sampled.
  // All branches share immutable card definitions. Only offer() commits a spell.
  const tappedOnEntry=c=>/enters (?:the battlefield )?tapped\./i.test(c.text)||c.name==='Worn Powerstone';
  const boots=c=>['Lightning Greaves','Swiftfoot Boots'].includes(c.name);
  const precombat=c=>has(c,'haste')||boots(c)||c.trigger==='draw'||c.trigger==='ramp'||
    /creatures you control (?:get|have|gain)|when .* enters, (?:draw|destroy|exile)/i.test(c.text);
  function projected(s,c,pay){
    const field=s.field.map(x=>pay.ids.includes(x.cid)?{...x,tapped:true}:x).filter(x=>!x.treasure||!pay.ids.includes(x.cid));
    if(c.perm)field.push({...c,tapped:tappedOnEntry(c),ready:false});
    const next={...s,hand:s.hand.filter(id=>id!==c.cid),command:s.command.filter(id=>id!==c.cid),field,float:pay.left};
    if(!c.land)next.turnCasts={stamp:stamp(),noncreature:!c.creature||s.turnCasts?.stamp===stamp()&&s.turnCasts.noncreature};
    for(const a of c.rules?.ops||[]){
      if(a.op==='mana')next.float+=a.n;
      if(a.op==='treasure')for(let j=0;j<a.n;j++)field.push({cid:'T'+c.cid+'-'+j,colours:'WUBRG',yield:1});
    }
    refresh(next);
    return next;
  }
  const drawCount=c=>/three cards/i.test(c.text)?3:/two cards/i.test(c.text)?2:1;
  function options(i,s){
    const hand=s.hand.concat(s.command).map(id=>s.cards[id]),list=[];
    const opponents=Number(g.life>0)+pod().seats.filter((seat,j)=>j!==i&&E.live(j)).length;
    for(const c of hand){
      if(c.land||s.skipped.includes(c.cid)||c.trigger==='skip'&&!special(c)||c.ignored)continue;
      const scheduled=pod().plans.some(x=>x.turn===g.turn&&x.i===i&&x.id===c.cid);
      if(c.trigger==='draw'&&!scheduled&&drawCount(c)>s.lib.length)continue;
      let score=0,aim;
      const role=special(c);
      if(c.goadMode){
        if(rivals(i).length<2&&!scheduled)continue;
        const best=goadTarget(i);
        if(c.goadMode==='single'){if(!best)continue;aim=best}
        else if(!rivals(i).some(b=>b.field.some(x=>x.creature)))continue;
        score=50+Math.min(42,Math.max(0,best?.score||0));
      }else if(c.trigger==='rules'){
        const ops=c.rules.ops;
        const chosen=prepare(s,ops);if(!chosen)continue;
        if(chosen.label)aim=chosen;
        if(ops.some(x=>x.op==='draw'&&x.n>s.lib.length||x.op==='lose'&&x.n>=g.opponents[i]||
          x.op==='borrow'&&pod().phase==='second'||x.op==='grow'&&!s.field.some(y=>y.creature)))continue;
        const lethal=chosen.lethal||ops.some(x=>['burnAll','drain'].includes(x.op)&&rivals(i).some(b=>x.n>=b.life));
        score=lethal?1000:40+ops.length*6+c.mana*3;
      }else if(role==='revive'||role==='tutor'){
        if(c.name==='Vampiric Tutor'&&g.opponents[i]<=2)continue;
        // Search choices are made when a tutor resolves, never by peeking at a draw.
        if(role==='revive'){
          const pick=findPick(s,c,role);if(!pick)continue;
          aim={label:pick.name,uid:pick.cid};score=50+value(pick);
        }else{
          if(!s.lib.length)continue;
          score=50;
        }
      }else if(role==='tokens')score=44+c.mana*4;
      else if(c.trigger==='wipe'||role==='wipe'){
        if(role==='wipe')score=swept(i,c).reduce((v,h)=>v+value(h.x)*(h.j===i?-1.35:1),0);
        else{
          const totals=boards().map(b=>b.alive?b.field.filter(x=>x.creature).reduce((v,x)=>v+value(x),0):0);
          const own=totals.splice(i+1,1)[0];score=Math.max(...totals)-own;
        }
        if(score<threshold(s))continue;
      }else if(removal.includes(c.trigger)){
        aim=target(i,c);if(!aim||aim.score<threshold(s))continue;
        score=aim.score+8*s.pressure;
      }else if(c.perm||['draw','ramp'].includes(c.trigger)){
        score=25+c.mana*3+Math.min(30,(+c.power||0)*4)+(c.commander?28:0);
        if(c.yield||c.trigger==='ramp')score+=g.turn<5?68:9;
        if(c.roles.includes('Draw')||c.trigger==='draw')score+=25;
        if(!s.identity)score+=c.roles.filter(r=>s.strategy.includes(r)).length*12;
        if(c.creature&&has(c,'haste')&&pod().phase==='main')score+=18;
      }else continue;
      if(score<300)score+=S.bonus(s,c,opponents);
      if(scheduled)score+=500;
      list.push({c,aim,score,scheduled});
    }
    return list.sort((a,b)=>b.score-a.score);
  }
  function choose(i){
    const s=pod().seats[i],list=options(i,s);
    if(!list.length)return;
    const bracket=s.bracket,depth=[0,0,1,2,3,5][bracket],width=[0,0,2,3,5,7][bracket];
    const before=pod().passing&&pod().phase==='main';
    const swinging=before&&s.field.some(x=>x.creature&&StackCombat.canAttack(x,g.turn));
    const scheduled=list.some(o=>o.scheduled&&payment(s,o.c));
    if(!scheduled&&swinging&&list.some(o=>o.c.mana<=s.mana)&&planAttack(i,s)?.score>=10000)return;
    const answers=bracket>2?s.hand.map(id=>s.cards[id]).filter(x=>instantAnswer(x)&&payment(s,x)):[];
    const hasteGear=s.field.some(x=>x.rules?.static.some(a=>a.word==='haste'))||s.field.some(x=>boots(x)&&x.equipped==null&&!s.usedGear?.includes(x.cid))||list.some(o=>boots(o.c)&&payment(s,o.c));
    const wipeReady=list.some(o=>o.c.trigger==='wipe'&&payment(s,o.c));
    let best=0,selected,frontier=[{state:s,score:0,path:[]}],budget=220;
    for(let level=0;level<depth&&frontier.length&&budget>0;level++){
      const next=[];
      for(const branch of frontier){
        const {state,path}=branch;
        for(const o of list){
          const {c,aim}=o;
          if(!state.hand.includes(c.cid)&&!state.command.includes(c.cid))continue;
          if(!level&&scheduled&&!o.scheduled)continue;
          if(--budget<0)break;
          const pay=payment(state,c);if(!pay)continue;
          const wipe=c.trigger==='wipe';
          // Never count a victim or a graveyard target twice, or assume a
          // previously developed creature will survive a sweeper.
          if(wipe&&path.some(x=>x.c.creature||x.c.trigger==='tokens'||x.c.trigger==='revive'||x.aim||x.c.trigger==='wipe'))continue;
          if(aim&&path.some(x=>x.c.trigger==='wipe'||x.aim&&aim.who===x.aim.who&&aim.uid===x.aim.uid))continue;
          const after=projected(state,c,pay);
          if(wipe){
            after.field=after.field.filter(x=>!x.creature||c.name==='Ruinous Ultimatum'||has(x,'indestructible')&&c.name!=='Sunfall');
            refresh(after);
          }
          const first=branch.first||{...o,pay};
          let bonus=0;
          if(!level){
            if(c.trigger==='draw'||c.rules?.ops.some(x=>['draw','scry','surveil','mana','treasure'].includes(x.op)))bonus+=18;
            if(c.yield&&!c.creature&&!tappedOnEntry(c))bonus+=8;
            if(wipe)bonus+=12;
            if(wipeReady&&!wipe&&c.creature&&!o.scheduled)continue;
            if(before&&precombat(c))bonus+=10;
          }
          const score=branch.score+o.score+bonus;
          // Mana floating in this phase cannot protect us on the next turn.
          const open={...after,float:0};refresh(open);
          const preserved=answers.some(x=>open.hand.includes(x.cid)&&payment(open,x));
          const penalty=answers.length&&!preserved&&!instantAnswer(first.c)?(bracket-2)*16+(S.is(s,'Control')?18:0):0;
          const rank=score-penalty;
          if(rank>best){best=rank;selected=first}
          next.push({state:after,path:path.concat(o),first,score,rank});
        }
      }
      frontier=next.sort((a,b)=>b.rank-a.rank).slice(0,width);
    }
    if(!selected)return;
    // Save ordinary creatures for main two unless floating mana would be lost.
    if(swinging&&!selected.scheduled&&selected.c.creature&&!precombat(selected.c)&&!hasteGear&&!s.float){
      for(const o of list){
        if(o.c.creature||!precombat(o.c))continue;
        const pay=payment(s,o.c);
        if(pay&&payment(projected(s,o.c,pay),selected.c))return {...o,pay};
      }
      return;
    }
    return selected;
  }
  function offer(i,{c,aim,pay,reply},reaction=false){
    const s=pod().seats[i],cmd=s.command.includes(c.cid),pile=cmd?s.command:s.hand;
    pile.splice(pile.indexOf(c.cid),1);
    if(cmd)s.casts[c.cid]=(s.casts[c.cid]||0)+1;
    const prev=s.float;s.float=pay.left;
    for(const x of s.field)if(pay.ids.includes(x.cid))x.tapped=true;
    refresh(s);
    const oldCasts=s.turnCasts;
    s.turnCasts={stamp:stamp(),noncreature:!c.creature||oldCasts?.stamp===stamp()&&oldCasts.noncreature};
    const e={i,id:c.cid,cmd,prev,oldCasts,paid:pay.ids,target:aim?.label,aim,reaction,reply};
    pod().queue.unshift(e);
    log(s.name+(reaction?'':' · '+(phaseNames[pod().phase]||'Main'))+' casts '+c.name+(aim?' → '+aim.label:''));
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
        if(card!=null&&removal.includes(c.trigger)){
          const x=mine(card);if(!legalTarget(c,x))continue;
          if(!force&&x.creature&&S.is(s,'Goad')&&rivals(i).length>1&&s.field.some(nelly)&&
            strength(x)>=3&&strength(x)<g.opponents[i]&&!has(x,'defender')&&danger<90)continue;
        }
        const pay=payment(s,c);if(!pay)continue;
        offer(i,{c,pay,aim:{label:label||E.triggers[trigger],who:0}},true);return true;
      }
    }
  }
  function landDrop(s){
    // Old saves already played a land before entering main. Only a fresh
    // turn may explicitly advertise an unused drop.
    if(s.landPlayed!==false)return;
    const hand=s.hand.map(n=>s.cards[n]),lands=hand.filter(x=>x.land&&!x.ignored);
    if(!lands.length)return;
    const goals=hand.concat(s.command.map(id=>s.cards[id])).filter(x=>!x.land&&!x.ignored&&x.trigger!=='skip');
    const missing=goals.flatMap(x=>x.pips.filter((p,j)=>x.pips.indexOf(p)===j&&
      x.pips.filter(t=>t===p).length>sources(s).filter(y=>y.colours.includes(p)).length));
    const rank=c=>{
      const test=projected(s,c,{ids:[],left:s.float});
      return c.yield*10+missing.filter(p=>c.colours.includes(p)).length*5-(tappedOnEntry(c)?9:0)+
        goals.filter(x=>payment(test,x)).length*12;
    };
    const land=lands.map(c=>({c,n:rank(c)})).sort((a,b)=>b.n-a.n)[0].c;
    s.landPlayed=true;
    s.hand.splice(s.hand.indexOf(land.cid),1);place(s,land);log(s.name+' plays '+land.name);
  }
  function timed(s,step){
    emit(s,step);
    for(const c of s.field.slice().filter(x=>!x.rules?.hooks.length))for(const line of (c.text||'').split('\n')){
      const match=line.match(/^At the beginning of your (upkeep|end step), (.+)$/i);
      if(match&&match[1].toLowerCase()===step&&simple(s,match[2]))log(s.name+' · '+step+' · '+c.name);
    }
  }
  function cleanup(s){
    returnLoans(s);
    if(s.field.some(x=>x.rules?.static.some(a=>a.kind==='unlimited')||['Reliquary Tower','Thought Vessel'].includes(x.name)))return;
    let budget=64;while(s.hand.length>7&&budget-->0)discardOne(s);
    if(s.hand.length>7)log('Cleanup limit reached · resolve remaining discards manually');
  }
  function discardOne(s){
      const lands=s.hand.filter(id=>s.cards[id].land).length;
      const bury=S.is(s,'Reanimator')&&s.hand.concat(s.command).some(id=>S.tagged(s.cards[id],'revive'))&&!s.spent.some(id=>s.cards[id].creature&&s.cards[id].mana>=5);
      const keep=x=>bury&&x.creature&&x.mana>=5?-x.mana:x.land?(lands>1||s.field.filter(y=>y.land).length>=6?5:75):
        x.trigger==='skip'||x.ignored?0: value(x)+(instantAnswer(x)?45:0)+
        (s.identity?S.affinity(s,x)+(S.is(s,'Reanimator')&&S.tagged(x,'revive')?65:0):x.roles.some(r=>s.strategy.includes(r))?20:0)-(x.mana>s.mana+3?12:0);
      const id=s.hand.reduce((a,b)=>keep(s.cards[a])<=keep(s.cards[b])?a:b);
      s.hand.splice(s.hand.indexOf(id),1);s.spent.push(id);
      log(s.name+' discards '+s.cards[id].name);emit(s,'discard',s.cards[id]);
  }
  // Only these two equipment profiles are automated. Do not interpret other
  // equipment text as an equip cost or as granted keywords.
  function detach(s,id){
    for(const item of s.field){
      if(item.equipped==null||item.cid!==id&&item.equipped!==id)continue;
      const target=s.field.find(x=>x.cid===item.equipped);
      if(target){delete target.granted;target.keywords=target.text}
      delete item.equipped;
    }
  }
  function activate(i,s){
    if((s.activated||[]).length>=12)return;
    const choices=[];
    for(const x of s.field){
      if(s.activated?.includes(x.cid))continue;
      for(const a of x.rules?.actions||[]){
        if(a.tap&&(x.tapped||x.creature&&!x.ready&&!has(x,'haste')))continue;
        if(a.life>=g.opponents[i])continue;
        const before=pod().phase==='main';
        if(before&&!a.ops.some(y=>['grow','burn','burnAll','drain','treasure'].includes(y.op)))continue;
        if(a.ops.some(y=>y.op==='draw'&&y.n>s.lib.length))continue;
        if(a.sac&&x.yield&&s.field.filter(y=>y.yield).length<4&&s.hand.length>1)continue;
        const aim=prepare(s,a.ops);if(!aim)continue;
        const pay=payment({...s,field:s.field.filter(y=>y!==x)},{...a,cid:x.cid});
        if(!pay)continue;
        const score=(aim.lethal?1000:0)+a.ops.reduce((n,y)=>n+(y.op==='draw'?30:12)*(y.n||1),0)
          -(a.sac&&x.creature?value(x):0);
        if(score>0)choices.push({score,x,a,aim,pay});
      }
    }
    if(!choices.length)return;
    const {x,a,aim,pay}=choices.sort((a,b)=>b.score-a.score)[0];
    (s.activated??=[]).push(x.cid);
    const e={i,id:x.cid,activate:a,aim,target:aim.label,prev:s.float,paid:pay.ids,wasTapped:!!x.tapped};
    s.float=pay.left;
    for(const y of s.field)if(pay.ids.includes(y.cid))y.tapped=true;
    if(a.tap)x.tapped=true;
    g.opponents[i]-=a.life;
    // Reserve a sacrifice while the user can still undo the offer. Commit
    // it even when the ability is countered. Never move the source twice.
    if(a.sac)x.pendingSacrifice=true;
    refresh(s);pod().queue.unshift(e);log(s.name+' activates '+x.name);
    return true;
  }
  function resolveAbility(s,c,e,outcome){
    const x=s.field.find(y=>y.cid===c.cid),a=e.activate;
    if(x)delete x.pendingSacrifice;
    if(outcome==='skip'){
      s.float=e.prev;g.opponents[e.i]+=a.life;
      if(x)x.tapped=e.wasTapped;
      for(const y of s.field)if(e.paid.includes(y.cid))y.tapped=false;
      return;
    }
    if(a.sac&&x){
      E.remove(e.i,c.cid);
      emit(s,'sacrifice',x);
      if(/Artifact/.test(x.type))emit(s,'sacrificeArtifact',x);
    }
    if(outcome==='resolve')execute(s,a.ops,x||c,e.aim);
  }
  function equip(i,s){
    for(const item of s.field){
      if(!boots(item)||item.equipped!=null||s.usedGear?.includes(item.cid))continue;
      const targets=s.field.filter(x=>x.creature&&!x.tapped&&!x.granted&&!has(x,'shroud|defender')&&
        x.born===g.turn&&!has(x,'haste')&&+x.power>0);
      const target=targets.sort((a,b)=>strength(b)-strength(a))[0];
      if(!target)continue;
      const pay=payment(s,{cid:item.cid,mana:item.name==='Lightning Greaves'?0:1,pips:[]});
      if(!pay)continue;
      (s.usedGear??=[]).push(item.cid);
      pod().queue.unshift({i,id:item.cid,equip:true,uid:target.cid,target:target.name,prev:s.float,paid:pay.ids});
      s.float=pay.left;
      for(const x of s.field)if(pay.ids.includes(x.cid))x.tapped=true;
      refresh(s);log(s.name+' equips '+item.name+' → '+target.name);return true;
    }
  }
  // Forecast with public information only. Use the same block choices as the
  // preview, consuming each blocker once without touching the live battlefield.
  function forecast(army,b){
    const copy={...b},hit=new Set(),line=[];
    let gain=0,loss=0,lethal=false;
    for(const a of army){
      const f=defend(a,copy);
      line.push({a,f});
      if(f.loss)hit.add(a.cid);
      gain+=f.gain;loss+=f.loss-f.heal;copy.life=b.life-loss;
      if(copy.life<=0||damageTo(a,b.k)+f.loss>=21){lethal=true;break}
      if(f.blocks.length)copy.field=copy.field.filter(x=>!f.blocks.includes(x));
    }
    return {line,hit,loss,gain,lethal};
  }
  const strength=a=>(+a.power||0)*(has(a,'double strike')?2:1);
  function incoming(b,me){
    // Assume a normal untap before the rival's next attack.
    const army=b.field.filter(a=>a.creature&&+a.power>0&&!has(a,'defender')&&
      !/can(?:not|['’]t) attack/i.test(a.text));
    if(army.reduce((sum,a)=>sum+strength(a),0)<me.life&&
       !army.some(a=>damageTo(a,me.k)+strength(a)>=21))return {lethal:false,hit:new Set()};
    return forecast(army.sort((x,y)=>strength(y)-strength(x)),{...me,future:true});
  }
  function planAttack(i,s){
    const all=boards(),me=all[i+1],others=all.filter(b=>b.alive&&b!==me);
    const army=s.field.filter(c=>c.creature&&!s.attacked?.includes(c.cid)&&StackCombat.canAttack(c,g.turn));
    if(!army.length)return;
    const forced=army.some(compelled);
    const choices=[];
    function exposed(line,defender,kill){
      const used=new Set(line.filter(({a,f})=>f.dies||!has(a,'vigilance')).map(({a})=>a));
      if(!used.size)return false;
      const after={...me,life:me.life+line.reduce((n,x)=>n+x.f.gain,0),field:me.field.filter(x=>!used.has(x))};
      return others.some(b=>{
        if(b===defender&&kill)return false;
        const dead=b===defender?new Set(line.flatMap(x=>x.f.killed)):null;
        return incoming(dead?{...b,field:b.field.filter(x=>!dead.has(x.cid))}:b,after).lethal;
      });
    }
    for(const b of others){
      const team=army.filter(c=>(+c.power>0||compelled(c))&&allowedDefender(c,b.k,others));
      // Try power and commander-first orders. Replan after each resolved event.
      const ordered=team.slice().sort((a,d)=>strength(d)-strength(a));
      const commands=ordered.slice().sort((a,d)=>Number(!!d.commander)-Number(!!a.commander));
      const possible=team.reduce((sum,x)=>sum+strength(x),0)>=b.life||
        team.some(x=>damageTo(x,b.k)+strength(x)>=21);
      const orders=possible?[commands,ordered,ordered.slice().reverse()]:[];
      const tried=new Set();
      for(const group of orders){
        const order=group.map(x=>x.token&&!x.commander?JSON.stringify([x.name,x.power,x.toughness,x.text,x.keywords]):x.cid).join('|');
        if(tried.has(order))continue;
        tried.add(order);
        const result=forecast(group,b);
        if(result.lethal&&!exposed(result.line,b,true)){
          choices.push({a:group[0],b,score:10000+Math.min(500,b.threat)-result.line.length});
          break;
        }
      }
      // Identical tokens have equivalent tactical choices. Avoid repeating
      // the defence projection for every copy in a large army.
      const seen=new Set();
      for(const a of team){
        if(a.token&&!a.commander){
          const key=JSON.stringify([a.power,a.toughness,a.text,a.keywords,forcedBy(a),a.suspected,a.yield]);
          if(seen.has(key))continue;
          seen.add(key);
        }
        if(forced&&!compelled(a))continue;
        const f=defend(a,b);
        if(!compelled(a)&&(a.yield&&+a.power<2||exposed([{a,f}],b,false)))continue;
        const trade=f.blocks.reduce((v,x)=>v+(f.killed.includes(x.cid)?value(x):0),0);
        const connect=f.loss&&(S.is(s,'Combat')||S.is(s,'Theft'))?16:0;
        const score=connect+(S.is(s,'Voltron')&&a.commander&&f.loss?20:0)+(S.is(s,'Aggro')?8:0)+Math.min(28,b.threat/6)+f.loss*5+f.gain*3+s.pressure*6+
          (a.commander&&f.loss?damageTo(a,b.k):0)+trade-(f.dies?value(a)+30:0);
        if(compelled(a)||score>0&&(f.loss||trade||f.gain))choices.push({a,b,score});
      }
    }
    if(!choices.length)return;
    return choices.sort((x,y)=>y.score-x.score)[0];
  }
  function attack(i,s){
    const choice=planAttack(i,s);
    if(!choice)return;
    const {a:c,b}=choice;
    const aim=nelly(c)?goadTarget(i):null;
    if(aim)provoke(i,'suspect',aim);
    s.attacked.push(c.cid);if(!has(c,'vigilance'))c.tapped=true;
    refresh(s);pod().queue.push({i,id:c.cid,attack:true,defender:b.k,suspect:aim?.label});emit(s,'attack',c);
    log(s.name+' attacks '+(b.k?'P'+(b.k+1):'you')+' with '+c.name);
    return true;
  }
  const phaseNames={start:'Untap',upkeep:'Upkeep',draw:'Draw',main:'First main',begin:'Beginning of combat',
    combat:'Declare attackers',blocks:'Declare blockers',damage:'Combat damage',second:'Second main',end:'End step',cleanup:'Cleanup'};
  function advance(){
    const p=pod();
    while(p.cursor<p.seats.length&&!p.queue.length){
      const i=p.cursor,s=p.seats[i];
      if(!E.live(i)||!rivals(i).length){expireGoad(i);returnLoans(s);p.cursor++;p.phase='start';continue}
      switch(p.phase){
        case 'start':
          expireGoad(i);
          s.skipped=[];s.float=0;s.attacked=[];s.usedGear=[];s.activated=[];s.landPlayed=false;
          for(const c of s.field){c.tapped=false;c.ready=true}
          refresh(s);p.phase='upkeep';break;
        case 'upkeep':timed(s,'upkeep');p.phase='draw';break;
        case 'draw':draw(s);p.phase='main';break;
        case 'main':case 'second':{
          // A landfall engine paid for with existing mana can see today's drop.
          if(s.landPlayed===false&&S.is(s,'Landfall')&&s.hand.some(id=>s.cards[id].land)){
            const engine=s.hand.concat(s.command).map(id=>s.cards[id]).find(x=>x.perm&&!x.land&&!x.ignored&&
              S.tagged(x,'landfall')&&!s.skipped.includes(x.cid)&&payment(s,x));
            if(engine&&!pod().plans.some(x=>x.i===i&&x.turn===g.turn)&&(planAttack(i,s)?.score||0)<10000){
              offer(i,{c:engine,pay:payment(s,engine)});return;
            }
          }
          landDrop(s);
          if(!E.live(i))continue;
          const action=choose(i);
          if(action){offer(i,action);return}
          if(activate(i,s))return;
          if(p.phase==='main'&&equip(i,s))return;
          s.float=0;refresh(s);p.phase=p.phase==='main'?'begin':'end';break;
        }
        case 'begin':p.phase='combat';break;
        case 'combat':
          if(attack(i,s)){p.phase='blocks';return}
          p.phase='second';break;
        // A pending attacker removed via the board has no damage to resolve.
        case 'blocks':case 'damage':p.phase='combat';break;
        case 'end':timed(s,'end step');p.phase='cleanup';break;
        case 'cleanup':cleanup(s);p.cursor++;p.phase='start';break;
        default:throw Error('Unknown CPU phase '+p.phase);
      }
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
    if(outcome!=='skip'&&e.paid){
      const spent=s.field.filter(x=>x.treasure&&e.paid.includes(x.cid));
      s.field=s.field.filter(x=>!spent.includes(x));
      for(const x of spent){emit(s,'sacrifice',x);emit(s,'sacrificeArtifact',x)}
      if(!e.equip&&!e.activate)emit(s,'cast',c);
    }
    if(e.activate)resolveAbility(s,c,e,outcome);
    else if(e.equip){
      const item=s.field.find(x=>x.cid===e.id),target=s.field.find(x=>x.cid===e.uid);
      if(outcome==='skip'){
        s.float=e.prev;
        for(const x of s.field)if(e.paid.includes(x.cid))x.tapped=false;
      }else if(outcome==='resolve'&&item&&target&&!has(target,'shroud')){
        item.equipped=target.cid;
        target.granted=item.name==='Lightning Greaves'?'Haste, shroud':'Haste, hexproof';
        target.keywords=(target.text||'')+' '+target.granted;
      }
    }else if(e.attack){
      p.phase='damage';
      const x=s.field.find(x=>x.cid===e.id);
      if(x&&['damage','auto'].includes(outcome)){
        const f=outcome==='auto'?defend(x,boards()[e.defender]):fight(x,[]);
        combat(e.i,x,e.defender-1,f);
      }else if(x&&outcome==='destroy')E.remove(e.i,e.id);
    }else if(outcome==='skip'){
      s.turnCasts=e.oldCasts;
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
        else if(c.goadMode&&!e.shield?.length)provoke(e.i,c.goadMode,e.aim);
        else if(c.trigger==='rules'){
          if(!e.shield?.length)execute(s,c.rules.ops,c,e.aim);
        }
        else if(role==='wipe')wipe(e.i,c,e);
        else if(role==='revive'||role==='tutor')retrieve(s,c,role,e.aim);
        else if(role==='tokens')simple(s,c.text);
        if(e.aim?.who&&!e.shield?.includes(e.aim.who-1)&&removal.includes(c.trigger)){
          const j=e.aim.who-1,id=e.aim.uid;
          const victim=p.seats[j].field.find(x=>x.cid===id);
          if(victim&&legalTarget(c,victim)){
            E.remove(j,id,/^exile/i.test(c.text)?'exiled':/^return/i.test(c.text)?'hand':'spent');
            if(c.name==='Swords to Plowshares'&&+victim.power>0){g.opponents[j]+=+victim.power;emit(p.seats[j],'gain',victim)}
            if(c.name==="Nature's Claim"){g.opponents[j]+=4;emit(p.seats[j],'gain',victim)}
            const gifts={'Beast Within':'Beast','Generous Gift':'Elephant','Pongify':'Ape','Rapid Hybridization':'Frog Lizard'};
            if(gifts[c.name])token(p.seats[j],'3/3',gifts[c.name]);
          }
        }
        if(c.trigger==='draw'){
          const n=drawCount(c);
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
  return {phaseNames,detach,keepOpening,mine,defend,boards,fight,preview,swing,special,swept,init,analyse,round,finish,resolve,react,refresh,leave,advance,payment,choose};
})();
