import { expect, it } from 'vitest'
import { World } from '../src/sim'
import { Actor } from '../src/sim/unit'
import { AutoQuality } from '../src/quality'

it('头像锁定优先于光标与普通自动攻击，兵塔指令临时覆盖，失去视野即解锁', () => {
  const w = new World(2)
  const p = w.player,
    enemy = w.heroes[3]
  enemy.x = p.x + 5
  enemy.y = p.y
  const minion = new Actor(55, 'melee', 1, 0, p.x + 2, p.y)
  w.units.push(minion)
  const tower = w.buildings.find((b) => b.team === 1)!
  tower.x = p.x + 6
  w.action({ type: 'aim', x: minion.x, y: minion.y })
  w.action({ type: 'lock', id: enemy.id })
  for (const [priority, expected] of [
    [undefined, enemy],
    ['auto', enemy],
    ['creep', minion],
    ['siege', tower],
  ] as const) {
    w.action({ type: 'attack', down: true, priority })
    expect(p.target).toBe(expected.id)
  }
  enemy.hidden = true
  w.action({ type: 'attack', down: true, priority: 'auto' })
  expect(w.lockedTarget).toBe(0)
  expect(p.target).toBe(minion.id)
  enemy.hidden = false
  w.action({ type: 'lock', id: enemy.id })
  enemy.x = 60
  w.step(0.02)
  expect(w.lockedTarget).toBe(0)
  for (const id of [p.id, tower.id, 555, minion.id]) {
    w.action({ type: 'lock', id })
    expect(w.lockedTarget).toBe(0)
  }
})

it('技能收招时预输入，保留松手坐标，只释放一次', () => {
  const w = new World(1)
  w.action({ type: 'cast', index: 0 })
  w.step(0.1)
  w.action({ type: 'aim', x: 7, y: 17 })
  w.action({ type: 'cast', index: 1 })
  w.action({ type: 'aim', x: 0, y: 0 })
  expect(w.player.cd[1]).toBe(0)
  w.step(0.4)
  expect(w.zones).toHaveLength(1)
  expect(w.zones[0].x).toBeCloseTo(7)
  expect(w.zones[0].y).toBeCloseTo(17)
})

it.each(['clearBuffer', 'stop', 'recall'] as const)('预输入被 %s 清除，冷却按键不排队', (type) => {
  const w = new World(1)
  w.action({ type: 'cast', index: 0 })
  w.step(0.12)
  w.action({ type: 'cast', index: 1 })
  w.action({ type })
  w.step(0.4)
  expect(w.player.cd[1]).toBe(0)
  w.player.cd[1] = 0.05
  w.action({ type: 'cast', index: 1 })
  w.step(0.3)
  expect(w.zones).toHaveLength(0)
})

it('普攻打出后可跑动，不能绕过普攻间隔', () => {
  const w = new World(0, true)
  const p = w.player,
    foe = w.heroes[1]
  foe.x = p.x + 1.5
  w.action({ type: 'attack', down: true })
  w.action({ type: 'move', x: 1, y: 0 })
  w.step(0.2)
  expect(p.anim).toBe('run')
  expect(p.attackCd).toBeGreaterThan(0)
  expect(w.events.filter((e) => e.id === p.id && e.type === 'sword')).toHaveLength(1)
})

it('被塔锁定时预警，死亡复盘只统计最后八秒，区分阵营与连杀', () => {
  const w = new World(2)
  const p = w.player,
    foe = w.heroes[3],
    tower = w.buildings.find((b) => b.team === 1)!
  tower.target = p.id
  expect(w.underFire()).toBe(false)
  p.x = tower.x
  p.y = tower.y
  expect(w.underFire()).toBe(true)
  w.damage(tower, p, 850)
  w.time = 10
  w.damage(foe, p, 2000)
  expect(w.deathRecap).toContain(foe.name)
  expect(w.underFire()).toBe(false)
  for (const other of w.heroes.slice(0, 2)) w.damage(foe, other, 5000)
  expect(
    w.events
      .filter((e) => e.type === 'kill')
      .map((e) => e.text)
      .join(),
  ).toMatch(/敌方苍炎 · 双杀.*三杀.*我方团灭/)
})

it('持续慢帧才降档，恢复稳定后逐级回升；低核设备不超过标准', () => {
  for (const ceiling of [1, 1.28]) {
    const quality = new AutoQuality(ceiling)
    const run = (seconds: number, fps: number) => {
      for (let i = 0; i < seconds * fps; i++) quality.sample(1 / fps)
    }
    run(2, 20)
    expect(quality.level).toBe(ceiling)
    run(4, 20)
    expect(quality.level).toBe(0.68)
    run(9, 60)
    expect(quality.level).toBe(0.68)
    run(3, 60)
    expect(quality.level).toBe(1)
    run(12, 60)
    expect(quality.level).toBe(ceiling)
  }
})
