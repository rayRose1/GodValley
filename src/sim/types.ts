export type Difficulty = 0 | 1 | 2 | 3
export type Role = 0 | 1 | 2 | 3 | 4 | 5 // 苍炎 星璃 风羽 孙悟空 玄岳 灵汐
export type Team = 0 | 1 | 2 // 蓝 红 中立
export type Kind = 'hero' | 'tower' | 'core' | 'melee' | 'ranged' | 'wolf' | 'golem'
export type Vec = { x: number; y: number }
export type Disc = Vec & { r: number }
export type AttackPriority = 'auto' | 'creep' | 'siege'
export type Action =
  | { type: 'train'; command: 'refresh' | 'reset' | 'rival' | 'level' | 'gold' | 'free' }
  | ({ type: 'move' | 'aim' } & Vec)
  | { type: 'attack'; down: boolean; priority?: AttackPriority }
  | { type: 'cast' | 'buy' | 'sell'; index: number }
  | { type: 'lock'; id: number }
  | { type: 'clearBuffer' }
  | { type: 'stop' | 'recall' }
export interface Unit extends Disc {
  id: number
  team: Team
  kind: Kind
  role: Role
  name: string
  hp: number
  maxHp: number
  atk: number
  def: number
  speed: number
  range: number
  rate: number // 每秒普攻数
  power: number // 技能增幅比例
  level: number
  xp: number
  nextXp: number
  gold: number
  earned: number
  kills: number
  deaths: number
  assists: number
  damage: number
  items: number[]
  cd: number[] // 三个技能剩余秒数
  attackCd: number
  respawn: number // 死亡时剩余复活秒数，hp<=0 即死亡
  recall: number // 回城倒计时，满4秒
  angle: number // 弧度，朝右为0，向下为正
  moving: boolean
  anim: 'idle' | 'run' | 'attack' | 'skill1' | 'skill2' | 'skill3' | 'hit' | 'death' | 'recall'
  animTime: number // 动画已运行秒数
  hit: number // 受击剩余秒数 0..0.16
  shield: number // 护盾剩余吸收量
  slow: number // 冰霜减速剩余秒数
  hidden: boolean // 对敌人隐形
  protected: boolean // 建筑无敌
  state: string // AI 状态
  target: number // 锁定目标id，0=无目标
  home: Vec
}
export interface GameEvent extends Vec {
  type: string // 音效名，另含 damage(伤害数字), heal(恢复), warn(地面预告)
  id: number // 动作发出者，damage 为受击者
  team: Team
  angle: number
  r: number
  value: number // 伤害/金币/延迟
  text: string // 击杀提示等
}
export interface Projectile extends Vec {
  type: string // bolt bow missile pierce tower
  team: Team
  angle: number
  r: number
}
export interface Zone extends Disc {
  type: string // ice rain star fire
  team: Team
  left: number
  duration: number
}
export interface Skill {
  name: string
  desc: string
  type: 'cone' | 'dash' | 'circle' | 'line' | 'self'
  range: number // 释放距离
  r: number // 作用半径，锥形改为半角弧度
  cd: number
  fx: string
}
export interface Hero {
  name: string
  job: string
  passive?: string
  specialty?: string
  hp: number
  atk: number
  def: number
  speed: number
  range: number
  rate: number
  skills: Skill[]
}
