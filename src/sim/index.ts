import type { Action, AttackPriority, Difficulty, Kind, Role, Team, Vec } from './types'
import { selectTarget } from '../target'
import { Combat, canBuffer, inputWindow, canSee, inReach } from './combat'
import { Actor } from './unit'
import { BUSHES, FOUNTAINS } from './config'
import { angle, constrain, dist, point } from './navigation'
import { decide } from './ai'
import { initObjective, announceBoss } from './objective'
import { practice, spar } from './training'
import { type Lineup, defaultTeam, validTeam } from './lineup'
export * from './config'
export * from './types'
export { reduced } from './combat'

// 抹平逐帧相减产生的浮点尾差，避免冷却归零后还需再等一帧。
const remaining = (seconds: number, dt: number) => (seconds <= dt + 1e-9 ? 0 : seconds - dt)
export class World extends Combat {
  aim: Vec = { x: 50, y: 16 }
  freeSkills = false
  sparring = false
  lockedTarget = 0
  private queued?: { index: number; aim: Vec; until: number }
  private seq = 0
  private move: Vec = { x: 0, y: 0 }
  private attacking = false
  private priority?: AttackPriority
  private carry = 0
  private ticks = 0
  private nextWave = 2
  private nextGold = 1
  private spawn(kind: Kind, team: Team, x: number, y: number, role: Role = 0) {
    const u = new Actor(++this.seq, kind, team, role, x, y)
    this.units.push(u)
    if (u.kind === 'hero') this.heroes.push(u)
    if (u.building) this.buildings.push(u)
    return u
  }
  constructor(
    role: Role = 0,
    readonly slice = false,
    difficulty: Difficulty = 1,
    teamRoles: Lineup = defaultTeam(role),
    training = false,
  ) {
    super()
    this.difficulty = difficulty
    if (slice) {
      this.player = this.spawn('hero', 0, 53, 16, 0)
      this.spawn('hero', 1, 58, 16, 0)
      this.spawn('tower', 1, 64, 16)
      this.aim = { x: 58, y: 16 }
      return
    }
    if (training) {
      this.training = true
      this.player = this.spawn('hero', 0, 47, 16, role)
      this.spawn('hero', 1, 49, 16, 0)
      this.spawn('hero', 0, 46, 18.5, role === 2 ? 1 : 2)
      this.aim = { x: 49, y: 16 }
      practice(this, 'reset')
      return
    }
    if (!validTeam(role, teamRoles)) throw new RangeError('阵容必须含本人与两名不同的队友')
    for (const team of [0, 1] as const) {
      const x = (position: number) => (team === 0 ? position : 100 - position)
      for (const [slot, r] of teamRoles.entries()) {
        const unit = this.spawn('hero', team, x(3), 16 + (slot - 1) * 1.65, r)
        if (team === 0 && r === role) this.player = unit
      }
      this.spawn('tower', team, x(36), 16)
      this.spawn('tower', team, x(22), 16).protected = true
      this.spawn('core', team, x(8), 16).protected = true
      this.spawn('golem', 2, x(33), team === 0 ? 8 : 24)
      this.spawn('wolf', 2, x(42), team === 0 ? 23 : 9)
    }
    initObjective(this, this.spawn('golem', 2, 50, 7.6))
  }
  private wave() {
    for (const team of [0, 1] as const) {
      const breach = 3 - this.buildings.filter((t) => t.team !== team).length
      const strength = 1 + this.time / 350 + Math.max(0, this.time - 240) / 87 + breach * 0.45
      // 双方同一时刻增援，后期强化近战兵的承伤能力。
      for (const k of [0, 1, 2, 3]) {
        const x = k < 2 ? 11.8 : 10.5
        const u = this.spawn(
          k < 2 ? 'melee' : 'ranged',
          team,
          team === 0 ? x : 100 - x,
          16 + (k % 2 ? 1 : -1) * 1.05,
        )
        u.maxHp = u.hp = Math.round(u.hp * strength)
        u.atk = Math.round(u.atk * Math.sqrt(strength))
      }
    }
    this.nextWave += this.time < 270 ? 18 : 14
  }
  // 头像显示与锁定共用可见性半径。死亡、离开战场或进入草丛后不再追踪。
  lockable(v: Actor) {
    const p = this.player
    return p.alive && v.kind === 'hero' && canSee(p, v) && dist(p, v) <= 12
  }
  focusTarget() {
    if (!this.lockedTarget) return
    const v = this.heroes.find((h) => h.id === this.lockedTarget)
    if (v && this.lockable(v)) return v
    this.lockedTarget = 0
  }
  action(cmd: Action) {
    if (this.winner !== null) return
    if ((cmd.type === 'move' || cmd.type === 'aim') && (!Number.isFinite(cmd.x) || !Number.isFinite(cmd.y)))
      return
    const p = this.player
    switch (cmd.type) {
      case 'train':
        practice(this, cmd.command)
        break
      case 'aim':
        this.aim = { x: cmd.x, y: cmd.y }
        break
      case 'move':
        this.move = { x: cmd.x, y: cmd.y }
        if (cmd.x || cmd.y) p.recall = 0
        break
      case 'attack':
        this.attacking = cmd.down
        this.priority = cmd.down ? cmd.priority : undefined
        if (cmd.down && p.alive) {
          p.recall = 0
          this.control(p)
          const v = this.units.find((b) => b.id === p.target)
          if (v) this.attack(p, v)
        }
        break
      case 'lock':
        this.lockedTarget = cmd.id
        this.focusTarget()
        break
      case 'clearBuffer':
        this.queued = undefined
        break
      case 'cast':
        if (!Number.isInteger(cmd.index) || !canBuffer(p, cmd.index)) return
        // 最后一次有效释放覆盖前一次，快照保存松开时的世界落点，不跟随下一帧光标。
        this.queued = this.cast(p, cmd.index, this.aim)
          ? undefined
          : { index: cmd.index, aim: { ...this.aim }, until: this.time + inputWindow }
        break
      case 'recall':
        if (!p.alive || p.recall || p.dash) return
        this.action({ type: 'stop' })
        p.swing = undefined
        p.windup = 0
        p.recall = 4
        p.animate('recall')
        this.emit(p, 'recall', 1, 4)
        break
      case 'stop':
        this.queued = undefined
        this.attacking = false
        this.priority = undefined
        this.move = { x: 0, y: 0 }
        p.recall = 0
        break
      case 'sell':
        if (Number.isInteger(cmd.index) && p.sell(cmd.index)) this.emit(p, 'buy', 0, cmd.index)
        break
      case 'buy':
        if (Number.isInteger(cmd.index) && p.buy(cmd.index)) this.emit(p, 'buy', 0, cmd.index)
        break
    }
  }
  private control(u: Actor) {
    const { x, y } = this.move
    u.direction = x || y ? Math.atan2(y, x) : null
    if (!u.lock) u.angle = u.direction ?? angle(u, this.aim)
    // 普攻选敌和技能预瞄互相独立。仅显式要求辅助瞄准时替换光标选敌。
    const locked = this.focusTarget()
    if (locked && (!this.priority || this.priority === 'auto') && inReach(u, locked)) {
      u.target = locked.id
      return
    }
    if (this.priority) {
      u.target = selectTarget(u, this.units, this.priority)?.id ?? 0
      return
    }
    let best = Infinity
    u.target = 0
    for (const v of this.units) {
      if (!canSee(u, v) || !inReach(u, v)) continue
      const d = dist(v, this.aim) - v.r
      if (d >= best || (v.team === 2 && d > 2)) continue
      best = d
      u.target = v.id
    }
  }
  private walk(u: Actor, dt: number) {
    const dash = u.dash
    u.moving = u.direction !== null || !!dash
    if (!u.moving) return
    const step = dash ? Math.min(dash.left, dash.speed * dt) : u.speed * dt * (u.slow > 0 ? 0.55 : 1)
    let a = dash?.angle ?? u.direction!
    // 直行正好对准塔心会卡住。仅在接触附近改变切线方向，保留细微走位。
    if (u === this.player && !dash) {
      for (const b of this.buildings) {
        if (dist(u, b) > b.r + u.r + step + 0.03) continue
        const rel = angle(u, b) - a
        if (Math.cos(rel) > 0.65) {
          const side = Math.sin(rel)
          a += Math.abs(side) < 0.02 ? -1.1 : -Math.sign(side) * 1.1
        }
      }
    }
    if (!u.lock && u !== this.player) u.angle = a
    Object.assign(u, point(u, a, step))
    constrain(u, this.buildings)
    if (dash) {
      dash.left -= step
      if (dash.damage)
        for (const v of this.units)
          if (!v.building && v.team !== u.team && !dash.hit.has(v.id) && dist(u, v) < 1 + v.r) {
            this.damage(u, v, dash.damage)
            dash.hit.add(v.id)
          }
      if (dash.left <= 0) u.dash = undefined
    }
  }
  private update(u: Actor, dt: number) {
    u.animTime += dt
    if (u.kind === 'hero') {
      for (let i = 0; i < 3; i++)
        u.cd[i] = this.training && this.freeSkills && u === this.player ? 0 : remaining(u.cd[i]!, dt)
    }
    if (!u.alive) {
      if (u.respawn > 0 && (u.respawn = remaining(u.respawn, dt)) === 0) {
        u.hp = u.maxHp
        u.respawn = u.hit = u.slow = u.reveal = 0
        u.state = 'advance'
        u.contributors.clear()
        u.animate('idle')
        Object.assign(u, u.home)
        this.emit(u, 'spawn', 1)
        announceBoss(this, u)
      }
      return
    }
    u.hit = remaining(u.hit, dt)
    u.slow = remaining(u.slow, dt)
    u.lock = remaining(u.lock, dt)
    u.attackCd = remaining(u.attackCd, dt)
    u.reveal = remaining(u.reveal, dt)
    if (u.kind === 'hero') {
      if (dist(u, FOUNTAINS[u.team]!) <= 3.8) u.hp = Math.min(u.maxHp, u.hp + dt * u.maxHp * 0.22)
      if (u.recall > 0) {
        u.moving = false
        if ((u.recall = remaining(u.recall, dt)) === 0) {
          u.recall = 0
          Object.assign(u, u.home)
          u.animate('idle')
          this.emit(u, 'spawn', 1)
        }
        return
      }
    } else if (u.team === 2 && (u.state === 'guard' || u.state === 'reset')) {
      u.hp = Math.min(u.maxHp, u.hp + dt * u.maxHp * 0.19)
    }
    if (u.windup > 0 && (u.windup -= dt) <= 0) {
      u.windup = 0
      this.strike(u)
    }
    if (u === this.player) {
      const cmd = this.queued
      if (cmd && (this.time > cmd.until + 1e-9 || this.cast(u, cmd.index, cmd.aim))) this.queued = undefined
      // 普攻伤害已发出时允许接跑动动画，实际攻击间隔仍由 attackCd 控制。
      if (u.anim === 'attack' && !u.windup && (this.move.x || this.move.y)) u.lock = 0
      this.control(u)
    } else if ((u.think -= dt) <= 0) {
      if (this.training) spar(this, u)
      else decide(this, u, this.slice)
    }
    if (!u.building) this.walk(u, dt)
    if (u.target && (u !== this.player || this.attacking)) {
      const v = this.units.find((b) => b.id === u.target)
      if (v) this.attack(u, v)
    }
    if (!u.lock) u.animate(u.moving ? 'run' : 'idle', 0, false)
  }
  private separate() {
    // 软碰撞允许闪避穿过人群。先沿质心连线分离，再处理硬障碍。
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i]!
      if (u.building || !u.alive || u.dash) continue
      for (let j = i + 1; j < this.units.length; j++) {
        const v = this.units[j]!
        const gap = u.r + v.r + 0.08
        if (Math.abs(u.x - v.x) >= gap || Math.abs(u.y - v.y) >= gap || v.building || !v.alive || v.dash)
          continue
        const d = dist(u, v)
        if (d >= gap) continue
        const a = angle(u, v),
          force = (gap - d) * 0.16
        const dx = Math.cos(a) * force,
          dy = Math.sin(a) * force
        u.x -= dx
        u.y -= dy
        v.x += dx
        v.y += dy
        constrain(v, this.buildings)
      }
      constrain(u, this.buildings)
    }
  }
  step(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return
    this.carry += dt
    const tick = 1 / 60
    while (this.carry >= tick - 1e-10 && this.winner === null) {
      this.carry -= tick
      this.time = ++this.ticks / 60
      if (!this.slice && !this.training) {
        if (this.time >= this.nextWave) this.wave()
        if (this.time >= this.nextGold) {
          for (const h of this.heroes) if (h.reward(5, 4)) this.emit(h, 'level', 1, h.level)
          this.nextGold++
        }
      }
      for (const u of this.units) {
        if (this.winner !== null) return
        this.update(u, tick)
        if (u.kind === 'hero')
          u.hidden =
            u.alive &&
            !u.reveal &&
            BUSHES.some((b) => dist(u, b) <= b.r) &&
            !this.units.some((v) => v.team !== u.team && v.alive && dist(u, v) < 2.4)
      }
      this.separate()
      this.advanceEffects(tick)
      if (this.training) {
        for (const h of this.heroes) if (!h.alive) h.respawn = Math.min(h.respawn, 1.5)
      }
      if (!this.player.alive) this.queued = undefined
      if (this.lockedTarget) this.focusTarget()
      this.units = this.units.filter((u) => !u.soldier || u.alive || u.animTime < 1.25)
    }
  }
}
