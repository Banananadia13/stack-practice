const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const Table=require('../engine.js');
const nodes=new Map(),later=fn=>queueMicrotask(fn),tick=()=>new Promise(r=>setImmediate(r));
class Peer extends EventEmitter{
  constructor(id){
    super();this.id=id;nodes.set(id,this);this.channels=[];
    later(()=>{this.open=true;this.emit('open',id)});
  }
  connect(id,options){
    const other=nodes.get(id),a=new EventEmitter(),b=new EventEmitter();
    for(const [c,t,owner,remote] of [[a,b,this,other],[b,a,other,this]]){
      owner.channels.push(c);c.peer=remote.id;c.metadata=options.metadata;
      c.send=data=>{const copy=structuredClone(data);later(()=>t.emit('data',copy))};
      c.close=()=>{if(c.open){t.open=c.open=false;c.emit('close');t.emit('close')}};
    }
    later(()=>{a.open=b.open=true;other.emit('connection',b);b.emit('open');a.emit('open')});
    return a;
  }
  destroy(){nodes.delete(this.id);this.channels.forEach(c=>c.close())}
}
function device(name,code=''){
  const deck={id:'test',name,list:[{name:'Commander',commander:true},...Array.from({length:20},(_,i)=>({name:name+' secret '+i}))]};
  const store={},inputs={'#mpName':name,'#mpDeck':'test','#mpLife':40,'#mpCode':code};
  const ctx=vm.createContext({Table,Peer,reader:{},crypto,window:{Peer},location:{hash:''},setTimeout(){},setInterval(){},clearInterval(){},clearTimeout(){},
    sheet:{querySelectorAll:()=>[]},labels:{command:'Command',grave:'Graveyard',exile:'Exile'},esc:String,btn:(a,l,cl)=>'<button class="'+cl+'" data-a="'+a+'">'+l+'</button>',modal(title,html){ctx.html=html},toast(){},home(){},closePanel(){},render(){},resolveDeck(){},lookup:()=>deck,
    read:k=>structuredClone(store[k]),save:(k,v)=>store[k]=structuredClone(v),deck:null,g:null,undo:[],redo:[],magnifying:false,zoomMode:false,handMode:1,autoDraw:true,
    $:k=>k in inputs?{value:inputs[k]}:null,entry:id=>ctx.g.cards[id].token||deck.list[ctx.g.cards[id].ref],info:()=>({}),face:()=>'',change:fn=>{fn();ctx.window.Friends.publish()}});
  const src=fs.readFileSync(__dirname+'/../multiplayer.js','utf8');
  vm.runInContext(src.replace('return api;', 'return {get playing(){return api.playing},publish,handle,debug:()=>({session,room,pending,inbox,privateLook,me:me(),active:room&&active(),connect})};'),ctx);
  const f=ctx.window.Friends;
  return {ctx,f,debug:f.debug,click:a=>f.handle({dataset:{a:'mp:'+a}})};
}
(async()=>{
 const host=device('Host');host.click('create');await tick();
 const group=[host];
 for(let i=1;i<=3;i++){
   const guest=device('Friend'+i,host.debug().session.code);guest.click('join');await tick();
   assert.equal(host.debug().pending.size,1);host.click('approve:'+guest.debug().session.id);await tick();group.push(guest);
 }
 host.click('begin');await tick();
 for(const d of group){assert(d.f.playing);d.ctx.g.opening=false;d.f.publish()}
 await tick();
 for(const p of host.debug().room.players){assert.equal(p.state.hand,7);assert.equal(p.state.library,13)}
 assert(!JSON.stringify(host.debug().room).includes('secret'));
 const [h,a,b,c]=group,id=d=>d.debug().session.id;
 a.click('life:'+id(b)+':-5');c.click('life:'+id(b)+':-1');await tick();
 for(const d of group)assert.equal(d.debug().room.players.find(p=>p.id===id(b)).life,34);
 const card=a.ctx.g.hand[0];Table.move(a.ctx.g,card,'board');a.f.publish();await tick();
 b.click('ask:'+id(a)+':'+card+':board:goad');await tick();a.click('yes:0');await tick();
 assert.equal(a.ctx.g.cards[card].goad,id(b));
 b.ctx.prompt=()=>2;b.click('reveal:'+id(a));await tick();a.click('yes:0');await tick();
 assert.equal(b.debug().privateLook.cards.length,2);assert(!c.debug().privateLook&&!host.debug().privateLook);
 const nextCard=b.debug().privateLook.cards[0].id;
 b.click('ask:'+id(a)+':'+nextCard+':hand:cast');await tick();a.click('yes:0');await tick();
 assert(a.ctx.g.exile.includes(nextCard));assert.equal(b.debug().inbox[0].op,'receive');
 b.click('yes:0');await tick();
 assert.equal(b.ctx.g.cards[b.ctx.g.board.at(-1)].borrowed,'Friend1');
 b.ctx.prompt=()=>3;b.click('damage:'+id(a));await tick();
 for(const d of group)assert.equal(d.debug().room.players.find(p=>p.id===id(a)).life,37);
 a.ctx.prompt=()=>'Draw two';a.click('stack');await tick();
 c.click('resolve:'+c.debug().room.stack[0].id);await tick();
 assert(group.every(d=>!d.debug().room.stack.length));
 const current=group.find(d=>d.debug().me===d.debug().active);
 current.click('phase');await tick();assert(group.every(d=>d.debug().room.phase===1));
 current.click('pass');await tick();assert(group.every(d=>d.debug().room.turn===2));
 const old=c.ctx.g.hand.join();c.click('pause');await tick();c.click('resume');await tick();
 assert.equal(c.ctx.g.hand.join(),old);assert.equal(c.debug().room.turn,2);
 const types=['Land','Artifact','Artifact Creature — Construct','Sorcery // Land'];
 const ids=a.ctx.g.hand.slice(0,4);
 a.ctx.info=i=>({type:types[ids.indexOf(i)]||''});
 for(const i of ids)Table.move(a.ctx.g,i,'board');
 a.ctx.g.cards[ids[2]].tapped=true;
 a.ctx.g.cards[ids[3]].flip=true;
 a.f.publish();await tick();
 b.click('board:'+id(a));
 const html=b.ctx.html;
 const positions=['Creatures · 1',a.ctx.entry(ids[2]).name,'Other permanents · 2',a.ctx.entry(ids[1]).name,'Lands · 2',a.ctx.entry(ids[0]).name,a.ctx.entry(ids[3]).name,'Command · 1'].map(k=>html.indexOf(k+'<'));
 assert(positions.every((n,i)=>n>=0&&(!i||n>positions[i-1])),positions.join(','));
 assert(html.includes('mpTapped'));
 b.click('inspect:'+id(a)+':'+ids[2]);assert(b.ctx.html.includes('Goad'));
 b.click('board:'+id(c));assert(b.ctx.html.includes('Creatures · 0'));
 console.log('Opponent rows, flipped land, tapped creature, inspect and player switching passed.');
 console.log('Four devices, admission, privacy, concurrent life, goad, private reveal, cast request, turn pass and resume passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
