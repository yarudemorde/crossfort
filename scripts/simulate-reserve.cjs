/* Reproducible CPU self-play using the production card engine and decisions. */
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const fs=require('node:fs'),path=require('node:path');
const {environment,Core}=require('../tests/lan-harness.cjs');
const root=path.join(__dirname,'..');
function decks(g){
 const selected=(color,set)=>g.CARD_POOLS[color].filter(r=>(g.CARD_IDS[r[0]]||'').startsWith(set)).map(r=>r[0]);
 const defs=[
  ['red-imperial','赤・帝国猛襲',['赤'],selected('赤','C001').slice(0,10)],
  ['red-burning','赤・炎上蜂起',['赤'],[...selected('赤','C003'),'帝国の突撃兵','帝国の擲弾兵']],
  ['green-army','緑・リスカリ横展開',['緑'],selected('緑','C001').slice(0,10)],
  ['green-return','緑・統合王回収',['緑'],['四都市の統合王 クルオケシュ','ハストボーンの西王','ハストボーンの東王','ハストボーンの北王','戦術的撤退','翠冠の継承','統合王の動員令','群れ呼び蜥蜴','集結するリスカリ軍','鱗の頭領シャトゥルツカ']],
  ['white-kingdom','白・王国守護',['白'],selected('白','C001').slice(0,10)],
  ['white-valeria','白・ヴァレリア制圧',['白'],[...selected('白','C003'),'クロスフォート兵','農民']],
  ['blue-dive','青・海底潜水',['青'],[...selected('青','C001'),'コールティガの港湾労働者'].slice(0,10)],
  ['blue-library','青・世界書庫',['青'],[...selected('青','C003'),'沈没街の孤児','座礁船の縫合士']],
  ['yellow-explore','黄・探査',['黄'],selected('黄','C001').slice(0,10)],
  ['yellow-relic','黄・聖遺物',['黄'],selected('黄','C002').slice(0,10)],
  ['yellow-shamaji','黄・シャマージ',['黄'],[...selected('黄','C003'),'サルベージ','黄金色の聖杯']],
  ['black-moons','黒白・月神龍',['黒','白'],[...g.CARD_POOLS['黒'].map(r=>r[0]),'農民','クロスフォート兵']]
 ];
 const catalog=Core.catalogFromPools(g.CARD_POOLS,g.CARD_IDS);
 return defs.map(([id,name,colors,names])=>{if(names.length!==10||new Set(names).size!==10)throw Error('Deck definition '+id);const deck={id,name,colors,cards:Object.fromEntries(names.map(n=>[n,4]))};Core.validateDeck(deck,catalog);return deck;});
}
function setup(){
 const g=environment();g.setTimeout=()=>0;g.Math=Object.create(Math);g.isHumanSide=()=>false;g.logMsg=()=>{};
 g.finish=(win)=>{g.state.gameOver=true;g.state.simWinner=win?'player':'enemy';g.state.animating=false;};
 // Only presentation is disabled. Card rules, targeting, revenge, attacks,
 // resource/turn updates and reserve choices remain production functions.
 g.animateReserveResource=async()=>{};g.showSelectionBanner=()=>{};g.showHandPowerGain=()=>{};g.renderReserveResource=()=>{};
 return {g,definitions:decks(g)};
}
async function match(env,index,enabled){
 const {g,definitions}=env,a=Math.floor(index/120)%12,b=Math.floor(index/10)%12,rep=index%10;
 const seed=(0x61c88647+Math.imul(index+1,2654435761))>>>0,rng=Core.random(seed);
 g.gameRandom=()=>rng.next();g.Math.random=()=>rng.next();g.savedDecks=definitions;
 const first=rep%2?'enemy':'player';g.startGame(definitions[a].colors[0],definitions[b].colors[0],'cpu',definitions[a].id,definitions[b].id,first);
 // Initial draws have asynchronous opponent-draw notifications in production.
 for(let i=0;i<16;i++)await Promise.resolve();
 if(!enabled)g.state.reserveResources={player:0,enemy:0};g.aiProjectionCache={};
 let turns=0,actions=0;const stall={player:0,enemy:0};
 try{
 while(!g.state.gameOver&&turns<160&&actions<2000){
  const side=g.activeSide();g.state.aiStallTurns=stall[side];g.state.animating=true;
  let plays=await g.executeBestCpuPlays(side,g.AI_MAX_PLAYS_PER_TURN),attacks=0,had=false;actions+=plays;
  while(!g.state.gameOver&&attacks<g.AI_MAX_ATTACKS_PER_TURN){
   const attack=g.chooseBestAttack(side);if(!attack)break;had=true;
   if(attack.score<=g.AI_MIN_ATTACK_SCORE&&!g.shouldForceCpuAttack(attack,side))break;
   if(!await g.executeAttackAction(attack))break;
   attacks++;actions++;g.state.aiStallTurns=0;if(g.checkGame())break;
   if(plays<g.AI_MAX_PLAYS_PER_TURN){const extra=await g.executeBestCpuPlays(side,g.AI_MAX_PLAYS_PER_TURN-plays);plays+=extra;actions+=extra;}
   if(g.checkGame())break;
  }
  if(g.state.gameOver)break;
  stall[side]=attacks?0:had?Math.min(3,stall[side]+1):0;
  g.disarmReserveResource(side);await g.processTurnEvent(side,'onTurnEnd');if(g.checkGame())break;
  if(!await g.beginExtraTurn(side))await g.prepareNextTurn(g.otherSide(side));
  g.state.animating=false;turns++;
 }
 }catch(e){if(e!==g.staleBattle||!g.state.gameOver)throw Error(JSON.stringify({index,enabled,a,b,seed,turn:g.state.turn,error:String(e),stack:e.stack}));}
 const second=g.otherSide(first),winner=g.state.simWinner||null;
 return {index,enabled,seed,a:definitions[a].id,b:definitions[b].id,first,winner,firstWon:winner?winner===first:null,round:g.state.turn,turns,actions,reserveUsedTurn:g.state.reserveUsedTurn[second]||null,secondDeck:definitions[second==='player'?a:b].id};
}
function aggregate(games,definitions){
 const resolved=games.filter(g=>g.winner),firstWins=resolved.filter(g=>g.firstWon).length,usage=games.filter(g=>g.reserveUsedTurn),hist={};
 for(const g of usage)hist[g.reserveUsedTurn]=(hist[g.reserveUsedTurn]||0)+1;
 const perDeck=definitions.map(d=>{
  const appearances=games.flatMap(g=>['player','enemy'].filter(s=>(s==='player'?g.a:g.b)===d.id).map(s=>({win:g.winner===s,first:g.first===s,resolved:!!g.winner})));
  const done=appearances.filter(x=>x.resolved),first=done.filter(x=>x.first),second=done.filter(x=>!x.first);
  return {id:d.id,name:d.name,games:appearances.length,resolved:done.length,wins:done.filter(x=>x.win).length,winRate:done.filter(x=>x.win).length/done.length,firstWinRate:first.filter(x=>x.win).length/first.length,secondWinRate:second.filter(x=>x.win).length/second.length};
 });
 return {games:games.length,resolved:resolved.length,unresolved:games.length-resolved.length,firstWins,secondWins:resolved.length-firstWins,firstWinRate:firstWins/resolved.length,secondWinRate:1-firstWins/resolved.length,reserveUsed:usage.length,reserveUnused:games.length-usage.length,reserveUnusedRate:1-usage.length/games.length,averageUseTurn:usage.reduce((s,g)=>s+g.reserveUsedTurn,0)/usage.length||null,usageByTurn:hist,perDeck};
}
function serializeReport(result){
 const {games,...summary}=result;
 return JSON.stringify(summary,null,2).slice(0,-2)+',\n  "games": [\n'+games.map(g=>'    '+JSON.stringify(g)).join(',\n')+'\n  ]\n}\n';
}
if(!isMainThread){
 const env=setup();(async()=>{for(const index of workerData.indices){for(const enabled of workerData.control?[false,true]:[true])parentPort.postMessage({game:await match(env,index,enabled)});}parentPort.postMessage({done:true});})().catch(e=>{throw e;});
}else if(require.main===module){
 const arg=n=>{const i=process.argv.indexOf(n);return i<0?null:process.argv[i+1];};
 const count=Number(arg('--games')||1440),workers=Number(arg('--workers')||4),control=process.argv.includes('--control'),out=path.resolve(arg('--out')||path.join(root,'reports/reserve-resource-balance.json'));
 const definitions=setup().definitions,all=[],started=Date.now();
 Promise.all(Array.from({length:workers},(_,w)=>new Promise((resolve,reject)=>{
  const worker=new Worker(__filename,{workerData:{indices:Array.from({length:count},(_,i)=>i).filter(i=>i%workers===w),control}});
  worker.on('message',m=>{if(m.game){all.push(m.game);if(all.length%120===0)console.log(`${all.length}/${count*(control?2:1)} games (${Math.round((Date.now()-started)/1000)}s)`);}});worker.on('error',reject);worker.on('exit',code=>code?reject(Error('Worker exit '+code)):resolve());
 }))).then(()=>{
  all.sort((a,b)=>a.index-b.index||Number(a.enabled)-Number(b.enabled));const result={generatedAt:new Date().toISOString(),method:'Production CPU self-play; 12 fixed legal decks, all 144 ordered matchups x 10 seeds, alternating first side. Paired no-reserve control uses identical decks/seeds. Toggle selection; reserve consumed only by actual payment after normal mana. No card data changes. Max 160 turns/2000 actions; unresolved reported separately.',seconds:(Date.now()-started)/1000,definitions,enabled:aggregate(all.filter(g=>g.enabled),definitions),control:control?aggregate(all.filter(g=>!g.enabled),definitions):null,games:all};
  fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,serializeReport(result));console.log(JSON.stringify({out,seconds:result.seconds,enabled:result.enabled,control:result.control}));
 }).catch(e=>{console.error(e);process.exit(1);});
}
module.exports={setup,match,aggregate,serializeReport};
