'use strict';
// Match exact quantities and commander restrictions, including double-faced cards.
const key=name=>name.split(/\s+\/{1,2}\s+/)[0].normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
async function scan(stream,list,progress){
  const cards=new Map(),lines=[],ids=new Set();
  for(const card of list){
    const k=key(card.name);
    if(!k)continue;
    const copy=cards.get(k)||{total:0,cmd:0};
    copy.total++;if(card.commander)copy.cmd++;
    cards.set(k,copy);
  }
  let tail='',seen=0,count=0,header=false;
  const reader=stream.pipeThrough(new TextDecoderStream()).getReader();
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    const batch=(tail+value).split('\n');tail=batch.pop();
    for(const line of batch){
      const row=JSON.parse(line);
      if(!header){if(row.format!=='stack-practice-1')throw Error('Bad header');header=true;continue}
      if(row.count){count=row.count;continue}
      if(++seen%5000===0)progress(seen);
      if(!row.uses.length||ids.has(row.id))continue;
      const need=new Map();
      if(!row.uses.every(x=>{
        const k=key(x.name),have=cards.get(k);
        if(!have)return false;
        const n=need.get(k)||{total:0,cmd:0};
        n.total+=x.quantity||1;if(x.mustBeCommander)n.cmd+=x.quantity||1;
        need.set(k,n);
        return have.total>=n.total&&have.cmd>=n.cmd;
      }))continue;
      ids.add(row.id);lines.push(row);
    }
  }
  if(!count||seen!==count||tail.trim())throw Error('Incomplete index');
  return lines;
}
if(typeof module!=='undefined')module.exports={scan,key};
else self.onmessage=async e=>{
  try{
    const url='https://raw.githubusercontent.com/Banananadia13/stack-practice/spellbook-data/spellbook-v1.gz';
    const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-cache'});
    if(!response.ok)throw Error('Index unavailable');
    const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
    const rows=await scan(stream,e.data,progress=>postMessage({progress}));
    postMessage({rows});
  }catch{postMessage({error:true})}
};
