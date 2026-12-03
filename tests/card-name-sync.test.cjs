const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {environment,cloneCard,Core,makeEngine,config,settle}=require('./lan-harness.cjs');
const master=require('./fixtures/card-master-names.json');
function balance(g){
 const byId=Object.entries(g.CARD_POOLS).flatMap(([color,rows])=>Array.from(rows,row=>({id:g.CARD_IDS[row[0]],color,stats:Array.from(row).slice(1),rules:g.CARD_RULES[row[0]]||{},species:g.CARD_SPECIES[row[0]]||'',legendary:!!g.CARD_LEGENDARY[row[0]]}))).sort((a,b)=>a.id.localeCompare(b.id));
 let json=JSON.stringify(byId);for(const rename of master.renames)for(const name of [rename.name,rename.newName])json=json.split(name).join(rename.id);
 return crypto.createHash('sha256').update(json).digest('hex');
}
test('all 131 implemented card IDs and all six token names match the master',()=>{
 const g=environment();assert.equal(Object.keys(g.CARD_IDS).length,master.cards.length);
 for(const item of master.cards){assert.equal(g.CARD_IDS[item.name],item.id);assert.equal(g.cardTemplateByName(item.name).row[0],item.name);}
 for(const item of master.tokens){const token=item.id.startsWith('token_unit_p')?g.makeToken(Number(item.id.slice(-1)),'黄'):g.makeNamedToken(item.id);assert.equal(token.name,item.name);}
 assert.equal(balance(g),master.balanceHash,'costs, power, rules, effect text and metadata must retain their previous behavior');
});
test('old saved names, mixed aliases and unchanged ID deck codes retain all forty cards',()=>{
 const g=environment(),deck=Core.starterDeck('黄',Core.catalogFromPools(g.CARD_POOLS,g.CARD_IDS));
 // Use both renamed cards plus eight other yellow cards in a legal deck.
 deck.cards=Object.fromEntries([...master.renames.map(r=>r.name),...g.CARD_POOLS['黄'].map(r=>r[0]).filter(n=>!master.renames.some(r=>r.newName===n)).slice(0,8)].map(n=>[n,4]));
 g.localStorage.getItem=key=>key==='crossfort_decks_v1'?JSON.stringify([deck]):null;
 const loaded=g.loadSavedDecks()[0];assert.equal(g.buildSavedDeck(loaded).length,40);
 for(const r of master.renames){assert.equal(loaded.cards[r.newName],4);assert.equal(loaded.cards[r.name],undefined);assert.equal(g.cardTemplateByName(r.name).row[0],r.newName);}
 g.btoa=v=>Buffer.from(v,'binary').toString('base64');g.atob=v=>Buffer.from(v,'base64').toString('binary');g.TextEncoder=TextEncoder;g.TextDecoder=TextDecoder;
 const code=g.createDeckCode(deck),restored=g.parseDeckCode(code);assert.deepEqual(Core.copy(restored.cards),Core.copy(loaded.cards));
 const mixed={...loaded,cards:{...loaded.cards,[master.renames[0].newName]:2,[master.renames[0].name]:2}};
 assert.equal(g.createDeckCode(mixed),code);assert.equal(g.buildSavedDeck(mixed).length,40);assert.doesNotThrow(()=>Core.validateDeck(loaded,Core.catalogFromPools(g.CARD_POOLS,g.CARD_IDS)));
});
test('renamed spell deals three damage and renamed Meshurka attacks and generates two tokens',async()=>{
 const {g,engine}=makeEngine();engine.start(config(g));await settle();const s=g.state;s.playerTurn=true;s.mana=s.maxMana=10;s.playerBoard.fill(null);s.enemyBoard.fill(null);s.playerLandmarks.fill(null);s.enemyLandmarks.fill(null);s.playerHand=[];s.enemyHand=[];s.enemyDefense.fill(1);s.enemyLife=20;
 const spell=cloneCard(g,'石畳の下より'),mesh=cloneCard(g,'光を求める者メシュルカ'),victim=cloneCard(g,'農民');s.enemyBoard[0]=victim;s.playerHand=[spell,mesh];engine.checkpoint();
 let task=engine.run({kind:'play',side:'player',payload:{cardId:spell._lanId,lane:-1,mode:'normal'}});await settle();const request=engine.getRequest();assert.equal(request.kind,'target');engine.choose('player',request.id,{side:'enemy',index:0});await task;assert.equal(s.enemyBoard[0],null);assert.equal(s.playerHand.filter(c=>c.isToken).length,1);
 engine.checkpoint();await engine.run({kind:'play',side:'player',payload:{cardId:mesh._lanId,lane:0,mode:'normal'}});assert.equal(s.enemyLife,16);assert.equal(s.playerHand.length,3);assert.ok(s.playerHand.every(c=>c.name==='シャマージの怨霊'));engine.stop();
});
