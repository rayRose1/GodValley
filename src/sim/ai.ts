import type { Combat } from './combat'
import { canSee, inReach } from './combat'
import { angle, direct, dist, point } from './navigation'
import { HEROES } from './config'
import type { Actor } from './unit'
import type { Vec } from './types'

const builds = [
  [3, 0, 2, 1, 5, 4],
  [3, 5, 0, 2, 1, 4],
  [3, 4, 0, 2, 1, 5],
]

function walkTo(w: Combat, u: Actor, to: Vec) {
  u.direction = dist(u, to) < 0.15 ? null : direct(u, to, w.buildings)
}
function jungle(w: Combat, u: Actor) {
  let best = 4.25,
    enemy: Actor | undefined
  if (dist(u, u.home) > 7.5) u.state = 'reset'
  if (u.state === 'reset') {
    if (dist(u, u.home) < 0.3) u.state = 'guard'
    else {
      walkTo(w, u, u.home)
      return
    }
  }
  for (const h of w.heroes) {
    if (!canSee(u, h)) continue
    const d = dist(u, h)
    // 被远程命中后可追出营地，但脱离领地就返回回血。
    const recent = w.time - (u.contributors.get(h) ?? -Infinity) < 6
    if ((d < best || (!enemy && recent && d < 9)) && dist(u.home, h) < 9) {
      best = d
      enemy = h
    }
  }
  if (enemy) {
    u.target = enemy.id
    u.state = 'hunt'
    if (!inReach(u, enemy)) walkTo(w, u, enemy)
  } else {
    u.state = 'guard'
    walkTo(w, u, u.home)
  }
}
function defend(w: Combat, u: Actor, prior: number) {
  // 优先锁定小兵，同类目标之间不频繁转火。
  let best = Infinity
  for (const v of w.units) {
    if (v.team === 2 || !canSee(u, v) || !inReach(u, v)) continue
    const cost = dist(u, v) + (v.soldier ? 0 : 10) + (v.id === prior ? -4 : 0)
    if (cost < best) {
      u.target = v.id
      best = cost
    }
  }
}
function retreat(w: Combat, u: Actor) {
  u.state = 'retreat'
  u.target = 0
  walkTo(w, u, u.home)
}
function skills(w: Combat, u: Actor, v: Actor, safe: boolean) {
  if (v.building || u.dash) return
  const d = dist(u, v)
  const facingAway = point(u, angle(v, u), 5)
  const sk = HEROES[u.role].skills
  // 清兵时保留大招；对英雄优先释放范围技，射手用位移拉开距离。
  if (u.role === 0) {
    if (v.kind === 'hero' && d < 3.8 && !u.cd[2]) w.cast(u, 2, v)
    else if (d < sk[0].range && !u.cd[0]) w.cast(u, 0, v)
    else if (v.kind === 'hero' && d > 4.7 && d < 6.5 && safe && !u.cd[1]) w.cast(u, 1, v)
  } else {
    if (u.role === 2 && v.kind === 'hero' && d < 3.1 && !u.cd[1]) w.cast(u, 1, facingAway)
    else if (u.role === 1 && d < sk[1].range && !u.cd[1]) w.cast(u, 1, v)
    else if (v.kind === 'hero' && d < sk[2].range && !u.cd[2]) w.cast(u, 2, v)
    else if (d < sk[0].range && !u.cd[0]) w.cast(u, 0, v)
  }
}

export function decide(w: Combat, u: Actor, slice = false) {
  const prior = u.target
  u.think = 0.14 + 0.015 * (u.id % 5)
  u.target = 0
  u.direction = null
  if (u.building) {
    defend(w, u, prior)
    return
  }
  if (u.team === 2) {
    jungle(w, u)
    return
  }
  if (slice) {
    const foe = w.player
    if (!canSee(u, foe) || dist(u, foe) > 10) return
    u.target = foe.id
    if (!inReach(u, foe)) walkTo(w, u, foe)
    if (dist(u, foe) < 3.4) w.cast(u, 0, foe)
    return
  }
  const hero = u.kind === 'hero'
  if (hero) {
    if (w.time >= u.nextBuy) {
      const item = builds[u.role].find((i) => !u.items.includes(i))
      if (item !== undefined) u.buy(item)
      u.nextBuy = w.time + 1
    }
    const ratio = u.hp / u.maxHp
    if (ratio < 0.21 || (u.state === 'retreat' && ratio < 0.91)) {
      retreat(w, u)
      return
    }
  }
  const tower = w.buildings.find((v) => v.team !== u.team && !v.protected)
  if (!tower) return
  const cover =
    !hero ||
    w.units.some((v) => v.team === u.team && v.soldier && v.alive && dist(v, tower) < tower.range + 0.5)
  const danger = !cover && dist(u, tower) < tower.range + 1.2
  let best = Infinity
  let enemy: Actor | undefined
  for (const v of w.units) {
    if (!canSee(u, v) || v.team === 2 || v.building) continue
    const d = dist(u, v)
    if (d > (hero ? 10 : 6.3)) continue
    if (!hero && Math.abs(v.y - 16) > 5) continue
    // 小兵按距离选敌；英雄优先集火可击杀目标并保持短暂的目标黏性。
    const cost =
      d + (hero && v.kind === 'hero' ? -2 - (1 - v.hp / v.maxHp) * 2 : 0) + (v.id === prior ? -1 : 0)
    if (cost < best) {
      enemy = v
      best = cost
    }
  }
  // 进入决胜期后，小兵直奔目标，英雄有己方兵线掩护时优先攻坚。
  if ((!hero && w.time >= 365) || (cover && dist(u, tower) < 9 && w.time >= 245)) enemy = undefined
  const goal = enemy ?? tower
  u.target = goal.id
  if (danger) {
    u.state = 'cover'
    walkTo(w, u, { x: tower.x + (u.team === 0 ? -10 : 10), y: 16 + (u.role - 1) * 1.8 })
    if (enemy) skills(w, u, enemy, false)
    return
  }
  if (!enemy && dist(u, tower) > 10) {
    u.state = 'advance'
    // 三列兵线分开绕过友方塔基，再向下一座可攻击建筑合拢。
    const y = 16 + (hero ? [-1.92, 1.92, 0][u.role] : [-1.2, 0, 1.2][u.id % 3])
    walkTo(w, u, { x: tower.x, y })
    return
  }
  u.state = goal.building ? 'siege' : goal.kind === 'hero' ? 'fight' : 'clear'
  if (hero) skills(w, u, goal, cover || dist(u, tower) > 14)
  if (hero && u.role !== 0 && goal.kind === 'hero' && dist(u, goal) < u.range * 0.57) {
    u.state = 'kite'
    walkTo(w, u, point(u, angle(goal, u), 3))
  } else if (!inReach(u, goal)) {
    if (!cover && dist(goal, tower) < tower.range + 1 && !enemy) u.state = 'cover'
    else walkTo(w, u, goal)
  }
}
