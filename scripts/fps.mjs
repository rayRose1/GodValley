import { launch } from './browser.mjs'
const b = await launch(),
  p = await b.newPage({ viewport: { width: 1366, height: 768 } })
try {
  await p.goto('http://127.0.0.1:5173/?slice')
  await p.locator('#go').click()
  await p.waitForTimeout(2000)
  console.log(
    await p.evaluate(async () => {
      const a = readGame()
      await new Promise((r) => setTimeout(r, 4000))
      const d = readGame()
      return [(d.frames - a.frames) / 4, d.time - a.time]
    }),
  )
} finally {
  await b.close()
}
