import sharp from 'sharp'

const source = (name) => sharp('assets/concept/' + name + '.png')
const write = (image, name, quality = 90) =>
  image.webp({ quality, alphaQuality: 90 }).toFile('public/art/' + name + '.webp')

// 立绘和战绩头像共享同一张原画。裁切中心靠近眉眼，按圆形蒙版留出头饰边距。
const heroes = [
  ['wu', 864, 6, 408],
  ['yue', 945, 10, 400],
  ['xi', 963, 18, 405],
]
for (const [index, [name, left, top, width]] of heroes.entries()) {
  await write(source(name + 'Sky'), name + 'Sky', 93)
  await write(
    source(name + 'Sky')
      .extract({ left, top, width, height: width })
      .resize(164),
    'face' + (index + 3),
  )
}
for (let i = 0; i < 9; i++) {
  const left = (i % 3) * 418 + 4
  const top = Math.floor(i / 3) * 418 + 4
  await write(source('icons4').extract({ left, top, width: 410, height: 410 }).resize(156), i + 16)
}

// 棍影、脚尖和长袖会跨过等分线，先在整张图上找连通主体，再按中心分配帧。
// 这样不切断跨格部分，也不把相邻姿态误当成同一帧。
function frames(data, w, h) {
  const mask = new Uint8Array(w * h)
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] > 105 ? 1 : 0
  const boxes = new Map()
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue
    const queue = [i]
    mask[i] = 0
    let left = w,
      top = h,
      right = 0,
      bottom = 0
    for (let j = 0; j < queue.length; j++) {
      const p = queue[j],
        x = p % w,
        y = Math.floor(p / w)
      left = Math.min(left, x)
      top = Math.min(top, y)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)
      for (const q of [p - w, p + w, x ? p - 1 : -1, x + 1 < w ? p + 1 : -1]) {
        if (mask[q]) {
          mask[q] = 0
          queue.push(q)
        }
      }
    }
    if (queue.length < 1000) continue
    const col = Math.floor((2 * (left + right)) / w)
    const row = Math.floor((2 * (top + bottom)) / h)
    const key = 4 * row + col
    if (boxes.has(key)) throw Error('姿态重叠，检查源图第 ' + (key + 1) + ' 格')
    left = Math.max(0, left - 4)
    top = Math.max(0, top - 4)
    boxes.set(key, { left, top, width: Math.min(w, right + 5) - left, height: Math.min(h, bottom + 5) - top })
  }
  if (boxes.size !== 16) throw Error('姿态不足 16 帧，请检查图集透明通道')
  return boxes
}
for (const [name] of heroes) {
  const { data, info } = await source(name).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const tiles = []
  for (const [i, box] of frames(data, info.width, info.height)) {
    const { data: input, info: size } = await source(name)
      .extract(box)
      .resize({ width: 250, height: 250, fit: 'inside' })
      .png()
      .toBuffer({ resolveWithObject: true })
    tiles.push({
      input,
      left: (i % 4) * 256 + Math.round((256 - size.width) / 2),
      top: Math.floor(i / 4) * 256 + 254 - size.height,
    })
  }
  await write(
    sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#0000' } }).composite(tiles),
    name,
    92,
  )
}
