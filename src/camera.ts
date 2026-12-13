import type { Vec } from './sim'
export const Y = 0.76
export class Camera {
  x = 0
  y = 0
  scale = 1
  shake = 0
  follow(p: Vec, dt: number) {
    this.scale = Math.max(innerWidth / 30, innerHeight / 18)
    const x = Math.min(90, Math.max(10, p.x)),
      y = Math.min(24, Math.max(8, p.y))
    const k = !this.x || Math.hypot(x - this.x, y - this.y) > 14 ? 1 : 1 - Math.exp(-10 * dt)
    this.x += (x - this.x) * k
    this.y += (y - this.y) * k
    this.shake = Math.max(0, this.shake - dt * 32)
  }
  project(c: CanvasRenderingContext2D) {
    c.translate(
      innerWidth * 0.5 + (Math.random() - 0.5) * this.shake,
      innerHeight * 0.51 + (Math.random() - 0.5) * this.shake,
    )
    c.scale(this.scale, this.scale)
    c.translate(-this.x, -this.y * Y)
  }
  point(x: number, y: number) {
    return {
      x: this.x + (x - innerWidth / 2) / this.scale,
      y: this.y + (y - innerHeight * 0.51) / (this.scale * Y),
    }
  }
}
