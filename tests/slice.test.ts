import { it, expect } from 'vitest'
import { World } from '../src/sim'
it('苍炎对练，移动后向敌方挥剑造成伤害', () => {
  const w = new World(0, true),
    e = w.units[1]
  w.action({ type: 'move', x: 1, y: 0 })
  for (let i = 0; i < 18; i++) w.step(1 / 60)
  w.action({ type: 'stop' })
  w.action({ type: 'cast', index: 0 })
  for (let i = 0; i < 30; i++) w.step(1 / 60)
  expect(e.hp).toBeLessThan(e.maxHp)
  expect(w.player.cd[0]).toBeGreaterThan(0)
})
