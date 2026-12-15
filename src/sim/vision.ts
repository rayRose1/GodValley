import type { GameEvent, Team, Unit, Vec } from './types'

type Field = { units: Unit[]; player: Unit; slice?: boolean; training?: boolean }

export function sightRadius(u: Unit) {
  if (u.kind === 'hero') return 12.5
  if (u.kind === 'core' || u.kind === 'tower') return 10
  return 7
}

// 视野以脚点为准。共享给全队，但不影响草丛的隐匿判定。施法可在无视野地面发生。
export function lit(w: Field, p: Vec, team: Team = w.player.team) {
  if (w.slice || w.training) return true
  for (const u of w.units) {
    if (u.team !== team || u.hp <= 0) continue
    const dx = u.x - p.x,
      dy = u.y - p.y
    if (dx * dx + dy * dy <= sightRadius(u) ** 2) return true
  }
  return false
}

export function unitVisible(w: Field, u: Unit, team: Team = w.player.team) {
  return u.team === team || (!u.hidden && lit(w, u, team))
}

export function eventVisible(w: Field, e: GameEvent) {
  if (e.type === 'collapse' || e.type === 'crystal' || e.team === w.player.team) return true
  if (!lit(w, e)) return false
  // 进入草丛后不能通过等级提升、回城等跟随性特效推断位置。
  return !w.units.some((u) => u.id === e.id && u.hidden)
}
