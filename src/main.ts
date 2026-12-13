import './menu.css'
import { home, choose, panel, end, type Settings } from './menus'
import './style.css'
import { World, type Role, type Action } from './sim'
import { View } from './render'
import { Input, isMovement, keyCode } from './input'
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
  role: Role = 0,
  mode = 'lobby',
  modal = '',
  last = 0,
  update = 0,
  ending = 0,
  noticeUntil = 0
const playing = () => mode === 'game' && !modal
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
  app.insertAdjacentHTML('beforeend', '<div id="loading">载入峡谷…</div>')
  try {
    await loadArt(slice)
    if (import.meta.env.DEV && query.has('pilot')) agent = (await import('../tests/pilot')).pilot
  } catch {
    mode = 'lobby'
    app.innerHTML = home(options.muted)
    show('settings')
    $('.dialog h2').innerText = '资源加载失败，请检查网络后重试'
    return
  }
  w = new World(role, slice)
  app.innerHTML = hud(w)
  view = new View($('#field'), $('#mini'))
  view.quality = options.quality
  input = new Input(send, view.cam)
  started = last = performance.now()
  frames = update = ending = noticeUntil = 0
  trace = {}
  mode = 'game'
  focusField()
  for (const code of loadingKeys) input.key(code, true)
  loadingKeys.clear()
  bus.scene('battle')
  bus.play('start')
  sync(w)
  if (!slice) {
    $('#notice').textContent = '全军出击　·　按 D 向右推进'
    noticeUntil = last + 3400
  }
  if (import.meta.env.DEV)
    (window as any).readGame = () => ({
      time: w.time,
      winner: w.winner,
      trace,
      frames,
      fps: (frames * 1000) / (performance.now() - started),
      player: { ...w.player, swing: undefined, dash: undefined },
      audio: bus.status(),
      scores: w.score,
      preview: input.preview,
      buildings: w.buildings.map((u) => [u.kind, u.team, u.hp]),
      units: w.units.length,
    })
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
    input.aim()
    w.step(dt)
  }
  const p = w.player
  for (const e of w.events) {
    const u = w.units.find((v) => v.id === e.id)
    const dist = Math.hypot(p.x - e.x, p.y - e.y)
    const self = e.id === p.id
    if (import.meta.env.DEV) {
      const k = (self ? 'self.' : '') + e.type
      trace[k] = (trace[k] || 0) + 1
      if (self && ['sword', 'bow', 'bolt'].includes(e.type)) {
        const key = 'target.' + w.units.find((v) => v.id === e.value)?.kind
        trace[key] = (trace[key] || 0) + 1
      }
    }
    if (dist < 19 || e.type === 'crystal' || e.type === 'collapse') {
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
      if (dist < 9 && ['fire', 'star', 'collapse', 'crystal'].includes(e.type)) view.cam.shake = 9
      if (self && e.type === 'hurt') view.cam.shake = 3
    }
    if (e.text || (self && e.type === 'level' && noticeUntil <= now)) {
      $('#notice').textContent = e.text || '升级  ·  ' + e.value
      noticeUntil = now + 1750
    }
  }
  w.events.length = 0
  if (now > noticeUntil && noticeUntil) {
    $('#notice').textContent = ''
    noticeUntil = 0
  }
  view.draw(w, dt, input.preview)
  if (now >= update) {
    sync(w)
    update = now + 85
  }
  if (w.winner !== null && (ending += dt) > 1.25) result()
}
requestAnimationFrame(tick)
document.addEventListener('pointermove', (e) => {
  if (playing() && (e.target as HTMLElement).id === 'field') input.pointer(e)
})
document.addEventListener('pointerdown', (e) => {
  bus.unlock()
  if (playing() && (e.target as HTMLElement).id === 'field' && e.button === 0) {
    focusField()
    input.pointer(e)
    send({ type: 'attack', down: true })
  }
})
window.addEventListener('pointerup', () => {
  if (mode === 'game') send({ type: 'attack', down: false })
})
function suspendPlay() {
  loadingKeys.clear()
  if (mode === 'game') {
    input.reset()
    if (!modal && !agent) show('settings')
  }
}
window.addEventListener('blur', suspendPlay)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspendPlay()
})
window.addEventListener('keydown', (e) => {
  bus.unlock()
  const code = keyCode(e)
  if (e.metaKey || e.altKey || e.ctrlKey) return
  if (isMovement(code) && (playing() || mode === 'load')) {
    e.preventDefault()
    if (mode === 'load') loadingKeys.add(code)
    else if (!input.keys.has(code)) input.key(code, true)
    return
  }
  if (['Tab', 'Space', 'KeyB', 'KeyP'].includes(code)) e.preventDefault()
  if (e.repeat || mode === 'load') return
  if (code === 'Escape') {
    show(modal ? '' : 'settings')
    return
  }
  if (mode === 'game') {
    if (code === 'KeyP' && (!modal || modal === 'shop')) {
      show(modal ? '' : 'shop')
      return
    }
    if (code === 'Tab' && !modal) {
      show('stats')
      return
    }
  }
  if (playing()) input.key(code, true)
})
window.addEventListener('keyup', (e) => {
  const code = keyCode(e)
  loadingKeys.delete(code)
  if (code === 'Tab' && modal === 'stats') show('')
  else if (playing()) input.key(code, false)
})
let agent: ((w: World) => Action[]) | undefined
let options: Settings = { music: 0.48, sound: 0.74, muted: false, quality: 1 }
try {
  Object.assign(options, JSON.parse(localStorage.getItem('gods-prefs') || '{}'))
} catch {}
function apply() {
  bus.set(options.music, options.sound, options.muted)
  if (view) view.quality = options.quality
  try {
    localStorage.setItem('gods-prefs', JSON.stringify(options))
  } catch {}
}
function show(kind: string) {
  modal = kind
  if (mode === 'game') input.reset()
  $('#overlay').innerHTML = kind ? panel(kind, options, mode === 'game' ? w : undefined) : ''
  if (playing()) focusField()
  if (!kind && mode === 'lobby' && !slice) app.innerHTML = home(options.muted)
}
function result() {
  mode = 'end'
  bus.scene(w.winner ? 'lose' : 'win')
  app.innerHTML = end(w)
}
document.addEventListener('contextmenu', (e) => {
  if (mode === 'game') {
    e.preventDefault()
    input.preview = -1
  }
})
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement
  if (el.id === 'music' || el.id === 'sound') options[el.id] = Number(el.value) / 100
  if (el.id === 'mute') options.muted = el.checked
  if (el.id === 'quality') options.quality = Number(el.value)
  apply()
})
document.addEventListener('click', (e) => {
  const el = e.target as HTMLElement
  if (el.id === 'overlay') {
    show('')
    return
  }
  const k = el.closest('button')?.dataset.a
  if (!k) return
  bus.play('click')
  if (k === 'back') {
    mode = 'lobby'
    show('')
    bus.scene('lobby')
  } else if (k === 'select' || k.startsWith('pick')) {
    if (k !== 'select') role = Number(k.slice(-1)) as Role
    mode = 'select'
    app.innerHTML = choose(role)
  } else if (k === 'full') {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen().catch(() => {})
  } else if (k === 'muted' || k === 'sound') {
    options.muted = !options.muted
    apply()
    show('')
  } else if (k === 'start') void start()
  else if (k === 'close') show('')
  else if (k === 'recall') input.key('KeyB', true)
  else if (k.startsWith('buy')) {
    send({ type: 'buy', index: Number(k.slice(-1)) })
    sync(w)
    show('shop')
  } else show(k)
})
apply()
if (slice) {
  app.innerHTML = '<button id="go" style="font-size:40px">苍炎 · 对练</button>'
  $('#go').onclick = start
} else app.innerHTML = home(options.muted)
