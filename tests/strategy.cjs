const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const Table=require('../engine'),ctx={Table,StackCombat:require('../combat-rules'),K:c=>c.name,autoDraw:true};
vm.runInNewContext(['preloaded','practice-cards','practice-engine','practice-rules','practice-strategy','practice-cpu']
 .map(f=>fs.readFileSync(__dirname+'/../'+f+'.js','utf8')).join('\n')+
 ';this.list=starterDecks;this.E=PracticeEngine;this.C=PracticeCPU;this.S=PracticeStrategy',ctx);
const {C,E,S}=ctx;
const profiles=new Map();
for(const [d,raw] of ctx.list){
 const cards=Table.parse(raw).list.map(c=>C.analyse(E.classify(c)));
 const result=S.infer(cards);profiles.set(d,result);
 assert.notEqual(result.plans[0].name,'Midrange');
 assert.equal(JSON.stringify(result),JSON.stringify(JSON.parse(JSON.stringify(result))));
 console.log(d,result.plans.map(x=>x.name).join(' / '));
}
assert.equal(profiles.size,11);
assert.equal(profiles.get('Blue farm').commanders.length,2);
for(const [d,name] of [['Omnath','Ramp'],['Nelly goad','Goad'],['Reanimate 101','Reanimator']])assert.equal(profiles.get(d).plans[0].name,name);
function card(name,type,text='',mv=1,extra={}){
 const r={type,text,mv,costText:'{'+mv+'}',...extra};
 return C.analyse(E.classify({name},r),r);
}
const body=(name,power,mv=2,text='')=>card(name,'Creature',text,mv,{power,toughness:power});
const land=card('Island','Basic Land','{T}: Add {U}.',0);
function seat(cards){
 const s=C.init({name:'Renamed list',pressure:3,bracket:5},cards);
 Object.assign(s,{hand:[],lib:[],attacked:[],skipped:[]});return s;
}
function start(...seats){
 const g=ctx.g=Table.game({list:[]});g.turn=7;g.opponents=seats.map(()=>40);
 return g.practice={cfg:{cpu:true},log:[],plans:[],queue:[],seats,cursor:0,phase:'main',passing:true};
}
const imported=[{...body('Homebrew',2,3,'Whenever you create a creature token, draw a card.'),commander:true},
 ...Array(7).fill(card('Unseen','Sorcery','Create two 1/1 green Saproling creature tokens.')),land,land];
assert.equal(seat(imported).strategy[0],'Tokens');
assert.equal(seat([...imported].reverse()).strategy[0],'Tokens');
assert.equal(seat([land,land]).strategy[0],'Midrange');
const loot=card('Loot','Sorcery','Draw two cards, then discard two cards.',2);
const ring=card('Mind Stone','Artifact','{T}: Add {C}.',2);
const revive=card('Reanimate','Sorcery','Return target creature card from your graveyard to the battlefield.');
const goad=card('Provoke','Sorcery','Goad target creature.',2);
const giant=body('Giant',8,8);
function setup(d){
 const x=seat([loot,ring,goad,giant,revive,land,land,land,land]),y=seat([body('Threat',7),body('Scout',1),land]);
 const p=start(x,y);x.identity=profiles.get(d);x.strategy=x.identity.plans.map(k=>k.name);
 x.field=[{...x.cards[5],op:1},{...x.cards[8],op:1}];x.hand=[0,1,2,3,4];x.lib=[6,7];
 y.field=y.cards.slice(0,2).map(c=>({...c,op:2,born:1}));y.lib=[2];C.refresh(x);
 return {x,y,p};
}
{
 const {x,p}=setup('Reanimate 101');C.advance();assert.equal(p.queue[0].id,0);
 E.resolve('resolve');assert(x.spent.includes(3));assert(x.hand.includes(4));
}
{
 const {p}=setup('Omnath');C.advance();assert.equal(p.queue[0].id,1);
}
{
 const {x,y,p}=setup('Nelly goad');C.advance();assert.equal(p.queue[0].id,2);
 assert.equal(p.queue[0].aim.uid,0);E.resolve('resolve');
 assert.equal(y.field[0].provoked[0],1);assert.equal(p.queue[0].defender,0);
 assert.equal(p.queue[0].id,0);assert.equal(x.mana,0);
}
{
 const {x,y,p}=setup('Nelly goad');x.hand=[];x.field=[{...C.analyse(E.classify({name:'Nelly Borca, Impulsive Accuser'})),op:1,born:1,cid:9}];
 x.cards.push(x.field[0]);p.phase='combat';C.advance();
 assert(y.field[0].suspected);assert.equal(y.field[0].provoked[0],1);
 assert.equal(C.defend(body('Attacker',8),{life:10,field:[y.field[0]]}).blocks.length,0);
 ctx.g=JSON.parse(JSON.stringify(ctx.g));E.resolve('auto');
 const next=ctx.g.practice;assert.equal(next.queue[0].defender,0);
 E.resolve('auto');assert.equal(next.seats[0].hand.length,1);
 next.queue=[];next.cursor=0;next.phase='start';C.advance();
 assert(!next.seats[1].field[0].provoked?.length);assert(next.seats[1].field[0].suspected);
}
{
 const {x,y,p}=setup('Nelly goad');ctx.g.life=0;x.hand=[];y.field[0].provoked=[1];
 p.cursor=1;p.phase='combat';C.advance();assert.equal(p.queue[0].defender,1);
}
{
 const engine={...body('Gardener',1,1,'Landfall — Whenever a land enters under your control, you gain 1 life.'),commander:true};
 const x=seat([engine,land,land]);const p=start(x);
 x.field=[{...x.cards[1],op:1}];x.hand=[2];x.landPlayed=false;C.refresh(x);
 C.advance();assert.equal(p.queue[0].id,0);assert.equal(x.field.length,1);
 E.resolve('resolve');assert.equal(ctx.g.opponents[0],41);
}
console.log('Deck-specific choices, imported and partner profiles, discard, goad, expiry and landfall passed');
