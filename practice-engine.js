'use strict';
const PracticeEngine=(()=>{
  const {named,beasts,smallCreatures,triggers}=PracticeCards;
  const key=n=>n.split(/\s+\/{1,2}\s+/)[0].replace(/’/g,"'").toLowerCase();
  const categories={skip:'Ignore',body:'Creature',effect:'Ongoing effect',wipe:'Board wipe',...triggers,auto:'Other encounter'};
  const body=({name,power,toughness,mv,keywords,blockerOnly})=>({name,power,toughness,mana:mv,text:keywords,blockerOnly:!!blockerOnly,trigger:'body',min:blockerOnly?1:5,kind:'Creature'});
  const generic=[...named,...[...beasts,...smallCreatures].map(body)];
  const catalog=new Map(generic.map(x=>[key(x.name),x]));
  // Starter examples work even before a first card lookup.
  for(const [name,mana,power,toughness,text] of [
    ['Glaring Fleshraker',3,2,2],['Foundry Inspector',3,3,2],['Myr Retriever',2,1,1],
    ['Ulamog, the Ceaseless Hunger',10,10,10,'Indestructible'],['Kozilek, the Great Distortion',10,12,12,'Menace'],
    ['Kappa Cannoneer',6,4,4,'Improvise, ward 4'],['Iron Man, Titan of Innovation',5,4,4,'Flying, haste'],['Faerie Artisans',4,2,2,'Flying'],
    ['Devoted Druid',2,0,2],['Bloom Tender',2,1,1],['Terror of the Peaks',5,5,4,'Flying'],['Vaultborn Tyrant',7,6,6,'Trample'],
    ['Aurelia, the Warleader',6,3,4,'Flying, vigilance, haste'],['Twinflame Tyrant',5,3,5,'Flying'],['Selfless Spirit',2,2,1,'Flying'],['Karmic Guide',5,2,2,'Flying, protection from black']
  ])catalog.set(key(name),body({name,power,toughness,mv:mana,keywords:text||'Resolve abilities manually.',blockerOnly:power<3}));
  for(const [name,mana,trigger,text] of [
    ['All Is Dust',7,'wipe','Each player sacrifices all coloured permanents they control.'],
    ['Scour from Existence',7,'permanent','Exile target permanent.'],
    ['Wave Goodbye',4,'wipe','Return creatures without +1/+1 counters to their owners’ hands.'],
    ['Ripples of Potential',2,'answer','Proliferate. Permanents that gained counters this way may phase out.'],
    ['Three Steps Ahead',3,'spell','Counter target spell.'],
    ["Chandra's Ignition",5,'wipe','A creature the opponent controls deals its power to each other creature and each opponent.'],
    ['Ruinous Ultimatum',7,'wipe','Destroy all nonland permanents the opponent’s opponents control.'],
    ['Flawless Maneuver',3,'answer','Creatures the opponent controls gain indestructible until end of turn.'],
    ['Living Death',5,'wipe','Exchange battlefield creatures with graveyard creatures in the printed order.']
  ])catalog.set(key(name),{name,mana,trigger,text,kind:categories[trigger]});
  function classify(c,r={},override={}){
    const type=(r.type||'').split(' // ')[0],text=r.text||'',known=catalog.get(key(c.name));
    let trigger='skip';
    if(/Creature/.test(type))trigger='body';
    else if(/counter target noncreature spell/i.test(text))trigger='noncreature';
    else if(/counter target spell\b/i.test(text))trigger='spell';
    else if(/(?:destroy|exile|return) all (?:nonland |other |nonartifact )?(creatures|permanents|artifacts|enchantments)/i.test(text))trigger='wipe';
    else if(/(?:destroy|exile|return) target (?:nonblack |nonartifact |attacking |tapped )?creature\b/i.test(text))trigger='creature';
    else if(/(?:destroy|exile) target (artifact|enchantment)/i.test(text))trigger='engine';
    else if(/(?:destroy|exile|return) target (?:nonland )?permanent/i.test(text))trigger='permanent';
    else if(/exile (?:all |target ).*graveyard/i.test(text))trigger='recursion';
    else if(/(?:control gain|control have) (?:hexproof|indestructible)/i.test(text))trigger='answer';
    else if(/Enchantment|Artifact/.test(type)&&/opponents? (?:can.t|casts?|draws?|controls?|loses?|pays?|would)|each player/i.test(text))trigger='effect';
    const mana=r.mv??known?.mana??(trigger==='wipe'?6:3);
    const item={trigger,mana,power:r.power,toughness:r.toughness,blockerOnly:Number(r.power||0)<4,...known,name:c.name,text:text||known?.text||'',type,ref:K(c),commander:!!c.commander,...override};
    if(override.trigger&&override.trigger!==known?.trigger){delete item.wipe;delete item.persistent;delete item.free;delete item.cost;delete item.min;delete item.kind}
    if(item.trigger==='body'&&override.power!==undefined)item.blockerOnly=Number(item.power)<4;
    item.kind??=categories[item.trigger];
    return item;
  }
  function seat(cfg,pool,style){
    const cards=pool.map((c,i)=>({...c,cid:i}));
    const cmd=cards.filter(c=>c.commander).map(c=>c.cid);
    const lib=Table.shuffle(cards.filter(c=>!c.commander).map(c=>c.cid));
    const hand=style==='draw'&&!cfg.generic?lib.splice(0,7):lib.splice(0);
    return {...cfg,cards,lib,hand:hand.concat(cmd),field:[],spent:[],mana:1,damage:0};
  }
  function live(i){return g.opponents[i]>0&&g.practice.seats[i].damage<21}
  function cost(c){return c.free?0:c.cost??c.mana}
  function allowed(s,c){
    if(c.trigger==='skip'||cost(c)>s.mana)return false;
    if(s.generic&&s.bracket<(c.bracket||2))return false;
    return g.turn>=Math.max(1,(c.min??(c.trigger==='wipe'?6:2))-(s.bracket-2));
  }
  function valid(c,trigger){
    if(c.trigger===trigger)return true;
    if(trigger==='auto')return ['body','effect','wipe'].includes(c.trigger);
    if(trigger==='eis')return ['spell','noncreature'].includes(c.trigger);
    if(trigger==='win'||trigger==='noncreature')return c.trigger==='spell';
    return false;
  }
  function log(text){
    const p=g.practice;p.log.unshift('T'+g.turn+' · '+text);p.log.length=Math.min(p.log.length,50);
  }
  function offer(i,c,target=''){
    const p=g.practice,s=p.seats[i];
    s.hand.splice(s.hand.indexOf(c.cid),1);s.mana=Math.max(0,s.mana-cost(c));
    p.queue.push({i,id:c.cid,target});
    log(s.name+' · '+c.name+(target?' → '+target:''));
  }
  function react(trigger,target='',force=false){
    if(g.practice.cfg?.cpu)return PracticeCPU.react(trigger,target,force);
    const p=g.practice;
    if(p.passing||p.queue.length)return;
    for(const i of Table.shuffle(p.seats.map((_,i)=>i))){
      const s=p.seats[i];
      if(!live(i)||!force&&(s.responded===g.turn||Math.random()>s.pressure*.14+(s.bracket-2)*.055))continue;
      const c=Table.shuffle(s.hand.map(n=>s.cards[n]).filter(x=>allowed(s,x)&&valid(x,trigger)))[0];
      if(c){offer(i,c,target);s.responded=g.turn;return true}
    }
  }
  function round(){
    if(g.practice.cfg?.cpu)return PracticeCPU.round();
    const p=g.practice;p.passing=true;
    const players=[g.life,...g.opponents.map((n,i)=>live(i)?n:0)].map(life=>({life,poison:0}));
    p.seats.forEach((s,i)=>{
      if(!live(i))return;
      const op=i+1;
      for(const c of s.field)c.tapped=false;
      for(const hit of StackCombat.plan({turn:g.turn,players},s.field.filter(c=>c.creature),op)){
        if(hit.taps)s.field.find(c=>c.cid===hit.cid).tapped=true;
        p.queue.push({i,id:hit.cid,attack:true,defender:hit.defender});
      }
      const scheduled=p.plans.filter(x=>x.turn===g.turn&&x.i===i);
      for(const plan of scheduled){
        const c=s.cards[plan.id];
        if(s.hand.includes(plan.id)&&allowed(s,c))offer(i,c);
        else log(s.name+' · scheduled '+c.name+' unavailable');
      }
      if(scheduled.length||Math.random()>s.pressure*.21+.09+(s.bracket-2)*.055)return;
      const targets={creature:[],engine:[],artifact:[],permanent:[]};
      for(const id of g.board){
        const type=info(id).type||'',name=entry(id).name;
        targets.permanent.push(name);
        if(/Creature/.test(type)||entry(id).pt)targets.creature.push(name);
        if(/Artifact|Enchantment/.test(type))targets.engine.push(name);
        if(/Artifact/.test(type))targets.artifact.push(name);
      }
      const choices=s.hand.map(n=>s.cards[n]).filter(c=>allowed(s,c)&&(valid(c,'auto')||targets[c.trigger]?.length));
      const c=Table.shuffle(choices)[0];
      if(c)offer(i,c,targets[c.trigger]?.[0]);
    });
  }
  function finish(){
    if(g.practice.cfg?.cpu)return PracticeCPU.finish();
    const p=g.practice;p.passing=false;
    Table.next(g,autoDraw);
    for(const s of p.seats){
      s.mana=g.turn+Math.floor((s.bracket-2)*g.turn/7);
      if(s.lib.length)s.hand.push(s.lib.shift());
      for(const c of s.field)c.goaded=false;
    }
    log('Your turn');
  }
  function resolve(outcome){
    if(g.practice.cfg?.cpu)return PracticeCPU.resolve(outcome);
    const p=g.practice,e=p.queue.shift(),s=p.seats[e.i],c=s.cards[e.id];
    if(e.attack){
      const attacker=s.field.find(x=>x.cid===e.id);
      if(attacker&&outcome==='damage'){
        const n=Math.max(0,Number(attacker.power)||0);
        if(!e.defender)g.life-=n;else g.opponents[e.defender-1]-=n;
      }
      if(outcome==='destroy')remove(e.i,e.id);
    }else if(outcome==='skip'){
      s.hand.push(e.id);s.mana+=cost(c);
    }else if(outcome==='resolve'&&(c.trigger==='body'||c.persistent||c.trigger==='effect')){
      const creature=c.trigger==='body'||/Creature/.test(c.type||'');
      s.field.push({...c,creature,op:e.i+1,born:g.turn,keywords:c.text,abilityText:c.text});
    }else s.spent.push(e.id);
    log(c.name+' · '+outcome);
  }
  function remove(i,id,zone="spent"){
    const s=g.practice.seats[i];if(!s.field.some(x=>x.cid===id))return;
    if(s.cpu)PracticeCPU.detach(s,id);
    s.field=s.field.filter(c=>c.cid!==id);
    if(s.cpu)PracticeCPU.leave(s,id,zone,true);else s.spent.push(id);
    g.practice.queue=g.practice.queue.filter(e=>!e.attack||e.i!==i||e.id!==id);
  }
  function library(i){
    const s=g.practice.seats[i];
    return s.generic||g.practice.cfg?.style==='train'?s.hand.filter(n=>!s.cards[n].commander):s.lib.slice();
  }
  function steal(i,zone,id,ref){
    const p=g.practice,s=p.seats[i],c=s.cards[id];
    if(!c)return;
    const field=s.field.find(x=>x.cid===id);
    if(zone==='field'){
      if(!field||field.borrowed)return;
      if(s.cpu){PracticeCPU.detach(s,id);PracticeRules.strip(field)}
      s.field=s.field.filter(x=>x!==field);
      p.queue=p.queue.filter(e=>!(e.attack&&e.i===i&&e.id===id));
    }else{
      const src=zone==='grave'?s.spent:zone==='library'&&library(i).includes(id)?(s.lib.includes(id)?s.lib:s.hand):null;
      if(!src||!src.includes(id))return;
      src.splice(src.indexOf(id),1);
    }
    const original=field||c,uid=++g.seq;
    const pt=original.power!=null&&original.toughness!=null?original.power+'/'+original.toughness:'';
    g.cards[uid]={foreign:{name:c.name,pt,power:original.power,toughness:original.toughness,key:c.ref||ref,type:c.type||(original.creature||c.trigger==='body'?'Creature':''),text:c.text||''},
      owner:{i,id,field},tapped:!!field?.tapped};
    g.board.push(uid);
    if(s.cpu)PracticeCPU.refresh(s);
    log('Stole '+c.name+' from '+s.name+' · '+zone);
    return uid;
  }
  function giveBack(uid,to){
    const item=g.cards[uid],{i,id,field}=item.owner,s=g.practice.seats[i],c=s.cards[id];
    if(to==='field'){
      s.field.push({...field||c,creature:field?.creature??(c.trigger==='body'||/Creature/.test(c.type||'')),op:i+1,born:g.turn,
        keywords:c.text,abilityText:c.text,tapped:!!item.tapped,goaded:false,ready:false});
      if(s.cpu&&s.field.at(-1).creature){
        const delta=(item.counters?.['+1/+1']||0)-(item.counters?.['−1/−1']||0);
        if(delta)for(const stat of ['power','toughness'])s.field.at(-1)[stat]=(+s.field.at(-1)[stat]||0)+delta;
      }
    }else if(s.cpu&&c.token){
      // A token ceases to exist when it leaves the battlefield.
    }else if(s.cpu&&c.commander&&['grave','exile'].includes(to))s.command.push(id);
    else if(to==='grave')s.spent.push(id);
    else if(to==='exile')(s.exiled??=[]).push(id);
    else if(to==='hand')s.hand.push(id);
    else{
      const pile=s.generic||g.practice.cfg.style==='train'?s.hand:s.lib;
      if(to==='bottom')pile.push(id);else pile.unshift(id);
    }
    if(s.cpu)PracticeCPU.refresh(s);
    Table.move(g,uid,'exile');g.exile.pop();delete g.cards[uid];
    log(c.name+' → '+s.name+' · '+to);
  }
  return {library,steal,giveBack,seat,live,react,round,finish,resolve,remove,classify,categories,triggers,generic,log};
})();
