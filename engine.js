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
  return {parse,shuffle,game,zone,move,mull,next,zones};
})();
if(typeof module!=='undefined')module.exports=Table;
