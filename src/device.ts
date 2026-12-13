import type { Settings } from './menus'
export const root = document.documentElement

export function touchDefault() {
  const coarse = matchMedia('(pointer: coarse)').matches
  const hover = matchMedia('(hover: hover)').matches
  return (
    'PointerEvent' in window &&
    (coarse || (navigator.maxTouchPoints > 0 && (!hover || Math.min(innerWidth, innerHeight) < 550)))
  )
}

export function preferences() {
  const options: Settings = {
    music: 0.48,
    sound: 0.74,
    muted: false,
    quality: 1,
    control: 'auto',
    stick: 'fixed',
    size: 100,
    sensitivity: 100,
  }
  let mobileQuality = 0
  const valid = (v: unknown, min: number, max: number) => typeof v === 'number' && v >= min && v <= max
  const levels = [0, 0.68, 1, 1.28]
  try {
    const saved = JSON.parse(localStorage.getItem('gods-prefs') || '{}')
    if (saved && typeof saved === 'object') {
      if (['auto', 'desktop', 'touch'].includes(saved.control)) options.control = saved.control
      if (saved.stick === 'floating') options.stick = saved.stick
      if (typeof saved.muted === 'boolean') options.muted = saved.muted
      for (const key of ['music', 'sound'] as const) if (valid(saved[key], 0, 1)) options[key] = saved[key]
      if (valid(saved.size, 80, 120)) options.size = saved.size
      if (valid(saved.sensitivity, 60, 160)) options.sensitivity = saved.sensitivity
      if (levels.includes(saved.quality)) options.quality = saved.quality
      if (levels.includes(saved.mobileQuality)) mobileQuality = saved.mobileQuality
    }
  } catch {}
  let desktopQuality = options.quality
  return {
    options,
    switchQuality(touch: boolean) {
      options.quality = touch ? mobileQuality : desktopQuality
    },
    save(touch: boolean) {
      if (touch) mobileQuality = options.quality
      else desktopQuality = options.quality
      try {
        localStorage.setItem(
          'gods-prefs',
          JSON.stringify({ ...options, quality: desktopQuality, mobileQuality }),
        )
      } catch {}
    },
  }
}
export function rotation() {
  return `<section class="turn dialog"><svg viewBox="0 0 80 80" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><g transform="rotate(-32 40 40)"><rect x="24" y="10" width="32" height="60" rx="5"/><path d="M35 63h10"/></g><path d="M9 53q6 18 25 19m-7-8 8 8-10 5M71 27Q65 9 46 8m7 8-8-8 10-5"/></svg><h2>请横屏游玩</h2><div>旋转手机后继续，当前对战已暂停</div><footer><button class="ghost" data-a="back">返回大厅</button><button class="ghost" data-a="full">尝试全屏</button></footer></section>`
}
export async function fullscreen(touch: boolean, enter = false) {
  try {
    if (document.fullscreenElement && !enter) {
      await document.exitFullscreen()
      return
    }
    if (!document.fullscreenElement) await root.requestFullscreen?.()
    if (touch)
      await (screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> })?.lock?.(
        'landscape',
      )
  } catch {
    // Safari 等环境可能拒绝全屏或方向锁定，保留正常布局及旋转提示。
  }
}
