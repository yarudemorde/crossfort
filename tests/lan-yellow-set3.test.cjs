const {test}=require('node:test'),assert=require('node:assert/strict');
const {makeEngine,environment,cloneCard,Core,config,settle}=require('./lan-harness.cjs');
function fixture(g,engine){
 const s=g.state;s.playerTurn=true;s.firstSide='player';s.mana=s.maxMana=s.enemyMana=s.enemyMaxMana=10;s.playerBoard.fill(null);s.enemyBoard.fill(null);s.playerLandmarks.fill(null);s.enemyLandmarks.fill(null);s.playerHand=[];s.enemyHand=[];s.playerLife=s.enemyLife=20;s.grave=[];s.enemyGrave=[];s.enemyDefense.fill(1);s.playerDefense.fill(0);s.animating=false;s.selectedCard=s.selectedSlot=-1;engine?.checkpoint();
}
function scenario(g){
 const landmark=cloneCard(g,'失われた都シャマージ');landmark.deploymentCount=2;g.state.playerLandmarks[0]=landmark;
 const scout=cloneCard(g,'熱砂の遊撃兵');g.state.playerBoard[4]=scout;
 const unit=cloneCard(g,'地下回廊の刺客'),guard=cloneCard(g,'太陽知らずの守衛');g.state.playerHand=[unit,guard];return guard;
}
function result(g){return {life:[g.state.playerLife,g.state.enemyLife],defense:Array.from(g.state.enemyDefense),mana:g.state.mana,count:g.state.playerLandmarks[0].deploymentCount,hand:g.state.playerHand.map(c=>[c.name,c.power]),board:g.state.playerBoard.map(c=>c?[c.name,c.power]:null),grave:g.state.grave.map(c=>c.name)};}
test('CPU, local and LAN use identical guard chains, hand buffs, token removal and counters',async()=>{
 const expected=[];
 for(const mode of ['cpu','local','lan']){
  const made=mode==='lan'?makeEngine():{g:environment()},g=made.g,engine=made.engine;
  if(engine){engine.start(config(g));await settle();}else g.startGame('黄','白',mode,'','','player');
  fixture(g,engine);g.state.matchMode=mode;const guard=scenario(g);
  if(mode==='cpu'){g.state.animating=true;await g.executePlayAction({side:'player',card:guard,handIndex:1,cost:4,mode:'normal',lane:2});}
  else if(mode==='local'){g.state.selectedCard=1;g.state.selectedSlot=2;await g.playSelectedCard();}
  else{engine.checkpoint();await engine.run({kind:'play',side:'player',payload:{cardId:guard._lanId,lane:2,mode:'normal'}});}
  if(engine){const buffs=made.events.filter(e=>e.type==='visual'&&e.event.kind==='handBuff');assert.equal(buffs.length,1);assert.deepEqual(Object.keys(buffs[0].event).sort(),['kind','lane','side']);}
  expected.push(Core.copy(result(g)));engine?.stop();
 }
 assert.deepEqual(expected[1],expected[0]);assert.deepEqual(expected[2],expected[0]);assert.equal(expected[0].count,0);assert.equal(expected[0].hand[0][1],4);assert.equal(expected[0].life[1],15);
});
test('LAN reload during a queued attack replays the pending revenge once and preserves buffed token and count',async()=>{
 const first=makeEngine();first.engine.start(config(first.g));await settle();fixture(first.g,first.engine);
 const g=first.g,landmark=cloneCard(g,'失われた都シャマージ');landmark.deploymentCount=4;g.state.playerLandmarks[4]=landmark;
 const held=g.makeNamedToken('token_unit_shamaji_wraith'),mesh=cloneCard(g,'光を求める者メシュルカ');g.state.playerHand=[held,mesh];g.state.enemyHand=[cloneCard(g,'原始的な投槍')];
 const stable=first.engine.checkpoint(),command={kind:'play',side:'player',payload:{cardId:mesh._lanId,lane:0,mode:'normal'}};
 const task=first.engine.run(command);await settle();const request=first.engine.getRequest();assert.equal(request.kind,'revenge');assert.equal(request.owner,'enemy');assert.equal(held.power,2);assert.equal(landmark.deploymentCount,0);
 const second=makeEngine(),replay=second.engine.recover(config(second.g),stable,{command,inputs:[]});await settle();const restored=second.engine.getRequest();assert.equal(restored.id,request.id);
 assert.equal(second.g.state.playerHand[0].power,2);assert.equal(second.g.state.playerLandmarks[4].deploymentCount,0);
 first.engine.choose('enemy',request.id,{cancel:true});second.engine.choose('enemy',restored.id,{cancel:true});await Promise.all([task,replay]);
 assert.deepEqual(Core.copy(second.g.state.playerHand),Core.copy(g.state.playerHand));assert.equal(second.g.state.playerHand.length,3);assert.equal(second.g.state.playerHand[0].power,2);assert.equal(second.g.state.playerHand[1].power,1);assert.equal(second.g.state.playerHand[2].power,1);assert.equal(new Set(second.g.state.playerHand.map(c=>c._lanId)).size,3);assert.equal(second.g.state.enemyLife,16);
 const checkpoint=second.engine.checkpoint(),third=makeEngine();await third.engine.recover(config(third.g),checkpoint,null);
 assert.equal(third.g.state.playerHand[0].power,2);assert.equal(third.g.state.playerLandmarks[4].deploymentCount,0);const view=Core.project(third.g.state,'player').state;assert.equal(view.playerHand[0].power,2);assert.equal(view.playerLandmarks[4].deploymentCount,0);
 for(const item of [first,second,third])item.engine.stop();
});
