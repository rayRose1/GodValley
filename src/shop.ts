import type { World } from './sim'
import { ITEMS, PLANS, SLOTS, nextItem, priceOf, resale } from './sim/equipment'
import { gearIcon } from './equipmentArt'
import './shop.css'

// 每局单独记住浏览位置和预购意向。实际交易仍由 World.action 校验并执行。
type Cart = { plan: number; selected: number; reserved?: number }
const carts = new WeakMap<World, Cart>()
function cart(w: World) {
  let state = carts.get(w)
  if (!state) {
    state = { plan: 0, selected: 3 }
    carts.set(w, state)
  }
  if (state.reserved !== undefined && !Number.isFinite(priceOf(state.reserved, w.player.items)))
    state.reserved = undefined
  return state
}

export const shopPlan = (w: World) => cart(w).plan
export function quickBuy(w: World) {
  const i = cart(w).reserved
  return i !== undefined && w.player.gold >= priceOf(i, w.player.items) ? i : undefined
}
export function shopAction(w: World, k: string) {
  const cmd = /^(plan|tier|gear|reserve)(\d+)$/.exec(k)
  if (!cmd) return false
  const state = cart(w)
  const i = Number(cmd[2])
  switch (cmd[1]) {
    case 'plan':
      if (PLANS[w.player.role][i]) {
        state.plan = i
        state.selected = nextItem(w.player.role, w.player.items, i) ?? state.selected
      }
      break
    case 'gear':
      if (ITEMS[i]) state.selected = i
      break
    case 'tier':
      if (i < 4) state.selected = (state.selected % SLOTS) + i * SLOTS
      break
    case 'reserve':
      if (Number.isFinite(priceOf(i, w.player.items))) state.reserved = state.reserved === i ? undefined : i
      break
  }
  return true
}

const tabs = ['基础', '强攻', '守御', '灵动']
function toggle(action: string, title: string, on: boolean) {
  return `<button data-a="${action}" aria-pressed="${on}">${title}</button>`
}
export function shop(w: World) {
  const { items, gold, role } = w.player
  const { plan, selected, reserved } = cart(w)
  const tier = Math.floor(selected / SLOTS)
  const next = nextItem(role, items, plan)
  const goods = ITEMS.slice(tier * SLOTS, (tier + 1) * SLOTS)
    .map((item, j) => {
      const i = j + tier * SLOTS
      const price = priceOf(i, items)
      const label = items.includes(i) ? '已装备' : Number.isFinite(price) ? price + ' 金' : '互斥'
      const flag = reserved === i ? '预购' : next === i ? '推荐' : ''
      return `<div class="stock ${i === selected ? 'selected' : ''}">
   <button data-a="gear${i}" aria-label="查看${item.name}">${gearIcon(i)}
    <span><b>${item.name}</b>${flag ? `<em>${flag}</em>` : ''}<small>${item.desc.replace(' · ', '<br>')}</small></span>
   </button><button data-a="buy${i}" aria-label="购买${item.name} ${label}" ${price > gold ? 'disabled' : ''}>${label}</button></div>`
    })
    .join('')
  const item = ITEMS[selected]
  const owned = items.find((i) => i % SLOTS === selected % SLOTS)
  const price = priceOf(selected, items)
  const info =
    owned === selected
      ? '出售返还 70%'
      : !Number.isFinite(price)
        ? '先出售' + ITEMS[owned!].name
        : owned !== undefined
          ? '已抵扣' + ITEMS[owned].price + ' 金'
          : tier === 0
            ? '升级全额抵扣'
            : ITEMS[selected % SLOTS].name + ' + ' + (price - ITEMS[selected % SLOTS].price) + ' 金'
  const action =
    owned === selected
      ? `<button data-a="sell${selected}">出售 · ${resale(selected)} 金</button>`
      : Number.isFinite(price)
        ? `<button data-a="reserve${selected}">${reserved === selected ? '取消预购' : '预购 · ' + price + ' 金'}</button>`
        : `<button data-a="gear${owned}">查看${ITEMS[owned!].name}</button>`
  const recommended =
    next === undefined ? '已完成出装' : `购买${ITEMS[next].name} · ${priceOf(next, items)} 金`
  return `<div class="shop-grid">
  <div class="catalog">
   <nav>${tabs.map((title, i) => toggle('tier' + i, title, i === tier)).join('')}</nav>
   <div class="goods">${goods}</div>
   <div class="slots">${Array.from({ length: SLOTS }, (_, i) => (i < items.length ? `<button data-a="gear${items[i]}" aria-label="已装备${ITEMS[items[i]].name}">${gearIcon(items[i])}</button>` : '<i></i>')).join('')}</div>
  </div>
  <aside>
    <div class="detail">
      <div>${gearIcon(selected)}<span><b>${item.name}</b><small>${info}</small></span></div>
      <small>${item.desc}</small>${action}
    </div>
    <nav aria-label="推荐出装">${PLANS[role].map(({ name }, i) => toggle('plan' + i, name, i === plan)).join('')}</nav>
    <button data-a="outfit" ${next === undefined || priceOf(next, items) > gold ? 'disabled' : ''}>${recommended}</button>
  </aside>
 </div>`
}
