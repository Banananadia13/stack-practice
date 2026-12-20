const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:393,height:852},hasTouch:true,isMobile:true});
 page.setDefaultTimeout(6500);
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log('Page error',e.message)});
 const click=k=>page.click('[data-a="'+k+'"]');
 await page.goto('http://127.0.0.1:8765/');
 await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
 await page.context().setOffline(true);await page.reload();
 const solo=await page.evaluate(()=>{start(decks[0]);return JSON.stringify(g)});
 await click('home');await click('vp:new');
 const ids=await page.evaluate(()=>decks.map(d=>d.id));
 await page.selectOption('#vpDeck0',ids[2]);
 await click('vp:review:0');await page.waitForSelector('[data-a^="vp:edit"]');await click('vp:setup');
 await page.selectOption('#vpDeck1',ids[1]);await page.selectOption('#vpStyle','train');
 await click('vp:preset');await click('vp:start');await click('keep');
 await click('vp:table');await click('vp:plans');
 const option=page.locator('#vpPlan option').filter({hasText:'Birds of Paradise'}).first();
 await page.selectOption('#vpPlan',await option.getAttribute('value'));await click('vp:add');await click('close');await click('next');
 assert((await page.locator('#sheet').innerText()).includes('Birds of Paradise'));
 await click('vp:back');await click('draw');await click('next');await click('vp:result:resolve');
 await page.evaluate(()=>closePanel());
 await click('vp:seat:0');assert((await page.locator('#sheet').innerText()).includes('Birds of Paradise'));
 await page.click('#sheet [data-a=lifeSet]');await click('lifeStep:1:-5');await click('close');
 await page.reload();await click('vp:new');await click('vp:resume');
 assert.equal(await page.evaluate(()=>g.opponents[0]),35);
 assert.equal(await page.evaluate(()=>g.practice.seats[0].field.length),1);
 await page.evaluate(()=>closePanel());await click('home');
 assert.equal(await page.evaluate(()=>{start(decks[0]);return JSON.stringify(g)}),solo);
 assert.equal(await page.locator('#vpBar').count(),0);
 assert.deepEqual(errors,[]);console.log('Offline pod, scheduled encounter, response, life, reload and solo isolation passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
