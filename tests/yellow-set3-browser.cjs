const {chromium}=require(process.env.CROSSFORT_PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
(async()=>{
 const server=http.createServer((req,res)=>{const file=path.join(root,decodeURIComponent(req.url.split('?')[0]==='/'?'/index.html':req.url.split('?')[0]));try{res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':file.endsWith('.svg')?'image/svg+xml':'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CROSSFORT_CHROMIUM_PATH||chromium.executablePath(),args:['--no-sandbox','--disable-dev-shm-usage'],headless:true});
 try{
 for(const width of [1280,390,360]){
  const page=await browser.newPage({viewport:{width,height:width>500?900:844},isMobile:width<500,hasTouch:width<500});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  const idle=()=>page.waitForFunction(()=>!CFAppUI.snapshot().busy);
  await page.evaluate(()=>{showCatalog();selectCatalogColor('黄');setCatalogFilter('set','C003');});await idle();assert.equal(await page.locator('.catalogCard').count(),8);assert.equal(await page.getByText('光を求める者メシュルカ',{exact:true}).count(),1);
  await page.evaluate(()=>showDeckLibrary());await idle();await page.evaluate(()=>showDeckEditor());await idle();await page.evaluate(()=>{toggleEditorColor('黄');setEditorFilter('set','C003');});assert.equal(await page.locator('.deckEditCard').count(),8);
  for(const name of await page.locator('.deckEditName').allTextContents())await page.getByRole('button',{name:name+'を増やす',exact:true}).click();
  assert.equal(await page.evaluate(()=>totalDeckCards(editorCounts)),8);assert.equal(await page.locator('[data-card-name="シャマージの怨霊"]').count(),0);
  if(width<500)await page.setViewportSize({width:width===390?844:667,height:width===390?390:375});
  await page.evaluate(()=>{
   cpuTurn=async()=>{};startGame('黄','白','local','','','player');
   for(const s of ['player','enemy']){boardFor(s).fill(null);landmarkFor(s).fill(null);handFor(s).splice(0);}
   state.animating=false;state.mana=state.maxMana=10;state.enemyDefense.fill(1);state.playerLife=state.enemyLife=20;
   window.testCard=n=>{var t=cardTemplateByName(n);return cloneCard(t.row,t.color);};
   var landmark=testCard('失われた都シャマージ');landmark.deploymentCount=2;state.playerLandmarks[0]=landmark;state.playerBoard[4]=testCard('熱砂の遊撃兵');
   state.playerHand=[testCard('地下回廊の刺客'),testCard('太陽知らずの守衛')];state.selectedCard=-1;state.selectedSlot=-1;render();
  });
  await idle();assert.equal(await page.locator('#playerLandmarks .landmarkCounter').textContent(),'2/5');
  await page.locator('#playerHand .handCard').nth(1).click();await page.locator('#playerBoard .slot').nth(2).click();await page.locator('#playBtn').click();
  await page.waitForFunction(()=>!state.animating&&!handDrawBusy());
  assert.equal(await page.locator('#playerLandmarks .landmarkCounter').textContent(),'0/5');
  assert.equal(await page.evaluate(()=>state.playerHand[0].power),4);assert.equal(await page.evaluate(()=>state.enemyLife),15);assert.equal(await page.evaluate(()=>state.mana),6);assert.equal(await page.locator('#playerBoard .card').count(),2);
  await page.locator('#playerLandmarks .landmarkSlot').first().click();assert.match(await page.locator('#detailCard .detailText').textContent(),/現在のカウント：0\/5/);await page.evaluate(()=>hideCardDetail());
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.screenshot({path:`/tmp/crossfort-yellow-${width}.png`,fullPage:true});
  await page.evaluate(()=>{state.playerHand=[makeNamedToken('token_unit_shamaji_wraith')];state.selectedCard=-1;state.selectedSlot=-1;render();});
  await page.locator('#playerHand .handCard').first().click();await page.locator('#playerBoard .slot').nth(1).click();await page.locator('#playBtn').click();await page.waitForFunction(()=>!state.animating&&!handDrawBusy());
  assert.equal(await page.evaluate(()=>state.mana),5);assert.equal(await page.evaluate(()=>state.playerBoard[1]),null);assert.ok(await page.evaluate(()=>state.battleHistory.some(e=>e.text.includes('自身の効果で破壊'))));assert.deepEqual(errors,[]);
  console.log(`PASS ${width}px catalog, deck editor, actual UI placement, chain, counter detail, buff, token cost and no overflow`);await page.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
