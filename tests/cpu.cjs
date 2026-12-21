const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const Table=require('../engine.js'),StackCombat=require('../combat-rules.js');
const ctx=vm.createContext({Table,StackCombat,K:c=>c.name,autoDraw:true});
vm.runInContext(['preloaded.js','practice-cards.js','practice-engine.js','practice-cpu.js'].map(f=>fs.readFileSync(__dirname+'/../'+f,'utf8')).join('\n')+';this.E=PracticeEngine;this.C=PracticeCPU;this.list=starterDecks;',ctx);
const {E,C}=ctx;
function card(name,r={},commander=false){return C.analyse(E.classify({name,commander},r),r)}
function bot(cards){return C.init({name:'Bot',bracket:5,pressure:3},cards)}
function start(...seats){
 const g=ctx.g=Table.game({list:[]});g.opponents=seats.map(()=>40);
 return g.practice={cfg:{cpu:true,style:'draw'},seats,plans:[],queue:[],log:[]};
}
const islands=Array.from({length:25},()=>card('Island'));
const s=bot([card('Captain',{type:'Legendary Creature',mv:1,power:4,toughness:3,costText:'{U}'},true),...islands]);
const p=start(s);
assert.equal(s.command.length,1);assert.equal(s.hand.length,7);
E.round();assert.equal(s.field.length,1);assert.equal(s.mana,0);assert.equal(p.queue[0].id,0);
E.resolve('counter');assert(s.command.includes(0));assert.equal(s.casts[0],1);
E.finish();E.round();assert.equal(p.queue.length,0);assert.equal(s.mana,2);
E.finish();E.round();assert.equal(s.mana,0);E.resolve('skip');assert.equal(s.mana,3);
assert.equal(s.casts[0],1);assert.equal(p.queue.length,0);
E.finish();E.round();E.resolve('resolve');assert(!p.queue.length);assert.equal(s.mana,1);
assert(!C.payment(s,card('Red',{type:'Creature',mv:1,costText:'{R}'})));
E.finish();E.round();assert.equal(p.queue[0].defender,0);E.resolve('damage');assert.equal(ctx.g.life,36);
E.remove(0,0);assert(s.command.includes(0));
const a=bot(islands),b=bot(islands);
const q=start(a,b);ctx.g.turn=4;
a.cards[0]=card('Swords to Plowshares');a.cards[0].cid=0;a.hand=[0];
a.field=[{...card('Plains'),cid:2}];C.refresh(a);
b.field=[{...card('Captain',{type:'Creature',mv:3,power:4,toughness:4}),cid:3,op:2,born:1,goaded:true}];
assert.equal(C.choose(0).aim.who,2);
a.pressure=1;assert(!C.choose(0));
a.hand=[];E.round();assert.equal(q.queue[0].defender,1);
console.log('Strategic commander tax, skip refund, coloured costs, threat targeting, aggression and combat passed');
for(const [name,raw] of ctx.list){
 const cards=Table.parse(raw).list.map(c=>C.analyse(E.classify(c)));
 const seats=[bot(cards),bot(cards),bot(cards)];
 start(...seats);
 for(let turn=1;turn<=12;turn++){
   E.round();let n=0;
   while(ctx.g.practice.queue.length){
     assert(++n<100);ctx.g=JSON.parse(JSON.stringify(ctx.g));
     const e=ctx.g.practice.queue[0];
     E.resolve(e.attack?'damage':'resolve');
   }
   for(const x of ctx.g.practice.seats){
     const ids=[...x.hand,...x.lib,...x.command,...x.field.map(c=>c.cid),...x.spent,...(x.exiled||[])];
     assert.equal(ids.length,cards.length);assert.equal(new Set(ids).size,cards.length);assert(x.mana>=0);
     assert(x.field.filter(c=>c.land).length<=turn);
   }
   E.finish();
 }
 console.log(name,'offline CPU pod, 12 rounds, resume and card conservation passed');
}
ctx.entry=id=>ctx.g.cards[id].token||ctx.g.cards[id].foreign;
ctx.info=id=>ctx.entry(id);
const unit=(name,power,toughness,text='')=>card(name,{type:'Creature',power,toughness,text,mv:3});
const wall=unit('Wall',2,4),bat=unit('Bat',2,1,'Flying, lifelink');
assert.equal(C.defend(bat,{field:[wall],life:2}).loss,2);
assert.equal(C.fight(unit('Giant',6,6,'Trample'),[wall]).loss,2);
assert.equal(C.fight(unit('Knight',4,1,'First strike'),[wall]).dies,false);
assert.equal(C.fight(unit('Knight',4,1,'Double strike'),[wall]).loss,0);
assert(C.fight(wall,[unit('Snake',1,1,'Deathtouch')]).dies);
function fixture(cards){
 const x=bot(cards);x.hand=[];x.command=[];x.lib=[];x.field=[];return x;
}
function spell(x,id){
 const p=start(x);p.queue=[{i:0,id}];E.resolve('resolve');
}
{
 const x=fixture([card('Reanimate',{mv:1,type:'Sorcery'}),unit('Beast',7,7),card('Island')]);
 const t=start(x);x.spent=[1];x.lib=[2];t.queue=[{i:0,id:0,aim:{uid:1}}];E.resolve('resolve');
 assert.equal(x.field[0].name,'Beast');assert.equal(ctx.g.opponents[0],37);
 const tutor=fixture([card('Entomb'),wall,bat]);tutor.lib=[1,2];spell(tutor,0);
 assert.equal(tutor.spent.length,2);assert.equal(tutor.lib.length,1);
}
{
 const x=fixture([unit('Maker',1,1,'When this creature enters, create two 1/1 white Soldier creature tokens.'),card('Island')]);
 spell(x,0);assert.equal(x.field.length,3);assert(x.field[1].token);
 const id=E.steal(0,'field',2);E.giveBack(id,'grave');assert.equal(x.spent.length,0);
}
{
 const x=fixture([card('Wrath of God'),wall,bat]);x.field=[x.cards[1],x.cards[2]];
 const t=start(x),uid=E.steal(0,'field',1);t.queue=[{i:0,id:0}];E.resolve('resolve');
 assert(!ctx.g.cards[uid]);assert.equal(x.field.length,0);assert.equal(x.spent.length,3);
}
for(const counter of [false,true]){
 const x=fixture([card('Wrath of God'),card('Counterspell'),...islands]),y=fixture([card('Heroic Intervention'),unit('Dragon',9,9),...islands]);
 const t=start(x,y);t.passing=true;t.phase='main';t.cursor=0;
 x.field=x.cards.slice(2,8);x.hand=counter?[0,1]:[0];y.hand=[0];y.field=y.cards.slice(1,4);y.lib=[5,6];
 C.refresh(x);C.refresh(y);C.advance();
 assert.equal(t.queue.length,counter?3:2);assert.equal(t.queue[0].reply,counter?'counter':'protect');
 E.resolve('resolve');assert.equal(t.queue[0].id,0);assert.equal(t.queue[0].i,0);
 E.resolve('resolve');assert.equal(y.field.some(c=>c.name==='Dragon'),!counter);
}
console.log('Combat trades, evasion, reanimation, tutoring, tokens, stolen cards, wipes and stack sequencing passed');
