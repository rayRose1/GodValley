import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'

const root = 'artifacts/mobile/gestures/'
mkdirSync(root, { recursive: true })
const url = 'http://127.0.0.1:5173/'
const mobile = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }
const browser = await launch()
const log = {
  version: browser.version(),
  url,
  mobile,
  errors: [],
  shots: [],
  records: [],
  events: [],
  combat: [],
}
const page = await browser.newPage(mobile)
// 当前对局只用载入时的模块，避免其他测试并行编辑文件时 Vite 热更新强制重开。
await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:5173\//, () => {})
page.setDefaultTimeout(9500)
page.on('pageerror', (e) => log.errors.push(e.message))
page.on('response', (r) => {
  if (r.status() >= 400) log.errors.push(r.url())
})
const session = await page.context().newCDPSession(page)
const dispatch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
const down = (p) => dispatch('touchStart', p)
const move = async (p) => {
  await dispatch('touchMove', p)
  await page.waitForTimeout(55)
}
const up = (p) => dispatch('touchEnd', p)
const offset = (p, dx, dy = 0) => ({ ...p, x: p.x + dx, y: p.y + dy })
const center = async (sel, id) => {
  const box = await page.locator(sel).boundingBox()
  assert.ok(box, sel)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, id }
}
const tap = (key) =>
  page
    .locator('[data-a="' + key + '"]:visible')
    .last()
    .tap()
const shot = async (name) => {
  await page.screenshot({ path: root + name + '.jpg', scale: 'css', quality: 92 })
  log.shots.push(name)
}
const state = () => page.evaluate(() => readGame())
const sample = async (name) => {
  const s = await page.evaluate(() => {
    const { time, player: p, aim, preview, invalid, trace } = readGame()
    const field = document.querySelector('#field')
    return {
      time,
      x: p.x,
      y: p.y,
      angle: p.angle,
      moving: p.moving,
      preview,
      invalid,
      aim,
      cd: p.cd,
      damage: p.damage,
      self: Object.fromEntries(
        Object.entries(trace).filter(([k]) => k.startsWith('self.') || k.startsWith('target.')),
      ),
      held: [...document.querySelectorAll('#pad .held')].map((b) => b.id || 'skill' + b.dataset.skill),
      resolution: [field.width, field.height],
      viewport: [scrollX, scrollY, visualViewport.scale],
    }
  })
  console.log(
    name,
    s.time.toFixed(2),
    s.x.toFixed(2),
    s.y.toFixed(2),
    s.held,
    s.preview,
    s.cd.map((v) => v.toFixed(1)),
  )
  log.records.push({ name, ...s })
  assert.deepEqual(s.viewport, [0, 0, 1])
  return s
}
const events = async (role) => log.events.push({ role, pointers: await page.evaluate(() => window.pointers) })
async function enter(role) {
  await page.goto(url)
  await tap('select')
  await tap('pick' + role)
  await tap('start')
  await page.waitForSelector('#stick')
  assert.equal((await state()).player.role, role)
  await page.evaluate(() => {
    window.pointers = []
    for (const event of [
      'pointerdown',
      'pointermove',
      'pointerup',
      'pointercancel',
      'gotpointercapture',
      'lostpointercapture',
    ]) {
      window.addEventListener(
        event,
        (e) => {
          const el = e.target.closest?.('#stick,#stickZone,#attack,[data-skill]')
          if (el)
            window.pointers.push({
              type: event,
              id: e.pointerId,
              control: el.id || 'skill' + el.dataset.skill,
              trusted: e.isTrusted,
              x: e.clientX,
              y: e.clientY,
            })
        },
        true,
      )
    }
  })
}

function assertAim(s, dx, dy, range) {
  const x = s.aim.x - s.x,
    y = s.aim.y - s.y
  assert.ok(Math.abs(Math.hypot(x, y) - range) < 1e-5)
  assert.ok(Math.abs(Math.cos(Math.atan2(y * 0.76, x) - Math.atan2(dy, dx)) - 1) < 0.001)
}
const advance = (ms = 100) => page.clock.fastForward(ms)
async function gestures() {
  // 分步推进浏览器时钟，便于对比不同方向的移动速度和不同分辨率下的落点。
  const now = Date.now()
  await page.clock.install({ time: now })
  await page.clock.pauseAt(now + 1000)
  await enter(1)
  for (let i = 0; i < 6; i++) await advance()
  const left = await center('#stick', 1),
    spell = await center('[data-skill="1"]', 2)
  const start = await sample('fixed origin')
  await down(left)
  await move(offset(left, 2))
  await advance()
  assert.equal((await state()).player.x, start.x)
  let previous = await sample('dead zone')
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    await move(offset(left, 90 * Math.cos(a), 90 * Math.sin(a)))
    await advance()
    const s = await sample('joystick ' + i * 45)
    const dx = s.x - previous.x,
      dy = s.y - previous.y
    assert.ok(Math.abs(Math.hypot(dx, dy) - 5.2 * (s.time - previous.time)) < 0.001)
    assert.ok(Math.cos(Math.atan2(dy * 0.76, dx) - a) > 0.998)
    previous = s
  }
  await up(left)
  await advance()
  const stop = await sample('release stops')
  assert.equal(stop.moving, false)
  assert.equal(stop.x, previous.x)
  await down(spell)
  await up(spell)
  assert.equal((await sample('tap with no target')).cd[1], 0)
  const aim = offset(spell, -52, -34)
  const resolutions = new Set()
  for (const q of ['0.68', '1', '1.28', '0']) {
    await tap('settings')
    await page.locator('#quality').selectOption(q)
    await page.locator('#stickMode').selectOption('floating')
    await tap('close')
    await advance()
    await down(spell)
    await move(aim)
    await advance()
    const s = await sample('quality ' + q)
    resolutions.add(s.resolution[0])
    assertAim(s, -52, -34, 8)
    await shot('quality-' + q)
    await dispatch('touchCancel')
    await advance()
    assert.equal((await state()).preview, -1)
  }
  assert.ok(resolutions.size >= 3)
  const floating = offset(left, 32, -12)
  await down(floating)
  await advance()
  const changed = await center('#stick', 1)
  assert.ok(changed.x > left.x + 16)
  const right = offset(floating, 84)
  await move(right)
  await down(spell)
  await move(aim)
  await advance()
  const moving = await sample('floating + aim')
  assert.deepEqual(moving.held, ['stick', 'skill1'])
  assert.ok(moving.moving)
  assertAim(moving, -52, -34, 8)
  await shot('move-aim')
  await move(offset(floating, 0, -80))
  await move(offset(spell, 30, 28))
  await advance()
  const changedAim = await sample('both fingers change direction')
  assert.ok(changedAim.y < moving.y && changedAim.aim.x > changedAim.x && changedAim.aim.y > changedAim.y)
  await move(right)
  const cancel = await center('#cancel', 2)
  await move(cancel)
  await advance()
  assert.ok((await state()).invalid)
  await shot('move-cancel')
  await up(cancel)
  await advance()
  const cancelled = await sample('cancel, keep moving')
  assert.ok(cancelled.x > changedAim.x && cancelled.cd[1] === 0 && cancelled.preview === -1)
  await down(spell)
  await move(aim)
  await advance()
  await up(right)
  await advance()
  const solo = await sample('release left, keep aiming')
  assert.ok(!solo.moving && solo.preview === 1)
  await down(floating)
  await move(right)
  await advance()
  // 主动归还一个原生捕获，浏览器在该指针的下一事件前派发 lostpointercapture。
  await page.evaluate(() => {
    const id = window.pointers.findLast((e) => e.control === 'skill1' && e.type === 'gotpointercapture').id
    document.querySelector('[data-skill="1"]').releasePointerCapture(id)
  })
  await move(offset(aim, 20))
  await up(aim)
  await advance()
  const lost = await sample('lost skill capture')
  assert.ok(lost.preview === -1 && lost.cd[1] === 0 && lost.moving)
  await down(spell)
  await move(aim)
  await advance()
  await up(aim)
  await advance()
  const cast = await sample('cast, keep moving')
  assert.ok(cast.x > lost.x && cast.preview === -1 && cast.cd[1] > 8 && cast.self['self.ice'] === 1)
  await shot('move-cast')
  await down(spell)
  await up(spell)
  await advance()
  assert.equal((await sample('tap on cooldown')).self['self.ice'], 1)
  const first = await center('[data-skill="0"]', 3)
  await down(first)
  await move(offset(first, 56, -16))
  await advance()
  const line = await sample('switch to line while moving')
  assertAim(line, 56, -16, 10)
  await shot('line')
  await dispatch('touchCancel')
  await advance()
  const interrupted = await sample('browser touchCancel')
  assert.ok(!interrupted.moving && interrupted.preview === -1 && interrupted.cd[0] === 0)
  await down(floating)
  await move(right)
  await down(first)
  await move(offset(first, -42))
  await advance()
  const settings = await center('[data-a="settings"]', 4)
  await down(settings)
  await up(settings)
  await page.waitForSelector('.dialog.settings', { timeout: 1800 })
  await shot('menu')
  await dispatch('touchEnd')
  await tap('close')
  await advance()
  const resumed = await sample('menu interruption')
  assert.ok(!resumed.moving && resumed.preview === -1 && resumed.cd[0] === 0)
  await down(floating)
  await move(right)
  await advance()
  await move({ ...right, x: 860 })
  await advance()
  await dispatch('touchEnd')
  const offscreen = await sample('drag out of viewport')
  assert.ok(!offscreen.moving && !offscreen.held.length)
  await events('gestures')
  // 一期对练场中敌人主动靠近，排除兵线和队友影响，单测点按和长按的实际攻击间隔。
  await page.goto(url + '?slice')
  await page.locator('#go').tap()
  await page.waitForSelector('#attack')
  for (let i = 0; i < 10; i++) await advance()
  await page.locator('#attack').tap()
  for (let i = 0; i < 10; i++) await advance()
  const tapped = await sample('one tap one attack')
  assert.equal(tapped.self['self.sword'], 1)
  const attack = await center('#attack', 5)
  await down(attack)
  for (let i = 0; i < 20; i++) await advance()
  const held = await sample('hold attack for two seconds')
  assert.equal(held.self['self.sword'], 4)
  await up(attack)
  for (let i = 0; i < 11; i++) await advance()
  assert.equal((await sample('release stops repeat')).self['self.sword'], 4)
  await page.clock.resume()
}

async function combat(role) {
  await enter(role)
  await tap('shop')
  await tap('buy3')
  await tap('close')
  const left = await center('#stick', 1),
    right = offset(left, 62)
  const attack = await center('#attack', 2)
  await down(left)
  await move(right)
  await down(attack)
  await page.waitForFunction(() => readGame().player.x > 40)
  await sample('advance + attack ' + role)
  if (role === 0)
    await page.waitForFunction(() => readGame().trace['target.hero'] || readGame().player.x > 51)
  else await page.waitForFunction(() => readGame().player.x > 43.5)
  await up(right)
  await sample('engage ' + role)
  if (role === 0) await page.waitForFunction(() => readGame().trace['target.hero'])
  const first = await center('[data-skill="0"]', 3)
  await down(first)
  if (role !== 0) await move(offset(first, 52, 10))
  await page.waitForTimeout(70)
  await shot('aim-' + role)
  await up(role === 0 ? first : offset(first, 52, 10))
  await page.waitForTimeout(380)
  const second = await center('[data-skill="1"]', 4)
  await down(second)
  const dest = offset(second, 46, 10)
  await move(dest)
  await page.waitForTimeout(65)
  await shot('skill2-' + role)
  await up(dest)
  await page.waitForTimeout(400)
  const third = await center('[data-skill="2"]', 5)
  await down(third)
  if (role !== 0) await move(offset(third, 43, 10))
  await up(role === 0 ? third : offset(third, 43, 10))
  await page.waitForTimeout(260)
  await shot('ultimate-' + role)
  await page.waitForTimeout(660)
  await up(attack)
  await page.locator('#attack').tap()
  await page.waitForTimeout(220)
  const s = await sample('combat ' + role)
  const { player, trace } = await state()
  log.combat.push({ role, trace, damage: player.damage })
  await events(role)
  const [normal, ...skills] = [
    ['sword', 'slash', 'dash', 'fire'],
    ['bolt', 'missile', 'ice', 'star'],
    ['bow', 'pierce', 'wind', 'rain'],
  ][role]
  assert.ok(s.damage > 0 && trace['target.hero'] && trace['self.' + normal] > 0)
  for (const skill of skills) assert.equal(trace['self.' + skill], 1, skill)
  assert.deepEqual(s.held, [])
}
try {
  await gestures()
  for (const r of [0, 1, 2]) await combat(r)
  assert.deepEqual(log.errors, [])
  log.passed = true
} catch (e) {
  log.failure = String(e)
  await events('failure').catch(() => {})
  await shot('failure').catch(() => {})
  throw e
} finally {
  writeFileSync(root + 'result.json', JSON.stringify(log, null, 2) + '\n')
  await browser.close()
}
