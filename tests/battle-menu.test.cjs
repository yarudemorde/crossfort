const {test}=require('node:test'),assert=require('node:assert/strict');
const {environment,Core,settle}=require('./lan-harness.cjs');
function deck(g){const d=Core.starterDeck('黄',Core.catalogFromPools(g.CARD_POOLS,g.CARD_IDS));d.id='saved-yellow';d.name='保存済み';g.savedDecks=[d];return d;}
test('CPU match picks each of the six opponents uniformly without reading custom conditions',()=>{
 const g=environment(),calls=[];deck(g);g.startGame=(...args)=>calls.push(args);g.battleMenuMode='cpu';g.setupMode='local';g.setupFirstChoice='enemy';g.setupEnemyDeckId='stale';g.setupEnemyColor='白';g.$('cpuMatchDeck').value='saved:saved-yellow';let randomCalls=0;
 for(let i=0;i<600;i++){g.gameRandom=()=>{randomCalls++;return (i%6+.5)/6;};g.beginConfiguredGame();}
 const counts=Object.fromEntries(Array.from(g.CPU_MATCH_COLORS,c=>[c,0]));for(const args of calls){counts[args[1]]++;assert.equal(args[0],'黄');assert.equal(args[2],'cpu');assert.equal(args[3],'saved-yellow');assert.equal(args[4],'');assert.equal(args[5],'random');}
 assert.deepEqual(Object.values(counts),[100,100,100,100,100,100]);assert.equal(randomCalls,600);assert.equal(g.setupMode,'local');assert.equal(g.setupFirstChoice,'enemy');assert.equal(g.setupEnemyDeckId,'stale');
});
test('invalid quick-match selections do not draw randomness or start a battle; saved decks remain identical',()=>{
 const g=environment(),saved=deck(g),before=JSON.stringify(saved);let starts=0;g.startGame=()=>starts++;g.gameRandom=()=>{throw Error('unexpected random selection');};
 for(const value of ['saved:deleted','starter:invalid']){g.$('cpuMatchDeck').value=value;g.beginCpuMatch();assert.ok(g.$('cpuMatchError').textContent);}
 assert.equal(starts,0);assert.equal(JSON.stringify(g.savedDecks[0]),before);
});
test('custom mode keeps the full original configuration and CPU deck changes remain separate',()=>{
 const g=environment(),calls=[];g.startGame=(...args)=>calls.push(args);g.battleMenuMode='custom';g.setupPlayerColor='緑';g.setupEnemyColor='赤';g.setupMode='local';g.setupFirstChoice='enemy';g.setupPlayerDeckId='one';g.setupEnemyDeckId='two';g.cpuMatchDeckSelection='starter:黒';g.beginConfiguredGame();assert.deepEqual(calls,[['緑','赤','local','one','two','enemy']]);
});
test('quick CPU start uses random first side in the real engine and retains second-side reserve',async()=>{
 for(const [roll,first,color] of [[.1,'player','緑'],[.9,'enemy','黄']]){const g=environment();deck(g);g.battleMenuMode='cpu';g.$('cpuMatchDeck').value='saved:saved-yellow';g.gameRandom=()=>roll;g.cpuTurn=async()=>{};g.beginCpuMatch();assert.equal(g.state.matchMode,'cpu');assert.equal(g.state.firstSide,first);assert.equal(g.state.enemyColor,color);assert.equal(g.state.playerHand.length+g.state.playerDeck.length,40);assert.equal(g.state.reserveResources.player,first==='enemy'?1:0);assert.equal(g.state.reserveResources.enemy,first==='player'?1:0);await settle();g.state.gameOver=true;}
});
test('new menus are hidden by all outgoing screen routes and the home entry opens the mode chooser',()=>{
 const g=environment();g.showDeckSelect();assert.equal(g.$('battleMenuScreen').style.display,'block');assert.equal(g.$('startScreen').style.display,'none');g.showCpuMatch();assert.equal(g.$('battleMenuScreen').style.display,'none');assert.equal(g.$('cpuSetupScreen').style.display,'block');g.showCustomMatch();assert.equal(g.$('cpuSetupScreen').style.display,'none');assert.equal(g.$('startScreen').style.display,'flex');assert.equal(g.battleMenuMode,'custom');g.showHome();assert.equal(g.$('battleMenuScreen').style.display,'none');assert.equal(g.$('cpuSetupScreen').style.display,'none');
});
