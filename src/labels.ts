/** 投影后的世界单位。x、y 为中心，w、h 为半宽、半高。 */
export type Bounds = { x: number; y: number; w: number; h: number }
export type Offset = { dx: number; lift: number }

/**
 * 先避开血条，再避开较老的飘字。首次排版可左右错列，之后只允许继续上浮，
 * 避免数字交替抢占相邻位置。每次提升都跨过至少一个障碍，不依赖试探步长。
 */
export function placeLabel(used: Bounds[], box: Bounds, previous?: Offset): Offset {
  let best = Infinity,
    dx = 0,
    lift = 0
  const stride = box.w * 2 + 0.08
  for (let i = 0; i < (previous ? 1 : 5); i++) {
    const shift = previous?.dx ?? (i % 2 ? 1 : -1) * Math.ceil(i / 2) * stride
    if (Math.abs(shift) >= best) break
    let up = previous?.lift ?? 0
    let changed
    do {
      changed = false
      for (const b of used) {
        if (Math.abs(b.x - box.x - shift) >= b.w + box.w) continue
        if (Math.abs(b.y - box.y + up) >= b.h + box.h) continue
        up = box.y - b.y + b.h + box.h + 0.02
        changed = true
      }
    } while (changed)
    const cost = up * 1.42 + Math.abs(shift)
    if (cost < best) {
      best = cost
      dx = shift
      lift = up
    }
  }
  box.x += dx
  box.y -= lift
  used.push(box)
  return { dx, lift }
}
