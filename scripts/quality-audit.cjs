// Run on the audit branch from the repo root. Only the output directory is written.
// node scripts/quality-audit.cjs <output-directory> [workers, default 4]
// Uses the unmodified reserve simulator. Labels "quick" and "lan" denote deck
// generation only. No live network, season events or human input in these games.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads');
const { Core } = require('../tests/lan-harness.cjs');
const { setup, match } = require('./simulate-reserve.cjs');
const env = setup(), { g, definitions } = env;
const catalog = Core.catalogFromPools(g.CARD_POOLS,g.CARD_IDS);
const byId = Object.fromEntries(Object.entries(g.CARD_IDS).map(([n,id])=>[id,n]));
const series = (s, start, end) => Array.from({length:end-start+1},(_,i)=>'C00'+s+'-'+String(start+i).padStart(3,'0'));
const ids = (...xs) => xs.map(x=>'C00'+x[0]+'-'+x.slice(1));
function add(id,name,colors,list) {
  const cards=Object.fromEntries(list.map(k=>[byId[k],4]));
  const def={id,name,colors:[...colors],cards};
  Core.validateDeck(def,catalog);
  return def;
}
const extra=[
  add('white-knights','白・銀嶺強化','白',[...series(2,6,12),...ids('2040','1012','1013')]),
  add('red-move','赤・移動報復','赤',[...series(2,13,19),...ids('1021','1022','1023')]),
  add('blue-grave','青・墓地回収','青',[...series(2,20,27),...ids('1031','1032')]),
  add('yellow-desert','黄・深掘り探査','黄',[...series(1,44,46),...series(1,49,55)]),
  add('black-green','黒緑・横展開と月神','黒緑',ids('1002','1003','1005','1006','1009','1043','2041','2042','2043','2044')),
  add('red-dragon','赤黒・龍皇帝','赤黒',ids('1021','1022','1023','1026','1027','1028','1040','1042','1043','2014'))
];
const colors=[...g.CPU_MATCH_COLORS];
const pools={
  field:definitions.concat(extra),
  quick:colors.map(color=>({id:'quick-'+color,name:color+'基本30',colors:[color],
    cards:g.buildDeck(color).reduce((r,c)=>(r[c.name]=(r[c.name]||0)+1,r),{})})),
  lan:colors.map(color=>({...Core.starterDeck(color,catalog),id:'lan-'+color}))
};
assert.equal(new Set(pools.field.flatMap(d=>Object.keys(d.cards))).size,Object.keys(g.CARD_IDS).length);
const plans=[];
for (const [pool,decks] of Object.entries(pools)) {
  const reps=pool==='field'?20:40;
  for(let a=0;a<decks.length;a++)for(let b=0;b<decks.length;b++)for(let r=0;r<reps;r++)
    plans.push({pool,a,b,index:1440+plans.length});
}
const increment=(o,k,n=1)=>{o[k]=(o[k]||0)+n;};
function instrument(){
  const start=g.startGame, choose=g.aiChooseScored, play=g.executePlayAction, enter=g.resolveCardEnteredSlot;
  const draw=g.drawCard, attack=g.resolveAttack;
  let ctx;
  const stats={};
  g.startGame=function(...args){
    // The stock game uses empty IDs to generate its 30-card quick decks.
    if(ctx.pool==='quick')args[3]=args[4]='';
    start(...args);
    if(g.$('startError').textContent)throw Error(g.$('startError').textContent);
    for(const s of ['player','enemy']) {
      const expected=ctx.pool==='quick'?30:40;
      assert.equal(g.deckFor(s).length+g.handFor(s).length,expected);
      ctx[s].opening=g.handFor(s).map(c=>g.CARD_IDS[c.name]);
    }
  };
  function card(side,c,key){
    const name=g.CARD_IDS[c.name]||c.name, row=ctx[side];
    const bucket=stats[ctx.pool]??={}, deck=bucket[row.id]??={}, entry=deck[name]??={};
    increment(entry,key);
  }
  g.drawCard=function(side,...args){
    const h=g.handFor(side),before=h.length,p=draw(side,...args);
    if(h.length>before)card(side,h[before],'draw');
    return p;
  };
  g.resolveCardEnteredSlot=function(side,lane,c,...args){
    card(side,c,'entry');
    return enter(side,lane,c,...args);
  };
  g.aiChooseScored=function(actions,label){
    const best=choose(actions,label);
    if(label!=='PLAY'||!best)return best;
    const seen=new Set();
    for(const action of actions)if(!seen.has(action.card.name)){
      seen.add(action.card.name);card(action.side,action.card,'offers');
    }
    if(best.score<g.AI_MIN_PLAY_SCORE||best.card.type!=='ユニット')return best;
    const row=ctx[best.side], opp=g.boardFor(g.otherSide(best.side));
    const candidates=actions.filter(a=>a.handIndex===best.handIndex&&a.mode===best.mode);
    const n=candidates.filter(a=>opp[a.lane]).length;
    increment(row,'units');increment(row,'lane'+best.lane);
    const front=!!opp[best.lane];
    if(front)increment(row,'front');
    if(candidates.length===1)increment(row,'forced');
    if(n>0&&n<candidates.length) {
      increment(row,'mixed');increment(row,'expected',n/candidates.length);
      if(front)increment(row,'reply');
      const phase=g.state.turn<=3?'early':'later';
      increment(row,phase);if(front)increment(row,phase+'Front');
      if(g.defenseFor(best.side)[best.lane]===2)increment(row,'broken');
      if(!front&&g.defenderIndex(g.otherSide(best.side),best.lane)>=0)increment(row,'toGuard');
    }
    if(candidates.length>=2){
      const sorted=candidates.map(a=>a.score).sort((a,b)=>b-a);
      increment(row,'multiple');
      if(sorted[0]-sorted[1]<=g.AI_WEIGHTS.tieNoise)increment(row,'near');
    }
    return best;
  };
  g.executePlayAction=function(action){
    const {side,card:c,mode}=action,row=ctx[side];
    if(!row.firstPlay)row.firstPlay=g.state.turn;
    card(side,c,'plays'); if(mode==='dive')card(side,c,'dive');
    return play(action);
  };
  g.resolveAttack=function(action,auto){
    const row=ctx[action.side];increment(row,auto?'auto':'attack');
    if(action.destination!=null&&action.lane!==action.destination)increment(row,'moves');
    return attack(action,auto);
  };
  return {stats,begin(o){ctx=o;}};
}
async function run(){
  const audit=instrument(), games=[];
  for(let j=workerData.id;j<plans.length;j+=workerData.workers){
    const {pool,a,b,index}=plans[j], defs=pools[pool];
    const info={pool,player:{id:defs[a].id},enemy:{id:defs[b].id}};
    audit.begin(info);
    // Remap the two definition lookups, leaving the simulator's RNG, priority,
    // global action cap and alternating first side untouched. Distinct definitions
    // need distinct indices even when the original 12x12 lookup would collide.
    const offset=Math.floor(index/120)%12,other=Math.floor(index/10)%12;
    let i=index;
    if(offset===other&&a!==b)i+=120;
    // Unique seed range for a remapped lookup. Preserve parity and both slots.
    if(i!==index)i+=1440*10;
    const mapped=Array(12).fill(defs[a]);
    mapped[Math.floor(i/10)%12]=defs[b];
    const game=await match({g,definitions:mapped},i,true);
    assert.equal(game.a,defs[a].id);assert.equal(game.b,defs[b].id);
    games.push({...game,...info,order:j});
    if(games.length%100===0)parentPort.postMessage({tick:100});
  }
  parentPort.postMessage({games,stats:audit.stats});
}
function merge(target,source){
  for(const [k,v] of Object.entries(source)){
    if(typeof v==='number')increment(target,k,v);
    else merge(target[k]??={},v);
  }
}
if(!isMainThread)run().catch(e=>{throw e});
else {
  const dir=path.resolve(process.argv[2]||'network-test-results/quality'), workers=+(process.argv[3]||4);
  assert(Number.isInteger(workers)&&workers>0&&workers<=32);
  fs.mkdirSync(dir,{recursive:true});
  const games=[], stats={};let done=0;
  Promise.all(Array.from({length:workers},(_,id)=>new Promise((resolve,reject)=>{
    const w=new Worker(__filename,{workerData:{id,workers,indices:[]}});
    // The imported reserve module also runs a worker loop. Its indices are empty.
    w.on('message',m=>{if(m.done)return;if(m.tick){done+=m.tick;if(done%500===0)console.log(done,plans.length);}
      else {games.push(...m.games);merge(stats,m.stats);}});
    w.on('error',reject);w.on('exit',code=>code?reject(Error('Worker '+code)):resolve());
  }))).then(()=>{
    assert.equal(games.length,plans.length);
    assert.equal(new Set(games.map(x=>x.seed)).size,games.length);
    games.sort((a,b)=>a.order-b.order);
    fs.writeFileSync(path.join(dir,'audit.json'),JSON.stringify({pools,games,stats}));
    console.log('OK',games.length);
  }).catch(e=>{console.error(e);process.exitCode=1;});
}
