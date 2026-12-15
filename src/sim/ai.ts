import type { Combat } from './combat'
import { canSee, inReach } from './combat'
import { angle, direct, dist, point } from './navigation'
import { HEROES } from './config'
import { contestBoss } from './objective'
import { nextItem } from './equipment'
import type { Actor } from './unit'
import type { Vec } from './types'

// 只有对手改变决策节奏。队友保持普通档，难度不影响英雄数值、视野和装备价格。
const reaction = [0.33, 0.14, 0.1, 0.075]
const rank = (w: Combat, u: Actor) => (u.team === 1 ? w.difficulty : 1)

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
// 专家用目标当前速度估算飞行时间内的位移；不会读取玩家未执行的指令。
function lead(v: Actor, seconds: number): Vec {
  return v.moving && v.direction !== null
    ? point(v, v.direction, v.speed * seconds * (v.slow > 0 ? 0.55 : 1))
    : v
}
function skills(w: Combat, u: Actor, v: Actor, safe: boolean) {
  if (v.building || u.dash) return
  const d = dist(u, v)
  const facingAway = point(u, angle(v, u), 5)
  const sk = HEROES[u.role].skills
  // 清兵时保留大招；对英雄优先释放范围技，射手用位移拉开距离。
  if (u.role === 4) {
    if (v.kind === 'hero' && d < sk[2].range && !u.cd[2]) w.cast(u, 2, v)
    else if (d < sk[0].range && !u.cd[0]) w.cast(u, 0, v)
    else if (v.kind === 'hero' && d < 6 && !u.cd[1]) w.cast(u, 1, u)
  } else if (u.role === 0 || u.role === 3) {
    // 刚刚突进且已经贴身时，穿插一次追击再衔接范围技，避免新技能覆盖叠影。
    if (u.role === 3 && u.echoUntil > w.time && inReach(u, v) && (u.windup || u.attackCd <= 0.1)) return
    if (v.kind === 'hero' && d < 3.8 && !u.cd[2]) w.cast(u, 2, v)
    else if (d < sk[0].range && !u.cd[0]) w.cast(u, 0, v)
    else if (v.kind === 'hero' && d > sk[0].range && d < sk[1].range + 1.1 && safe && !u.cd[1])
      w.cast(u, 1, v)
  } else {
    const predict = rank(w, u) === 3 && v.kind === 'hero'
    if (u.role === 2 && v.kind === 'hero' && d < 3.1 && !u.cd[1]) w.cast(u, 1, facingAway)
    else if (u.role === 1 && d < sk[1].range && !u.cd[1]) w.cast(u, 1, v)
    else if (v.kind === 'hero' && d < sk[2].range && !u.cd[2]) w.cast(u, 2, predict ? lead(v, 0.4) : v)
    else if (d < sk[0].range && !u.cd[0]) w.cast(u, 0, predict ? lead(v, d / (u.role === 1 ? 17 : 22)) : v)
  }
}

function evade(w: Combat, u: Actor, tower: Actor, cover: boolean) {
  // 先躲单次爆发的预警，再走出持续伤害区。原地爆发时向己方撤离。
  let zone: (typeof w.zones)[number] | undefined
  let urgency = Infinity
  for (const z of w.zones) {
    if (z.team === u.team || dist(z, u) > z.r + u.r) continue
    const soon = z.type === 'star' || z.type === 'fire' || z.type === 'seal' ? z.left : 1 + z.left
    if (soon < urgency) {
      zone = z
      urgency = soon
    }
  }
  if (!zone) return false
  const gap = dist(zone, u)
  const exit = gap > 0.2 ? angle(zone, u) : angle(u, u.home)
  const dodge = HEROES[u.role].skills[1]
  const escape = point(u, exit, dodge.type === 'dash' ? dodge.range : 5.4)
  if (!cover && dist(escape, tower) < tower.range + u.r) return false
  u.state = 'evade'
  walkTo(w, u, escape)
  // 赶不及走出爆发范围才消耗位移，保留其他情况的突进或风筝手段。
  const travel = u.speed * zone.left * (u.slow > 0 ? 0.55 : 1)
  if (rank(w, u) === 3 && dodge.type === 'dash' && urgency < 1 && gap + travel < zone.r + u.r)
    w.cast(u, 1, escape)
  return true
}

function teamBonus(w: Combat, u: Actor, v: Actor) {
  const level = rank(w, u)
  if (!level) return 0
  // 只跟进附近队友的目标。战士和法师优先解决贴近残血队友的威胁。
  let focus = 0
  for (const ally of w.heroes) {
    if (!ally.alive || ally === u || ally.team !== u.team || dist(ally, v) > 9) continue
    if (u.role !== 2 && ally.hp < ally.maxHp * 0.45 && dist(ally, v) < 3.5) return 5
    if (ally.target === v.id) focus = level >= 2 ? 3 : 1.5
  }
  return focus
}

function farm(w: Combat, u: Actor, base: Actor) {
  // 射手只顺路清理己方霜狼，不跨线追野，不在决胜期离队。
  if (u.role !== 2 || w.time < 25 || w.time >= 245 || u.hp < u.maxHp * 0.7) return false
  if (w.units.some((v) => v.soldier && canSee(u, v) && dist(base, v) < base.range + 3)) return false
  const wolf = w.units.find(
    (v) => v.kind === 'wolf' && canSee(u, v) && dist(u.home, v.home) < 50 && dist(u, v) < 8.5,
  )
  if (!wolf) return false
  u.target = wolf.id
  u.state = 'farm'
  if (!inReach(u, wolf)) walkTo(w, u, wolf)
  skills(w, u, wolf, false)
  return true
}

export function decide(w: Combat, u: Actor, slice = false) {
  const prior = u.target
  const hero = u.kind === 'hero'
  const level = hero && !slice ? rank(w, u) : 1
  // 同一支队伍按阵位分列，英雄编号可以大于 2，不作为站位或反应间隔的索引。
  const slot = hero ? w.heroes.indexOf(u) % 3 : 0
  u.think = reaction[level] + 0.015 * (hero ? slot + 1 : u.id % 5)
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
  if (hero) {
    if (w.time >= u.nextBuy) {
      // 高死亡、低击杀的英雄把后续成装转为防御支线，保留此前购入的装备。
      const defensive = level > 0 && u.deaths >= u.kills + 2
      const item = nextItem(u.role, u.items, defensive ? (u.role === 1 ? 1 : 2) : 0)
      if (item !== undefined) u.buy(item)
      u.nextBuy = w.time + 1
    }
    // 治疗独立于敌方锁定；附近友军或自己缺血时可在推进、撤退途中施放。
    if (
      u.role === 5 &&
      !u.cd[1] &&
      w.heroes.some(
        (h) =>
          h.team === u.team && h.alive && h.hp < h.maxHp * 0.74 && dist(h, u) <= HEROES[5].skills[1].r + h.r,
      )
    )
      w.cast(u, 1, u)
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
  if (hero && level >= 2 && !danger && evade(w, u, tower, cover)) return
  const base = hero && level > 0 && w.buildings.find((v) => v.team === u.team && !v.protected)
  let best = Infinity
  let enemy: Actor | undefined
  for (const v of w.units) {
    if (!canSee(u, v) || v.team === 2 || v.building) continue
    const d = dist(u, v)
    if (d > (hero ? 10 : 6.3)) continue
    if (!hero && Math.abs(v.y - 16) > 5) continue
    // 小兵按距离选敌；英雄优先集火可击杀目标并保持短暂的目标黏性。
    // 优先清掉进塔的兵线，尤其是有建筑增伤的决胜期。
    let cost = d - (v.id === prior ? 1 : 0)
    if (hero && v.kind === 'hero') cost -= 2 + (1 - v.hp / v.maxHp) * 2 + teamBonus(w, u, v)
    if (base && v.soldier && dist(v, base) < base.range) cost -= w.time >= 300 ? 12 : 4
    if (cost < best) {
      enemy = v
      best = cost
    }
  }
  if (base && !danger && contestBoss(w, u, base, enemy)) return
  if (base && !enemy && !cover && !danger && farm(w, u, base)) return
  // 进入决胜期后，小兵直奔目标，英雄有己方兵线掩护时优先攻坚。
  if ((!hero && w.time >= 365) || (cover && dist(u, tower) < 9 && w.time >= 245)) enemy = undefined
  const goal = enemy ?? tower
  u.target = goal.id
  if (danger) {
    u.state = 'cover'
    walkTo(w, u, { x: tower.x + (u.team === 0 ? -10 : 10), y: 16 + (slot - 1) * 1.8 })
    if (enemy) skills(w, u, enemy, false)
    return
  }
  if (!enemy && dist(u, tower) > 10) {
    u.state = 'advance'
    // 三列兵线分开绕过友方塔基，再向下一座可攻击建筑合拢。
    const y = 16 + (hero ? [-1.92, 1.92, 0][slot] : [-1.2, 0, 1.2][u.id % 3])
    walkTo(w, u, { x: tower.x, y })
    return
  }
  u.state = goal.building ? 'siege' : goal.kind === 'hero' ? 'fight' : 'clear'
  if (hero) skills(w, u, goal, cover || dist(u, tower) > 14)
  if (hero && u.range > 3 && goal.kind === 'hero' && dist(u, goal) < u.range * 0.57) {
    u.state = 'kite'
    walkTo(w, u, point(u, angle(goal, u), 3))
  } else if (!inReach(u, goal)) {
    if (!cover && dist(goal, tower) < tower.range + 1 && !enemy) u.state = 'cover'
    else walkTo(w, u, goal)
  }
}
