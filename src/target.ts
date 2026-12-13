import { canSee, inReach } from './sim/combat'
import { dist } from './sim/navigation'
import type { AttackPriority, Skill } from './sim/types'
import type { Actor } from './sim/unit'

/** 普攻沿用战斗射程，技能只对可见的非建筑目标提供辅助瞄准。 */
export function selectTarget(
  player: Actor,
  units: Actor[],
  priority: AttackPriority,
  skill?: Skill,
  previous = player.target,
) {
  let chosen: Actor | undefined
  let best = Infinity
  for (const u of units) {
    if (!canSee(player, u)) continue
    const distance = dist(player, u)
    if (skill ? u.building || distance > skill.range + u.r : !inReach(player, u)) continue
    // 先分组，再在组内兼顾斩杀、距离与当前目标。组间隔大于所有英雄的最大射程。
    const preferred = (priority === 'creep' && u.soldier) || (priority === 'siege' && u.building)
    const rank = preferred ? -1 : u.kind === 'hero' ? 0 : u.soldier ? 1 : u.building ? 2 : 3
    const cost = rank * 20 + distance + (u.hp / u.maxHp) * 2.5 - (u.id === previous ? 1.5 : 0)
    if (cost < best) {
      best = cost
      chosen = u
    }
  }
  return chosen
}
