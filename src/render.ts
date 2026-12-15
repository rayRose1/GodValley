import { unitVisible } from './sim/vision'
import { isBoss, buffed } from './sim/objective'
import { Mist, arena, guardian, objectiveMap } from './river'
import { AutoQuality } from './quality'
import { World, HEROES, ROCKS, BUSHES, FOUNTAINS, type Unit } from './sim'
import { constrain, point } from './sim/navigation'
import { Camera, Y } from './camera'
import { drawActor, texture, prop, type Pen } from './sprites'
import { Effects } from './effects'
import { fireflies, fountain, ruins, structuralDamage } from './landscape'
import type { Bounds } from './labels'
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
function terrain(c: Pen, cam: Camera, t: number, detail: boolean) {
  const im = texture('terrain')
  // 镜像相接，两边各延伸一个画布像素，避免镜头移动时亚像素采样露出黑缝。
  const bleed = 1 / c.getTransform().a
  const span = 24 + bleed * 2
  for (let i = Math.floor((cam.x - 19) / 24); i <= (cam.x + 21) / 24; i++) {
    c.save()
    c.translate(i * 24 + (i % 2 ? 24 : 0), 0)
    if (i % 2) c.scale(-1, 1)
    c.drawImage(im, -bleed, 6 * Y, span, 20 * Y)
    for (let j = 0; j < 3; j++) {
      c.save()
      if (j % 2 === 0) c.scale(1, -1)
      c.drawImage(im, 0, 0, im.width, 220, -bleed, (j % 2 ? 1 - j * 5 : j * 5 - 6) * Y, span, 5.03 * Y)
      c.drawImage(im, 0, 804, im.width, 220, -bleed, (j % 2 ? 26 + j * 5 : -31 - j * 5) * Y, span, 5.03 * Y)
      c.restore()
    }
    c.restore()
  }
  c.fillStyle = '#0b324633'
  c.fillRect(-12, -10, 126, 50)
  for (const f of FOUNTAINS) {
    if (Math.abs(f.x - cam.x) > 25) continue
    c.strokeStyle = f.x < 50 ? blue : red
    c.fillStyle = f.x < 50 ? '#47ceff30' : '#fc58302e'
    c.lineWidth = 0.045
    ellipse(c, f.x, f.y * Y, f.r)
    c.fill()
    c.stroke()
    prop(c, 2, f.x, f.y * Y - 1.35, 3.6)
    if (detail) fountain(c, f.x, f.y, f.r, t, f.x < 50 ? blue : red)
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
    if (detail) fireflies(c, o.x, o.y, o.r, t)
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
function reticle(c: Pen, u: Unit, time: number) {
  c.save()
  c.translate(u.x, u.y * Y)
  c.scale(1, Y)
  c.rotate(time * 0.75)
  const radius = u.r + 0.49 + 0.05 * Math.sin(time * 7)
  c.beginPath()
  for (let i = 0; i < 4; i++) {
    c.rotate(tau / 4)
    c.moveTo(radius + 0.14, 0)
    c.lineTo(radius - 0.16, 0)
    c.moveTo(radius * Math.cos(0.46), -radius * Math.sin(0.46))
    c.arc(0, 0, radius, -0.46, 0.46)
  }
  c.strokeStyle = '#481618'
  c.lineWidth = 0.18
  c.stroke()
  c.strokeStyle = '#ffe082'
  c.lineWidth = 0.09
  c.stroke()
  c.restore()
}
function bar(c: Pen, u: Unit, locked: boolean, player: boolean, y: number, large: boolean) {
  const big = u.kind === 'core' || u.kind === 'tower' || isBoss(u),
    hero = u.kind === 'hero'
  const w = big ? 3.25 : hero ? 2.04 : 1.04,
    b = hero || big ? 0.16 : 0.09
  c.save()
  c.translate(u.x, y)
  c.fillStyle = '#081522'
  c.fillRect(-w / 2 - 0.045, -0.04, w + 0.09, b + 0.08)
  c.fillStyle = player ? '#60ff83' : u.team === 2 ? '#ffcd57' : u.team ? red : blue
  c.fillRect(-w / 2, 0, (w * u.hp) / u.maxHp, b)
  if (hero && u.shield > 0) {
    c.fillStyle = '#aef9ff'
    c.fillRect(-w / 2, -0.055, w * Math.min(u.shield / u.maxHp, 1), 0.075)
  }
  if (locked) {
    c.save()
    c.translate(w / 2 + 0.31, b / 2)
    c.strokeStyle = '#ffdb68'
    c.lineWidth = 0.047
    c.fillStyle = '#822323'
    c.beginPath()
    c.arc(0, 0, 0.205, 0, tau)
    c.fill()
    c.stroke()
    c.beginPath()
    for (let i = 0; i < 4; i++) {
      c.rotate(tau / 4)
      c.moveTo(0.096, 0)
      c.lineTo(0.28, 0)
    }
    c.stroke()
    c.restore()
  }
  if (hero || big) {
    c.fillStyle = '#10212d99'
    for (let i = 1; i < 10; i++) c.fillRect(-w / 2 + (w * i) / 10, 0, 0.018, b)
    c.font = large ? 'bold .41px sans-serif' : 'bold .29px sans-serif'
    c.lineWidth = 0.064
    c.strokeStyle = '#07141b'
    c.textAlign = 'center'
    const name =
      (isBoss(u) ? '✦ ' : '') + (u.protected ? '护盾 · ' : '') + u.name + (u.hidden ? ' · 隐匿' : '')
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
  private auto = new AutoQuality((navigator.hardwareConcurrency || 4) <= 4 ? 1 : 1.28)
  private nextMap = 0
  private mist = new Mist()
  private density(dt: number) {
    if (!this.cam.touch) return Math.min(1.65, devicePixelRatio) * (this.quality || 1)
    if (!this.quality) this.auto.sample(dt)
    return Math.min(1.5, devicePixelRatio) * (this.quality || this.auto.level)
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
    const detail = (this.quality || (cam.touch ? this.auto.level : 1)) >= 1
    this.fx.detail = detail
    terrain(c, cam, w.time, detail)
    arena(c, w, detail)
    this.mist.draw(c, w)
    // 建筑位置公开，迷雾内只保留暗色轮廓，不显示血量、锁定和受击反馈。
    const all = w.units.filter((u) => u.building || unitVisible(w, u))
    const near = all
      .filter(
        (u) =>
          Math.abs(u.x - cam.x) < (cam.touch ? 23 : 19) &&
          Math.abs(u.y - cam.y) < 18 &&
          (u.hp > 0 || u.animTime < 1.3 || u.kind === 'tower'),
      )
      .sort((a, b) => a.y - b.y)
    for (const u of near) {
      if (u.hp <= 0 || (u.building && !unitVisible(w, u))) continue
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
        if (u.kind === 'hero' && buffed(w, u.team)) {
          c.strokeStyle = '#ffe78a'
          c.lineWidth = 0.065
          ellipse(c, u.x, u.y * Y, u.r + 0.36)
          c.stroke()
        }
        c.lineWidth = u === p ? 0.055 : 0.036
        c.strokeStyle = u === p ? '#9affcf' : u.id === p.target ? '#ffdd83' : u.team ? red : blue
        ellipse(c, u.x, u.y * Y, u.r + 0.18)
        c.stroke()
      }
    }
    this.fx.draw(c, w, dt, false)
    aim(c, w, preview, invalid)
    const bars: { u: Unit; y: number }[] = []
    for (const u of near) {
      c.save()
      if (u.id === w.lockedTarget && u.hp > 0) reticle(c, u, w.time)
      c.translate(u.x, u.y * Y)
      let h = 2
      if (u.kind === 'tower' || u.kind === 'core') {
        h = u.kind === 'tower' ? 4.1 : 4.6
        const tile = (u.kind === 'tower' ? 0 : 3) + u.team
        if (u.hp > 0 && !unitVisible(w, u)) {
          c.globalAlpha = 0.45
          prop(c, tile, 0, 0.65, h)
          c.restore()
          continue
        }
        if (u.hp <= 0) ruins(c, tile, h, this.fx.collapseAge(u.id), detail)
        else {
          if (
            near.some(
              (v) => v.kind === 'hero' && v.hp > 0 && v.y < u.y && u.y - v.y < 5 && Math.abs(v.x - u.x) < 1.7,
            )
          )
            c.globalAlpha = 0.48
          prop(c, tile, 0, 0.65, h)
          structuralDamage(c, u, w.time, detail)
          const light = c.createRadialGradient(0, -2, 0, 0, -2, 1.9)
          light.addColorStop(0, u.team ? '#ff532076' : '#12aaff88')
          light.addColorStop(1, '#fff0')
          c.fillStyle = light
          c.globalCompositeOperation = 'lighter'
          c.globalAlpha *= u.hit > 0.08 ? 1 : 0.55 + 0.24 * Math.sin(w.time * 3)
          c.fillRect(-2, -4, 4, 4)
        }
        h -= 0.63
      } else h = isBoss(u) ? guardian(c, u, w.time) : drawActor(c, u, w.time)
      c.restore()
      if (u.hp > 0) bars.push({ u, y: u.y * Y - h - 0.19 })
    }
    this.fx.draw(c, w, dt, true)
    // 由下往上排布相邻英雄血条，避免团战重叠。
    const used: typeof bars = []
    const occupied: Bounds[] = []
    for (const b of bars.reverse()) {
      if (b.u.kind === 'hero' || isBoss(b.u)) {
        while (
          used.some((a) => {
            const left = a.u.x < b.u.x ? a.u : b.u
            return (
              Math.abs(a.u.x - b.u.x) < (left.id === w.lockedTarget ? 3.04 : 2.48) &&
              Math.abs(a.y - b.y) < (cam.touch ? 0.85 : 0.72)
            )
          })
        )
          b.y -= cam.touch ? 0.86 : 0.73
        used.push(b)
      }
      const locked = b.u.id === w.lockedTarget
      bar(c, b.u, locked, b.u === p, b.y, cam.touch)
      const hero = b.u.kind === 'hero'
      const big = b.u.kind === 'tower' || b.u.kind === 'core' || isBoss(b.u)
      occupied.push({
        x: b.u.x,
        y: b.y - (hero || big ? 0.12 : -0.04),
        w: (big ? 1.7 : hero ? 1.43 : 0.6) + (locked ? 0.32 : 0),
        h: hero || big ? 0.48 : 0.12,
      })
    }
    this.fx.labels(c, w, occupied)
    if (!cam.touch || w.time >= this.nextMap || w.winner !== null || !dt) {
      this.map(all, p, w)
      this.nextMap = w.time + 1 / 15
    }
  }
  map(units: Unit[], p: Unit, world: World) {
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
    this.mist.draw(c, world, true)
    objectiveMap(c, world)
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
