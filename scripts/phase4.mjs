import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'

const root = 'artifacts/phase4/academy/'
mkdirSync(root, { recursive: true })
const browser = await launch()
const log = { browser: browser.version(), errors: [], runs: [], views: [] }
async function run(touch) {
  const platform = touch ? 'touch' : 'pc'
  const viewport = touch ? { width: 844, height: 390 } : { width: 1366, height: 768 }
  const p = await browser.newPage({
    viewport,
    isMobile: touch,
    hasTouch: touch,
    deviceScaleFactor: touch ? 2 : 1,
  })
  p.setDefaultTimeout(8000)
  p.on('pageerror', (e) => log.errors.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) log.errors.push(r.url())
  })
  await p.routeWebSocket(/^ws:\/\/127\.0\.0\.1:5173\//, () => {})
  const now = Date.now()
  await p.clock.install({ time: now })
  await p.clock.pauseAt(now + 1000)
  const tick = async (n) => {
    for (let i = 0; i < n; i++) await p.clock.fastForward(100)
  }
  const state = () => p.evaluate(() => readGame())
  const press = async (loc) => (touch ? loc.tap() : loc.click())
  const click = (a) => press(p.locator(`[data-a="${a}"]:visible`).last())
  const skill = async (i) => (touch ? p.locator(`[data-skill="${i}"]`).tap() : p.keyboard.press('qer'[i]))
  const train = async (cmd) => {
    await click('drills')
    await click('train-' + cmd)
    await tick(1)
  }
  const shot = async (name) =>
    p.screenshot({
      path: root + platform + '-' + name + '.jpg',
      scale: 'css',
      quality: 92,
      animations: 'disabled',
    })
  async function fit(selector) {
    const data = await p.evaluate((sel) => {
      const errors = []
      for (const el of document.querySelectorAll(sel)) {
        const b = el.getBoundingClientRect()
        if (!b.width || !b.height) continue
        if (
          b.left < -0.5 ||
          b.top < -0.5 ||
          b.right > innerWidth + 0.5 ||
          b.bottom > innerHeight + 0.5 ||
          !el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
        )
          errors.push(el.dataset.a || el.id || el.className)
      }
      return { width: innerWidth, height: innerHeight, selector: sel, errors }
    }, selector)
    log.views.push(data)
    assert.deepEqual(data.errors, [])
  }
  try {
    await p.goto('http://127.0.0.1:5173/')
    await click('select')
    assert.equal(await p.locator('.portraits button').count(), 6)
    assert.equal(await p.locator('.portraits .active').textContent(), '孙悟空')
    if (touch) {
      for (const [width, height] of [
        [375, 667],
        [390, 844],
        [568, 320],
        [667, 375],
        [844, 390],
      ]) {
        await p.setViewportSize({ width, height })
        await tick(3)
        await p.waitForTimeout(160)
        await shot('select-' + width)
        await fit('.choice button,.skill,.passive,#difficulty')
        if (width === 568) {
          await click('team')
          await tick(4)
          await shot('team-small')
          await fit('.team button')
          await click('close')
        }
      }
    }
    for (const [role, events] of [
      [3, ['sweep', 'cloud', 'clones']],
      [4, ['bash', 'guard', 'seal']],
      [5, ['petal', 'tide', 'bloom']],
    ]) {
      await click('pick' + role)
      await p.waitForFunction(() => Array.from(document.images).every((i) => i.naturalWidth))
      await shot('hero-' + role)
      await click('practice')
      await p.waitForSelector('#field')
      await tick(4)
      assert.ok((await state()).training)
      assert.equal((await state()).player.role, role)
      if (!touch) await p.mouse.move(viewport.width * 0.57, viewport.height * 0.51)
      await skill(0)
      await tick(2)
      await shot('q-' + role)
      await tick(4)
      if (role === 3) {
        if (touch) await p.locator('#attack').tap()
        else await p.mouse.click(viewport.width * 0.57, viewport.height * 0.51)
        await tick(5)
        assert.equal((await state()).trace['self.echo'], 1)
      }
      await skill(2)
      await tick(4)
      await shot('r-' + role)
      await tick(13)
      await skill(1)
      await tick(2)
      await shot('e-' + role)
      await tick(4)
      const s = await state()
      for (const fx of events) assert.equal(s.trace['self.' + fx], 1, fx)
      assert.ok(s.player.damage > 0)
      log.runs.push({ platform, hero: s.player.name, trace: s.trace, damage: s.player.damage })
      if (role === 3) {
        assert.equal(s.trace['self.cloneHit'], 3)
        assert.ok(s.player.x > 52)
        await click('drills')
        await tick(3)
        await fit('.drills button')
        await shot('drills')
        await click('train-refresh')
        assert.deepEqual((await state()).player.cd, [0, 0, 0])
        await train('free')
        assert.ok((await state()).freeSkills)
        await train('gold')
        assert.equal((await state()).player.gold, 5400)
        await train('level')
        assert.equal((await state()).player.level, 12)
        await train('reset')
        assert.equal((await state()).player.damage, 0)
        await train('rival')
        await tick(9)
        const after = await state()
        assert.ok(after.sparring && after.player.hp < after.player.maxHp)
        await train('rival')
        assert.ok(!(await state()).sparring)
      }
      await click('drills')
      await click('select')
    }
    await click('pick3')
    await click('team')
    await click('ally1')
    assert.ok(await p.locator('[data-a=confirmTeam]').isDisabled())
    await click('close')
    await click('team')
    assert.equal(await p.locator('[data-a=ally1]').getAttribute('aria-pressed'), 'true')
    await click('ally4')
    await click('ally5')
    await tick(4)
    await shot('team')
    await click('confirmTeam')
    await click('start')
    await p.waitForSelector('#field')
    await tick(3)
    const fresh = await state()
    assert.deepEqual(fresh.team, [3, 4, 5])
    assert.ok(!fresh.training && !fresh.freeSkills && !fresh.sparring)
    assert.equal(fresh.player.gold, 400)
    assert.equal(fresh.player.level, 1)
    assert.ok(!fresh.roster.some((u) => u.team === 1 && u.kind === 'hero'))
    await shot('formation')
    await click('stats')
    await tick(4)
    await shot('board')
    await click('close')
    if (!touch) {
      // 固定 60 Hz 步进，跳过开局等待。按键驶入上方营地，检查共享视野与首领苏醒。
      await p.goto('http://127.0.0.1:5173/?speed=5')
      await click('select')
      await click('start')
      await p.waitForSelector('#field')
      await tick(120)
      const move = async (key, n) => {
        await p.keyboard.down(key)
        for (let i = 0; i < n; i++) await p.clock.fastForward(20)
        await p.keyboard.up(key)
      }
      await move('d', 68)
      await move('w', 14)
      await move('d', 10)
      await tick(3)
      const boss = await state()
      const guardian = boss.roster.find((h) => h.name === '玄曜')
      log.camp = { time: boss.time, x: boss.player.x, y: boss.player.y, guardian }
      await shot('boss')
      assert.ok(guardian?.hp > 0 && boss.trace.bossReady === 1)
      await p.mouse.move(viewport.width * 0.53, viewport.height * 0.55)
      await skill(2)
      await p.clock.fastForward(100)
      const after = (await state()).roster.find((h) => h.name === '玄曜')
      await shot('boss-clones')
      assert.ok(after?.hp < guardian.hp)
      log.camp.after = after.hp
    }
    await click('settings')
    await click('leave')
    await click('back')
    await p.waitForSelector('.home')
  } catch (e) {
    await shot('failure')
    throw e
  } finally {
    await p.close()
  }
}
try {
  await run(true)
  await run(false)
  assert.deepEqual(log.errors, [])
  log.passed = true
  console.log(log.runs.map((r) => [r.platform, r.hero, r.damage]))
} finally {
  await browser.close()
  writeFileSync(root + 'academy.json', JSON.stringify(log, null, 2))
}
