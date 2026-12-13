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
  await page.goto('http://127.0.0.1:8088/')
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
  await page.getByRole('button', {name:'继续对战'}).click()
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
    if (key === 'a') await page.screenshot({ path: 'artifacts/screenshots/left-edge.jpg' })
  }
  console.log(report)
  writeFileSync('artifacts/playtest/movement.json', JSON.stringify(report, null, 2))
} finally {
  await browser.close()
}
