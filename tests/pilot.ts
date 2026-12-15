// 回放控制器，只读取公开战场信息，输出与键鼠相同的动作。建议每 100ms 决策一次。
import { nextItem } from '../src/sim/equipment'
import { HEROES, type Action, type Vec, type World } from '../src/sim'
const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y)
export function pilot(w: World): Action[] {
  const p = w.player
  const orders: Action[] = []
  const item = nextItem(p.role, p.items)
  if (item !== undefined) orders.push({ type: 'buy', index: item })
  if (p.hp <= 0 || p.recall > 0 || w.winner !== null) return orders
  const tower = w.buildings.find((b) => b.team === 1 && !b.protected)
  if (!tower) return orders
  const sight = w.units.filter(
    (v) => v.team === 1 && !v.building && !v.hidden && v.hp > 0 && distance(v, p) < 11,
  )
  const near = sight.sort((a, b) => distance(a, p) - distance(b, p))[0]
  const attackable = sight.filter((v) => distance(v, p) <= p.range + v.r)
  const focus = attackable.find((v) => v.kind === 'hero') ?? attackable[0] ?? near
  const escort = w.units.some(
    (v) => v.team === 0 && v.soldier && v.hp > 0 && distance(tower, v) < tower.range,
  )
  const gap = distance(p, tower)
  const breach = tower.kind === 'core'
  const siege = (escort || breach) && gap <= p.range + tower.r
  const d = near ? distance(near, p) : Infinity
  const spells = HEROES[p.role].skills
  const y = p.role === 1 || p.role === 5 ? 14.1 : 17.9
  let x = 1,
    dy = y - p.y
  if (breach) {
    x = siege ? 0 : tower.x - p.x
    dy = siege ? 0 : tower.y - p.y
  } else if (p.hp < p.maxHp * 0.27 && p.x > 10) {
    if (!near && gap > 9) return [...orders, { type: 'recall' }]
    x = -1
  } else if (!escort && gap < tower.range + 1.3) {
    x = gap < tower.range + 0.7 ? -1 : 0
  } else if (siege) {
    x = 0
    dy = 0
  } else if (near) {
    if (d > p.range - 0.3) {
      x = near.x - p.x
      dy = near.y - p.y
    } else {
      x = p.range > 3 && d < p.range * 0.7 && near.x >= p.x ? -1 : 0
      dy = 0
    }
  }
  orders.push({ type: 'move', x, y: Math.abs(dy) < 0.16 ? 0 : dy })
  if (focus && !siege) {
    const skillTarget = sight.find((h) => h.kind === 'hero' && distance(p, h) < spells[2].range) ?? near
    const dir = { type: 'aim' as const, x: skillTarget.x, y: skillTarget.y }
    const cast = (index: number, aim = dir) => orders.push(aim, { type: 'cast', index })
    if (p.role === 4) {
      if (!p.cd[2] && skillTarget.kind === 'hero' && distance(p, skillTarget) < spells[2].range) cast(2)
      else if (!p.cd[0] && d < spells[0].range) cast(0, { type: 'aim', x: near.x, y: near.y })
      else if (!p.cd[1] && d < 6) cast(1)
    } else if (p.role === 0 || p.role === 3) {
      if (!p.cd[2] && sight.some((v) => v.kind === 'hero' && distance(v, p) < 4)) cast(2)
      else if (!p.cd[0] && d < spells[0].range) cast(0, { type: 'aim', x: near.x, y: near.y })
      else if (!p.cd[1] && d > spells[0].range && d < spells[1].range + 1.3 && x > 0 && (gap > 14 || escort))
        cast(1)
    } else {
      if (
        !p.cd[1] &&
        p.role === 5 &&
        w.heroes.some(
          (h) => h.team === p.team && h.alive && h.hp < h.maxHp * 0.8 && distance(h, p) < spells[1].r,
        )
      )
        cast(1)
      else if (!p.cd[1] && p.role === 1 && d < 8) cast(1)
      else if (!p.cd[1] && p.role === 2 && d < 3) cast(1, { type: 'aim', x: p.x - 4, y: p.y })
      else if (!p.cd[2] && skillTarget.kind === 'hero' && distance(skillTarget, p) < 9) cast(2)
      else if (!p.cd[0] && d < spells[0].range) cast(0)
    }
  }
  const target = siege ? tower : (focus ?? tower)
  orders.push({ type: 'aim', x: target.x, y: target.y }, { type: 'attack', down: true })
  return orders
}
