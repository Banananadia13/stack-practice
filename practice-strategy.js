'use strict';
// Public deck construction signals only. No game state, draw order or deck titles.
const PracticeStrategy=(()=>{
  const plans={
    Reanimator:'Put a valuable creature in the graveyard and return it cheaply.',
    Goad:'Send dangerous attackers at rivals. Keep removal for threats that cannot be diverted.',
    Ramp:'Develop mana early, then spend it on expensive threats.',
    Artifacts:'Build a board of low-cost artifacts before deploying payoffs.',
    Counters:'Pair creatures that gain counters with ways to add or multiply them.',
    Aristocrats:'Pair expendable creatures with sacrifice outlets and death triggers.',
    Tokens:'Build a wide board before playing team-wide boosts.',
    Aggro:'Develop early attackers and prioritise haste and attack triggers.',
    Combat:'Use evasive attackers to connect and trigger combat damage abilities.',
    Voltron:'Prioritise the commander, equipment, evasion and protection.',
    Control:'Preserve coloured mana and answers for dangerous plays.',
    Combo:'Prioritise card selection, tutors and protection for key pieces.',
    Spellslinger:'Develop spell payoffs before casting cheap instants and sorceries.',
    Landfall:'Play landfall engines before land drops and extra land searches.',
    Blink:'Pair repeatable entry effects with blink or return effects.',
    Theft:'Prioritise evasion and opportunities to use opponents’ cards.',
    Stax:'Establish restrictions early and preserve mana to operate under them.',
    Burn:'Use repeated damage and life loss to pressure the table.',
    Midrange:'Develop efficient threats and hold answers for the strongest opposing board.'
  };
  // Commander hints let a partial offline deck retain a starting plan. The
  // list can outweigh these hints, and partner commanders contribute together.
  const hints=new Map([
    ['Omnath, Locus of the Void',['Ramp','Artifacts']],
    ["Mm'menon, Uthros Exile",['Artifacts','Counters']],
    ['The Muckslinger Gang',['Counters','Aristocrats']],
    ['Terra, Herald of Hope',['Reanimator','Combat']],
    ['Ms. Marvel, Kamala Khan',['Voltron','Combo']],
    ['Nelly Borca, Impulsive Accuser',['Goad','Control']],
    ['Felix Five-Boots',['Combat','Aggro']],
    ['Ingris Stingerquill',['Aggro','Tokens']],
    ['Raffine, Scheming Seer',['Combat','Reanimator']],
    ['Gonti, Canny Acquisitor',['Theft','Combat']],
    ['Tymna the Weaver',['Combat','Control']],
    ["Kraum, Ludevic's Opus",['Control','Combat']]
  ]);
  const markers={
    revive:/return .*creature cards? from .*graveyard.*battlefield|put .*creature card from .*graveyard onto|^(reanimate|animate dead|dance of the dead|living death|karmic guide|priest of fell rites|necromancy)$/i,
    setup:/discard (?:a|two|three|your)|mill (?:a|two|three|four|five|\d)|connive|^(faithless looting|careful study|entomb|buried alive|bitter reunion|ripples of undeath)$/i,
    goad:/\bgoad(?:ed)?\b|suspect target|attacks? each combat if able|^(disrupt decorum|bloodthirsty blade|bothersome quasit|hot pursuit|spectacular showdown)$/i,
    artifact:/artifacts? (?:you control|spell|enters|card|leaves)|another artifact|sacrifice an artifact|^(mystic forge|foundry inspector|scrap trawler|kappa cannoneer|academy manufactor|worldwalker helm)$/i,
    counters:/\+1\/\+1 counters?|proliferate|modular |^(the ozolith|walking ballista|hangarback walker|arcbound ravager|marketback walker|tribute to the world tree)$/i,
    sacrifice:/sacrifice (?:another |an? )(?:creature|artifact|permanent)|^(ashnod's altar|greater good|warren soultrader|krark-clan ironworks)$/i,
    death:/whenever .*dies|when .*dies|whenever you sacrifice|^(blood artist|zulaport cutthroat|murderous redcap)$/i,
    tokens:/creat(?:e|es) .*creature tokens?|populate|^(krenko, mob boss|dragon fodder|adeline, resplendent cathar)$/i,
    wide:/creatures you control (?:get|have|gain)|for each creature you control|^(beastmaster ascension|overrun)$/i,
    attack:/whenever .*attacks?\b|additional combat|battle cry|^(aggravated assault|aurelia, the warleader)$/i,
    hit:/combat damage to (?:a|an|one or more)|connive|^(bident of thassa|combat research|reconnaissance mission|coastal piracy)$/i,
    evade:/\bflying\b|can['’]t be blocked|\bmenace\b|^(changeling outcast|slither blade|invisible stalker)$/i,
    gear:/equip \{|equipped creature|enchanted creature|commander you control|^(blackblade reforged|commander's plate|lightning greaves|swiftfoot boots)$/i,
    combo:/^(ad nauseam|underworld breach|brain freeze|demonic consultation|tainted pact|thassa's oracle|jace, wielder of mysteries|dream halls|omniscience|laboratory maniac|food chain|isochron scepter)$/i,
    spells:/whenever you cast .*?(?:instant|sorcery|noncreature)|copy target .*spell|\bstorm\b|\bmagecraft\b/i,
    landfall:/landfall|whenever a land enters|additional land on each/i,
    blink:/exile .*you control.*return .*battlefield|^(ephemerate|ghostly flicker|cloudshift)$/i,
    entry:/when .*enters(?: the battlefield)?,/i,
    theft:/gain control of target|cast spells? .*don['’]t own|cards? .*opponent.*exile|^(act of treason|breach the multiverse|mob rule)$/i,
    stax:/each player can['’]t|opponents can['’]t|spells .*opponents cast cost|^(rule of law|deafening silence|aven mindcensor|drannith magistrate)$/i,
    burn:/each opponent loses|damage to each opponent|^(impact tremors|warstorm surge|terror of the peaks|purphoros, god of the forge)$/i
  };
  function tags(c){
    const out=new Set(),name=c.name.split(/ \/\/? /)[0].replace(/’/g,"'"),t=c.text||'';
    for(const [key,re] of Object.entries(markers))if(re.test(name)||re.test(t))out.add(key);
    if(c.goadMode||name==='Nelly Borca, Impulsive Accuser')out.add('goad');
    if(c.trigger==='revive')out.add('revive');
    if(c.yield&&!c.land||c.trigger==='ramp'||/^(mana vault|grim monolith|mox opal|lotus petal|arcane signet|fellwar stone|metalworker|mana crypt|birds of paradise|chrome mox)$/i.test(name))out.add('ramp');
    if(c.trigger==='tutor'||/tutor$|^spellseeker$/i.test(name))out.add('tutor');
    if(['spell','noncreature','eis','creature','engine','permanent','artifact','wipe','answer'].includes(c.trigger))out.add('answer');
    if(c.trigger==='answer'||/hexproof|indestructible|^(swiftfoot boots|lightning greaves)$/i.test(t||name))out.add('protect');
    if(/Artifact/.test(c.type)&&!c.land)out.add('metal');
    if(/Equipment|Aura/.test(c.type))out.add('gear');
    if(c.creature&&c.mana<=2)out.add('early');
    if(!c.land&&c.mana>=6)out.add('big');
    if(c.trigger==='draw'||c.roles?.includes('Draw'))out.add('draw');
    if(/Instant|Sorcery/.test(c.type)&&c.mana<=2)out.add('cheapSpell');
    return [...out];
  }
  const weights={
    Reanimator:{revive:5,setup:1.6,big:.35},Goad:{goad:6},Ramp:{ramp:1.3,big:1.7},
    Artifacts:{metal:.6,artifact:3},Counters:{counters:4},Aristocrats:{sacrifice:3,death:3},
    Tokens:{tokens:3,wide:2},Aggro:{early:.7,attack:3,wide:1},Combat:{hit:4,evade:.8},
    Voltron:{gear:2.6,protect:.5},Control:{answer:1.4,draw:.35},Combo:{combo:6,tutor:1.6},
    Spellslinger:{spells:4,cheapSpell:.4},Landfall:{landfall:6},Blink:{blink:5,entry:.4},
    Theft:{theft:5},Stax:{stax:5},Burn:{burn:4}
  };
  function infer(cards){
    const score={},evidence={},commanders=[],curve=[0,0,0],usable=cards.filter(c=>!c.ignored);
    let known=0;
    for(const c of usable){
      const traits=c.traits||tags(c),name=c.name.replace(/’/g,"'");
      if(c.commander)commanders.push(name);
      if(!c.partial){known++;if(!c.land)curve[c.mana<=2?0:c.mana<=5?1:2]++}
      for(const [plan,dict] of Object.entries(weights)){
        const prior=c.commander?hints.get(name)?.indexOf(plan)??-1:-1;
        const signal=traits.reduce((v,k)=>v+(dict[k]||0),0);
        if(!signal&&prior<0)continue;
        const pts=(prior===0?27:prior===1?12:0)+signal*(c.commander?4:1);
        score[plan]=(score[plan]||0)+pts;
        (evidence[plan]??=[]).push({name,pts});
      }
    }
    const total=curve.reduce((a,b)=>a+b,0);
    if(total>=10){
      if(curve[2]/total>=.17&&score.Ramp)score.Ramp+=8;
      if(curve[0]/total>=.55&&score.Aggro)score.Aggro+=4;
    }
    const ranked=Object.keys(score).sort((a,b)=>score[b]-score[a]);
    const selected=ranked.filter((p,i)=>score[p]>=(i?Math.max(5,score[ranked[0]]*.28):6)).slice(0,2);
    if(!selected.length)selected.push('Midrange');
    return {known,total:usable.length,curve,commanders,plans:selected.map(name=>({name,goal:plans[name],
      examples:[...new Set((evidence[name]||[]).sort((a,b)=>b.pts-a.pts).map(x=>x.name))].slice(0,4)}))};
  }
  const is=(s,name)=>!!s.identity&&s.strategy.includes(name);
  const tagged=(c,key)=>c?.traits?.includes(key);
  function affinity(s,c){
    if(!s.identity)return 0;
    return s.strategy.reduce((v,name,i)=>v+Math.min(18,(c.traits||[]).reduce((n,k)=>n+(weights[name]?.[k]||0)*5,0))*(i ? 0.6 : 1),0);
  }
  function bonus(s,c,players){
    if(!s.identity)return 0;
    let n=affinity(s,c);
    const has=k=>tagged(c,k);
    const bodies=s.field.filter(x=>x.creature).length;
    if(is(s,'Reanimator')){
      const ready=s.spent.some(id=>s.cards[id].creature&&s.cards[id].mana>=4);
      if(has('setup')&&!ready)n+=s.hand.some(id=>tagged(s.cards[id],'big')&&s.cards[id].creature)?48:18;
      if(has('revive')&&ready)n+=35;
    }
    if(is(s,'Ramp')){
      const gap=Math.max(0,...s.hand.concat(s.command).map(id=>s.cards[id].mana))-s.mana;
      if(has('ramp'))n+=gap>0||s.mana<5?35:-16;
      if(has('big'))n+=24;
    }
    if(is(s,'Goad')&&has('goad'))n+=players>1?30:-20;
    if(is(s,'Artifacts')&&has('metal'))n+=s.field.some(x=>tagged(x,'artifact'))?12:4;
    if(is(s,'Counters')&&has('counters')&&bodies)n+=14;
    if(is(s,'Aristocrats')&&((has('sacrifice')&&bodies>1)||(has('death')&&s.field.some(x=>tagged(x,'sacrifice')))))n+=18;
    if(is(s,'Tokens')||is(s,'Aggro')){
      if(has('wide'))n+=bodies>=3?25:-14;
      if(has('tokens')||has('early'))n+=12;
    }
    if(is(s,'Combat')||is(s,'Theft')){
      if(has('evade'))n+=18;
      if(has('hit')&&bodies)n+=18;
    }
    if(is(s,'Voltron')&&(c.commander||has('gear')||has('protect')))n+=16;
    if(is(s,'Combo')&&(has('draw')||has('tutor')))n+=18;
    if(is(s,'Blink')&&has('entry'))n+=12;
    if(is(s,'Landfall')&&has('ramp'))n+=15;
    if(is(s,'Spellslinger')&&has('spells'))n+=15;
    return n;
  }
  return {infer,tags,tagged,is,affinity,bonus};
})();
