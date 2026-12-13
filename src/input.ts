import type { Action } from './sim'
import type { Camera } from './camera'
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
    const k = (code: string) => Number(this.keys.has(code))
    this.send({ type: 'move', x: k('KeyD') - k('KeyA'), y: k('KeyS') - k('KeyW') })
  }
  key(code: string, down: boolean) {
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code)) {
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
