import { mkdirSync } from 'node:fs'
mkdirSync('artifacts/phase4/deploy', { recursive: true })
import { launch } from './browser.mjs'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
const browser = await launch()
const page = await browser.newPage({ viewport: { width: 734, height: 775 } })
const report = {}
const click = (k) => page.locator('[data-a="' + k + '"]').click()
async function location() {
  return page.locator('#mini').evaluate((c) => {
    const data = c.getContext('2d').getImageData(0, 0, 400, 128).data
    let x = 0,
      y = 0,
      n = 0
    for (let i = 0; i < data.length; i += 4)
      if (data[i] === 122 && data[i + 1] === 255 && data[i + 2] === 131) {
        x += (i / 4) % 400
        y += Math.floor(i / 1600)
        n++
      }
    return [x / n, y / n].map(Math.round)
  })
}
try {
  // 让一个更早加载的页面脚本尝试吞掉移动和施法键。
  await page.addInitScript(() => {
    window.conflicts = []
    for (const type of ['keydown', 'keyup']) {
      document.addEventListener(
        type,
        (e) => {
          if (!/^Key[WASDQER]$/.test(e.code)) return
          window.conflicts.push([type, e.code])
          e.stopImmediatePropagation()
        },
        true,
      )
      window.addEventListener(
        type,
        (e) => {
          if (window.blockLetters && e.code.startsWith('Key')) {
            window.conflicts.push([type, e.code])
            e.stopImmediatePropagation()
          }
        },
        true,
      )
    }
  })
  await page.goto('http://127.0.0.1:' + (process.env.ARENA_PORT || 8088) + '/')
  await click('select')
  let unblock
  const blocked = new Promise((r) => (unblock = r))
  await page.route('**/terrain.webp', async (route) => {
    await blocked
    await route.continue()
  })
  await click('start')
  await page.waitForSelector('#loading')
  await page.keyboard.down('d')
  unblock()
  await page.waitForSelector('#field')
  await page.waitForTimeout(640)
  await page.keyboard.up('d')
  report.loading = await location()
  assert.ok(report.loading[0] > 18)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '继续对战' }).click()
  assert.equal(await page.evaluate(() => document.activeElement.id), 'field')
  for (const [key, axis, sign, duration] of [
    ['a', 0, -1, 1500],
    ['w', 1, -1, 600],
    ['s', 1, 1, 600],
    ['d', 0, 1, 650],
    ['ArrowDown', 1, 1, 470],
  ]) {
    const before = await location()
    await page.keyboard.down(key)
    await page.waitForTimeout(duration)
    await page.keyboard.up(key)
    await page.waitForTimeout(120)
    const after = await location()
    report[key] = { before, after }
    assert.ok((after[axis] - before[axis]) * sign > 4, key)
    if (key === 'a') await page.screenshot({ path: 'artifacts/phase4/deploy/left-edge.jpg' })
  }
  const k = page.keyboard,
    mouse = page.mouse
  const cooldown = (i) => page.locator('.spell b').nth(i)
  const verifyCast = async (i) => {
    await page.waitForFunction((i) => document.querySelectorAll('.spell b')[i].textContent !== '', i, {
      timeout: 1600,
    })
    return cooldown(i).textContent()
  }
  await mouse.move(600, 395)
  await k.down('q')
  await mouse.click(600, 395, { button: 'right' })
  await k.up('q')
  await page.waitForTimeout(180)
  assert.equal(await cooldown(0).textContent(), '')
  await k.press('q')
  report.q = await verifyCast(0)
  report.documentConflicts = await page.evaluate(() => window.conflicts)
  assert.deepEqual(report.documentConflicts, [])
  // 在 window 先于游戏拦截字母键，验证独立的方向键、数字键和纯鼠标操作。
  await page.evaluate(() => {
    window.blockLetters = true
  })
  await k.press('d')
  report.blocked = await page.evaluate(() => window.conflicts)
  assert.deepEqual(report.blocked, [
    ['keydown', 'KeyD'],
    ['keyup', 'KeyD'],
  ])
  for (const method of ['ArrowRight', 'rightMouse']) {
    const before = await location()
    if (method === 'ArrowRight') await k.down(method)
    else await mouse.down({ button: 'right' })
    await page.waitForTimeout(720)
    if (method === 'ArrowRight') await k.up(method)
    else await mouse.up({ button: 'right' })
    await page.waitForTimeout(120)
    const after = await location()
    assert.ok(after[0] - before[0] > 4, method)
    await page.waitForTimeout(300)
    assert.deepEqual(await location(), after)
    report[method] = { before, after }
  }
  await k.press('2')
  report.digit2 = await verifyCast(1)
  await page.waitForTimeout(650)
  await click('cast2')
  await mouse.click(600, 395)
  report.mouseCast = await verifyCast(2)
  await page.waitForTimeout(700)
  await k.press('4')
  await page.getByText(/正在回城/).waitFor({ timeout: 1500 })
  report.recall = true
  await page.screenshot({ path: 'artifacts/phase4/deploy/controls.jpg' })
  console.log(report)
  writeFileSync('artifacts/phase4/deploy/movement.json', JSON.stringify(report, null, 2))
} finally {
  await browser.close()
}
