// Local, synthetic cost and readability probe. No external assets downloaded.
// CROSSFORT_CHROMIUM_PATH=/path/to/chromium node scripts/quality-browser.cjs
const {chromium}=require(process.env.CROSSFORT_PLAYWRIGHT_MODULE||'playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
    res.writeHead(404);res.end();return;
  }
  res.setHeader('Content-Type',({'.html':'text/html','.css':'text/css','.js':'application/javascript','.webp':'image/webp','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');
  res.end(fs.readFileSync(file));
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const browser=await chromium.launch({executablePath:process.env.CROSSFORT_CHROMIUM_PATH||chromium.executablePath(),args:['--disable-dev-shm-usage']});
  const results=[];
  try{
    for(const [width,height] of [[320,640],[390,844],[844,390],[1366,768],[2560,1440]]){
      const p=await browser.newPage({viewport:{width,height},hasTouch:width<900,isMobile:width<900}),errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:')?r.continue():r.abort());
      await p.goto('http://127.0.0.1:'+server.address().port);
      await p.evaluate(()=>CFAppUI.whenImagesReady);
      await p.waitForFunction(()=>!CFAppUI.snapshot().busy);
      if(process.env.AUDIT_SCREEN_DIR&&width===390)await p.screenshot({path:path.join(process.env.AUDIT_SCREEN_DIR,'home.png')});
      await p.evaluate(()=>{
        startGame('黄','白','cpu','','','player');
        const make=n=>{const t=cardTemplateByName(n);return cloneCard(t.row,t.color);};
        state.mana=state.maxMana=10;state.enemyHand=[];
        state.playerHand=['石畳の下より','光を求める者メシュルカ','地底に息づく抵抗','砂漠の伏兵','失われた都シャマージ','地下回廊の刺客','太陽知らずの守衛','熱砂の遊撃兵'].map(make);
        state.playerBoard=['光を求める者メシュルカ','太陽知らずの守衛','熱砂の遊撃兵','地下回廊の刺客','砂漠の伏兵'].map(make);
        state.enemyBoard=['王国の重装歩兵','農民','王室近衛兵','宮殿の騎士','クロスフォート兵'].map(make);
        state.enemyDefense=[0,1,2,1,0];state.playerLandmarks[0]=make('失われた都シャマージ');render();
      });
      await p.waitForFunction(()=>!CFAppUI.snapshot().busy);
      await p.waitForTimeout(500);
      if(process.env.AUDIT_SCREEN_DIR)await p.screenshot({path:path.join(process.env.AUDIT_SCREEN_DIR,'board'+width+'.png')});
      const data=await p.evaluate(()=>{
        const q=s=>Array.from(document.querySelectorAll(s));
        const rect=x=>x.getBoundingClientRect(),font=x=>parseFloat(getComputedStyle(x).fontSize);
        const names=q('#playerBoard .cardName,#enemyBoard .cardName,#playerHand .handName');
        const hand=q('#playerHand .handCard'),points=hand.map(e=>rect(e).x);
        const output={
          nameSize:names.map(font),visibleStep:points[1]-points[0],cardWidth:rect(hand[0]).width,
          overflow:[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight],
          endBottom:rect(document.querySelector('#endBtn')).bottom,handBottom:rect(hand[0]).bottom,
          clippedEffects:q('#playerBoard .effect,#enemyBoard .effect').filter(x=>x.scrollHeight>x.clientHeight+1).length,
          dataBytes:performance.getEntriesByType('resource').reduce((a,b)=>a+b.encodedBodySize,0),
          boardFocus:q('#playerBoard .card').filter(e=>e.tabIndex>=0).length
        };
        if(innerWidth===390||innerWidth===1366){
          function measure(f){
            const costs=[];
            for(let i=-10;i<100;i++){const t=performance.now();f();if(i>=0)costs.push(performance.now()-t);}
            costs.sort((a,b)=>a-b);return [costs[49],costs[94],costs[99]];
          }
          output.renderMs=measure(()=>{render();void document.body.offsetHeight;});
          state.playerBoard.fill(null);
          output.playEvalMs=measure(()=>{aiProjectionCache={};getPlayableActions('player');});
        }
        return output;
      });
      results.push({width,height,errors,...data});await p.close();
    }
    console.log(JSON.stringify({version:browser.version(),results},null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
