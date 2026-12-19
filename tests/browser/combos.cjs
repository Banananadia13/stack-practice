const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:393,height:852},hasTouch:true,isMobile:true});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log('Page error',e.message)});
 page.on('requestfailed',r=>{if(r.url().includes('spellbook'))console.log(r.url(),r.failure())});
 await page.route('https://*.scryfall.com/**',r=>r.abort());
 await page.goto('http://localhost:8765/');
 await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
 await page.reload();
 for(let i=0;i<4;i++){
   await page.evaluate(i=>start(decks[i]),i);
   await page.click('.comboToggle');
   await page.click('[data-a=comboSync]');
   await page.waitForFunction(()=>document.querySelector('.comboError')||document.querySelector('#comboMenu')?.textContent.includes('Saved offline'),null,{timeout:110000});
   console.log(await page.locator('#comboMenu').innerText());
   assert.equal(await page.locator('.comboError').count(),0);
   await page.click('[data-a=close]');
 }
 await page.context().setOffline(true);
 await page.reload();
 await page.evaluate(()=>start(decks[0]));
 await page.click('[data-a=more]');await page.click('[data-a=comboMenu]');
 await page.waitForSelector('[data-a=comboSwitch]');
 await page.click('[data-a=comboSwitch]');
 await page.evaluate(()=>{g.opening=false;while(g.library.length)Table.move(g,g.library[0],'hand');render()});
 const piece=page.locator('.inhand.comboGlow').first();
 const id=await piece.getAttribute('data-id');
 await piece.click();assert(await page.locator('details[open]').count());
 await page.click('[data-a=close]');
 await page.evaluate(id=>change(()=>Table.move(g,+id,'board')),id);
 await page.click('.permanent.comboGlow');assert(await page.locator('details[open]').count());
 await page.click('[data-a=close]');await page.click('.comboToggle');await page.click('.permanent');
 assert(await page.locator('.permanent.tapped').count());assert.deepEqual(errors,[]);
 console.log('Offline reload, hand and battlefield hints, tap restoration passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
