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
// Sizes below exclude the pinned toolbar and hand.
for(const [w,h] of [[375,546],[744,227],[320,416],[1300,680]]){
  const items=[{id:1,row:2},{id:2,row:0},{id:3,row:1},{id:4,row:2,tapped:true}];
  const board=T.layout(items,w,h);
  const {positions,scale}=board;
  assert(scale>=164);
  assert(positions.get(2)[1]<positions.get(3)[1]);
  assert(positions.get(3)[1]<positions.get(1)[1]);
  assert.equal(positions.get(4)[1],positions.get(1)[1]);
  assert(positions.get(4)[0]-positions.get(1)[0]>=scale);
  assert.equal(T.layout([items[0]],w,h).scale,scale);
  const pinned=T.layout([...items,{id:5,xy:[.5,.5]}],w,h);
  assert.deepEqual(pinned.positions.get(5),[w/2,h/2]);
  const many=Array.from({length:60},(_,id)=>({id,row:id%3,tapped:id%2===0}));
  for(const size of [.6,1,1.45,2]){
    const {scale,positions,width,height,step}=T.layout(many,w,h,size);
    assert.equal(scale,T.layout(items,w,h,size).scale);
    assert(width>w&&height>h&&width<=2*w);
    assert.equal(positions.size,many.length);
    const moved=T.layout([...many,{id:61,xy:[1.5,2.5,1]}],w,h,size);
    assert.deepEqual(moved.positions.get(61),[1.5*step,2.5*step]);
    for(const b of [{positions,width,height},moved]){
      for(const [id,[x,y]] of b.positions){
        assert(x>=scale/2&&x+scale/2<=b.width&&y>=scale/2&&y+scale/2<=b.height);
        for(const [other,[u,v]] of b.positions){
          if(id!==other)assert(Math.abs(x-u)>=scale||Math.abs(y-v)>=scale);
        }
      }
    }
  }
}
console.log('Scrollable battlefield layout checks passed.');
for(const [w,h] of [[375,540],[744,226],[1360,680]]){
  for(const pins of [false,true]){
    let last=Infinity;
    const cards=[];
    for(let id=1;id<=100;id++){
      cards.push({id,row:id%3,tapped:id%2===0,xy:pins&&id===2?[3.5,4.5,1]:null});
      const before=JSON.stringify(cards);
      const b=T.fit(cards,w,h,1.25);
      assert.equal(b.positions.size,id);
      assert.equal(b.width,w);assert.equal(b.height,h);
      if(!pins)assert(b.scale<=last+1e-7);
      last=b.scale;
      for(const [x,y] of b.positions.values()){
        assert(x>=b.scale/2&&y>=b.scale/2&&x+b.scale/2<=w&&y+b.scale/2<=h);
      }
      if(pins&&id>1){
        const [x,y]=b.positions.get(2);
        assert(Math.abs((x-b.ox)/b.step-3.5)<1e-6);
        assert(Math.abs((y-b.oy)/b.step-4.5)<1e-6);
      }
      assert.equal(JSON.stringify(cards),before);
    }
  }
}
console.log('Auto-fit bounds, manual placement and card counts up to 100 passed.');
