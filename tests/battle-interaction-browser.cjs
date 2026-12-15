const {chromium}=require(process.env.CROSSFORT_PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
(async()=>{
 const server=http.createServer((req,res)=>{const file=path.join(root,decodeURIComponent(req.url.split('?')[0]==='/'?'/index.html':req.url.split('?')[0]));try{res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CROSSFORT_CHROMIUM_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 for(const [width,height] of [[667,375],[844,390],[932,430],[1280,900]]){
  const mobile=height<=430,page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.evaluate(()=>{
   window.card=n=>{const t=cardTemplateByName(n);return cloneCard(t.row,t.color);};
   window.fixture=(name='クロスフォート兵',mode='local')=>{startGame('黄','白',mode,'','',mode==='cpu'?'player':'enemy');state.playerTurn=true;state.mana=state.maxMana=10;state.enemyMana=state.enemyMaxMana=10;state.playerBoard.fill(null);state.enemyBoard.fill(null);state.playerLandmarks.fill(null);state.enemyLandmarks.fill(null);state.playerHand=[name==='怨霊'?makeNamedToken('token_unit_shamaji_wraith'):card(name)];state.enemyHand=[];state.selectedCard=state.selectedSlot=-1;state.enemyDefense.fill(1);state.playerLife=state.enemyLife=20;render();window.trace=[];};
   const original=animateHandPlacement;animateHandPlacement=async function(s,l,c,o){trace.push(['flight',!!(o&&o.dragged)]);return original.apply(this,arguments);};
   const cue=showEffectSourceCue;showEffectSourceCue=function(loc){trace.push(['cue',loc&&loc.lane,performance.now()]);return cue.apply(this,arguments);};
   fixture();
  });
  const cdp=mobile?await page.context().newCDPSession(page):null;
  async function pointer(type,x,y){if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:({down:'touchStart',move:'touchMove',up:'touchEnd',cancel:'touchCancel'})[type],touchPoints:type==='up'||type==='cancel'?[]:[{x,y,id:1}]});else if(type==='down'){await page.mouse.move(x,y);await page.mouse.down();}else if(type==='move')await page.mouse.move(x,y,{steps:4});else if(type==='up')await page.mouse.up();else await page.evaluate(()=>{const d=handDrag;d.source.dispatchEvent(new PointerEvent('pointercancel',{pointerId:d.pointer}));});}
  async function begin(){const r=await page.locator('#playerHand .handCard').first().boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;await pointer('down',x,y);await pointer('move',x,y-22);await page.waitForFunction(()=>!!handDrag);return {x,y};}
  async function move(lane,zone='Board'){const r=await page.locator('#player'+zone+' > div').nth(lane).boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;await pointer('move',x,y);await page.waitForTimeout(110);return {x,y};}
  async function release(p){await pointer('up',p.x,p.y);await page.waitForFunction(()=>!state.animating&&!handDrag&&!handDrawBusy());}
  async function fresh(name='クロスフォート兵',mode='local'){await page.evaluate(([n,m])=>fixture(n,m),[name,mode]);}
  await begin();let p=await move(1);assert.equal(await page.evaluate(()=>handDrag.lane),1);assert.equal(await page.locator('.dragEligible').count(),5);assert.equal(await page.locator('.dragMagnet').count(),1);
  p=await move(2);assert.equal(await page.evaluate(()=>handDrag.lane),2);assert.equal(await page.evaluate(()=>state.mana),10);
  const middle=await page.locator('#playerBoard .slot').nth(2).boundingBox(),next=await page.locator('#playerBoard .slot').nth(3).boundingBox(),boundary=(middle.x+middle.width+next.x)/2;
  for(const delta of [-1,1,-1,1]){await pointer('move',boundary+delta,p.y);assert.equal(await page.evaluate(()=>handDrag.lane),2);}
  p=await move(2);await page.screenshot({path:`/tmp/crossfort-drag-${width}.png`});await release(p);
  assert.equal(await page.evaluate(()=>state.playerBoard[2].name),'クロスフォート兵');assert.equal(await page.evaluate(()=>state.mana),8);assert.deepEqual(await page.evaluate(()=>trace.filter(t=>t[0]==='flight')),[['flight',true]]);assert.equal(await page.locator('.handDragGhost,.dragMagnet,.dragEligible').count(),0);
  for(const cancel of ['invalid','hand','interrupt','mana','turn','new-state']){
   await fresh();const origin=await begin();await move(0);
   if(cancel==='mana')await page.evaluate(()=>{state.mana=0;});
   if(cancel==='turn')await page.evaluate(()=>{state.playerTurn=false;render();});
   if(cancel==='new-state')await page.evaluate(()=>{state={...state};render();});
   if(cancel==='interrupt')await pointer('cancel',0,0);
   else{const dest=cancel==='hand'?origin:cancel==='invalid'?{x:2,y:2}:await move(0);await pointer('move',dest.x,dest.y);await pointer('up',dest.x,dest.y);}
   await page.waitForFunction(()=>!handDrag&&!document.querySelector('.handDragGhost,.dragMagnet,.dragEligible'));assert.equal(await page.evaluate(()=>state.playerBoard.every(c=>!c)),true,cancel);assert.equal(await page.evaluate(()=>state.playerHand.length),1,cancel);assert.equal(await page.locator('.handDragGhost,.dragMagnet,.dragEligible').count(),0,cancel);assert.equal(await page.evaluate(()=>state.mana),cancel==='mana'?0:10,cancel);
  }
  await fresh();await page.evaluate(()=>{state.mana=0;render();});const r=await page.locator('#playerHand .handCard').first().boundingBox();await pointer('down',r.x+r.width/2,r.y+20);await pointer('move',r.x+r.width/2,r.y-60);assert.equal(await page.evaluate(()=>!!handDrag),false);await pointer('up',r.x,r.y);
  await fresh('失われた都シャマージ');await begin();await move(1);assert.equal(await page.evaluate(()=>handDrag.lane),-1);p=await move(3,'Landmarks');assert.equal(await page.evaluate(()=>handDrag.lane),3);assert.equal(await page.locator('#playerBoard .dragEligible').count(),0);await release(p);assert.equal(await page.evaluate(()=>state.playerLandmarks[3].name),'失われた都シャマージ');
  await fresh();await page.evaluate(()=>{state.mana=1;render();});await page.locator('#playerReserveResource').click();await page.waitForFunction(()=>!state.animating);await begin();p=await move(4);await release(p);assert.equal(await page.evaluate(()=>state.mana),0);assert.equal(await page.evaluate(()=>state.reserveResources.player),0);
  await fresh();await page.locator('#playerHand .handCard').first().click();assert.equal(await page.evaluate(()=>state.selectedCard),0);await page.locator('#playerBoard .slot').nth(0).click();await page.locator('#playBtn').click();await page.waitForFunction(()=>!state.animating);assert.deepEqual(await page.evaluate(()=>trace.filter(t=>t[0]==='flight')),[['flight',false]]);
  await fresh();const hold=await page.locator('#playerHand .handCard').first().boundingBox(),hx=hold.x+hold.width/2,hy=hold.y+20;await pointer('down',hx,hy);await page.waitForTimeout(460);assert.equal(await page.locator('#detailOverlay').isVisible(),true);await pointer('move',hx,hy-25);assert.equal(await page.evaluate(()=>!!handDrag),false);await pointer('up',hx,hy-25);assert.equal(await page.evaluate(()=>state.selectedCard),-1);await page.evaluate(()=>hideCardDetail());
  await fresh('怨霊','cpu');await page.evaluate(()=>{state.playerBoard[0]=card('熱砂の遊撃兵');state.playerBoard[4]=card('熱砂の遊撃兵');render();});await begin();p=await move(2);await release(p);
  assert.equal(await page.evaluate(()=>state.playerBoard[2]),null);assert.equal(await page.evaluate(()=>state.enemyLife),17);assert.deepEqual(await page.evaluate(()=>trace.filter(t=>t[0]==='cue').map(t=>t[1])),[2,2,0,4]);assert.equal(await page.locator('#detailOverlay').isVisible(),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);console.log(`PASS ${width}x${height}: ${mobile?'touch':'mouse'}, magnets/hysteresis, all cancellations, resource/reserve, landmark, tap/hold, CPU ordered chain`);await page.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
