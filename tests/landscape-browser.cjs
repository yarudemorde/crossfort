const {chromium, webkit} = require(process.env.CROSSFORT_PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const root = path.join(__dirname, '..');
const sizes = [
  [667, 375, true], [812, 375, true], [844, 390, true], [852, 393, true], [932, 430, true],
  [1024, 768, true], [1180, 820, true], [1280, 720, false], [1366, 768, false],
  [1920, 1080, false], [2560, 1440, false], [3840, 2160, false],
];
const zones = ['enemyDefense', 'enemyLandmarks', 'enemyBoard', 'playerBoard', 'playerLandmarks', 'playerDefense'];
const contentTypes = {'.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png'};

function serve(req, res) {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = path.join(root, pathname === '/' ? 'index.html' : pathname);
  try {
    res.setHeader('Content-Type', contentTypes[path.extname(file)] || 'application/octet-stream');
    res.end(fs.readFileSync(file));
  } catch {
    res.writeHead(404).end();
  }
}

async function setup(page) {
  await page.evaluate(() => {
    startGame('黄', '白', 'local', '', '', 'enemy');
    window.fixtureCard = name => {
      const card = cardTemplateByName(name);
      return cloneCard(card.row, card.color);
    };
    const card = fixtureCard;
    state.playerTurn = true;
    state.turn = 7;
    state.mana = 6;
    state.maxMana = 8;
    state.enemyMana = 3;
    state.enemyMaxMana = 7;
    state.playerLife = 18;
    state.enemyLife = 14;
    state.enemyDefense = [0, 0, 1, 2, 0];
    state.playerDefense = [0, 0, 1, 0, 2];
    state.enemyBoard = ['王国の重装歩兵', null, '宮殿の騎士', null, 'クロスフォート兵'].map(n => n && card(n));
    state.playerBoard = ['クロスフォート兵', null, '砂漠の伏兵', '熱砂の遊撃兵', null].map(n => n && card(n));
    state.playerBoard[0].canAttack = true;
    state.playerBoard[0].power += 1;
    state.playerBoard[0].grantedKeywords = ['lethal', 'pierce', 'haste'];
    state.playerBoard[2].attacksUsedThisTurn = 1;
    state.enemyLandmarks[1] = card('ヴァレリア宮殿');
    state.playerLandmarks[2] = card('失われた都シャマージ');
    state.playerLandmarks[2].deploymentCount = 2;
    state.playerHand = ['クロスフォート兵','光を求める者メシュルカ','石畳の下より','失われた都シャマージ','熱砂の遊撃兵','太陽知らずの守衛','地下回廊の刺客','地底に息づく抵抗'].map(card);
    state.grave.push(card('農民'));
    logMsg('相手が「王国の重装歩兵」を配置した');
    render();
  });
  await page.waitForFunction(() => !CFAppUI.snapshot().busy);
}

function contained(rect, width, height, label, left = 0, right = 0) {
  assert.ok(rect && rect.width > 0 && rect.height > 0, label + ' is visible');
  assert.ok(rect.x >= left - 1 && rect.y >= -1 &&
    rect.x + rect.width <= width - right + 1 && rect.y + rect.height <= height + 1,
    label + ' fits: ' + JSON.stringify(rect));
}

async function measure(page, width, height, left = 0, right = 0) {
  const rows = [];
  for (const zone of zones) {
    const slots = page.locator('#' + zone + ' > div');
    assert.equal(await slots.count(), 5, zone);
    rows.push(await Promise.all(Array.from({length:5}, (_, lane) => slots.nth(lane).boundingBox())));
  }
  const center = await page.locator('#battleLog').boundingBox();
  const axis = center.y + center.height / 2;
  for (const [rowIndex, row] of rows.entries()) {
    for (const [lane, rect] of row.entries()) {
      contained(rect, width, height, zones[rowIndex] + '/' + lane, left, right);
      const top = rows[0][lane];
      assert.ok(Math.abs(top.width - rect.width) < 1 && Math.abs(top.x - rect.x) < 1);
      const reflected = rows[rows.length - 1 - rowIndex][lane];
      assert.ok(Math.abs(reflected.height - rect.height) < 1);
      assert.ok(Math.abs((reflected.y + reflected.height / 2 + rect.y + rect.height / 2) / 2 - axis) < 1);
      if (lane > 1) {
        assert.ok(Math.abs((rect.x - row[lane - 1].x) - (row[1].x - row[0].x)) < 1);
      }
    }
  }
  assert.ok(rows[2][0].height > rows[1][0].height && rows[2][0].height > rows[0][0].height);
  for (const selector of ['#topBattleHud', '#bottomBattleHud', '#enemyLife', '#playerLife', '#enemyMana',
    '#mana', '#playerReserveResource', '#endBtn', '#playBtn', '#playerHand', '.battleHeaderActions']) {
    contained(await page.locator(selector).boundingBox(), width, height, selector, left, right);
  }
  const topHud = await page.locator('#topBattleHud').boundingBox();
  const bottomHud = await page.locator('#bottomBattleHud').boundingBox();
  assert.ok(topHud.y + topHud.height <= bottomHud.y, 'status panels do not overlap');
  assert.ok((await page.locator('#endBtn').boundingBox()).height >= 44);
  assert.ok((await page.locator('#playerReserveResource').boundingBox()).width >= 44);
  const hand = page.locator('#playerHand > .handCard');
  assert.equal(await hand.count(), 8);
  let end = 0;
  for (let index = 0; index < 8; index++) {
    const card = await hand.nth(index).boundingBox();
    contained(card, width, height, 'hand ' + index, left, right);
    assert.ok(card.x >= end - 1 && card.height > card.width, 'hand keeps distinct vertical cards');
    end = card.x + card.width;
  }
  const fieldCard = await page.locator('#playerBoard .card').first().boundingBox();
  assert.ok(fieldCard.width > fieldCard.height);
  assert.equal(await page.locator('#playerBoard .card').first().locator('.keywordIcon').count(), 4);
  assert.equal(await page.locator('.power.boosted').count(), 1);
  assert.equal(await page.locator('.unitAction[aria-label="行動済み"]').count(), 1);
  assert.equal(await page.locator('#playerLandmarks .landmarkCounter').textContent(), '2/5');
  assert.equal(await page.locator('.resourceSlot').count(), 20);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
    document.documentElement.scrollHeight <= innerHeight), true);
  return {width, height, laneWidth:rows[0][0].width, unitHeight:rows[2][0].height, handCardWidth:(await hand.first().boundingBox()).width};
}

async function rotation(page, isChromium, evidence) {
  const portrait = {width:390, height:844}, landscape = {width:844, height:390};
  await page.setViewportSize(portrait);
  await page.evaluate(() => showCustomMatch());
  await page.waitForFunction(() => !CFAppUI.snapshot().busy);
  await page.locator('[data-mode=local]').tap();
  const generation = await page.evaluate(() => state?.generation);
  await page.locator('#startScreen .startBattleBtn').tap();
  await page.getByRole('heading', {name:'端末を横向きにしてください'}).waitFor();
  assert.equal(await page.evaluate(() => state?.generation), generation);
  if(evidence&&isChromium)await page.screenshot({path:path.join(evidence,'rotate-390x844.jpg'),type:'jpeg',quality:88});
  await page.locator('#cancelBattleRotation').tap();
  assert.equal(await page.locator('#battleRotation').isVisible(), false);
  await page.locator('#startScreen .startBattleBtn').tap();
  await page.setViewportSize(landscape);
  await page.waitForFunction(previous => state.generation !== previous && !$('gameScreen').inert, generation);
  await page.waitForFunction(() => !CFAppUI.snapshot().busy);

  await page.evaluate(() => {
    state.playerTurn = true;
    state.playerHand = [fixtureCard('クロスフォート兵'), fixtureCard('石畳の下より')];
    state.enemyBoard[1] = fixtureCard('農民');
    state.enemyHand = [];
    state.mana = 10;
    render();
  });
  const snapshot = () => page.evaluate(() => ({
    generation:state.generation, life:[state.playerLife,state.enemyLife],
    mana:state.mana, turn:state.turn, hand:state.playerHand.map(c => c.name),
    board:state.playerBoard.map(c => c && c.name)
  }));
  const before = await snapshot();
  const first = await page.locator('#playerHand .handCard').first().boundingBox();
  const x = first.x + first.width / 2, y = first.y + first.height / 2;
  const pointer = isChromium ? await page.context().newCDPSession(page) : null;
  if (pointer) {
    await pointer.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x,y}]});
    await pointer.send('Input.dispatchTouchEvent', {type:'touchMove',touchPoints:[{x,y:y-25}]});
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 25, {steps:4});
  }
  await page.waitForFunction(() => !!handDrag);
  await page.setViewportSize(portrait);
  await page.waitForFunction(() => !$('battleRotation').hidden && !handDrag && $('gameScreen').inert);
  if (pointer) await pointer.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
  else await page.mouse.up();
  assert.deepEqual(await snapshot(), before, 'orientation cancels a drag without acting');
  await page.setViewportSize(landscape);
  await page.waitForFunction(() => $('battleRotation').hidden);

  await page.locator('#playerHand .handCard').nth(1).tap();
  assert.equal(await page.evaluate(() => state.selectedCard), 1, 'first tap works immediately after rotation');
  await page.locator('#playBtn').tap();
  await page.waitForFunction(() => !!state.targetRequest);
  const request = await page.evaluate(() => state.targetRequest.prompt);
  await page.setViewportSize(portrait);
  await page.waitForFunction(() => !$('battleRotation').hidden);
  assert.equal(await page.evaluate(() => state.targetRequest.prompt), request);
  await page.setViewportSize(landscape);
  await page.waitForFunction(() => $('battleRotation').hidden);
  await page.locator('#enemyBoard .targetable').tap();
  await page.waitForFunction(() => !state.animating && !handDrawBusy());
  assert.equal(await page.evaluate(() => state.enemyBoard[1]), null);

  await page.evaluate(() => {
    state.playerBoard[0] = fixtureCard('クロスフォート兵');
    state.playerBoard[0].canAttack = true;
    state.enemyDefense[0] = 1;
    render();
  });
  await page.locator('#playerBoard .card').tap();
  await page.waitForFunction(() => state.animating);
  await page.setViewportSize({width:932,height:430});
  await page.waitForFunction(() => !state.animating);
  assert.equal(await page.evaluate(() => state.enemyLife), before.life[1] - 2);
  assert.equal(await page.evaluate(() => state.enemyDefense[0]), 2);

  // The local orientation cover blocks input while the normal CPU loop runs.
  await page.evaluate(() => startGame('黄','白','cpu','','','player'));
  await page.waitForFunction(() => state.playerTurn && !CFAppUI.snapshot().busy);
  await page.locator('#endBtn').tap();
  await page.setViewportSize(portrait);
  await page.waitForFunction(() => !$('battleRotation').hidden);
  await page.waitForFunction(() => state.turn > 1 && state.playerTurn && !state.animating);
  await page.setViewportSize(landscape);
  await page.waitForFunction(() => $('battleRotation').hidden);
}

(async () => {
  const isChromium = process.env.CROSSFORT_BROWSER !== 'webkit';
  const browser = isChromium
    ? await chromium.launch({executablePath:process.env.CROSSFORT_CHROMIUM_PATH || chromium.executablePath(), args:['--no-sandbox','--disable-dev-shm-usage']})
    : await webkit.launch();
  const server = http.createServer(serve);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const results = [];
  const evidence = process.env.CROSSFORT_LANDSCAPE_EVIDENCE;
  if (evidence) fs.mkdirSync(evidence, {recursive:true});
  try {
    for (const [width, height, touch] of sizes) {
      const page = await browser.newPage({viewport:{width,height}, hasTouch:touch, isMobile:touch, deviceScaleFactor:1});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => { if (response.url().startsWith('http://127.0.0.1:') && !response.ok()) errors.push(response.status() + ' ' + response.url()); });
      await page.route('https://fonts.googleapis.com/**', route => route.abort());
      await page.goto('http://127.0.0.1:' + server.address().port);
      await setup(page);
      results.push(await measure(page, width, height));
      if (evidence && isChromium) {
        await page.screenshot({path:path.join(evidence, 'battle-' + width + 'x' + height + '.jpg'), type:'jpeg', quality:88});
      }
      const card = page.locator('#playerHand .handCard').nth(1);
      if (touch) await card.tap();
      else await card.click();
      assert.equal(await page.evaluate(() => state.selectedCard), 1, 'the long-name card is separately selectable');
      await card.press('i');
      await page.locator('#detailOverlay').waitFor();
      assert.equal(await page.locator('#detailTitle').textContent(), '光を求める者メシュルカ');
      contained(await page.locator('#detailCard').boundingBox(), width, height, 'detail');
      await page.getByRole('button', {name:'カード詳細を閉じる'}).click();
      await page.getByRole('button', {name:'バトルログを見る'}).click();
      contained(await page.locator('#infoModal .infoBox').boundingBox(), width, height, 'history');
      await page.locator('#infoModal .modalClose').click();
      await page.getByRole('button', {name:'墓地を見る'}).click();
      assert.match(await page.locator('#infoContent').innerText(), /農民/);
      await page.locator('#infoModal .modalClose').click();
      if (width === 667) {
        for (const [left,right] of [[44,8],[8,44]]) {
          await page.evaluate(([left,right]) => {
            document.body.style.setProperty('--safe-left',left + 'px');
            document.body.style.setProperty('--safe-right',right + 'px');
          }, [left,right]);
          await measure(page, width, height, left, right);
        }
      }
      if (width === 844) await rotation(page, isChromium, evidence);
      assert.deepEqual(errors, []);
      console.log('PASS ' + width + '×' + height + (touch?' touch':' mouse') + ' — lanes, HUD, eight cards, details, history, grave' + (width===844?', rotation/targets/combat':''));
      await page.close();
    }
    if (evidence) fs.writeFileSync(path.join(evidence, (isChromium?'chromium':'webkit') + '-results.json'),
      JSON.stringify({engine:browser.version(), results}, null, 2) + '\n');
  } finally {
    await browser.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
