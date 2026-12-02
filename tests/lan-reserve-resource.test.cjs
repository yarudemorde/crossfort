const {test}=require('node:test'),assert=require('node:assert/strict');
const {Core,makeEngine,config,settle}=require('./lan-harness.cjs');
const {Host}=require('../network/session.js');
async function started(){const made=makeEngine();made.engine.start(config(made.g));await settle();made.g.state.firstSide='enemy';made.g.state.playerTurn=true;made.g.state.reserveResources={player:1,enemy:0};made.g.state.reserveUsedTurn={player:null,enemy:null};made.g.state.mana=made.g.state.maxMana=1;made.g.state.animating=false;made.engine.checkpoint();return made;}
test('LAN authority executes reserve, maps public state and rejects repeat, first-side and out-of-turn commands',async()=>{
 const {g,engine,events}=await started();await engine.run({side:'player',kind:'reserve',payload:{amount:999}});assert.equal(g.state.mana,2);assert.equal(g.state.maxMana,1);assert.equal(g.state.reserveResources.player,0);
 const own=Core.project(g.state,'player').state,foe=Core.project(g.state,'enemy').state;assert.equal(own.reserveResources.player,0);assert.equal(foe.reserveResources.enemy,0);assert.equal(foe.enemyMana,2);assert.equal(foe.enemyMaxMana,1);assert.equal(foe.firstSide,'player');assert.equal(foe.reserveUsedTurn.enemy,1);
 assert.equal(events.filter(e=>e.type==='visual'&&e.event.kind==='reserve').length,1);
 await assert.rejects(engine.run({side:'player',kind:'reserve',payload:{}}));await assert.rejects(engine.run({side:'enemy',kind:'reserve',payload:{}}));
 g.state.playerTurn=false;g.state.reserveResources.enemy=1;await assert.rejects(engine.run({side:'enemy',kind:'reserve',payload:{}}));assert.equal(g.state.enemyMana,1);engine.stop();
});
test('LAN reload in the reserve animation replays the pending command once and retains the spent stable state',async()=>{
 const first=await started();const stable=first.engine.checkpoint(),command={side:'player',kind:'reserve',payload:{}};
 let release;first.g.animateReserveResource=()=>new Promise(r=>release=r);const task=first.engine.run(command);await settle();assert.equal(first.g.state.mana,2);assert.equal(first.g.state.reserveResources.player,0);assert.equal(first.engine.isRunning(),true);
 const second=makeEngine();await second.engine.recover(config(second.g),stable,{command,inputs:[]});assert.equal(second.g.state.mana,2);assert.equal(second.g.state.maxMana,1);assert.equal(second.g.state.reserveResources.player,0);assert.equal(second.g.state.reserveUsedTurn.player,1);
 const third=makeEngine();await third.engine.recover(config(third.g),second.engine.checkpoint(),null);assert.equal(third.g.state.mana,2);assert.equal(third.g.state.reserveResources.player,0);await assert.rejects(third.engine.run(command));
 release();await task;for(const m of [first,second,third])m.engine.stop();
});
test('LAN command gate recognizes reserve and rejects duplicate packets and stale versions',()=>{
 const gate=new Core.Gate('m',{player:'p',enemy:'e'}),packet={protocol:1,matchId:'m',playerId:'p',seq:1,version:5,kind:'reserve',payload:{}};
 assert.equal(gate.accept(packet,'player',5,false,null).ok,true);assert.equal(gate.accept(packet,'player',5,false,null).duplicate,true);assert.equal(gate.accept({...packet,seq:2,version:4},'player',5,false,null).ok,false);assert.equal(gate.accept({...packet,seq:3},'player',5,true,null).ok,false);
});
test('host duplicate reserve command changes mana once and publishes matching spent status to both clients',async()=>{
 let host;const made=makeEngine(m=>host&&host.fromEngine(m)),g=made.g,engine=made.engine,last={};
 host=new Host({engine,catalog:Core.catalogFromPools(g.CARD_POOLS,g.CARD_IDS),players:{player:'p',enemy:'e'},names:{player:'H',enemy:'G'},persist(){},deliver(s,m){if(m.type==='frame')last[s]=JSON.parse(JSON.stringify(m));},newId:()=> 'reserve-match',seed:()=>123});
 await host.setReady('player',Core.starterDeck('黄',host.catalog),true);await host.setReady('enemy',Core.starterDeck('白',host.catalog),true);await host.setOnline(true);await settle();g.state.firstSide='enemy';g.state.playerTurn=true;g.state.reserveResources={player:1,enemy:0};g.state.mana=g.state.maxMana=1;g.state.animating=false;host.stable=engine.checkpoint();
 const packet={protocol:1,matchId:host.config.matchId,playerId:'p',seq:1,version:host.version,kind:'reserve',payload:{}};host.command(packet,'player');host.command(packet,'player');await settle();assert.equal(g.state.mana,2);assert.equal(last.player.view.state.reserveResources.player,0);assert.equal(last.enemy.view.state.reserveResources.enemy,0);assert.equal(last.enemy.view.state.enemyMana,2);assert.equal(host.journal,null);engine.stop();
});
