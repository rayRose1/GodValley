import type { Vec, Disc } from './types'
import { ROCKS } from './config'
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y)
export const angle = (a: Vec, b: Vec) => Math.atan2(b.y - a.y, b.x - a.x)
export const point = (o: Vec, a: number, d: number) => ({
  x: o.x + d * Math.cos(a),
  y: o.y + d * Math.sin(a),
})
export function segmentDistance(p: Vec, start: Vec, end: Vec) {
  const x = end.x - start.x,
    y = end.y - start.y
  const t = clamp(((p.x - start.x) * x + (p.y - start.y) * y) / (x * x + y * y || 1), 0, 1)
  return Math.hypot(p.x - start.x - x * t, p.y - start.y - y * t)
}
// 用实体半径膨胀障碍物。AI 前方受阻时沿切线绕行，玩家沿接触面滑动。
export function direct(u: Disc, goal: Vec, buildings: Disc[]) {
  const a = angle(u, goal)
  const ahead = point(u, a, Math.min(dist(u, goal), 3))
  let best = Infinity,
    dir = a
  for (const list of [ROCKS, buildings])
    for (const obs of list) {
      if (obs === goal) continue
      const d = dist(u, obs),
        r = obs.r + u.r + 0.12
      if (d >= best || d > r + 3 || Math.cos(angle(u, obs) - a) < 0.01 || segmentDistance(obs, u, ahead) >= r)
        continue
      const b = angle(u, obs)
      best = d
      const side = Math.sin(a - b)
      dir = b + (Math.abs(side) < 0.01 ? 1 : Math.sign(side)) * Math.asin(Math.min(1, r / d))
    }
  return dir
}
export function constrain(u: Disc, buildings: Disc[]) {
  for (const list of [ROCKS, buildings])
    for (const obs of list) {
      const r = u.r + obs.r
      if (Math.abs(u.x - obs.x) >= r || Math.abs(u.y - obs.y) >= r) continue
      if (dist(u, obs) < r) Object.assign(u, point(obs, angle(obs, u), r))
    }
  u.x = clamp(u.x, u.r, 100 - u.r)
  u.y = clamp(u.y, u.r, 32 - u.r)
}
