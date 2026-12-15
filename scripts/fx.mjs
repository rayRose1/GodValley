import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { launch } from './browser.mjs'

// 固定合成事件，仅检查渲染。与真实手势、整局及帧率样本分开记录。
const dir = 'artifacts/phase4/fx/'
mkdirSync(dir, { recursive: true })
const browser = await launch()
const results = []
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('http://127.0.0.1:5173/', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>FX</title>' }),
  )
  await p.goto('http://127.0.0.1:5173/')
  for (const scene of ['warning', 'burst', 'collapse', 'low']) {
    if (scene === 'low') await p.setViewportSize({ width: 844, height: 390 })
    const { url, ...report } = await p.evaluate(async (scene) => {
      const { World, View, loadArt } = await import('/tests/render.ts')
      await loadArt()
      const field = document.createElement('canvas')
      const view = new View(field, document.createElement('canvas'))
      view.cam.touch = scene === 'low'
      view.quality = scene === 'low' ? 0.68 : 1
      const w = new World()
      w.time = 12.4
      const [p, mage, archer, foe, witch, enemy] = w.heroes
      const tower = w.buildings.find((b) => b.team === 1 && !b.protected)
      const layout = [
        [55, 16],
        [50, 14],
        [50, 18.8],
        [56.7, 16.9],
        [59, 14.7],
        [59.5, 17.8],
      ]
      w.heroes.forEach((u, i) => Object.assign(u, { x: layout[i][0], y: layout[i][1] }))
      tower.hp = 1000
      w.action({ type: 'lock', id: foe.id })
      w.cast(mage, 0, witch)
      w.cast(archer, 0, enemy)
      w.cast(witch, 2, p)
      w.advanceEffects(0.21)
      w.advanceEffects(0.26)
      if (scene === 'burst') {
        w.advanceEffects(0.35)
        for (let i = 0; i < 7; i++) w.emit(foe, 'damage', 0, 34 + 42 * i)
        w.emit(p, 'gold', 0, 135)
      }
      if (scene === 'collapse') {
        tower.hp = 0
        w.die(p, tower)
      }
      for (const e of w.events) view.fx.add(e)
      view.draw(w, 0.11, -1)
      if (scene === 'collapse') view.draw(w, 0.18, -1)
      return {
        scene,
        url: field.toDataURL('image/jpeg', 0.93),
        width: field.width,
        height: field.height,
        detail: view.fx.detail,
        locked: w.lockedTarget,
        zones: w.zones.map((z) => z.type),
        shots: w.projectiles.map((s) => s.type),
        events: w.events.map((e) => e.type),
      }
    }, scene)
    assert.ok(report.locked > 0)
    assert.equal(report.detail, scene !== 'low')
    if (scene === 'burst') assert.ok(report.events.includes('star'))
    else assert.ok(report.zones.includes('star'))
    if (scene === 'collapse') assert.ok(report.events.includes('collapse'))
    writeFileSync(dir + scene + '.jpg', Buffer.from(url.split(',')[1], 'base64'))
    results.push(report)
  }
  assert.deepEqual(errors, [])
  writeFileSync(
    dir + 'render.json',
    JSON.stringify({ type: 'synthetic-render', browser: browser.version(), results, errors }, null, 2) + '\n',
  )
} finally {
  await browser.close()
}
