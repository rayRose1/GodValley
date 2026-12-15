import { expect, test } from 'vitest'
import { Effects } from '../src/effects'
import { placeLabel, type Bounds, type Offset } from '../src/labels'
import { World } from '../src/sim'

test('连续飘字避开血条和相邻数字，列位置稳定且不会跳回原位', () => {
  const offsets: Offset[] = []
  for (let frame = 0; frame < 45; frame++) {
    const occupied: Bounds[] = [{ x: frame / 45, y: 2, w: 1.43, h: 0.48 }]
    for (let i = 0; i < 20; i++) {
      const box = { x: (i % 3) * 0.26, y: 2.48 - frame / 45, w: i % 2 ? 0.39 : 0.61, h: 0.29 }
      const previous = offsets[i]
      const next = placeLabel(occupied, box, previous)
      if (previous) {
        expect(next.dx).toBe(previous.dx)
        expect(next.lift).toBeGreaterThanOrEqual(previous.lift)
      }
      const overlaps = occupied.some(
        (b) => b !== box && Math.abs(b.x - box.x) < b.w + box.w && Math.abs(b.y - box.y) < b.h + box.h,
      )
      expect(overlaps).toBe(false)
      offsets[i] = next
    }
  }
})

test('流畅档减少星陨、预警和穿透箭的绘制，保留预警、合并金币与独立伤害', () => {
  const w = new World(2)
  const enemy = w.heroes.find((h) => h.team === 1 && h.role === 1)!
  Object.assign(enemy, { x: w.player.x + 4, y: w.player.y })
  w.cast(enemy, 2, enemy)
  w.shoot(w.player, 'pierce', 11, 120)
  w.emit(w.player, 'gold', 0, 44)
  w.emit(w.player, 'gold', 0, 21)
  w.emit(w.player, 'star', 3.8)
  w.emit(w.player, 'damage', 0, 123)
  w.emit(w.player, 'damage', 0, 56)
  const before = structuredClone(w.events)
  const draw = (detail: boolean) => {
    const fx = new Effects()
    fx.detail = detail
    for (const e of w.events) fx.add(e)
    let fills = 0,
      strokes = 0
    const labels: string[] = []
    const gradient = () => ({ addColorStop() {} })
    const pen = new Proxy(
      {
        canvas: { width: 1366, height: 768 },
        getTransform: () => ({ a: 1, d: 1, e: 0, f: 0 }),
        createRadialGradient: gradient,
        createLinearGradient: gradient,
        fill: () => fills++,
        stroke: () => strokes++,
        fillText: (text: string) => labels.push(text),
        globalAlpha: 1,
      },
      { get: (obj, key) => Reflect.get(obj, key) ?? (() => {}) },
    ) as unknown as CanvasRenderingContext2D
    fx.draw(pen, w, 0.12, false)
    fx.draw(pen, w, 0.12, true)
    fx.labels(pen, w, [])
    expect(labels).toEqual(['+65 G', '123', '56'])
    expect(strokes).toBeGreaterThanOrEqual(24)
    return fills
  }
  expect(draw(false)).toBeLessThan(draw(true))
  expect(w.events).toEqual(before)
})
