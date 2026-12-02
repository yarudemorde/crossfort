const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,cloneCard,Core}=require('./lan-harness.cjs');
const names=['失われた都シャマージ','熱砂の遊撃兵','砂漠の伏兵','地底に息づく抵抗','地下回廊の刺客','静謐を破る足音','太陽知らずの守衛','隷属の末裔メシュルカ'];
const tokenId='token_unit_shamaji_wraith';
function fresh(mode='local'){
 const g=environment();g.state={generation:1,gameOver:false,animating:false,matchMode:mode,playerTurn:true,turn:1,firstSide:'player',playerLife:20,enemyLife:20,mana:10,enemyMana:10,maxMana:10,enemyMaxMana:10,selectedCard:-1,selectedSlot:-1,playerBoard:Array(5).fill(null),enemyBoard:Array(5).fill(null),playerLandmarks:Array(5).fill(null),enemyLandmarks:Array(5).fill(null),playerDefense:Array(5).fill(0),enemyDefense:Array(5).fill(0),playerHand:[],enemyHand:[],playerDeck:[],enemyDeck:[],grave:[],enemyGrave:[],extraTurns:{player:0,enemy:0}};
 g.logs=[];g.logMsg=m=>g.logs.push(m);g.landmarkCard=()=>null;
 g.chooseOpenSlot=async(side,target,prompt,zone,card,context)=>{const b=zone==='landmark'?g.landmarkFor(target):g.boardFor(target);return b.findIndex((c,i)=>!c&&!(context?.excludedLanes||[]).includes(i));};
 g.chooseZoneCard=async(side,cards)=>cards[0]||null;
 g.chooseTarget=async(side,target,prompt,filter)=>{const b=g.boardFor(target),i=b.findIndex((c,i)=>c&&(!filter||filter(c,i)));return i>=0?{side:target,index:i}:null;};
 g.chooseRevengeCard=async()=>null;
 return g;
}
function c(g,name){return cloneCard(g,name);}
function w(g){return g.makeNamedToken(tokenId);}
async function play(g,card,lane=0,side='player',mode='normal'){
 const hand=g.handFor(side);if(!hand.includes(card))hand.push(card);
 return g.executePlayAction({card,side,handIndex:hand.indexOf(card),lane,mode,cost:mode==='dive'?g.diveCost(card,side):g.effectiveCost(card,side)});
}
function lm(g,count=0,lane=4){const card=c(g,names[0]);card.deploymentCount=count;g.state.playerLandmarks[lane]=card;return card;}
function onBoard(g,card,lane=0,side='player'){g.boardFor(side)[lane]=card;return card;}
async function hit(g,card,lane=0,side='player'){card.canAttack=true;return g.executeAttackAction({card,side,lane,destination:lane});}
test('all eight yellow cards and named token match the checked card master with the explicit count-five override',()=>{
 const g=fresh(),master=require('./fixtures/yellow-set3-master.json');
 for(const expected of master.cards){
  const card=c(g,expected.name);
  assert.deepEqual({id:card.id,name:card.name,color:card.color,species:card.species,cost:card.cost,power:card.power??null,text:card.text,type:card.type,legendary:card.legendary,set:g.CARD_SETS[card.id.slice(0,4)]},expected);
 }
 const token=w(g),expected=master.token;
 assert.deepEqual(Object.fromEntries(Object.keys(expected).map(key=>[key,token[key]])),expected);
});
test('eight stable third-set yellow definitions, deck legality, token exclusion and independent instances',()=>{
 const g=fresh(),ids=Object.values(g.CARD_IDS),catalog=Core.catalogFromPools(g.CARD_POOLS,g.CARD_IDS);
 assert.equal(new Set(ids).size,ids.length);
 for(let i=0;i<names.length;i++){const card=c(g,names[i]);assert.equal(card.id,`C003-${String(25+i).padStart(3,'0')}`);assert.equal(card.color,'黄');assert.equal(card.species,'');assert.equal(card.legendary,i===7);assert.ok(catalog[names[i]]);}
 assert.doesNotThrow(()=>Core.validateDeck({colors:['黄'],cards:Object.fromEntries([...names,'サルベージ','流砂乗り'].map(n=>[n,4]))},catalog));
 assert.equal(catalog['シャマージの怨霊'],undefined);assert.equal(g.cardTemplateByName('シャマージの怨霊'),null);
 const a=w(g),b=w(g);a.power+=3;assert.equal(b.power,1);assert.equal(a.basePower,1);assert.equal(a.cost,1);assert.equal(a.id,tokenId);assert.equal(a.species,'トークン');
 assert.throws(()=>Core.validateDeck({colors:['黄'],cards:{'シャマージの怨霊':4,...Object.fromEntries(names.map(n=>[n,4]))}},catalog));
});
test('human token placement costs one, attacks through the shared path and preserves normal attack allowance',async()=>{
 const g=fresh(),token=w(g);g.state.playerHand=[token];g.state.selectedCard=0;g.state.selectedSlot=2;
 await g.playSelectedCard();assert.equal(g.state.mana,9);assert.equal(g.state.enemyDefense[2],1);assert.equal(g.state.enemyLife,20);assert.equal(g.state.playerBoard[2],token);assert.equal(token.canAttack,false);assert.equal(token.attacksUsedThisTurn,0);assert.equal(g.state.animating,false);
 g.state.enemyDefense[2]=1;await hit(g,token,2);assert.equal(g.state.enemyLife,19);assert.equal(g.state.playerBoard[2],null);assert.equal(g.state.grave.length,0);
 assert.ok(g.logs.some(x=>x.includes('自身の効果で破壊')));
});
test('named token on positive LIFE damage self-destructs and skirmisher attacks without spending its normal attack',async()=>{
 const g=fresh(),scout=onBoard(g,c(g,names[1]),0);scout.canAttack=true;g.state.enemyDefense[0]=1;g.state.enemyDefense[2]=1;
 await play(g,w(g),2);assert.equal(g.state.playerBoard[2],null);assert.equal(g.state.enemyLife,18);assert.equal(scout.canAttack,true);assert.equal(scout.attacksUsedThisTurn,undefined);assert.equal(g.state.grave.length,0);
});
test('damage reduction and combat immunity cause zero actual damage and no damage listener',async()=>{
 for(const targetName of ['王室近衛兵','【闘争の月】ムレブス']){
  const g=fresh(),token=w(g);token.power=1;onBoard(g,c(g,targetName),2,'enemy');
  // A direct damage call isolates prevention from the lethal counterattack.
  onBoard(g,token,0);const amount=await g.damage(g.state.enemyBoard,2,1,'enemy',false,{sourceType:'combat',sourceSide:'player',sourceCard:token});
  assert.equal(amount,0);assert.equal(g.state.playerBoard[0],token);
 }
});
test('counterattack damage triggers assassin even when it dies in a simultaneous trade',async()=>{
 const g=fresh(),assassin=onBoard(g,c(g,names[4]),2,'enemy'),attacker=onBoard(g,c(g,'農民'),2);attacker.power=3;
 await hit(g,attacker,2);assert.equal(g.state.playerBoard[2],null);assert.equal(g.state.enemyBoard[2],null);assert.equal(g.state.enemyHand.length,1);assert.equal(g.state.enemyHand[0].id,tokenId);assert.equal(g.state.enemyGrave[0],assassin);
});
test('automatic entry attack respects adjacent guard and applies one death notification when counterattack kills wraith',async()=>{
 const g=fresh(),guard=onBoard(g,c(g,'王国の重装歩兵'),1,'enemy'),scout=onBoard(g,c(g,names[1]),4);g.state.enemyDefense[4]=1;
 await play(g,w(g),2);assert.equal(guard.power,2);assert.equal(g.state.enemyDefense[2],0);assert.equal(g.state.playerBoard[2],null);assert.equal(g.state.enemyLife,19);assert.equal(g.logs.filter(x=>x.includes('熱砂の遊撃兵が効果によって攻撃')).length,1);assert.equal(g.logs.some(x=>x.includes('自身の効果で破壊')),false);assert.ok(scout);
});
test('assassin creates one token for unit or LIFE damage, none for a wall or zero damage',async()=>{
 const g=fresh(),assassin=onBoard(g,c(g,names[4]),0);
 await hit(g,assassin);assert.equal(g.state.playerHand.length,0);
 await hit(g,assassin);assert.equal(g.state.playerHand.length,1);
 onBoard(g,c(g,'クロスフォートの城壁'),0,'enemy');await hit(g,assassin);assert.equal(g.state.playerHand.length,2);
 const immune=c(g,'【闘争の月】ムレブス');onBoard(g,immune,0,'enemy');assassin.power=8;await hit(g,assassin);assert.equal(g.state.playerHand.length,2);
});
test('retaliating wraith self-destruction does not damage a replacement in its slot',async()=>{
 const g=fresh(),token=onBoard(g,w(g),2,'enemy'),attacker=onBoard(g,c(g,'農民'),2);attacker.power=8;
 await hit(g,attacker,2);assert.equal(g.state.enemyBoard[2],null);assert.equal(attacker.power,7);assert.equal(g.state.enemyGrave.length,0);
});
test('two friendly destructions trigger twice on the opponent turn, landmarks and bounce do not',async()=>{
 const g=fresh(),scout=onBoard(g,c(g,names[1]),0);g.state.playerTurn=false;g.state.enemyDefense[0]=1;
 onBoard(g,w(g),2);onBoard(g,w(g),3);await g.destroy('player',2);await g.destroy('player',3);
 assert.equal(g.state.enemyLife,17);assert.equal(scout.attacksUsedThisTurn,undefined);
 g.state.playerLandmarks[2]=c(g,'クロスフォート城');await g.destroyLandmark('player',2);assert.equal(g.state.enemyLife,17);
 const ally=onBoard(g,c(g,'農民'),2);await g.executeActions([{type:'returnUnitToHand',target:'allyUnit'}],'player',2,ally,{});assert.equal(g.state.enemyLife,17);
});
test('automatic attacks obey cannotAttack and skip destroyed or resurrected sources of old events',async()=>{
 const g=fresh(),scout=onBoard(g,c(g,names[1]),0),rt=g.effectRuntime();g.addTemporaryRestriction(scout,'player',{cannotAttack:true});onBoard(g,w(g),2);await g.destroy('player',2);assert.equal(g.state.enemyDefense[0],0);
 delete scout.temporaryEffects;rt.defer++;g.queueEffect({kind:'attack',side:'player',card:scout});await g.destroy('player',0);g.state.grave.splice(0);onBoard(g,scout,0);await g.resolveCardEnteredSlot('player',0,scout);rt.defer--;await g.drainEffects();assert.equal(g.state.enemyDefense[0],0);
});
test('ambusher soul effect, generation spells and hand limit eight',async()=>{
 const g=fresh();onBoard(g,c(g,names[2]),0);await g.destroy('player',0);assert.equal(g.state.playerHand[0].id,tokenId);
 await play(g,c(g,names[3]),-1);assert.equal(g.state.playerHand.length,3);
 const target=onBoard(g,c(g,'王国の重装歩兵'),0,'enemy');await play(g,c(g,names[5]),-1);assert.equal(g.state.enemyBoard[0],null);assert.ok(g.state.enemyGrave.includes(target));assert.equal(g.state.playerHand.length,4);
 while(g.state.playerHand.length<7)g.state.playerHand.push(w(g));await play(g,c(g,names[3]),-1);assert.equal(g.state.playerHand.length,8);
});
test('guard spawns only snapshotted adjacent empty lanes, resolves left before right and counts all placements',async()=>{
 const g=fresh(),landmark=lm(g,2),scout=onBoard(g,c(g,names[1]),4);g.state.enemyDefense.fill(1);
 const entries=[],original=g.resolveCardEnteredSlot;g.resolveCardEnteredSlot=async(s,l,c)=>{entries.push([l,c.name,g.state.enemyLife]);return original(s,l,c);};
 await play(g,c(g,names[6]),2);assert.deepEqual(entries.map(x=>x[0]),[2,1,3]);assert.equal(landmark.deploymentCount,0);assert.equal(g.state.playerBoard[1],null);assert.equal(g.state.playerBoard[3],null);assert.equal(g.state.enemyLife,15);assert.equal(entries[2][2],18);assert.equal(g.state.mana,6);assert.ok(scout);
});
test('guard edge lanes, full adjacency and distant empty lanes',async()=>{
 for(const lane of [0,4]){const g=fresh();await play(g,c(g,names[6]),lane);assert.equal(g.state.playerBoard.filter(Boolean).length,2);assert.equal(g.state.playerBoard[lane===0?1:3].id,tokenId);}
 const g=fresh();onBoard(g,c(g,'農民'),1);onBoard(g,c(g,'農民'),3);await play(g,c(g,names[6]),2);assert.equal(g.state.playerBoard.filter(Boolean).length,3);assert.equal(g.state.playerBoard[0],null);assert.equal(g.state.playerBoard[4],null);
});
test('four to five buffs only current hand unit instances including tokens, resets and repeats independently',async()=>{
 const g=fresh(),a=lm(g,4,0),b=lm(g,0,1),handUnit=c(g,'農民'),handToken=w(g),spell=c(g,names[3]),deckUnit=c(g,'農民'),graveUnit=c(g,'農民'),boardUnit=onBoard(g,c(g,'農民'),4);
 g.state.playerHand=[handUnit,handToken,spell];g.state.playerDeck=[deckUnit];g.state.grave=[graveUnit];
 await play(g,c(g,names[1]),2);assert.equal(a.deploymentCount,0);assert.equal(b.deploymentCount,1);assert.equal(handUnit.power,3);assert.equal(handToken.power,2);assert.equal(handToken.basePower,1);assert.equal(deckUnit.power,2);assert.equal(graveUnit.power,2);assert.equal(boardUnit.power,2);assert.equal(spell.power,undefined);assert.equal(w(g).power,1);
 await play(g,handToken,3);assert.equal(handToken.power,2);assert.equal(a.deploymentCount,1);assert.equal(b.deploymentCount,2);assert.equal(c(g,'農民').power,2);
 a.deploymentCount=4;b.deploymentCount=0;g.state.playerBoard[2]=null;await play(g,c(g,names[1]),2);assert.equal(handUnit.power,4);assert.equal(a.deploymentCount,0);
});
test('multiple landmarks trigger on the same placement without sharing counters or changing printed power',async()=>{
 const g=fresh(),a=lm(g,4,0),b=lm(g,4,1),unit=c(g,'農民');g.state.playerHand=[unit];await play(g,c(g,names[1]),2);assert.equal(unit.power,4);assert.equal(unit.permanentPowerBonus,2);assert.equal(a.deploymentCount,0);assert.equal(b.deploymentCount,0);assert.equal(unit.basePower,2);
});
test('ten actual placements trigger two independent five-count cycles and stack hand buffs',async()=>{
 const g=fresh(),landmark=lm(g),unit=c(g,'農民'),token=w(g);g.state.playerHand=[unit,token];
 for(let i=1;i<=10;i++){
  if(g.state.playerBoard[0])await g.destroy('player',0);
  await play(g,c(g,names[1]),0);
  assert.equal(landmark.deploymentCount,i%5);assert.equal(unit.power,2+Math.floor(i/5));assert.equal(token.power,1+Math.floor(i/5));
 }
 assert.equal(unit.permanentPowerBonus,2);assert.equal(token.permanentPowerBonus,2);assert.equal(w(g).power,1);
});
test('placement is counted before burning kills a unit; slot movement never counts',async()=>{
 const g=fresh(),landmark=lm(g,4),unit=c(g,names[1]),hand=w(g);g.state.playerHand=[hand];g.setLaneStatus('player',2,'burning');await play(g,unit,2);assert.equal(landmark.deploymentCount,0);assert.equal(hand.power,2);assert.equal(g.state.playerBoard[2],null);
 const moving=onBoard(g,c(g,'緋帳の曲芸兵'),1);moving.canAttack=true;await g.executeAttackAction({side:'player',card:moving,lane:1,destination:2});assert.equal(landmark.deploymentCount,0);
});
test('grave, hand effect, discovery, dive and soul redeployment all share placement counting',async()=>{
 const g=fresh(),landmark=lm(g),unit=c(g,names[1]);g.state.grave.push(unit);await g.deployFromZone('player',g.state.grave,{unitOnly:true});assert.equal(landmark.deploymentCount,1);
 const handUnit=c(g,names[2]);g.state.playerHand=[handUnit];await g.deployFromZone('player',g.state.playerHand,{unitOnly:true});assert.equal(landmark.deploymentCount,2);
 const discovered=c(g,'奇襲する砂蜘蛛');await g.executeActions([{type:'deploySelf'}],'player',-1,discovered,{discoveredCard:discovered,claimed:false});assert.equal(landmark.deploymentCount,3);
 await play(g,c(g,'海底の徘徊者'),3,'player','dive');assert.equal(landmark.deploymentCount,4);assert.equal(g.state.playerBoard[3],null);
 const soul=c(g,'女教皇アウローン');g.state.grave.push(soul);g.state.playerLandmarks[3]=c(g,'黄金色の聖杯');g.chooseRelicSlot=async()=>3;await g.resolveSoulEcho('player',3,soul);assert.equal(landmark.deploymentCount,0);
});
test('Meshurka normal and revenge placements attack, generate wraiths and retain normal attack allowance',async()=>{
 for(const revenge of [false,true]){
  const g=fresh(),landmark=lm(g),mesh=c(g,names[7]);g.state.playerHand=[mesh];g.state.enemyDefense.fill(1);
  if(revenge)await g.useRevengeCard('player',mesh);else await play(g,mesh,0);
  assert.equal(g.state.enemyLife,16);assert.equal(g.state.playerHand[0].id,tokenId);assert.equal(mesh.canAttack,false);assert.equal(mesh.attacksUsedThisTurn,0);assert.equal(landmark.deploymentCount,1);assert.equal(g.state.mana,revenge?10:5);assert.equal(g.state.playerHand.length,2);assert.ok(g.state.playerHand.every(c=>c.id===tokenId&&c.power===1));assert.notEqual(g.state.playerHand[0],g.state.playerHand[1]);
 }
 const g=fresh(),mesh=c(g,names[7]);g.state.playerHand=[mesh];assert.equal(g.revengeCards('player',3).length,0);assert.equal(g.revengeCards('player',4)[0],mesh);
});
test('actual revenge during LIFE damage resolves Meshurka on the opponent turn and counts placement',async()=>{
 const g=fresh(),mesh=c(g,names[7]),landmark=lm(g);g.state.playerTurn=false;g.state.playerHand=[mesh];g.state.enemyDefense[0]=1;
 let selected=false;g.chooseRevengeCard=async(s,cards)=>{if(selected)return null;selected=true;return cards[0];};
 await g.changeLife('player',-4,{sourceType:'ability'});assert.equal(g.state.playerLife,16);assert.equal(g.state.enemyLife,16);assert.equal(landmark.deploymentCount,1);assert.equal(g.state.playerHand[0].id,tokenId);assert.equal(g.state.playerHand.length,2);assert.equal(g.state.mana,10);
});
test('Meshurka generates two fresh one-power tokens on every attack and respects the eight-card cap',async()=>{
 const g=fresh(),mesh=c(g,names[7]);await play(g,mesh,0);assert.equal(g.state.playerHand.length,2);
 await hit(g,mesh,0);assert.equal(g.state.playerHand.length,4);assert.equal(new Set(g.state.playerHand).size,4);assert.ok(g.state.playerHand.every(card=>card.id===tokenId&&card.cost===1&&card.power===1));
 while(g.state.playerHand.length<7)g.state.playerHand.push(c(g,'農民'));
 await hit(g,mesh,0);assert.equal(g.state.playerHand.length,8);assert.equal(g.state.playerHand[7].id,tokenId);assert.equal(g.state.playerHand[7].power,1);
});
test('guard placed inside revenge during an existing queue resolves each token chain before the next',async()=>{
 const g=fresh(),source=onBoard(g,c(g,names[7]),0);g.state.enemyDefense[0]=1;
 const guard=c(g,names[6]);g.CARD_RULES[guard.name].revenge=4;g.state.enemyHand=[guard];g.state.playerDefense.fill(1);
 g.chooseOpenSlot=async()=>2;let chosen=false;g.chooseRevengeCard=async(s,cards)=>{if(chosen)return null;chosen=true;return cards[0];};
 const order=[],base=g.animateCard;g.animateCard=(s,l)=>{order.push([s,l]);base(s,l);};
 await g.triggerCard(source,'onPlay','player',0,{});assert.deepEqual(order,[['player',0],['enemy',1],['enemy',3]]);assert.equal(g.state.playerLife,18);assert.equal(g.state.enemyBoard[1],null);assert.equal(g.state.enemyBoard[3],null);
});
test('no user input unlocks during automatic attack chains',async()=>{
 const g=fresh(),scout=onBoard(g,c(g,names[1]),4),guard=c(g,names[6]);g.state.enemyDefense.fill(1);g.state.playerHand=[guard];g.state.selectedCard=0;g.state.selectedSlot=2;
 let checks=0;g.wait=async()=>{assert.equal(g.state.animating,true);checks++;const before=g.state.mana;await g.playSelectedCard();await g.attack('player',4);assert.equal(g.state.mana,before);};
 await g.playSelectedCard();assert.ok(checks>=4);assert.equal(g.state.animating,false);assert.equal(g.state.enemyLife,15);assert.equal(g.state.mana,6);assert.ok(scout);
});
test('CPU scores early landmark, near-threshold hand buff, adjacent slots, entry lethal and token fragility',()=>{
 const g=fresh('cpu'),landmark=c(g,names[0]),mesh=c(g,names[7]),token=w(g),guard=c(g,names[6]);g.state.playerHand=[landmark,mesh,token,guard];
 assert.ok(g.aiComboOrderScore(landmark,0,0,'player',9)>0);
 const l=lm(g,0);const early=g.aiDeploymentCounterValue('player',1,token);l.deploymentCount=4;assert.ok(g.aiDeploymentCounterValue('player',1,token)>early+1);
 g.state.enemyDefense.fill(1);g.state.enemyLife=4;assert.equal(g.evaluatePlayAction(mesh,1,0,'player','normal',5).lethal,true);
 const center=g.aiYellowProjection(guard,2,'player',false);onBoard(g,c(g,'農民'),1);const blocked=g.aiYellowProjection(guard,2,'player',false);assert.equal(center.placements,3);assert.equal(blocked.placements,2);assert.ok(center.score>blocked.score);
 assert.equal(g.aiYellowProjection(token,0,'player',false).retained,false);assert.equal(g.aiDefensivePlacementScore(token,0,'player').preventsLethal,false);
 const plain=c(g,'農民');plain.cost=1;assert.ok(g.evaluateCard(token,'player')<g.evaluateCard(plain,'player'));
 g.state.playerBoard[1]=null;const scout=onBoard(g,c(g,names[1]),4);g.state.enemyLife=5;const combo=g.aiYellowProjection(guard,2,'player',false);assert.ok(combo.lifeDamage>=5);assert.ok(scout);
});
test('LAN card projection exposes counter and buff only to allowed recipients',()=>{
 const g=fresh(),landmark=lm(g,2),token=w(g);token.power=2;token.permanentPowerBonus=1;g.state.playerHand=[token];
 const own=Core.project(g.state,'player').state,foe=Core.project(g.state,'enemy').state;
 assert.equal(own.playerLandmarks[4].deploymentCount,2);assert.equal(own.playerHand[0].power,2);assert.equal(own.playerHand[0].permanentPowerBonus,1);assert.equal(foe.enemyLandmarks[4].deploymentCount,2);assert.equal(foe.enemyHand[0].power,undefined);assert.equal(landmark.deploymentCount,2);
});
