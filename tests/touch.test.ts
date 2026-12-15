import { afterEach, expect, it, vi } from 'vitest'
import { Y } from '../src/camera'
import { HEROES, World, type Role } from '../src/sim'
import { dist } from '../src/sim/navigation'
import { Actor } from '../src/sim/unit'
import { selectTarget } from '../src/target'
import { direction, TouchInput } from '../src/touch'

afterEach(() => vi.unstubAllGlobals())

it('摇杆补偿镜头纵深，360 个方向等速，零向量停步', () => {
  expect(direction(0, 0)).toEqual({ x: 0, y: 0 })
  for (let i = 0; i < 360; i++) {
    const a = (i * Math.PI) / 180
    const d = direction(240 * Math.cos(a), 240 * Math.sin(a))
    expect(Math.hypot(d.x, d.y)).toBeCloseTo(1)
    expect(Math.cos(Math.atan2(d.y * Y, d.x) - a)).toBeCloseTo(1)
  }
})

it('智能普攻优先级、目标黏性、技能过滤和目标失效', () => {
  const p = new Actor(1, 'hero', 0, 1, 50, 16)
  const first = new Actor(2, 'hero', 1, 0, 55, 16)
  const second = new Actor(3, 'hero', 1, 0, 55.5, 16)
  const soldier = new Actor(4, 'melee', 1, 0, 51, 16)
  const tower = new Actor(5, 'tower', 1, 0, 56, 16)
  const wolf = new Actor(6, 'wolf', 2, 0, 53, 17)
  const core = new Actor(7, 'core', 1, 0, 57, 16)
  core.protected = true
  const units = [first, second, soldier, tower, wolf, core, p]
  const auto = () => selectTarget(p, units, 'auto')
  expect(auto()).toBe(first)
  second.hp = 1
  expect(auto()).toBe(second)
  p.target = second.id
  second.hp = second.maxHp
  expect(auto()).toBe(second)
  expect(selectTarget(p, units, 'creep')).toBe(soldier)
  expect(selectTarget(p, units, 'siege')).toBe(tower)
  first.hidden = true
  second.hp = 0
  expect(auto()).toBe(soldier)
  soldier.x = 90
  expect(auto()).toBe(tower)
  expect(selectTarget(p, units, 'auto', HEROES[p.role].skills[0])).toBe(wolf)
  tower.hp = 0
  expect(auto()).toBe(wolf)
  core.protected = false
  expect(auto()).toBe(core)
})

// 仅替代 DOM 几何与捕获接口。浏览器事件派发由 Playwright 另测。
function controls(role: Role = 1, stick: 'fixed' | 'floating' = 'fixed') {
  vi.stubGlobal('innerWidth', 844)
  vi.stubGlobal('innerHeight', 390)
  const w = new World(role)
  const p = w.player
  const send = vi.fn((a: Parameters<World['action']>[0]) => w.action(a))
  const input = new TouchInput(w, send, { stick, sensitivity: 100 }, vi.fn())
  const nodes = new Map<string, ReturnType<typeof node>>()
  function node(id: string, left: number, top: number, width: number, skill?: number) {
    return {
      id,
      dataset: { skill },
      style: {} as CSSStyleDeclaration,
      classList: { add: vi.fn(), remove: vi.fn(), toggle: vi.fn() },
      getBoundingClientRect: () => ({ left, top, width, height: width }),
      setPointerCapture: vi.fn(),
      hasPointerCapture: () => true,
      releasePointerCapture: vi.fn(),
      querySelector: (key: string): unknown => nodes.get(key),
      closest: (key: string): unknown => (key === '#hud' ? nodes.get(key) : nodes.get('#' + id)),
    }
  }
  const knob = node('knob', 0, 0, 36)
  const base = node('stick', 40, 220, 120)
  const elements = [
    node('hud', 0, 0, 844),
    node('cancel', 670, 70, 60),
    node('stickZone', 0, 170, 200),
    base,
    knob,
    node('attack', 740, 290, 80),
    ...[0, 1, 2].map((i) => node('skill' + i, 600, 260, 60, i)),
  ]
  for (const el of elements) nodes.set('#' + el.id, el)
  const finger = (pointerId: number, clientX: number, clientY: number, target = '') =>
    ({
      pointerId,
      clientX,
      clientY,
      target: nodes.get('#' + target),
      button: 0,
      preventDefault: vi.fn(),
    }) as unknown as PointerEvent
  return { input, w, p, finger, knob, base, send }
}

it.each(['fixed', 'floating'] as const)('%s 摇杆死区、超出半径、指针取消、技能跨区和松手', (mode) => {
  const { input, w, p, finger, knob, base } = controls(1, mode)
  const x = mode === 'fixed' ? 100 : 155
  input.down(finger(11, x, 280, 'stickZone'))
  if (mode === 'floating') expect(base.style.left).toBe('140px')
  input.move(finger(11, x + 2, 280))
  w.step(0.1)
  expect(p.x).toBe(3)
  input.move(finger(11, x + 200, 280))
  expect(parseFloat(knob.style.translate)).toBeCloseTo(43.2)
  input.down(finger(19, 630, 290, 'skill1'))
  input.move(finger(19, 700, 100))
  expect(input.invalid).toBe(true)
  input.up(finger(19, 700, 100))
  expect(p.cd[1]).toBe(0)
  expect(input.preview).toBe(-1)
  w.step(0.1)
  expect(p.x).toBeGreaterThan(3)
  input.down(finger(21, 630, 290, 'skill1'))
  input.move(finger(21, 100, 280))
  input.cancel(finger(11, 0, 0))
  expect(knob.style.translate).toBe('')
  expect(input.preview).toBe(1)
  const stopped = p.x
  w.step(0.1)
  expect(p.x).toBe(stopped)
  input.up(finger(21, 100, 280))
  expect(w.zones).toHaveLength(1)
  expect(dist(p, w.zones[0])).toBeCloseTo(8)
})

it('目标失效、触点取消、出屏或重置都不会施法', () => {
  const { input, p, w, finger } = controls()
  const skill = finger(2, 630, 290, 'skill0')
  const enemy = w.heroes[3]
  enemy.x = 6
  input.down(skill)
  expect(input.invalid).toBe(false)
  enemy.hidden = true
  input.up(skill)
  for (const op of ['cancel', 'outside', 'reset']) {
    input.down(skill)
    input.move(finger(2, 690, 290))
    if (op === 'cancel') input.cancel(skill)
    else if (op === 'outside') input.move(finger(2, 845, 290))
    else input.reset()
    input.up(finger(2, 690, 290))
    expect(input.preview).toBe(-1)
  }
  expect(p.cd[0]).toBe(0)
  expect(w.projectiles).toHaveLength(0)
})

it.each([0, 1, 2] as const)('英雄 %i 的三个技能均经过同一指令入口，每触点只触发一次', (role) => {
  for (const i of [0, 1, 2]) {
    const { input, p, w, finger, send } = controls(role)
    w.heroes[3].x = 5
    const e = finger(3, 630, 290, 'skill' + i)
    input.down(e)
    input.up(e)
    input.up(e)
    expect(p.cd[i]).toBe(HEROES[role].skills[i].cd)
    expect(send.mock.calls.filter(([a]) => a.type === 'cast')).toHaveLength(1)
  }
})

it('长按以原攻速攻击，瞄准不会抢夺普攻目标，取消后停攻', () => {
  const { input, p, w, finger } = controls()
  const foe = w.heroes[3]
  foe.x = 7
  w.units = [p, foe]
  w.buildings = []
  input.down(finger(4, 780, 320, 'attack'))
  input.down(finger(7, 630, 290, 'skill1'))
  input.move(finger(7, 500, 290))
  w.step(2.1)
  expect(p.target).toBe(foe.id)
  input.cancel(finger(4, 780, 320))
  expect(input.preview).toBe(1)
  w.step(2)
  expect(w.events.filter((e) => e.id === p.id && e.type === 'bolt')).toHaveLength(3)
})

it('长按时原目标死亡，下一次普攻自动选择同射程内的可见敌人', () => {
  const { input, w, p, finger } = controls(2)
  const first = new Actor(31, 'melee', 1, 0, 7, p.y)
  const second = new Actor(32, 'ranged', 1, 0, 8, p.y)
  first.hp = 1
  w.units = [p, first, second]
  w.buildings = []
  // 静止的单位只用于选择测试。击杀仍由正常普攻的前摇、飞行和结算完成。
  for (const u of [first, second]) u.think = 20
  input.down(finger(6, 780, 320, 'attack'))
  w.step(1.25)
  expect(first.alive).toBe(false)
  expect(second.hp).toBeLessThan(second.maxHp)
  expect(w.events.filter((e) => e.id === p.id && e.type === 'bow').map((e) => e.value)).toEqual([31, 32])
})

it('阵亡立即放弃瞄准和持续输入，复活后老触点不能施法', () => {
  const { input, p, w, finger } = controls(1)
  const cast = finger(3, 630, 290, 'skill1')
  input.down(finger(1, 100, 280, 'stickZone'))
  input.move(finger(1, 150, 280))
  input.down(finger(2, 780, 320, 'attack'))
  input.down(cast)
  input.move(finger(3, 580, 290))
  w.damage(w.heroes[3], p, 5000)
  input.aim()
  expect(input.preview).toBe(-1)
  w.step(p.respawn + 0.1)
  input.up(finger(3, 580, 290))
  expect(p.alive).toBe(true)
  expect(p.moving).toBe(false)
  expect(p.cd[1]).toBe(0)
  expect(w.zones.filter((z) => z.owner === p)).toHaveLength(0)
})

it('锁定英雄优先于近处残血敌人，手动拖动仍以落点为准', () => {
  const { input, p, w, finger } = controls(1)
  const close = w.heroes[3],
    locked = w.heroes[4]
  Object.assign(close, { x: p.x + 1, y: p.y, hp: 1 })
  Object.assign(locked, { x: p.x + 6, y: p.y + 1 })
  w.action({ type: 'lock', id: locked.id })
  const e = finger(2, 630, 290, 'skill1')
  input.down(e)
  expect(dist(w.aim, locked)).toBeLessThan(1e-6)
  input.move(finger(2, 550, 290))
  expect(w.aim.x).toBeLessThan(p.x)
  input.cancel(e)
  input.down(e)
  input.up(e)
  expect(dist(w.zones[0], locked)).toBeLessThan(1e-6)
})

it('轻点技能衔接保留最初落点，同时允许目标进入草丛后解锁', () => {
  const { input, p, w, finger } = controls(1)
  const foe = w.heroes[3]
  Object.assign(foe, { x: p.x + 4, y: p.y })
  w.action({ type: 'lock', id: foe.id })
  const first = finger(1, 630, 290, 'skill0')
  input.down(first)
  input.up(first)
  w.step(0.1)
  const second = finger(2, 630, 290, 'skill1')
  input.down(second)
  const { x, y } = w.aim
  input.up(second)
  expect(p.cd[1]).toBe(0)
  foe.hidden = true
  expect(w.focusTarget()).toBeUndefined()
  input.aim()
  w.step(0.25)
  expect(p.cd[1]).toBeGreaterThan(0)
  expect(
    dist(
      w.zones.find((z) => z.owner === p)!,
      { x, y },
    ),
  ).toBeLessThan(1e-6)
})
