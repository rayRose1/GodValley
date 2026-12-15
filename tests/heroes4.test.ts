import { describe, expect, it } from 'vitest'
import { HEROES, World, reduced, type Role } from '../src/sim'
import { decide } from '../src/sim/ai'
import { nextItem, PLANS } from '../src/sim/equipment'
import { Actor } from '../src/sim/unit'

function duel(role: Role) {
  const w = new World(role, false, 1, undefined, true)
  const p = w.player
  Object.assign(p, { x: 45, y: 16 })
  const foe = new Actor(100, 'hero', 1, 1, 47, 16)
  const ally = new Actor(101, 'hero', 0, 0, 44, 16)
  w.heroes = [p, foe, ally]
  w.units = [...w.heroes]
  w.action({ type: 'aim', x: foe.x, y: foe.y })
  return { w, p, foe, ally }
}

describe('孙悟空', () => {
  it('横扫有方向与边界；施法只强化一次普通攻击', () => {
    const { w, p, foe } = duel(3)
    const behind = new Actor(102, 'melee', 1, 0, 43, 16)
    const far = new Actor(103, 'melee', 1, 0, 51, 16)
    w.units.push(behind, far)
    w.action({ type: 'cast', index: 0 })
    expect(foe.maxHp - foe.hp).toBe(reduced(215, foe.def))
    expect(behind.hp).toBe(behind.maxHp)
    expect(far.hp).toBe(far.maxHp)
    expect(p.echoUntil).toBe(3)
    w.step(0.5)
    const hp = foe.hp
    w.action({ type: 'attack', down: true })
    w.step(1.1)
    expect(hp - foe.hp).toBe(2 * reduced(p.atk, foe.def) + reduced(p.atk * 0.75, foe.def))
    expect(w.events.filter((e) => e.type === 'echo')).toHaveLength(1)
  })
  it('筋斗云穿过同一目标只结算一次，叠影自然失效', () => {
    const { w, p, foe } = duel(3)
    const x = p.x
    w.action({ type: 'cast', index: 1 })
    w.step(0.4)
    expect(p.x - x).toBeCloseTo(HEROES[3].skills[1].range)
    expect(foe.maxHp - foe.hp).toBe(reduced(115, foe.def))
    w.step(2.7)
    foe.x = p.x + 1.5
    w.attack(p, foe)
    w.step(0.3)
    expect(w.events.some((e) => e.type === 'echo')).toBe(false)
  })
  it('身外化身原地三击，离开范围躲开第二击；不伤建筑和队友', () => {
    const { w, p, foe, ally } = duel(3)
    const tower = new Actor(103, 'tower', 1, 0, 48, 16)
    w.units.push(tower)
    w.action({ type: 'cast', index: 2 })
    w.step(0.23)
    expect(foe.hp).toBe(foe.maxHp)
    w.step(0.1)
    expect(foe.maxHp - foe.hp).toBe(reduced(170, foe.def))
    p.x = 35
    foe.x = 55
    w.step(0.5)
    foe.x = 47
    w.step(0.8)
    expect(foe.maxHp - foe.hp).toBe(2 * reduced(170, foe.def))
    expect(w.events.filter((e) => e.type === 'cloneHit').map((e) => e.value)).toEqual([1, 2, 3])
    expect(w.zones).toHaveLength(0)
    expect([ally.hp, tower.hp]).toEqual([ally.maxHp, tower.maxHp])
  })
})

describe('玄岳和灵汐', () => {
  it('玄岳近友减伤，护盾先受到伤害，溢出计入战绩', () => {
    const { w, p, foe, ally } = duel(4)
    w.action({ type: 'cast', index: 1 })
    const shield = p.shield
    expect(shield).toBeGreaterThan(100)
    w.damage(foe, p, 100)
    expect(p.shield).toBe(shield - reduced(88, p.def))
    expect(p.hp).toBe(p.maxHp)
    expect(foe.damage).toBe(0)
    ally.x = 30
    const left = p.shield
    w.damage(foe, p, 900)
    expect(p.shield).toBe(0)
    expect(p.maxHp - p.hp).toBe(reduced(900, p.def) - left)
    expect(foe.damage).toBe(p.maxHp - p.hp)
  })
  it('盾击减速，镇山印蓄力后造成伤害，护盾按时消失', () => {
    const { w, p, foe } = duel(4)
    w.action({ type: 'cast', index: 0 })
    expect(foe.slow).toBe(1.2)
    const hp = foe.hp
    w.step(0.5)
    w.action({ type: 'cast', index: 2 })
    w.step(0.6)
    expect(foe.hp).toBe(hp)
    w.step(0.1)
    expect(hp - foe.hp).toBe(reduced(335, foe.def))
    expect(foe.slow).toBeGreaterThan(1.9)
    w.action({ type: 'cast', index: 1 })
    w.step(2.9)
    expect(p.shield).toBeGreaterThan(0)
    w.step(0.1)
    expect(p.shield).toBe(0)
  })
  it('回春潮治疗自身及友方，低血量额外治疗，不会复活', () => {
    const { w, p, foe, ally } = duel(5)
    const fallen = new Actor(102, 'hero', 0, 1, 44, 18)
    fallen.hp = 0
    w.heroes.push(fallen)
    ally.hp = 100
    p.hp -= 100
    foe.hp -= 100
    w.action({ type: 'cast', index: 1 })
    expect(ally.hp).toBe(100 + 195)
    expect(p.hp).toBe(p.maxHp)
    expect(foe.hp).toBe(foe.maxHp - 100)
    expect(fallen.hp).toBe(0)
    expect(w.events.filter((e) => e.type === 'heal').map((e) => e.value)).toEqual([100, 195])
  })
  it('飞莲命中减速，千莲池同时造成伤害与治疗', () => {
    const { w, p, foe, ally } = duel(5)
    w.action({ type: 'cast', index: 0 })
    w.step(0.5)
    expect(foe.slow).toBeGreaterThan(0)
    expect(foe.maxHp - foe.hp).toBe(reduced(190, foe.def))
    ally.hp = ally.maxHp - 300
    const hp = foe.hp
    w.action({ type: 'cast', index: 2 })
    w.step(3.1)
    expect(hp - foe.hp).toBe(6 * reduced(49, foe.def))
    expect(ally.hp).toBe(ally.maxHp - 300 + 6 * 36)
    expect(p.hp).toBe(p.maxHp)
  })
})

describe('原有英雄被动', () => {
  it('苍炎低血量减伤，星璃命中减速者缩短冷却，风羽普攻残血英雄增伤', () => {
    const fighter = duel(0)
    fighter.p.hp = 300
    fighter.w.damage(fighter.foe, fighter.p, 100)
    expect(fighter.p.hp).toBe(300 - reduced(90, fighter.p.def))
    const mage = duel(1)
    mage.foe.slow = 1
    mage.w.action({ type: 'cast', index: 0 })
    mage.w.step(0.3)
    expect(mage.p.cd[0]).toBeCloseTo(HEROES[1].skills[0].cd - 1.3)
    const archer = duel(2)
    archer.foe.hp = 350
    archer.w.attack(archer.p, archer.foe)
    archer.w.step(0.4)
    expect(archer.foe.hp).toBe(350 - reduced(archer.p.atk * 1.12, archer.foe.def))
  })
})

describe('新英雄的 AI 与推荐装备', () => {
  it.each([3, 4, 5] as const)('英雄 %i 的三套方案均可完成，不同阵位移动不会产生无效坐标', (role) => {
    const sets = new Set<string>()
    for (const [i, plan] of PLANS[role].entries()) {
      const w = new World(role)
      const p = w.player
      p.gold = 20000
      for (let j = 0; j < 12; j++) expect(p.buy(nextItem(role, p.items, i)!)).toBe(true)
      expect(nextItem(role, p.items, i)).toBeUndefined()
      expect(new Set(p.items)).toEqual(new Set(plan.gear))
      sets.add(p.items.sort().join())
    }
    expect(sets.size).toBe(3)
    for (const lineup of [
      [3, 4, 5],
      [4, 5, 3],
      [5, 3, 4],
    ] as const) {
      const w = new World(role, false, 1, lineup)
      w.step(2)
      expect(w.heroes.every((h) => Number.isFinite(h.x) && Number.isFinite(h.y))).toBe(true)
      expect(w.heroes.filter((h) => h !== w.player).every((h) => h.moving)).toBe(true)
    }
  })
  it('孙悟空贴身优先打叠影，玄岳封路并开盾，灵汐可在无敌人时治疗队友', () => {
    const w = new World(3, false, 1, [3, 4, 5])
    const [p, , , monkey, tank, healer] = w.heroes
    Object.assign(p, { x: 49, y: 16 })
    Object.assign(monkey, { x: 51, y: 16, echoUntil: 1 })
    decide(w, monkey)
    expect(monkey.target).toBe(p.id)
    expect(monkey.cd).toEqual([0, 0, 0])
    monkey.echoUntil = 0
    decide(w, monkey)
    expect(monkey.cd[2]).toBeGreaterThan(0)
    Object.assign(tank, { x: 54, y: 16 })
    decide(w, tank)
    expect(w.zones.some((z) => z.type === 'seal')).toBe(true)
    tank.lock = 0
    decide(w, tank)
    expect(tank.shield).toBeGreaterThan(0)
    Object.assign(tank, { x: 96, y: 16, hp: 300 })
    decide(w, healer)
    expect(tank.hp).toBeGreaterThan(300)
  })
})
