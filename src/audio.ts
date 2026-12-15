type Scene = 'lobby' | 'battle' | 'win' | 'lose'

const cues = [
  'click',
  'start',
  'sword',
  'slash',
  'dash',
  'fire',
  'bolt',
  'missile',
  'ice',
  'star',
  'bow',
  'pierce',
  'wind',
  'rain',
  'hit',
  'arrowHit',
  'hurt',
  'kill',
  'death',
  'level',
  'gold',
  'buy',
  'tower',
  'collapse',
  'crystal',
  'recall',
  'spawn',
  'warn',
]
const variants: Record<string, string> = {
  sweep: 'slash',
  cloud: 'wind',
  echo: 'hit',
  clones: 'fire',
  cloneHit: 'sword',
  guard: 'spawn',
  bash: 'slash',
  seal: 'fire',
  petal: 'missile',
  bloom: 'ice',
  tide: 'level',
}
const voices = new Set(cues)
const priority = new Set([
  'click',
  'start',
  'death',
  'kill',
  'level',
  'buy',
  'collapse',
  'crystal',
  'recall',
  'spawn',
])
const volume = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0)

/** 全游戏共享一个实例。首次手势解锁后才进行解码，所有场景共用同一个混音器。 */
export class AudioBus {
  private ctx?: AudioContext
  private music?: GainNode
  private effects?: GainNode
  private output?: GainNode
  private main?: AudioBufferSourceNode
  private layers = new Set<AudioBufferSourceNode>()
  private cache = new Map<string, Promise<AudioBuffer | undefined>>()
  private last = new Map<string, { at: number; amount: number }>()
  private requested: Scene = 'lobby'
  private epoch = 0
  private levels = { music: 0.55, sound: 0.75, muted: false }
  private decoded = new Set<string>()
  private failed = new Set<string>()
  private played: Record<string, number> = {}
  private started = 0

  suspend() {
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.suspend().catch(() => {})
  }

  unlock() {
    if (document.hidden) return
    try {
      this.activate()
    } catch {
      // 浏览器暂不允许创建上下文时，让下一次有效手势再次尝试。
      this.ctx = undefined
    }
  }

  private activate() {
    if (!this.ctx) {
      if (typeof AudioContext === 'undefined') return
      const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
      this.music = ctx.createGain()
      this.effects = ctx.createGain()
      this.output = ctx.createGain()
      const limit = ctx.createDynamicsCompressor()
      limit.threshold.value = -9
      limit.ratio.value = 8
      limit.knee.value = 8
      limit.attack.value = 0.003
      limit.release.value = 0.16
      this.music.connect(limit)
      this.effects.connect(limit)
      limit.connect(this.output).connect(ctx.destination)
      this.set(this.levels.music, this.levels.sound, this.levels.muted)
      void this.switchTrack()
      // 战斗音效在首次需要时解码并缓存，避免首次触摸同时请求全部文件。
      for (const name of ['click', 'start']) void this.load(name)
    }
    if (this.failed.has(this.requested) && !this.main) void this.switchTrack()
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
  }

  private load(name: string) {
    const cached = this.cache.get(name)
    if (cached) return cached
    const path = '/sounds/' + name + (voices.has(name) ? '.wav' : '.mp3')
    const pending = fetch(path)
      .then((r) => {
        if (!r.ok) throw new Error(path)
        return r.arrayBuffer()
      })
      .then((data) => this.ctx!.decodeAudioData(data))
      .then((b) => {
        this.failed.delete(name)
        this.decoded.add(name)
        return b
      })
      .catch(() => {
        this.cache.delete(name)
        this.failed.add(name)
        return undefined
      })
    this.cache.set(name, pending)
    return pending
  }

  set(music: number, sound: number, muted: boolean) {
    this.levels = { music: volume(music), sound: volume(sound), muted }
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.music!.gain.setTargetAtTime(this.levels.music, t, 0.03)
    this.effects!.gain.setTargetAtTime(this.levels.sound, t, 0.03)
    this.output!.gain.setTargetAtTime(muted ? 0 : 1, t, 0.008)
  }

  scene(name: Scene) {
    this.requested = name
    if (this.ctx) {
      if (name === 'battle') for (const cue of cues) void this.load(cue)
      void this.switchTrack()
    }
  }

  private async switchTrack() {
    // 快速从大厅进入战斗时，已过期的解码请求不能重新开始播放。
    const token = ++this.epoch
    this.main?.stop()
    this.main = undefined
    this.last.clear()
    for (const s of this.layers) s.stop()
    this.layers.clear()
    const scene = this.requested
    const b = await this.load(scene)
    if (!b || token !== this.epoch) return
    const ctx = this.ctx!
    const s = (this.main = ctx.createBufferSource())
    s.buffer = b
    s.loop = scene === 'lobby' || scene === 'battle'
    const fade = ctx.createGain()
    const t = (this.started = ctx.currentTime)
    fade.gain.setValueAtTime(0, t)
    fade.gain.linearRampToValueAtTime(s.loop ? 0.87 : 1.15, t + 0.1)
    s.connect(fade).connect(this.music!)
    s.onended = () => {
      if (this.main === s) this.main = undefined
    }
    this.played[scene] = (this.played[scene] || 0) + 1
    s.start()
  }

  play(name: string, amount = 1) {
    name = variants[name] ?? name
    const ctx = this.ctx
    if (!ctx || !voices.has(name) || this.levels.muted || !volume(amount)) return
    const t = ctx.currentTime
    const important = priority.has(name)
    // 密集团战时保留近处高音量的动作，防止小兵先触发同名音效而吞掉玩家的反馈。
    const prev = this.last.get(name)
    if (prev && t - prev.at < (important ? 0.045 : 0.087) && amount < 2 * prev.amount) return
    this.last.set(name, { at: t, amount })
    const token = this.epoch
    void this.load(name).then((b) => {
      if (
        !b ||
        token !== this.epoch ||
        ctx.currentTime - t > 0.35 ||
        this.layers.size >= (important ? 18 : amount >= 0.7 ? 15 : 10)
      )
        return
      const s = ctx.createBufferSource()
      s.buffer = b
      const gain = ctx.createGain()
      gain.gain.value = volume(amount) * (important ? 0.85 : 0.64)
      if (!important) s.playbackRate.value = 0.96 + 0.08 * Math.random()
      s.connect(gain).connect(this.effects!)
      this.layers.add(s)
      this.played[name] = (this.played[name] || 0) + 1
      s.onended = () => {
        this.layers.delete(s)
      }
      s.start()
    })
  }

  status() {
    return {
      state: this.ctx?.state ?? 'locked',
      scene: this.requested,
      musicPlaying: !!this.main,
      musicTime: this.main ? this.ctx!.currentTime - this.started : 0,
      activeEffects: this.layers.size,
      ...this.levels,
      decoded: [...this.decoded],
      failed: [...this.failed],
      played: { ...this.played },
    }
  }
}
