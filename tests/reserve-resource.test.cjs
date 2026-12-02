const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {environment,cloneCard}=require('./lan-harness.cjs');
function game(first='enemy',mode='local'){
 const g=environment();g.setTimeout=()=>0;g.drawCard=async(side)=>{var card=g.deckFor(side).shift();if(card&&g.handFor(side).length<8)g.handFor(side).push(card);};g.startGame('黄','白',mode,'','',first);g.state.playerHand=[];g.state.enemyHand=[];g.state.playerDeck=[];g.state.enemyDeck=[];g.state.playerTurn=true;return g;
}
async function play(g,name,lane=0){const c=cloneCard(g,name);g.state.playerHand.push(c);g.state.selectedCard=g.state.playerHand.indexOf(c);g.state.selectedSlot=lane;await g.playSelectedCard();return c;}
test('first side has no reserve; second side starts off, and a new match resets all state',async()=>{
 for(const first of ['player','enemy']){const g=game(first);assert.equal(g.reserveResourceFor(first),0);const second=g.otherSide(first);assert.equal(g.reserveResourceFor(second),1);assert.equal(g.isReserveArmed(second),false);g.state.playerTurn=second==='player';await g.useReserveResource(second);g.startGame('白','赤','local','','',first);assert.equal(g.reserveResourceFor(second),1);assert.equal(g.isReserveArmed(second),false);assert.equal(g.state.reserveUsedTurn[second],null);assert.equal(g.manaFor(second),1);}
});
test('on/off cycles add and remove only virtual mana without consuming or accumulating it',async()=>{
 const g=game();for(let i=0;i<8;i++){assert.equal(await g.useReserveResource('player'),true);assert.equal(g.state.mana,2);assert.equal(g.normalManaFor('player'),1);assert.equal(g.state.maxMana,1);assert.equal(g.reserveResourceFor('player'),1);assert.equal(g.state.reserveUsedTurn.player,null);assert.equal(await g.useReserveResource('player'),true);assert.equal(g.state.mana,1);assert.equal(g.isReserveArmed('player'),false);assert.equal(g.reserveResourceFor('player'),1);}
});
test('normal mana is paid first; partial payments and zero-cost actions leave reserve reversible',async()=>{
 const g=game();g.state.mana=g.state.maxMana=3;await g.useReserveResource('player');g.spendMana('player',1);assert.equal(g.state.mana,3);assert.equal(g.normalManaFor('player'),2);assert.equal(g.isReserveArmed('player'),true);g.spendMana('player',0);assert.equal(g.reserveResourceFor('player'),1);await g.useReserveResource('player');assert.equal(g.state.mana,2);assert.equal(g.reserveResourceFor('player'),1);assert.equal(g.state.reserveUsedTurn.player,null);
});
test('actual unit payment consumes the blue reserve once and forbids further toggles',async()=>{
 const g=game();await g.useReserveResource('player');const unit=await play(g,'クロスフォート兵');assert.equal(g.state.playerBoard[0],unit);assert.equal(g.state.mana,0);assert.equal(g.reserveResourceFor('player'),0);assert.equal(g.isReserveArmed('player'),false);assert.equal(g.state.reserveUsedTurn.player,1);assert.equal(await g.useReserveResource('player'),false);assert.equal(g.state.maxMana,1);
});
test('spell payment consumes the reserve, while merely enabling updates playability without changing card costs',async()=>{
 const g=game(),spell=cloneCard(g,'地底に息づく抵抗');g.state.playerHand=[spell];assert.equal(g.getPlayableActions('player').length,0);await g.useReserveResource('player');assert.ok(g.getPlayableActions('player').some(a=>a.card===spell));assert.equal(spell.cost,2);assert.equal(g.reserveResourceFor('player'),1);g.state.selectedCard=0;await g.playSelectedCard();assert.equal(g.state.mana,0);assert.equal(g.reserveResourceFor('player'),0);assert.equal(g.state.playerHand.length,2);
});
test('dive and paid discovery consume the selected reserve through the shared payment path',async()=>{
 const g=game(),diver=cloneCard(g,'人食いクラゲ');await g.useReserveResource('player');g.state.playerHand=[diver];g.state.selectedCard=0;g.state.selectedSlot=0;await g.playSelectedCard('dive');assert.equal(g.reserveResourceFor('player'),0);assert.equal(g.state.mana,0);assert.equal(g.state.playerBoard[0],null);assert.ok(g.state.playerDeck.includes(diver));
 const h=game(),merchant=cloneCard(h,'武装商人ラズリウス');h.state.mana=0;await h.useReserveResource('player');h.chooseOpenSlot=async()=>0;const context={discoveredCard:merchant,claimed:false};await h.triggerCard(merchant,'onDiscover','player',-1,context);assert.equal(h.reserveResourceFor('player'),0);assert.equal(h.state.mana,0);assert.equal(h.state.playerBoard[0],merchant);assert.equal(context.claimed,true);
});
test('reserve can be enabled after paying a card and is consumed only by the next necessary payment',async()=>{
 const g=game();await play(g,'熱砂の遊撃兵');assert.equal(g.state.mana,0);await g.useReserveResource('player');assert.equal(g.reserveResourceFor('player'),1);await play(g,'禁書の一頁',-1);assert.equal(g.state.mana,0);assert.equal(g.reserveResourceFor('player'),0);assert.equal(g.state.grave[0].name,'禁書の一頁');
});
test('an unused active reserve is turned off at turn end and retained across ordinary and extra turns',async()=>{
 const g=game();await g.useReserveResource('player');g.spendMana('player',1);assert.equal(g.state.mana,1);await g.endTurn();assert.equal(g.isReserveArmed('player'),false);assert.equal(g.reserveResourceFor('player'),1);assert.equal(g.state.mana,2);await g.endTurn();assert.equal(g.state.playerTurn,true);assert.equal(g.state.mana,2);await g.useReserveResource('player');g.state.extraTurns.player=1;await g.endTurn();assert.equal(g.state.playerTurn,true);assert.equal(g.state.mana,2);assert.equal(g.isReserveArmed('player'),false);assert.equal(g.reserveResourceFor('player'),1);
});
test('a consumed reserve does not return on ordinary or extra turns',async()=>{
 const g=game();await g.useReserveResource('player');await play(g,'クロスフォート兵');g.state.extraTurns.player=1;await g.endTurn();assert.equal(g.reserveResourceFor('player'),0);await g.endTurn();await g.endTurn();assert.equal(g.reserveResourceFor('player'),0);
});
test('cap ten rejects activation but still permits cancellation at ten',async()=>{
 const g=game();g.state.mana=10;assert.equal(await g.useReserveResource('player'),false);g.state.mana=9;await g.useReserveResource('player');assert.equal(g.state.mana,10);assert.equal(g.canUseReserveResource('player'),true);await g.useReserveResource('player');assert.equal(g.state.mana,9);assert.equal(g.reserveResourceFor('player'),1);
});
test('real resource gain is preserved; filling normal mana to ten deselects virtual reserve without consuming it',async()=>{
 const g=game();await g.useReserveResource('player');g.changeMana('player',1);assert.equal(g.state.mana,3);assert.equal(g.normalManaFor('player'),2);await g.useReserveResource('player');assert.equal(g.state.mana,2);g.state.mana=9;await g.useReserveResource('player');g.changeMana('player',1);assert.equal(g.state.mana,10);assert.equal(g.isReserveArmed('player'),false);assert.equal(g.reserveResourceFor('player'),1);g.spendMana('player',1);await g.useReserveResource('player');await g.useReserveResource('player');assert.equal(g.state.mana,9);
});
test('opponent turn, first side, game over, animation, choice and active effect all forbid switching',async()=>{
 for(const mutate of [g=>g.state.playerTurn=false,g=>g.state.firstSide='player',g=>g.state.gameOver=true,g=>g.state.animating=true,g=>g.state.choiceRequest={},g=>g.state.targetRequest={},g=>g.effectRuntime().defer++]){const g=game();mutate(g);assert.equal(await g.useReserveResource('player'),false);assert.equal(g.state.mana,1);assert.equal(g.reserveResourceFor('player'),1);}
});
test('fast duplicate input is blocked during transition and stale animation cannot change a new match',async()=>{
 const g=game();let release;g.animateReserveResource=()=>new Promise(r=>release=r);const pending=g.useReserveResource('player');await new Promise(r=>setImmediate(r));assert.equal(g.state.animating,true);assert.equal(await g.useReserveResource('player'),false);assert.equal(g.state.mana,2);assert.equal(g.reserveResourceFor('player'),1);release();await pending;assert.equal(await g.useReserveResource('player'),true);assert.equal(g.state.mana,1);
 const stale=g.useReserveResource('player').catch(e=>e);await new Promise(r=>setImmediate(r));g.startGame('黄','白','local','','','enemy');release();assert.equal(await stale,g.staleBattle);assert.equal(g.state.mana,1);assert.equal(g.isReserveArmed('player'),false);assert.equal(g.reserveResourceFor('player'),1);
});
test('only one of ten sockets is blue while selected; cancelling and paying remove it',async()=>{
 const g=game(),draw=()=>g.renderResourceSlots('player','playerResourceSlots','playerResourceTrack');draw();assert.ok(!g.$('playerResourceSlots').innerHTML.includes('hud_resource_reserve'));await g.useReserveResource('player');draw();assert.equal((g.$('playerResourceSlots').innerHTML.match(/class="resourceSlot /g)||[]).length,10);assert.equal((g.$('playerResourceSlots').innerHTML.match(/filled reserved/g)||[]).length,1);await g.useReserveResource('player');draw();assert.ok(!g.$('playerResourceSlots').innerHTML.includes('hud_resource_reserve'));await g.useReserveResource('player');g.spendMana('player',2);draw();assert.ok(!g.$('playerResourceSlots').innerHTML.includes('hud_resource_reserve'));
});
test('HUD maps the real second side, and the selected button stays available for cancellation',async()=>{
 const g=game();g.renderReserveResource('player','playerReserveResource');g.renderReserveResource('enemy','enemyReserveResource');assert.equal(g.$('playerReserveResource').hidden,false);assert.equal(g.$('enemyReserveResource').hidden,true);await g.useReserveResource('player');g.renderReserveResource('player','playerReserveResource');assert.equal(g.$('playerReserveResource').disabled,false);g.spendMana('player',2);g.renderReserveResource('player','playerReserveResource');assert.equal(g.$('playerReserveResource').disabled,true);g.state.playerTurn=false;g.renderReserveResource('player','enemyReserveResource');g.renderReserveResource('enemy','playerReserveResource');assert.equal(g.$('enemyReserveResource').hidden,false);assert.equal(g.$('playerReserveResource').hidden,true);
});
test('CPU holds without benefit, selects for a lethal plan, and pays the reserve through normal card execution',async()=>{
 const g=game('player','cpu');g.state.playerTurn=false;g.state.enemyHand=[];assert.equal(g.chooseCpuReserveAction('enemy'),null);g.state.enemyHand=[cloneCard(g,'帝国の擲弾兵')];g.state.playerLife=1;assert.ok(g.chooseCpuReserveAction('enemy')?.urgent);g.state.animating=true;await g.executeReserveResource('enemy',true);assert.equal(g.reserveResourceFor('enemy'),1);assert.equal(g.isReserveArmed('enemy'),true);assert.equal(g.chooseCpuReserveAction('enemy'),null);await g.executeBestCpuPlays('enemy',12);assert.equal(g.reserveResourceFor('enemy'),0);assert.equal(g.state.playerLife,0);assert.equal(g.state.gameOver,true);
});
test('battle setup contains no reserve explanation and the confirmation dialog is removed',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');assert.ok(!html.includes('setupReserveRule'));assert.ok(!html.includes('reserveModal'));assert.ok(!html.includes('confirmReserveResource'));assert.ok(!html.includes('このターンの資源を1増やします。'));
});
