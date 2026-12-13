import { World, HEROES, ROCKS, BUSHES, FOUNTAINS, type Unit } from './sim'
import { constrain, point } from './sim/navigation'
import { Camera, Y } from './camera'
import { drawActor, texture, prop, type Pen } from './sprites'
import { Effects } from './effects'
const tau = Math.PI * 2,
  blue = '#53c8ff',
  red = '#ff5751'
const ellipse = (c: Pen, x: number, y: number, r: number) => {
  c.beginPath()
  c.ellipse(x, y, r, r * Y, 0, 0, tau)
}
function shade(c: Pen, x: number, y: number, r: number) {
  c.save()
  c.translate(x, y)
  c.scale(1, 0.5)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
  g.addColorStop(0, '#07181fdb')
  g.addColorStop(0.6, '#0c202292')
  g.addColorStop(1, '#08201900')
  c.fillStyle = g
  c.fillRect(-r, -r, r * 2, r * 2)
  c.restore()
}
function aim(c: Pen, w: World, i: number, invalid: boolean) {
  const p = w.player,
    s = HEROES[p.role].skills[i]
  if (!s || p.hp <= 0) return
  const dx = w.aim.x - p.x,
    dy = w.aim.y - p.y,
    a = Math.atan2(dy, dx)
  c.save()
  c.translate(p.x, p.y * Y)
  c.scale(1, Y)
  c.rotate(a)
  c.fillStyle = invalid || p.cd[i] ? '#ff58452c' : '#35caff44'
  c.strokeStyle = invalid || p.cd[i] ? '#f99' : '#90faff'
  c.lineWidth = 0.062
  if (s.type === 'dash') {
    // 逐步预估冲刺落点，沿用模拟的固定步长和障碍物约束。
    const dest = { x: p.x, y: p.y, r: p.r }
    for (let left = s.range; left > 0; left -= 22 / 60) {
      Object.assign(dest, point(dest, a, Math.min(left, 22 / 60)))
      constrain(dest, w.buildings)
    }
    c.save()
    c.rotate(-a)
    c.beginPath()
    c.arc(dest.x - p.x, dest.y - p.y, p.r + 0.12, 0, tau)
    c.fill()
    c.stroke()
    c.restore()
  }
  c.beginPath()
  if (s.type === 'cone') {
    c.moveTo(0, 0)
    c.arc(0, 0, s.range, -s.r, s.r)
    c.closePath()
  } else if (s.type === 'self') c.arc(0, 0, s.r, 0, tau)
  else if (s.type === 'circle') {
    c.arc(0, 0, s.range, 0, tau)
    c.stroke()
    c.beginPath()
    c.arc(Math.min(s.range, Math.hypot(dx, dy)), 0, s.r, 0, tau)
  } else {
    c.moveTo(0, -s.r)
    c.lineTo(s.range - 0.5, -s.r)
    c.lineTo(s.range, 0)
    c.lineTo(s.range - 0.5, s.r)
    c.lineTo(0, s.r)
    c.closePath()
  }
  c.fill()
  c.stroke()
  c.restore()
}
function terrain(c: Pen, cam: Camera, t: number) {
  const im = texture('terrain')
  // 镜像相接避免道路接缝，延伸两侧草地到边界外。
  for (let i = Math.floor((cam.x - 19) / 24); i <= (cam.x + 21) / 24; i++) {
    c.save()
    c.translate(i * 24 + (i % 2 ? 24 : 0), 0)
    if (i % 2) c.scale(-1, 1)
    c.drawImage(im, 0, 6 * Y, 24.02, 20 * Y)
    for (let j = 0; j < 3; j++) {
      c.save()
      if (j % 2 === 0) c.scale(1, -1)
      c.drawImage(im, 0, 0, im.width, 220, 0, (j % 2 ? 1 - j * 5 : j * 5 - 6) * Y, 24.02, 5.03 * Y)
      c.drawImage(im, 0, 804, im.width, 220, 0, (j % 2 ? 26 + j * 5 : -31 - j * 5) * Y, 24.02, 5.03 * Y)
      c.restore()
    }
    c.restore()
  }
  c.fillStyle = '#0b324633'
  c.fillRect(-12, -10, 126, 50)
  for (const f of FOUNTAINS) {
    c.strokeStyle = f.x < 50 ? blue : red
    c.fillStyle = f.x < 50 ? '#47ceff30' : '#fc58302e'
    c.lineWidth = 0.045
    ellipse(c, f.x, f.y * Y, f.r)
    c.fill()
    c.stroke()
    prop(c, 2, f.x, f.y * Y - 1.35, 3.6)
  }
  for (const [i, o] of ROCKS.entries()) {
    if (Math.abs(o.x - cam.x) > 20) continue
    const h = o.r * 1.98
    shade(c, o.x, o.y * Y, o.r * 1.45)
    prop(c, o.r > 2 ? 6 : i % 3 === 0 ? 5 : 7, o.x, o.y * Y + h * 0.32, h)
  }
  for (const o of BUSHES) {
    if (Math.abs(o.x - cam.x) > 20) continue
    shade(c, o.x, o.y * Y, o.r * 1.3)
    prop(c, 8, o.x + Math.sin(t * 2 + o.x) * 0.04, o.y * Y + o.r * 0.63, o.r * 1.65)
  }
  c.fillStyle = '#061a2a96'
  c.beginPath()
  c.rect(-15, -15, 130, 60)
  c.rect(0, 0, 100, 32 * Y)
  c.fill('evenodd')
  c.strokeStyle = '#eac47975'
  c.lineWidth = 0.05
  c.strokeRect(0, 0, 100, 32 * Y)
  for (let x = Math.floor((cam.x - 20) / 3) * 3; x < cam.x + 20; x += 3) {
    for (const y of [-0.2, 36]) prop(c, 6, x, y * Y, 4.8 + Math.sin(x))
  }
  for (const x of [-2, 102])
    if (Math.abs(x - cam.x) < 20) for (let i = 0; i <= 12; i++) prop(c, i % 3 ? 6 : 7, x, 2.35 * i, 4.8)
}
function bar(c: Pen, u: Unit, h: number, player: boolean, y: number, large: boolean) {
  const big = u.kind === 'core' || u.kind === 'tower',
    hero = u.kind === 'hero'
  const w = big ? 3.25 : hero ? 2.04 : 1.04,
    b = hero || big ? 0.16 : 0.09
  c.save()
  c.translate(u.x, y)
  c.fillStyle = '#081522'
  c.fillRect(-w / 2 - 0.045, -0.04, w + 0.09, b + 0.08)
  c.fillStyle = player ? '#60ff83' : u.team === 2 ? '#ffcd57' : u.team ? red : blue
  c.fillRect(-w / 2, 0, (w * u.hp) / u.maxHp, b)
  if (hero || big) {
    c.fillStyle = '#10212d99'
    for (let i = 1; i < 10; i++) c.fillRect(-w / 2 + (w * i) / 10, 0, 0.018, b)
    c.font = large ? 'bold .41px sans-serif' : 'bold .29px sans-serif'
    c.lineWidth = 0.064
    c.strokeStyle = '#07141b'
    c.textAlign = 'center'
    const name = (u.protected ? '护盾 · ' : '') + u.name + (u.hidden ? ' · 隐匿' : '')
    c.fillStyle = player ? '#ffe89b' : 'white'
    c.strokeText(name, 0, -0.14)
    c.fillText(name, 0, -0.14)
    if (hero) {
      c.beginPath()
      c.arc(-w / 2 - 0.14, b / 2, 0.23, 0, tau)
      c.fillStyle = '#101e2b'
      c.fill()
      c.strokeStyle = player ? '#fcdb83' : '#bab8a2'
      c.lineWidth = 0.025
      c.stroke()
      c.fillStyle = 'white'
      c.font = 'bold .26px sans-serif'
      c.fillText(String(u.level), -w / 2 - 0.14, b / 2 + 0.09)
    }
  }
  c.restore()
}
export class View {
  cam = new Camera()
  fx = new Effects()
  c: Pen
  mini: Pen
  quality = 1
  private elapsed = 0
  private samples = 0
  private auto = (navigator.hardwareConcurrency || 4) <= 4 ? 1 : 1.28
  private nextMap = 0
  // 仅在持续慢帧时降低一档，暂停期间不采样，单局内不反复升降分辨率。
  private density(dt: number) {
    if (!this.cam.touch) return Math.min(1.65, devicePixelRatio) * (this.quality || 1)
    if (!this.quality && dt > 0) {
      this.elapsed += dt
      this.samples++
      if (this.elapsed >= 3) {
        if (this.elapsed / this.samples > 1 / 28) this.auto = this.auto > 1 ? 1 : 0.68
        this.elapsed = this.samples = 0
      }
    }
    return Math.min(1.5, devicePixelRatio) * (this.quality || this.auto)
  }
  constructor(canvas: HTMLCanvasElement, map: HTMLCanvasElement) {
    this.c = canvas.getContext('2d', { alpha: false })!
    this.mini = map.getContext('2d')!
  }
  draw(w: World, dt: number, preview: number, invalid = false) {
    const { cam, c } = this,
      p = w.player
    cam.follow(w.winner === null ? p : (w.units.find((u) => u.kind === 'core' && u.hp <= 0) ?? p), dt)
    const dpi = this.density(dt)
    const width = Math.round(innerWidth * dpi),
      height = Math.round(cam.height * dpi)
    if (c.canvas.width !== width || c.canvas.height !== height) {
      c.canvas.width = width
      c.canvas.height = height
    }
    c.setTransform(dpi, 0, 0, dpi, 0, 0)
    cam.project(c)
    terrain(c, cam, w.time)
    const all = w.units.filter((u) => !(u.team === 1 && u.hidden))
    const near = all
      .filter(
        (u) =>
          Math.abs(u.x - cam.x) < (cam.touch ? 23 : 19) &&
          Math.abs(u.y - cam.y) < 18 &&
          (u.hp > 0 || u.animTime < 1.3 || u.kind === 'tower'),
      )
      .sort((a, b) => a.y - b.y)
    for (const u of near) {
      if (u.hp <= 0) continue
      const build = u.kind === 'tower' || u.kind === 'core'
      shade(c, u.x, u.y * Y, u.r * 1.85)
      if (build && u.team === 1) {
        c.lineWidth = 0.035
        c.strokeStyle = '#ff9888a6'
        ellipse(c, u.x, u.y * Y, u.range)
        c.stroke()
        if (u.target === p.id) {
          c.fillStyle = '#ff362b24'
          c.fill()
        }
      }
      if (u === p || u.id === p.target || u.kind === 'hero') {
        if (u === p) {
          c.strokeStyle = '#bffef34d'
          c.lineWidth = 0.025
          ellipse(c, u.x, u.y * Y, u.range)
          c.stroke()
          c.fillStyle = '#aeffcd'
          c.beginPath()
          c.moveTo(u.x - 0.16, u.y * Y + 0.71)
          c.lineTo(u.x + 0.16, u.y * Y + 0.71)
          c.lineTo(u.x, u.y * Y + 0.87)
          c.fill()
        }
        c.lineWidth = u === p ? 0.055 : 0.036
        c.strokeStyle = u === p ? '#9affcf' : u.id === p.target ? '#ffdd83' : u.team ? red : blue
        ellipse(c, u.x, u.y * Y, u.r + 0.18)
        c.stroke()
      }
    }
    this.fx.draw(c, w, dt, false)
    aim(c, w, preview, invalid)
    const bars: { u: Unit; y: number; h: number }[] = []
    for (const u of near) {
      c.save()
      c.translate(u.x, u.y * Y)
      let h = 2
      if (u.kind === 'tower' || u.kind === 'core') {
        h = u.kind === 'tower' ? 4.1 : 4.6
        if (u.hp <= 0) prop(c, 5, 0, 0.52, 1.92)
        else {
          if (
            near.some(
              (v) => v.kind === 'hero' && v.hp > 0 && v.y < u.y && u.y - v.y < 5 && Math.abs(v.x - u.x) < 1.7,
            )
          )
            c.globalAlpha = 0.48
          prop(c, (u.kind === 'tower' ? 0 : 3) + u.team, 0, 0.65, h)
          const light = c.createRadialGradient(0, -2, 0, 0, -2, 1.9)
          light.addColorStop(0, u.team ? '#ff532076' : '#12aaff88')
          light.addColorStop(1, '#fff0')
          c.fillStyle = light
          c.globalCompositeOperation = 'lighter'
          c.globalAlpha = 0.55 + 0.24 * Math.sin(w.time * 3)
          c.fillRect(-2, -4, 4, 4)
        }
        h -= 0.63
      } else h = drawActor(c, u, w.time)
      c.restore()
      if (u.hp > 0) bars.push({ u, h, y: u.y * Y - h - 0.19 })
    }
    this.fx.draw(c, w, dt, true)
    // 由下往上排布相邻英雄血条，避免团战重叠。
    const used: typeof bars = []
    for (const b of bars.reverse()) {
      if (b.u.kind === 'hero') {
        while (
          used.some((a) => Math.abs(a.u.x - b.u.x) < 2.28 && Math.abs(a.y - b.y) < (cam.touch ? 0.85 : 0.72))
        )
          b.y -= cam.touch ? 0.86 : 0.73
        used.push(b)
      }
      bar(c, b.u, b.h, b.u === p, b.y, cam.touch)
    }
    if (!cam.touch || w.time >= this.nextMap || w.winner !== null || !dt) {
      this.map(all, p)
      this.nextMap = w.time + 1 / 15
    }
  }
  map(units: Unit[], p: Unit) {
    const c = this.mini
    c.setTransform(4, 0, 0, 4, 0, 0)
    c.fillStyle = '#0c232b'
    c.fillRect(0, 0, 100, 32)
    c.fillStyle = '#435048'
    c.fillRect(0, 12, 100, 8)
    for (const o of [...ROCKS, ...BUSHES]) {
      c.fillStyle = '#236155'
      c.beginPath()
      c.arc(o.x, o.y, o.r, 0, tau)
      c.fill()
    }
    for (const u of units)
      if (u.hp > 0) {
        c.fillStyle = u === p ? '#7aff83' : u.team === 2 ? '#e8bb54' : u.team ? red : blue
        if (u.kind === 'tower' || u.kind === 'core') {
          const a = u.kind === 'tower' ? 1.4 : 2.3
          c.fillRect(u.x - a, u.y - a, 2 * a, 2 * a)
        } else {
          c.beginPath()
          c.arc(u.x, u.y, u.kind === 'hero' ? 2 : u.team === 2 ? 1.4 : 0.75, 0, tau)
          c.fill()
          if (u.kind === 'hero') {
            c.strokeStyle = u === p ? 'white' : '#152233'
            c.lineWidth = 0.55
            c.stroke()
          }
        }
      }
    const w = innerWidth / this.cam.scale,
      h = this.cam.height / this.cam.scale / Y
    c.strokeStyle = '#fff9'
    c.lineWidth = 0.45
    c.strokeRect(this.cam.x - w * this.cam.anchor, this.cam.y - h / 2, w, h)
  }
}
