import { launch } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const dir = 'artifacts/phase4/' + (process.argv[2] || 'performance') + '/'
mkdirSync(dir, { recursive: true })
const b = await launch(),
  p = await b.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
const shot = (name) => p.screenshot({ path: dir + name + '.jpg', quality: 87 })
const click = (a) => p.locator('[data-a="' + a + '"]').click()
try {
  await p.goto('http://127.0.0.1:5173/')
  await p.waitForTimeout(700)
  await shot('home')
  await click('select')
  await click('pick2')
  await p.waitForTimeout(500)
  await shot('pick')
  await click('start')
  await p.waitForSelector('#field')
  await click('shop')
  await click('buy3')
  await click('close')
  await p.mouse.move(960, 460)
  await p.keyboard.down('d')
  await p.mouse.down()
  await p.waitForFunction(() => readGame().player.x > 43)
  await p.keyboard.up('d')
  await p.evaluate(() => {
    window.sample = []
    let last = performance.now()
    function frame(now) {
      if (now > last) sample.push(now - last)
      last = now
      if (sample.length < 240) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  for (const key of ['q', 'r', 'e']) {
    await p.waitForTimeout(630)
    await p.keyboard.press(key)
  }
  await p.waitForFunction(() => sample.length >= 240)
  await p.mouse.up()
  const result = await p.evaluate(() => ({
    combatFps: (sample.length * 1000) / sample.reduce((a, b) => a + b),
    p95: sample.sort((a, b) => a - b)[228],
    ...readGame(),
  }))
  await shot('fight')
  console.log(b.version(), result.fps, result.p95, result.trace, errors)
  writeFileSync(dir + 'pc.json', JSON.stringify({ chrome: b.version(), errors, ...result }, null, 2))
} finally {
  await b.close()
}
