const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const Table=require('../engine.js');
const load=p=>fs.readFileSync(__dirname+'/../'+p,'utf8');
const store=new Map();
const app=vm.createContext({Table,window:{},navigator:{},location:{hash:''},decks:[{name:'Other',list:[],id:'old'}],
  K:c=>[c.name,c.set,c.number].join('|'),home(){},sheet:{open:false},deck:null,read:k=>store.get(k),
  save:(k,v)=>{store.set(k,v);return true},offlinePanel(){},toast(){assert.fail()}});
vm.runInContext(load('preloaded.js')+load('offline.js')+';offlinePanel=()=>{};scanOffline=async()=>{shell=true};saveOffline=async(id,selection)=>{globalThis.download=selection}',app);
(async()=>{
  assert.equal(app.decks.length,5);
  const ids=app.decks.map(d=>d.id);
  await app.loadStarterDecks(true);
  assert.deepEqual(ids,app.decks.map(d=>d.id));
  assert.equal(app.download.length,4);
  for(const [i,d] of app.download.entries()){
    const g=Table.game(d);
    assert.equal(d.list.length,i===0?102:100);
    assert.equal(g.command.length,1);assert.equal(g.hand.length,7);
    console.log(d.name,d.list.length,d.list[g.command[0]-1].name);
  }
  if(process.argv[2])assert.deepEqual(JSON.parse(JSON.stringify(app.download.map(({name,list,art})=>({name,list,art})))),JSON.parse(fs.readFileSync(process.argv[2],'utf8')).decks);
  app.decks.shift();
  await app.loadStarterDecks(true);
  assert.equal(app.decks.length,5);
  console.log('Preload, download selection, saved IDs and restoring removed decks passed.');
})();
