import sharp from 'sharp'
import { existsSync } from 'node:fs'
const dest = 'public/art/',
  file = (n) => 'assets/concept/' + n + '.png'
const write = (im, n, q = 90) => im.webp({ quality: q, alphaQuality: 90 }).toFile(dest + n + '.webp')
const crop = (n, x, y, w, h = w) => sharp(file(n)).extract({ left: x, top: y, width: w, height: h })
for (const name of ['sky', 'terrain', 'liSky', 'yuSky', 'logo']) {
  if (existsSync(file(name))) await write(sharp(file(name)), name, 93)
}
await write(crop('sky', 925, 0, 350).resize(164), 'face0')
for (let i = 0; i < 16; i++)
  await write(crop('icons', Math.floor((i % 4) * 313.5) + 3, Math.floor(i / 4) * 313 + 3, 306).resize(156), i)
for (let i = 0; i < 9; i++) {
  const x = i % 3,
    y = Math.floor(i / 3),
    rows = [0, 412, 811, 1254]
  await write(
    sharp(
      await crop('scenery', x * 418, rows[y], 418, rows[y + 1] - rows[y])
        .png()
        .toBuffer(),
    )
      .trim({ threshold: 22 })
      .resize({ width: 340, height: 340, fit: 'inside' }),
    'p' + i,
  )
}
// 以透明度密度确定角色脚点和裁切框，去除邻格的微小残留。统一在 256 网格中居中放置。
for (const name of ['yan', 'li', 'yu', 'creeps']) {
  if (!existsSync(file(name))) continue
  const {
    data,
    info: { width: w, height: h },
  } = await sharp(file(name)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const tiles = []
  for (let i = 0; i < 16; i++) {
    const left = Math.round(((i % 4) * w) / 4),
      top = Math.round((Math.floor(i / 4) * h) / 4),
      W = Math.floor(w / 4),
      H = Math.floor(h / 4)
    let a = W,
      b = H,
      r = 0,
      d = 0
    const mask = new Uint8Array(W * H)
    for (let j = 0; j < W * H; j++)
      mask[j] = data[((top + Math.floor(j / W)) * w + left + (j % W)) * 4 + 3] > 105 ? 1 : 0
    let largest = []
    for (let j = 0; j < mask.length; j++)
      if (mask[j]) {
        const part = [j]
        mask[j] = 0
        for (let k = 0; k < part.length; k++) {
          const p = part[k]
          for (const q of [p - W, p + W, p + 1, p - 1])
            if (mask[q]) {
              mask[q] = 0
              part.push(q)
            }
        }
        if (part.length > largest.length) largest = part
      }
    for (const p of largest) {
      a = Math.min(p % W, a)
      b = Math.min(b, Math.floor(p / W))
      r = Math.max(p % W, r)
      d = Math.max(d, Math.floor(p / W))
    }
    const x = Math.max(0, a - 3),
      y = Math.max(0, b - 3)
    const { data: input, info } = await crop(
      name,
      left + x,
      top + y,
      Math.min(W - x, r - x + 4),
      Math.min(H - y, d - y + 4),
    )
      .resize({ width: 250, height: 250, fit: 'inside' })
      .png()
      .toBuffer({ resolveWithObject: true })
    tiles.push({
      input,
      left: (i % 4) * 256 + Math.round((256 - info.width) / 2),
      top: Math.floor(i / 4) * 256 + 254 - info.height,
    })
  }
  await write(
    sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#0000' } }).composite(tiles),
    name,
    92,
  )
}
await write(crop('liSky', 890, 64, 393).resize(164), 'face1')
await write(crop('yuSky', 1030, 64, 380).resize(164), 'face2')
// 只交换红蓝阵营织物的颜色，保留金属与皮肤色彩。
const { data, info } = await sharp(dest + 'creeps.webp')
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })
for (let i = 0; i < info.width * info.height * 2; i += 4) {
  if (data[i + 2] > data[i] * 1.19 && data[i + 2] > data[i + 1]) {
    const r = data[i]
    data[i] = data[i + 2]
    data[i + 2] = r
    data[i + 1] = Math.round(data[i + 1] * 0.73)
  }
}
await write(
  sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).extract({
    left: 0,
    top: 0,
    width: 1024,
    height: 512,
  }),
  'red',
)

// 同时重建第四期英雄立绘、头像、技能和姿态图集。
await import('./art4.mjs')
