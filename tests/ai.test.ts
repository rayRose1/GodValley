import { describe, expect, it } from 'vitest'
import { World, type Difficulty } from '../src/sim'
import { decide } from '../src/sim/ai'
import { Actor } from '../src/sim/unit'

function arena(difficulty: Difficulty) {
  const w = new World(0, false, difficulty)
  const [player, mage, , fighter, , archer] = w.heroes
  Object.assign(fighter, { x: 50, y: 16 })
  return { w, player, mage, fighter, archer }
}

describe('人机策略', () => {
  it('难度仅改变敌方响应，不改变蓝方队友、经济与英雄属性', () => {
    const turns = ([0, 1, 2, 3] as const).map((level) => {
      const { w, fighter, mage } = arena(level)
      decide(w, fighter)
      decide(w, mage)
      return [fighter.think, mage.think, fighter.gold, fighter.atk, fighter.speed, fighter.maxHp]
    })
    for (let i = 1; i < turns.length; i++) {
      expect(turns[i][0]).toBeLessThan(turns[i - 1][0])
      expect(turns[i].slice(1)).toEqual(turns[0].slice(1))
    }
  })

  it('普通档跟进队友集火，敌方进草后立即改换可见目标', () => {
    const { w, fighter, player, mage, archer } = arena(1)
    Object.assign(player, { x: 46, y: 16 })
    Object.assign(mage, { x: 45, y: 16 })
    Object.assign(archer, { x: 52, y: 16, target: mage.id })
    decide(w, fighter)
    expect(fighter.target).toBe(mage.id)
    mage.hidden = true
    decide(w, fighter)
    expect(fighter.target).toBe(player.id)
  })

  it('战士优先干预贴身威胁残血队友的敌人', () => {
    const { w, fighter, player, mage, archer } = arena(1)
    Object.assign(player, { x: 53, y: 16 })
    Object.assign(mage, { x: 44, y: 16 })
    Object.assign(archer, { x: 43, y: 16, hp: 200 })
    decide(w, fighter)
    expect(fighter.target).toBe(mage.id)
  })

  it('落后时战士调整出装，保留已购装备并优先补防御', () => {
    const { w, fighter } = arena(1)
    decide(w, fighter)
    expect(fighter.items).toEqual([3])
    fighter.deaths = 2
    fighter.gold = 700
    w.time = 2
    decide(w, fighter)
    expect(fighter.items).toEqual([3, 1])
    expect(fighter.gold).toBe(80)
  })

  it('后期优先清理进入塔下的兵线', () => {
    const { w, fighter, player } = arena(1)
    w.time = 350
    Object.assign(fighter, { x: 56, y: 16 })
    Object.assign(player, { x: 55, y: 16 })
    const soldier = new Actor(80, 'melee', 0, 0, 62, 16)
    w.units.push(soldier)
    decide(w, fighter)
    expect(fighter.target).toBe(soldier.id)
    expect(fighter.state).toBe('clear')
  })

  it('射手顺路打野，发现敌人优先返回战斗', () => {
    const { w, player, archer } = arena(1)
    w.time = 60
    Object.assign(archer, { x: 58, y: 16 })
    decide(w, archer)
    expect(archer.state).toBe('farm')
    expect(w.units.find((v) => v.id === archer.target)?.kind).toBe('wolf')
    Object.assign(player, { x: 52, y: 16 })
    decide(w, archer)
    expect(archer.target).toBe(player.id)
  })

  it.each([2, 3] as const)('难度 %i 躲避敌方星陨，仅专家消耗位移避开即将命中的爆发', (level) => {
    const { w, fighter, mage } = arena(level)
    Object.assign(mage, { x: 43, y: 16 })
    w.cast(mage, 2, fighter)
    w.advanceEffects(0.5)
    decide(w, fighter)
    expect(fighter.state).toBe('evade')
    expect(Math.cos(fighter.direction!)).toBeGreaterThan(0.95)
    expect(!!fighter.dash).toBe(level === 3)
    w.zones[0].team = fighter.team
    decide(w, fighter)
    expect(fighter.state).not.toBe('evade')
  })

  it('专家根据已观察到的横向移动预判发射方向', () => {
    const { w, archer, player } = arena(3)
    Object.assign(archer, { x: 50, y: 16 })
    Object.assign(player, { x: 41, y: 16, direction: Math.PI / 2, moving: true })
    decide(w, archer)
    expect(w.projectiles[0].type).toBe('pierce')
    expect(Math.sin(w.projectiles[0].angle)).toBeGreaterThan(0.2)
  })
})
