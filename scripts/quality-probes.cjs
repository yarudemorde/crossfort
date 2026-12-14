// Observations, not assertions that current behaviour is the intended rule.
// No files written. Run: node scripts/quality-probes.cjs
const {setup,match}=require('./simulate-reserve.cjs');
const {Core,cloneCard,makeEngine,config}=require('../tests/lan-harness.cjs');
const results={};
function fixture(){
  const {g}=setup();
  g.startGame('赤','白','cpu','','','player');
  g.state.playerHand=[];g.state.enemyHand=[];
  function place(side,i,name) {
    const c=cloneCard(g,name);g.placementBoard(side,c)[i]=c;
    c.canAttack=true;
    return c;
  }
  function hit(lane) {
    return g.resolveAttack({side:'player',lane,card:g.state.playerBoard[lane]},false);
  }
  return {g,place,hit,s:g.state};
}
(async()=>{
  {
    const {g,s,place,hit}=fixture();
    s.playerLife=s.enemyLife=1;
    for(const side of ['player','enemy']){
      place(side,0,'真紅の囁きアリオサ');
      place(side,2,'帝国の突撃兵');
    }
    await hit(2);g.checkGame();
    results.simultaneous={life:[s.playerLife,s.enemyLife],authority:s.simWinner,
      relativeWinners:['player','enemy'].map(side=>Core.project(s,side,{winner:s.simWinner}).winner)};
  }
  {
    const {g,engine}=makeEngine();
    engine.start(config(g));
    const s=g.state;
    s.playerTurn=true;s.playerLife=s.enemyLife=1;s.animating=false;
    s.playerHand=[];s.enemyHand=[];
    for(const side of ['player','enemy']){
      const units=g.boardFor(side);
      units[0]=cloneCard(g,'真紅の囁きアリオサ');
      units[2]=cloneCard(g,'帝国の突撃兵');units[2].canAttack=true;
    }
    engine.checkpoint();
    await engine.run({kind:'attack',side:'player',payload:{lane:2,cardId:s.playerBoard[2]._lanId}});
    const saved=engine.checkpoint();
    results.lan={life:[s.playerLife,s.enemyLife],authority:saved.winner,
      relativeWinners:['player','enemy'].map(side=>Core.project(saved.state,side,saved).winner)};
  }
  for(const mode of ['ally','self','destroyed']){
    const {s,place,hit}=fixture();
    s.enemyLife=10;
    place('enemy',0,'銀嶺の騎士ゼルモント');
    const lane=mode==='ally'?4:0;
    if(lane)place('enemy',lane,'農民');
    place('player',lane,mode==='destroyed'?'リュゼナールの破城戦車':'帝国の突撃兵');
    await hit(lane);
    results['zelmont_'+mode]=s.enemyLife-10;
  }
  {
    const {g,s,place}=fixture();
    const c=place('player',2,'皇帝軍');s.enemyDefense[2]=1;
    function projected(){return g.aiProjectedCombatDamage('player',false);}
    const before=projected();
    g.addTemporaryRestriction(c,'player',{cannotAttack:true});
    const cached=projected();g.aiProjectionCache={};
    results.cache={before,cached,recomputed:projected()};
  }
  {
    const {g,s,place}=fixture();
    place('player',0,'復讐者アーシュ');place('player',4,'真紅の囁きアリオサ');
    place('player',2,'ヴァレリア宮殿');
    await g.destroyLandmark('player',2);
    results.landmark={ashPower:s.playerBoard[0].power,opponentLife:s.enemyLife};
  }
  {
    const {g,s,place}=fixture();
    const c=cloneCard(g,'死礁の貪り手');s.playerHand=[c];
    for(let i=0;i<4;i++)s.grave.push(cloneCard(g,'禁書の一頁'));
    g.showCardDetail(c);
    results.cost={pay:g.effectiveCost(c,'player'),detail:g.$('detailCard').innerHTML.match(/detailCost">([0-9]+)/)[1]};
  }
  const env=setup(),game=await match(env,527,true),s=env.g.state;
  results.cap={game,life:[s.playerLife,s.enemyLife],
    seats:['player','enemy'].map(side=>({deck:env.g.deckFor(side).length,
      hand:env.g.handFor(side).map(c=>c.name),units:env.g.boardFor(side).map(c=>c&&c.name),
      landmarks:env.g.landmarkFor(side).map(c=>c&&c.name)}))};
  console.log(JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
