import { gearIcon } from './equipmentArt'
import { shop } from './shop'
import { HEROES, type World, type Role } from './sim'
import type { Lineup } from './sim/lineup'
import { btn, img, path, time, skillIcon } from './hud'
const posters = ['sky', 'liSky', 'yuSky', 'wuSky', 'yueSky', 'xiSky']
const panelBg = (role: Role) => 'style="background-image:url(/art/' + posters[role] + '.webp)"'
const decor =
  '<svg viewBox="0 0 150 18" fill="none" stroke="currentColor"><path d="M0 9L117 8l9-5-5 6 5 6-9-5zM125 9l7-6 7 6-7 6zM139 9h11"/></svg>'
const wing =
  '<svg viewBox="0 0 70 78" fill="currentColor"><path d="M0 12L42 23L57 40L34 32Z M11 28L36 36L47 48L32 44Z M25 44L39 51L43 59Z M43 40L54 29L65 40L54 51Z" /></svg>'
const cta = (name: string, action: string) =>
  '<button data-a="' + action + '" class="cta">' + wing + '<strong>' + name + '</strong>' + wing + '</button>'
export function home(mute: boolean) {
  const flecks = Array.from(
    { length: 42 },
    (_, i) =>
      '<i style="left:' +
      ((i * 97) % 100) +
      '%;animation-delay:-' +
      ((i * 37) % 17) +
      's;animation-duration:' +
      (7 + (i % 9)) +
      's"></i>',
  ).join('')
  return (
    '<section class="scene home" ' +
    panelBg(3) +
    '><div class="embers">' +
    flecks +
    '</div><div class="tools">' +
    btn(mute ? 'muted' : 'sound', '声音开关') +
    btn('settings', '游戏设置') +
    btn('full', '全屏') +
    '</div><div class="brand"><h1><img src="/art/logo.webp" alt="诸神峡谷"></h1><div class="english">' +
    decor +
    '<span>GODS ARENA</span>' +
    decor +
    '</div><div class="play">' +
    cta('开始游戏', 'select') +
    '</div><div class="links"><button data-a="guide">' +
    path('book') +
    '玩法介绍</button><em></em><button data-a="keys">' +
    path('keys') +
    '操作说明</button></div></div><div class="mode"><i></i>3V3　人机对战</div></section>'
  )
}
export function choose(r: Role, difficulty: number, team: Lineup) {
  const h = HEROES[r]
  const list = HEROES.map(
    (hero, i) =>
      '<button data-a="pick' +
      i +
      '" aria-label="' +
      hero.name +
      '" aria-pressed="' +
      (r === i) +
      '" class="' +
      (r === i ? 'active' : '') +
      '">' +
      img('face' + i) +
      '<label>' +
      hero.name +
      '</label></button>',
  ).join('')
  const spells = h.skills
    .map(
      (s, i) =>
        '<div class="skill">' +
        skillIcon(r, i) +
        '<div><b><kbd>' +
        'QER'[i] +
        '</kbd>' +
        s.name +
        '</b><small>冷却 ' +
        s.cd +
        ' 秒</small><p>' +
        s.desc +
        '</p></div></div>',
    )
    .join('')
  return (
    '<section class="scene choice" data-role="' +
    r +
    '" ' +
    panelBg(r) +
    '><div class="back">' +
    btn('back', '返回大厅') +
    '选择英雄</div><div class="tools">' +
    select('difficulty', '敌方', difficulty, [
      [0, '简单'],
      [1, '普通'],
      [2, '困难'],
      [3, '专家'],
    ]) +
    btn('settings', '游戏设置') +
    '</div><article><section class="portraits">' +
    list +
    '</section><h2>' +
    h.name +
    '<span>' +
    h.job +
    '　/　' +
    h.specialty +
    '</span></h2><div class="props">生命 <b>' +
    h.hp +
    '</b> 攻击 <b>' +
    h.atk +
    '</b> 防御 <b>' +
    h.def +
    '</b> 射程 <b>' +
    h.range +
    '</b></div>' +
    '<div class="passive">被动 · ' +
    h.passive +
    '</div>' +
    spells +
    '</article><div class="enter">' +
    `<div class="routes"><button data-a="team">阵容 <span>${team
      .filter((i) => i !== r)
      .map((i) => HEROES[i].name)
      .join(' · ')}</span></button><button data-a="practice">训练场</button></div>` +
    cta('开始对战', 'start') +
    '</div></section>'
  )
}
export function scores(w: World) {
  return (
    '<section class="board"><div class="line"><span>英雄</span><span>击杀 / 死亡 / 助攻</span><span>伤害</span><span>总金币</span><span>装备</span></div>' +
    w.heroes
      .map(
        (u) =>
          '<div class="line team' +
          u.team +
          '"><span>' +
          img('face' + u.role) +
          u.name +
          '<small>Lv.' +
          u.level +
          '</small>' +
          (u === w.player ? '<b>我</b>' : '') +
          '</span><span>' +
          u.kills +
          ' / ' +
          u.deaths +
          ' / ' +
          u.assists +
          '</span><span>' +
          Math.round(u.damage) +
          '</span><span>' +
          u.earned +
          '</span><span>' +
          u.items.map(gearIcon).join('') +
          '</span></div>',
      )
      .join('') +
    '</section>'
  )
}
export function end(w: World) {
  return (
    '<section class="scene end" ' +
    panelBg(w.player.role) +
    '><article><h2>' +
    decor +
    (w.winner ? '战败' : '胜利') +
    decor +
    '</h2><header>蓝方　' +
    w.score[0] +
    '　　　' +
    time(w.time) +
    '　　　' +
    w.score[1] +
    '　红方</header>' +
    scores(w) +
    '<footer><button data-a="back" class="ghost">返回大厅</button>' +
    cta('再来一局', 'start') +
    '</footer></article></section>'
  )
}
export function loading(role: Role, touch: boolean) {
  const hero = HEROES[role]
  return `<section id="loading" ${panelBg(role)}>
    <div>${img('face' + role)}<h2>${hero.name} · ${hero.job}</h2>
    <label for="loadBar">载入峡谷<span id="progress">0%</span></label>
    <progress id="loadBar" max="100" value="0"></progress>
    <p>${touch ? '左手拖动摇杆，右手按住技能瞄准，松开施放。' : '按住 Q、E 或 R 瞄准，松开施放，右键取消。'}</p></div>
  </section>`
}
export function loadError() {
  return `<section id="loading"><div role="alert"><h2>峡谷资源加载失败</h2>
    <p>请检查网络连接后重新载入。</p>
    <footer><button class="ghost" data-a="back">返回大厅</button>
    <button class="ghost" data-a="start">重试</button></footer></div></section>`
}
export type Settings = {
  music: number
  sound: number
  muted: boolean
  quality: number
  control: 'auto' | 'desktop' | 'touch'
  stick: 'fixed' | 'floating'
  size: number
  sensitivity: number
}
function select(id: string, title: string, current: string | number, values: [string | number, string][]) {
  return `<label>${title}<select id="${id}">${values
    .map(
      ([value, name]) => `<option value="${value}" ${value === current ? 'selected' : ''}>${name}</option>`,
    )
    .join('')}</select></label>`
}
function slider(id: string, title: string, value: number, min = 0, max = 100) {
  return `<label>${title}<input type="range" id="${id}" min="${min}" max="${max}" value="${Math.round(value)}"></label>`
}
function controls(title: string, rows: [string, string][]) {
  return `<section><h3>${title}</h3><dl>${rows.map(([key, desc]) => `<div><dt>${key}</dt><dd>${desc}</dd></div>`).join('')}</dl></section>`
}
export function panel(kind: string, o: Settings, w?: World) {
  let title = '游戏设置',
    body = ''
  switch (kind) {
    case 'keys':
      title = '操作说明'
      body =
        '<div class="controls">' +
        controls('触控', [
          ['左侧摇杆', '拖动移动，松开停步。可在设置切换固定或浮动摇杆'],
          ['右侧普攻', '轻点攻击，长按连击。按兵或塔优先清兵或拆建筑'],
          ['技能', '轻点快放，拖动瞄准，松开施放。拖到取消区松开可放弃施法'],
          ['锁敌', '点敌方头像锁定普攻和轻点施法，再点解除'],
          ['回城', '点回城返回泉水，移动或受伤会中断'],
          ['商店', '点金币购买或预购，亮起后可快捷购买'],
        ]) +
        controls('键盘鼠标', [
          ['WASD / 方向键', '移动英雄，也可按住右键移动'],
          ['左键', '按住连续攻击。点头像锁定，F 切换目标'],
          ['QER / 123', '按住瞄准，松开施法，右键取消'],
          ['技能图标', '点击图标后左键施法，右键取消'],
          ['B / 4', '回城，移动或受伤会中断'],
          ['P / Tab / Esc', '商店、按住查看战绩、暂停或关闭面板'],
        ]) +
        '</div>'
      break
    case 'guide':
      title = '玩法介绍'
      body =
        '<h3>三人组队，摧毁水晶</h3><p>跟随两名蓝方队友向右推进，拆掉两座镇界塔，再摧毁红方水晶。</p>' +
        '<h3>跟随兵线推进</h3><p>让小兵先进入塔圈。没有己方小兵时，建筑受到的伤害大幅降低。</p>' +
        '<h3>积累优势</h3><p>清兵、击杀英雄或狩猎野怪，赚取金币购买装备。回泉水可恢复生命。</p>' +
        '<h3>视野与野区</h3><p>英雄、兵线与建筑共享视野，草丛可以藏身。上方的玄曜在 1 分 10 秒苏醒，击败它可为全队提供 45 秒的伤害加成，90 秒后再次刷新。</p>' +
        '<button data-a="keys" class="ghost">操作说明</button>'
      break
    case 'shop': {
      const p = w!.player
      title = '装备商店　·　' + p.gold + ' 金币'
      body = shop(w!)
      break
    }
    case 'stats':
      title = '对战战绩　·　' + time(w!.time)
      body = scores(w!)
      break
    case 'leave':
      title = '退出本局？'
      body =
        '<p>本局进度将丢失。</p><footer><button data-a="close" class="ghost">继续对战</button><button data-a="back" class="ghost">退出对战</button></footer>'
      break
    default:
      body =
        '<div class="settings">' +
        select('control', '操作模式', o.control, [
          ['auto', '自动识别'],
          ['desktop', '键盘鼠标'],
          ['touch', '触控'],
        ]) +
        select('quality', '战场画质', o.quality, [
          [0, '自动'],
          [0.68, '流畅'],
          [1, '标准'],
          [1.28, '精细'],
        ]) +
        select('stickMode', '移动摇杆', o.stick, [
          ['fixed', '固定'],
          ['floating', '浮动'],
        ]) +
        slider('size', '摇杆大小', o.size, 80, 120) +
        slider('sensitivity', '瞄准灵敏度', o.sensitivity, 60, 160) +
        '<label>全部静音<input id="mute" type="checkbox" ' +
        (o.muted ? 'checked' : '') +
        '></label>' +
        slider('music', '背景音乐', o.music * 100) +
        slider('sound', '音效音量', o.sound * 100) +
        '</div><footer>' +
        (w ? '<button data-a="leave" class="ghost">退出对战</button>' : '') +
        '<button class="ghost" data-a="close">' +
        (w ? '继续对战' : '完成') +
        '</button></footer>'
  }
  return (
    '<section class="dialog ' +
    kind +
    '">' +
    btn('close', '关闭') +
    '<h2>' +
    title +
    '</h2>' +
    body +
    '</section>'
  )
}
