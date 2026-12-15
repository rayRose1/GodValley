// 只采样有效战斗帧。降档需连续三秒慢帧，恢复需更长的稳定期。
// 若试升后又过载，下一次试升前加倍等待，避免设备发热时来回切档。
export class AutoQuality {
  private seconds = 0
  private frames = 0
  private stable = 0
  private recovery = 12
  private trial = false
  level: number
  constructor(private ceiling: number) {
    this.level = ceiling
  }
  sample(dt: number) {
    if (dt <= 0) return
    this.frames++
    this.seconds += dt
    if (this.seconds < 3 - 1e-8) return
    const fps = this.frames / this.seconds
    this.seconds = this.frames = 0
    if (fps < 28) {
      this.level = this.level > 1 ? 1 : 0.68
      if (this.trial) this.recovery = Math.min(96, this.recovery * 2)
      this.trial = false
      this.stable = 0
      return
    }
    this.stable = fps >= 54 ? this.stable + 3 : 0
    if (this.stable >= this.recovery && this.level < this.ceiling) {
      this.level = this.level < 1 ? 1 : this.ceiling
      this.stable = 0
      this.trial = true
    }
  }
}
