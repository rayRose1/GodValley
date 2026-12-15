import { btn, img } from './hud'
import { HEROES, type Role, type World } from './sim'
import type { Exercise } from './sim/training'

export function teamPanel(role: Role, allies: Role[]) {
  const cards = HEROES.map((h, i) =>
    i === role
      ? ''
      : `<button data-a="ally${i}" aria-pressed="${allies.includes(i as Role)}">
    ${img('face' + i)}<strong>${h.name}</strong><small>${h.job}</small></button>`,
  ).join('')
  return `<section class="dialog team">${btn('close', '关闭')}<h2>编排阵容</h2>
  <p>你操控${HEROES[role].name}。选两名队友，再点可取消，满员后替换先选者。对手使用相同阵容。</p>
  <div class="teamList">${cards}</div>
  <footer><button class="ghost" data-a="close">取消</button>
  <button class="ghost" data-a="confirmTeam" ${allies.length === 2 ? '' : 'disabled'}>确认阵容 · ${allies.length}/2</button></footer></section>`
}
export function drills(w: World) {
  const actions: Record<Exercise, string> = {
    refresh: '恢复血量与技能',
    free: w.freeSkills ? '关闭无冷却' : '开启无冷却',
    gold: '金币 +5000',
    level: '升至 12 级',
    rival: w.sparring ? '换回木桩' : '切换陪练',
    reset: '复位并清零伤害',
  }
  return `<section class="dialog drills">${btn('close', '继续训练')}<h2>训练场 · ${w.player.name}</h2>
    <div class="drillList">${Object.entries(actions)
      .map(([cmd, label]) => `<button class="ghost" data-a="train-${cmd}">${label}</button>`)
      .join('')}</div>
    <footer><button class="ghost" data-a="select">换英雄</button><button class="ghost" data-a="back">返回大厅</button></footer></section>`
}
