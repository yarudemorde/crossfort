const {test}=require('node:test'),assert=require('node:assert/strict');
const {environment,cloneCard}=require('./lan-harness.cjs');
function game(first='player',mode='local'){
 const g=environment();g.setTimeout=()=>0;g.drawCard=async(side)=>{var card=g.deckFor(side).shift();if(card&&g.handFor(side).length<8)g.handFor(side).push(card);};g.startGame('黄','白',mode,'','',first);g.state.playerHand=[];g.state.enemyHand=[];g.state.playerDeck=[];g.state.enemyDeck=[];return g;
}
function secondTurn(g,side='enemy',mana=1){g.state.playerTurn=side==='player';g.state.animating=false;if(side==='player')g.state.mana=mana;else g.state.enemyMana=mana;}
test('exactly the actual second side receives one reserve, including reverse first order and new matches',()=>{
 for(const first of ['player','enemy']){const g=game(first);assert.equal(g.reserveResourceFor(first),0);assert.equal(g.reserveResourceFor(g.otherSide(first)),1);assert.equal(g.isSecondSide(first),false);assert.equal(g.$('reserveModal').hidden,true);g.startGame('赤','青','local','','',g.otherSide(first));assert.equal(g.reserveResourceFor(first),1);assert.equal(g.reserveResourceFor(g.otherSide(first)),0);}
});
test('confirmation cancel consumes nothing, confirm spends once and only increases current mana above maximum',async()=>{
 const g=game('enemy');secondTurn(g,'player');assert.equal(g.openReserveResource('player'),true);g.closeReserveResource();assert.equal(g.state.mana,1);assert.equal(g.reserveResourceFor('player'),1);
 g.openReserveResource('player');assert.equal(await g.confirmReserveResource(),true);assert.equal(g.state.mana,2);assert.equal(g.state.maxMana,1);assert.equal(g.reserveResourceFor('player'),0);assert.equal(g.state.reserveUsedTurn.player,1);assert.equal(g.state.animating,false);assert.equal(await g.useReserveResource('player'),false);assert.equal(g.state.mana,2);
});
test('reserve persists through ordinary and extra turns and does not replenish after spending',async()=>{
 const g=game('enemy');secondTurn(g,'player');g.state.extraTurns.player=1;await g.endTurn();assert.equal(g.reserveResourceFor('player'),1);assert.equal(g.state.playerTurn,true);await g.endTurn();await g.endTurn();assert.equal(g.reserveResourceFor('player'),1);assert.equal(g.state.turn,2);
 assert.equal(await g.useReserveResource('player'),true);g.state.extraTurns.player=1;await g.endTurn();assert.equal(g.reserveResourceFor('player'),0);assert.equal(g.state.mana,g.state.maxMana);await g.endTurn();await g.endTurn();assert.equal(g.reserveResourceFor('player'),0);
});
test('current mana ten, wrong turn, first side, game over, animation, choice and effect queue forbid use',async()=>{
 const g=game('enemy');secondTurn(g,'player');
 for(const mutate of [()=>g.state.mana=10,()=>g.state.playerTurn=false,()=>g.state.firstSide='player',()=>g.state.gameOver=true,()=>g.state.animating=true,()=>g.state.choiceRequest={},()=>g.state.targetRequest={},()=>g.effectRuntime().defer++]){
  g.state.mana=1;g.state.playerTurn=true;g.state.firstSide='enemy';g.state.gameOver=false;g.state.animating=false;g.state.choiceRequest=g.state.targetRequest=null;g.effectRuntime().defer=0;mutate();assert.equal(await g.useReserveResource('player'),false);assert.equal(g.reserveResourceFor('player'),1);
 }
 g.effectRuntime().defer=0;g.state.mana=9;assert.equal(await g.useReserveResource('player'),true);assert.equal(g.state.mana,10);
});
test('revalidation rejects stale confirmations and consumption is atomic across rapid duplicate input',async()=>{
 const g=game('enemy');secondTurn(g,'player');g.openReserveResource('player');g.state.mana=10;assert.equal(await g.confirmReserveResource(),false);assert.equal(g.reserveResourceFor('player'),1);g.state.mana=1;
 let release;g.animateReserveResource=()=>new Promise(r=>release=r);const first=g.useReserveResource('player');await Promise.resolve();await Promise.resolve();assert.equal(g.state.animating,true);assert.equal(await g.useReserveResource('player'),false);assert.equal(g.state.mana,2);while(!release)await new Promise(r=>setImmediate(r));release();await first;assert.equal(g.state.animating,false);
 g.startGame('黄','白','local','','','enemy');g.openReserveResource('player');g.startGame('黄','白','local','','','enemy');assert.equal(await g.confirmReserveResource(),false);assert.equal(g.reserveResourceFor('player'),1);
});
test('reserve updates playable spells, units and dive costs without changing cost or printed card data',async()=>{
 const g=game('enemy');secondTurn(g,'player');const unit=cloneCard(g,'農民'),spell=cloneCard(g,'地底に息づく抵抗');g.state.playerHand=[unit,spell];assert.equal(g.getPlayableActions('player').length,0);await g.useReserveResource('player');assert.ok(g.getPlayableActions('player').some(a=>a.card===unit));assert.ok(g.getPlayableActions('player').some(a=>a.card===spell));assert.equal(unit.cost,2);assert.equal(spell.cost,2);
 g.state.selectedCard=1;await g.playSelectedCard();assert.equal(g.state.mana,0);assert.equal(g.state.playerHand.length,3);assert.equal(g.state.maxMana,1);
});
test('CPU saves reserve with no useful new action, uses it for lethal, prevention and a two-card plan',async()=>{
 const g=game('player','cpu');secondTurn(g);g.state.enemyHand=[];assert.equal(g.chooseCpuReserveAction('enemy'),null);g.state.enemyHand=[cloneCard(g,'原始的な投槍')];assert.equal(g.chooseCpuReserveAction('enemy'),null);
 g.state.enemyHand=[cloneCard(g,'帝国の擲弾兵')];g.state.playerLife=1;const lethal=g.chooseCpuReserveAction('enemy');assert.ok(lethal&&lethal.urgent);assert.equal(g.state.enemyMana,1);
 g.state.animating=true;assert.equal(await g.executeReserveResource('enemy',true),true);assert.equal(g.state.enemyMana,2);assert.equal(g.state.animating,true);assert.equal(g.reserveResourceFor('enemy'),0);
 const defense=game('player','cpu');secondTurn(defense,'enemy',1);defense.state.playerBoard[2]=cloneCard(defense,'帝国の騎馬隊');defense.state.playerBoard[2].power=5;defense.state.enemyDefense[2]=2;defense.state.enemyLife=5;defense.state.enemyHand=[cloneCard(defense,'クロスフォート兵')];assert.ok(defense.chooseCpuReserveAction('enemy')?.urgent);
 const combo=game('player','cpu');secondTurn(combo,'enemy',3);combo.state.enemyHand=[cloneCard(combo,'クロスフォート兵'),cloneCard(combo,'帝国の騎馬隊')];const plan=combo.chooseCpuReserveAction('enemy');assert.ok(plan);assert.equal(plan.plan.actions.length,2);assert.ok(plan.plan.actions.reduce((n,a)=>n+a.cost,0)>3);
});
test('a reserve can be used after spending all normal resources on a card',async()=>{
 const g=game('enemy');secondTurn(g,'player');g.state.playerHand=[cloneCard(g,'熱砂の遊撃兵'),cloneCard(g,'禁書の一頁')];g.state.selectedCard=0;g.state.selectedSlot=0;await g.playSelectedCard();assert.equal(g.state.mana,0);assert.equal(await g.useReserveResource('player'),true);assert.equal(g.state.mana,1);g.state.selectedCard=0;g.state.selectedSlot=-1;await g.playSelectedCard();assert.equal(g.state.mana,0);assert.equal(g.state.maxMana,1);assert.equal(g.state.grave[0].name,'禁書の一頁');
});
test('CPU action loop consumes a valuable reserve and really executes the newly enabled lethal play',async()=>{
 const g=game('player','cpu');secondTurn(g);g.state.enemyHand=[cloneCard(g,'帝国の擲弾兵')];g.state.playerLife=1;g.state.animating=true;await g.executeBestCpuPlays('enemy',12);assert.equal(g.reserveResourceFor('enemy'),0);assert.equal(g.state.playerLife,0);assert.equal(g.state.enemyMana,0);assert.equal(g.state.gameOver,true);
});
test('HUD retains ten normal sockets, exposes spent reserve and respects actual local turn mapping',async()=>{
 const g=game('enemy');secondTurn(g,'player');g.renderReserveResource('enemy','enemyReserveResource');g.renderReserveResource('player','playerReserveResource');g.renderResourceSlots('player','playerResourceSlots','playerResourceTrack');assert.equal(g.$('playerReserveResource').hidden,false);assert.equal(g.$('enemyReserveResource').hidden,true);assert.equal(g.$('playerReserveResource').disabled,false);
 await g.useReserveResource('player');g.renderReserveResource('enemy','enemyReserveResource');g.renderReserveResource('player','playerReserveResource');g.renderResourceSlots('player','playerResourceSlots','playerResourceTrack');assert.equal(g.$('playerReserveResource').hidden,false);assert.equal(g.$('playerReserveResource').disabled,true);assert.equal((g.$('playerResourceSlots').innerHTML.match(/class="resourceSlot /g)||[]).length,10);
 g.state.playerTurn=false;g.renderReserveResource('player','enemyReserveResource');g.renderReserveResource('enemy','playerReserveResource');assert.equal(g.$('enemyReserveResource').hidden,false);assert.equal(g.$('playerReserveResource').hidden,true);
});
