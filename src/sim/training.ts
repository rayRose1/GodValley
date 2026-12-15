import type { World } from './index'
import type { Action } from './types'
import type { Actor } from './unit'

export type Exercise = Extract<Action, { type: 'train' }>['command']

// 练习命令只由训练世界处理。复位保留测试用的等级和装备，清空上一轮飞行物、延迟伤害和施法动作。
export function practice(w: World, command: Exercise) {
  const p = w.player
  if (!w.training) return
  if (command === 'level') {
    if (p.level < 12) w.reward(p, 0, 20000)
    return
  }
  if (command === 'gold') {
    w.reward(p, 5000, 0)
    return
  }
  if (command === 'free') w.freeSkills = !w.freeSkills
  if (command === 'rival') w.sparring = !w.sparring
  if (command === 'reset' || command === 'rival') {
    w.action({ type: 'stop' })
    w.clearPracticeHistory()
    w.aim = { x: 49, y: 16 }
    w.lockedTarget = 0
    w.projectiles.length = w.zones.length = w.events.length = 0
    w.score = [0, 0]
    w.deathRecap = ''
    for (const h of w.heroes) {
      Object.assign(h, h.home)
      h.angle = h.team === 0 ? 0 : Math.PI
      h.kills = h.deaths = h.assists = h.damage = 0
      h.hit = h.shield = h.echoUntil = h.shieldUntil = h.reveal = h.slow = 0
      h.lock = h.windup = h.target = h.think = h.recall = 0
      h.dash = h.swing = undefined
      h.moving = h.hidden = false
      h.direction = null
      h.contributors.clear()
      h.animate('idle')
      h.state = 'practice'
      h.name = h.team === 1 ? (w.sparring ? '陪练 · 苍炎' : '演武木桩') : h.name
    }
  }
  if (command !== 'free') {
    for (const h of w.heroes) {
      h.hp = h.maxHp * (h.team === 0 && h !== p ? 0.45 : 1)
      h.attackCd = h.respawn = 0
      h.cd.fill(0)
      if (h.anim === 'death') h.animate('idle')
    }
  } else if (w.freeSkills) p.cd.fill(0)
}

export function spar(w: World, u: Actor) {
  if (u.team === 0 || !w.sparring) return
  const p = w.player
  u.target = 0
  u.direction = null
  u.think = 0.15
  if (!p.alive || p.hidden) return
  const d = Math.hypot(u.x - p.x, u.y - p.y)
  if (d > u.range + p.r - 0.1) u.direction = Math.atan2(p.y - u.y, p.x - u.x)
  u.target = p.id
  if (d < 3.5 && !u.cd[0]) w.cast(u, 0, p)
}
