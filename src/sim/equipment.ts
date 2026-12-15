import type { Role } from './types'

type Bonus = Partial<Record<'atk' | 'def' | 'hp' | 'speed' | 'rate' | 'power', number>>
function item(name: string, price: number, bonus: Bonus) {
  const { atk, def, hp, speed, rate, power } = bonus
  const desc = [
    atk && '攻击 +' + atk,
    def && '防御 +' + def,
    hp && '生命 +' + hp,
    speed && '移速 +' + speed,
    rate && '攻速 +' + rate + '%',
    power && '技能伤害 +' + power + '%',
  ]
    .filter(Boolean)
    .join(' · ')
  return { name, price, bonus, desc }
}

export const SLOTS = 6
// 每行同一列属于同一装备系。成装价格与属性均为总值，基础装可全额抵扣。
export const ITEMS = [
  item('赤霄剑', 680, { atk: 38 }),
  item('玄铁甲', 620, { def: 45 }),
  item('长生玉', 580, { hp: 480 }),
  item('逐风靴', 360, { speed: 0.85 }),
  item('流光弓', 720, { rate: 45 }),
  item('星辉杖', 760, { power: 38 }),

  item('焚天', 1420, { atk: 75 }),
  item('炽鳞', 1280, { def: 45, atk: 24 }),
  item('赤心', 1240, { hp: 480, power: 17 }),
  item('踏火', 1040, { speed: 0.85, atk: 22 }),
  item('惊雷', 1480, { rate: 45, atk: 26 }),
  item('天陨', 1560, { power: 70 }),

  item('镇岳', 1360, { atk: 38, def: 28 }),
  item('玄壁', 1340, { def: 88 }),
  item('不灭', 1280, { hp: 930 }),
  item('磐石', 940, { speed: 0.85, def: 24 }),
  item('霜林', 1400, { rate: 45, hp: 360 }),
  item('月轮', 1440, { power: 38, def: 27 }),

  item('飞虹', 1360, { atk: 38, rate: 20 }),
  item('云铠', 1260, { def: 45, speed: 0.32 }),
  item('游龙', 1200, { hp: 480, speed: 0.32 }),
  item('凌空', 980, { speed: 1.35 }),
  item('追星', 1460, { rate: 82 }),
  item('流霞', 1420, { power: 38, rate: 20 }),
]

export function priceOf(index: number, items: readonly number[]) {
  if (!Number.isInteger(index) || !ITEMS[index]) return Infinity
  const family = index % SLOTS
  const owned = items.find((i) => i % SLOTS === family)
  if (owned === undefined) return items.length < SLOTS ? ITEMS[index].price : Infinity
  if (owned !== family || index === family) return Infinity
  return ITEMS[index].price - ITEMS[family].price
}

export const resale = (index: number) => Math.floor((ITEMS[index].price * 7) / 10)

export const PLANS = [
  [
    { name: '锋卫', gear: [15, 6, 14, 7, 11, 16] },
    { name: '强袭', gear: [9, 6, 11, 8, 10, 7] },
    { name: '铁壁', gear: [15, 13, 12, 14, 16, 17] },
  ],
  [
    { name: '星陨', gear: [21, 11, 8, 13, 12, 16] },
    { name: '守望', gear: [15, 17, 14, 13, 12, 16] },
    { name: '游击', gear: [21, 11, 20, 19, 18, 22] },
  ],
  [
    { name: '连射', gear: [21, 22, 6, 7, 14, 23] },
    { name: '破阵', gear: [9, 6, 10, 7, 8, 11] },
    { name: '坚守', gear: [15, 16, 12, 13, 14, 23] },
  ],
  [
    { name: '追击', gear: [9, 6, 22, 8, 7, 11] },
    { name: '连打', gear: [21, 22, 18, 23, 14, 7] },
    { name: '斗战', gear: [15, 12, 14, 7, 10, 17] },
  ],
  [
    { name: '磐石', gear: [15, 13, 14, 12, 17, 16] },
    { name: '裂阵', gear: [21, 7, 6, 8, 11, 10] },
    { name: '壁垒', gear: [15, 14, 11, 13, 16, 12] },
  ],
  [
    { name: '春潮', gear: [21, 11, 8, 13, 12, 16] },
    { name: '莲华', gear: [9, 11, 6, 8, 7, 22] },
    { name: '长生', gear: [15, 17, 14, 19, 12, 16] },
  ],
]

/** 前三件打底后优先升核心装备，其余按顺序补齐。玩家手选过的成装保留。 */
export function nextItem(role: Role, items: readonly number[], plan = 0) {
  const gear = PLANS[role][plan]?.gear ?? PLANS[role][0].gear
  const base = gear.map((i) => i % SLOTS)
  return [...base.slice(0, 3), gear[1], ...base.slice(3), ...gear].find((i) =>
    Number.isFinite(priceOf(i, items)),
  )
}
