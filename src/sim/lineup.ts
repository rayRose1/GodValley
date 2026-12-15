import type { Role } from './types'
import { HEROES } from './config'
export type Lineup = readonly [Role, Role, Role]
export function defaultTeam(role: Role): Lineup {
  if (role === 3 || role === 4) return [role, 1, 2]
  if (role === 5) return [0, 5, 2]
  return [0, 1, 2]
}
export function validTeam(role: Role, team: Lineup) {
  return (
    team.length === 3 &&
    team.includes(role) &&
    new Set(team).size === 3 &&
    team.every((r) => Number.isInteger(r) && !!HEROES[r])
  )
}

// 保持当前英雄的出生槽位，替换其余两名队友。
export function withAllies(role: Role, first: Role, second: Role): Lineup {
  const current = defaultTeam(role)
  if (current[0] === role) return [role, first, second]
  if (current[1] === role) return [first, role, second]
  return [first, second, role]
}
