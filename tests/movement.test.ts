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
