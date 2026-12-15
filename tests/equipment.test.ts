import { describe, expect, it } from 'vitest'
import { World, type Role } from '../src/sim'
import { ITEMS, PLANS, SLOTS, nextItem, priceOf, resale } from '../src/sim/equipment'
import { quickBuy, shop, shopAction, shopPlan } from '../src/shop'

const fighter = (role: Role = 0) => {
  const w = new World(role)
  w.player.reward(20000, 900)
  return w
}
function stats({ player: p }: World) {
  return [p.atk, p.def, p.maxHp, p.speed, p.rate, p.power]
}

describe('三期装备交易', () => {
  it('18 件成装直购与升级总价、属性相同，互斥、售出和返还正确', () => {
    expect(ITEMS).toHaveLength(24)
    for (const [i, item] of ITEMS.entries()) expect(resale(i) * 10).toEqual(item.price * 7)
    const baseline = stats(fighter())
    for (let i = SLOTS; i < ITEMS.length; i++) {
      const w = fighter(),
        direct = fighter()
      const p = w.player
      const base = i % SLOTS
      const balance = p.gold
      w.action({ type: 'buy', index: base })
      const basic = stats(w)
      expect(priceOf(i, p.items)).toBe(ITEMS[i].price - ITEMS[base].price)
      w.action({ type: 'buy', index: i })
      direct.action({ type: 'buy', index: i })
      expect(p.items).toEqual([i])
      expect(stats(w)).toEqual(stats(direct))
      expect(stats(w)).not.toEqual(basic)
      expect(p.gold).toBe(balance - ITEMS[i].price)
      for (const branch of [0, 1, 2, 3]) w.action({ type: 'buy', index: branch * SLOTS + base })
      expect(p.items).toEqual([i])
      w.action({ type: 'sell', index: i })
      w.action({ type: 'sell', index: i })
      expect(stats(w)).toEqual(baseline)
      expect(p.items).toEqual([])
      expect(p.earned).toBe(balance)
      expect(p.gold).toBe(balance - ITEMS[i].price + resale(i))
    }
  })
  it('升阶缺金不会丢失原件，生命按比例换算，死亡时交易不能复活', () => {
    const w = new World()
    const p = w.player
    p.hp *= 0.27
    p.reward(ITEMS[14].price - p.gold - 1, 0)
    expect(p.buy(2)).toBe(true)
    expect(p.buy(14)).toBe(false)
    expect(p.items).toEqual([2])
    p.reward(1, 0)
    expect(p.buy(14)).toBe(true)
    expect(p.hp / p.maxHp).toBeCloseTo(0.27)
    expect(p.gold).toBe(0)
    expect(p.sell(14)).toBe(true)
    expect(p.hp / p.maxHp).toBeCloseTo(0.27)
    p.hp = 0
    expect(p.buy(2)).toBe(true)
    expect(p.sell(2)).toBe(true)
    expect(p.hp).toBe(0)
  })
  it('各职业所有方案均能填满六槽、逐个升阶，无重复购买或跨系覆盖', () => {
    for (const role of [0, 1, 2] as const) {
      const builds = new Set<string>()
      for (const [plan, { gear }] of PLANS[role].entries()) {
        const w = fighter(role)
        const p = w.player
        for (let n = 0; n < 12; n++) {
          const i = nextItem(role, p.items, plan)
          expect(i).toBeDefined()
          expect(p.buy(i!)).toBe(true)
          expect(p.items.length).toBeLessThanOrEqual(SLOTS)
        }
        expect(nextItem(role, p.items, plan)).toBeUndefined()
        expect(new Set(p.items)).toEqual(new Set(gear))
        builds.add(p.items.slice().sort().join())
      }
      expect(builds.size).toBe(3)
    }
  })
  it('商店预购只影响本局，补差价可触发快捷购买，购买同系成装后清除', () => {
    const w = new World()
    const p = w.player
    expect(shopAction(w, 'tier1')).toBe(true)
    expect(shop(w)).toContain('data-a="reserve9"')
    expect(shopAction(w, 'reserve9')).toBe(true)
    expect(quickBuy(w)).toBeUndefined()
    expect(p.buy(3)).toBe(true)
    p.reward(ITEMS[9].price - 400, 0)
    expect(quickBuy(w)).toBe(9)
    expect(shopAction(w, 'reserve9')).toBe(true)
    expect(quickBuy(w)).toBeUndefined()
    shopAction(w, 'reserve9')
    shopAction(w, 'plan2')
    expect(shopPlan(w)).toBe(2)
    expect(shopPlan(fighter())).toBe(0)
    expect(quickBuy(fighter())).toBeUndefined()
    expect(p.buy(15)).toBe(true)
    expect(quickBuy(w)).toBeUndefined()
    expect(p.sell(15)).toBe(true)
    p.reward(1000, 0)
    expect(quickBuy(w)).toBeUndefined()
  })
})
