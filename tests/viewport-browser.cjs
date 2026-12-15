const {chromium}=require(process.env.CROSSFORT_PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),sizes=[[390,844],[768,1024],[1920,1080],[2560,1440],[3840,2160],[1440,2560]];
(async()=>{
 const server=http.createServer((req,res)=>{try{const file=path.join(root,decodeURIComponent(req.url.split('?')[0]==='/'?'index.html':req.url.split('?')[0]));res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CROSSFORT_CHROMIUM_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const results=[];
 try{for(let [width,height] of sizes){
  const mobile=width<500,page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://fonts.googleapis.com/**',r=>r.abort());await page.goto(`http://127.0.0.1:${server.address().port}`);
  const idle=()=>page.waitForFunction(()=>!CFAppUI.snapshot().busy);await page.waitForFunction(()=>!!window.CFViewport);await page.evaluate(()=>CFAppUI.whenImagesReady);await idle();
  async function noHorizontal(){assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);}
  async function contained(selector){const r=await page.locator(selector).boundingBox();assert.ok(r&&r.x>=-1&&r.y>=-1&&r.x+r.width<=width+1&&r.y+r.height<=height+1,selector+' outside viewport '+JSON.stringify(r));return r;}
  await page.evaluate(()=>setViewMode('full'));await page.waitForTimeout(80);await contained('#homeNav');await noHorizontal();
  if(!mobile)assert.ok((await page.locator('#appContent').boundingBox()).width>=width*.95);
  // The shop remains the current coming-soon toast; no invented shop inventory.
  await page.locator('[data-app-nav=shop]').click();assert.match(await page.locator('#homeToast').textContent(),/ショップ/);
  await page.locator('[aria-label="設定"]').click();const full=page.locator('#fullscreenButton');
  if(await full.isEnabled()){await full.click();await page.waitForFunction(()=>!!document.fullscreenElement);assert.equal(await full.textContent(),'全画面表示を解除');await full.click();await page.waitForFunction(()=>!document.fullscreenElement);}
  await page.getByRole('button',{name:'閉じる',exact:true}).click();
  await page.locator('[data-app-nav=battle]').click();await idle();await noHorizontal();await page.locator('[data-battle-menu-mode=custom]').click();await idle();await noHorizontal();assert.equal(await page.locator('#startScreen').isVisible(),true);
  await page.evaluate(()=>showBattleMenu());await idle();await page.locator('[data-battle-menu-mode=cpu]').click();await idle();await noHorizontal();assert.equal(await page.locator('#cpuSetupScreen').isVisible(),true);
  await page.evaluate(()=>showBattleMenu());await idle();await page.locator('[data-battle-menu-mode=player]').click();await idle();assert.equal(await page.locator('#lanScreen').isVisible(),true);await noHorizontal();
  await page.evaluate(()=>showHome());await idle();await page.locator('[data-app-nav=catalog]').click();await idle();assert.equal(await page.locator('#homeNav').isVisible(),false);
  await page.evaluate(()=>{selectCatalogColor('黄');setCatalogFilter('set','C003');});assert.equal(await page.locator('.catalogCard').count(),8);assert.ok((await page.locator('.catalogCardName').allTextContents()).includes('石畳の下より'));await noHorizontal();
  const columns=await page.locator('.catalogGrid').evaluate(n=>getComputedStyle(n).gridTemplateColumns.split(' ').length);if(width>=1920)assert.ok(columns>5,'catalog must add columns on large displays');
  const catalogCard=await page.locator('.catalogCard').first().boundingBox();if(!mobile)assert.ok(Math.abs(catalogCard.width/catalogCard.height-5/7)<.02,'catalog aspect ratio');
  await page.evaluate(()=>showDeckLibrary());await idle();await page.evaluate(()=>showDeckEditor());await idle();await page.evaluate(()=>{toggleEditorColor('黄');setEditorFilter('set','C003');});assert.equal(await page.locator('.deckEditCard').count(),8);await page.locator('#editorSearch').fill('光を求める者メシュルカ');assert.equal(await page.locator('.deckEditCard').count(),1);await noHorizontal();
  await page.evaluate(()=>showSeason1Hub());await idle();await noHorizontal();await page.evaluate(()=>openSeasonStory('prologue'));await idle();await contained('#seasonStoryScreen .storyFrame');if(!mobile)assert.ok((await page.locator('#seasonStoryScreen .storyFrame').boundingBox()).width>=width*.95);assert.equal(await page.locator('#homeNav').isVisible(),false);await noHorizontal();await page.evaluate(()=>{seasonScores.last={id:'viewport-test',total:1234,battles:[],clearBonus:0,legacy:true};showSeason1Outcome('failed');});await idle();await noHorizontal();
  if(width<height){[width,height]=[height,width];await page.setViewportSize({width,height});}
  // Full board evidence, including all newly renamed cards and an eight-card hand.
  await page.evaluate(()=>{
   cpuTurn=async()=>{};window.card=n=>{var t=cardTemplateByName(n);return cloneCard(t.row,t.color);};
   window.viewportFixture=function(){startGame('黄','白','local','','','enemy');state.playerTurn=true;state.mana=state.maxMana=10;state.enemyMana=state.enemyMaxMana=10;state.playerLife=state.enemyLife=20;state.animating=false;state.selectedCard=state.selectedSlot=-1;state.playerLandmarks.fill(null);state.enemyLandmarks.fill(null);state.playerBoard.fill(null);state.enemyBoard.fill(null);state.playerHand=['石畳の下より','光を求める者メシュルカ','地底に息づく抵抗','砂漠の伏兵','失われた都シャマージ','地下回廊の刺客','太陽知らずの守衛','熱砂の遊撃兵'].map(card);state.enemyHand=[];state.enemyDefense.fill(1);render();};viewportFixture();
   state.playerBoard=['光を求める者メシュルカ','太陽知らずの守衛','熱砂の遊撃兵','地下回廊の刺客','砂漠の伏兵'].map(card);state.enemyBoard=['王国の重装歩兵','農民','王室近衛兵','宮殿の騎士','クロスフォート兵'].map(card);state.playerLandmarks[0]=card('失われた都シャマージ');render();
  });await idle();await page.waitForTimeout(120);
  await noHorizontal();assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),true);
  for(const selector of ['#topBattleHud','#playerBoard','#enemyBoard','#playerLandmarks','#endBtn','#playerHand'])await contained(selector);
  const game=await contained('#gameScreen'),boardCard=await page.locator('#playerBoard .card').first().boundingBox();
  if(!mobile){assert.ok(game.width>=width*.98);assert.ok(boardCard.width>boardCard.height,'battle unit card is landscape');}
  const folder=process.env.CROSSFORT_EVIDENCE_DIR||'/tmp/crossfort-viewport';fs.mkdirSync(folder,{recursive:true});await page.screenshot({path:path.join(folder,`battle-${width}x${height}.png`)});if(width===2560)await page.screenshot({path:path.join(folder,'battle-2560x1440.jpg'),type:'jpeg',quality:90});
  await page.locator('#playerBoard .card').first().evaluate(n=>showCardDetail(state.playerBoard[0]));await contained('#detailCard');await page.evaluate(()=>hideCardDetail());
  // Real pointer placement in the scaled grid, not a direct call to the effect engine.
  await page.evaluate(()=>{viewportFixture();state.playerHand=[card('クロスフォート兵')];render();});await idle();
  const hand=await page.locator('#playerHand .handCard').first().boundingBox(),slot=await page.locator('#playerBoard .slot').nth(2).boundingBox();
  const cdp=mobile?await page.context().newCDPSession(page):null;
  async function down(x,y){if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});else{await page.mouse.move(x,y);await page.mouse.down();}}
  async function move(x,y){if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y,id:1}]});else await page.mouse.move(x,y,{steps:5});}
  async function up(){if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.mouse.up();}
  await down(hand.x+hand.width/2,hand.y+hand.height/2);await move(hand.x+hand.width/2,hand.y+hand.height/2-24);await page.waitForFunction(()=>!!handDrag);await move(slot.x+slot.width/2,slot.y+slot.height/2);await page.waitForTimeout(120);assert.equal(await page.evaluate(()=>handDrag.lane),2);if(!mobile){const target=await page.evaluate(()=>placementTarget('player',2,state.playerHand[0]));const ghost=await page.locator('.handDragGhost').boundingBox();assert.ok(target.width>target.height);assert.ok(Math.abs(ghost.width-target.width)<4,'magnet uses the card bounds inside the lane');}await up();await page.waitForFunction(()=>!state.animating&&!handDrag&&!handDrawBusy());assert.equal(await page.evaluate(()=>state.playerBoard[2].name),'クロスフォート兵');assert.equal(await page.evaluate(()=>state.mana),8);
  // Target selection and combat effects stay tied to the post-layout rectangles.
  await page.evaluate(()=>{state.playerBoard[2].canAttack=true;render();});await page.locator('#playerBoard .card').click();await page.waitForFunction(()=>!state.animating);assert.equal(await page.evaluate(()=>state.enemyLife),18);
  await page.evaluate(()=>{state.playerHand=[card('石畳の下より')];state.enemyBoard[1]=card('農民');render();});await page.locator('#playerHand .handCard').click();await page.locator('#playBtn').click();await page.waitForFunction(()=>!!state.targetRequest);await page.locator('#enemyBoard .slot').nth(1).click();await page.waitForFunction(()=>!state.animating&&!handDrawBusy());assert.equal(await page.evaluate(()=>state.enemyBoard[1]),null);assert.equal(await page.evaluate(()=>state.playerHand[0].name),'シャマージの怨霊');
  // Resizing recalculates layout, cancels a held drag and keeps the same match state.
  const life=await page.evaluate(()=>state.enemyLife);const held=await page.locator('#playerHand .handCard').boundingBox();await down(held.x+held.width/2,held.y+held.height/2);await move(held.x+held.width/2,held.y+held.height/2-24);await page.waitForFunction(()=>!!handDrag);await page.setViewportSize({width:Math.max(640,Math.floor(width*.8)),height:Math.max(300,Math.floor(height*.8))});await page.waitForTimeout(120);assert.equal(await page.evaluate(()=>!!handDrag),false);await up();await page.setViewportSize({width,height});await page.waitForTimeout(120);assert.equal(await page.evaluate(()=>state.enemyLife),life);await contained('#endBtn');
  for(const win of [true,false]){await page.evaluate(win=>finish(win,'表示確認'),win);await contained('#resultModal .modalBox');await noHorizontal();await page.evaluate(()=>viewportFixture());await idle();}
  assert.deepEqual(errors,[]);results.push({width,height,columns,battleWidth:game.width,cardWidth:boardCard.width,cardHeight:boardCard.height,passed:true});console.log(`PASS ${width}x${height}: menus, fullscreen, catalog ${columns} columns, deck/event/shop/results, no battle scroll, card ratio, drag/magnet, attack, spell target, resize`);await page.close();
 }
 fs.writeFileSync(process.env.CROSSFORT_VIEWPORT_RESULTS||'/tmp/crossfort-viewport-results.json',JSON.stringify(results,null,2)+'\n');
 }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
