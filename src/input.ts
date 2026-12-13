import type { Action } from './sim'
import type { Camera } from './camera'
const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'])
export const isMovement = (code: string) => movement.has(code)
// 优先使用物理键位，兼容仅提供 key 的内嵌浏览器。
export function keyCode(e: Pick<KeyboardEvent, 'code' | 'key'>) {
  if (e.code && e.code !== 'Unidentified') return e.code
  return /^[a-z]$/i.test(e.key) ? 'Key' + e.key.toUpperCase() : e.key
}
export class Input {
  keys = new Set<string>()
  x = innerWidth * 0.72
  y = innerHeight * 0.51
  preview = -1
  constructor(
    private send: (a: Action) => void,
    private camera: Camera,
  ) {}
  aim() {
    this.send({ type: 'aim', ...this.camera.point(this.x, this.y) })
  }
  pointer(e: MouseEvent) {
    this.x = e.clientX
    this.y = e.clientY
    this.aim()
  }
  reset() {
    this.keys.clear()
    this.preview = -1
    this.send({ type: 'attack', down: false })
    this.move()
  }
  move() {
    const k = (code: string, arrow: string) => Number(this.keys.has(code) || this.keys.has(arrow))
    this.send({
      type: 'move',
      x: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'),
      y: k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'),
    })
  }
  key(code: string, down: boolean) {
    if (isMovement(code)) {
      if (down) this.keys.add(code)
      else this.keys.delete(code)
      this.move()
    }
    if (code === 'KeyB' && down) {
      this.keys.clear()
      this.send({ type: 'recall' })
    }
    const index = ['KeyQ', 'KeyE', 'KeyR'].indexOf(code)
    if (index >= 0) {
      if (down) {
        this.aim()
        this.preview = index
      } else if (index === this.preview) {
        this.aim()
        this.send({ type: 'cast', index })
        this.preview = -1
      }
    }
  }
}
