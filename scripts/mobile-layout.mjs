import { launch, webkit } from './browser.mjs'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const dir = 'artifacts/phase4/layout/'
mkdirSync(dir, { recursive: true })
const url = 'http://127.0.0.1:5173/'
const landscape = [
  [568, 320],
  [667, 375],
  [844, 390],
  [852, 393],
  [873, 393],
  [932, 430],
  [960, 432],
]
const portrait = [
  [375, 667],
  [390, 844],
  [393, 852],
  [430, 932],
]
for (const engine of process.argv.length > 2 ? process.argv.slice(2) : ['chrome', 'webkit']) {
  const b = engine === 'chrome' ? await launch() : await webkit.launch()
  const p = await b.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  })
  if (engine === 'chrome') await p.routeWebSocket(/^ws:\/\/127\.0\.0\.1:5173\//, () => {})
  p.setDefaultTimeout(6500)
  const log = { version: b.version(), errors: [], checks: [], restarts: [] }
  p.on('pageerror', (e) => log.errors.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) log.errors.push(r.url())
  })
  const tap = (a) =>
    p
      .locator('[data-a="' + a + '"]:visible')
      .last()
      .tap()
  const wait = (t) => p.waitForTimeout(t)
  const shot = async (name) => {
    await wait(230)
    await p.screenshot({
      path: dir + engine + '-' + name + '.jpg',
      quality: 91,
      scale: 'css',
      animations: 'disabled',
    })
  }
  const state = () => p.evaluate(() => readGame())
  const check = async (name, sel) => {
    await p.waitForSelector(sel.split(',')[0])
    await wait(80)
    const info = await p.evaluate(
      ({ name, sel }) => {
        const issues = [],
          bounds = []
        for (const el of document.querySelectorAll(sel)) {
          const r = el.getBoundingClientRect()
          if (!r.width || !r.height) continue
          const id = el.id || el.dataset.a || el.getAttribute('aria-label') || el.className
          if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
            issues.push('clip ' + id)
          if (name.startsWith('hud') && el.matches('button,#stick')) {
            const x = r.left + r.width / 2,
              y = r.top + r.height / 2,
              hit = document.elementFromPoint(x, y)
            if (!el.contains(hit)) issues.push('shadowed ' + id)
            if (Math.min(r.width, r.height) < 43.9) issues.push('small ' + id)
            for (const a of bounds)
              if (Math.hypot(a.x - x, a.y - y) < (a.d + Math.min(r.width, r.height)) / 2)
                issues.push('overlap ' + id + ' ' + a.id)
            bounds.push({ x, y, d: Math.min(r.width, r.height), id })
          }
        }
        if (scrollY || scrollX || document.documentElement.scrollWidth > innerWidth + 1) issues.push('scroll')
        const c = document.querySelector('#field')
        if (c && name.startsWith('hud') && Math.abs(c.width / c.height - innerWidth / innerHeight) > 0.02)
          issues.push('aspect')
        return { name, size: [innerWidth, innerHeight], issues, bounds }
      },
      { name, sel },
    )
    log.checks.push(info)
    if (info.issues.length) console.log(info.size, name, info.issues)
  }
  const hud = '#stick,#pad button,#hud .tools button,#shop,[data-a=recall],#mini,#score,#hud .hero'
  async function resize([width, height]) {
    await p.setViewportSize({ width, height })
    await p.waitForFunction((w) => innerWidth === w, width)
    await wait(135)
  }
  const select = (name, val) => p.locator('#' + name).selectOption(val)
  try {
    let fail = true
    await p.route('**/art/terrain.webp', async (route) => {
      await wait(600)
      if (fail) {
        fail = false
        return route.abort()
      }
      return route.continue()
    })
    await p.goto(url)
    await tap('select')
    await tap('start')
    await check('loading', '#loading progress,#loading img,#loading p')
    await shot('loading')
    await p.waitForSelector('#loading [data-a=start]')
    await shot('retry')
    await tap('start')
    await p.waitForSelector('#stick')
    await p.unroute('**/art/terrain.webp')
    log.retried = true
    for (const dims of [...portrait, ...landscape]) {
      await p.goto(url)
      await resize(dims)
      const [width, height] = dims
      const save = [568, 844, 390].includes(width)
      await check('home', '.home .cta,.links button,.tools button,.mode,h1')
      if (save) await shot('home-' + width)
      await tap('select')
      await tap('pick1')
      await check(
        'choice',
        '.enter button,#difficulty,.portraits button,.choice h2,.skill,.props,.back button',
      )
      if (save) await shot('pick-' + width)
      await tap('start')
      await p.waitForSelector('#stick')
      if (width < height) {
        await check('rotate', '.turn button,.turn h2')
        if (save) await shot('turn')
        const frozen = (await state()).time
        await wait(150)
        assert.equal((await state()).time, frozen)
        if (width === 375) {
          await tap('back')
          await p.waitForSelector('.home')
          await tap('select')
          await tap('start')
          await p.waitForSelector('.turn')
        }
        await resize([height, width])
      }
      await check('hud', hud)
      assert.equal((await state()).touch, true)
      if (save) await shot('hud-' + width)
      await tap('shop')
      await check('shop', '.shop-grid button,.dialog h2,.dialog .small')
      await tap('buy3')
      assert.deepEqual((await state()).player.items, [3])
      if (save) await shot('shop-' + width)
      await tap('close')
      await tap('stats')
      await check('stats', '.board .line,.dialog .small')
      if (save) await shot('stats-' + width)
      await tap('close')
      await tap('settings')
      await check('settings', '.settings label,.dialog footer button,.dialog .small')
      if (save) await shot('settings-' + width)
      await tap('close')
      const t = (await state()).time
      await resize([Math.min(width, height), Math.max(width, height)])
      await p.waitForSelector('.turn')
      await resize([Math.max(width, height), Math.min(width, height)])
      await p.waitForFunction((t) => readGame().time > t, t)
      assert.deepEqual((await state()).player.items, [3])
      if (width === 844) {
        await p.addStyleTag({ content: ':root{--left:48px;--right:48px;--bottom:21px;--top:12px}' })
        await resize([844, 348])
        await check('hud-inset', hud)
        await shot('insets')
      }
    }
    await resize([844, 390])
    await tap('settings')
    await select('quality', '0.68')
    await select('control', 'desktop')
    assert.equal(await p.locator('#quality').inputValue(), '1')
    await tap('close')
    assert.equal(await p.locator('#stick').isVisible(), false)
    await p.keyboard.down('d')
    await wait(420)
    await p.keyboard.up('d')
    const x = (await state()).player.x
    assert.ok(x > 3.2)
    await p.keyboard.press('Escape')
    await select('control', 'touch')
    assert.equal(await p.locator('#quality').inputValue(), '0.68')
    await p.locator('#mute').tap()
    await p.locator('#music').tap({ position: { x: 25, y: 20 } })
    await p.locator('#sound').tap({ position: { x: 25, y: 20 } })
    log.muted = (await state()).audio
    assert.ok(log.muted.muted && log.muted.music !== 0.48 && log.muted.sound !== 0.74)
    await p.locator('#mute').tap()
    await tap('close')
    await wait(250)
    assert.ok(Math.abs((await state()).player.x - x) < 0.1)
    await tap('recall')
    assert.ok((await state()).player.recall > 0)
    const box = await p.locator('#stick').boundingBox()
    // WebKit 无 Chromium CDP。此段使用 mouse 驱动强制触控模式，页面按钮用 touchscreen.tap。
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await p.mouse.down()
    await p.mouse.move(box.x + box.width, box.y + box.height / 2)
    await wait(440)
    assert.ok((await state()).player.x > x + 0.3)
    await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
    await p.mouse.up()
    await wait(240)
    const paused = await state()
    await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')))
    await wait(250)
    assert.equal((await state()).time, paused.time)
    await tap('close')
    await wait(300)
    const after = await state()
    log.lifecycle = {
      paused: paused.time,
      after: after.time,
      x: paused.player.x,
      resumedX: after.player.x,
      audio: [paused.audio.state, after.audio.state],
    }
    assert.ok(
      !after.player.moving && after.time > paused.time && after.audio.musicPlaying && !after.audio.muted,
    )
    for (let i = 0; i < 3; i++) {
      await tap('settings')
      await tap('leave')
      await tap('back')
      await tap('select')
      await tap('pick2')
      await tap('start')
      await p.waitForSelector('#stick')
      await p.locator('[data-skill="1"]').tap()
      await wait(420)
      const { trace, audio, player } = await state()
      log.restarts.push({ trace, audio, items: player.items })
      assert.equal(trace['self.wind'], 1)
      assert.ok(!player.items.length && audio.scene === 'battle' && audio.musicPlaying)
    }
    assert.deepEqual(log.errors, [])
    assert.ok(log.checks.every((a) => !a.issues.length))
    log.passed = true
  } catch (e) {
    log.failure = String(e)
    await shot('failure')
    throw e
  } finally {
    console.log(engine, b.version(), log.checks.length, log.lifecycle, log.errors)
    writeFileSync(dir + engine + '.json', JSON.stringify(log, null, 2))
    await b.close()
  }
}
