import type { Difficulty, GameEvent, Projectile, Vec, Zone } from './types'
import { isBoss, claimBoss, buffed } from './objective'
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
  healing?: number
}
const areas: Record<
  string,
  { duration: number; damage: number; burst?: boolean; delay?: number; healing?: number }
> = {
  fire: { duration: 0.45, damage: 475, burst: true },
  star: { duration: 0.8, damage: 535, burst: true },
  ice: { duration: 3, damage: 41 },
  rain: { duration: 3, damage: 95 },
  clones: { duration: 1.5, damage: 170, delay: 0.25 },
  seal: { duration: 0.65, damage: 335, burst: true },
  bloom: { duration: 3, damage: 49, healing: 36 },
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

// 只接收已过冷却、即将在收招或位移结束后可用的技能，避免按冷却图标意外施放。
export const inputWindow = 0.2
export function canBuffer(u: Actor, index: number) {
  if (!u.alive || u.cd[index] !== 0 || !HEROES[u.role].skills[index]) return false
  const recovery = u.anim.startsWith('skill') ? u.lock - 0.19 : 0
  const travel = u.dash ? u.dash.left / u.dash.speed : 0
  return Math.max(recovery, travel) <= inputWindow + 1e-9
}

export class Combat {
  training = false
  boss?: Actor
  blessingUntil = [0, 0, 0]
  difficulty: Difficulty = 1
  units: Actor[] = []
  buildings: Actor[] = []
  heroes: Actor[] = []
  player!: Actor
  private recent: { at: number; name: string; damage: number }[] = []
  clearPracticeHistory() {
    if (this.training) {
      this.chains.clear()
      this.recent.length = 0
    }
  }
  private chains = new Map<Actor, { at: number; count: number }>()
  deathRecap = ''
  underFire() {
    return (
      this.player.alive &&
      this.buildings.some(
        (b) => b.team !== this.player.team && b.target === this.player.id && inReach(b, this.player),
      )
    )
  }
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
  private heal(u: Actor, v: Actor, n: number) {
    if (this.winner !== null || u.team !== v.team || !v.alive || v.kind !== 'hero' || v.hp >= v.maxHp) return
    const amount = Math.min(v.maxHp - v.hp, Math.round(n * (v.hp < v.maxHp / 2 ? 1.3 : 1)))
    v.hp += amount
    this.emit(v, 'heal', 0, amount)
  }
  damage(u: Actor, v: Actor, n: number) {
    if (this.winner !== null || u.team === v.team || !v.alive || v.protected) return
    if (u.kind === 'hero' && buffed(this, u.team)) n *= 1.12
    if (v.kind === 'hero') {
      if (v.role === 0 && v.hp < v.maxHp * 0.3) n *= 0.9
      if (v.role === 4 && this.heroes.some((h) => h !== v && h.alive && h.team === v.team && dist(h, v) <= 5))
        n *= 0.88
    }
    // 建筑附近没有攻方兵线时启用护盾。兵线一旦到位即可突破。
    if (v.building) {
      if (!this.units.some((b) => b.alive && b.team === u.team && b.soldier && dist(b, v) < 8.5)) n *= 0.22
      // 前五分钟水晶保有强化护盾，给落后方留出复活和守家的窗口。
      if (v.kind === 'core' && this.time < 300) n *= 0.32
      if (u.soldier && this.time > 300) n *= 1 + Math.min(4, (this.time - 300) / 31)
    }
    // 护盾按减伤后的数值吸收，只有溢出部分记为生命伤害。命中仍打断回城和隐身。
    const hit = reduced(n, v.def)
    const blocked = v.shieldUntil > this.time ? Math.min(hit, v.shield) : 0
    v.shield -= blocked
    const amount = Math.min(v.hp, hit - blocked)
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
    if (amount) this.emit(v, 'damage', 0, amount)
    if (v === this.player) {
      this.emit(v, 'hurt')
      this.recent = this.recent.filter((event) => this.time - event.at <= 8)
      this.recent.push({ at: this.time, name: u.name, damage: amount })
      if (!v.alive) {
        const totals = new Map<string, number>()
        for (const hit of this.recent) totals.set(hit.name, (totals.get(hit.name) || 0) + hit.damage)
        const [name, maximum] = [...totals].sort((a, b) => b[1] - a[1])[0]
        this.deathRecap = '近 8 秒承伤最多来自' + name + ' · ' + Math.round(maximum)
        this.recent.length = 0
      }
    }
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
    v.shield = v.shieldUntil = v.echoUntil = 0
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
      this.chains.delete(v)
      let call = killer.name + '  击败  ' + v.name
      if (killer.kind === 'hero') {
        killer.kills++
        const last = this.chains.get(killer)
        const count = last && this.time - last.at <= 8 ? last.count + 1 : 1
        this.chains.set(killer, { at: this.time, count })
        if (count >= 2) call = killer.name + (count === 2 ? ' · 双杀' : ' · 三杀')
      }
      const side = killer.team === 0 ? '我方' : killer.team === 1 ? '敌方' : ''
      const wipe = this.heroes.filter((h) => h.team === v.team && !h.alive).length === 3
      if (wipe) call += v.team === 0 ? '　我方团灭' : '　敌方团灭'
      this.emit(killer, 'kill', 1, v.id, side + call, v)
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
      if (isBoss(v)) {
        claimBoss(this, u, v)
        v.contributors.clear()
        return
      }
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
    const fx = u.building
      ? 'tower'
      : u.kind === 'ranged'
        ? 'bow'
        : ['sword', 'bolt', 'bow', 'sword', 'sword', 'bolt'][u.role]!
    this.emit(u, fx, u.range, v.id)
    return true
  }
  strike(u: Actor) {
    const v = u.swing
    u.swing = undefined
    if (!u.alive || !v || !canSee(u, v) || dist(u, v) > u.range + v.r + 1) return
    if (u.range > 3)
      this.shoot(
        u,
        u.building ? 'tower' : u.role === 1 || u.role === 5 ? 'bolt' : 'bow',
        u.range + 6,
        u.atk,
        v,
      )
    else {
      const echo = u.role === 3 && u.echoUntil > this.time && !v.building
      this.damage(u, v, u.atk)
      this.emit(u, 'hit', 0.65, 0, '', v)
      if (echo) {
        u.echoUntil = 0
        this.emit(u, 'echo', 1.3, 0, '', v)
        if (v.alive) this.damage(u, v, u.atk * 0.75)
      }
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
    if (u.role === 3) u.echoUntil = this.time + 3
    if (sk.type === 'cone') {
      this.emit(u, sk.fx, sk.range, sk.r)
      const damage = scale(sk.fx === 'sweep' ? 215 : sk.fx === 'bash' ? 155 : 220)
      for (const v of this.units) {
        if (
          v.team === u.team ||
          !v.alive ||
          v.building ||
          dist(u, v) > sk.range + v.r ||
          Math.cos(angle(u, v) - a) < Math.cos(sk.r)
        )
          continue
        this.damage(u, v, damage)
        if (sk.fx === 'bash') v.slow = Math.max(v.slow, 1.2)
      }
    } else if (sk.type === 'dash') {
      this.emit(u, sk.fx, sk.range)
      u.dash = {
        left: sk.range,
        speed: 22,
        angle: a,
        hit: new Set(),
        damage: scale(sk.fx === 'cloud' ? 115 : sk.fx === 'dash' ? 140 : 0),
      }
    } else if (sk.type === 'line') {
      this.emit(u, sk.fx, sk.range)
      this.shoot(u, sk.fx, sk.range, scale(sk.fx === 'missile' ? 270 : sk.fx === 'petal' ? 190 : 230))
    } else if (sk.fx === 'guard') {
      u.shield = Math.round(scale(240) + 0.07 * u.maxHp)
      u.shieldUntil = this.time + 3
      this.emit(u, sk.fx, sk.r, 3)
    } else if (sk.fx === 'tide') {
      this.emit(u, sk.fx, sk.r)
      for (const v of this.heroes) if (dist(u, v) <= sk.r + v.r) this.heal(u, v, scale(150))
    } else {
      // 范围技只在施放时固定落点与强度；结算每一段时按当前坐标判断是否仍在圈内。
      const center = sk.type === 'self' ? { x: u.x, y: u.y } : point(u, a, Math.min(sk.range, dist(u, aim)))
      const spec = areas[sk.fx]
      const { duration, damage } = spec
      this.emit(u, spec.burst ? 'warn' : sk.fx, sk.r, duration, '', center)
      this.zones.push({
        type: sk.fx,
        owner: u,
        ...center,
        r: sk.r,
        team: u.team,
        damage: scale(damage),
        healing: spec.healing && scale(spec.healing),
        next: spec.burst ? duration : (spec.delay ?? 0.05),
        left: duration,
        duration,
      })
    }
    return true
  }
  advanceEffects(dt: number) {
    for (const h of this.heroes) if (h.shieldUntil <= this.time) h.shield = 0
    this.projectiles = this.projectiles.filter((s) => {
      if (s.target) {
        if (!s.target.alive) return false
        s.angle = angle(s, s.target)
      }
      const end = point(s, s.angle, Math.min(s.left, s.speed * dt))
      for (const v of s.target ? [s.target] : this.units) {
        if (!v.alive || v.team === s.team || s.hit.has(v.id) || (!s.target && v.building)) continue
        if (segmentDistance(v, s, end) > v.r + (s.target ? 0.1 : s.r)) continue
        const finish = s.owner.role === 2 && s.type === 'bow' && v.kind === 'hero' && v.hp < v.maxHp / 2
        this.damage(s.owner, v, s.damage * (finish ? 1.12 : 1))
        if (s.type === 'petal') v.slow = Math.max(v.slow, 1)
        if (s.type === 'missile' && v.slow > 0) s.owner.cd[0] = Math.max(0, s.owner.cd[0] - 1)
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
        const spec = areas[z.type]
        if (spec.burst) this.emit(z.owner, z.type, z.r, 0, '', z)
        if (z.type === 'clones')
          this.emit(z.owner, 'cloneHit', z.r, 1 + Math.floor((z.duration - z.left) * 2), '', z)
        for (const v of this.units) {
          if (!v.alive || v.building || dist(z, v) > z.r + v.r) continue
          if (v.team === z.team) {
            if (z.healing) this.heal(z.owner, v, z.healing)
            continue
          }
          this.damage(z.owner, v, z.damage)
          if (z.type === 'ice') v.slow = Math.max(v.slow, 0.65)
          if (z.type === 'seal') v.slow = Math.max(v.slow, 2)
        }
        z.next += spec.burst ? z.duration : 0.5
      }
      return z.left > 1e-9
    })
  }
}
