import { expect, test, vi } from 'vitest'
import { Effects } from '../src/effects'
import { objectiveMap } from '../src/river'
import { World } from '../src/sim'
import { buffed, contestBoss, isBoss } from '../src/sim/objective'
import { Actor } from '../src/sim/unit'
import { eventVisible, lit, unitVisible } from '../src/sim/vision'
import * as sprites from '../src/sprites'

test('队友、兵线和防御塔共享视野；阵亡单位不照亮，草丛仍隐藏敌方英雄和飘字', () => {
  const w = new World()
  const ally = w.heroes[1]
  const enemy = w.heroes.find((h) => h.team === 1)!
  Object.assign(enemy, { x: 50, y: 16 })
  w.emit(enemy, 'damage', 0, 120)
  expect(eventVisible(w, w.events[0])).toBe(false)
  expect(unitVisible(w, enemy)).toBe(false)
  expect(unitVisible(w, enemy, 1)).toBe(true)
  Object.assign(ally, { x: 48, y: 12 })
  expect(unitVisible(w, enemy)).toBe(true)
  expect(eventVisible(w, w.events[0])).toBe(true)
  enemy.hidden = true
  expect(unitVisible(w, enemy)).toBe(false)
  expect(eventVisible(w, w.events[0])).toBe(false)
  ally.hp = 0
  expect(lit(w, enemy)).toBe(false)
  expect(lit(w, { x: 46, y: 16 })).toBe(true)
  const creep = new Actor(100, 'melee', 0, 0, 43, 16)
  w.units.push(creep)
  expect(lit(w, enemy)).toBe(true)
  creep.x -= 0.01
  expect(lit(w, enemy)).toBe(false)
  expect(unitVisible(w, w.boss!)).toBe(false)
})

test('训练和验证切片不生成玄曜、不启用战争迷雾', () => {
  for (const w of [new World(3, false, 1, undefined, true), new World(0, true)]) {
    expect(w.boss).toBeUndefined()
    expect(w.units.some(isBoss)).toBe(false)
    expect(lit(w, { x: 97, y: 29 })).toBe(true)
  }
})

test('玄曜首刷 70 秒，击败后 90 秒刷新，下一轮生命提高、位置重置', () => {
  const w = new World()
  const boss = w.boss!
  expect(w.units.filter(isBoss)).toEqual([boss])
  expect(boss.respawn).toBe(70)
  expect(boss.alive).toBe(false)
  boss.respawn = 0.1
  w.step(5 / 60)
  expect(boss.alive).toBe(false)
  w.step(1 / 60)
  expect(boss.hp).toBe(2750)
  boss.x += 2
  w.damage(w.player, boss, 9999)
  expect(boss.respawn).toBe(90)
  expect(w.events.filter((e) => e.type === 'bossClaim')).toHaveLength(1)
  boss.respawn = 0.1
  w.step(0.1)
  expect(boss.hp).toBe(3200)
  expect(boss.x).toBe(boss.home.x)
  expect(w.events.filter((e) => e.type === 'bossReady')).toHaveLength(2)
})

test('最后一击决定阵营奖励，阵亡队友同享，增伤仅限英雄并按模拟时间失效', () => {
  const w = new World()
  const boss = w.boss!
  const rivals = w.heroes.filter((h) => h.team === 1)
  rivals[1].hp = 0
  boss.hp = boss.maxHp
  w.damage(w.player, boss, 500)
  w.damage(rivals[0], boss, 9999)
  expect(w.events.find((e) => e.type === 'bossClaim')?.value).toBe(1)
  for (const h of rivals) expect([h.gold, h.xp]).toEqual([500, 110])
  expect(w.player.gold).toBe(400)
  expect(buffed(w, 0)).toBe(false)
  expect(buffed(w, 1)).toBe(true)
  expect(buffed(w, 2)).toBe(false)
  expect(w.score).toEqual([0, 0])
  const dummy = new Actor(105, 'wolf', 2, 0, 50, 15)
  dummy.def = 0
  w.damage(rivals[2], dummy, 100)
  expect(dummy.maxHp - dummy.hp).toBe(112)
  w.damage(new Actor(106, 'ranged', 1, 0, 50, 14), dummy, 100)
  expect(dummy.maxHp - dummy.hp).toBe(212)
  w.time = 45
  expect(buffed(w, 1)).toBe(false)
  w.damage(rivals[2], dummy, 100)
  expect(dummy.maxHp - dummy.hp).toBe(312)
})

test('仅一名 AI 在安全时争夺，塔前有敌兵时回防，决胜期不再离队', () => {
  const w = new World()
  const boss = w.boss!
  const base = w.buildings[0]
  const archer = w.heroes[2]
  boss.hp = boss.maxHp
  expect(contestBoss(w, archer, base)).toBe(false)
  Object.assign(archer, { x: 46, y: 13 })
  Object.assign(w.heroes[1], { x: 47, y: 13 })
  expect(contestBoss(w, w.heroes[1], base)).toBe(false)
  expect(contestBoss(w, archer, base)).toBe(true)
  expect(archer.target).toBe(boss.id)
  const attacker = new Actor(102, 'melee', 1, 0, base.x + 5, base.y)
  w.units.push(attacker)
  expect(contestBoss(w, archer, base)).toBe(false)
  attacker.hp = 0
  w.time = 300
  expect(contestBoss(w, archer, base)).toBe(false)
})

function canvas() {
  const fills = vi.fn()
  const drawImage = vi.fn()
  const labels: string[] = []
  const gradient = () => ({ addColorStop() {} })
  const pen = new Proxy(
    {
      canvas: { width: 1366, height: 768 },
      getTransform: () => ({ a: 1, d: 1, e: 0, f: 0 }),
      createRadialGradient: gradient,
      createLinearGradient: gradient,
      fill: fills,
      fillRect: fills,
      stroke: fills,
      drawImage,
      fillText: (t: string) => labels.push(t),
      globalAlpha: 1,
      arc: (_x: number, _y: number, r: number) => {
        if (!(r >= 0 && Number.isFinite(r))) throw new Error('圆弧半径无效')
      },
    },
    { get: (obj, key) => Reflect.get(obj, key) ?? (() => {}) },
  ) as unknown as CanvasRenderingContext2D
  return { pen, fills, drawImage, labels }
}

test('小地图公开首领刷新和增益倒计时，不显示首领真实血量', () => {
  const w = new World()
  const { pen, labels } = canvas()
  objectiveMap(pen, w)
  expect(labels).toEqual(['70'])
  w.boss!.hp = 100
  w.damage(w.player, w.boss!, 9999)
  objectiveMap(pen, w)
  expect(labels.slice(1)).toEqual(['90', '✦ 45'])
})

test('敌方区域、弹道、护盾、回城与飘字随共享视野出现和消失', () => {
  const w = new World()
  const enemy = w.heroes.find((h) => h.team === 1 && h.role === 1)!
  w.cast(enemy, 2, enemy)
  w.shoot(enemy, 'missile', 10, 120)
  enemy.shield = 120
  enemy.recall = 2
  w.emit(enemy, 'damage', 0, 44)
  const fx = new Effects()
  for (const event of w.events) fx.add(event)
  const frame = () => {
    const c = canvas()
    fx.draw(c.pen, w, 0.01, false)
    fx.draw(c.pen, w, 0.01, true)
    fx.labels(c.pen, w, [])
    return c
  }
  expect(frame().fills).not.toHaveBeenCalled()
  expect(frame().labels).toEqual([])
  const ally = w.heroes[1]
  Object.assign(ally, { x: enemy.x - 6, y: enemy.y })
  expect(frame().fills).toHaveBeenCalled()
  expect(frame().labels).toEqual(['44'])
  ally.hp = 0
  expect(frame().fills).not.toHaveBeenCalled()
})

test('身外化身三段落棒与命中帧同步，三名分身共用孙悟空图集', () => {
  const w = new World(3)
  const img = {} as HTMLImageElement
  const texture = vi.spyOn(sprites, 'texture').mockReturnValue(img)
  try {
    w.cast(w.player, 2, w.player)
    const fx = new Effects()
    for (const dt of [0.25, 0.5, 0.5]) {
      w.step(dt)
      const c = canvas()
      fx.draw(c.pen, w, 0.01, false)
      fx.draw(c.pen, w, 0.01, true)
      expect(c.drawImage).toHaveBeenCalledTimes(3)
      const frames = c.drawImage.mock.calls.map(([, x, y]) => (y / 256) * 4 + x / 256)
      expect(frames.sort((a, b) => a - b)).toEqual([1, 1, 10])
    }
    expect(texture).toHaveBeenCalledWith('wu')
    expect(w.events.filter((e) => e.type === 'cloneHit').map((e) => e.value)).toEqual([1, 2, 3])
    w.step(0.25)
    expect(w.zones).toHaveLength(0)
  } finally {
    texture.mockRestore()
  }
})

test('三位新英雄在流畅档保留各技能的视觉提示', () => {
  for (const role of [3, 4, 5] as const) {
    for (const index of [0, 1, 2]) {
      const w = new World(role)
      expect(w.cast(w.player, index, { x: 7, y: 16 })).toBe(true)
      w.step(0.1)
      const c = canvas()
      const fx = new Effects()
      fx.detail = false
      for (const event of w.events) fx.add(event)
      fx.draw(c.pen, w, 0.1, false)
      fx.draw(c.pen, w, 0.1, true)
      expect(c.fills).toHaveBeenCalled()
    }
  }
})
