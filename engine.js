// The command zone holds the actual card instances. No card rules are inferred.
const Table = (() => {
  const zones = ['board','hand','library','grave','exile','command'];
  function parse(raw) {
    let section = 'deck', list = [], bad = [];
    for (let line of raw.split(/\r?\n/)) {
      line = line.trim();
      const title = line.replace(/^(?:\/\/|#|\[)\s*/, '').replace(/\s*(?:\(\d+\)|\]|:)\s*$/, '').toLowerCase();
      if (/^(commanders?|command zone|deck|main( ?deck|board)?|sideboard|maybeboard|considering|companions?|tokens?|[a-z -]+ ?cards|lands?|creatures?|artifacts?|sorceries|instants?|planeswalkers?|enchantments?|battles)$/.test(title)) {
        section = /^(side|maybe|consider|companion|token)/.test(title)?'skip':title.startsWith('command')?'cmd':'deck';
        continue;
      }
      if (!line || section==='skip' || /^(?:#|\/\/|SB:)/i.test(line)) continue;
      const commander = section==='cmd' || /\*CMDR\*|\[Commander\]|#Commander\b/i.test(line);
      const m = line.replace(/\s+(?:#|\*CMDR\*|\[Commander\]|\*[FE]\*|\/\/\s*#).*$/i,'').match(/^(\d+)x?\s+(.+?)(?:\s+\(([\w-]{2,9})\)(?:\s+([^\s]+))?)?$/i);
      if (!m || +m[1]<1 || +m[1]+list.length>500 || m[2].length>160) {bad.push(line);continue}
      for (let i=0;i<+m[1];i++) list.push({name:m[2].trim(),set:m[3]?.toLowerCase(),number:m[4],commander});
    }
    return {list,bad};
  }
  function shuffle(ids) {
    for(let i=ids.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [ids[i],ids[j]]=[ids[j],ids[i]];
    }
    return ids;
  }
  function game(deck) {
    const g={turn:1,life:40,opening:true,mulls:0,cards:{},seq:0};
    for(const z of zones)g[z]=[];
    deck.list.forEach((entry,i)=>{
      const id=++g.seq;
      g.cards[id]={ref:i};
      g[entry.commander?'command':'library'].push(id);
    });
    g.hand=shuffle(g.library).splice(0,7);
    return g;
  }
  function zone(g,id){return zones.find(k=>g[k].includes(id))}
  function move(g,id,to,tapped=false,at=0){
    const from=zone(g,id), c=g.cards[id];
    if (!from || !zones.includes(to))return;
    g[from].splice(g[from].indexOf(id),1);
    if(from==='board'){
      for(const other of g.board)if(g.cards[other].parent===id)delete g.cards[other].parent;
      for(const k of ['xy','tapped','parent','counters','flip'])delete c[k];
    }
    if(to==='board')c.tapped=tapped;
    if(to==='library')g.library.splice(at,0,id);
    else g[to].push(id);
  }
  function mull(g){
    g.library.push(...g.hand);
    g.hand=shuffle(g.library).splice(0,7);
    g.mulls++;
  }
  function next(g,draw=true){
    g.turn++;
    for(const id of g.board)g.cards[id].tapped=false;
    if(draw&&g.library.length)move(g,g.library[0],'hand');
  }
  function rowFor(c,entry,type=''){
    if(c.token)return c.token.pt ? 0 : 1;
    const faces=type.split(/\s+\/\/\s+/);
    const front=faces[c.flip?1:0] || faces[0];
    const types=front.split(' — ')[0];
    if(/\bCreature\b/i.test(types))return 0;
    if(/\bLand\b/i.test(types))return 2;
    if(!types && /^(Snow-Covered )?(Plains|Island|Swamp|Mountain|Forest|Wastes)$/i.test(entry.name))return 2;
    return 1;
  }

  // Keep the three bands stable as cards enter and leave. Manual drags are
  // stored in fractions of the mat so they survive a change in orientation.
  function layout(items,w,h,size=1,controls=null){
    const rows=[[],[],[]], locked=[], positions=new Map();
    for(const card of items){
      if(card.xy)locked.push(card);
      else rows[card.row].push(card);
    }
    const busiest=Math.max(1,...rows.map(row=>row.length));
    const cardHeight=band=>Math.max(1,Math.min(band-4,232*size,band*.97*size,
      locked.length ? (w-12)/3 : w-6,Math.max(58*size,(w-6)/busiest-4)));
    // Use the open centre of the toolbar. If the creatures no longer fit
    // between its two corners, lay the rows out below the controls instead.
    const gap=controls ? controls.right-controls.left : w;
    const required=cardHeight(h/3)*(1+Math.max(0,rows[0].length-1)*.76)+4;
    const inset=controls && gap<required ? controls.bottom : 0;
    const band=(h-inset)/3;
    const scale=cardHeight(band);
    const bound=(value,limit,pad)=>Math.max(pad,Math.min(limit-pad,value));
    for(const c of locked){
      const x=bound(c.xy[0]*w,w,scale*(c.tapped ? .5 : .358)+1);
      const halfH=scale*(c.tapped ? .358 : .5)+1;
      const halfW=scale*(c.tapped ? .5 : .358)+1;
      const underTools=controls && (x-halfW<controls.left || x+halfW>controls.right);
      const y=Math.max(underTools ? controls.bottom+halfH : 0,bound(c.xy[1]*h,h,halfH));
      positions.set(c.id,[x,y]);
    }
    rows.forEach((row,r)=>{
      if(!row.length)return;
      const y=inset+(r+.5)*band;
      const betweenTools=controls && y-scale/2<controls.bottom;
      const width=betweenTools ? gap : w;
      const centre=betweenTools ? (controls.left+controls.right)/2 : w/2;
      const blocked=locked.map(c=>positions.get(c.id)).filter(p=>Math.abs(p[1]-y)<scale+2);
      const free=(x)=>!blocked.some(p=>Math.abs(p[0]-x)<scale+2);
      // Reserve space for sideways cards, fanning only on crowded rows.
      const step=Math.min(scale+5,(width-scale-4)/Math.max(1,row.length-1));
      const middle=betweenTools ? bound(w/2-controls.left,width,(scale+(row.length-1)*step)/2)+controls.left : centre;
      let xs=row.map((_,i)=>middle+(i-(row.length-1)/2)*step);
      if(blocked.length && !xs.every(free)){
        for(const spacing of [scale+4,scale*.76,scale*.5,scale*.3]){
          const cols=1+Math.floor((width-scale-4)/spacing);
          const slots=Array.from({length:cols},(_,i)=>centre+(i-(cols-1)/2)*spacing).filter(free);
          if(slots.length>=row.length){
            xs=slots.sort((a,b)=>Math.abs(a-centre)-Math.abs(b-centre)).slice(0,row.length).sort((a,b)=>a-b);
            break;
          }
        }
      }
      row.forEach((c,i)=>positions.set(c.id,[xs[i],y]));
    });
    return {positions,scale};
  }
  return {parse,shuffle,game,zone,move,mull,next,zones,rowFor,layout};
})();
if(typeof module!=='undefined')module.exports=Table;
