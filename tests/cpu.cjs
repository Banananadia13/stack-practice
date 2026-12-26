const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const Table=require('../engine.js'),StackCombat=require('../combat-rules.js');
const ctx=vm.createContext({Table,StackCombat,K:c=>c.name,autoDraw:true});
vm.runInContext(['preloaded.js','practice-cards.js','practice-engine.js','practice-rules.js','practice-strategy.js','practice-cpu.js'].map(f=>fs.readFileSync(__dirname+'/../'+f,'utf8')).join('\n')+';this.E=PracticeEngine;this.C=PracticeCPU;this.list=starterDecks;',ctx);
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

// Fixed boards from the Stage 1 audit, independent of library order.
const bear=unit('Bear',3,3);
function battle(ours,theirs=[]){
 const seats=[fixture(ours),fixture(theirs)],p=start(...seats);
 ctx.g.turn=5;p.cursor=0;p.passing=true;p.phase='combat';
 for(const [i,s] of seats.entries()){
   s.attacked=[];s.field=s.cards.map(x=>({...x,op:i+1,born:1}));
 }
 return p;
}
for(const bracket of [2,3,4,5]){
 const p=battle([bear,bear],[{...unit('Giant',10,10),tapped:true}]);
 p.seats[0].bracket=bracket;p.seats[0].pressure=1;ctx.g.life=6;
 C.advance();assert.equal(p.queue[0].defender,0);
 E.resolve('auto');assert.equal(p.queue[0].defender,0);
 E.resolve('auto');assert.equal(ctx.g.life,0);
}
{
 const p=battle([bear],[{...bear,tapped:true}]);ctx.g.opponents[0]=3;
 C.advance();assert(!p.seats[0].field[0].tapped);assert(!p.seats[0].attacked.length);
}
{
 const p=battle([{...bear,text:'Vigilance'}],[{...bear,tapped:true}]);ctx.g.opponents[0]=3;
 C.advance();assert.equal(p.queue[0].i,0);assert(!p.seats[0].field[0].tapped);
}
{
 const p=battle([{...bear,goaded:true}],[{...bear,tapped:true}]);ctx.g.opponents[0]=3;
 C.advance();assert.equal(p.queue[0].defender,2);
}
{
 const p=battle([{...bear,commander:true}],[{...unit('Giant',10,10),tapped:true}]);
 p.seats[0].dealt={0:{0:18}};C.advance();
 assert.equal(p.queue[0].defender,0);E.resolve('auto');assert.equal(ctx.g.life,0);
}
{
 const p=battle([unit('Valuable',8,8)]);
 p.seats[0].damage=20;
 assert.equal(C.defend({...unit('Snake',1,1,'Deathtouch'),commander:true},C.boards()[1]).loss,0);
}
{
 const p=battle([card('Island'),card('Island'),card('Wastes')]),x=p.seats[0];
 x.cards.push({...card('Sol Ring'),cid:3},{...card('Counterspell',{type:'Instant',costText:'{U}{U}'}),cid:4});
 x.hand=[3,4];C.refresh(x);
 const pick=C.choose(0);assert.equal(pick.c.cid,3);assert.equal(pick.pay.ids.join(), '2');
 x.field[2].tapped=true;C.refresh(x);assert(C.payment(x,x.cards[4]));
}
{
 const x=fixture([card('Island'),card('Island'),card('Wastes'),card('Wastes'),
   card('Red',{type:'Creature',costText:'{R}',mv:1})]);
 x.hand=[0,1,4];assert(!C.keepOpening(x));x.cards[1]=card('Mountain');x.cards[1].cid=1;
 assert(C.keepOpening(x));x.hand=[0,4];assert(!C.keepOpening(x));
}
{
 const p=battle([card('Plains')],[unit('Small flyer',2,2,'Flying'),unit('Wall',9,9,'Defender'),unit('Hidden',12,12,'Hexproof, defender')]);
 ctx.g.opponents[0]=2;
 const x=p.seats[0];x.cards.push({...card('Swords to Plowshares'),cid:1});x.hand=[1];x.pressure=1;
 C.refresh(x);assert.equal(C.choose(0).aim.uid,0);
}
console.log('Combined lethal, defence, goad, vigilance, commander damage, mana, mulligans and urgent removal passed');
{
 const p=battle([bear,bear],[unit('Blocker',1,1)]);
 ctx.g.life=40;ctx.g.opponents[1]=3;
 C.advance();assert.equal(p.queue[0].defender,2);
 E.resolve('auto');assert.equal(p.queue[0].defender,2);
 E.resolve('auto');assert.equal(ctx.g.opponents[1],0);
}
{
 const p=battle([bear,bear],[unit('Defender',10,10,'Defender')]);
 ctx.g.life=6;
 const x=p.seats[0];p.phase='main';x.cards.push({...card('Wrath of God'),cid:2});
 x.field.push(...islands.slice(0,4).map((c,i)=>({...c,cid:i+3})));
 x.hand=[2];C.refresh(x);C.advance();
 assert(p.queue[0].attack);assert.equal(p.queue[0].defender,0);
}

// Stage 2. Start with deterministic zones so the same position can be
// checked after a save, a counter or a change in the order of unknown draws.
function turn(field,hand,lib=[]){
 const s=fixture([...field,...hand,...lib]),p=start(s);ctx.g.turn=6;
 s.attacked=[];s.field=s.cards.slice(0,field.length).map(x=>({...x,op:1,born:1,ready:true}));
 s.hand=hand.map((_,i)=>field.length+i);s.lib=lib.map((_,i)=>field.length+hand.length+i);
 p.phase='main';p.cursor=0;p.passing=true;C.refresh(s);return p;
}
const ring=card('Sol Ring'),two=card('Scout',{type:'Creature',mv:2,power:2,toughness:2});
const rush=unit('Hasty',3,3,'Haste');
for(const answer of ['resolve','counter','skip']){
 const p=turn([card('Island')],[ring,two]);
 C.advance();assert.equal(p.queue[0].id,1);
 E.resolve(answer);
 if(answer==='resolve')assert.equal(p.queue[0].id,2);
 else assert.equal(p.queue.length,0);
}
{
 const p=turn([bear,...islands.slice(0,5)],[two,rush]);
 C.advance();assert.equal(p.queue[0].id,7);assert.equal(p.phase,'main');
 E.resolve('resolve');assert.equal(p.phase,'blocks');assert(p.queue[0].attack);
 ctx.g=JSON.parse(JSON.stringify(ctx.g));E.resolve('auto');E.resolve('auto');
 const q=ctx.g.practice;assert.equal(q.phase,'second');assert.equal(q.queue[0].id,6);
 assert.equal(ctx.g.life,34);E.resolve('resolve');assert.equal(q.cursor,1);assert.equal(q.seats[0].mana,0);
}
{
 const p=turn(islands.slice(0,6),[two,card('Wrath of God')]);
 const rival=fixture([unit('Big',9,9)]);p.seats.push(rival);rival.field=[{...rival.cards[0],op:2,born:1}];
 ctx.g.opponents.push(40);C.advance();assert.equal(p.queue[0].id,7);
 E.resolve('resolve');assert.equal(rival.field.length,0);assert.equal(p.queue[0].id,6);
}
{
 const drawOne=card('Insight',{type:'Sorcery',mv:1,text:'Draw a card.'});
 const p=turn([card('Island')],[drawOne],[card('Island'),card('Forest')]);
 p.seats[0].landPlayed=false;
 const snapshot=JSON.stringify(ctx.g);C.choose(0);assert.equal(JSON.stringify(ctx.g),snapshot);
 C.advance();E.resolve('resolve');assert.equal(p.seats[0].field.length,2);assert(p.seats[0].landPlayed);
 assert.equal(p.seats[0].lib.length,1);
}
{
 const p=turn([card('Island'),card('Island'),card('Wastes')],[two,card('Counterspell',{type:'Instant',costText:'{U}{U}'})]);
 C.advance();assert.equal(p.queue.length,0);assert.equal(p.seats[0].mana,3);
}
for(const name of ['Swiftfoot Boots','Lightning Greaves']){
 const gear=card(name,{type:'Artifact — Equipment',mv:2});
 const p=turn([gear,...islands.slice(0,3)],[two]);
 C.advance();E.resolve('resolve');assert(p.queue[0].equip);
 E.resolve('resolve');assert(p.queue[0].attack);assert.equal(p.seats[0].mana,name==='Swiftfoot Boots'?0:1);
 E.resolve('auto');assert.equal(ctx.g.life,38);E.remove(0,0);
 assert(!p.seats[0].field.find(x=>x.cid===4).granted);
}
for(const unlimited of [false,true]){
 const p=turn([card(unlimited?'Reliquary Tower':'Island')],islands.slice(0,9));
 p.phase='end';C.advance();assert.equal(p.seats[0].hand.length,unlimited?9:7);
 assert.equal(p.seats[0].spent.length,unlimited?0:2);
}
{
 const engine=card('Clock',{type:'Artifact',text:'At the beginning of your upkeep, draw a card.\nAt the beginning of your end step, draw a card.'});
 const p=turn([engine],[],islands.slice(0,4));p.phase='start';C.advance();
 assert.equal(p.seats[0].lib.length,1);assert.equal(p.seats[0].hand.length,2);
 assert.equal(p.seats[0].field.length,2);
}
console.log('Turn planning, disruption, phase resume, wipe timing, late land, reserves, equipment, timed draws and cleanup passed');
for(const bracket of [2,5]){
 const large=card('Large',{type:'Creature',power:5,toughness:5,mv:4});
 const p=turn(islands.slice(0,4),[large,two,two]);p.seats[0].bracket=bracket;
 assert.equal(C.choose(0).c.name,bracket===2?'Large':'Scout');
}
console.log('Bracket 5 prefers two Scouts over a single stronger play in the search fixture');
