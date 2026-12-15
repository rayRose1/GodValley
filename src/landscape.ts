import { Y } from './camera'
import { prop, texture, type Pen } from './sprites'
import type { Unit } from './sim'

const tau = Math.PI * 2
const { sin, cos } = Math

/** 草间萤火明灭、浮叶随风偏移。用地块横坐标错开周期，不引入逐帧随机闪烁。 */
export function fireflies(c: Pen, x: number, y: number, r: number, time: number) {
  c.save()
  c.translate(x, y * Y)
  for (let i = 0; i < 6; i++) {
    const a = x + i * 2.4
    const t = time * (0.65 + i * 0.07) + a
    const px = (cos(a) + 0.4 * sin(t)) * r
    const py = (0.44 * sin(a) + 0.32 * cos(t * 1.8) - 0.4) * r
    c.globalAlpha = 0.32 + 0.31 * sin(3 * t)
    c.fillStyle = '#c2ff6666'
    c.beginPath()
    c.arc(px, py, 0.14, 0, tau)
    c.fill()
    c.fillStyle = '#ffffac'
    c.beginPath()
    c.arc(px, py, 0.046, 0, tau)
    c.fill()
  }
  c.restore()
}

export function fountain(c: Pen, x: number, y: number, r: number, time: number, hue: string) {
  c.save()
  c.translate(x, y * Y)
  c.scale(1, Y)
  c.strokeStyle = hue
  for (let i = 0; i < 2; i++) {
    const t = (time * 0.42 + i * 0.5) % 1
    c.globalAlpha = 0.54 * sin(Math.PI * t)
    c.lineWidth = 0.06 - 0.04 * t
    c.beginPath()
    c.arc(0, 0, r * (0.35 + t * 0.65), 0, tau)
    c.stroke()
  }
  for (let i = 0; i < 20; i++) {
    const t = (time * 0.55 + i * 0.618) % 1
    const a = i * 2.4 + time * 0.41
    const d = r * (0.92 - 0.025 * (i % 9) - t * 0.09)
    c.globalAlpha = 0.8 * sin(Math.PI * t)
    c.fillStyle = i % 3 ? hue : '#e7ffff'
    c.fillRect(cos(a) * d, sin(a) * d - 2.6 * t, 0.038, 0.24 * (1 - t) + 0.08)
  }
  c.restore()
}

/** 取塔身原图的分块做抛落，纵向加速度固定。只在摧毁瞬间绘制，随后留下可通行的瓦砾。 */
function collapse(c: Pen, tile: number, h: number, elapsed: number) {
  const im = texture('p' + tile)
  const w = (h * im.width) / im.height
  const rows = 5,
    cols = 3
  const dx = w / cols,
    dy = h / rows
  const sw = im.width / cols,
    sh = im.height / rows
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = (i + j * cols) * 2.4
      const t = Math.max(0, elapsed - 0.035 * j)
      const x = (i - 1) * dx + (i - 1 + 1.5 * sin(a)) * t
      const y = 0.65 - h + (j + 0.5) * dy + 14 * t * t - (2 + cos(a)) * t
      if (y > 0.65) continue
      c.save()
      c.globalAlpha = Math.min(1, (0.8 - elapsed) * 3)
      c.translate(x, y)
      c.rotate(t * (sin(a) * 4 + i - 1))
      c.drawImage(im, i * sw, j * sh, sw, sh, -dx / 2, -dy / 2, dx, dy)
      c.restore()
    }
}

export function ruins(c: Pen, tile: number, h: number, elapsed: number, detail: boolean) {
  c.fillStyle = '#1c1918a0'
  c.beginPath()
  c.ellipse(0, 0, 1.44, 0.88, 0, 0, tau)
  c.fill()
  prop(c, 5, 0, 0.52, 1.92)
  if (!detail) return
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4
    const d = 1.1 + (i % 4) * 0.16
    const x = d * cos(a),
      y = Y * d * sin(a)
    const s = 0.07 + (i % 3) * 0.04
    c.fillStyle = '#44392f'
    c.fillRect(x, y, s * 1.4, s)
    c.fillStyle = '#a89773'
    c.fillRect(x, y - s * 0.38, s, s * 0.69)
  }
  if (elapsed < 0.8) collapse(c, tile, h, elapsed)
}

export function structuralDamage(c: Pen, u: Unit, time: number, detail: boolean) {
  const hp = u.hp / u.maxHp
  if (hp > 0.6) return
  const critical = hp <= 0.25
  c.save()
  for (let i = 0; i < (critical ? 2 : 1); i++) {
    c.save()
    c.translate(i ? -0.15 : 0.24, i ? -1.03 : -0.06)
    if (i) c.scale(-1, 1)
    c.beginPath()
    c.moveTo(-0.33, 0.25)
    c.lineTo(0.02, -0.22)
    c.lineTo(-0.22, -0.4)
    c.lineTo(0.1, -0.94)
    c.lineTo(0.05, -0.5)
    c.lineTo(0.18, -0.31)
    c.lineTo(0.52, -0.42)
    c.lineTo(0.16, -0.15)
    c.fillStyle = '#301a20ed'
    c.fill()
    c.strokeStyle = critical ? '#ff941a' : '#c77828'
    c.lineWidth = 0.027
    c.stroke()
    c.restore()
  }
  if (detail) {
    // 烟向上飘散。错开火星与烟团的生灭，避免塔顶和血条被挡住。
    const count = critical ? 10 : 5
    const alpha = c.globalAlpha
    for (let i = 0; i < count; i++) {
      const p = (i / count + time * 0.64) % 1
      const x = 0.43 * cos(i * 2.4) + p * 0.42
      const y = -0.36 - p * (critical ? 2.72 : 1.62)
      c.globalAlpha = alpha * sin(Math.PI * p)
      c.fillStyle = '#261d2654'
      c.beginPath()
      c.arc(x, y, 0.13 + p * 0.32, 0, tau)
      c.fill()
      c.fillStyle = i % 2 ? '#ff7329' : '#ffcf5f'
      c.fillRect(x + 0.22 * sin(i + time * 5), y + 0.03, 0.048, 0.14)
    }
  }
  c.restore()
}
