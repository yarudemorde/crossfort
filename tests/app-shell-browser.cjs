const {chromium}=require(process.env.CROSSFORT_PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
(async()=>{
 const server=http.createServer((req,res)=>{const file=path.join(root,decodeURIComponent(req.url.split('?')[0]==='/'?'/index.html':req.url.split('?')[0]));try{res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.webp')?'image/webp':file.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CROSSFORT_CHROMIUM_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{for(const [width,height] of [[320,640],[390,844],[430,932],[1280,900]]){
  const page=await browser.newPage({viewport:{width,height},isMobile:width<500,hasTouch:width<500}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://fonts.googleapis.com/**',r=>r.abort());await page.goto(`http://127.0.0.1:${server.address().port}`);await page.waitForFunction(()=>window.CFAppUI&&CFAppUI.ready);
  const idle=()=>page.waitForFunction(()=>!CFAppUI.snapshot().busy);await page.evaluate(()=>CFAppUI.whenImagesReady);
  async function rect(id){return page.locator(id).evaluate(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};});}
  const nav=await rect('#homeNav'),bg=await rect('#appBackdrop');assert.equal(await page.locator('#appFrame').count(),0);
  assert.equal(await page.evaluate(()=>Promise.all([...document.querySelectorAll('#homeNav img')].map(img=>img.decode())).then(()=>document.querySelectorAll('#homeNav img').length)),5);assert.equal(await page.locator('#appBackdrop').evaluate(n=>getComputedStyle(n).position),'fixed');assert.equal(await page.locator('#appBackdrop').evaluate(n=>getComputedStyle(n,'::before').opacity),'0.28');assert.equal(await page.locator('#appContent > .appPage').count(),11);
  await page.evaluate(()=>{const d=CFLanCore.starterDeck('黄',CFLanCore.catalogFromPools(CARD_POOLS,CARD_IDS));d.id='shell-deck';d.name='共通UI確認';savedDecks=[d];persistSavedDecks();window.beforeDecks=localStorage.getItem('crossfort_decks_v1');window.beforeSeason=localStorage.getItem(SEASON1_KEY);window.beforeProfile=localStorage.getItem(PROFILE_KEY);cpuTurn=async()=>{};});
  for(const [name,screen] of [['deck','deckLibraryScreen'],['battle','battleMenuScreen'],['home','homeScreen']]){
   await page.locator(`[data-app-nav=${name}]`).click();await idle();
   assert.equal(await page.evaluate(()=>CFAppUI.snapshot().current),screen);
   assert.deepEqual(await rect('#homeNav'),nav);assert.deepEqual(await rect('#appBackdrop'),bg);
   assert.equal(await page.locator(`[data-app-nav=${name}]`).getAttribute('aria-current'),'page');
   assert.equal(await page.locator('#homeNav [aria-current=page]').count(),1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  for(const mode of ['mobile','pc','full','auto']){
   await page.evaluate(mode=>setViewMode(mode),mode);await page.waitForFunction(fluid=>document.documentElement.dataset.fluidLayout===String(fluid),width>=601&&mode!=='mobile');const modeNav=await rect('#homeNav');
   assert.equal(modeNav.y+modeNav.height,height);
   await page.locator('[data-app-nav=catalog]').click();await idle();
   assert.equal(await page.locator('#homeNav').isVisible(),false);
   assert.equal(await page.locator('#appContent').evaluate(el=>getComputedStyle(el).paddingBottom),'16px');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.locator('.catalogBack').click();await idle();assert.deepEqual(await rect('#homeNav'),modeNav);
  }
  // Keyboard navigation moves focus to the destination without outlining the entire page.
  const battleButton=page.locator('[data-app-nav=battle]');await battleButton.focus();
  await page.keyboard.press('Tab');assert.equal(await page.locator('[data-app-nav=catalog]').evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
  await page.keyboard.press('Shift+Tab');await page.keyboard.press('Enter');await idle();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'battleMenuScreen');
  assert.equal(await page.locator('#battleMenuScreen').evaluate(el=>getComputedStyle(el).outlineStyle),'none');
  await page.evaluate(()=>showHome());await idle();
  await page.evaluate(()=>{showBattleMenu();showCpuMatch();showCatalog();showDeckLibrary();});await idle();assert.equal(await page.evaluate(()=>CFAppUI.snapshot().current),'deckLibraryScreen');assert.equal(await page.locator('#appContent > .appPage:visible').count(),1);
  await page.evaluate(()=>{showHome();showCatalog();showHome();});await idle();assert.equal(await page.evaluate(()=>CFAppUI.snapshot().current),'homeScreen');assert.equal(await page.evaluate(()=>CFAppUI.open('unknown-screen',()=>{throw Error('must not run');})),false);
  await page.evaluate(()=>showBattleMenu());await idle();await page.locator('[data-battle-menu-mode=cpu]').click();assert.equal(await page.evaluate(()=>CFAppUI.snapshot().direction),'forward');assert.equal(await page.evaluate(()=>document.getElementById('homeNav').getAnimations().length),0);await idle();await page.locator('#cpuSetupScreen .battleMenuBack').click();assert.equal(await page.evaluate(()=>CFAppUI.snapshot().direction),'back');await idle();
  await page.locator('[data-app-nav=catalog]').click();await idle();await page.evaluate(()=>selectCatalogColor('赤'));await page.locator('#catalogSetFilter').selectOption('C003');await page.locator('#catalogTypeFilter').selectOption('ユニット');await page.evaluate(()=>{window.catalogFirst=$('catalogGrid').firstChild;window.scrollTo(0,Math.min(420,document.documentElement.scrollHeight-innerHeight));window.catalogTop=scrollY;});assert.equal(await page.locator('#homeNav').isVisible(),false);
  await page.locator('.catalogBack').evaluate(button=>button.addEventListener('click',()=>{window.catalogTop=scrollY;},{capture:true,once:true}));
  await page.locator('.catalogBack').click();const scroll=await page.evaluate(()=>catalogTop);await idle();await page.locator('[data-app-nav=catalog]').click();await idle();assert.equal(await page.evaluate(()=>catalogColor),'赤');assert.equal(await page.locator('#catalogSetFilter').inputValue(),'C003');assert.equal(await page.locator('#catalogTypeFilter').inputValue(),'ユニット');assert.equal(await page.evaluate(()=>$('catalogGrid').firstChild===catalogFirst),true);const restored=await page.evaluate(()=>({y:scrollY,route:CFAppUI.snapshot()}));assert.ok(Math.abs(restored.y-scroll)<=1,JSON.stringify({scroll,restored}));assert.deepEqual(await rect('#appBackdrop'),bg);
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  const lastCard=await page.locator('#catalogGrid .catalogCard').last().boundingBox();
  assert.ok(lastCard&&lastCard.y+lastCard.height<=height);
  await page.locator('.catalogBack').click();await idle();
  await page.locator('[data-app-nav=deck]').click();await idle();await page.locator('.savedDeckActions button').first().click();await idle();await page.locator('#deckNameInput').fill('編集中の名前');await page.evaluate(()=>{setEditorFilter('set','C003');setEditorFilter('search','砂');});await page.locator('[data-app-nav=catalog]').click();await idle();await page.locator('.catalogBack').click();await idle();await page.locator('[data-app-nav=deck]').click();await idle();await page.locator('.savedDeckActions button').first().click();await idle();assert.equal(await page.locator('#deckNameInput').inputValue(),'編集中の名前');assert.equal(await page.evaluate(()=>editorSetFilter),'C003');assert.equal(await page.evaluate(()=>editorSearch),'砂');assert.equal(await page.evaluate(()=>localStorage.getItem('crossfort_decks_v1')===beforeDecks),true);
  await page.locator('[data-app-nav=home]').click();await idle();await page.locator('[data-app-nav=shop]').click();assert.equal(await page.evaluate(()=>CFAppUI.snapshot().current),'homeScreen');assert.match(await page.locator('#homeToast').textContent(),/ショップ/);await page.locator('.headerIcon').last().click();assert.equal(await page.locator('#settingsModal').isVisible(),true);const modalDuration=await page.locator('#settingsModal').evaluate(n=>getComputedStyle(n).animationDuration);assert.equal(modalDuration,'0.12s');await page.getByRole('button',{name:'閉じる',exact:true}).click();
  await page.locator('.seasonBanner').click();await idle();assert.equal(await page.locator('#homeNav').isVisible(),true);await page.evaluate(()=>openSeasonStory('prologue'));await idle();assert.equal(await page.locator('#homeNav').isVisible(),false);assert.equal(await page.locator('#seasonStoryScreen').isVisible(),true);await page.evaluate(()=>showHome());await idle();
  await page.evaluate(()=>{seasonScores.last={id:'shell-test',total:1234,battles:[],clearBonus:0,legacy:true};showSeason1Outcome('failed');});await idle();await page.waitForTimeout(750);assert.equal(await page.locator('#seasonTotalScore').textContent(),'1,234');
  if(width<500)await page.setViewportSize({width:Math.max(667,height),height:width});
  await page.evaluate(()=>{battleMenuMode='cpu';gameRandom=()=>.1;showCatalog();startGame('黄','白','cpu','','','player');});assert.equal(await page.locator('#homeNav').isVisible(),false);assert.equal(await page.locator('#appBattleVeil').isVisible(),true);await idle();assert.equal(await page.locator('#appBattleVeil').isVisible(),false);assert.equal(await page.evaluate(()=>state.matchMode),'cpu');await page.evaluate(()=>{finish(true,'test');beginConfiguredGame();});assert.equal(await page.locator('#appBattleVeil').isVisible(),true);await idle();await page.evaluate(()=>returnToLobby());await idle();assert.equal(await page.locator('#homeScreen').isVisible(),true);
  await page.emulateMedia({reducedMotion:'reduce'});await page.locator('[data-app-nav=battle]').click();assert.equal(await page.evaluate(()=>CFAppUI.snapshot().busy),false);await page.locator('[data-battle-menu-mode=custom]').click();assert.equal(await page.evaluate(()=>CFAppUI.snapshot().busy),false);assert.equal(await page.locator('#startScreen').isVisible(),true);await page.emulateMedia({reducedMotion:'no-preference'});await page.locator('#startScreen .backHome').click();await idle();await page.screenshot({path:`/tmp/crossfort-shell-${width}.png`,fullPage:true});
  assert.equal(await page.evaluate(()=>localStorage.getItem('crossfort_decks_v1')===beforeDecks),true);assert.equal(await page.evaluate(()=>localStorage.getItem(SEASON1_KEY)===beforeSeason),true);assert.deepEqual(errors,[]);console.log(`PASS ${width}x${height}: frameless navigation, catalog visibility, keyboard focus, background, queue, directions, catalog scroll/cache, editor draft, modals, scenes, battle veil/replay, reduced motion, data preservation`);await page.close();
 }}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
