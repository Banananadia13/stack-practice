const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const Table=require('../engine.js'),StackCombat=require('../combat-rules.js');
const ctx=vm.createContext({Table,StackCombat,K:c=>c.name,autoDraw:true});
vm.runInContext(['preloaded.js','practice-cards.js','practice-engine.js'].map(f=>fs.readFileSync(__dirname+'/../'+f,'utf8')).join('\n')+';this.E=PracticeEngine;this.list=starterDecks;',ctx);
const {E}=ctx;
assert.equal(E.generic.length,72);
for(const [name,raw] of ctx.list){
 const list=Table.parse(raw).list;
 const cards=list.map(c=>E.classify(c));
 const seat=E.seat({generic:false,bracket:3,pressure:2},cards,'draw');
 assert.equal(seat.hand.length,8);
 assert.equal(seat.hand.length+seat.lib.length,list.length);
 assert(seat.cards.every(c=>list.some(x=>x.name===c.name)));
 assert(cards.some(c=>c.trigger==='body'));assert(cards.some(c=>c.trigger!=='skip'&&c.trigger!=='body'));
 console.log(name,cards.filter(c=>c.trigger!=='skip').length,'starter encounters');
}
const s=E.seat({name:'Deck',bracket:3,pressure:1},['Negate','Birds of Paradise'].map(name=>E.classify({name})),'train');
const g=ctx.g=Table.game({list:[]});g.turn=4;s.mana=4;
g.opponents=[40,40];const p=g.practice={seats:[s,E.seat({bracket:3,pressure:1},[],'train')],plans:[],queue:[],log:[]};
assert(!E.react('spell','Creature',true));assert(E.react('noncreature','Artifact',true));E.resolve('resolve');
assert(!E.react('noncreature','Artifact',true));
p.plans.push({turn:4,id:1,i:0});E.round();assert.equal(p.queue[0].id,1);
E.resolve('resolve');E.finish();s.field[0].goaded=true;E.round();assert.equal(p.queue[0].defender,2);E.resolve('destroy');
assert.equal(s.field.length,0);assert.equal(s.spent.length,2);
console.log('Draw limits, costs, spell types, scheduling, goad and spent cards passed');
