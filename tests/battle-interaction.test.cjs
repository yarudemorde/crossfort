const {test}=require('node:test'),assert=require('node:assert/strict');
const {environment,cloneCard,Core,makeEngine,config,settle}=require('./lan-harness.cjs');
function fresh(){const g=environment();g.startGame('黄','白','local','','','player');g.state.mana=10;g.state.playerBoard.fill(null);g.state.enemyBoard.fill(null);g.state.playerHand=[];g.state.enemyHand=[];g.state.playerDeck=[];g.state.enemyDeck=[];g.state.grave=[];g.state.enemyGrave=[];g.state.playerLandmarks.fill(null);g.state.enemyLandmarks.fill(null);g.state.enemyDefense.fill(1);g.logMsg=()=>{};return g;}
function scenario(g){g.state.playerBoard[0]=cloneCard(g,'熱砂の遊撃兵');g.state.playerBoard[4]=cloneCard(g,'熱砂の遊撃兵');const token=g.makeNamedToken('token_unit_shamaji_wraith');g.state.playerHand=[token];return token;}
test('effect cues follow resolved queue order, with identical state when presentation is disabled',async()=>{
 const results=[];
 for(const enabled of [false,true]){const g=fresh(),token=scenario(g),order=[];g.cueCardEffect=async(c,s,l)=>{if(enabled)order.push([c.name,l]);};g.state.selectedCard=0;g.state.selectedSlot=2;await g.playSelectedCard();
  if(enabled)assert.deepEqual(order,[['シャマージの怨霊',2],['シャマージの怨霊',2],['熱砂の遊撃兵',0],['熱砂の遊撃兵',4]]);
  assert.equal(g.state.playerBoard[2],null);assert.equal(g.state.enemyLife,17);results.push(Core.copy(g.state));}
 assert.deepEqual(results[0],results[1]);
});
test('failed conditions, missing targets, full hand and cancelled choices never cue',async()=>{
 const g=fresh(),calls=[];g.cueCardEffect=async(c)=>calls.push(c.name);const unit=cloneCard(g,'アウロニア信者');g.state.playerBoard[0]=unit;
 await g.triggerCard(unit,'onPlay','player',0,{});await g.triggerCard(cloneCard(g,'黄金郷の英雄像'),'onPlay','player',2,{});
 await g.triggerCard(cloneCard(g,'熱砂の遊撃兵'),'onFriendlyDestroyed','player',3,{destroyed:cloneCard(g,'失われた都シャマージ')});
 const ambusher=cloneCard(g,'砂漠の伏兵');g.state.playerBoard[2]=ambusher;g.state.playerHand=Array.from({length:8},()=>cloneCard(g,'農民'));await g.destroy('player',2);
 g.chooseRelicSlot=async()=>null;await g.triggerCard(cloneCard(g,'女教皇アウローン'),'onDestroyed','player',2,{});
 g.chooseZoneCard=async()=>null;await g.triggerCard(cloneCard(g,'フィエンデン世界書庫'),'onTurnStart','player',2,{});assert.deepEqual(calls,[]);
});
test('destroyed source cues retain its location without restoring state; turn and landmark triggers cue',async()=>{
 const g=fresh(),calls=[];g.cueCardEffect=async(c,s,l)=>calls.push([c.name,g.effectSourceLocation(c,s,l)?.fallen]);
 const ambusher=cloneCard(g,'砂漠の伏兵');g.state.playerBoard[1]=ambusher;await g.destroy('player',1);assert.equal(g.state.playerBoard[1],null);assert.equal(g.state.grave.includes(ambusher),true);assert.deepEqual(calls,[['砂漠の伏兵',true]]);assert.equal(g.state.playerHand.length,1);
 const palace=cloneCard(g,'ヴァレリア宮殿');g.state.playerLandmarks[0]=palace;g.state.playerBoard[0]=cloneCard(g,'農民');await g.triggerCard(palace,'onTurnStart','player',0,{});assert.equal(calls.at(-1)[0],palace.name);assert.equal(g.state.playerBoard[0].power,3);
});
test('LAN emits ordered source-only visuals, accepts dragged placement and replay emits no stale effect cues',async()=>{
 const made=makeEngine(),{g,engine,events}=made;engine.start(config(g));await settle();g.state.playerTurn=true;g.state.playerBoard.fill(null);g.state.enemyBoard.fill(null);g.state.playerLandmarks.fill(null);g.state.enemyLandmarks.fill(null);g.state.mana=10;g.state.enemyHand=[];g.state.enemyLife=20;g.state.enemyDefense.fill(1);const token=scenario(g),stable=engine.checkpoint();events.length=0;
 const command={kind:'play',side:'player',payload:{cardId:token._lanId,lane:2,mode:'normal',dragged:true}};await engine.run(command);
 const visuals=events.filter(e=>e.type==='visual').map(e=>e.event);assert.equal(visuals.find(e=>e.kind==='place').dragged,true);assert.equal(visuals.filter(e=>e.kind==='land').length,1);const cues=visuals.filter(e=>e.kind==='effect');assert.deepEqual(cues.map(e=>e.lane),[2,2,0,4]);for(const cue of cues)assert.deepEqual(Object.keys(cue).sort(),['fallen','kind','lane','side','zone']);
 const replay=makeEngine();await replay.engine.recover(config(replay.g),stable,{command,inputs:[]});assert.equal(replay.events.filter(e=>e.type==='visual'&&e.event.kind==='effect').length,0);assert.equal(replay.g.state.enemyLife,g.state.enemyLife);assert.deepEqual(Core.copy(replay.g.state.playerBoard),Core.copy(g.state.playerBoard));engine.stop();replay.engine.stop();
});
