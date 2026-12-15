const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Table=require('../engine.js');
const source=fs.readFileSync(__dirname+'/../table.js','utf8');
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b));
const deck={id:'test',list:Array.from({length:20},()=>({name:'Forest'}))};
const old=Table.game(deck);
delete old.opponents;
old.life=31;old.turn=8;
const store={'game.test':old},nodes={};
const ctx=vm.createContext({Table,deck,save:(k,v)=>store[k]=structuredClone(v),
  read:k=>structuredClone(store[k]),closePanel(){},render(){},resolveDeck(){},modal(){},
  $:k=>nodes[k]??={setAttribute(){},focus(){},select(){}},btn:()=>''});
vm.runInContext(part('function persist()', 'function render()')+part('const seats=', 'function more()')+
  part('function doAction(', 'function bottomHand('),ctx);
const click=a=>ctx.doAction({dataset:{a}});
const life=()=>[ctx.g.life,...ctx.g.opponents];
ctx.start(deck);
assert.deepEqual(life(),[31,40,40,40]);
click('lifeStep:1:-5');click('lifeStep:2:1');click('lifeStep:3:-1');
assert.deepEqual(life(),[31,35,41,39]);
click('exactLife:3');
nodes['#lifeValue'].valueAsNumber=0;
nodes['#lifeForm'].onsubmit({preventDefault(){}});
assert.deepEqual(life(),[31,35,41,0]);
click('undo');assert.deepEqual(life(),[31,35,41,39]);
click('redo');assert.deepEqual(life(),[31,35,41,0]);
ctx.start(deck);
assert.deepEqual(life(),[31,35,41,0]);
assert.deepEqual(ctx.g.hand,old.hand);assert.equal(ctx.g.turn,8);
ctx.start(deck,true);
assert.deepEqual(life(),[40,40,40,40]);
console.log('Opponent life, existing saves, exact entry, undo, redo, resume and restart passed.');
