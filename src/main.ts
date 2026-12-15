import './menu.css'
import { home, choose, panel, end, loading, loadError } from './menus'
import './style.css'
import './pad.css'
import './pages.css'
import './battle.css'
import './academy.css'
import { teamPanel, drills } from './academy'
import { defaultTeam, withAllies } from './sim/lineup'
import type { Exercise } from './sim/training'
import { eventVisible, unitVisible } from './sim/vision'
import { Effects } from './effects'
import { quickBuy, shopAction, shopPlan } from './shop'
import { nextItem, priceOf, ITEMS } from './sim/equipment'
import { focusBar, syncBattle } from './battle'
import type { Difficulty } from './sim'
import { pad, syncPad } from './pad'
import { TouchInput } from './touch'
import { root, rotation, fullscreen, preferences, touchDefault } from './device'
import { World, type Role, type Action } from './sim'
import { View } from './render'
import { Input, isCombatKey, isMovement, keyCode } from './input'
import { AudioBus } from './audio'
import { loadArt } from './sprites'
import { $, hud, sync } from './hud'
const bus = new AudioBus(),
  app = $('#app')
const query = new URLSearchParams(location.search),
  slice = import.meta.env.DEV && query.has('slice')
let w: World,
  view: View,
  input: Input,
  role: Role = slice ? 0 : 3,
  lineup = defaultTeam(role),
  draft: Role[] = [],
  training = false,
  difficulty: Difficulty = 1,
  mode = 'lobby',
  modal = '',
  last = 0,
  update = 0,
  ending = 0,
  noticeUntil = 0,
  alerted = false
const prefs = preferences(),
  options = prefs.options
let touch = false,
  fingers: TouchInput,
  rotated = false,
  background = false
const speed = import.meta.env.DEV ? Math.max(1, Math.min(10, Number(query.get('speed')) || 1)) : 1
const playing = () => mode === 'game' && !modal && !rotated && !background
const preview = () => (touch ? fingers.preview : input.preview)
const secondary = new Map<number, HTMLButtonElement>()
function reset() {
  secondary.clear()
  loadingKeys.clear()
  if (mode === 'game') {
    w.action({ type: 'clearBuffer' })
    fingers.reset()
    input.reset()
  }
}
function notify(text: string) {
  $('#notice').textContent = text
  noticeUntil = performance.now() + 1300
}
function layout() {
  const height = Math.round(window.visualViewport?.height || innerHeight)
  root.style.setProperty('--vh', height + 'px')
  const rotate = touch && mode === 'game' && !modal && height > innerWidth
  if (rotate !== rotated) {
    rotated = rotate
    reset()
    last = performance.now()
    $('#overlay').innerHTML = rotate ? rotation() : ''
  }
  if (mode === 'game' && !playing()) view.draw(w, 0, -1)
}
function controls(enabled: boolean) {
  reset()
  touch = enabled
  root.classList.toggle('touch', touch)
  prefs.switchQuality(touch)
  const level = document.querySelector<HTMLSelectElement>('#quality')
  if (level) level.value = String(options.quality)
  if (mode === 'game') {
    view.cam.touch = touch
    view.quality = options.quality
    syncPad(w)
    $('#notice').textContent = ''
  }
  layout()
}
function auto() {
  return options.control === 'auto' ? touchDefault() : options.control === 'touch'
}
let oldBounds = ''
function resize() {
  const bounds = [innerWidth, innerHeight, window.visualViewport?.height].join(',')
  if (bounds === oldBounds) return
  oldBounds = bounds
  if (touch) reset()
  layout()
}
window.addEventListener('resize', resize)
window.visualViewport?.addEventListener('resize', resize)
window.addEventListener('orientationchange', () => {
  reset()
  resize()
})
if ('ResizeObserver' in window) new ResizeObserver(resize).observe(app)

const send = (a: Action) => w.action(a)
const loadingKeys = new Set<string>()
function focusField() {
  $('#field').focus({ preventScroll: true })
}
let trace: Record<string, number> = {},
  frames = 0,
  started = 0
async function start() {
  if (mode === 'load') return
  show('')
  loadingKeys.clear()
  mode = 'load'
  app.innerHTML = loading(role, touch)
  const progress = $('#progress'),
    bar = $<HTMLProgressElement>('#loadBar')
  let timeout: number | undefined
  try {
    await Promise.race([
      loadArt(slice, (percent) => {
        bar.value = percent
        progress.textContent = percent + '%'
      }),
      new Promise<never>((_, reject) => {
        timeout = window.setTimeout(reject, 30000)
      }),
    ])
    agent = undefined
    if (import.meta.env.DEV && !training && query.has('pilot')) agent = (await import('../tests/pilot')).pilot
  } catch {
    mode = 'error'
    app.innerHTML = loadError()
    return
  } finally {
    clearTimeout(timeout)
  }
  w = new World(role, slice, difficulty, lineup, training)
  app.innerHTML = hud(w)
  $('#hud').insertAdjacentHTML('beforeend', pad(w) + focusBar(w))
  if (!$<HTMLCanvasElement>('#field').getContext('2d', { alpha: false })) {
    mode = 'error'
    app.innerHTML = '<div id="loading">当前浏览器无法绘制战场，请启用 Canvas 2D 或更新浏览器。</div>'
    return
  }
  view = new View($('#field'), $('#mini'))
  view.cam.touch = touch
  fingers = new TouchInput(w, send, options, notify)
  view.quality = options.quality
  input = new Input(send, view.cam)
  started = last = performance.now()
  frames = update = ending = noticeUntil = 0
  trace = {}
  alerted = false
  mode = 'game'
  focusField()
  if (!touch) for (const code of loadingKeys) input.key(code, true)
  loadingKeys.clear()
  bus.scene('battle')
  bus.play('start')
  sync(w)
  if (touch) syncPad(w)
  view.draw(w, 0, -1)
  if (background) show('settings')
  layout()
  if (!slice) {
    $('#notice').textContent = training
      ? '点击上方「训练设置」切换陪练或重置技能'
      : touch
        ? '全军出击　·　向右推进'
        : '全军出击　·　按 D 或 → 推进，或按住右键移动'
    noticeUntil = last + 3400
  }
  if (import.meta.env.DEV)
    (window as any).readGame = () => ({
      time: w.time,
      winner: w.winner,
      trace,
      locked: w.lockedTarget,
      difficulty: w.difficulty,
      training: w.training,
      freeSkills: w.freeSkills,
      sparring: w.sparring,
      team: w.heroes.filter((h) => h.team === 0).map((h) => h.role),
      recommendation: recommendation(),
      frames,
      fps: (frames * 1000) / (performance.now() - started),
      player: { ...w.player, swing: undefined, dash: undefined },
      audio: bus.status(),
      scores: w.score,
      preview: preview(),
      invalid: touch && fingers.invalid,
      touch,
      aim: w.aim,
      roster: w.units
        .filter((u) => u.building || unitVisible(w, u))
        .map(({ id, team, kind, role, name, hp, x, y, hidden, protected: shield, r, range }) => ({
          id,
          team,
          kind,
          role,
          name,
          hp,
          x,
          y,
          hidden,
          protected: shield,
          r,
          range,
        })),
      camera: { x: view.cam.x, y: view.cam.y, scale: view.cam.scale },
      buildings: w.buildings.map((u) => [u.kind, u.team, u.hp]),
      units: w.units.length,
    })
}
function recommendation() {
  const index = nextItem(w.player.role, w.player.items, shopPlan(w))
  if (index !== undefined) return { index, price: priceOf(index, w.player.items) }
}
function lockOn(id: number) {
  send({ type: 'lock', id: w.lockedTarget === id ? 0 : id })
  syncBattle(w, quickBuy(w))
}
function tick(now: number) {
  requestAnimationFrame(tick)
  const dt = Math.min(0.12, Math.max(0, (now - last) / 1000))
  last = now
  if (!playing()) return
  frames++
  if (import.meta.env.DEV && agent) {
    // 仅开发服可运行，仍经同一动作入口和 60Hz 物理步进。
    for (let i = 0; i < 10 && w.winner === null; i++) {
      for (const a of agent(w)) send(a)
      w.step(0.1)
    }
  } else {
    if (touch) fingers.aim()
    else input.aim(w.player)
    w.step(dt * speed)
    if (touch && (fingers.preview >= 0 || !w.player.alive)) fingers.aim()
  }
  const p = w.player
  for (const e of w.events) {
    const u = w.units.find((v) => v.id === e.id)
    const dist = Math.hypot(p.x - e.x, p.y - e.y)
    const self = e.id === p.id
    if (self && (e.type === 'death' || e.type === 'spawn')) update = 0
    if (import.meta.env.DEV) {
      const k = (self ? 'self.' : '') + e.type
      trace[k] = (trace[k] || 0) + 1
      if (self && ['sword', 'bow', 'bolt'].includes(e.type)) {
        const key = 'target.' + w.units.find((v) => v.id === e.value)?.kind
        trace[key] = (trace[key] || 0) + 1
      }
    }
    if (e.type === 'tower' && e.value === p.id && !alerted) {
      bus.play('warn', 0.92)
      alerted = true
    }
    if ((dist < 19 && eventVisible(w, e)) || e.type === 'crystal' || e.type === 'collapse') {
      if (!agent || w.winner !== null) view.fx.add(e)
      bus.play(
        e.type,
        e.type === 'crystal'
          ? 0.83
          : e.type === 'collapse'
            ? 0.62
            : self
              ? 1
              : Math.max(0, 1 - dist / 19) * (u?.soldier ? 0.13 : 0.42),
      )
      if (dist < 9 && ['fire', 'star', 'collapse', 'crystal', 'seal'].includes(e.type)) view.cam.shake = 9
      if (self && e.type === 'hurt') view.cam.shake = 3
    }
    if (e.text || (self && e.type === 'level' && noticeUntil <= now)) {
      $('#notice').textContent = e.text || '升级  ·  ' + e.value
      noticeUntil = now + 1750
    }
  }
  if (!w.underFire()) alerted = false
  w.events.length = 0
  if (now > noticeUntil && noticeUntil) {
    $('#notice').textContent = ''
    noticeUntil = 0
  }
  view.draw(w, dt, preview(), touch && fingers.invalid)
  if (now >= update) {
    sync(w)
    if (touch) syncPad(w)
    syncBattle(w, quickBuy(w))
    update = now + 85
  }
  if (w.winner !== null && (ending += dt) > 1.25) result()
}
requestAnimationFrame(tick)
// 每类监听只注册一次。触控模式下屏蔽浏览器合成的鼠标事件。
window.addEventListener(
  'pointerdown',
  (e) => {
    if (!background) bus.unlock()
    if (options.control === 'auto' && !modal) {
      if (e.pointerType === 'touch' && !touch) controls(true)
      if (e.pointerType === 'mouse' && touch && matchMedia('(hover:hover)').matches) controls(false)
    }
    if (playing() && touch) {
      // 浏览器只为主指针合成 click。左手持续移动时，第二指也要能打开面板或回城。
      const button = (e.target as Element).closest<HTMLButtonElement>('#hud button[data-a]')
      if (button && !e.isPrimary && e.pointerType === 'touch') {
        e.preventDefault()
        secondary.set(e.pointerId, button)
      } else fingers.down(e)
    }
  },
  true,
)
window.addEventListener('pointermove', (e) => {
  if (playing() && touch) fingers.move(e)
})
window.addEventListener('pointerup', (e) => {
  if (!background && e.pointerType === 'touch') bus.unlock()
  if (playing() && touch) {
    const button = secondary.get(e.pointerId)
    secondary.delete(e.pointerId)
    if (button?.contains(document.elementFromPoint(e.clientX, e.clientY))) button.click()
    else fingers.up(e)
  }
})
for (const event of ['lostpointercapture', 'pointercancel'] as const)
  window.addEventListener(
    event,
    (e) => {
      secondary.delete(e.pointerId)
      if (mode === 'game' && touch) fingers.cancel(e)
    },
    true,
  )
document.addEventListener('mousemove', (e) => {
  if (!playing() || touch) return
  if (input.steering && !(e.buttons & 2)) input.mouse(2, false)
  if (input.steering || (e.target as HTMLElement).id === 'field') input.pointer(e)
})
// 鼠标左右键可同时按住，分别处理每个按钮的按下和释放。
document.addEventListener('mousedown', (e) => {
  if (playing() && !touch && (e.target as HTMLElement).id === 'field') {
    focusField()
    input.pointer(e)
    input.mouse(e.button, true)
  }
})
window.addEventListener('mouseup', (e) => {
  if (playing() && !touch) input.mouse(e.button, false)
})
function suspendPlay() {
  background = true
  reset()
  bus.suspend()
  if (mode === 'game' && !modal && !rotated && !agent) show('settings')
}
function resume() {
  if (document.hidden) return
  background = false
  last = performance.now()
  layout()
}
window.addEventListener('blur', suspendPlay)
window.addEventListener('focus', resume)
window.addEventListener('pagehide', suspendPlay)
window.addEventListener('pageshow', resume)
document.addEventListener('visibilitychange', () => (document.hidden ? suspendPlay() : resume()))
// 在事件到达 document 和页面快捷键之前接收战斗按键，放行浏览器组合键与菜单输入。
function handleKey(e: KeyboardEvent) {
  const down = e.type === 'keydown'
  const code = keyCode(e)
  const shortcut = e.metaKey || e.altKey || e.ctrlKey
  if (down && shortcut) return
  if (rotated) return
  if (down && playing() && touch && options.control === 'auto' && isCombatKey(code)) controls(false)
  if (playing() && !touch && code === 'KeyF' && down) {
    e.preventDefault()
    if (!e.repeat) {
      const candidates = w.heroes.filter((h) => w.lockable(h))
      const next = candidates.findIndex((h) => h.id === w.lockedTarget) + 1
      lockOn(candidates[next]?.id ?? 0)
    }
    return
  }
  const combat = !touch && ((playing() && isCombatKey(code)) || (mode === 'load' && isMovement(code)))
  const shop = code === 'KeyP' && mode === 'game' && (!modal || modal === 'shop')
  const stats = code === 'Tab' && (playing() || modal === 'stats')
  if (!combat && !shop && !stats && code !== 'Escape') return
  if (!shortcut) {
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  if (mode === 'load') {
    if (isMovement(code)) {
      if (down) loadingKeys.add(code)
      else loadingKeys.delete(code)
    }
    return
  }
  if (down && e.repeat) return
  if (down && !background) bus.unlock()
  if (combat) input.key(code, down)
  else if (stats) show(down ? 'stats' : '')
  else if (down) show(modal ? '' : shop ? 'shop' : 'settings')
}
window.addEventListener('keydown', handleKey, true)
window.addEventListener('keyup', handleKey, true)
let agent: ((w: World) => Action[]) | undefined
function apply() {
  bus.set(options.music, options.sound, options.muted)
  root.style.setProperty('--stick-size', String(options.size / 100))
  if (view) view.quality = options.quality
  prefs.save(touch)
}
function show(kind: string) {
  reset()
  modal = kind
  rotated = false
  $('#overlay').innerHTML =
    kind === 'team'
      ? teamPanel(role, draft)
      : kind === 'drills' && w?.training
        ? drills(w)
        : kind
          ? panel(kind, options, mode === 'game' ? w : undefined)
          : ''
  layout()
  if (playing()) {
    last = performance.now()
    focusField()
  }
  if (!kind && mode === 'lobby' && !slice) app.innerHTML = home(options.muted)
}
function result() {
  reset()
  mode = 'end'
  bus.scene(w.winner ? 'lose' : 'win')
  app.innerHTML = end(w)
}
document.addEventListener('contextmenu', (e) => {
  if (playing()) e.preventDefault()
})
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement
  if (el.id === 'difficulty') difficulty = Number(el.value) as Difficulty
  if (el.id === 'music' || el.id === 'sound') options[el.id] = Number(el.value) / 100
  if (el.id === 'mute') options.muted = el.checked
  if (el.id === 'quality') options.quality = Number(el.value)
  if (el.id === 'control') {
    options.control = el.value as typeof options.control
    controls(auto())
  }
  if (el.id === 'stickMode') options.stick = el.value === 'floating' ? 'floating' : 'fixed'
  if (el.id === 'size' || el.id === 'sensitivity') options[el.id] = Number(el.value)
  apply()
})
document.addEventListener('click', (e) => {
  const el = e.target as HTMLElement
  if (el.id === 'overlay' && !rotated) {
    show('')
    return
  }
  const k = el.closest('button')?.dataset.a
  if (!k) return
  bus.play('click')
  if (k === 'back') {
    reset()
    mode = 'lobby'
    show('')
    bus.scene('lobby')
  } else if (k === 'select' || k.startsWith('pick')) {
    if (k !== 'select' && role !== Number(k.slice(-1))) {
      role = Number(k.slice(-1)) as Role
      lineup = defaultTeam(role)
    }
    reset()
    mode = 'select'
    if (modal === 'drills') bus.scene('lobby')
    show('')
    app.innerHTML = choose(role, difficulty, lineup)
  } else if (k === 'team') {
    draft = lineup.filter((r) => r !== role)
    show('team')
  } else if (modal === 'team' && k.startsWith('ally')) {
    const r = Number(k.slice(-1)) as Role
    if (draft.includes(r)) draft = draft.filter((i) => i !== r)
    else {
      if (draft.length === 2) draft.shift()
      draft.push(r)
    }
    show('team')
  } else if (modal === 'team' && k === 'confirmTeam' && draft.length === 2) {
    lineup = withAllies(role, draft[0], draft[1])
    show('')
    app.innerHTML = choose(role, difficulty, lineup)
  } else if (modal === 'drills' && k.startsWith('train-')) {
    const command = k.slice(6) as Exercise
    send({ type: 'train', command })
    if (command === 'reset' || command === 'rival') view.fx = new Effects()
    show('')
    sync(w)
    syncBattle(w, quickBuy(w))
    if (touch) syncPad(w)
    notify(
      command === 'free'
        ? w.freeSkills
          ? '技能无冷却已开启'
          : '已恢复正常冷却'
        : command === 'rival'
          ? w.sparring
            ? '陪练已就位'
            : '演武木桩已就位'
          : (el.textContent ?? ''),
    )
  } else if (k === 'full') {
    void fullscreen(touch, rotated)
  } else if (k === 'muted' || k === 'sound') {
    options.muted = !options.muted
    apply()
    show('')
  } else if (k === 'start' || k === 'practice') {
    if (mode === 'select') training = k === 'practice'
    void start()
  } else if (k === 'close') show('')
  else if (k === 'recall') {
    reset()
    send({ type: 'recall' })
    focusField()
  } else if (k.startsWith('cast')) {
    input.select(Number(k.slice(-1)))
    focusField()
  } else if (k.startsWith('lock') && playing()) {
    lockOn(Number(k.slice(4)))
  } else if (k === 'quick' && playing()) {
    const index = quickBuy(w)
    if (index !== undefined) {
      send({ type: 'buy', index })
      notify('已装备 · ' + ITEMS[index].name)
      sync(w)
      syncBattle(w, quickBuy(w))
    }
  } else if (modal === 'shop' && (/^(buy|sell)\d+$/.test(k) || k === 'outfit' || shopAction(w, k))) {
    if (k.startsWith('buy')) send({ type: 'buy', index: Number(k.slice(3)) })
    if (k.startsWith('sell')) send({ type: 'sell', index: Number(k.slice(4)) })
    if (k === 'outfit') {
      const item = recommendation()
      if (item) send({ type: 'buy', index: item.index })
    }
    sync(w)
    syncBattle(w, quickBuy(w))
    if (touch) syncPad(w)
    show('shop')
  } else show(k)
})
controls(auto())
apply()
if (slice) {
  app.innerHTML = '<button id="go" style="font-size:40px">苍炎 · 对练</button>'
  $('#go').onclick = start
} else app.innerHTML = home(options.muted)
