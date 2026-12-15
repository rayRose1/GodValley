import { ITEMS, SLOTS } from './sim/equipment'
import { art } from './sprites'

const icons = [3, 7, 11, 12, 13, 14]
/** 继承基础装图案，用色彩与角框标记升级路线。 */
export function gearIcon(index: number) {
  const { name, desc } = ITEMS[index]
  return `<img draggable="false" class="gear-${Math.floor(index / SLOTS)}" src="${art(icons[index % SLOTS])}" alt="${name}" title="${name} · ${desc}">`
}
