const {test} = require('node:test');
const assert = require('node:assert/strict');
const {layout} = require('../assets/ui/viewport.js');

test('landscape sizing respects both axes and all four safe areas', () => {
  const insets = {top:5,bottom:20,left:44,right:12};
  for (const [width,height] of [[667,375],[844,390],[1180,820],[1920,1080],[3840,2160]]) {
    const result = layout(width,height,'auto',insets);
    assert.ok(result.landscapeScale * 1150 <= width - 56 + .01);
    assert.ok(result.landscapeScale * 730 <= height - 25 + .01);
  }
  assert.ok(layout(3840,2160,'auto').landscapeScale > layout(2560,1440,'auto').landscapeScale);
  assert.ok(layout(932,430,'auto',insets).landscapeScale < layout(932,430,'auto').landscapeScale);
});

test('saved display modes still affect menus without forcing a narrow battlefield', () => {
  const scale = layout(2560,1440,'auto').landscapeScale;
  for (const mode of ['auto','mobile','pc','full']) {
    assert.equal(layout(390,844,mode).fluid,false);
    assert.equal(layout(2560,1440,mode).landscapeScale,scale);
  }
  assert.equal(layout(2560,1440,'mobile').fluid,false);
  assert.equal(layout(2560,1440,'pc').fluid,true);
});
