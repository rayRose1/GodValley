import type { Action, Vec } from './sim'
import type { Camera } from './camera'
const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'])
export const isMovement = (code: string) => movement.has(code)
const abilities = ['KeyQ', 'KeyE', 'KeyR', 'KeyB'].map((code, i) => [
  code,
  'Digit' + (i + 1),
  'Numpad' + (i + 1),
])
const slot = (code: string) => abilities.findIndex((keys) => keys.includes(code))
export const isCombatKey = (code: string) => isMovement(code) || slot(code) >= 0
// 优先使用物理键位，兼容仅提供 key 的内嵌浏览器。
export function keyCode(e: Pick<KeyboardEvent, 'code' | 'key'>) {
  if (e.code && e.code !== 'Unidentified') return e.code
  if (/^[1-4]$/.test(e.key)) return 'Digit' + e.key
  return /^[a-z]$/i.test(e.key) ? 'Key' + e.key.toUpperCase() : e.key
}
export class Input {
  keys = new Set<string>()
  x = innerWidth * 0.72
  y = innerHeight * 0.51
  preview = -1
  private previewKey = ''
  steering = false
  constructor(
    private send: (a: Action) => void,
    private camera: Camera,
  ) {}
  aim(player?: Vec) {
    const point = this.camera.point(this.x, this.y)
    this.send({ type: 'aim', ...point })
    if (player && this.steering && !this.keys.size) {
      const x = point.x - player.x,
        y = point.y - player.y
      // 鼠标靠近脚下时停步，避免在光标两侧反复转身。
      this.send(Math.hypot(x, y) < 0.25 ? { type: 'move', x: 0, y: 0 } : { type: 'move', x, y })
    }
  }
  pointer(e: MouseEvent) {
    this.x = e.clientX
    this.y = e.clientY
    this.aim()
  }
  reset() {
    this.keys.clear()
    this.steering = false
    this.select(-1)
    this.send({ type: 'attack', down: false })
    this.move()
  }
  select(index: number, code = '') {
    this.preview = index
    this.previewKey = code
    if (index >= 0) this.aim()
  }
  private cast() {
    this.aim()
    this.send({ type: 'cast', index: this.preview })
    this.select(-1)
  }
  mouse(button: number, down: boolean) {
    if (button === 2) {
      if (down && this.preview >= 0) this.select(-1)
      else {
        this.steering = down
        if (!down) this.move()
      }
    } else if (button === 0) {
      if (down && this.preview >= 0 && !this.previewKey) this.cast()
      else this.send({ type: 'attack', down })
    }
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
    const index = slot(code)
    if (index === 3) {
      if (down) {
        this.reset()
        this.send({ type: 'recall' })
      }
    } else if (index >= 0) {
      if (down) this.select(index, code)
      else if (code === this.previewKey) this.cast()
    }
  }
}
