const fs=require('node:fs'),z=require('node:zlib');
const raw=fs.readFileSync(process.argv[2]);
const {variants}=JSON.parse(raw[0]===31?z.gunzipSync(raw):raw);
function piece(x){
  const {zoneLocations,battlefieldCardState,exileCardState,graveyardCardState,libraryCardState,mustBeCommander,quantity,usedFace}=x;
  return {card:x.card?{name:x.card.name}:undefined,template:x.template?{name:x.template.name}:undefined,zoneLocations,battlefieldCardState,exileCardState,graveyardCardState,libraryCardState,mustBeCommander,quantity,usedFace};
}
const rows=variants.filter(v=>v.uses?.length&&v.description).map(v=>({
 id:v.id,uses:v.uses.map(piece),requires:v.requires.map(piece),produces:v.produces.map(x=>({feature:{name:x.feature.name}})),
 manaNeeded:v.manaNeeded,easyPrerequisites:v.easyPrerequisites,notablePrerequisites:v.notablePrerequisites,description:v.description,notes:v.notes
}));
if(rows.length<10000||!rows.every(r=>r.uses.every(x=>x.card.name&&x.zoneLocations)))throw Error('Unexpected export');
console.log(rows.length,'combos');
fs.writeFileSync('spellbook-v1.gz',z.gzipSync(JSON.stringify({variants:rows}),{level:9}));
