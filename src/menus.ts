import { HEROES, ITEMS, type World, type Role } from './sim'
import { btn, img, path, icons, time } from './hud'
const posters = ['sky', 'liSky', 'yuSky']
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
    panelBg(0) +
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
export function choose(r: Role) {
  const h = HEROES[r]
  const list = HEROES.map(
    (hero, i) =>
      '<button data-a="pick' +
      i +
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
        img(r * 4 + i) +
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
    '<section class="scene choice" ' +
    panelBg(r) +
    '><div class="back">' +
    btn('back', '返回大厅') +
    '选择英雄</div><div class="tools">' +
    btn('settings', '游戏设置') +
    '</div><article><section class="portraits">' +
    list +
    '</section><h2>' +
    h.name +
    '<span>' +
    h.job +
    '　/　' +
    ['近战突进', '远程控制', '持续输出'][r] +
    '</span></h2><div class="props">生命 <b>' +
    h.hp +
    '</b> 攻击 <b>' +
    h.atk +
    '</b> 防御 <b>' +
    h.def +
    '</b> 射程 <b>' +
    h.range +
    '</b></div>' +
    spells +
    '</article><div class="enter">' +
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
          (u === w.player ? '　我' : '') +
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
          u.items.map((i) => img(icons[i])).join('') +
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
export type Settings = { music: number; sound: number; muted: boolean; quality: number }
export function panel(kind: string, o: Settings, w?: World) {
  let title = '游戏设置',
    body = ''
  switch (kind) {
    case 'keys':
      title = '操作说明'
      body =
        '<dl>' +
        [
          ['WASD / 方向键', '移动英雄，或按住右键朝鼠标移动'],
          ['技能图标', '点击后左键施法，右键取消'],
          ['左键', '点按普攻，按住连续攻击'],
          ['QER / 123', '按住预览，松开施法，右键取消'],
          ['B / 4', '回城，移动或受伤会中断'],
          ['P', '装备商店'],
          ['Tab', '按住查看双方战绩'],
          ['Esc', '暂停对战或关闭面板'],
        ]
          .map(([k, d]) => '<dt>' + k + '</dt><dd>' + d + '</dd>')
          .join('') +
        '</dl>'
      break
    case 'guide':
      title = '玩法介绍'
      body =
        '<h3>三人组队，摧毁敌方水晶</h3><p>你与两名 AI 队友组成蓝方，从左侧泉水出发。沿石板路向右推进，依次攻破两座镇界塔，再摧毁红方水晶。</p><h3>跟随兵线推进</h3><p>让小兵先进入红色塔圈。没有己方小兵掩护时，建筑受到的伤害大幅降低。后期兵线会变强。</p><h3>积累优势</h3><p>清兵、击杀英雄或狩猎野怪可获取经验和金币。按 P 随时购买装备，每件限购一次。草丛可隐藏行踪，接敌或攻击时显形。按 B 回泉水恢复生命。</p><button data-a="keys" class="ghost">操作说明</button>'
      break
    case 'shop': {
      const p = w!.player
      title = '装备商店　·　' + p.gold + ' 金币'
      body =
        '<div class="goods">' +
        ITEMS.map((a, i) => {
          const owned = p.items.includes(i)
          return (
            '<button data-a="buy' +
            i +
            '" ' +
            (owned || p.gold < a.price ? 'disabled' : '') +
            '>' +
            img(icons[i]) +
            '<span><b>' +
            a.name +
            '</b><p>' +
            a.desc +
            '</p></span><strong>' +
            (owned ? '已装备' : a.price + ' 金') +
            '</strong></button>'
          )
        }).join('') +
        '</div><p>随时购买，每件限购一次。灰色表示金币不足或已装备。</p>'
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
        '<div class="settings"><label>背景音乐<input id="music" type="range" min="0" max="100" value="' +
        Math.round(o.music * 100) +
        '"></label><label>音效音量<input id="sound" type="range" min="0" max="100" value="' +
        Math.round(o.sound * 100) +
        '"></label><label>全部静音<input id="mute" type="checkbox" ' +
        (o.muted ? 'checked' : '') +
        '></label><label>战场画质<select id="quality">' +
        [
          [0.68, '流畅'],
          [1, '标准'],
          [1.28, '精细'],
        ]
          .map(
            ([v, n]) =>
              '<option value="' + v + '" ' + (v === o.quality ? 'selected' : '') + '>' + n + '</option>',
          )
          .join('') +
        '</select></label></div><footer>' +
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
