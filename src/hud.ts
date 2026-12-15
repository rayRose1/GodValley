import { gearIcon } from './equipmentArt'
import { World, HEROES } from './sim'
import { art } from './sprites'
export const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
export const time = (s: number) =>
  [s / 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':')
export const img = (i: number | string) => '<img draggable="false" src="' + art(i) + '" alt="">'
// 12 至 15 保留给旧装备与回城图标。
export const skillIcon = (role: number, index: number) =>
  img((role < 3 ? role * 4 : 16 + (role - 3) * 3) + index)
export const path = (name: string) => {
  const d: Record<string, string> = {
    settings:
      'M10 2h4l.8 2.7 2 .9 2.7-1.2 2.1 3.8-2.1 2v3.6l2.1 2-2.1 3.8-2.7-1.2-2 .9L14 22h-4l-.8-2.7-2-.9-2.7 1.2-2.1-3.8 2.1-2v-3.6l-2.1-2 2.1-3.8 2.7 1.2 2-.9z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
    sound: 'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 4q7 8 0 16',
    muted: 'M3 9h4l5-5v16l-5-5H3z M16 9l6 6m0-6-6 6',
    book: 'M2 5Q7 3 12 6Q17 3 22 5V20Q17 18 12 21Q7 18 2 20Z M12 6V21',
    keys: 'M2 5H22V19H2Z M6 9h.5m3 0h.5m3 0h.5m3 0h.5M6 12h.5m3 0h.5m3 0h.5m3 0h.5M9 15h6',
    back: 'M21 12H3M11 4L3 12L11 20',
    close: 'M5 5l14 14M19 5L5 19',
    full: 'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
    stats: 'M4 20V11H8V20ZM10 20V4H14V20ZM16 20V8H20V20Z',
    coin: 'M3 9a9 6 0 1 0 18 0 9 6 0 1 0-18 0M3 9v5a9 6 0 0 0 18 0V9M8 9h8',
  }
  return (
    '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="' +
    d[name] +
    '"/></svg>'
  )
}
export const btn = (k: string, title: string) =>
  '<button class="small" data-a="' +
  k +
  '" title="' +
  title +
  '" aria-label="' +
  title +
  '">' +
  path(k) +
  '</button>'
export function hud(w: World) {
  const p = w.player
  return (
    '<canvas id="field" tabindex="-1" aria-label="战场，WASD、方向键或按住右键移动"></canvas><section id="hud"><canvas width="400" height="128" id="mini"></canvas>' +
    (w.training
      ? '<button id="score" data-a="drills" aria-label="训练设置"></button>'
      : '<div id="score"></div>') +
    '<div class="tools">' +
    btn('stats', '战绩 Tab') +
    btn('settings', '设置 Esc') +
    '</div><div id="notice"></div><div id="state"></div><div class="hero">' +
    img('face' + p.role) +
    '<b id="lv"></b><div class="info"><strong>' +
    p.name +
    '</strong><span id="kda"></span><div id="hp"></div><div id="xp"></div><div id="items"></div></div></div><div class="skills">' +
    HEROES[p.role].skills
      .map(
        (s, i) =>
          '<button class="spell" data-a="cast' +
          i +
          '" title="点击后左键施法，右键取消 · ' +
          s.name +
          ' · ' +
          s.desc +
          '">' +
          skillIcon(p.role, i) +
          '<b></b><kbd>' +
          'QER'[i] +
          '/' +
          (i + 1) +
          '</kbd><label>' +
          s.name +
          '</label></button>',
      )
      .join('') +
    '<button class="spell" data-a="recall">' +
    img(15) +
    '<kbd>B/4</kbd><label>回城</label></button><span>左键<br>普攻</span></div><button id="shop" data-a="shop">' +
    path('coin') +
    '<b></b> 商店 <kbd>P</kbd></button></section>'
  )
}
export function sync(w: World) {
  const p = w.player
  const score = $('#score')
  const key = w.training ? String(Math.round(p.damage)) : Math.floor(w.time) + '-' + w.score.join('-')
  if (score.dataset.key !== key) {
    score.dataset.key = key
    score.innerHTML = w.training
      ? '训练设置　伤害 ' + key
      : '<b>' + w.score[0] + '</b>' + time(w.time) + '<b>' + w.score[1] + '</b>'
  }
  $('#lv').textContent = String(p.level)
  $('#kda').textContent = p.kills + ' / ' + p.deaths + ' / ' + p.assists
  $('#shop b').textContent = String(Math.floor(p.gold))
  $('#hp').style.setProperty('--hp', (p.hp / p.maxHp) * 100 + '%')
  $('#hp').textContent = Math.ceil(p.hp) + ' / ' + p.maxHp
  $('#xp').style.width = (p.xp / p.nextXp) * 100 + '%'
  const items = $('#items')
  if (items.dataset.list !== String(p.items)) {
    items.dataset.list = String(p.items)
    items.innerHTML = Array.from(
      { length: 6 },
      (_, i) => '<i>' + (i < p.items.length ? gearIcon(p.items[i]) : '') + '</i>',
    ).join('')
  }
  document
    .querySelectorAll<HTMLElement>('.spell b')
    .forEach(
      (e, i) =>
        (e.textContent = p.cd[i] > 0 ? (p.cd[i] < 1 ? p.cd[i].toFixed(1) : String(Math.ceil(p.cd[i]))) : ''),
    )
  $('#state').textContent =
    p.hp <= 0
      ? '等待复活  ' + Math.ceil(p.respawn) + (w.deathRecap ? '　' + w.deathRecap : '')
      : p.recall
        ? '正在回城  ' + p.recall.toFixed(1)
        : w.underFire()
          ? '敌方建筑正在攻击你'
          : p.echoUntil > w.time
            ? '叠影 · 强化普攻 ' + (p.echoUntil - w.time).toFixed(1) + ' 秒'
            : p.shield > 0
              ? '玄甲护盾 · ' + p.shield
              : ''
  $('#state').classList.toggle(
    'bonus',
    p.alive && !p.recall && !w.underFire() && (p.echoUntil > w.time || p.shield > 0),
  )
  $('#state').classList.toggle('danger', p.alive && w.underFire())
}
