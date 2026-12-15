import type { Combat } from './combat'
import type { Actor } from './unit'
import type { Team, Unit } from './types'
import { direct, dist } from './navigation'
import { lit } from './vision'

export const isBoss = (u: Unit) => u.kind === 'golem' && u.home.x === 50
export const buffed = (w: Combat, team: Team) => team !== 2 && w.blessingUntil[team] > w.time

export function initObjective(w: Combat, u: Actor) {
  w.boss = u
  Object.assign(u, {
    name: '玄曜',
    maxHp: 2750,
    hp: 0,
    atk: 134,
    def: 40,
    speed: 2.55,
    range: 2.65,
    rate: 0.88,
    r: 1.08,
    state: 'dead',
    anim: 'death',
    animTime: 2,
    respawn: 70,
  })
}

export function announceBoss(w: Combat, u: Actor) {
  if (w.boss !== u) return
  u.think = 0
  u.attackCd = 0
  u.maxHp = u.hp = 2750 + Math.min(4, u.deaths) * 450
  w.emit(u, 'bossReady', 0, 0, '上方野区 · 玄曜苏醒')
}

export function claimBoss(w: Combat, killer: Actor, u: Actor) {
  u.respawn = 90
  w.emit(u, 'death', 1.4)
  if (killer.team === 2) return
  // 阵营增益按模拟时钟计算，阵亡或换装不丢失，也不会重复叠加。
  w.blessingUntil[killer.team] = w.time + 45
  for (const ally of w.heroes) if (ally.team === killer.team) w.reward(ally, 100, 110)
  w.emit(
    u,
    'bossClaim',
    0,
    killer.team,
    (killer.team === 0 ? '我方' : '敌方') + '夺得玄曜 · 英雄伤害 +12% 持续 45 秒',
  )
}

// 对线期只派一名英雄协助争夺。被压塔、侧面遇敌或进入决胜期时，优先保线。
export function contestBoss(w: Combat, u: Actor, base: Actor, enemy?: Actor) {
  const boss = w.boss
  if (!boss?.alive || w.time >= 300 || u.hp < u.maxHp * 0.58 || u.team === 2) return false
  if (enemy?.kind === 'hero' && dist(u, enemy) < 6) return false
  if (!lit(w, boss, u.team) || dist(u, boss) > 11.5 || boss.state === 'reset') return false
  if (w.units.some((v) => v.soldier && v.alive && v.team !== u.team && dist(v, base) < base.range + 2))
    return false
  // 优先射手；射手由玩家操控时由战士或法师补位。挨打的首领可诱使 AI 放下清线去抢夺。
  const designated =
    w.heroes.find((h) => h.team === u.team && h !== w.player && h.role === 2 && h.alive) ??
    w.heroes.find((h) => h.team === u.team && h !== w.player && h.alive)
  if (u !== designated || (enemy && boss.hp === boss.maxHp)) return false
  u.state = 'contest'
  u.target = boss.id
  u.direction = dist(u, boss) > u.range + boss.r ? direct(u, boss, w.buildings) : null
  return true
}
