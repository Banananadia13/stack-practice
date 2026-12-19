const fs=require('node:fs'),z=require('node:zlib'),{pipeline}=require('node:stream/promises');
function piece(x){
  const {zoneLocations,battlefieldCardState,exileCardState,graveyardCardState,libraryCardState,mustBeCommander,quantity,usedFace}=x;
  return {name:x.card.name,zoneLocations,battlefieldCardState,exileCardState,graveyardCardState,libraryCardState,mustBeCommander,quantity,usedFace};
}
// Process one variant at a time. The decompressed export exceeds V8's string limit.
async function* records(stream){
  let prefix='',inside=false,done=false,part='',depth=0,quoted=false,slash=false,count=0;
  const decoder=new TextDecoder();
  yield '{"format":"stack-practice-1"}\n';
  for await(const buf of stream){
    if(done)continue;
    let s=decoder.decode(buf,{stream:true});
    if(!inside){
      prefix+=s;
      const found=/"variants"\s*:\s*\[/.exec(prefix);
      if(!found){if(prefix.length>100000)throw Error('Missing variants');continue}
      s=prefix.slice(found.index+found[0].length);prefix='';inside=true;
    }
    let start=0;
    for(let i=0;i<s.length;i++){
      const c=s[i];
      if(!depth){
        if(c===']'){done=true;break}
        if(c==='{'){start=i;depth=1}
        continue;
      }
      if(slash){slash=false;continue}
      if(quoted&&c==='\\'){slash=true;continue}
      if(c==='"'){quoted=!quoted;continue}
      if(quoted)continue;
      if(c==='{')depth++;
      if(c!=='}'||--depth)continue;
      const v=JSON.parse(part+s.slice(start,i+1));part='';
      if(!v.description||!v.uses?.length||v.requires?.length)continue;
      const row={id:v.id,uses:v.uses.map(piece),results:v.produces.map(x=>x.feature.name),
        mana:v.manaNeeded,easy:v.easyPrerequisites,notable:v.notablePrerequisites,steps:v.description,notes:v.notes};
      if(!row.uses.every(x=>x.name&&x.zoneLocations))throw Error('Unexpected fields '+Object.keys(v.uses[0]));
      if(!count)console.log('Sample',JSON.stringify(row).slice(0,1200));
      count++;
      yield JSON.stringify(row)+'\n';
    }
    if(depth)part+=s.slice(start);
  }
  console.log(count,'named combos');
  if(!done||count<10000)throw Error('Incomplete export');
  yield JSON.stringify({count})+'\n';
}
if(require.main===module)pipeline(fs.createReadStream(process.argv[2]),z.createGunzip(),records,z.createGzip({level:7}),fs.createWriteStream('spellbook-v1.gz')).catch(e=>{console.error(e);process.exitCode=1});
module.exports=records;
