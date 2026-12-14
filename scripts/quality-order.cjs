// Paired turn-order probe: keep both seats, deck order and seed fixed, flip
// the opening player only. Use the correct second seat for reserve reporting.
// node scripts/quality-order.cjs <output-directory> [workers, default 4]
const {setup,match}=require('./simulate-reserve.cjs');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
async function sample(){
  const env=setup(), {g}=env, start=g.startGame, pairs=[];
  let reverse,order;
  g.startGame=(...args)=>{
    if(reverse)args[5]=g.otherSide(args[5]);
    start(...args);
    order=['player','enemy'].map(s=>g.handFor(s).concat(g.deckFor(s)).map(c=>g.CARD_IDS[c.name]));
  };
  for(let index=workerData.id;index<1440;index+=workerData.workers){
    reverse=false;
    const normal=await match(env,index,true), original=order;
    reverse=true;
    const flipped=await match(env,index,true);
    assert.deepEqual(order,original);
    assert.equal(g.state.firstSide,g.otherSide(normal.first));
    flipped.first=g.state.firstSide;
    flipped.firstWon=flipped.winner?flipped.winner===flipped.first:null;
    flipped.secondDeck=flipped.first==='player'?flipped.b:flipped.a;
    flipped.reserveUsedTurn=g.state.reserveUsedTurn[normal.first]||null;
    pairs.push({normal,flipped});
  }
  parentPort.postMessage({pairs});
}
if(isMainThread){
  const dir=path.resolve(process.argv[2]||'network-test-results/quality'),workers=+(process.argv[3]||4);
  assert(Number.isInteger(workers)&&workers>0&&workers<=32);
  fs.mkdirSync(dir,{recursive:true});
  const pairs=[];
  Promise.all(Array.from({length:workers},(_,id)=>new Promise((resolve,reject)=>{
    const w=new Worker(__filename,{workerData:{id,workers,indices:[]}});
    w.on('message',m=>{if(m.pairs)pairs.push(...m.pairs);});
    w.on('error',reject);w.on('exit',code=>code?reject(Error('Worker '+code)):resolve());
  }))).then(()=>{
    assert.equal(pairs.length,1440);
    pairs.sort((a,b)=>a.normal.index-b.normal.index);
    fs.writeFileSync(path.join(dir,'order.json'),JSON.stringify(pairs));
    console.log('OK',pairs.length);
  }).catch(e=>{console.error(e);process.exitCode=1;});
}else sample().catch(e=>{throw e;});
