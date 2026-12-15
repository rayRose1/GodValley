import { img, $ } from './hud'
import { type World, ITEMS } from './sim'
import { gearIcon } from './equipmentArt'
import { priceOf } from './sim/equipment'

export function focusBar(w: World) {
  return `<div id="focusBar" role="group" aria-label="点击头像锁定，再点解除">${w.heroes
    .filter((h) => h.team !== w.player.team)
    .map(
      (h) =>
        `<button hidden id="lock${h.id}" data-a="lock${h.id}" title="锁定${h.name} · F 切换" aria-label="锁定${h.name}" aria-pressed="false">${img('face' + h.role)}<i></i></button>`,
    )
    .join('')}</div>
    <button id="quick" data-a="quick" hidden></button>`
}
export function syncBattle(w: World, index?: number) {
  for (const h of w.heroes) {
    if (h.team === w.player.team) continue
    const button = $<HTMLButtonElement>('#lock' + h.id)
    button.hidden = !w.lockable(h)
    if (button.hidden) continue
    button.setAttribute('aria-pressed', String(h.id === w.lockedTarget))
    button.style.setProperty('--life', Math.ceil((100 * h.hp) / h.maxHp) + '%')
  }
  const buy = $('#quick')
  buy.hidden = index === undefined
  if (index !== undefined) {
    const price = priceOf(index, w.player.items)
    const key = index + '-' + price
    if (buy.dataset.key !== key) {
      buy.dataset.key = key
      buy.innerHTML = gearIcon(index) + '<span>' + ITEMS[index].name + '<br>购买 · ' + price + '</span>'
    }
  }
}
