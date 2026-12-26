'use strict';
// Compile only complete clauses. The compact instructions contain no live
// objects or code, so the same profile works after an offline restart.
const PracticeRules=(()=>{
  const labels=['Fully automated','Partially automated','Manual resolution','Unsupported','Missing data'];
  const count={a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7};
  const number=x=>count[x.toLowerCase()]||Number(x);
  function clause(line){
    const t=line.trim().replace(/\.$/,'').replace(/^you /i,'');
    let m=t.match(/^(draw|discard|mill) (a|one|two|three|four|five|six|seven|[1-9]) cards?$/i);
    if(m)return {op:m[1].toLowerCase(),n:number(m[2])};
    m=t.match(/^(scry|surveil) ([1-9])$/i);
    if(m)return {op:m[1].toLowerCase(),n:+m[2]};
    m=t.match(/^(gain|lose|each opponent loses) (one|two|three|four|five|six|seven|\d{1,2}) life$/i);
    if(m)return {op:m[1].toLowerCase().startsWith('each')?'drain':m[1].toLowerCase(),n:number(m[2])};
    m=t.match(/^create (a|one|two|three|four|five) (Treasure) tokens?$/i);
    if(m)return {op:'treasure',n:number(m[1])};
    m=t.match(/^create (a|an|one|two|three|four|five) (\d+)\/(\d+) (.+?) creature tokens?(?: with ([^.]+))?$/i);
    if(m)return {op:'token',n:number(m[1]),pt:m[2]+'/'+m[3],name:m[4],keywords:m[5]||''};
    m=t.match(/^put (a|one|two|three) \+1\/\+1 counters? on (each creature you control|target creature you control|target creature|this creature)$/i);
    if(m)return {op:'grow',n:number(m[1]),target:m[2].startsWith('each')?'all':m[2].startsWith('this')?'self':'ally'};
    m=t.match(/^return target (creature |artifact )?card from your graveyard to your hand$/i);
    if(m)return {op:'recover',target:'grave',type:m[1]?.trim().toLowerCase()||''};
    m=t.match(/^search your library for a basic land card, put it onto the battlefield( tapped)?, then shuffle$/i);
    if(m)return {op:'basic',tapped:!!m[1]};
    m=t.match(/^add ((?:\{C\}){1,5})$/i);
    if(m)return {op:'mana',n:m[1].length/3};
  }
  function parse(text,name=''){
    let t=(text||'').trim().replace(/’/g,"'").replace(/\s*\([^()]*\)\s*$/,'').trim();
    if(!t)return;
    if(name&&t.startsWith(name+' deals '))t=t.slice(name.length+1);
    let m=t.match(/^deals (\d{1,2}) damage to (each opponent|any target|target opponent|target player)\.$/i);
    if(m)return [{op:m[2]==='each opponent'?'burnAll':'burn',n:+m[1],target:m[2]==='each opponent'?null:'rival'}];
    if(/^Gain control of target creature until end of turn\. Untap that creature\. It gains haste until end of turn\.$/i.test(t))return [{op:'borrow',target:'enemy'}];
    const ops=t.split(/\.\s+|, then | and (?=you gain |you lose |you draw )/i).map(clause);
    if(ops.every(Boolean)&&ops.filter(x=>x.target&&!['self','all'].includes(x.target)).length<=1)return ops;
  }
  function hook(line,c){
    const comma=line.lastIndexOf(', ');
    if(comma<0)return;
    // Try each comma to allow a printed name or a two-part effect.
    for(let k=line.indexOf(', ');k>=0;k=line.indexOf(', ',k+2)){
      const first=line.slice(0,k).replace(/^Landfall — /,'').replace(/ the battlefield/g,'');
      const ops=parse(line.slice(k+2),c.name);
      if(!ops||ops.some(a=>a.op==='borrow'||a.target==='self'&&!c.creature))continue;
      const self=first.replace(/^(When|Whenever) /,'').match(/^(.+) (enters|dies|attacks|deals combat damage to a player)$/i);
      if(self&&[c.name,c.name.split(',')[0],'this creature','this artifact','this enchantment','this land','this permanent'].includes(self[1])){
        return {on:({enters:'enter',dies:'dies',attacks:'attack','deals combat damage to a player':'hit'})[self[2]],self:true,ops};
      }
      const time=first.match(/^At the beginning of your (upkeep|end step)$/i);
      if(time)return {on:time[1],ops};
      const permanent=first.match(/^Whenever (a|an|another) (nontoken |token )?(creature|artifact|land|enchantment|permanent)( you control)? (enters under your control|dies)$/i);
      if(permanent&&(permanent[5]!=='dies'||permanent[4]))return {on:permanent[5]==='dies'?'dies':'enter',type:permanent[3],other:permanent[1]==='another',only:permanent[2]?.trim(),ops};
      const spell=first.match(/^Whenever you cast (?:a|an) (?:(artifact|creature|noncreature|enchantment|instant or sorcery) )?spell$/i);
      if(spell)return {on:'cast',type:spell[1],ops};
      const event={'Whenever you draw a card':'draw','Whenever you discard a card':'discard','Whenever you gain life':'gain','Whenever you sacrifice a permanent':'sacrifice','Whenever you sacrifice an artifact':'sacrificeArtifact','Whenever a creature you control deals combat damage to a player':'hit'};
      if(Object.hasOwn(event,first))return {on:event[first],ops};
    }
  }
  function activation(line,c){
    const pos=line.indexOf(': ');
    if(pos<0)return;
    const ops=parse(line.slice(pos+2),c.name);
    if(!ops||ops.some(a=>a.op==='mana'||a.op==='borrow'))return;
    let tap=false,sac=false,mana=0,life=0;
    const pips=[];
    for(const cost of line.slice(0,pos).split(', ')){
      if(cost==='{T}')tap=true;
      else if(cost.startsWith('Sacrifice ')&&[c.name,'this artifact','this creature','this land','this enchantment','this permanent'].includes(cost.slice(10)))sac=true;
      else if(/^Pay [1-9] life$/.test(cost))life=+cost[4];
      else if(/^(?:\{(?:\d+|[WUBRGC])\})+$/.test(cost)){
        for(const m of cost.matchAll(/\{([^}]+)\}/g)){
          if(/^\d+$/.test(m[1]))mana+=Number(m[1]);
          else{mana++;pips.push(m[1])}
        }
      }else return;
    }
    if(!tap&&!sac||sac&&ops.some(a=>a.target==='self'))return;
    return {tap,sac,mana,life,pips,ops,line};
  }
  function continuous(line){
    let m=line.match(/^(Other )?(artifact |token )?creatures you control get \+(\d+)\/\+(\d+)(?: and have (trample|haste|flying|vigilance|lifelink|indestructible|menace|hexproof))?\.$/i);
    if(m)return {kind:'boost',other:!!m[1],type:m[2]?.trim().toLowerCase(),power:+m[3],toughness:+m[4],word:m[5],line};
    m=line.match(/^(Other )?(artifact |token )?creatures you control have (trample|haste|flying|vigilance|lifelink|indestructible|menace|hexproof|deathtouch|double strike|first strike|reach)\.$/i);
    if(m)return {kind:'boost',other:!!m[1],type:m[2]?.trim().toLowerCase(),power:0,toughness:0,word:m[3],line};
    m=line.match(/^(?:(Artifact|Creature|Enchantment|Instant and sorcery|Noncreature|Colorless) )?spells you cast cost \{(\d+)\} less to cast\.$/i);
    if(m)return {kind:'reduce',type:m[1]?.toLowerCase(),n:+m[2],line};
    if(/^You have no maximum hand size\.$/i.test(line))return {kind:'unlimited',line};
    if(/^Each player can['’]t cast more than one (noncreature )?spell each turn\.$/i.test(line))return {kind:'limit',noncreature:/noncreature/.test(line),line};
  }
  function discount(c,field){
    if(!c.type)return 0; // An activation is not a spell.
    let n=0;
    for(const x of field)for(const a of x.rules?.static||[]){
      if(a.kind!=='reduce')continue;
      const matches={'noncreature':!c.creature,'colorless':c.colourless,'instant and sorcery':/Instant|Sorcery/.test(c.type)};
      if(!a.type||(Object.hasOwn(matches,a.type)?matches[a.type]:c.type.toLowerCase().includes(a.type)))n+=a.n;
    }
    return n;
  }
  function strip(x){
    if(!x.bonus)return;
    x.power-=x.bonus.power;x.toughness-=x.bonus.toughness;delete x.bonus;
    x.keywords=x.baseWords??x.text;
  }
  // Remove only the previous continuous contribution. Explicit stat edits and
  // counters stay intact as sources enter, leave, or change controllers.
  function update(field){
    const boosts=[];
    for(const src of field)for(const a of src.rules?.static||[])if(a.kind==='boost')boosts.push({src,a});
    for(const x of field){
      if(!x.creature)continue;
      strip(x);
      const words=[x.baseWords??x.text,x.granted,x.borrowed?'Haste':''];
      let power=0,toughness=0;
      for(const {src,a} of boosts){
        if(src===x&&a.other||a.type==='artifact'&&!/Artifact/.test(x.type)||a.type==='token'&&!x.token)continue;
        power+=a.power;toughness+=a.toughness;if(a.word)words.push(a.word);
      }
      if(power||toughness){
        x.bonus={power,toughness};x.power=(+x.power||0)+power;x.toughness=(+x.toughness||0)+toughness;
      }
      x.keywords=words.filter(Boolean).join(', ');
    }
  }
  function compile(c,r){
    const lines=(r.text||'').split('\n').map(x=>x.trim()).filter(Boolean);
    const profile={ops:[],hooks:[],actions:[],static:[],manual:[]};
    if(!c.perm){
      // Optional graveyard casting is outside the primary spell. Keep
      // that line visible as manual while executing the front effect once.
      const extra=lines.filter(line=>/^Flashback\b/i.test(line));
      const ops=parse(extra.length?lines.filter(line=>!extra.includes(line)).join(' '):r.text,c.name);
      if(ops)profile.manual.push(...extra);
      if(ops&&!ops.some(x=>x.target==='self'))profile.ops=ops;
      else profile.manual=lines;
    }else for(const line of lines){
      if(/^(?:flying|vigilance|reach|lifelink|haste|trample|menace|deathtouch|defender|indestructible|double strike|first strike|hexproof|shroud)(?:, (?:flying|vigilance|reach|lifelink|haste|trample|menace|deathtouch|defender|indestructible|double strike|first strike|hexproof|shroud))*$/i.test(line))continue;
      if(c.yield&&/^\{T\}: Add (?:\{[WUBRGC]\})+\.$/.test(line))continue;
      const modifier=continuous(line);
      if(modifier){profile.static.push(modifier);continue}
      const action=activation(line,c);
      if(action){profile.actions.push(action);continue}
      const event=hook(line,c);
      if(event){profile.hooks.push(event);continue}
      profile.manual.push(line);
    }
    return profile;
  }
  function status(c){
    if(c.partial)return labels[4];
    if(c.ignored)return labels[3];
    const p=c.rules;
    if(!p)return labels[2];
    if(c.trigger==='skip')return labels[3];
    if(c.goadMode)return labels[1];
    if(c.overridden||p.complex||p.static.some(x=>x.kind==='limit')||p.ops.some(x=>x.op==='burn'&&/any target/i.test(c.text)))return labels[1];
    if(!p.manual.length&&(c.perm||p.ops.length)&&!p.ops.some(x=>x.op==='borrow'))return labels[0];
    if(['Lightning Greaves','Swiftfoot Boots','Elemental Bond',"Garruk's Uprising",'Tribute to the World Tree','Bojuka Bog'].includes(c.name))return labels[1];
    if(p.ops.length||p.actions.length||p.hooks.length||p.static.length||c.creature||c.yield||
      ['wipe','tokens','revive','tutor','ramp','draw','spell','noncreature','eis','answer','engine','artifact','permanent','creature'].includes(c.trigger))return labels[1];
    return labels[2];
  }
  return {parse,compile,status,labels,strip,update,discount};
})();
