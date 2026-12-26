const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({Table:require('../engine'),StackCombat:require('../combat-rules'),K:c=>c.name,autoDraw:true});
vm.runInContext(['practice-cards','practice-engine','practice-rules','practice-strategy','practice-cpu'].map(f=>fs.readFileSync(__dirname+'/../'+f+'.js','utf8')).join('\n')+';this.C=PracticeCPU;this.R=PracticeRules;this.E=PracticeEngine',ctx);
const {C,R,E}=ctx;
function card(name,text='',type='Sorcery',extra={}){
 const r={type,text,mv:1,costText:'{1}',...extra};
 return C.analyse(E.classify({name},r),r);
}
const body=(name='Bear',text='')=>card(name,text,'Creature',{power:2,toughness:2});
const land=card('Island','{T}: Add {U}.','Basic Land — Island',{mv:0,costText:''});
const spell=t=>card('Spell',t);
function seat(cards){
 const s=C.init({name:'CPU',bracket:4,pressure:2},cards);
 Object.assign(s,{hand:[],lib:[],attacked:[],skipped:[]});return s;
}
function start(...seats){
 const g=ctx.g=ctx.Table.game({list:[]});g.turn=5;g.opponents=seats.map(()=>40);
 return g.practice={cfg:{cpu:true},log:[],plans:[],queue:[],seats,cursor:0,phase:'main',passing:false};
}
function cast(s,id,outcome='resolve',aim){
 const p=ctx.g.practice;
 p.queue=[{i:p.seats.indexOf(s),id,aim}];E.resolve(outcome);
}
assert.equal(R.status(body()),'Fully automated');
assert.equal(R.status(body('Test','Whenever the moon rises, draw a card.')),'Partially automated');
assert.equal(R.status(card('Unknown','Some strange effect.','Enchantment')),'Manual resolution');
assert.equal(R.status(spell('Take an extra turn after this one.')),'Unsupported');
assert.equal(R.status(C.analyse(E.classify({name:'X'}))),'Missing data');
assert(!R.parse('If you control an Island, draw three cards.'));
{
 const s=seat([spell('Draw two cards, then discard a card.'),land,body(),spell('Mill two cards.'),land,land]);
 start(s);s.lib=[1,2,4,5];cast(s,0);assert.equal(s.hand.length,1);assert.equal(s.spent.length,2);
 cast(s,3);assert.equal(s.spent.length,5);assert.equal(s.lib.length,0);
}
{
 const s=seat([spell('Scry 2. Draw a card.'),body(),land,spell('Each opponent loses 3 life and you gain 3 life.'),spell('Create two Treasure tokens.')]);
 start(s,seat([]));s.lib=[1,2];cast(s,0);assert.equal(s.hand[0],2);
 cast(s,3);assert.equal(ctx.g.life,37);assert.equal(ctx.g.opponents.join(','),'43,37');
 cast(s,4);assert.equal(s.mana,2);s.hand=[];ctx.g.practice.queue=[{i:0,id:1,paid:[s.field[0].cid]}];E.resolve('resolve');assert.equal(s.mana,1);
}
{
 const s=seat([body(),spell('Put two +1/+1 counters on target creature.'),spell('Return target creature card from your graveyard to your hand.')]);
 start(s);cast(s,0);cast(s,1);assert.equal(s.field[0].power,4);
 E.remove(0,0);cast(s,2);assert.equal(s.hand[0],0);
}
{
 const steal=spell('Gain control of target creature until end of turn. Untap that creature. It gains haste until end of turn.');
 const s=seat([steal]),b=seat([body()]);const p=start(s,b);cast(b,0);cast(s,0);
 assert.equal(b.field.length,0);assert.equal(s.field.length,1);
 p.phase='cleanup';p.passing=true;C.advance();assert.equal(b.field.length,1);assert.equal(s.field.length,0);
}
{
 const s=seat([spell('Draw two cards.'),land,land]);start(s);s.lib=[1,2];cast(s,0,'counter');assert.equal(s.lib.length,2);
}
console.log('Offline support levels, ordered spell effects, counters, drain, resources and temporary control passed');
{
 const s=seat([card('Growth','Landfall — Whenever a land enters under your control, create a 1/1 green Plant creature token.','Enchantment'),
  body('Watcher','Whenever another creature enters under your control, you gain 1 life.'),land,
  body('Scout','When this creature enters, scry 1.\nWhen this creature dies, draw a card.'),land,land]);
 start(s);s.lib=[4,5];cast(s,0);cast(s,1);cast(s,2);assert.equal(ctx.g.opponents[0],41);
 assert.equal(s.field.filter(x=>x.token).length,1);cast(s,3);assert.equal(ctx.g.opponents[0],42);
 E.remove(0,3);assert.equal(s.hand.length,1);
}
{
 const s=seat([card('Study','Whenever you cast a noncreature spell, draw a card.','Enchantment'),
 card('Drain','Whenever you draw a card, each opponent loses 1 life.','Enchantment'),land,spell('You gain 3 life.')]);
 const p=start(s);s.lib=[2];cast(s,0);cast(s,1);p.queue=[{i:0,id:3,paid:[]}];E.resolve('counter');
 assert.equal(ctx.g.life,39);assert.equal(ctx.g.opponents[0],40);assert.equal(s.hand.length,1);
}
{
 const s=seat([body('Loop','Whenever you gain life, you gain 1 life.'),spell('You gain 1 life.')]);
 const p=start(s);cast(s,0);cast(s,1);assert(p.log.some(x=>x.includes('limit reached')));
}
console.log('Landfall, nested triggers, death, cast, counter, draw and trigger limits passed');
for(const outcome of ['resolve','skip','counter']){
 const rock=card('Mind Stone','{T}: Add {C}.\n{1}, {T}, Sacrifice this artifact: Draw a card.','Artifact');
 const s=seat([rock,land,body()]);const p=start(s);cast(s,0);cast(s,1);s.lib=[2];
 p.passing=true;p.phase='second';C.advance();assert(p.queue[0].activate);
 ctx.g=JSON.parse(JSON.stringify(ctx.g));E.resolve(outcome);
 const bot=ctx.g.practice.seats[0];assert.equal(bot.hand.length,outcome==='resolve'?1:0);
 assert.equal(bot.field.length,outcome==='skip'?2:1);assert.equal(bot.mana,outcome==='skip'?2:0);
 assert.equal(bot.spent.length,outcome==='skip'?0:1);
}
{
 const s=seat([body('Reader','{T}: Draw a card.'),land]);const p=start(s);cast(s,0);s.lib=[1];
 p.passing=true;p.phase='second';C.advance();assert.equal(p.queue.length,0);
 s.field[0].ready=true;p.cursor=0;p.phase='second';C.advance();
 assert(p.queue[0].activate);E.remove(0,0);E.resolve('resolve');assert.equal(s.hand.length,1);
}
console.log('Activated costs, summoning sickness, offline resume, removal, counter and refund passed');
{
 const s=seat([body('Captain','Other creatures you control get +1/+1 and have flying.'),body(),spell('Put a +1/+1 counter on target creature.')]);
 start(s);cast(s,0);cast(s,1);cast(s,2,'resolve',{uid:1});
 C.refresh(s);C.refresh(s);assert.equal(s.field[0].power,2);assert(!s.field[0].keywords.includes('flying'));
 assert.equal(s.field[1].power,4);assert(s.field[1].keywords.includes('flying'));
 ctx.g=JSON.parse(JSON.stringify(ctx.g));E.remove(0,0);
 const x=ctx.g.practice.seats[0].field[0];assert.equal(x.power,3);assert.equal(x.plus,1);assert(!x.keywords.includes('flying'));
}
{
 const s=seat([body('Smith','Artifact spells you cast cost {1} less to cast.'),land,card('Blue','', 'Artifact',{mv:2,costText:'{1}{U}'}),card('Double','', 'Artifact',{mv:2,costText:'{U}{U}'})]);
 start(s);cast(s,0);cast(s,1);assert(C.payment(s,s.cards[2]));assert(!C.payment(s,s.cards[3]));
 E.remove(0,0);assert(!C.payment(s,s.cards[2]));
}
{
 const s=seat([card('Rule of Law',"Each player can't cast more than one spell each turn.",'Enchantment'),land,land,body(),body()]);
 const p=start(s);cast(s,0);cast(s,1);cast(s,2);s.hand=[3,4];p.passing=true;C.advance();E.resolve('counter');
 assert.equal(s.hand.length,1);assert.equal(p.queue.length,0);
}
console.log('Continuous boosts, retained counters, keyword expiry, reductions and cast limits passed');
{
 const loot=card('Faithless Looting','Draw two cards, then discard two cards.\nFlashback {2}{R}');
 assert.equal(R.status(loot),'Partially automated');
 const s=seat([loot,land,body(),land]);start(s);s.lib=[1,2,3];cast(s,0);
 assert.equal(s.spent.length,3);assert.equal(s.lib.length,1);
}
{
 const s=seat([card('Beast Within','Destroy target permanent. Its controller creates a 3/3 green Beast creature token.','Instant')]);
 const b=seat([body()]);start(s,b);cast(b,0);cast(s,0,'resolve',{who:2,uid:0});
 assert.equal(b.field.length,1);assert(b.field[0].token);assert.equal(b.field[0].power,3);
}
console.log('Primary effect with manual flashback and CPU removal compensation passed');
