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

