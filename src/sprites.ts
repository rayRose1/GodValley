import type { Unit } from './sim'
const atlas: Record<string, HTMLImageElement> = {}
export const art = (name: string | number) => '/art/' + name + '.webp'
export async function loadArt(slice = false, progress?: (percent: number) => void) {
  const names = ['terrain', 'yan', ...Array.from({ length: 9 }, (_, i) => 'p' + i)]
  if (!slice)
    names.push(
      'li',
      'yu',
      'wu',
      'yue',
      'xi',
      'creeps',
      'red',
      ...Array.from({ length: 25 }, (_, i) => String(i)),
    )
  let finished = 0
  await Promise.all(
    names.map(async (key) => {
      if (!atlas[key]) {
        const im = new Image()
        im.src = art(key)
        await im.decode()
        atlas[key] = im
      }
      progress?.(Math.round((++finished * 100) / names.length))
    }),
  )
}
export const texture = (key: string) => atlas[key]
export type Pen = CanvasRenderingContext2D
export function prop(c: Pen, n: number, x: number, y: number, h: number) {
  const im = texture('p' + n),
    w = (h * im.width) / im.height
  c.drawImage(im, x - w / 2, y - h, w, h)
}
function pose(u: Unit) {
  const t = u.animTime,
    strike = 8 + Math.min(3, Math.floor(t * 13))
  switch (u.anim) {
    case 'death':
      return t < 0.16 ? 14 : 15
    case 'run':
      return Math.sin(u.angle) < -0.65 ? 2 + (Math.floor(t * 9) % 2) : 4 + (Math.floor(t * 12) % 4)
    case 'attack':
      return strike
    case 'skill1':
      return t < 0.08 ? 1 : t < 0.17 ? 8 : t < 0.32 ? 10 : 11
    case 'skill2':
      return t < 0.08 ? 1 : t < 0.34 ? 13 : 7
    case 'skill3':
      return t < 0.38 ? 12 : t < 0.48 ? 8 : 11
    case 'hit':
      return 14
    case 'recall':
      return 12
    default:
      return Math.sin(u.angle) < -0.75 ? 2 : t % 4 > 3.54 ? 1 : 0
  }
}
export function drawActor(c: Pen, u: Unit, t: number) {
  const hero = u.kind === 'hero',
    death = u.hp <= 0,
    run = u.anim === 'run',
    swing = u.anim === 'attack'
  const rows: Partial<Record<Unit['kind'], number>> = { melee: 0, ranged: 4, wolf: 8, golem: 12 }
  const frame = hero
    ? pose(u)
    : (rows[u.kind] ?? 0) + (death ? 3 : swing ? 2 : run ? Math.floor(u.animTime * 9) % 2 : 0)
  const size = hero
    ? u.role === 3
      ? 2.65
      : 2.32
    : u.kind === 'golem'
      ? 2.42
      : u.kind === 'wolf'
        ? 1.95
        : 1.32
  const im = texture(hero ? ['yan', 'li', 'yu', 'wu', 'yue', 'xi'][u.role] : u.team === 1 ? 'red' : 'creeps')
  c.save()
  if (death) c.globalAlpha = Math.max(0, 1 - u.animTime * 0.78)
  else if (u.hidden) c.globalAlpha = 0.61
  const bob = run ? Math.abs(Math.sin(19 * u.animTime)) * 0.095 : 0
  const thrust = swing ? 0.24 * Math.sin(Math.min(1, u.animTime / 0.35) * Math.PI) : 0
  c.translate(Math.cos(u.angle) * thrust, Math.sin(u.angle) * thrust - bob)
  c.scale(Math.cos(u.angle) < 0 ? -1 : 1, death ? 1 : 1 + 0.014 * Math.sin(t * 4 + u.id))
  if (u.shield > 0) {
    c.beginPath()
    c.ellipse(0, -1, 1.22, 1.42, 0, 0, 2 * Math.PI)
    c.fillStyle = '#66ffde33'
    c.fill()
    c.lineWidth = 0.05
    c.strokeStyle = '#a9ffea'
    c.stroke()
  }
  if (u.hit > 0.08) c.filter = 'brightness(1.85)'
  c.drawImage(im, (frame % 4) * 256, Math.floor(frame / 4) * 256, 256, 256, -size / 2, -size, size, size)
  c.restore()
  return size
}
