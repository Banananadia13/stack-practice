const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const press=(page,key)=>page.click('[data-a="mp:'+key+'"]');
const errors=[];
async function open(browser,name){
 const p=await browser.newPage({viewport:{width:393,height:852},hasTouch:true,isMobile:true});
 p.setDefaultTimeout(15000);
 p.on('pageerror',e=>{console.error(name,e.message);errors.push(e.message)});
 p.on('console',msg=>{if(msg.text().startsWith('RTC'))console.log(name,msg.text())});
 await p.addInitScript(()=>{
   window.RTCPeerConnection=class extends RTCPeerConnection{
     constructor(opts){
       super(opts);
       for(const k of ['iceconnectionstatechange','connectionstatechange','datachannel'])this.addEventListener(k,()=>console.log('RTC',k,this.iceConnectionState,this.connectionState));
       this.addEventListener('icecandidate',e=>console.log('RTC candidate',e.candidate?.type,e.candidate?.address?.endsWith('.local')));
     }
   };
   for(const k of ['send','close']){
     const original=RTCDataChannel.prototype[k];
     RTCDataChannel.prototype[k]=function(...a){console.log('RTC',k,this.readyState,a[0]?.byteLength);return original.apply(this,a)};
   }
 });
 await p.goto('http://127.0.0.1:8765/');
 await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
 await p.context().setOffline(true);
 await p.reload();
 await p.route('**/*',route=>route.abort());
 await p.context().setOffline(false);
 await press(p,'setup');await press(p,'local');
 await p.fill('#mpName',name);
 await press(p,name==='Host'?'host':'guest');
 return p;
}
async function transfer(from,to){
 await from.waitForSelector('#lanQR');
 const code=await from.evaluate(()=>{
  const c=document.querySelector('#lanQR');
  return jsQR(c.getContext('2d').getImageData(0,0,c.width,c.height).data,c.width,c.height)?.data;
 });
 assert(code?.startsWith('SP1'));
 console.log('Decoded QR',code.slice(0,4),code.length);
 await to.click('summary');await to.fill('#lanText',code);await press(to,'lan:paste');
}
async function pair(h,g,resume=false){
 await press(h,'pair');await transfer(h,g);await transfer(g,h);
 if(!resume)await h.click('[data-a^="mp:approve:"]');
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const [h,a,b]=await Promise.all(['Host','Alex','Sam'].map(n=>open(browser,n)));
 await pair(h,a);await pair(h,b);
 await press(h,'begin');
 for(const p of [h,a,b])await p.click('[data-a=keep]');
 await a.click('[data-a="life:-1"]');
 await h.waitForFunction(()=>document.querySelector('#mpBar').innerText.includes('39'));
 await b.click('#mpBar button:has-text("Alex")');
 b.once('dialog',d=>d.accept('2'));
 await b.click('[data-a^="mp:reveal:"]');
 await a.waitForSelector('.mpMain:has-text("1")');
 await press(a,'control');await press(a,'yes:0');
 await b.waitForSelector('.mpMain:has-text("1")');
 await press(b,'control');await press(b,'look');
 assert.equal(await b.locator('[data-a^="mp:private:"]').count(),2);
 await press(h,'control');assert.equal(await h.locator('[data-a="mp:look"]').count(),0);
 await h.click('[data-a=close]');
 console.log('Three offline sessions, shared life and encrypted private reveal passed');
 const old=await a.evaluate(()=>g.hand.join());
 await press(a,'control');await press(a,'pause');await press(a,'setup');await press(a,'local');await press(a,'resumeLocal');
 await press(h,'control');await pair(h,a,true);
 await a.waitForSelector('#mpBar');
 assert.equal(await a.evaluate(()=>g.hand.join()),old);
 assert.deepEqual(errors,[]);console.log('Saved guest reconnect passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
