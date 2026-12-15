const assert=require('node:assert/strict');
const T=require('../engine.js');
const {list,bad}=T.parse(`Commander
1 First (TST) 1 *F*
1 Second (SPL) 8 *CMDR*
Deck
20x Island
1 Riverglide Pathway // Lavaglide Pathway (ZNR) 264
77 Mountain
Sideboard
1 Sol Ring`);
assert.deepEqual(bad,[]);
assert.equal(list.length,100);
assert.equal(list[22].name,'Riverglide Pathway // Lavaglide Pathway');
assert.equal(list[0].number,'1');
const game=T.game({list});
function check(){
 const all=T.zones.flatMap(z=>game[z]);
 assert.equal(all.length,100);
 assert.equal(new Set(all).size,100);
}
assert.equal(game.library.length,91);
assert.equal(game.hand.length,7);
assert.equal(game.command.length,2);
T.mull(game);T.mull(game);check();
assert.equal(game.mulls,2);
const land=game.hand[0],cmd=game.command[0];
T.move(game,land,'board',true);
T.move(game,cmd,'board');
game.cards[land].parent=cmd;
assert(game.cards[land].tapped);
T.next(game);
assert(!game.cards[land].tapped);
assert.equal(game.hand.length,7);
T.move(game,cmd,'command');
assert(!game.cards[land].parent);
T.move(game,land,'grave');T.move(game,land,'library',false,3);
assert.equal(game.library[3],land);
for(let i=0;i<100;i++)T.next(game);
assert.equal(game.library.length,0);
check();
assert.equal(T.parse('1 One *CMDR*').list[0].commander,true);
assert.equal(T.parse('0 No\n1000000 Too many\nBroken').bad.length,3);
console.log('Virtual tabletop checks passed.');


const row=(type,c={})=>T.rowFor(c,{name:'Test'},type);
assert.equal(row('Artifact Creature — Construct'),0);
assert.equal(row('Artifact — Equipment'),1);
assert.equal(row('Land — Island Mountain'),2);
assert.equal(row('Artifact Land'),2);
assert.equal(row('Creature — Elf // Land'),0);
assert.equal(row('Creature — Elf // Land',{flip:true}),2);
assert.equal(row('',{token:{name:'Soldier',pt:'1/1'}}),0);
assert.equal(row('',{token:{name:'Treasure'}}),1);
assert.equal(T.rowFor({},{name:'Island'}),2);
for(const [w,h] of [[760,242],[375,520],[1500,600]]){
  const items=[{id:1,row:2},{id:2,row:0},{id:3,row:1},{id:4,row:2,tapped:true}];
  const {positions,scale}=T.layout(items,w,h);
  assert.equal(positions.get(2)[1],h/6);
  assert.equal(positions.get(3)[1],h/2);
  assert.equal(positions.get(4)[1],positions.get(1)[1]);
  assert(positions.get(1)[1]>2*h/3);
  assert(positions.get(4)[0]-positions.get(1)[0]>=scale);
  assert.equal(T.layout([items[0]],w,h).positions.get(1)[1],positions.get(1)[1]);
  const pinned=T.layout([...items,{id:5,xy:[.5,.5]}],w,h);
  assert.deepEqual(pinned.positions.get(5),[w/2,h/2]);
  assert(Math.abs(pinned.positions.get(3)[0]-w/2)>=pinned.scale);
  const many=T.layout(Array.from({length:24},(_,id)=>({id,row:2})),w,h);
  for(const [x,y] of many.positions.values())assert(x>=many.scale/2&&x<=w-many.scale/2&&y>2*h/3);
}
console.log('Three-row layout checks passed.');

// The centres of the top corners are reserved for the floating controls.
for(const [w,h,left,right,bottom] of [
  [760,292,200,590,55],[660,275,200,490,55],[373,615,198,209,55],[1360,692,420,1168,59]
]){
  const tools={left,right,bottom};
  for(const count of [1,2,4,8,18]){
    for(const size of [.6,1,1.45]){
      const cards=Array.from({length:count},(_,id)=>({id,row:0,tapped:id%2===1}));
      cards.push({id:100,row:1},{id:101,row:2},{id:102,xy:[0,0]},{id:103,xy:[1,0],tapped:true});
      const {scale,positions}=T.layout(cards,w,h,size,tools);
      for(const c of cards){
        const [x,y]=positions.get(c.id),dx=scale*(c.tapped ? .5 : .358),dy=scale*(c.tapped ? .358 : .5);
        assert(x>=dx&&x+dx<=w&&y>=dy&&y+dy<=h);
        assert(y-dy>=bottom-1e-6||(x-dx>=left-1e-6&&x+dx<=right+1e-6));
      }
      assert(positions.get(0)[1]<positions.get(100)[1]&&positions.get(100)[1]<positions.get(101)[1]);
    }
  }
}
const standard=[{id:1,row:0},{id:2,row:1},{id:3,row:2}];
assert(T.layout(standard,760,292,1,{left:200,right:590,bottom:55}).scale>90);
assert(T.layout(standard,1360,692,1,{left:420,right:1168,bottom:59}).scale>210);
console.log('Floating toolbar checks passed.');
