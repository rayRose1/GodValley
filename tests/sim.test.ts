import { describe, expect, it } from 'vitest'
import { BUSHES, HEROES, ITEMS, ROCKS, World, reduced, type Role } from '../src/sim'
import { dist } from '../src/sim/navigation'
import { pilot } from './pilot'

// 单技能测试隔离兵线和追击，复用正式世界、伤害与计时。整局测试只发送玩家动作。
function duel(role: Role = 0, range = 2) {
  const w = new World(role),
    p = w.player,
    v = w.heroes[3]
  p.x = 45
  p.y = 16
  v.x = 45 + range
  v.y = 16
  v.think = 60
  w.units = [p, v]
  w.heroes = [p, v]
  w.action({ type: 'aim', x: v.x, y: v.y })
  return { w, p, v }
}
describe('战斗与技能', () => {
  it('三职业属性、初始冷却及双方阵容', () => {
    for (const role of [0, 1, 2] as const) {
      const w = new World(role)
      const p = w.player,
        hero = HEROES[role]
      expect(w.heroes.map((h) => h.role)).toEqual([0, 1, 2, 0, 1, 2])
      expect([p.name, p.hp, p.def, p.atk, p.speed, p.range, p.rate]).toEqual([
        hero.name,
        hero.hp,
        hero.def,
        hero.atk,
        hero.speed,
        hero.range,
        hero.rate,
      ])
      expect(p.cd).toEqual([0, 0, 0])
    }
  })
  it('短按也触发普攻，前摇后结算，冷却内不会双击', () => {
    const { w, p, v } = duel()
    w.action({ type: 'attack', down: true })
    w.action({ type: 'attack', down: false })
    w.step(0.1)
    expect(v.hp).toBe(v.maxHp)
    w.action({ type: 'attack', down: true })
    w.step(0.4)
    expect(v.maxHp - v.hp).toBe(reduced(p.atk, v.def))
    expect(p.attackCd).toBeGreaterThan(0)
  })
  it('护甲双曲减伤与最低伤害', () => {
    expect(reduced(120, 0)).toBe(120)
    expect(reduced(120, 100)).toBe(60)
    expect(reduced(1, 500)).toBe(1)
  })
  it('扇形有方向、射程和真实冷却', () => {
    const { w, p, v } = duel(0, 6)
    w.action({ type: 'cast', index: 0 })
    expect(v.hp).toBe(v.maxHp)
    v.x = p.x + 2
    w.step(0.75)
    w.action({ type: 'cast', index: 0 })
    expect(v.hp).toBe(v.maxHp)
    w.step(3.3)
    w.action({ type: 'aim', x: p.x - 1, y: p.y })
    w.action({ type: 'cast', index: 0 })
    expect(v.hp).toBe(v.maxHp)
    w.step(4.05)
    w.action({ type: 'aim', x: v.x, y: v.y })
    w.action({ type: 'cast', index: 0 })
    expect(v.hp).toBeLessThan(v.maxHp)
  })
  it('冲锋穿过目标但每个目标只结算一次', () => {
    const { w, p, v } = duel(0, 3)
    w.action({ type: 'cast', index: 1 })
    w.step(0.4)
    expect(p.x).toBeCloseTo(50.4)
    expect(v.maxHp - v.hp).toBe(reduced(140, v.def))
  })
  it('天火预警后造成范围伤害', () => {
    const { w, v } = duel()
    w.action({ type: 'cast', index: 2 })
    expect(w.events[0].type).toBe('warn')
    w.step(0.4)
    expect(v.hp).toBe(v.maxHp)
    w.step(0.1)
    expect(v.maxHp - v.hp).toBe(reduced(475, v.def))
  })
  it('星辰飞弹只命中直线上的首个目标', () => {
    const { w, v } = duel(1, 4)
    const second = new World().heroes[4]
    second.x = 52
    second.y = 16
    second.think = 1
    w.units.push(second)
    w.action({ type: 'cast', index: 0 })
    w.step(0.1)
    expect(w.projectiles).toHaveLength(1)
    expect(v.hp).toBe(v.maxHp)
    w.step(0.7)
    expect(v.hp).toBeLessThan(v.maxHp)
    expect(second.hp).toBe(second.maxHp)
    expect(w.projectiles).toHaveLength(0)
  })
  it('寒冰领域多段伤害与减速结束', () => {
    const { w, v } = duel(1, 5)
    w.action({ type: 'cast', index: 1 })
    w.step(0.5)
    expect(v.slow).toBeGreaterThan(0)
    w.step(3.2)
    expect(v.maxHp - v.hp).toBe(6 * reduced(41, v.def))
    expect(v.slow).toBe(0)
    expect(w.zones).toHaveLength(0)
  })
  it('星陨远距离瞄准会截断，预警期间可离开', () => {
    const { w, p, v } = duel(1, 8)
    w.action({ type: 'aim', x: 100, y: 16 })
    w.action({ type: 'cast', index: 2 })
    expect(w.zones[0].x).toBe(p.x + HEROES[1].skills[2].range)
    v.x = p.x + 4
    w.step(0.9)
    expect(v.hp).toBe(v.maxHp)
  })
  it('穿透箭贯穿两个单位，不会重复命中', () => {
    const { w, v } = duel(2, 3)
    const second = new World().heroes[4]
    second.x = 52
    second.y = 16
    second.think = 1
    w.units.push(second)
    w.action({ type: 'cast', index: 0 })
    w.step(0.7)
    for (const target of [v, second]) expect(target.maxHp - target.hp).toBe(reduced(230, target.def))
  })
  it('风羽位移不造成冲锋伤害', () => {
    const { w, p, v } = duel(2, 2)
    w.action({ type: 'cast', index: 1 })
    w.step(0.3)
    expect(p.x).toBeGreaterThan(v.x)
    expect(v.hp).toBe(v.maxHp)
  })
  it('苍穹箭雨持续六段', () => {
    const { w, v } = duel(2, 5)
    w.action({ type: 'cast', index: 2 })
    w.step(3.1)
    expect(v.maxHp - v.hp).toBe(6 * reduced(95, v.def))
  })
})
describe('生命与成长', () => {
  it('击杀、助攻、死亡清除普攻前摇，死亡期禁用技能并按时复活', () => {
    const { w, p, v } = duel()
    const ally = new World().heroes[2]
    w.damage(ally, v, 100)
    w.attack(v, p)
    w.damage(p, v, 5000)
    w.damage(p, v, 5000)
    expect(v.anim).toBe('death')
    expect(w.cast(v, 0, p)).toBe(false)
    expect([p.kills, v.deaths, ally.assists]).toEqual([1, 1, 1])
    expect(w.score).toEqual([1, 0])
    expect(p.gold).toBeGreaterThan(400)
    expect(ally.gold).toBeGreaterThan(400)
    expect(p.level).toBe(2)
    const wait = v.respawn
    w.step(wait - 0.1)
    expect(v.hp).toBe(0)
    expect(p.hp).toBe(p.maxHp)
    w.step(0.2)
    expect(v.hp).toBe(v.maxHp)
    expect(w.events.some((e) => e.type === 'spawn' && e.id === v.id && e.x === v.home.x)).toBe(true)
    expect(dist(v, v.home)).toBeLessThan(1)
  })
  it('回城受击中断，二次引导后返回泉水并恢复', () => {
    const { w, p, v } = duel()
    w.action({ type: 'recall' })
    w.step(0.2)
    w.damage(v, p, 600)
    expect(p.recall).toBe(0)
    w.action({ type: 'recall' })
    w.step(4.1)
    expect(p.x).toBe(p.home.x)
    expect(p.hp).toBeLessThan(p.maxHp)
    w.step(3)
    expect(p.hp).toBe(p.maxHp)
  })
  it('六件基础装备各自生效，拒绝缺钱、重复与越界购买', () => {
    const { w, p } = duel()
    w.action({ type: 'buy', index: 0 })
    expect(p.items).toHaveLength(0)
    p.reward(4000, 0)
    const stats = () => [p.atk, p.def, p.maxHp, p.speed, p.rate, p.power]
    for (const [i, item] of ITEMS.slice(0, 6).entries()) {
      const old = stats(),
        gold = p.gold
      w.action({ type: 'buy', index: i })
      w.action({ type: 'buy', index: i })
      expect(stats()[i]).toBeGreaterThan(old[i])
      expect(p.gold).toBe(gold - item.price)
    }
    w.action({ type: 'buy', index: -1 })
    expect(p.items).toHaveLength(6)
  })
  it('升级有上限，死亡时升级和购入长生玉都不会提前复活', () => {
    const { w, p, v } = duel()
    w.damage(v, p, 9000)
    p.reward(1000, 20000)
    w.action({ type: 'buy', index: 2 })
    expect(p.level).toBe(12)
    expect(p.hp).toBe(0)
  })
})
describe('地图与系统', () => {
  it('兵线定时生成、推进、交战，AI 可消费', () => {
    const w = new World()
    w.step(2.2)
    const soldiers = w.units.filter((v) => v.soldier)
    expect(soldiers).toHaveLength(8)
    expect(new Set(soldiers.map((v) => v.kind))).toEqual(new Set(['melee', 'ranged']))
    const x = soldiers[0].x
    w.step(4)
    expect(soldiers[0].x).toBeGreaterThan(x)
    expect(w.heroes.filter((h) => h.items.length)).toHaveLength(5)
    w.step(15)
    expect(soldiers.some((v) => v.hp < v.maxHp)).toBe(true)
    expect(w.units.some((v) => v.soldier && !soldiers.includes(v))).toBe(true)
  })
  it('防御塔自动锁定攻击入侵者，内塔和水晶受保护', () => {
    const w = new World()
    const p = w.player
    p.x = 59
    p.y = 16
    expect(w.buildings.filter((b) => b.team === 1).map((b) => b.protected)).toEqual([false, true, true])
    w.step(0.85)
    expect(w.events.some((e) => e.type === 'tower' && e.value === p.id)).toBe(true)
    expect(p.hp).toBeLessThan(p.maxHp)
  })
  it('野怪追击、脱战归巢、奖励与定时刷新', () => {
    const w = new World()
    const wolf = w.units.find((v) => v.kind === 'wolf')!
    const p = w.player
    p.x = wolf.x - 3
    p.y = wolf.y
    w.step(1)
    expect(wolf.state).toBe('hunt')
    expect(p.hp).toBeLessThan(p.maxHp)
    p.x = 5
    w.step(1.2)
    expect(dist(wolf, wolf.home)).toBeLessThan(0.4)
    const gold = p.gold
    w.damage(p, wolf, 4000)
    expect(p.gold).toBe(gold + 135)
    expect(wolf.respawn).toBe(30)
    w.step(30.2)
    expect(wolf.hp).toBe(wolf.maxHp)
  })
  it('草丛隐藏，邻近敌人和攻击均显形', () => {
    const { w, p, v } = duel()
    const b = BUSHES[0]
    p.x = b.x
    p.y = b.y
    w.step(0.1)
    expect(p.hidden).toBe(true)
    v.x = b.x - 2
    v.y = b.y
    w.step(0.1)
    expect(p.hidden).toBe(false)
    v.x = 50
    w.action({ type: 'cast', index: 0 })
    w.step(0.2)
    expect(p.hidden).toBe(false)
    w.step(2)
    expect(p.hidden).toBe(true)
  })
  it('硬碰撞、边界及正面绕塔', () => {
    const w = new World(1),
      p = w.player
    w.action({ type: 'move', x: 1, y: 0 })
    w.step(3)
    expect(p.x).toBeGreaterThan(14)
    const b = ROCKS[0]
    p.x = b.x - b.r - 1
    p.y = b.y
    w.step(0.5)
    expect(p.x).toBeCloseTo(b.x - b.r - p.r)
    w.action({ type: 'move', x: -1, y: 0 })
    w.step(1.2)
    expect(p.x).toBeGreaterThanOrEqual(p.r)
  })
  it('固定步进可重复，重建世界清除全部对局状态', () => {
    const a = new World(),
      b = new World()
    a.step(12)
    for (let i = 0; i < 360; i++) b.step(1 / 30)
    expect(a.heroes.map((h) => [h.hp, h.state, h.x])).toEqual(b.heroes.map((h) => [h.hp, h.state, h.x]))
    const clean = new World()
    expect(clean.time).toBe(0)
    expect(clean.score).toEqual([0, 0])
    expect(clean.events).toHaveLength(0)
    expect(clean.projectiles).toHaveLength(0)
    expect(clean.zones).toHaveLength(0)
    expect(clean.heroes.every((h) => h.items.length === 0)).toBe(true)
  })
  it.each(['idle', 'pilot'])(
    '完整对局 %s 必须依次拆两塔和水晶，验证 AI 状态及结算冻结',
    (mode) => {
      const w = new World(1)
      const states = new Set<string>()
      const destroyed: number[] = []
      for (let tick = 0; tick < 9000 && w.winner === null; tick++) {
        if (mode === 'pilot') for (const action of pilot(w)) w.action(action)
        w.step(0.1)
        for (const h of w.heroes) if (h !== w.player) states.add(h.state)
        for (const e of w.events) if (e.type === 'collapse' || e.type === 'crystal') destroyed.push(e.x)
        w.events.length = 0
      }
      expect(w.winner).not.toBeNull()
      expect(destroyed.filter((x) => (w.winner === 0 ? x > 50 : x < 50))).toEqual(
        w.winner === 0 ? [64, 78, 92] : [36, 22, 8],
      )
      for (const s of ['advance', 'fight', 'clear', 'retreat', 'siege', 'kite'])
        expect(states.has(s)).toBe(true)
      const time = w.time
      w.action({ type: 'cast', index: 0 })
      w.step(5)
      expect(w.time).toBe(time)
      expect(w.events).toHaveLength(0)
    },
    15000,
  )
})
