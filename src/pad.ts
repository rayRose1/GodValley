import { HEROES, type World } from './sim'
import { skillIcon, path } from './hud'

// 摇杆的刻度和八个方向标记用同一极坐标系，避免按不同 DPI 准备多套位图。
function compass() {
  const ticks = Array.from(
    { length: 32 },
    (_, i) =>
      `<path transform="rotate(${i * 11.25} 60 60)" d="${i % 4 ? 'M60 8v4' : 'M53 17l7-10 7 10-7-3z'}" fill="currentColor" stroke="currentColor" stroke-width=".85"/>`,
  ).join('')
  return `<svg viewBox="0 0 120 120">${ticks}<circle cx="60" cy="60" r="36" fill="none" stroke="currentColor" opacity=".45"/></svg>`
}
export function pad(w: World) {
  const role = w.player.role
  return `<div id="pad">
 <div id="stickZone"><div id="stick" aria-label="移动摇杆">${compass()}<div id="knob"></div></div></div>
 <button id="attack" aria-label="普通攻击"><svg viewBox="0 0 64 64">
 <defs><linearGradient id="edge" x2="1" y2="1"><stop stop-color="white"/><stop offset=".6" stop-color="#fff4b6"/><stop offset="1" stop-color="#e89744"/></linearGradient></defs>
 <g fill="url(#edge)" stroke="#623413" stroke-width="1"><path d="M12 17L8 7l11 4 29 31-5 5zM54 56l-10-9 4-4 10 9zM37 47L51 34l1 6-10 11z"/><path d="M16 41L43 9l14-3-3 14-32 27zM5 53l11-11 6 6-11 11-5-1zM10 30l9 2 14 14 1 8-13-13z"/></g>
 <path fill="#c98032" d="M20 42L55 9l-4 10-28 25z"/><path fill="#fff" d="M13 9l2 4 4 1-4 1-2 5-1-5-5-1 5-1z"/></svg></button>
 <button id="creep" aria-label="优先清兵">兵</button>
 <button id="siege" aria-label="优先攻击建筑">塔</button>
 ${HEROES[role].skills.map((s, i) => `<button class="ability" data-skill="${i}" aria-label="${s.name}">${skillIcon(role, i)}<b></b></button>`).join('')}
 <div id="cancel">${path('close')}<span>取消</span></div>
 </div>`
}
export function syncPad(w: World) {
  const p = w.player
  const pad = document.getElementById('pad')!
  pad.classList.toggle('dead', !p.alive)
  pad.querySelectorAll<HTMLElement>('.ability').forEach((button, i) => {
    const cd = p.cd[i]
    const text = cd > 0 ? (cd < 1 ? Math.max(0.1, cd).toFixed(1) : String(Math.ceil(cd))) : ''
    const label = button.lastElementChild!
    if (label.textContent !== text) label.textContent = text
    button.style.setProperty('--cool', (360 * cd) / HEROES[p.role].skills[i].cd + 'deg')
  })
  const progress = p.attackCd * p.rate
  document.getElementById('attack')!.style.setProperty('--cool', 360 * progress + 'deg')
}
