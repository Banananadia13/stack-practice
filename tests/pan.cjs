// Run the app's pointer handlers with a simulated touch and a scrolled mat.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/../table.js','utf8');
const pan={board:{positions:new Map([[1,[150,140]]])},zoom:1,getBoundingClientRect:()=>({left:0,top:54}),scrollLeft:50,scrollTop:30,step:170},app={addEventListener(k,f){this[k]=f}},handlers=[],timers=new Map();
const g={board:[1],hand:[],cards:{1:{}}};
const surface={getBoundingClientRect:()=>({left:10-pan.scrollLeft,top:54-pan.scrollTop})};
const card={dataset:{id:'1'},classList:{add(){},remove(){},contains:()=>true},
  setPointerCapture(){},cloneNode:()=>({style:{},remove(){}}),
  closest:k=>k==='#pan'?pan:card};
let tapped=0,opened=0,read=0;
const context=vm.createContext({app,g,window:{addEventListener(k,f){app[k]=f}},performance,reader:{},sheet:{},magnifying:false,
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
app.onpointerdown(e);timers.get(380)();app.onpointermove(moved);app.onpointerup(moved);click();
assert.deepEqual([...g.cards[1].xy],[190/170,156/170,1]);assert.equal(tapped,1);
app.onpointerdown(e);timers.get(720)();app.onpointerup(e);click();assert.equal(opened,1);
context.magnifying=true;
app.onpointerdown(e);app.onpointermove(moved);app.onpointerup(moved);click();
assert.deepEqual([pan.scrollLeft,pan.scrollTop,read,tapped],[170,190,0,1]);
app.onpointerdown(e);app.onpointercancel();assert.equal(timers.size,0);
console.log('Touch pan, tap, hold, magnifier suppression and scrolled drag checks passed.');

const saved={},zooms=[];
Object.assign(context,{size:1,save:(k,v)=>saved[k]=v,setZoom:(v,animate,focus)=>{context.size=v;zooms.push({v,focus})}});
context.magnifying=false;
const first={...e,pointerId:1},second={...e,isPrimary:false,pointerId:2,clientX:250};
app.pointerdown(first);app.onpointerdown(first);app.pointerdown(second);app.onpointerdown(second);
assert.equal(timers.size,0);
app.pointermove({...second,clientX:300});
assert.equal(zooms.length,0);
app.pointerup(first);app.onpointerup(first);click();
app.pointerup(second);app.onpointerup(second);click();
assert.deepEqual([tapped,opened,saved.size],[1,1,undefined]);
context.setZoomMode(true);
app.pointerdown(first);app.onpointerdown(first);
assert.equal(timers.size,0);
app.pointerup(first);app.onpointerup(first);click();
assert.equal(tapped,1);
app.pointerdown(first);app.onpointerdown(first);app.pointerdown(second);app.onpointerdown(second);
app.pointermove({...second,clientX:256});
assert.equal(zooms.length,0);
app.pointermove({...second,clientX:300});
assert.equal(zooms[0].v,1.5);
assert.equal(zooms[0].focus.id,1);
app.pointerup(second);app.onpointerup(second);app.pointerup(first);app.onpointerup(first);click();
assert.equal(saved.size,1.5);
assert.equal(tapped,1);assert.equal(opened,1);
context.setZoomMode(false);
app.pointerdown(first);app.onpointerdown(first);app.pointerup(first);app.onpointerup(first);click();
assert.equal(tapped,2);
app.pointerdown(first);app.onpointerdown(first);app.pointerdown(second);app.onpointerdown(second);
app.pointermove({...second,clientX:370});
app.pointercancel(second);app.pointerup(first);app.onpointerup(first);click();
assert.equal(zooms.length,1);
assert.equal(tapped,2);
assert.equal(saved.size,1.5);
console.log('Default zoom lock, two-finger cancellation, zoom mode, pinch threshold and return to play passed.');

// Verify the real viewport calculations with a fixed phone toolbar.
const board={board:Array.from({length:24},(_,i)=>i+1),cards:{}};
const children=board.board.map(id=>{
  board.cards[id]={};
  return {dataset:{id},style:{}};
});
const field={clientWidth:375,clientHeight:540,scrollLeft:0,scrollTop:0,style:{}};
const nodes={'#pan':field,'#surface':{children,style:{}},'#mat .bar':{offsetTop:4,offsetHeight:46},
  '.scrollX':{style:{}},'.scrollY':{style:{}}};
const viewport=vm.createContext({Table:require('../engine.js'),autoFit:false,syncZoom(){},g:board,size:1,$:k=>nodes[k],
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


// Run the zoom controls against a crowded phone viewport.
Object.assign(viewport,{save:(k,v)=>saved[k]=v,matchMedia:()=>({matches:true})});
vm.runInContext(source.slice(source.indexOf('function anchorAt'),source.indexOf("app.addEventListener('pointerdown'")),viewport);
vm.runInContext(source.slice(source.indexOf('function setZoom'),source.indexOf('function arrange(')),viewport);
const snapshot=JSON.stringify(board);
viewport.setZoom(1.4);
assert.equal(saved.size,1.4);
viewport.setZoom(1.4,true,null,true);
assert.equal(saved.autoFit,true);
assert.equal(saved.size,1.4);
assert.equal(field.board.width,375);
assert.equal(field.board.height,540);
viewport.setZoom(1.4);
assert.equal(saved.autoFit,false);
assert.equal(field.zoom,1.4);
viewport.setZoom(1);
assert.equal(saved.size,1);
assert.equal(JSON.stringify(board),snapshot);
console.log('Auto-fit toggle, zoom reset and game state preservation passed.');

// A long press opens the dialog before lift. The release may go to the
// dialog instead of the app. The next touch uses a fresh iOS pointer ID.
Object.assign(context,{esc:s=>s,ib:()=>'',sheet:{
  open:false,showModal(){this.open=true},close(){this.open=false},
  querySelector:()=>({}),addEventListener(){},getBoundingClientRect:()=>({left:20,right:300,top:20,bottom:250})
}});
vm.runInContext(source.slice(source.indexOf('const modal='),source.indexOf('function ask('))+
  "inspect=()=>modal('Card','Actions');",context);
for(let i=0;i<4;i++){
  const hold={...first,pointerId:10+i*3};
  app.pointerdown(hold);app.onpointerdown(hold);
  timers.get(720)();
  assert(context.sheet.open);
  if(i%2)context.sheet.onclick({target:context.sheet,clientX:0,clientY:0});
  else context.closePanel();
  assert(!context.sheet.open);
  const swipe={...hold,pointerId:hold.pointerId+1};
  const left=pan.scrollLeft,top=pan.scrollTop,count=tapped;
  app.pointerdown(swipe);app.onpointerdown(swipe);
  app.onpointermove({...swipe,clientX:120,clientY:160});
  app.pointerup(swipe);app.onpointerup(swipe);click();
  assert.equal(pan.scrollLeft,left+30,'Can scroll after closing a card menu');
  assert.equal(pan.scrollTop,top+20);
  assert.equal(tapped,count);
  const tap={...hold,pointerId:hold.pointerId+2};
  app.pointerdown(tap);app.onpointerdown(tap);app.pointerup(tap);app.onpointerup(tap);click();
  assert.equal(tapped,count+1,'Can tap after closing a card menu');
}
console.log('Repeated menu dismissal with missing pointer releases passed.');
const lost={...first,pointerId:33},fresh={...first,pointerId:34};
app.pointerdown(lost);app.onpointerdown(lost);
app.pointerdown(second);app.onpointerdown(second);
const prior=tapped;
app.pointerdown(fresh);app.onpointerdown(fresh);
app.pointerup(fresh);app.onpointerup(fresh);click();
assert.equal(tapped,prior+1);
assert.equal(vm.runInContext('fingers.size',context),0);
console.log('A new primary touch recovers from an interrupted multi-touch gesture.');
