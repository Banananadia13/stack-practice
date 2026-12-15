// Run the app's pointer handlers with a simulated touch and a scrolled mat.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/../table.js','utf8');
const pan={scrollLeft:50,scrollTop:30,step:170},app={},handlers=[],timers=new Map();
const g={board:[1],hand:[],cards:{1:{}}};
const surface={getBoundingClientRect:()=>({left:10-pan.scrollLeft,top:54-pan.scrollTop})};
const card={dataset:{id:'1'},classList:{add(){},remove(){},contains:()=>true},
  setPointerCapture(){},cloneNode:()=>({style:{},remove(){}}),
  closest:k=>k==='#pan'?pan:card};
let tapped=0,opened=0,read=0;
const context=vm.createContext({app,g,performance,reader:{},sheet:{},magnifying:false,
  document:{addEventListener:(name,f)=>handlers.push(f),body:{append(){}},
    elementFromPoint:()=>({closest:()=>({id:'mat',classList:{add(){}}})})},
  setTimeout:(f,t)=>{timers.set(t,f);return t},clearTimeout:t=>timers.delete(t),
  $:k=>({'#pan':pan,'#surface':surface})[k],
  change:f=>f(),doAction:()=>tapped++,inspect:()=>opened++,magnify:()=>read++});
vm.runInContext(source.slice(source.indexOf('let drag,blockClick'),source.lastIndexOf('\nhome();')),context);
const e={target:card,isPrimary:true,button:0,pointerType:'touch',clientX:150,clientY:180};
const moved={...e,clientX:90,clientY:100};
function click(){
  let stopped=false;
  for(const f of handlers)if(!stopped)f({...e,stopPropagation:()=>stopped=true});
}
app.onpointerdown(e);app.onpointermove(moved);app.onpointerup(moved);click();
assert.deepEqual([pan.scrollLeft,pan.scrollTop,tapped,timers.size],[110,110,0,0]);
app.onpointerdown(e);app.onpointerup(e);click();assert.equal(tapped,1);
app.onpointerdown(e);timers.get(220)();app.onpointermove(moved);app.onpointerup(moved);click();
assert.deepEqual([...g.cards[1].xy],[190/170,156/170,1]);assert.equal(tapped,1);
app.onpointerdown(e);timers.get(620)();app.onpointerup(e);click();assert.equal(opened,1);
context.magnifying=true;
app.onpointerdown(e);app.onpointermove(moved);app.onpointerup(moved);click();
assert.deepEqual([pan.scrollLeft,pan.scrollTop,read,tapped],[170,190,0,1]);
app.onpointerdown(e);app.onpointercancel();assert.equal(timers.size,0);
console.log('Touch pan, tap, hold, magnifier suppression and scrolled drag checks passed.');

// Verify the real viewport calculations with a fixed phone toolbar.
const board={board:Array.from({length:24},(_,i)=>i+1),cards:{}};
const children=board.board.map(id=>{
  board.cards[id]={};
  return {dataset:{id},style:{}};
});
const field={clientWidth:375,clientHeight:540,scrollLeft:0,scrollTop:0,style:{}};
const nodes={'#pan':field,'#surface':{children,style:{}},'#mat .bar':{offsetTop:4,offsetHeight:46},
  '.scrollX':{style:{}},'.scrollY':{style:{}}};
const viewport=vm.createContext({Table:require('../engine.js'),g:board,size:1,$:k=>nodes[k],
  entry:()=>({name:'Island'}),info:()=>({type:'Basic Land'}),read:()=>true});
vm.runInContext(source.slice(source.indexOf('function arrange('),source.indexOf("window.addEventListener('resize'")),viewport);
viewport.arrange({x:0,y:0,ids:new Set(board.board.slice(0,-1))});
assert(field.scrollLeft>0&&field.scrollTop>0);
assert.equal(field.style.top,'53px');
const view={x:68,y:101,ids:field.boardIds};
board.cards[7].tapped=true;
viewport.arrange(view);
assert.deepEqual([field.scrollLeft,field.scrollTop],[68,101]);
console.log('Play reveal and viewport retention passed.');
