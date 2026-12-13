import type { Vec } from './sim'
export const Y = 0.76
export class Camera {
  touch = false
  height = innerHeight
  get anchor() {
    return this.touch ? 0.45 : 0.5
  }
  x = 0
  y = 0
  scale = 1
  shake = 0
  follow(p: Vec, dt: number) {
    this.height = this.touch ? Math.round(window.visualViewport?.height || innerHeight) : innerHeight
    this.scale = this.touch
      ? Math.max(innerWidth / 36, this.height / 17.6)
      : Math.max(innerWidth / 30, this.height / 18)
    // 按可见世界宽高限制镜头。固定十格边距在侧栏里会把出生点移出屏幕。
    const dx = Math.min(10, (innerWidth * (this.touch ? 0.13 : 0.27)) / this.scale)
    const dy = Math.min(8, (this.height * (this.touch ? 0.11 : 0.18)) / (this.scale * Y))
    const x = Math.min(100 - dx, Math.max(dx, p.x)),
      y = Math.min(32 - dy, Math.max(dy, p.y))
    const k = !this.x || Math.hypot(x - this.x, y - this.y) > 14 ? 1 : 1 - Math.exp(-10 * dt)
    this.x += (x - this.x) * k
    this.y += (y - this.y) * k
    // 窗口缩小、回城时也要立即把英雄纳入视野，不等待插值追上。
    this.x = Math.max(p.x - dx, Math.min(p.x + dx, this.x))
    this.y = Math.max(p.y - dy, Math.min(p.y + dy, this.y))
    this.shake = Math.max(0, this.shake - dt * 32)
  }
  project(c: CanvasRenderingContext2D) {
    c.translate(
      innerWidth * this.anchor + (Math.random() - 0.5) * this.shake * (this.touch ? 0.35 : 1),
      this.height * 0.51 + (Math.random() - 0.5) * this.shake * (this.touch ? 0.35 : 1),
    )
    c.scale(this.scale, this.scale)
    c.translate(-this.x, -this.y * Y)
  }
  point(x: number, y: number) {
    return {
      x: this.x + (x - innerWidth * this.anchor) / this.scale,
      y: this.y + (y - this.height * 0.51) / (this.scale * Y),
    }
  }
}
