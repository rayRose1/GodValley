import { launch } from './browser.mjs'
import sharp from 'sharp'
import fs from 'node:fs'
const root = 'artifacts/tool-verification/'
const frame = await sharp('assets/concept/yan.png')
  .extract({ left: 0, top: 0, width: 310, height: 310 })
  .resize(160)
  .webp()
  .toBuffer()
fs.writeFileSync(root + 'idle.webp', frame)
const b = await launch()
try {
  const page = await b.newPage()
  await page.setContent('<button>播放</button><canvas width="200" height="180"></canvas>')
  await page.evaluate(
    ([pic, snd]) => {
      const c = document.querySelector('canvas').getContext('2d')
      const i = new Image()
      i.src = pic
      const music = new Audio(snd)
      window.music = music
      document.querySelector('button').onclick = () => {
        music.play()
        c.drawImage(i, 20, 5)
      }
    },
    [
      'data:image/webp;base64,' + frame.toString('base64'),
      'data:audio/wav;base64,' +
        fs
          .readFileSync(
            'public/sounds/' + fs.readdirSync('public/sounds').find((x) => x.startsWith('sword.')),
          )
          .toString('base64'),
    ],
  )
  await page.click('button')
  await page.waitForFunction(() => music.currentTime > 0, {}, { timeout: 4000 })
  await page.screenshot({ path: root + 'probe.png' })
  const result = {
    chrome: b.version(),
    alpha: (await sharp(frame).metadata()).hasAlpha,
    playback: await page.evaluate(() => music.currentTime),
  }
  console.log(result)
  fs.writeFileSync(root + 'probe.json', JSON.stringify(result))
} finally {
  await b.close()
}
