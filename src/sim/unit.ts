import { HEROES, ITEMS } from './config'
import type { Kind, Role, Team, Unit, Vec } from './types'

export class Actor implements Unit {
  r = 0.53
  name = ''
  hp = 0
  maxHp = 0
  atk = 0
  def = 0
  speed = 0
  range = 0
  rate = 0
  power = 1
  level = 1
  xp = 0
  nextXp = 180
  gold = 0
  earned = 0
  kills = 0
  deaths = 0
  assists = 0
  damage = 0
  items: number[] = []
  cd = [0, 0, 0]
  attackCd = 0
  respawn = 0
  recall = 0
  angle = 0
  moving = false
  anim: Unit['anim'] = 'idle'
  animTime = 0
  hit = 0
  slow = 0
  hidden = false
  protected = false
  state = 'advance'
  target = 0
  home: Vec
  // 决策和动作均以模拟秒为基准。施法可打断普攻前摇，死亡清空所有未结算动作。
  think = 0
  reveal = 0
  lock = 0
  windup = 0
  swing?: Actor
  retreat = 0
  nextBuy = 0
  contributors = new Map<Actor, number>()
  direction: number | null = null
  dash?: { left: number; speed: number; angle: number; hit: Set<number>; damage: number }
  constructor(
    public id: number,
    public kind: Kind,
    public team: Team,
    public role: Role,
    public x: number,
    public y: number,
  ) {
    this.home = { x, y }
    this.angle = team === 1 ? Math.PI : 0
    if (kind === 'hero') {
      const { name, hp, atk, def, speed, range, rate } = HEROES[role]!
      Object.assign(this, { name, hp, atk, def, speed, range, rate, gold: 400, earned: 400 })
    } else {
      const data: Record<
        Exclude<Kind, 'hero'>,
        [string, number, number, number, number, number, number, number]
      > = {
        tower: ['镇界塔', 5400, 238, 45, 0, 7.6, 1.05, 1.15],
        core: ['水晶', 6900, 210, 50, 0, 7, 1, 1.35],
        melee: ['前锋', 470, 43, 18, 3.45, 1.35, 1, 0.35],
        ranged: ['灵弩', 340, 53, 10, 3.35, 4.95, 0.86, 0.32],
        wolf: ['霜狼', 820, 81, 24, 4.6, 1.6, 1.15, 0.56],
        golem: ['岩灵', 1450, 128, 40, 3, 2.1, 0.8, 0.78],
      }
      ;[this.name, this.hp, this.atk, this.def, this.speed, this.range, this.rate, this.r] = data[kind]
    }
    this.maxHp = this.hp
  }
  get building() {
    return this.kind === 'tower' || this.kind === 'core'
  }
  get soldier() {
    return this.kind === 'melee' || this.kind === 'ranged'
  }
  get alive() {
    return this.hp > 0
  }
  animate(anim: Unit['anim'], lock = 0, reset = true) {
    if (reset || this.anim !== anim) this.animTime = 0
    this.anim = anim
    this.lock = lock
  }
  buy(i: number) {
    const item = ITEMS[i]
    if (!item || this.kind !== 'hero' || this.items.includes(i) || this.gold < item.price) return false
    this.items.push(i)
    this.gold -= item.price
    if (i === 0) this.atk += 38
    if (i === 1) this.def += 45
    if (i === 2) {
      this.maxHp += 480
      if (this.alive) this.hp += 480
    }
    if (i === 3) this.speed += 0.85
    if (i === 4) this.rate *= 1.45
    if (i === 5) this.power += 0.38
    return true
  }
  reward(gold: number, xp: number) {
    this.earned += gold
    this.gold += gold
    this.xp += xp
    const prior = this.level
    while (this.xp >= this.nextXp && this.level < 12) {
      this.xp -= this.nextXp
      this.level++
      this.nextXp += 55
      this.maxHp += 98
      if (this.alive) this.hp += 98
      this.atk += 7
      this.def += 4
    }
    if (this.level === 12) this.xp = this.nextXp
    return this.level > prior
  }
}
