import type { GameEvent, Projectile, Vec, Zone } from './types'
import { Actor } from './unit'
import { HEROES } from './config'
import { angle, dist, point, segmentDistance } from './navigation'

interface Shot extends Projectile {
  owner: Actor
  target?: Actor
  speed: number
  left: number
  damage: number
  hit: Set<number>
}
interface Field extends Zone {
  owner: Actor
  damage: number
  next: number
}
export const reduced = (n: number, def: number) => Math.max(1, Math.round((n * 100) / (100 + def)))
export const inReach = (u: Actor, v: Actor) => dist(u, v) <= u.range + v.r
export const canSee = (u: Actor, v: Actor) => v.alive && u.team !== v.team && !v.hidden && !v.protected
export const canCast = (u: Actor, index: number) =>
  u.alive &&
  !!HEROES[u.role].skills[index] &&
  u.cd[index] === 0 &&
  !u.dash &&
  !(u.anim.startsWith('skill') && u.lock > 0.19)

export class Combat {
  units: Actor[] = []
  buildings: Actor[] = []
  heroes: Actor[] = []
  player!: Actor
  time = 0
  winner: 0 | 1 | null = null
  score: [number, number] = [0, 0]
  events: GameEvent[] = []
  projectiles: Shot[] = []
  zones: Field[] = []
  emit(u: Actor, type: string, r = 0, value = 0, text = '', p: Vec = u, a = u.angle) {
    this.events.push({ type, team: u.team, id: u.id, x: p.x, y: p.y, angle: a, r, value, text })
  }
  reward(u: Actor, gold: number, xp: number) {
    if (u.reward(gold, xp)) this.emit(u, 'level', 1, u.level)
    if (u === this.player && gold > 0) this.emit(u, 'gold', 0, gold)
  }
  damage(u: Actor, v: Actor, n: number) {
    if (this.winner !== null || u.team === v.team || !v.alive || v.protected) return
    // 建筑附近没有攻方兵线时启用护盾。兵线一旦到位即可突破。
    if (v.building) {
      if (!this.units.some((b) => b.alive && b.team === u.team && b.soldier && dist(b, v) < 8.5)) n *= 0.22
      // 前五分钟水晶保有强化护盾，给落后方留出复活和守家的窗口。
      if (v.kind === 'core' && this.time < 300) n *= 0.32
      if (u.soldier && this.time > 300) n *= 1 + Math.min(4, (this.time - 300) / 31)
    }
    const amount = Math.min(v.hp, reduced(n, v.def))
    v.hp -= amount
    v.hit = 0.16
    v.reveal = 2
    v.hidden = false
    v.recall = 0
    v.think = 0
    if (!v.lock && !v.building) v.animate('hit', 0.14)
    if (u.kind === 'hero') {
      v.contributors.set(u, this.time)
      u.damage += amount
    }
    this.emit(v, 'damage', 0, amount)
    if (v === this.player) this.emit(v, 'hurt')
    if (!v.alive) this.die(u, v)
  }
  die(u: Actor, v: Actor) {
    v.animate('death')
    v.moving = false
    v.dash = undefined
    v.swing = undefined
    v.windup = v.target = v.recall = 0
    v.direction = null
    v.state = 'dead'
    v.deaths++
    let killer = u
    const assists = Array.from(v.contributors)
      .filter(([, t]) => this.time - t < 8)
      .sort((a, b) => b[1] - a[1])
      .map(([hero]) => hero)
    if (v.kind === 'hero') {
      v.respawn = Math.min(22, 7 + v.level + Math.floor(this.time / 100))
      // 防御塔或小兵补刀归最近参战英雄。野怪单杀不增加阵营击杀。
      if (u.kind !== 'hero' && assists.length) killer = assists[0]!
      if (killer.team !== 2) this.score[killer.team]++
      if (killer.kind === 'hero') killer.kills++
      this.emit(killer, 'kill', 1, v.id, killer.name + '  击败  ' + v.name, v)
      this.emit(v, 'death', 1)
      for (const h of assists)
        if (h !== killer) {
          h.assists++
          this.reward(h, 80, 100)
        }
      if (killer.kind === 'hero') this.reward(killer, 185, 190)
    } else if (v.building) {
      this.buildings = this.buildings.filter((b) => b !== v)
      if (v.kind === 'core') this.winner = v.team === 0 ? 1 : 0
      else {
        const next = this.buildings.find((b) => b.team === v.team && b.protected)
        if (next) next.protected = false
      }
      this.emit(
        v,
        v.kind === 'core' ? 'crystal' : 'collapse',
        3,
        0,
        (v.team === 0 ? '蓝方' : '红方') + v.name + '已摧毁',
      )
      for (const h of this.heroes) if (h.team !== v.team) this.reward(h, 135, 160)
    } else if (v.team === 2) {
      v.respawn = v.kind === 'wolf' ? 30 : 45
      if (u.kind === 'hero') this.reward(u, v.kind === 'wolf' ? 135 : 215, v.kind === 'wolf' ? 155 : 240)
      this.emit(v, 'death', 0.6)
    } else {
      for (const h of this.heroes)
        if (h.team !== v.team && h.alive && dist(h, v) < 12)
          this.reward(h, h === u ? 44 : 21, h === u ? 55 : 40)
    }
    v.contributors.clear()
  }
  // 锁定普攻在前摇结束后重新检查目标，已飞出的投射物独立结算。
  attack(u: Actor, v: Actor) {
    if (
      !u.alive ||
      u.attackCd > 0 ||
      u.windup ||
      u.dash ||
      u.recall ||
      (u.anim.startsWith('skill') && u.lock > 0) ||
      !canSee(u, v) ||
      !inReach(u, v)
    )
      return false
    u.angle = angle(u, v)
    u.hidden = false
    u.reveal = 2
    u.attackCd = 1 / u.rate
    u.windup = Math.min(0.145, u.attackCd * 0.27)
    u.swing = v
    u.animate('attack', Math.min(0.4, u.attackCd * 0.86))
    const fx = u.building ? 'tower' : u.kind === 'ranged' ? 'bow' : ['sword', 'bolt', 'bow'][u.role]!
    this.emit(u, fx, u.range, v.id)
    return true
  }
  strike(u: Actor) {
    const v = u.swing
    u.swing = undefined
    if (!u.alive || !v || !canSee(u, v) || dist(u, v) > u.range + v.r + 1) return
    if (u.range > 3)
      this.shoot(u, u.building ? 'tower' : u.role === 1 ? 'bolt' : 'bow', u.range + 6, u.atk, v)
    else {
      this.damage(u, v, u.atk)
      this.emit(u, 'hit', 0.65, 0, '', v)
    }
  }
  shoot(u: Actor, type: string, range: number, damage: number, target?: Actor) {
    this.projectiles.push({
      owner: u,
      team: u.team,
      x: u.x,
      y: u.y,
      angle: u.angle,
      type,
      target,
      speed: type === 'tower' ? 14 : type === 'pierce' ? 22 : 17,
      r: target?.r ?? 0.36,
      left: range,
      damage,
      hit: new Set(),
    })
  }
  cast(u: Actor, index: number, aim: Vec) {
    if (!canCast(u, index)) return false
    const sk = HEROES[u.role]!.skills[index]
    const a = angle(u, aim)
    u.cd[index] = sk.cd
    u.recall = u.windup = 0
    u.swing = undefined
    u.hidden = false
    u.reveal = 2
    u.angle = a
    u.animate((['skill1', 'skill2', 'skill3'] as const)[index]!, index === 2 ? 0.64 : 0.44)
    const scale = (n: number) => n * (1 + 0.069 * (u.level - 1)) * u.power
    if (sk.type === 'cone') {
      this.emit(u, sk.fx, sk.range, sk.r)
      for (const v of this.units)
        if (!v.building && dist(u, v) <= sk.range + v.r && Math.cos(angle(u, v) - a) >= Math.cos(sk.r))
          this.damage(u, v, scale(220))
    } else if (sk.type === 'dash') {
      this.emit(u, sk.fx, sk.range)
      u.dash = { left: sk.range, speed: 22, angle: a, hit: new Set(), damage: u.role === 0 ? scale(140) : 0 }
    } else if (sk.type === 'line') {
      this.emit(u, sk.fx, sk.range)
      this.shoot(u, sk.fx, sk.range, scale(u.role === 1 ? 270 : 230))
    } else if (sk.type === 'circle') {
      const center = point(u, a, Math.min(sk.range, dist(u, aim)))
      const burst = sk.fx === 'star'
      const duration = burst ? 0.8 : 3
      this.emit(u, burst ? 'warn' : sk.fx, sk.r, duration, '', center)
      this.zones.push({
        type: sk.fx,
        owner: u,
        ...center,
        r: sk.r,
        team: u.team,
        damage: scale(burst ? 535 : sk.fx === 'ice' ? 41 : 95),
        next: burst ? duration : 0.05,
        left: duration,
        duration,
      })
    } else if (sk.type === 'self') {
      this.emit(u, 'warn', sk.r, 0.45)
      this.zones.push({
        type: sk.fx,
        owner: u,
        x: u.x,
        y: u.y,
        r: sk.r,
        team: u.team,
        damage: scale(475),
        next: 0.45,
        left: 0.45,
        duration: 0.45,
      })
    }
    return true
  }
  advanceEffects(dt: number) {
    this.projectiles = this.projectiles.filter((s) => {
      if (s.target) {
        if (!s.target.alive) return false
        s.angle = angle(s, s.target)
      }
      const end = point(s, s.angle, Math.min(s.left, s.speed * dt))
      for (const v of s.target ? [s.target] : this.units) {
        if (!v.alive || v.team === s.team || s.hit.has(v.id) || (!s.target && v.building)) continue
        if (segmentDistance(v, s, end) > v.r + (s.target ? 0.1 : s.r)) continue
        this.damage(s.owner, v, s.damage)
        this.emit(
          s.owner,
          s.type === 'bow' || s.type === 'pierce' ? 'arrowHit' : 'hit',
          0.64,
          0,
          '',
          v,
          s.angle,
        )
        if (s.type !== 'pierce') return false
        s.hit.add(v.id)
      }
      Object.assign(s, end)
      return (s.left -= dt * s.speed) > 0
    })
    this.zones = this.zones.filter((z) => {
      z.left -= dt
      z.next -= dt
      if (z.next <= 1e-9) {
        if (z.type === 'star' || z.type === 'fire') this.emit(z.owner, z.type, z.r, 0, '', z)
        for (const v of this.units) {
          if (v.team === z.team || !v.alive || v.building || dist(z, v) > z.r + v.r) continue
          this.damage(z.owner, v, z.damage)
          if (z.type === 'ice') v.slow = 0.65
        }
        z.next += 0.5
      }
      return z.left > 1e-9
    })
  }
}
