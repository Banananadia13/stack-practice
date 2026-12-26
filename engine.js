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
    const g={turn:1,life:40,opponents:[40,40,40],opening:true,mulls:0,cards:{},seq:0};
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
      for(const k of ['xy','tapped','parent','counters','flip','effect','goad','goadTurn','provoked','suspected'])delete c[k];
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

  // Reserve a square for each permanent so even tapping a whole row won't
  // cause reflow. Limit the distance to swipe by wrapping after two screens.
  function layout(items,w,h,size=1){
    const rows=[[],[],[]], locked=[], positions=new Map();
    for(const card of items){
      if(card.xy)locked.push(card);
      else rows[card.row].push(card);
    }
    const scale=Math.max(1,Math.min(w-12,baseSize(h)*size));
    const step=scale+Math.min(10,scale*.08), cols=Math.max(2,Math.floor(w*2/step));
    const lines=rows.map(row=>Math.ceil(row.length/cols));
    // Keep the familiar three bands when there's room. On a short screen
    // avoid scrolling through empty space to reach the first land.
    if(h>=step*3)lines.forEach((n,i)=>lines[i]=n||1);
    const band=Math.max(step,h/Math.max(1,lines.reduce((a,b)=>a+b,0)));
    let height=Math.max(h,Math.round(lines.reduce((a,b)=>a+b,0)*band));
    const widest=Math.min(cols,Math.max(...rows.map(row=>row.length)));
    let width=Math.max(w,widest*step);
    const clamp=(v,max)=>Math.max(step/2,Math.min(max-step/2,v));
    // Legacy saves use viewport fractions. New pins measure in card slots,
    // so adding more cards to a row can't move a manually placed card.
    for(const {id,xy} of locked){
      const x=xy[2] ? Math.max(step/2,xy[0]*step) : clamp(xy[0]*w,w);
      const y=xy[2] ? Math.max(step/2,xy[1]*step) : clamp(xy[1]*h,h);
      positions.set(id,[x,y]);
      width=Math.max(width,Math.ceil(x+step/2));
      height=Math.max(height,Math.ceil(y+step/2));
    }
    let line=0;
    rows.forEach((row,r)=>{
      for(let j=0;j<lines[r];j++,line++){
        const chunk=row.slice(j*cols,(j+1)*cols);
        if(!chunk.length)continue;
        const y=(line+.5)*band;
        const blocked=locked.map(c=>positions.get(c.id)).filter(p=>Math.abs(p[1]-y)<scale+3);
        let x=Math.max(0,(w-chunk.length*step)/2)+step/2;
        for(const c of chunk){
          while(blocked.some(p=>Math.abs(p[0]-x)<scale+3))x+=step;
          positions.set(c.id,[x,y]);
          width=Math.max(width,x+step/2);
          x+=step;
        }
      }
    });
    return {positions,scale,width,height,step};
  }
  const baseSize=h=>Math.max(164,Math.min(232,h/3-10));
  function fit(items,w,h,size=1){
    const positions=new Map(),width=w,height=h;
    if(!items.length)return layout(items,w,h,1);
    // A custom arrangement is a single drawing. Fit its occupied bounds and
    // keep the inverse transform for dragging without rewriting saved pins.
    if(items.some(c=>c.xy)){
      const board=layout(items,w,h,size);
      const pts=[...board.positions.values()];
      const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
      const left=Math.min(...xs)-board.step/2,top=Math.min(...ys)-board.step/2;
      const spanX=Math.max(...xs)+board.step/2-left,spanY=Math.max(...ys)+board.step/2-top;
      const k=Math.min(w/spanX,h/spanY,2*baseSize(h)/board.scale);
      const ox=(w-spanX*k)/2-left*k,oy=(h-spanY*k)/2-top*k;
      for(const [id,[x,y]] of board.positions)positions.set(id,[ox+x*k,oy+y*k]);
      return {positions,width,height,step:board.step*k,scale:board.scale*k,ox,oy};
    }
    // Find the largest square slots that keep each type in its own band.
    // Reserve the same space tapped and untapped to avoid shifts mid-turn.
    const rows=[[],[],[]];
    items.forEach(c=>rows[c.row].push(c.id));
    let step=0,cols=1,lines=1;
    for(let n=1;n<=Math.max(...rows.map(r=>r.length));n++){
      const count=rows.reduce((sum,r)=>sum+Math.ceil(r.length/n),0);
      const candidate=Math.min(w/n,h/count);
      if(candidate>step){step=candidate;cols=n;lines=count}
    }
    const scale=Math.min(step*.955,baseSize(h)*2);
    let line=0;
    for(const row of rows){
      for(let i=0;i<row.length;i+=cols){
        const chunk=row.slice(i,i+cols);
        const y=(line++ + .5)*h/lines;
        chunk.forEach((id,j)=>positions.set(id,[w/2+(j-(chunk.length-1)/2)*step,y]));
      }
    }
    return {positions,width,height,scale,step};
  }
  return {fit,baseSize,parse,shuffle,game,zone,move,mull,next,zones,rowFor,layout};
})();
if(typeof module!=='undefined')module.exports=Table;

