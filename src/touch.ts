import { Y } from './camera'
import { HEROES, type Action, type Vec, type World } from './sim'
import { canBuffer } from './sim/combat'
import { angle, clamp, dist, point } from './sim/navigation'
import { selectTarget } from './target'

type Contact = { id: number; el: HTMLElement }
type Stick = Contact & { center: Vec; limit: number; knob: HTMLElement }
type Aim = Contact & {
  index: number
  origin: Vec
  offset: Vec
  limit: number
  cancel: DOMRect
  target: number
  cancelling: boolean
}
type Preferences = { stick: 'fixed' | 'floating'; sensitivity: number }

const locationOf = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY })
const centerOf = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
const outside = (e: PointerEvent) =>
  e.clientX < 0 || e.clientY < 0 || e.clientX >= innerWidth || e.clientY >= innerHeight

// CSS 像素的相对向量消去了镜头平移、统一缩放和像素比，仅需逆转纵深压缩，再做世界归一化。
export function direction(dx: number, dy: number): Vec {
  const n = Math.hypot(dx, dy / Y) || 1
  return { x: dx / n, y: dy / Y / n }
}

function hold(el: HTMLElement, id: number): Contact {
  el.classList.add('held')
  try {
    el.setPointerCapture(id)
  } catch {
    // 合成事件可能没有原生触点，此时仍由窗口上的监听器按 id 收尾。
  }
  return { id, el }
}

function release({ id, el }: Contact) {
  el.classList.remove('held')
  if (el.hasPointerCapture?.(id)) el.releasePointerCapture(id)
}

/** 每个通道只接受最初按下的指针。跨区移动不转移归属，取消和释放共用清理流程。 */
export class TouchInput {
  private stick?: Stick
  private attack?: Contact
  private skill?: Aim
  invalid = false

  constructor(
    private w: World,
    private send: (a: Action) => void,
    private options: Preferences,
    private notice: (text: string) => void,
  ) {}

  get preview() {
    return this.skill?.index ?? -1
  }

  down(e: PointerEvent) {
    if (e.button !== 0 || !this.w.player.alive || this.w.winner !== null) return
    const el = (e.target as Element)?.closest?.<HTMLElement>('#stickZone,#attack,#creep,#siege,[data-skill]')
    if (!el) return
    e.preventDefault()
    const id = e.pointerId
    this.clear(id)
    if (el.id === 'stickZone') {
      if (this.stick) return
      const base = el.querySelector<HTMLElement>('#stick')!
      const knob = base.querySelector<HTMLElement>('#knob')!
      const box = base.getBoundingClientRect()
      const center = centerOf(box)
      const radius = box.width / 2
      if (this.options.stick === 'floating') {
        // 靠近边缘时限制底盘位置，但从按下点计算方向，避免一按下就冲向边界。
        const zone = el.getBoundingClientRect()
        center.x = e.clientX
        center.y = e.clientY
        base.style.left = clamp(center.x - zone.left, radius, zone.width - radius) + 'px'
        base.style.top = clamp(center.y - zone.top, radius, zone.height - radius) + 'px'
      } else if (dist(center, locationOf(e)) > radius) return
      this.stick = { ...hold(base, id), center, knob, limit: radius * 0.72 }
      this.steer(this.stick, e)
    } else if (el.dataset.skill !== undefined) {
      const index = Number(el.dataset.skill)
      if (this.skill || !HEROES[this.w.player.role].skills[index]) return
      if (this.w.player.cd[index] > 0) {
        this.notice('技能冷却中')
        return
      }
      const hud = el.closest('#hud')!
      hud.classList.add('aiming')
      this.skill = {
        ...hold(el, id),
        index,
        origin: locationOf(e),
        offset: { x: 0, y: 0 },
        limit: (clamp(el.getBoundingClientRect().width * 0.78, 38, 60) * 100) / this.options.sensitivity,
        cancel: hud.querySelector('#cancel')!.getBoundingClientRect(),
        target: 0,
        cancelling: false,
      }
      this.aim()
    } else if (!this.attack) {
      this.attack = hold(el, id)
      const priority = el.id === 'creep' ? 'creep' : el.id === 'siege' ? 'siege' : 'auto'
      this.send({ type: 'attack', down: true, priority })
    }
  }

  private steer(stick: Stick, e: PointerEvent) {
    const dx = e.clientX - stick.center.x
    const dy = e.clientY - stick.center.y
    const length = Math.hypot(dx, dy)
    const scale = length < stick.limit * 0.17 ? 0 : Math.min(1, stick.limit / length)
    stick.knob.style.translate = `${dx * scale}px ${dy * scale}px`
    this.send({ type: 'move', ...direction(dx * scale, dy * scale) })
  }

  move(e: PointerEvent) {
    if (outside(e) || (e.pointerType === 'mouse' && !(e.buttons & 1))) {
      this.cancel(e)
      return
    }
    if (e.pointerId === this.stick?.id) this.steer(this.stick, e)
    if (e.pointerId === this.skill?.id) this.adjust(this.skill, e)
  }

  private adjust(a: Aim, e: PointerEvent) {
    a.offset.x = e.clientX - a.origin.x
    a.offset.y = e.clientY - a.origin.y
    a.cancelling = dist(centerOf(a.cancel), locationOf(e)) <= a.cancel.width / 2 + 5
    a.el.closest('#hud')!.classList.toggle('cancelling', a.cancelling)
    this.aim()
  }

  aim() {
    const p = this.w.player
    if (!p.alive || this.w.winner !== null) {
      this.reset()
      return
    }
    const a = this.skill
    if (!a) {
      this.send({ type: 'aim', ...point(p, p.angle, 1) })
      return
    }
    const s = HEROES[p.role].skills[a.index]
    const { x, y } = a.offset
    const length = Math.hypot(x, y)
    const dead = 7
    let heading = p.direction ?? p.angle
    let reach = s.range
    this.invalid = a.cancelling || !canBuffer(p, a.index)
    if (s.type !== 'self' && length > dead) {
      heading = Math.atan2(y / Y, x)
      if (s.type === 'circle') {
        // 贴边向外拖动时，手指抵达系统手势区之前也能选到最远落点。
        const roomX = x > 0 ? innerWidth - a.origin.x : a.origin.x
        const roomY = y > 0 ? innerHeight - a.origin.y : a.origin.y
        const maxX = x ? (roomX * length) / Math.abs(x) - 8 : Infinity
        const maxY = y ? (roomY * length) / Math.abs(y) - 8 : Infinity
        const limit = Math.max(dead + 1, Math.min(a.limit, maxX, maxY))
        reach *= Math.min(1, (length - dead) / (limit - dead))
      }
    } else if (s.type !== 'dash' && s.type !== 'self') {
      const locked = this.w.focusTarget()
      const enemy =
        locked && dist(p, locked) <= s.range + locked.r
          ? locked
          : selectTarget(p, this.w.units, 'auto', s, a.target)
      a.target = enemy?.id ?? 0
      if (enemy) {
        heading = angle(p, enemy)
        reach = Math.min(s.range, dist(p, enemy))
      } else this.invalid = true
    }
    this.send({ type: 'aim', ...point(p, heading, reach || 1) })
  }

  up(e: PointerEvent) {
    const a = this.skill
    if (a?.id === e.pointerId && !outside(e) && this.w.player.alive && this.w.winner === null) {
      // 松手位置和最后一次 move 可能不同。以此刻的玩家位置、有效目标和冷却重新判定。
      this.adjust(a, e)
      if (a.cancelling) this.notice('已取消施法')
      else if (!this.invalid) this.send({ type: 'cast', index: a.index })
      else this.notice(canBuffer(this.w.player, a.index) ? '无目标，拖动可指定方向' : '暂时无法施法')
    }
    this.clear(e.pointerId)
  }

  cancel(e: PointerEvent) {
    this.clear(e.pointerId)
  }

  private clear(id: number) {
    if (this.stick?.id === id) {
      const stick = this.stick
      this.stick = undefined
      stick.knob.style.translate = ''
      stick.el.style.left = stick.el.style.top = ''
      release(stick)
      this.send({ type: 'move', x: 0, y: 0 })
    }
    if (this.attack?.id === id) {
      const attack = this.attack
      this.attack = undefined
      release(attack)
      this.send({ type: 'attack', down: false })
    }
    if (this.skill?.id === id) {
      const skill = this.skill
      this.skill = undefined
      this.invalid = false
      skill.el.closest('#hud')?.classList.remove('aiming', 'cancelling')
      release(skill)
    }
  }

  reset() {
    if (this.stick) this.clear(this.stick.id)
    if (this.attack) this.clear(this.attack.id)
    if (this.skill) this.clear(this.skill.id)
  }
}
