import type { World, Unit } from './sim'
import { sightRadius } from './sim/vision'
import { buffed } from './sim/objective'
import { Y } from './camera'
import { drawActor, type Pen } from './sprites'

const tau = Math.PI * 2

/** 两个画布使用同一张低分辨率视野蒙版，每秒更新 15 次。实际显示单位仍按每帧的脚点判断。 */
export class Mist {
  private layer?: Pen
  private last = -Infinity
  draw(c: Pen, w: World, map = false) {
    if (w.slice || w.training) return
    if (!this.layer) {
      const surface = document.createElement('canvas')
      surface.width = 400
      surface.height = 128
      this.layer = surface.getContext('2d')!
    }
    const m = this.layer
    if (w.time < this.last || w.time - this.last >= 1 / 15) {
      this.last = w.time
      m.setTransform(4, 0, 0, 4, 0, 0)
      m.globalCompositeOperation = 'source-over'
      m.clearRect(0, 0, 100, 32)
      const base = m.createLinearGradient(0, 0, 0, 32)
      base.addColorStop(0, '#101b3bbc')
      base.addColorStop(0.5, '#08163097')
      base.addColorStop(1, '#0a223bbf')
      m.fillStyle = base
      m.fillRect(0, 0, 100, 32)
      m.globalCompositeOperation = 'destination-out'
      for (const u of w.units) {
        if (u.team !== w.player.team || !u.alive) continue
        const r = sightRadius(u)
        const light = m.createRadialGradient(u.x, u.y, r - 2, u.x, u.y, r + 0.8)
        light.addColorStop(0, '#fff')
        light.addColorStop(0.68, '#ffffffa0')
        light.addColorStop(1, '#fff0')
        m.fillStyle = light
        m.fillRect(u.x - r - 1, u.y - r - 1, 2 * r + 2, 2 * r + 2)
      }
    }
    c.drawImage(m.canvas, 0, 0, 100, 32 * (map ? 1 : Y))
  }
}

// 金色裂隙是野区营地的固定地形。首领脱离视野时不显示它的位置、剩余生命或追击目标。
export function arena(c: Pen, w: World, detail: boolean) {
  const boss = w.boss
  if (!boss || w.training || w.slice) return
  c.save()
  c.translate(boss.home.x, boss.home.y * Y)
  c.scale(1, Y)
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, 4)
  glow.addColorStop(0, boss.alive ? '#993893b0' : '#18405b9a')
  glow.addColorStop(0.56, '#18325b81')
  glow.addColorStop(1, '#163d7100')
  c.fillStyle = glow
  c.fillRect(-4, -4, 8, 8)
  c.strokeStyle = boss.alive ? '#ffe8a7c9' : '#a7d4eb8c'
  c.lineWidth = 0.05
  c.beginPath()
  c.arc(0, 0, 2.52, 0, tau)
  c.stroke()
  c.rotate(w.time * 0.14)
  for (let i = 0; i < 8; i++) {
    c.rotate(tau / 8)
    c.beginPath()
    c.arc(0, 0, 2.74, 0.09, 0.69)
    c.moveTo(2.57, 0)
    c.lineTo(2.79, -0.15)
    c.lineTo(3.12, 0)
    c.lineTo(2.79, 0.15)
    c.closePath()
    c.stroke()
    if (detail && boss.alive) {
      c.fillStyle = '#fbe5b3'
      c.fillRect(2.74, -0.06, 0.12, 0.12)
    }
  }
  c.restore()
}

export function guardian(c: Pen, u: Unit, t: number) {
  c.save()
  c.scale(1.43, 1.43)
  c.filter = 'hue-rotate(-76deg) saturate(1.45)'
  const height = drawActor(c, u, t) * 1.43
  c.restore()
  if (u.hp > 0) {
    c.save()
    c.lineWidth = 0.055
    c.strokeStyle = '#ffe890'
    for (let i = 0; i < 3; i++) {
      const a = t * 1.65 + (i * tau) / 3
      c.save()
      c.translate(1.67 * Math.cos(a), -1.5 + 0.52 * Math.sin(a * 2))
      c.scale(0.63, 1)
      c.rotate(Math.PI / 4)
      c.fillStyle = '#c470f7'
      c.fillRect(-0.17, -0.17, 0.34, 0.34)
      c.strokeRect(-0.17, -0.17, 0.34, 0.34)
      c.restore()
    }
    c.restore()
  }
  return height
}

export function objectiveMap(c: Pen, w: World) {
  const boss = w.boss
  if (!boss || w.training || w.slice) return
  c.save()
  c.translate(boss.home.x, boss.home.y)
  c.fillStyle = '#25174d'
  c.strokeStyle = boss.alive ? '#ffdf78' : '#aeb7ce'
  c.lineWidth = 0.56
  c.beginPath()
  c.moveTo(-3, -2.5)
  c.lineTo(-1.4, -0.7)
  c.lineTo(0, -3.5)
  c.lineTo(1.4, -0.7)
  c.lineTo(3, -2.5)
  c.lineTo(2, 1.7)
  c.lineTo(-2, 1.7)
  c.closePath()
  c.fill()
  c.stroke()
  c.font = 'bold 6px Arial'
  c.textAlign = 'center'
  c.strokeStyle = '#060d1d'
  c.lineWidth = 1.8
  if (!boss.alive) {
    const text = String(Math.ceil(boss.respawn))
    c.fillStyle = '#e6ecff'
    c.strokeText(text, 8, 0.8)
    c.fillText(text, 8, 0.8)
  }
  for (const team of [0, 1] as const) {
    if (!buffed(w, team)) continue
    const text = '✦ ' + Math.ceil(w.blessingUntil[team] - w.time)
    c.fillStyle = team === 0 ? '#9fe7ff' : '#ff9685'
    c.strokeText(text, 0, 21)
    c.fillText(text, 0, 21)
  }
  c.restore()
}
