// Post-hoc 2x2 replication on new seeds. No changes to card definitions.
// Same side, first seat and shuffled slot order in all four recipes per block.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Worker,workerData,parentPort,isMainThread}=require('node:worker_threads');
const {Core}=require('../tests/lan-harness.cjs');
const {setup,match}=require('./simulate-reserve.cjs');
const dir=path.resolve(workerData?.dir||process.argv[2]||'network-test-results/quality');
const opponents=JSON.parse(fs.readFileSync(path.join(dir,'audit.json'))).pools.field;
const {g}=setup(),catalog=Core.catalogFromPools(g.CARD_POOLS,g.CARD_IDS);
const base=opponents.find(d=>d.id==='yellow-explore');
const recipes=[0,1,2,3].map(v=>{
  const cards=Object.fromEntries(Object.entries(base.cards).map(([n,c])=>[
    n==='水脈への地図'&&(v&1)?'奇襲する砂蜘蛛':
    n==='砂漠の商隊狩り'&&(v&2)?'アウロニアン・デスワーム':n,c]));
  const deck={...base,id:'audit-'+v,cards};
  Core.validateDeck(deck,catalog);return deck;
});
assert.deepEqual(recipes[3].cards,opponents.find(d=>d.id==='yellow-desert').cards);
async function run(){
  const start=g.startGame,emit=g.triggerCard,rows=[];
  let slotOrder,seat,v,discovered;
  g.startGame=(...args)=>{
    start(...args);
    const slots=Object.keys(recipes[v].cards);
    slotOrder=['player','enemy'].map(s=>g.handFor(s).concat(g.deckFor(s)).map(c=>s===seat?slots.indexOf(c.name):c.name));
  };
  g.triggerCard=function(c,event,s,...rest){
    if(event==='onDiscover'&&s===seat)discovered[c.name]=(discovered[c.name]||0)+1;
    return emit(c,event,s,...rest);
  };
  for(let j=workerData.id;j<18*40;j+=workerData.workers){
    const opp=opponents[Math.floor(j/40)];
    seat=(j%4<2)?'player':'enemy';
    let index=60000+j;
    if(Math.floor(index/120)%12===Math.floor(index/10)%12)index+=1440+120;
    let original;
    for(v=0;v<4;v++){
      discovered={};
      const definitions=Array(12).fill(opp);
      definitions[seat==='player'?Math.floor(index/120)%12:Math.floor(index/10)%12]=recipes[v];
      const game=await match({g,definitions},index,true);
      if(!v)original=slotOrder;
      else assert.deepEqual(slotOrder,original);
      rows.push({j,v,seat,opponent:opp.id,win:game.winner?seat===game.winner:null,discovered,...game});
    }
  }
  parentPort.postMessage({rows});
}
if(isMainThread){
  const workers=Number(process.argv[3]||4),rows=[];
  assert(Number.isInteger(workers)&&workers>0&&workers<=32);
  Promise.all(Array.from({length:workers},(_,id)=>new Promise((resolve,reject)=>{
    const w=new Worker(__filename,{workerData:{id,workers,dir,indices:[]}});
    w.on('message',m=>{if(m.rows)rows.push(...m.rows);});
    w.on('error',reject);w.on('exit',code=>code?reject(Error('Worker '+code)):resolve());
  }))).then(()=>{
    assert.equal(rows.length,2880);assert.equal(new Set(rows.map(x=>x.seed)).size,720);
    rows.sort((a,b)=>a.j-b.j||a.v-b.v);
    fs.writeFileSync(path.join(dir,'explore.json'),JSON.stringify({recipes,rows}));
    console.log('OK',rows.length);
  }).catch(e=>{console.error(e);process.exitCode=1;});
}else run().catch(e=>{throw e;});
