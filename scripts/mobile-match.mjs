import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'

// 风羽沿兵线推进，射程内停步，危险时后撤。决策只读取开发服公开的快照。
// 输出是摇杆方向与按钮名，下方只通过浏览器触点操作，不调用游戏动作或测试控制器。
const monkey = process.argv.includes('--wu')
const role = monkey ? 3 : 2
const spells = monkey ? ['sweep', 'cloud', 'clones'] : ['pierce', 'wind', 'rain']
const dist = (u, v) => Math.hypot(u.x - v.x, u.y - v.y)
const soldier = (u) => u.kind === 'melee' || u.kind === 'ranged'
function plan({ player: p, roster, trace, recommendation }) {
  if (recommendation && p.gold >= recommendation.price) return { item: recommendation.index }
  if (p.hp <= 0 || p.recall > 0) return {}
  if (!trace['self.recall'] && p.x > 12) return { recall: true }
  const foes = roster.filter((u) => u.team === 1 && u.hp > 0 && !u.protected && !u.hidden)
  const tower = foes.find((u) => u.kind === 'tower' || u.kind === 'core')
  if (!tower) return {}
  const siege =
    tower.kind === 'core' ||
    roster.some((u) => u.team === 0 && soldier(u) && u.hp > 0 && dist(tower, u) < tower.range + 0.5)
  const gap = dist(p, tower)
  const near = foes.filter((u) => soldier(u) || u.kind === 'hero').sort((a, b) => dist(p, a) - dist(p, b))[0]
  const d = near ? dist(p, near) : Infinity
  const hero = foes.find((u) => u.kind === 'hero' && dist(p, u) < 9)
  let x = 1,
    y = 0
  // 近战先拉近距离，进入攻击范围就停下，技能间穿插普攻触发叠影。
  if (monkey) {
    const approach = (t) => {
      const dx = t.x - p.x,
        dy = (t.y - p.y) * 0.76
      const l = Math.max(0.01, Math.hypot(dx, dy))
      return { x: dx / l, y: dy / l }
    }
    if (siege && (tower.kind === 'core' || gap < 7))
      return { ...(gap < p.range + tower.r - 0.08 ? { x: 0, y: 0 } : approach(tower)), attack: 'siege' }
    const safe = siege || gap > 14
    const move =
      !siege && gap < tower.range + 1.6
        ? { x: -1, y: 0 }
        : d < 9
          ? d <= p.range + 0.35
            ? { x: 0, y: 0 }
            : approach(near)
          : approach({ x: p.x + 4, y: 17.9 })
    const skill =
      !p.cd[2] && hero && dist(p, hero) < 4
        ? 2
        : !p.cd[0] && d < 4.8
          ? 0
          : !p.cd[1] && safe && d > 4.8 && d < 7 && near.x > p.x
            ? 1
            : undefined
    return { ...move, attack: d < 8 ? 'attack' : undefined, skill }
  }
  // 在主路下沿用水平和垂直拖动绕开塔基，避免角色偏向野区。
  if (Math.abs(p.y - 17.8) > 1.6) {
    x = 0
    y = Math.sign(17.8 - p.y)
  }
  if ((siege && gap < p.range + tower.r + 1.4) || tower.kind === 'core') {
    const ready = gap <= p.range + tower.r - 0.2
    return { x: ready ? 0 : x, y: ready ? 0 : y, attack: 'siege' }
  }
  if (!siege && gap < tower.range + 1.7) {
    x = gap < tower.range + 0.5 ? -1 : 0
    y = 0
  } else if (d < p.range - 0.15) {
    x = d < 5.6 && near.x > p.x ? -1 : 0
    y = 0
  }
  const skill =
    !p.cd[1] && d < 3.1 && near.x > p.x ? 1 : !p.cd[2] && hero ? 2 : !p.cd[0] && d < 10.5 ? 0 : undefined
  return { x, y, attack: d > 8.5 ? undefined : !hero ? 'creep' : 'attack', skill }
}

const root = 'artifacts/phase4/' + (monkey ? 'wu-match/' : 'match/')
mkdirSync(root, { recursive: true })
const speed = Number(process.env.ARENA_SPEED ?? 5)
const interval = 50
const mobile = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
const url = 'http://127.0.0.1:5173/?speed=' + speed
const browser = await launch()
const page = await browser.newPage(mobile)
// 回归期间隔离开发服热更新，防止加速时钟触发整页重载。
await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:5173\//, () => {})
const cdp = await page.context().newCDPSession(page)
const log = {
  browser: browser.version(),
  mobile,
  url,
  intervalMs: interval,
  method:
    'Chromium emulation, Playwright Clock, taps and CDP Input.dispatchTouchEvent. No direct game commands.',
  errors: [],
  touches: {},
  samples: [],
  events: [],
  sizes: [],
  shots: [],
}
page.on('pageerror', (e) => log.errors.push(e.message))
page.on('response', (r) => {
  if (r.status() >= 400) log.errors.push(r.url())
})
page.setDefaultTimeout(8000)
const state = () => page.evaluate(() => window.readGame())
const tap = (name) =>
  page
    .locator('[data-a="' + name + '"]:visible')
    .last()
    .tap()
async function shot(name) {
  await page.screenshot({ path: root + name + '.jpg', scale: 'css', quality: 92, animations: 'disabled' })
  log.shots.push(name)
}
async function center(sel) {
  const b = await page.locator(sel + ':visible').boundingBox()
  assert.ok(b, sel)
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

// 1 号触点控制摇杆，2 号控制普攻，3 号控制技能。每次仅发送变化的触点。
let stick, right, left
async function touch(type, ...touchPoints) {
  log.touches[type] = (log.touches[type] || 0) + 1
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
}
async function release() {
  if (left || right) await touch('touchEnd')
  left = right = undefined
}
async function drive({ x, y, attack, skill, item, recall }) {
  if (x === undefined) {
    await release()
    if (recall) await tap('recall')
    if (item !== undefined) {
      await tap('shop')
      await tap('outfit')
      await tap('close')
      assert.ok((await state()).player.items.includes(item))
    }
    return
  }
  if (!left) {
    left = { id: 1, ...stick }
    await touch('touchStart', left)
  }
  const dest = { id: 1, x: stick.x + 42 * x, y: stick.y + 42 * y }
  if (dist(left, dest) > 0.5) {
    left = dest
    await touch('touchMove', left)
  }
  if (right?.name !== attack) {
    if (right) await touch('touchEnd', right.point)
    right = undefined
    if (attack) {
      right = { name: attack, point: { id: 2, ...(await center('#' + attack)) } }
      await touch('touchStart', right.point)
    }
  }
  if (skill !== undefined) {
    const point = { id: 3, ...(await center('[data-skill="' + skill + '"]')) }
    await touch('touchStart', point)
    if (skill === 1) {
      point.x += monkey ? 42 : -42
      await touch('touchMove', point)
    }
    await touch('touchEnd', point)
  }
}
async function sample(stage, s) {
  // 固定采样点回收后看存活堆和监听器，不把加速回放当作帧率测试。
  await cdp.send('HeapProfiler.collectGarbage')
  const heap = await cdp.send('Runtime.getHeapUsage')
  const dom = await cdp.send('Memory.getDOMCounters')
  log.samples.push({
    stage,
    time: s.time,
    units: s.units,
    effects: s.audio.activeEffects,
    heapBytes: heap.usedSize,
    ...dom,
  })
  console.log(stage, s.time, s.scores, s.player.damage, s.trace['target.tower'], s.trace['target.core'])
}
function record(name, { time, player: p, scores }) {
  log.events.push({
    name,
    time,
    x: +p.x.toFixed(2),
    y: +p.y.toFixed(2),
    hp: Math.round(p.hp),
    earned: p.earned,
    items: p.items,
    scores,
  })
}
async function play() {
  let s = await state()
  assert.equal(s.player.role, role)
  log.team = s.team
  assert.deepEqual(s.team, monkey ? [3, 1, 2] : [3, 1, 2])
  assert.ok(s.roster)
  stick = await center('#stick')
  let next = 0
  for (let turn = 0; turn < 800 / ((speed * interval) / 1000) && s.winner === null; turn++) {
    const before = s
    const intent = plan(s)
    await drive(intent)
    if (intent.item !== undefined) {
      s = await state()
      record('buy' + intent.item, s)
      continue
    }
    await page.clock.fastForward(interval)
    s = await state()
    if (s.time >= next) {
      await sample('battle', s)
      next += 90
    }
    if (s.time <= before.time && s.winner === null) throw Error('Battle stalled at ' + s.time)
    const t = s.trace
    for (const name of [
      'self.recall',
      'self.spawn',
      'self.death',
      'self.kill',
      'collapse',
      'crystal',
      ...spells.map((fx) => 'self.' + fx),
      'target.hero',
      'target.melee',
      'target.ranged',
      'target.tower',
      'target.core',
    ]) {
      if (!t[name] || t[name] === before.trace[name]) continue
      if (t[name] === 1 || ['collapse', 'self.spawn', 'self.death'].includes(name)) record(name, s)
    }
    for (const [name, ready] of Object.entries({
      recall: s.player.recall > 0,
      fight: t['target.hero'] && t['self.' + spells[2]],
      dead: s.player.respawn > 0,
      wave: t['target.melee'] || t['target.ranged'],
      tower: t['target.tower'],
      core: t['target.core'],
      destroyed: t.crystal,
    }))
      if (ready && !log.shots.includes(name)) await shot(name)
  }
  await release()
  assert.notEqual(s.winner, null)
  for (let i = 0; i < 40 && !(await page.locator('.end').count()); i++) await page.clock.fastForward(interval)
  await page.waitForSelector('.end')
  await page.waitForFunction(
    () => readGame().audio.played[readGame().winner ? 'lose' : 'win'] === 1,
    undefined,
    { polling: 50 },
  )
  const { time, winner, scores, trace, player, audio } = await state()
  log.result = { time, winner, scores, trace, player, audio }
  console.log('result', time, winner, scores, trace)
}
async function checkEnd() {
  for (const [width, height] of [
    [568, 320],
    [667, 375],
    [852, 393],
    [873, 393],
    [932, 430],
    [960, 432],
    [375, 667],
    [390, 844],
    [393, 852],
    [430, 932],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    // 等待浏览器原生 resize 事件更新安全区布局，避免读取转屏前的旧高度。
    await page.waitForFunction(
      ({ width, height }) =>
        innerWidth === width &&
        innerHeight === height &&
        parseInt(getComputedStyle(document.documentElement).getPropertyValue('--vh')) === height,
      { width, height },
    )
    await page.clock.fastForward(100)
    const bounds = await page.evaluate(() => {
      const clipped = Array.from(document.querySelectorAll('.end button,.end .line,.end h2,.end header'))
        .filter((el) => {
          const r = el.getBoundingClientRect()
          return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1
        })
        .map((el) => el.textContent)
      return {
        width: innerWidth,
        height: innerHeight,
        clipped,
        scroll: [scrollX, scrollY],
        lines: document.querySelectorAll('.end .line').length,
      }
    })
    log.sizes.push(bounds)
    await shot('end-' + width)
  }
  assert.equal(await page.locator('.end h2').textContent(), log.result.winner ? '战败' : '胜利')
  log.board = await page.locator('.end .board').innerText()
  await tap('start')
  await page.waitForSelector('#field')
  for (let i = 0; i < 5; i++) await page.clock.fastForward(interval)
  const { player, time, audio, scores, trace } = await state()
  await sample('restart', await state())
  log.restart = { time, player, scores, trace, audio }
  await shot('restart')
  assert.deepEqual(scores, [0, 0])
  assert.deepEqual(player.items, [])
  assert.equal(player.moving, false)
  assert.equal(player.damage, 0)
  assert.equal(audio.scene, 'battle')
  assert.ok(time > 0 && time < 5)
  await tap('settings')
  await tap('leave')
  await tap('back')
  await page.waitForSelector('.home')
}
try {
  // 仅控制浏览器时间。加载和所有菜单仍走正常 DOM 触摸事件。
  const now = Date.now()
  await page.clock.install({ time: now })
  await page.clock.pauseAt(now + 1000)
  await page.goto(url)
  await tap('select')
  await tap('pick' + role)
  if (!monkey) {
    await tap('team')
    await tap('ally0')
    await tap('ally1')
    await tap('ally3')
    await tap('ally1')
    await tap('confirmTeam')
  }
  log.difficulty = monkey ? 1 : 0
  await page.locator('#difficulty').selectOption(String(log.difficulty))
  await tap('start')
  await page.waitForSelector('#stick')
  await play()
  await checkEnd()
  const { trace, player } = log.result
  for (const name of [
    'self.recall',
    'self.spawn',
    'self.death',
    'self.buy',
    ...(monkey ? ['self.sword', 'self.echo', 'self.cloneHit'] : ['self.bow']),
    ...spells.map((fx) => 'self.' + fx),
    'target.hero',
    'target.tower',
    ...(monkey ? [] : ['target.core']),
    'crystal',
  ])
    assert.ok(trace[name], name)
  assert.ok(trace['target.melee'] || trace['target.ranged'])
  assert.ok(player.earned > 400 && player.damage > 0 && player.level > 1)
  assert.ok(log.events.filter((e) => e.name === 'self.spawn' && e.x < 5).length >= 2)
  assert.ok(log.sizes.every((b) => b.lines === 7 && !b.clipped.length && b.scroll.every((v) => !v)))
  assert.deepEqual(log.errors, [])
  log.passed = true
} catch (e) {
  log.failure = String(e)
  await shot('failure').catch(() => {})
  throw e
} finally {
  writeFileSync(root + 'match.json', JSON.stringify(log, null, 2) + '\n')
  await browser.close()
}
