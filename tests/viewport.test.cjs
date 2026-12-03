const {test}=require('node:test'),assert=require('node:assert/strict');
const {layout}=require('../assets/ui/viewport.js');
test('viewport fitting uses both dimensions and keeps every battle row within the available height',()=>{
 for(const [w,h] of [[768,1024],[1920,1080],[2560,1440],[3840,2160],[1440,2560],[1000,650]]){
  const v=layout(w,h,'full',{top:20,bottom:12});assert.equal(v.fluid,true);assert.equal(v.battleWidth,w);assert.ok(v.battleScale*818+44<=h+.01);assert.ok(v.battleScale*570+16<=w+.01);
 }
 assert.ok(layout(3840,2160,'full').battleScale>layout(2560,1440,'full').battleScale);assert.ok(layout(1440,2560,'full').battleScale>layout(768,1024,'full').battleScale);
});
test('mobile mode and phone viewports preserve the existing compact presentation',()=>{
 for(const mode of ['auto','full','pc','mobile'])assert.equal(layout(390,844,mode).fluid,false);
 assert.equal(layout(2560,1440,'mobile').fluid,false);assert.equal(layout(2560,1440,'pc').battleWidth,1180);assert.equal(layout(2560,1440,'auto').battleWidth,2560);
});
