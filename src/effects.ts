import { texture } from './sprites'
import { isBoss } from './sim/objective'
import { eventVisible, lit, unitVisible } from './sim/vision'
import type { GameEvent, Projectile, Unit, Zone } from './sim/types'
import type { World } from './sim'
import { Y } from './camera'
import { placeLabel, type Bounds, type Offset } from './labels'

type Brush = CanvasRenderingContext2D
const TAU = Math.PI * 2,
  { sin, cos, pow } = Math
const cap = (x: number) => Math.max(0, Math.min(1, x))
const ease = (t: number) => 1 - (1 - t) ** 3
const frac = (n: number) => n - Math.floor(n)
const ember = '#ff5515',
  sun = '#ffca52',
  frost = '#49d6ff',
  night = '#8251ff',
  jade = '#00e3ac'
const ivory = '#fffada'
const color = (team: number) => (team === 1 ? '#ff4859' : '#62e4ff')

// 粒子按索引采样固定轨迹，掉帧不会重置或改变喷射方向。
const random = Float32Array.from({ length: 256 }, (_, i) => frac(sin(71 * i + 9) * 37044.31))
const seed = (i: number) => random[i & 255]!
function light(c: Brush, x: number, y: number, r: number, hue: string) {
  if (r <= 0) return
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, hue)
  g.addColorStop(0.4, hue + '77')
  g.addColorStop(1, hue + '00')
  c.fillStyle = g
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
}
function beam(c: Brush, x: number, y: number, w: number, h: number, hue: string) {
  c.save()
  c.translate(x, y)
  const g = c.createLinearGradient(0, 0, 0, -h)
  g.addColorStop(0, hue + 'de')
  g.addColorStop(0.5, hue + '50')
  g.addColorStop(1, hue + '00')
  c.fillStyle = g
  c.beginPath()
  c.moveTo(-w, 0)
  c.lineTo(-w * 0.42, -h)
  c.lineTo(w * 0.42, -h)
  c.lineTo(w, 0)
  c.fill()
  c.restore()
}
function arc(c: Brush, r: number, w: number, col: string, start = 0, end = TAU) {
  c.beginPath()
  c.arc(0, 0, r, start, end)
  c.strokeStyle = col
  c.lineWidth = w
  c.stroke()
}
// 以正 X 为尖端的晶体/火花，带高光侧面。
function shard(c: Brush, x: number, y: number, angle: number, l: number, w: number, hue: string) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.fillStyle = hue
  c.beginPath()
  c.moveTo(l, 0)
  c.lineTo(0, w)
  c.lineTo(-l * 0.42, 0)
  c.lineTo(0, -w)
  c.fill()
  c.fillStyle = '#ffffffa0'
  c.beginPath()
  c.moveTo(-l * 0.42, 0)
  c.lineTo(0, -w)
  c.lineTo(l, 0)
  c.fill()
  c.restore()
}
function flare(c: Brush, x: number, y: number, r: number, hue: string) {
  light(c, x, y, r, hue)
  shard(c, x, y, 0, r, 0.072 * r, ivory)
  shard(c, x, y, -1.57, r * 0.75, 0.088 * r, ivory)
}
function sparks(c: Brush, t: number, r: number, hue: string, n: number) {
  c.save()
  c.globalAlpha *= cap(2 - 2 * t)
  for (let i = 0; i < n; i++) {
    const a = i * 2.4
    const d = (0.2 + 0.8 * seed(i)) * r * ease(t)
    const x = d * cos(a),
      y = d * sin(a) * Y + r * (t * t * 0.55 - t * 0.45)
    shard(
      c,
      x,
      y,
      a,
      0.035 + r * (0.06 + 0.04 * seed(i + 10)) * (1 - t),
      0.017 + r * 0.008,
      i % 3 ? hue : ivory,
    )
  }
  c.restore()
}
// 两端收尖的弧形刀光。外缘亮、内缘暗，挥出方向沿扇形张角推进。
function crescent(c: Brush, r: number, width: number, a: number, b: number, col: string) {
  c.beginPath()
  c.arc(0, 0, r, a, b)
  for (let i = 24; i >= 0; i--) {
    const u = i / 24,
      theta = a + u * (b - a),
      d = r - width * sin(Math.PI * u)
    c.lineTo(cos(theta) * d, sin(theta) * d)
  }
  c.fillStyle = col
  c.fill()
}
function sword(c: Brush, e: GameEvent, t: number) {
  const skill = e.type === 'slash'
  const r = (e.r || (skill ? 4.6 : 2)) * (0.46 + 0.54 * ease(cap(1.7 * t)))
  const b = -1.1 + 2.26 * ease(cap(2.2 * t)),
    a = -1.15 + 1.98 * pow(t, 2.4)
  c.translate(0, -0.8 + 0.36 * t)
  c.scale(1, Y)
  c.rotate(e.angle)
  c.globalAlpha *= cap((1 - t) * 2.2)
  if (skill) {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
    g.addColorStop(0, '#ffe28400')
    g.addColorStop(0.78, '#fd3c0bb0')
    g.addColorStop(1, '#ffac02ef')
    c.fillStyle = g
    c.beginPath()
    c.moveTo(0, 0)
    c.arc(0, 0, r, a, b)
    c.fill()
    for (let i = 0; i < 32; i++) {
      const u = seed(i),
        theta = a + (b - a) * u
      const d = r * (0.55 + 0.57 * seed(i + 55))
      shard(
        c,
        d * cos(theta),
        d * sin(theta),
        theta + 1.2,
        0.39 * (1 - t) + 0.04,
        0.02 + seed(i + 77) * 0.05,
        i % 3 ? sun : ivory,
      )
    }
    crescent(c, r * 0.8, 0.09, a - 0.06, b - 0.1, sun)
    crescent(c, r * 1.08, 0.04, a + 0.15, b + 0.14, ivory)
    flare(c, r * cos(b), r * sin(b), 1.1, sun)
  }
  crescent(c, r, 0.24 * r, a, b, skill ? '#ff8111cf' : '#ffb12396')
  crescent(c, r, 0.105 * r, a, b, sun)
  crescent(c, r, 0.05 * r, a, b, ivory)
}
function trail(c: Brush, e: GameEvent, age: number, t: number, actor: Unit) {
  const fire = e.type === 'dash',
    hue = fire ? ember : jade,
    edge = fire ? sun : '#9fffea'
  // 实体碰到岩石或塔体提前停下时，特效不穿墙。
  const d = Math.hypot(actor.x - e.x, actor.y - e.y)
  const length = Math.min(e.r, d, age * 22)
  c.scale(1, Y)
  c.rotate(e.angle)
  c.globalAlpha *= cap((1 - t) * 1.8)
  for (let i = -1; i <= 1; i++) {
    const y = i * 0.36
    c.save()
    c.translate(length, y)
    const g = c.createLinearGradient(-length, 0, 0, 0)
    g.addColorStop(0, hue + '00')
    g.addColorStop(1, hue)
    c.fillStyle = g
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(-length * 0.24, y * 1.3 - 0.43, -length, 0)
    c.quadraticCurveTo(-length * 0.24, y * 0.65 + 0.34, 0, 0)
    c.fill()
    c.strokeStyle = edge
    c.lineWidth = 0.05 * (1 - t)
    c.beginPath()
    c.moveTo(-length, 0)
    c.quadraticCurveTo(-length * 0.24, y * 1.3 - 0.43, 0, 0)
    c.stroke()
    c.restore()
  }
  for (let i = 0; i < 24; i++) {
    shard(
      c,
      length * seed(i),
      (seed(i + 24) - 0.5) * (1 + t),
      Math.PI,
      0.06 + seed(i + 60) * 0.4,
      0.03,
      i % 2 ? edge : ivory,
    )
  }
  light(c, length, 0, 1, hue)
  c.translate(length - 0.27, 0)
  crescent(c, 0.92, 0.16, -1.35, 1.35, ivory)
}
function ring(c: Brush, r: number, a: number, hue: string, n = 6) {
  arc(c, r, 0.028, hue)
  arc(c, r * 0.94, 0.023, hue + '9f')
  for (let i = 0; i < n; i++) {
    const theta = a + (i * TAU) / n
    crescent(c, r * 0.97, r * 0.07, theta + 0.05, theta + (TAU / n) * 0.95, hue + 'ca')
    shard(c, r * cos(theta), r * sin(theta), theta, 0.21, 0.086, hue)
  }
}
function eruption(c: Brush, e: GameEvent, t: number, above: boolean, detail: boolean) {
  const fire = e.type === 'fire',
    star = e.type === 'star'
  const hue = fire ? ember : star ? night : color(e.team),
    edge = fire ? sun : star ? frost : ivory
  const r = e.r * ease(cap(2 * t))
  c.globalAlpha *= cap((1 - t) * 1.7)
  if (!above) {
    c.scale(1, Y)
    light(c, 0, 0, r * 1.28, hue)
    arc(c, r, 0.15 * (1 - t), edge)
    arc(c, r * 0.8, 0.04, ivory)
    if (detail && (star || fire)) {
      // 冲击波沿地面掠过，在伤害半径外仅留短暂衰减的折射边线。
      const front = e.r * (0.87 + 0.31 * ease(t))
      c.save()
      c.globalAlpha *= cap(1 - t * 1.45)
      for (let j = 0; j < 8; j++) {
        c.rotate(TAU / 8)
        crescent(c, front, 0.12, 0, 0.64, edge)
        crescent(c, front + 0.1, 0.034, 0.2, 0.76, ivory)
      }
      c.restore()
    }
    for (let i = 0; i < 12; i++) {
      // 灼烧裂缝与星芒在地面上向外延伸。
      c.rotate(TAU / 12)
      const len = r * (0.55 + seed(i) * 0.48)
      c.fillStyle = i % 3 ? hue : edge
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(len * 0.49, -0.16)
      c.lineTo(len * 0.42, 0.09)
      c.lineTo(len, 0)
      c.lineTo(len * 0.34, 0.19)
      c.fill()
      if (star || fire) crescent(c, r * (1 + 0.07 * seed(i)), 0.1, 0, TAU / 11, ivory)
    }
    return
  }
  const power = sin(Math.PI * cap(t * 1.45))
  if (star) {
    c.save()
    c.translate(0, -0.7)
    c.rotate(-0.25)
    beam(c, 0, 0, 0.74 * (1 - t), 9, frost)
    beam(c, 0, 0, 0.22 * (1 - t), 9, ivory)
    flare(c, 0, 0, r * 1.2, night)
    if (detail) {
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12 + t * 0.57
        const d = r * (0.75 + seed(i) * 0.21)
        const y = d * Y * sin(a) - (1.3 + seed(i + 12)) * 4 * t * (1 - t)
        shard(c, d * cos(a), y, a - 1.32 + t * 2.6, 0.48 * (1 - t), 0.096, i % 2 ? frost : night)
      }
    }
    c.restore()
  }
  if (fire) {
    // 双层火舌；边缘向外翻卷，中央保留人物和血条。
    const flames = detail ? 19 : 10
    for (let i = 0; i < flames; i++) {
      const a = (i * TAU) / flames,
        x = cos(a) * r * 0.88,
        y = sin(a) * r * 0.88 * Y
      const h = (1 + seed(i) * 2.9) * power,
        w = 0.2 + seed(i + 19) * 0.56
      c.save()
      c.translate(x, y)
      c.rotate(cos(a) * 0.52)
      light(c, 0, 0, w * 1.65, ember)
      for (let j = 0; j < 3; j++) {
        c.scale(0.7, 0.75)
        c.fillStyle = [ember + 'bd', sun, ivory][j]!
        c.beginPath()
        c.moveTo(-w, 0)
        c.bezierCurveTo(-w * 1.3, -h * 0.6, w * 0.23, -h * 0.7, -w * 0.45, -h)
        c.quadraticCurveTo(w, -h * 0.45, w, 0)
        c.quadraticCurveTo(0, 0.19, -w, 0)
        c.fill()
      }
      c.restore()
    }
  }
  if (!star && !fire) {
    beam(c, 0, 0, 0.65, 7, hue)
    for (let i = 0; i < 18; i++) {
      const x = (seed(i) - 0.5) * t * 9
      const y = -1 - (2 + seed(i + 24) * 3.5) * 4 * t * (1 - t) + t * t * 2.8
      shard(c, x, y, i + t * 7, 0.1 + seed(i + 78) * 0.3, 0.1, i % 2 ? hue : '#7c7170')
    }
  }
  light(c, 0, -0.7, 2 * (1 - t), edge)
  sparks(c, t, r * 1.36, edge, detail ? 36 : 14)
}
const lotusPink = '#ff85bd',
  bronze = '#3fefc6'

// 金箍棒先加速横扫再缓收，棍影从手握点出发。弧长和扫过的角度共享同一时间轴。
function sweep(c: Brush, e: GameEvent, t: number, detail: boolean) {
  const arcEnd = e.value * (2 * ease(cap(t * 1.65)) - 1)
  const arcStart = -e.value + 2 * e.value * t * t
  c.translate(0, -0.68)
  c.scale(1, Y)
  c.rotate(e.angle)
  c.globalAlpha *= cap(2 * (1 - t))
  const r = e.r * (0.65 + 0.35 * ease(cap(t * 4)))
  for (let i = 0; i < 4; i++) {
    crescent(
      c,
      r * (1 - 0.09 * i),
      i ? 0.16 : 0.4,
      arcStart,
      arcEnd,
      i === 0 ? ivory : i === 1 ? sun : '#f78a1788',
    )
  }
  if (detail)
    for (let i = 0; i < 15; i++) {
      const a = arcStart + (arcEnd - arcStart) * seed(i)
      const d = r * (0.82 + 0.3 * seed(i + 45))
      shard(c, d * cos(a), d * sin(a), a + 1.33, 0.36 * (1 - t), 0.04, sun)
    }
  c.rotate(arcEnd)
  c.fillStyle = '#cc3920'
  c.fillRect(0.2, -0.095, r - 0.2, 0.19)
  c.fillStyle = sun
  c.fillRect(r - 0.85, -0.14, 0.89, 0.28)
  c.fillRect(r - 1.06, -0.12, 0.08, 0.24)
  c.fillStyle = ivory
  c.fillRect(0.2, -0.08, r - 0.2, 0.055)
  flare(c, r, 0, 0.7, sun)
}

function cloud(c: Brush, e: GameEvent, t: number, age: number, actor: Unit) {
  const length = Math.min(e.r, age * 22, Math.hypot(actor.x - e.x, actor.y - e.y))
  c.scale(1, Y)
  c.rotate(e.angle)
  c.globalAlpha *= cap((1 - t) * 1.6)
  c.lineWidth = 0.05
  for (const side of [-1, 1]) {
    c.strokeStyle = sun
    c.beginPath()
    c.moveTo(0, side * 0.16)
    c.quadraticCurveTo(length * 0.44, side * 0.12, length + 0.35, side * 0.63)
    c.stroke()
  }
  for (let i = 0; i < 9; i++) {
    const r = 0.18 + (0.47 * i) / 9
    const x = (length * i) / 8 - 0.16
    const y = sin(i * 1.72 + t * 6) * 0.35
    light(c, x, y, r * 1.61, sun)
    c.save()
    c.translate(x, y)
    c.fillStyle = '#fff7ced9'
    c.beginPath()
    c.arc(0, 0, r, 0, TAU)
    c.fill()
    arc(c, r, 0.055, sun, 0.25, 4.5)
    arc(c, 0.58 * r, 0.053, '#f2ac42', 1.3, 5.3)
    c.restore()
  }
}

// 三道分身按技能的模拟时间轮流跃入阵心。在 0.25 / 0.75 / 1.25 秒同时切到落棒帧与命中弧。
function clones(c: Brush, z: Zone, above: boolean) {
  const elapsed = z.duration - z.left
  const image = texture('wu')
  if (!image) return
  for (let i = 0; i < 3; i++) {
    const angle = (TAU * i) / 3 - 0.48
    if (sin(angle) > 0 !== above) continue
    const active = cap((elapsed - 0.5 * i) * 2)
    const dive = sin(Math.PI * active)
    const distance = z.r * (0.76 - 0.49 * dive)
    const x = distance * cos(angle),
      y = distance * Y * sin(angle)
    const height = active < 0.5 ? sin(active * TAU) * 0.84 : 0
    const frame = dive > 0.01 ? 8 + Math.min(3, Math.floor(active * 4 + 1e-9)) : 1
    c.save()
    c.translate(x, y)
    c.globalAlpha *= cap(elapsed * 10) * cap(z.left * 7) * (0.56 + 0.44 * dive)
    light(c, 0, -0.81, 1.73, sun)
    arc(c, 0.56, 0.035, ivory)
    c.translate(0, -height)
    c.scale(x > 0 ? -1 : 1, 1)
    c.drawImage(image, (frame % 4) * 256, Math.floor(frame / 4) * 256, 256, 256, -1.12, -2.24, 2.24, 2.24)
    c.restore()
  }
}

function lotus(c: Brush, r: number, angle: number) {
  c.save()
  c.rotate(angle)
  c.lineWidth = 0.033
  c.strokeStyle = '#ffeafa'
  for (let i = 0; i < 8; i++) {
    c.rotate(TAU / 8)
    c.fillStyle = i % 2 ? lotusPink + 'a6' : '#ffd6f0b0'
    c.beginPath()
    c.moveTo(0.08 * r, 0)
    c.quadraticCurveTo(0.5 * r, -0.29 * r, r, 0)
    c.quadraticCurveTo(0.5 * r, 0.29 * r, 0.08 * r, 0)
    c.fill()
    c.stroke()
  }
  light(c, 0, 0, 0.36 * r, ivory)
  c.restore()
}

function supportEffect(c: Brush, e: GameEvent, t: number, detail: boolean) {
  c.globalAlpha *= cap((1 - t) * 2)
  const r = e.r * ease(cap(t * 1.8))
  if (e.type === 'seal') {
    const n = detail ? 12 : 6
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n
      const x = r * 0.9 * cos(a),
        y = r * 0.9 * sin(a) * Y
      const h = (0.72 + seed(i) * 1.8) * sin(t * Math.PI)
      shard(c, x, y - h * 0.36, a * 0.12 - 1.95, h, 0.3, bronze)
    }
    sparks(c, t, r, bronze, n)
  }
  c.scale(1, Y)
  if (e.type === 'bash') {
    c.rotate(e.angle)
    for (const factor of [0.55, 0.8, 1]) {
      crescent(c, r * factor, 0.46, -e.value, e.value, bronze)
      arc(c, r * factor, 0.049, ivory, -e.value, e.value)
    }
    flare(c, r * 0.83, 0, 1, ivory)
  } else if (e.type === 'tide') {
    lotus(c, r * 0.8, t)
    arc(c, r, 0.124, lotusPink)
    ring(c, r, t * 1.4, ivory)
  } else {
    ring(c, r, t, bronze, 8)
    arc(c, r * 0.7, 0.1, ivory)
  }
}

function ground(c: Brush, z: Zone, time: number, above: boolean, detail: boolean) {
  const { r, type } = z
  const t = cap(1 - z.left / z.duration),
    warn = type === 'fire' || type === 'star' || type === 'seal'
  const hue =
    type === 'clones'
      ? sun
      : type === 'seal'
        ? bronze
        : type === 'bloom'
          ? lotusPink
          : type === 'ice'
            ? frost
            : type === 'rain'
              ? jade
              : type === 'fire'
                ? ember
                : night
  c.save()
  c.translate(z.x, z.y * Y)
  if (!above) {
    c.scale(1, Y)
    const edge = z.team === 1 ? '#ff4f44' : hue
    if (warn) {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
      g.addColorStop(0, edge + '20')
      g.addColorStop(0.68, edge + '42')
      g.addColorStop(1, edge + (t > 0.72 ? 'dc' : '9a'))
      c.fillStyle = g
    } else c.fillStyle = edge + '32'
    c.beginPath()
    c.arc(0, 0, r, 0, TAU)
    c.fill()
    ring(c, r, time * 0.63, edge)
    if (warn) {
      // 预警的内圈与计时弧同时抵达外边界。敌方用向内的齿纹，兼顾色觉差异。
      arc(c, r * t, 0.07, ivory)
      arc(c, r, 0.105, ivory, -Math.PI / 2, TAU * (t - 0.25))
      if (z.team === 1) {
        for (let i = 0; i < 12; i++) {
          c.rotate(TAU / 12)
          c.beginPath()
          c.moveTo(r - 0.15, -0.22)
          c.lineTo(r - 0.44 - 0.21 * t, 0)
          c.lineTo(r - 0.15, 0.22)
          c.strokeStyle = '#7f111a'
          c.lineWidth = 0.18
          c.stroke()
          c.strokeStyle = '#ffdeb1'
          c.lineWidth = 0.075
          c.stroke()
        }
      } else {
        for (let i = 0; i < 4; i++) {
          c.rotate(TAU / 4)
          shard(c, r - 0.25, 0, Math.PI, 0.33, 0.15, ivory)
        }
      }
    } else if (type === 'bloom') {
      lotus(c, r * 0.81, time * 0.3)
      arc(c, r * frac(time * 0.9), 0.035, ivory)
    } else if (type === 'ice') {
      c.rotate(-time * 0.18)
      c.strokeStyle = '#cbfcffcc'
      c.lineWidth = 0.043
      for (let i = 0; i < 6; i++) {
        c.rotate(TAU / 6)
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(r * 0.86, 0)
        c.moveTo(r * 0.71, -0.18 * r)
        c.lineTo(r * 0.5, 0)
        c.lineTo(r * 0.71, 0.18 * r)
        c.stroke()
      }
    }
  } else if (warn) {
    const h = 6 * (1 - t)
    c.translate(-h * 0.27, -h)
    c.rotate(-0.27)
    if (type === 'seal') {
      c.save()
      c.rotate(0.78)
      c.fillStyle = '#287c73'
      c.fillRect(-0.9, -0.9, 1.8, 1.8)
      c.strokeStyle = bronze
      c.lineWidth = 0.075
      c.strokeRect(-0.9, -0.9, 1.8, 1.8)
      c.strokeStyle = ivory
      c.strokeRect(-0.68, -0.68, 1.36, 1.36)
      c.restore()
    }
    if (detail && type === 'star') {
      c.save()
      c.rotate(time * 4)
      for (let i = 0; i < 4; i++) {
        c.rotate(TAU / 4)
        shard(c, 0, 0, 0, 0.44 + 0.56 * t, 0.11, frost)
      }
      c.restore()
    }
    beam(c, 0, 0, 0.47, 5, hue)
    flare(c, 0, 0, 0.35 + t, hue)
  } else if (type === 'ice') {
    const crystals = detail ? 15 : 8
    for (let i = 0; i < crystals; i++) {
      const a = (i * TAU) / crystals,
        x = 0.96 * r * cos(a),
        y = 0.96 * Y * r * sin(a)
      const h = (0.32 + seed(i) * 0.66) * cap(z.left * 4) * cap(t * 8)
      shard(c, x, y - h * 0.3, -1.57 + 0.44 * cos(a), h, 0.15, frost)
    }
  } else if (type === 'bloom') {
    for (let i = 0; i < (detail ? 14 : 6); i++) {
      const a = TAU * seed(i) + time * 0.2
      const height = frac(time * 0.88 + seed(i + 9))
      const d = r * (0.76 + 0.19 * seed(i + 21))
      shard(
        c,
        d * cos(a),
        Y * d * sin(a) - height * 1.8,
        a - height * 2,
        0.2 * sin(height * Math.PI),
        0.055,
        lotusPink,
      )
    }
  } else if (type === 'rain') {
    for (let i = 0; i < (detail ? 19 : 9); i++) {
      const p = frac(time * 2.85 + seed(i))
      const d = Math.sqrt(seed(i + 58)) * r
      const x = d * cos(i * 2.4),
        y = Y * d * sin(i * 2.4),
        h = 4.5 * (1 - p)
      if (p > 0.88) {
        flare(c, x, y, 0.47, jade)
      } else {
        c.save()
        c.translate(x - h * 0.37, y - h + 0.5)
        c.rotate(1.21)
        c.fillStyle = '#dffff5'
        c.fillRect(-1.6, -0.022, 1.6, 0.044)
        shard(c, 0, 0, 0, 0.26, 0.09, jade)
        c.restore()
      }
    }
  }
  c.restore()
  if (type === 'clones') {
    c.save()
    c.translate(z.x, z.y * Y)
    clones(c, z, above)
    c.restore()
  }
}
function projectile(c: Brush, s: Projectile, time: number, detail: boolean) {
  c.save()
  const tower = s.type === 'tower',
    arrow = s.type === 'bow' || s.type === 'pierce',
    skill = s.type === 'pierce' || s.type === 'missile' || s.type === 'petal'
  const hue =
    s.type === 'petal'
      ? lotusPink
      : tower
        ? color(s.team)
        : arrow
          ? jade
          : s.type === 'missile'
            ? night
            : frost
  c.translate(s.x, s.y * Y - 1)
  c.rotate(Math.atan2(sin(s.angle) * Y, cos(s.angle)))
  const len = tower ? 2.5 : skill ? 2.35 : 1.12
  const w = tower ? 0.25 : skill ? 0.19 : 0.09
  const g = c.createLinearGradient(-len, 0, 0, 0)
  g.addColorStop(0, hue + '00')
  g.addColorStop(0.65, hue)
  g.addColorStop(1, ivory)
  c.fillStyle = g
  c.beginPath()
  c.moveTo(-len, 0)
  c.lineTo(-0.12, w)
  c.lineTo(0.21, 0)
  c.lineTo(-0.12, -w)
  c.fill()
  light(c, 0, 0, w * 3.5, hue)
  if (s.type === 'petal') lotus(c, 0.51, time * 8)
  else if (arrow) {
    c.fillStyle = ivory
    c.fillRect(-len * 0.85, -0.023, len * 0.85, 0.046)
    shard(c, 0, 0, 0, w * 2.3, w, ivory)
    for (const i of [-1, 1]) shard(c, -len * 0.8, w * i * 0.5, i * -0.52, w * 1.5, w * 0.55, ivory)
  } else {
    flare(c, 0, 0, w * 2.3, ivory)
  }
  if (detail && skill) {
    // 风羽的穿透箭有两翼分流，星璃的飞弹带双螺旋尾迹。
    for (const side of [-1, 1]) {
      c.beginPath()
      c.moveTo(0.18, 0)
      if (arrow) {
        c.quadraticCurveTo(-0.45, side * 0.66, -1.8, side * 0.38)
        c.quadraticCurveTo(-0.74, side * 0.37, -0.3, 0)
        c.fillStyle = '#aeffdfce'
        c.fill()
      } else {
        for (let i = 1; i <= 16; i++) {
          const t = i / 16
          c.lineTo(-len * t, side * 0.36 * sin(Math.PI * t) * sin(t * 10 - time * 21))
        }
        c.strokeStyle = s.type === 'petal' ? lotusPink : side === 1 ? '#c4fbff' : '#c698ff'
        c.lineWidth = 0.065
        c.stroke()
      }
    }
  }
  if (skill || tower) {
    for (let i = 0; i < (detail ? 8 : 3); i++) {
      const u = frac(time * 2 + i / 8)
      shard(c, -len * u, sin(time * 18 + i) * w * 1.4, 0, 0.17 * (1 - u), 0.032, i % 2 ? hue : ivory)
    }
  }
  c.restore()
}
function recall(c: Brush, u: Unit, time: number) {
  const h = color(u.team)
  c.save()
  c.translate(u.x, u.y * Y)
  beam(c, 0, 0, 0.82, 4, h)
  for (let i = 0; i < 10; i++) {
    const a = i + time * 2
    shard(c, 0.88 * cos(a), 0.57 * sin(a) - frac(i * 0.37 + time) * 2, -1.57, 0.12, 0.026, ivory)
  }
  c.scale(1, Y)
  ring(c, 1.26, time * 2, h)
  arc(c, 1.34, 0.08, ivory, -Math.PI / 2, (0.75 - u.recall / 4) * TAU)
  c.restore()
}
function drawLabel(c: Brush, s: Track, actor: Unit | undefined, occupied: Bounds[]) {
  const { e, serial } = s
  const t = s.age / s.life
  const coin = e.type === 'gold',
    plus = coin || e.type === 'heal'
  const big = e.value >= 135
  const height =
    coin || actor?.kind === 'hero'
      ? 3.22
      : actor?.kind === 'tower' || actor?.kind === 'core'
        ? 4.54
        : actor && isBoss(actor)
          ? 4.12
          : 1.64
  const scale = big || plus ? 0.012 : 0.0095
  const label = (plus ? '+' : '') + Math.round(e.value) + (coin ? ' G' : '')
  // 按弹出动画的最大宽高留位，避免缩放时挤动相邻列。
  const half = scale * 25.2
  const box = {
    x: e.x + (seed(serial) - 0.5) * 0.92,
    y: e.y * Y - height - ease(t) * 1.08 - half * 0.38,
    w: (label.length * 0.56 + 0.35) * half,
    h: half * 0.96,
  }
  s.offset = placeLabel(occupied, box, s.offset)
  c.save()
  c.translate(box.x, box.y + half * 0.38)
  const pulse = scale * (0.88 + 0.32 * sin(Math.PI * cap(t * 3)))
  c.scale(pulse, pulse)
  c.globalAlpha *= cap((1 - t) * 3)
  c.font = 'italic 900 42px Arial, sans-serif'
  c.textAlign = 'center'
  c.lineJoin = 'round'
  c.lineWidth = 6
  c.fillStyle = coin ? '#ffe073' : plus ? '#6effab' : e.team === 0 ? '#ff9e85' : big ? '#ffc759' : ivory
  c.strokeStyle = '#1b1826'
  c.strokeText(label, 0, 0)
  c.fillText(label, 0, 0)
  c.restore()
}
const durations: Record<string, number> = {
  sweep: 0.47,
  cloud: 0.6,
  echo: 0.39,
  cloneHit: 0.36,
  bash: 0.46,
  seal: 0.76,
  tide: 0.88,
  petal: 0.32,
  guard: 0.46,
  damage: 0.76,
  gold: 1,
  heal: 0.85,
  hit: 0.24,
  arrowHit: 0.27,
  level: 1.1,
  kill: 1.15,
  spawn: 0.79,
  fire: 0.82,
  star: 0.78,
  collapse: 1.1,
  crystal: 1.3,
  sword: 0.32,
  slash: 0.46,
  dash: 0.49,
  wind: 0.48,
  bolt: 0.2,
  bow: 0.18,
  tower: 0.23,
  pierce: 0.24,
  missile: 0.27,
}
type Track = { e: GameEvent; age: number; life: number; serial: number; offset?: Offset }
export class Effects {
  // 短时事件循环复用固定槽，持续区域、投射物和回城直接跟随世界状态。
  private slots: Track[] = []
  private serial = 0
  add(e: GameEvent) {
    const life = durations[e.type]
    if (!life) return
    // 同一波清兵往往同时触发多笔收益。仅合并飘字，账本逐笔保留。
    if (e.type === 'gold') {
      const last = this.slots.find((s) => s.e.type === 'gold' && s.e.id === e.id && s.age < 0.38)
      if (last) {
        last.e = { ...e, value: last.e.value + e.value }
        last.age = 0
        last.offset = undefined
        return
      }
    }
    const serial = this.serial++,
      idx = serial % 256
    const age = e.type === 'sword' ? -0.055 : 0
    const old = this.slots[idx]
    if (old) {
      old.e = e
      old.age = age
      old.life = life
      old.serial = serial
      old.offset = undefined
    } else this.slots.push({ e, age, life, serial })
  }
  detail = true
  collapseAge(id: number) {
    return (
      this.slots.find(({ e }) => e.id === id && (e.type === 'collapse' || e.type === 'crystal'))?.age ??
      Infinity
    )
  }
  labels(c: Brush, w: World, occupied: Bounds[]) {
    // 槽满后按环形顺序读出，保证始终由旧到新排版。
    const len = this.slots.length
    for (let i = 0; i < len; i++) {
      const s = this.slots[(this.serial + i) % len]
      const { e } = s
      if (s.age < 0 || s.age >= s.life || (e.type !== 'damage' && e.type !== 'heal' && e.type !== 'gold'))
        continue
      if (!eventVisible(w, e)) continue
      drawLabel(
        c,
        s,
        w.units.find((u) => u.id === e.id),
        occupied,
      )
    }
  }
  draw(c: Brush, w: World, dt: number, above: boolean) {
    const m = c.getTransform()
    const visible = (x: number, y: number, pad: number) => {
      const px = m.e + x * m.a,
        py = m.f + y * Y * m.d,
        d = pad * m.a
      return px > -d && px < c.canvas.width + d && py > -d && py < c.canvas.height + d
    }
    if (!above) {
      for (const s of this.slots) if (s.age < s.life) s.age += dt
      for (const u of w.units)
        if (u.recall > 0 && unitVisible(w, u) && visible(u.x, u.y, 5)) recall(c, u, w.time)
    }
    if (above)
      for (const h of w.heroes) {
        if (!h.alive || !visible(h.x, h.y, 3) || !unitVisible(w, h)) continue
        if (h.shield > 0) {
          c.save()
          c.translate(h.x, h.y * Y - 1)
          arc(c, 1.31, 0.057, bronze)
          ring(c, 1.29, w.time * 0.9, bronze)
          c.restore()
        }
        if (h.role === 3 && h.echoUntil > w.time) {
          c.save()
          c.translate(h.x, h.y * Y)
          c.scale(1, Y)
          c.rotate(w.time * 3)
          for (let i = 0; i < 2; i++) {
            c.rotate(Math.PI)
            crescent(c, 0.98, 0.1, 0, 1.7, sun)
            flare(c, 0.98, 0, 0.28, sun)
          }
          c.restore()
        }
      }
    for (const z of w.zones)
      if (visible(z.x, z.y, 9) && (z.team === w.player.team || lit(w, z)))
        ground(c, z, w.time, above, this.detail)
    if (above)
      for (const s of w.projectiles)
        if (visible(s.x, s.y, 4) && (s.team === w.player.team || lit(w, s)))
          projectile(c, s, w.time, this.detail)
    for (const s of this.slots) {
      const { e, age, life } = s
      if (age < 0 || age >= life) continue
      const text = e.type === 'damage' || e.type === 'heal' || e.type === 'gold'
      if (text) continue
      const burst = e.type === 'fire' || e.type === 'star' || e.type === 'collapse' || e.type === 'crystal'
      if (!above && !burst) continue
      if (!visible(e.x, e.y, 8) || !eventVisible(w, e)) continue
      const t = age / life
      c.save()
      c.translate(e.x, e.y * Y)
      if (burst) eruption(c, e, t, above, this.detail)
      else if (e.type === 'sweep') sweep(c, e, t, this.detail)
      else if (e.type === 'cloud' || e.type === 'dash' || e.type === 'wind') {
        const owner = w.units.find((u) => u.id === e.id)
        if (owner && unitVisible(w, owner)) {
          if (e.type === 'cloud') cloud(c, e, t, age, owner)
          else {
            c.translate(0, -0.64)
            trail(c, e, age, t, owner)
          }
        }
      } else if (e.type === 'echo') {
        c.translate(0, -0.78)
        c.globalAlpha *= 1 - t
        flare(c, 0, 0, e.r, sun)
        sparks(c, t, e.r * 1.5, sun, 13)
        c.scale(1, Y)
        arc(c, e.r * ease(t), 0.115, ivory)
      } else if (e.type === 'cloneHit') {
        c.globalAlpha *= 1 - t
        c.scale(1, Y)
        c.rotate(((e.value - 1) * TAU) / 3 - 0.48)
        crescent(c, e.r * (0.58 + 0.42 * ease(t)), 0.68, -1.6, 1.6, sun)
        crescent(c, e.r * (0.58 + 0.42 * ease(t)), 0.19, -1.6, 1.6, ivory)
        arc(c, e.r * ease(t), 0.1, sun)
        sparks(c, t, e.r, sun, 10)
      } else if (e.type === 'petal') {
        c.translate(0, -1)
        c.globalAlpha *= 1 - t
        lotus(c, 0.83 * ease(t), t)
      } else if (e.type === 'bash' || e.type === 'tide' || e.type === 'seal' || e.type === 'guard') {
        supportEffect(c, e, t, this.detail)
      } else if (e.type === 'slash' || e.type === 'sword') sword(c, e, t)
      else if (e.type === 'hit' || e.type === 'arrowHit') {
        c.translate(0, -0.84)
        c.globalAlpha *= 1 - t
        const hue = e.type === 'arrowHit' ? jade : sun
        flare(c, 0, 0, 0.74 * (1 - t), hue)
        sparks(c, t, 1.03, hue, 9)
      } else if (e.type === 'level' || e.type === 'spawn' || e.type === 'kill') {
        const hue = e.type === 'level' ? sun : e.type === 'spawn' ? jade : color(e.team)
        c.globalAlpha *= 1 - t
        beam(c, 0, 0, 0.62, 6, hue)
        flare(c, 0, -t * 3, 1.14, hue)
        sparks(c, t, 1.76, hue, 16)
        c.scale(1, Y)
        ring(c, 0.55 + ease(t), t * 2, hue)
      } else {
        const hue =
          e.type === 'tower' ? color(e.team) : e.type === 'bolt' || e.type === 'missile' ? frost : jade
        c.globalAlpha *= sin(t * Math.PI)
        flare(
          c,
          0.56 * cos(e.angle),
          e.type === 'tower' ? -2.6 : -1 + 0.46 * sin(e.angle),
          e.type === 'tower' ? 0.86 : 0.46,
          hue,
        )
      }
      c.restore()
    }
  }
}
