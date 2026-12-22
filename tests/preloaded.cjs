const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const Table=require('../engine.js');
const load=p=>fs.readFileSync(__dirname+'/../'+p,'utf8');
const store=new Map();
const app=vm.createContext({Table,window:{},navigator:{},location:{hash:''},decks:[{name:'Other',list:[],id:'old'}],
  K:c=>[c.name,c.set,c.number].join('|'),home(){},sheet:{open:false},deck:null,read:k=>store.get(k),
  save:(k,v)=>{store.set(k,v);return true},offlinePanel(){},toast(){assert.fail()}});
vm.runInContext(load('preloaded.js')+load('offline.js')+';offlinePanel=()=>{};scanOffline=async()=>{shell=true};saveOffline=async(id,selection)=>{globalThis.download=selection}',app);
(async()=>{
  assert.equal(app.decks.length,12);
  const ids=app.decks.map(d=>d.id);
  await app.loadStarterDecks(true);
  assert.deepEqual(ids,app.decks.map(d=>d.id));
  assert.equal(app.download.length,11);
  for(const [i,d] of app.download.entries()){
    const g=Table.game(d);
    assert.equal(d.list.length,({Omnath:102,Stingerquill:102,Raffine:103,'Blue farm':99}[d.name]||100));
    assert.equal(g.command.length,d.name==='Blue farm'?2:1);assert.equal(g.hand.length,7);
    console.log(d.name,d.list.length,d.list[g.command[0]-1].name);
  }
  if(process.argv[2])assert.deepEqual(JSON.parse(JSON.stringify(app.download.map(({name,list,art})=>({name,list,art})))),JSON.parse(fs.readFileSync(process.argv[2],'utf8')).decks.sort((a,b)=>app.download.findIndex(d=>d.name===a.name)-app.download.findIndex(d=>d.name===b.name)));
  app.decks.shift();
  await app.loadStarterDecks(true);
  assert.equal(app.decks.length,12);
  app.decks=app.decks.filter(d=>['Other','Mud gang','Doomfist'].includes(d.name));
  const retained=app.decks.slice();store.set('starterPack',1);
  await app.loadStarterDecks(false);
  assert.equal(app.decks.length,9);
  assert(retained.every(d=>app.decks.includes(d)));
  assert.equal(store.get('starterPack'),2);
  console.log('Preload, download selection, saved IDs and restoring removed decks passed.');
})();
