import { launch } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const browser = await launch(),
  root = 'artifacts/phase4/pc/',
  url = 'http://127.0.0.1:5173/'
for (const name of ['screenshots', 'playtest']) mkdirSync(root + name, { recursive: true })
const log = { chrome: browser.version(), errors: [], views: [], controls: [], rounds: [], manual: [] }
const page = await browser.newPage()
// 回归期间隔离开发服热更新，防止加速时钟触发整页重载。
await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:5173\//, () => {})
page.setDefaultTimeout(9000)
page.on('pageerror', (e) => log.errors.push(e.message))
page.on('response', (r) => {
  if (r.status() >= 400) log.errors.push(r.url())
})
const click = (k) =>
  page
    .locator('[data-a="' + k + '"]')
    .last()
    .click()
const press = (k) => page.keyboard.press(k),
  wait = (n) => page.waitForTimeout(n)
const shot = async (name) => {
  await page.screenshot({
    path: root + 'screenshots/' + name + '.jpg',
    animations: 'disabled',
    quality: 91,
    scale: 'css',
  })
}
const state = () => page.evaluate(() => window.readGame())
const at = async (s) => page.waitForFunction((s) => readGame().time >= s, s, { timeout: 25000 })
const fits = async (name) => {
  const v = await page.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
    clipped: [...document.querySelectorAll('button,.skill,.hero,.skills,#mini,.line,h1')]
      .filter((x) => {
        const b = x.getBoundingClientRect()
        return b.top < -2 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1 || b.left < -1
      })
      .map((x) => x.className || x.id),
  }))
  log.views.push({ name, ...v })
  assert.deepEqual(v.clipped, [])
}
async function enter(r, pilot = false) {
  const [width, height] = [
    [1366, 768],
    [1440, 900],
    [1920, 1080],
    [1366, 768],
  ][r]
  await page.setViewportSize({ width, height })
  await page.goto(url + (pilot ? '?pilot' : ''))
  await wait(620)
  if (!pilot) {
    await fits('home')
    await shot('home' + r)
    if (!r) {
      await click('guide')
      await click('keys')
      await shot('keys')
      await press('Escape')
      await click('sound')
      await click('muted')
      await click('settings')
      await page.locator('#mute').check()
      await page.locator('#mute').uncheck()
      await page.locator('#music').press('ArrowLeft')
      await page.locator('#sound').press('ArrowRight')
      await page.locator('#quality').selectOption('0.68')
      await page.locator('#quality').selectOption('1')
      await shot('settings')
      await click('close')
      await click('select')
      await click('back')
      log.controls.push('guide, keys, mute, sliders, quality, back')
    }
  }
  await click('select')
  await click('pick' + r)
  if (!pilot) {
    await wait(600)
    await fits('pick')
    await shot('pick' + r)
  }
  await click('start')
  await page.waitForSelector('#field')
  return { width, height }
}
async function manual(r) {
  const { width, height } = await enter(r)
  await at(0.3)
  await fits('battle')
  assert.equal(await page.locator('#pad').isVisible(), false)
  await press('p')
  if (!r) {
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll('.goods img')).every((i) => i.naturalWidth),
    )
    await shot('shop')
  }
  await click('buy3')
  await press('p')
  assert.deepEqual((await state()).player.items, [3])
  await page.keyboard.down('Tab')
  if (!r) await shot('stats')
  await page.keyboard.up('Tab')
  await press('Escape')
  const frozen = await state()
  await wait(250)
  assert.equal((await state()).time, frozen.time)
  await press('Escape')
  const mouse = page.mouse,
    k = page.keyboard
  await mouse.move(width * 0.72, height * 0.51)
  await k.down('q')
  await mouse.click(900, 400, { button: 'right' })
  await k.up('q')
  assert.equal((await state()).player.cd[0], 0)
  if (!r) {
    await shot('base')
    for (const key of ['w', 'a', 's', 'd']) {
      await k.down(key)
      await wait(230)
      await k.up(key)
    }
    await press('b')
    await wait(370)
    await shot('recall')
    await wait(4250)
    assert.ok((await state()).trace['self.spawn'])
  }
  await k.down('d')
  await mouse.down()
  await page.waitForFunction(() => readGame().player.x > 43, null, { timeout: 14500 })
  await k.up('d')
  await mouse.move(width * 0.66, height * 0.51)
  await k.down('q')
  await wait(180)
  await shot('aim' + r)
  await k.up('q')
  await at((await state()).time + 0.44)
  await press('e')
  await at((await state()).time + 0.5)
  await press('r')
  await wait(r === 0 ? 540 : r === 1 ? 850 : 470)
  await shot('combat' + r)
  await wait(1400)
  await mouse.up()
  const d = await state()
  console.log(r, d.trace, d.player.x, d.player.damage, d.fps)
  log.manual.push(d)
  for (const type of [
    ['sword', 'slash', 'dash', 'fire'],
    ['bolt', 'missile', 'ice', 'star'],
    ['bow', 'pierce', 'wind', 'rain'],
    ['sword', 'sweep', 'cloud', 'clones', 'cloneHit'],
  ][r])
    assert.ok(d.trace['self.' + type], type)
  assert.ok(
    d.player.damage > 0 && d.trace['target.hero'] && d.audio.played.battle && d.audio.failed.length === 0,
  )
  if (!r) {
    await press('Escape')
    await click('leave')
    await click('back')
    await page.waitForSelector('.home')
  }
}
async function round(r) {
  await enter(r, true)
  await page.waitForSelector('.end', { timeout: 100000 })
  await wait(740)
  await shot('end' + r)
  await fits('end')
  const d = await state()
  log.rounds.push(d)
  console.log(r, d.time, d.winner, d.trace)
  assert.ok(d.time >= 300 && d.time <= 600)
  assert.ok(d.trace.crystal === 1 && d.trace.collapse >= 2)
  assert.equal(d.audio.scene, d.winner ? 'lose' : 'win')
  await click('start')
  await page.waitForSelector('#field')
  assert.ok((await state()).time < 50)
  await press('Escape')
  await click('leave')
  await click('back')
}
const key = process.argv[2] || 'all'
try {
  if (key !== 'rounds') for (const r of key === 'gold' ? [0] : [0, 1, 2, 3]) await manual(r)
  if (key !== 'manual' && key !== 'gold') for (const r of [0, 1, 2, 3]) await round(r)
  assert.deepEqual(log.errors, [])
} finally {
  console.log(log.errors)
  writeFileSync(root + 'playtest/' + key + '.json', JSON.stringify(log, null, 2))
  await browser.close()
}
