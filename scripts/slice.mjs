import { launch } from './browser.mjs'
import fs from 'node:fs'
const b = await launch(),
  p = await b.newPage({ viewport: { width: 1366, height: 768 } })
const messages = []
p.on('pageerror', (e) => messages.push(e.message))
p.on('response', (r) => {
  if (r.status() >= 400) messages.push(r.url())
})
const dir = 'artifacts/tool-verification/',
  shot = (name) => p.screenshot({ path: dir + name + '.jpg', quality: 91 })
try {
  await p.goto('http://127.0.0.1:5173/?slice')
  await p.getByText('苍炎 · 对练').click({ timeout: 4000 })
  await p.waitForSelector('#field', { timeout: 6000 })
  await p.mouse.move(900, 365)
  await p.keyboard.down('d')
  await p.waitForTimeout(230)
  await p.keyboard.up('d')
  await p.keyboard.down('q')
  await shot('aim')
  await p.keyboard.up('q')
  await p.waitForTimeout(110)
  await shot('slash')
  await p.mouse.down()
  await p.waitForTimeout(1280)
  await shot('attack')
  await p.keyboard.press('r')
  await p.waitForTimeout(730)
  await shot('fire')
  const data = await p.evaluate(() => window.readGame())
  fs.writeFileSync(dir + 'slice.json', JSON.stringify({ messages, data }, null, 2))
  console.log(messages, data.trace, data.fps, data.audio.musicTime)
} finally {
  console.log(messages)
  await b.close()
}
