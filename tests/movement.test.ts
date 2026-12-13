import { afterEach, expect, it, vi } from 'vitest'
import { Camera, Y } from '../src/camera'
import { Input, keyCode } from '../src/input'
import { World } from '../src/sim'

afterEach(() => vi.unstubAllGlobals())
it.each([
  [734, 775],
  [500, 910],
  [1366, 768],
  [1920, 1080],
])('镜头在 %i × %i 的泉水和地图边界始终包含英雄', (width, height) => {
  vi.stubGlobal('innerWidth', width)
  vi.stubGlobal('innerHeight', height)
  const camera = new Camera()
  for (const x of [3, 0.53, 99.47, 97, 50]) {
    for (const y of [16, 0.53, 31.47]) {
      camera.follow({ x, y }, 1 / 60)
      const sx = width / 2 + (x - camera.x) * camera.scale
      const sy = height * 0.51 + (y - camera.y) * camera.scale * Y
      expect(sx).toBeGreaterThan(camera.scale * 1.3)
      expect(sx).toBeLessThan(width - camera.scale * 1.3)
      expect(sy).toBeGreaterThan(camera.scale * 3.2)
      expect(sy).toBeLessThan(height - camera.scale)
      expect(camera.point(sx, sy).x).toBeCloseTo(x)
      expect(camera.point(sx, sy).y).toBeCloseTo(y)
    }
  }
})
it('物理键优先，缺少 code 时也能移动；双键和失焦释放正确', () => {
  vi.stubGlobal('innerWidth', 734)
  vi.stubGlobal('innerHeight', 775)
  const world = new World(0)
  const input = new Input((a) => world.action(a), new Camera())
  input.key(keyCode({ code: 'KeyD', key: 'Process' }), true)
  input.key(keyCode({ code: '', key: 'W' }), true)
  world.step(0.2)
  expect(world.player.x).toBeGreaterThan(3)
  expect(world.player.y).toBeLessThan(world.player.home.y)
  input.key('ArrowRight', true)
  input.key(keyCode({ code: 'Unidentified', key: 'd' }), false)
  input.key('KeyW', false)
  const { x, y } = world.player
  world.step(0.2)
  expect(world.player.x).toBeGreaterThan(x)
  expect(world.player.y).toBeCloseTo(y)
  input.reset()
  const stopped = world.player.x
  world.step(0.2)
  expect(world.player.x).toBeCloseTo(stopped)
})

it('数字键、物理键和技能图标共用技能槽，仅由发起预览的键释放', () => {
  vi.stubGlobal('innerWidth', 1440)
  vi.stubGlobal('innerHeight', 900)
  const send = vi.fn()
  const input = new Input(send, new Camera())
  input.key('KeyQ', true)
  input.key(keyCode({ code: '', key: '1' }), true)
  input.key('KeyQ', false)
  expect(input.preview).toBe(0)
  input.key('Digit1', false)
  input.key('Numpad2', true)
  input.mouse(2, true)
  expect(input.steering).toBe(false)
  input.key('Numpad2', false)
  input.select(2)
  input.mouse(0, true)
  expect(send.mock.calls.map(([a]) => a).filter((a) => a.type === 'cast')).toEqual([
    { type: 'cast', index: 0 },
    { type: 'cast', index: 2 },
  ])
  expect(input.preview).toBe(-1)
})

it('右键移动不打断左键普攻，失焦停止移动和攻击', () => {
  vi.stubGlobal('innerWidth', 1440)
  vi.stubGlobal('innerHeight', 900)
  const world = new World(0)
  const camera = new Camera()
  camera.follow(world.player, 0.1)
  const actions = vi.spyOn(world, 'action')
  const input = new Input((a) => world.action(a), camera)
  input.mouse(0, true)
  input.mouse(2, true)
  input.aim(world.player)
  world.step(0.2)
  expect(world.player.x).toBeGreaterThan(3)
  input.mouse(2, false)
  expect(actions).toHaveBeenCalledWith({ type: 'attack', down: true })
  expect(actions).not.toHaveBeenCalledWith({ type: 'attack', down: false })
  input.mouse(2, true)
  input.reset()
  input.aim(world.player)
  expect(actions).toHaveBeenCalledWith({ type: 'attack', down: false })
  const stopped = world.player.x
  world.step(0.2)
  expect(world.player.x).toBeCloseTo(stopped)
})
