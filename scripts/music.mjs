// 纯离线合成。可选参数是需要重建的曲名或音效名，不传则重建全部。
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const rate = 32000,
  tau = Math.PI * 2,
  { sin, exp, min, max, tanh, sqrt } = Math
const names = process.argv.slice(2)
const wanted = (key) => !names.length || names.includes(key)
const hz = (n) => 440 * 2 ** ((n - 69) / 12)
const samples = (t) => Math.round(t * rate)
let seed, left, right, size, loop
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return seed / 2147483648 - 1
}
function begin(name, duration, circular = false) {
  seed = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 907)
  loop = circular
  size = samples(duration)
  left = new Float32Array(size)
  right = new Float32Array(size)
}
function add(start, duration, gain, pan, generator) {
  const offset = samples(start)
  const l = gain * sqrt(1 - pan),
    r = gain * sqrt(1 + pan)
  const n = samples(duration)
  for (let i = 0; i < n; i++) {
    const j = loop ? (i + offset + size) % size : i + offset
    if (j < 0 || j >= size) continue
    const x = generator(i / rate) * min(1, (n - i) / 200)
    left[j] += x * l
    right[j] += x * r
  }
}
// 弱低通的多组反馈梳状线，循环段跨越乐句边缘，尾音不会被门切掉。
function space(wet, sustain) {
  const a = left.slice(),
    b = right.slice()
  for (const [k, seconds] of [0.029, 0.0341, 0.0412, 0.0471, 0.0577, 0.0619, 0.0719, 0.0827].entries()) {
    const dt = samples(seconds)
    const delay = new Float32Array(dt)
    const out = k % 2 ? right : left
    const src = k % 2 ? a : b
    let damp = 0
    const pre = loop ? min(size, samples(2.4)) : 0
    for (let i = -pre; i < size; i++) {
      const j = (i + pre) % dt
      damp += 0.46 * (delay[j] - damp)
      delay[j] = src[i < 0 ? size + i : i] + damp * sustain
      if (i >= 0) out[i] += wet * damp
    }
  }
}
mkdirSync('public/sounds', { recursive: true })
function exportSound(name, music, boost = 1) {
  const file = 'public/sounds/' + name
  let peak = 0,
    sum = 0
  const pcm = new Int16Array(size * (music ? 2 : 1))
  for (let i = 0; i < size; i++) {
    sum += left[i] ** 2 + right[i] ** 2
    peak = max(peak, Math.abs(left[i]), Math.abs(right[i]))
  }
  const gain = music ? 0.15 / sqrt(sum / size / 2) : min(0.125 / sqrt(sum / size / 2), 1.4 / peak) * boost
  const encode = (x) => Math.round(30200 * tanh(x))
  for (let i = 0; i < size; i++) {
    const f = gain * (loop ? 1 : min(1, i / 42, (size - i) / (0.07 * rate)))
    if (music) {
      pcm[i * 2] = encode(left[i] * f)
      pcm[i * 2 + 1] = encode(right[i] * f)
    } else pcm[i] = encode(0.5 * (left[i] + right[i]) * f)
  }
  const buffer = Buffer.from(pcm.buffer)
  if (music) {
    const p = spawnSync(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-y',
        '-f',
        's16le',
        '-ar',
        rate,
        '-ac',
        2,
        '-i',
        'pipe:0',
        '-codec:a',
        'libmp3lame',
        '-b:a',
        '160k',
        file + '.mp3',
      ],
      { input: buffer },
    )
    if (p.status !== 0) throw p.error || Error(p.stderr.toString())
  } else {
    const header = Buffer.alloc(44)
    header.write('RIFF')
    header.writeUInt32LE(36 + buffer.length, 4)
    header.write('WAVEfmt ', 8)
    header.writeUInt32LE(16, 16)
    header.writeUInt16LE(1, 20)
    header.writeUInt16LE(1, 22)
    header.writeUInt32LE(rate, 24)
    header.writeUInt32LE(2 * rate, 28)
    header.writeUInt16LE(2, 32)
    header.writeUInt16LE(16, 34)
    header.write('data', 36)
    header.writeUInt32LE(buffer.length, 40)
    writeFileSync(file + '.wav', Buffer.concat([header, buffer]))
  }
  console.log(name, (size / rate).toFixed(2) + 's')
}

// 振荡器按瞬时频率积分。音高滑落、金属非整数泛音和滤波噪声分别塑造冲击、共鸣、气流。
function tone(at, d, freq, amp, fall = 0, sweep = 0, decay = 5, pan = 0) {
  add(at, d, amp, pan, (t) => {
    const phase = tau * (freq * t + (fall ? (sweep * (1 - exp(-fall * t))) / fall : 0))
    return sin(phase) * exp((-decay * t) / d) * min(1, t * 600)
  })
}
function wash(at, d, lo, hi, amp, attack = 0.01, decay = 4, pan = 0) {
  let a = 0,
    b = 0
  const slow = 1 - exp((-tau * lo) / rate),
    fast = 1 - exp((-tau * hi) / rate)
  add(at, d, amp, pan, (t) => {
    const noise = random()
    a += (noise - a) * slow
    b += (noise - b) * fast
    return (b - a) * min(t / attack, 1) * exp((-decay * max(0, t - attack)) / d)
  })
}
function bell(at, f, g, d = 1.8, pan = 0) {
  for (const [r, w] of [
    [1, 1],
    [2.013, 0.39],
    [2.86, 0.12],
    [4.07, 0.08],
    [6.1, 0.09],
  ])
    tone(at, d, r * f, g * w, 0, 0, 4 + r, pan)
}
function drum(at, g, base = 54, pan = 0) {
  tone(at, 0.9, base, g, 23, 95, 7, pan)
  tone(at, 0.5, base * 1.55, 0.43 * g, 38, 132, 6, pan)
  tone(at, 0.28, base * 2.08, 0.27 * g, 14, 55, 5, pan)
  wash(at, 0.18, 130, 3150, 0.8 * g, 0.002, 6, pan)
  wash(at, 0.36, 80, 460, 0.91 * g, 0.001, 5, pan)
}
function rise(at, d, g) {
  wash(at, d * 1.4, 1900, 11000, g, d, 13, -0.5)
  wash(at, d * 1.55, 1100, 9800, g * 0.74, d, 12, 0.5)
}
// 旋律声部。按音符生成色彩不同的吹奏、拉弦、拨弦与圆号声。
function note(type, at, n, d, g, pan = 0) {
  const f = hz(n),
    w = tau * f
  const vibrato = tau * (5 + 0.3 * random()),
    phase = random() * 3
  if (type === 'pluck') {
    add(at, d, g, pan, (t) => {
      const p = w * (t + 0.00018 * (1 - exp(-40 * t)) + 0.00021 * sin(vibrato * t) * min(1, t))
      return (
        min(1, t * 320) *
        exp((-3 * t) / d) *
        (sin(p) +
          0.45 * sin(p * 2.003) * exp(-5 * t) +
          0.24 * sin(p * 3.01) * exp(-9 * t) +
          0.19 * sin(p * 5.02) * exp(-16 * t))
      )
    })
    wash(at, 0.06, 1700, 7400, 0.15 * g, 0.002, 6, pan)
    return
  }
  const a = { flute: 0.075, horn: 0.085, string: 0.19, ost: 0.014, bass: 0.032 }[type]
  const release = type === 'ost' ? 0.081 : type === 'string' ? 0.39 : 0.16
  if (type === 'flute') wash(at, d + 0.08, 1100, 3300, 0.27 * g, 0.04, 2, pan)
  add(at, d + release, g, pan, (t) => {
    const env = min(1, t / a) * max(0, min(1, 1 - (t - d) / release))
    const v = sin(t * vibrato + phase)
    const p = w * (t + 0.000118 * v * min(1, 2 * t))
    if (type === 'flute') {
      const q = p + w * 0.00073 * exp(-39 * t)
      return env * (sin(q) + 0.28 * sin(q * 2) + 0.095 * sin(3 * q)) * (0.94 + 0.06 * v)
    }
    if (type === 'horn')
      return (
        env *
        (0.8 * sin(p) +
          0.55 * sin(2 * p) * env +
          0.28 * sin(3 * p) +
          0.15 * sin(4 * p) +
          0.1 * sin(5 * p) * env)
      )
    if (type === 'bass')
      return env * (sin(p) + 0.33 * sin(2 * p) + 0.18 * sin(3.006 * p) + 0.074 * sin(4 * p))
    const chord = (q) =>
      sin(q) + 0.4 * sin(q * 2) + 0.3 * sin(q * 3) + 0.18 * sin(4 * q) + 0.13 * sin(5 * q) + 0.1 * sin(6 * q)
    return (
      env *
      (chord(p) + chord(p * 1.004 + phase) + chord(p * 0.996 - phase)) *
      0.56 *
      (type === 'ost' ? exp(-6 * t) : 1)
    )
  })
}
function phrase(type, start, beat, notes, gain, pan) {
  for (const [pos, n, len = 1, accent = 1] of notes)
    note(type, start + pos * beat, n, len * beat - 0.045, gain * accent, pan)
}

if (wanted('battle')) {
  begin('battle', 64, true)
  // “烽火令”，D 小调 120 BPM。八小节为一段，A/B/A'/尾声。
  const D = [38, 50, 57, 62, 65],
    B = [34, 53, 58, 62, 65],
    C = [36, 52, 55, 60, 64]
  const G = [31, 50, 55, 58, 62],
    F = [29, 48, 53, 57, 60],
    A = [33, 52, 57, 61, 64]
  const progression = [
    D,
    D,
    B,
    C,
    D,
    F,
    G,
    A,
    B,
    C,
    D,
    D,
    B,
    G,
    A,
    A,
    D,
    D,
    B,
    C,
    D,
    F,
    G,
    A,
    B,
    C,
    F,
    D,
    G,
    B,
    A,
    A,
  ]
  const call = [
    [0, 62, 1.5],
    [1.5, 65, 0.5],
    [2, 69, 2.5],
    [5, 67, 0.5],
    [5.5, 65, 0.5],
    [6, 62, 1.5],
    [8, 65, 1.4],
    [9.5, 67, 0.5],
    [10, 69, 1.5],
    [12, 72, 2],
    [14, 67, 1.4],
    [16, 69, 2],
    [18, 65, 1],
    [19, 62, 1],
    [20, 60, 2.5],
    [23, 57, 0.85],
    [24, 58, 1.5],
    [25.5, 60, 0.5],
    [26, 62, 1],
    [27, 65, 1],
    [28, 64, 2],
    [30, 61, 1.5],
  ]
  const answer = [
    [0, 74, 2.5],
    [3, 72, 1],
    [4, 76, 2.5],
    [7, 74, 0.5],
    [7.5, 72, 0.5],
    [8, 69, 3.5],
    [12, 65, 1],
    [13, 67, 1],
    [14, 69, 1.5],
    [16, 70, 1.5],
    [17.5, 69, 0.5],
    [18, 65, 1.5],
    [20, 67, 1.5],
    [22, 62, 1],
    [23, 65, 1],
    [24, 64, 3],
    [27, 62, 0.85],
    [28, 61, 2.75],
  ]
  phrase('horn', 0, 0.5, call, 0.29, -0.1)
  phrase('flute', 16, 0.5, answer, 0.245, 0.12)
  phrase('horn', 32, 0.5, call, 0.33, 0.06)
  phrase(
    'string',
    32,
    0.5,
    call.map(([p, n, d]) => [p, n + 12, d]),
    0.16,
    -0.32,
  )
  phrase(
    'horn',
    48,
    0.5,
    [
      [0, 65, 1.5],
      [1.5, 67, 0.5],
      [2, 69, 2],
      [4, 72, 3],
      [7, 67, 1],
      [8, 69, 2.9],
      [11, 65, 1],
      [12, 62, 3.5],
      [16, 67, 2],
      [18, 65, 1],
      [19, 62, 1],
      [20, 65, 2.9],
      [23, 62, 0.7],
      [24, 64, 1.5],
      [26, 61, 1],
      [27, 57, 1],
      [28, 61, 2],
    ],
    0.29,
    -0.12,
  )
  progression.forEach(([bass, x, y, z, h], bar) => {
    const t = bar * 2,
      soft = bar >= 8 && bar < 14
    const g = soft ? 0.69 : 1
    note('bass', t, bass, 1.79, 0.37)
    for (const [k, n] of [x, y, z, h].entries())
      note('string', t, n, 1.91, 0.118 + (bar > 15 ? 0.023 : 0), [-0.72, 0.57, -0.34, 0.74][k])
    for (const [k, n] of [x, y, x, z, x, y, z, y].entries()) {
      if (bar === 31 && k > 3) break
      note('ost', t + k * 0.25, n, 0.16, (k % 3 === 0 ? 0.34 : 0.23) * g, -0.35)
      if (soft || bar >= 16) note('pluck', t + k * 0.25, n + 12, 0.71, k % 3 === 0 ? 0.154 : 0.105, 0.55)
    }
    for (const j of [0, 1.5, 2.5]) drum(t + j * 0.5, g * (j === 0 ? 0.85 : 0.52), j === 0 ? 51 : 77, 0.04)
    if (!soft) {
      drum(t + 1, 0.46, 111, -0.43)
      wash(t + 1, 0.42, 980, 7600, 0.29, 0.006, 6, -0.2)
      for (const j of [1, 3, 5, 6, 7]) wash(t + j * 0.25, 0.28, 4200, 12300, 0.106, 0.003, 6, 0.39)
    }
    if (bar % 4 === 3) {
      for (const j of [0, 1, 2, 3]) drum(t + 1.5 + j * 0.125, 0.25 + j * 0.098, 126 - j * 15, 0.7 - j * 0.34)
      rise(t + 0.73, 1.27, 0.16)
    }
    if (bar % 8 === 0) {
      bell(t, 147, 0.38, 3.7, 0.32)
      wash(t, 2.3, 2100, 9300, 0.33, 0.03, 6, 0.41)
    }
  })
  space(0.119, 0.66)
  exportSound('battle', true)
}

function cue(name, d, fn, wet = 0.115, boost = 1) {
  if (!wanted(name)) return
  begin(name, d)
  fn()
  space(wet, 0.54)
  exportSound(name, false, boost)
}
function sweep(t, d, g) {
  wash(t, d, 300, 2700, g, d * 0.34, 6)
  wash(t + d * 0.15, d * 0.7, 1300, 8800, g * 0.47, d * 0.23, 7)
  tone(t, d, 145, 0.17 * g, 13, 490, 5)
}
function embers(at, d, g) {
  wash(at, d, 72, 1100, g, 0.024, 4)
  wash(at, d, 1500, 8340, 0.23 * g, 0.03, 5)
  for (let j = 0; j < 50; j++) {
    const dt = (1 + random()) * d * 0.42
    wash(at + dt, 0.025, 0.1, 5900, 0.51 * g * exp((-dt * 4) / d), 0.001, 7)
  }
}
cue(
  'click',
  0.34,
  () => {
    bell(0, 850, 0.25, 0.16)
    bell(0.032, 1275, 0.26, 0.3)
  },
  0.09,
  0.58,
)
cue('start', 1.87, () => {
  drum(0, 0.7)
  drum(0.21, 1)
  rise(0, 0.21, 0.42)
  for (const [j, n] of [50, 57, 62, 65, 69, 74].entries()) bell(0.053 * j, hz(n), 0.31, 1.6)
})
cue('sword', 0.48, () => {
  sweep(0, 0.34, 1)
  bell(0.092, 936, 0.145, 0.31)
  tone(0.076, 0.31, 78, 0.27, 19, 390)
})
cue('slash', 0.84, () => {
  sweep(0, 0.37, 1)
  sweep(0.083, 0.42, 0.82)
  bell(0.104, 734, 0.22, 0.56)
  embers(0.12, 0.62, 0.91)
  drum(0.13, 0.52, 90)
})
cue('dash', 0.69, () => {
  sweep(0, 0.53, 1)
  embers(0.04, 0.49, 0.61)
  tone(0.009, 0.43, 95, 0.38, 18, 128)
  wash(0.01, 0.53, 210, 1250, 0.92, 0.24, 9)
})
cue(
  'warn',
  0.81,
  () => {
    rise(0, 0.43, 0.59)
    for (const n of [57, 62, 69]) tone(0, 0.69, hz(n), 0.18, 9, -hz(n) * 0.65, 2)
  },
  0.17,
  0.69,
)
cue(
  'fire',
  1.64,
  () => {
    rise(0, 0.033, 0.46)
    drum(0.04, 1, 44)
    drum(0.12, 0.65, 61)
    embers(0.04, 1.44, 2.6)
    tone(0.04, 1.42, 55, 0.52, 8, 52)
  },
  0.175,
)
cue(
  'hit',
  0.37,
  () => {
    drum(0, 0.6, 91)
    wash(0, 0.12, 425, 4800, 0.85, 0.002, 7)
    bell(0.007, 561, 0.15, 0.2)
  },
  0.08,
  0.84,
)

cue('bolt', 0.57, () => {
  tone(0, 0.39, 320, 0.5, 12, 822)
  wash(0, 0.33, 700, 7100, 0.6, 0.017)
  bell(0.045, 1332, 0.28, 0.48)
})
cue('missile', 0.72, () => {
  sweep(0, 0.41, 0.8)
  for (const f of [340, 515, 688]) tone(0, 0.55, f, 0.23, 8, f * 1.56)
  for (const [i, f] of [1180, 1325, 1580].entries()) bell(i * 0.074, f, 0.12, 0.48)
})
cue('ice', 1.33, () => {
  wash(0, 1.21, 350, 7500, 0.6, 0.079)
  for (let i = 0; i < 21; i++) {
    const at = 0.55 * (1 + random()) ** 2 * 0.48
    bell(at, 1800 + random() * 1200, 0.104, 0.35 + 0.17 * random())
    wash(at, 0.06, 1100, 10800, 0.53, 0.002, 7)
  }
  tone(0.075, 0.89, 157, 0.26, 12, 377)
})
cue(
  'star',
  1.75,
  () => {
    rise(0, 0.046, 0.48)
    for (const n of [86, 89, 93, 98]) tone(0, 0.47, hz(n), 0.12, 12, -hz(n) * 0.87)
    drum(0.05, 1.1, 52)
    wash(0.05, 1.26, 160, 5600, 1.77, 0.02, 6)
    for (const [i, n] of [74, 81, 84, 86, 89, 93, 98].entries()) bell(0.05 + 0.053 * i, hz(n), 0.17, 1.2)
  },
  0.17,
)
function stringSnap(g) {
  wash(0, 0.083, 670, 4700, 0.7 * g, 0.002, 8)
  for (let j = 1; j <= 4; j++) tone(0, 0.25, 185 * j, (g * 0.38) / j, 68, 118 * j)
  wash(0.011, 0.3, 670, 4000, 0.61 * g, 0.07, 6)
}
cue('bow', 0.37, () => stringSnap(1))
cue('pierce', 0.76, () => {
  stringSnap(0.9)
  sweep(0.045, 0.57, 0.78)
  tone(0.066, 0.47, 613, 0.11, 11, 1200)
  tone(0.06, 0.61, 103, 0.19, 7, 187)
})
cue('wind', 0.65, () => {
  wash(0, 0.63, 90, 2300, 1, 0.18, 5)
  wash(0.11, 0.5, 910, 8000, 0.52, 0.19, 7)
  tone(0, 0.37, 822, 0.13, 8, -652)
  tone(0.15, 0.48, 286, 0.09, 9, 627)
})
cue('rain', 1.64, () => {
  wash(0, 1.52, 270, 6000, 0.53, 0.21, 5)
  for (let j = 0; j < 12; j++) {
    const at = j * 0.09 + 0.021 * (1 + random())
    tone(at, 0.32, 692 + random() * 370, 0.064, 10, 803)
    drum(at + 0.135, 0.17, 126 + random() * 39)
    wash(at + 0.135, 0.127, 380, 7500, 0.55, 0.002, 7)
  }
})
cue(
  'arrowHit',
  0.32,
  () => {
    wash(0, 0.07, 245, 5700, 0.75, 0.002, 4)
    tone(0, 0.16, 260, 0.34, 35, 412)
    tone(0.01, 0.28, 97, 0.61, 46, 20)
  },
  0.05,
  0.88,
)
cue(
  'hurt',
  0.43,
  () => {
    wash(0, 0.29, 60, 1230, 0.72, 0.007, 6)
    tone(0, 0.37, 86, 0.39, 23, 124)
    tone(0.02, 0.33, 103, 0.21, 15, 80)
  },
  0.078,
  0.84,
)
cue(
  'kill',
  1.09,
  () => {
    drum(0, 0.63)
    sweep(0, 0.33, 0.59)
    for (const [i, n] of [62, 69, 74, 77].entries()) bell(i * 0.066, hz(n), 0.3, 0.92)
  },
  0.142,
)
cue(
  'death',
  1.66,
  () => {
    drum(0, 0.78, 38)
    wash(0, 1.5, 100, 670, 0.68, 0.018)
    for (const [i, n] of [58, 53, 50].entries()) bell(0.15 * i, hz(n), 0.26, 1.3)
    tone(0, 1.5, 58, 0.4, 4, 154)
  },
  0.18,
)
cue('level', 1.02, () => {
  for (const [i, n] of [69, 74, 78, 81, 86].entries()) bell(0.072 * i, hz(n), 0.24, 0.76)
})
cue(
  'gold',
  0.5,
  () => {
    bell(0, 1420, 0.13, 0.29)
    bell(0.059, 2130, 0.15, 0.36)
  },
  0.072,
  0.53,
)
cue(
  'buy',
  0.62,
  () => {
    for (const [i, n] of [72, 79, 84, 88].entries()) bell(0.043 * i, hz(n), 0.15, 0.45)
    wash(0, 0.15, 1000, 7000, 0.27, 0.003)
  },
  0.09,
  0.72,
)
cue('tower', 0.69, () => {
  drum(0.005, 0.53, 66)
  wash(0, 0.47, 320, 5200, 0.57, 0.033, 5)
  for (const f of [152, 305, 462]) tone(0, 0.57, f, 0.21, 14, f * 2)
})
function rubble() {
  drum(0.009, 1, 42)
  drum(0.135, 0.72, 56)
  drum(0.34, 0.46, 41)
  wash(0.02, 1.69, 39, 681, 2, 0.12, 4)
  for (let i = 0; i < 24; i++) {
    const at = 0.58 * (1 + random())
    const g = exp(-at * 1.88)
    wash(at, 0.17, 120, 5100, 0.85 * g, 0.002, 5)
    tone(at, 0.13, 223 + 114 * random(), 0.39 * g, 40, 320)
  }
}
cue('collapse', 1.74, rubble, 0.157)
cue(
  'crystal',
  2.31,
  () => {
    rubble()
    for (let i = 0; i < 30; i++) bell(0.48 * (1 + random()), 1320 + 1040 * random(), 0.212, 1.2)
    wash(0, 1.65, 1500, 7200, 0.97, 0.046, 6)
  },
  0.18,
)
cue(
  'recall',
  1.36,
  () => {
    wash(0, 1.26, 410, 4700, 0.43, 0.36, 5)
    for (const [j, n] of [62, 65, 69, 72, 74, 77].entries()) bell(j * 0.119, hz(n), 0.19, 0.72)
  },
  0.168,
)
cue(
  'spawn',
  1.1,
  () => {
    rise(0, 0.21, 0.28)
    for (const n of [62, 69, 74, 81]) bell(0.17, hz(n), 0.16, 0.84)
  },
  0.18,
)

if (wanted('lobby')) {
  // “云海流光”，E 羽，三拍，80 BPM。第一遍以拨弦引出，第二遍由笛子接续。
  begin('lobby', 72, true)
  const E = [40, 47, 52, 55, 62],
    G = [31, 50, 55, 59, 62],
    C = [36, 48, 55, 59, 64]
  const A = [33, 48, 52, 55, 62],
    D = [38, 50, 54, 57, 64],
    B = [35, 47, 52, 57, 62]
  const score = [
    E,
    E,
    C,
    D,
    G,
    D,
    A,
    B,
    E,
    D,
    C,
    G,
    A,
    C,
    B,
    B,
    E,
    E,
    C,
    D,
    G,
    D,
    A,
    B,
    C,
    D,
    G,
    E,
    A,
    C,
    B,
    E,
  ]
  score.forEach(([bass, x, y, z, h], bar) => {
    const t = bar * 2.25
    note('bass', t, bass, 2.09, 0.145)
    for (const [j, n] of [x, y, z, h].entries())
      note('string', t, n, 2.14, 0.084, [-0.79, 0.33, 0.77, -0.36][j])
    const arp = bar % 2 ? [x, z, h, y, z, h] : [x, y, z, h, y, z]
    for (const [j, n] of arp.entries()) {
      if ((bar % 4 === 3 && j > 2) || (bar < 8 && j === 4)) continue
      const at = t + j * 0.375 + 0.012 * random()
      note('pluck', at, n + 12, 1.78, (j === 0 ? 0.25 : 0.17) + 0.029 * random(), -0.37)
      note('pluck', at + 0.56, n + 12, 1.31, 0.044, 0.67)
    }
    if (bar % 4 === 0) {
      bell(t, hz(h + 12), 0.155, 3.64, 0.64)
      wash(t, 6, 385, 2250, 0.042, 2.12, 2, 0.39)
    }
    if (bar >= 8 && bar < 30) {
      drum(t, 0.158, 67)
      wash(t + 0.75, 0.82, 5100, 12400, 0.047, 0.015, 6, -0.59)
      wash(t + 1.87, 0.36, 4900, 13100, 0.034, 0.02, 5, -0.49)
    }
  })
  const motif = [
    [1, 71, 1],
    [2, 74, 0.5],
    [2.5, 76, 1.7],
    [5, 74, 1],
    [6, 71, 2],
    [8, 69, 0.5],
    [8.5, 67, 0.5],
    [9, 69, 2.1],
    [12, 67, 1.7],
    [14, 69, 0.5],
    [14.5, 71, 1.2],
    [16, 74, 1.8],
    [18, 76, 2.5],
    [21, 74, 1],
    [22, 71, 1.5],
    [24, 76, 2.5],
    [27, 74, 1.5],
    [28.5, 71, 0.5],
    [29, 69, 1],
    [30, 67, 1.8],
    [32, 64, 1],
    [33, 62, 2.1],
    [36, 64, 1.5],
    [37.5, 67, 0.5],
    [38, 69, 1],
    [39, 71, 2.5],
    [42, 69, 1],
    [43, 67, 0.5],
    [43.5, 64, 3],
  ]
  phrase('pluck', 0, 0.75, motif, 0.46, 0.12)
  phrase('pluck', 0.552, 0.75, motif, 0.105, 0.63)
  phrase('flute', 36, 0.75, motif.slice(0, 16), 0.265, 0.16)
  phrase(
    'flute',
    54,
    0.75,
    [
      [0, 76, 2],
      [2, 79, 0.5],
      [2.5, 81, 1.7],
      [4.5, 79, 0.5],
      [5, 76, 1],
      [6, 74, 2],
      [8, 71, 1],
      [9, 67, 2.2],
      [12, 69, 2],
      [14, 71, 1],
      [15, 74, 2.5],
      [18, 71, 1],
      [19, 67, 0.7],
      [19.75, 64, 3],
    ],
    0.25,
    0.16,
  )
  space(0.143, 0.762)
  exportSound('lobby', true)
}

for (const name of ['win', 'lose']) {
  if (!wanted(name)) continue
  const won = name === 'win'
  begin(name, 8.3)
  const chords = won
    ? [
        [34, 53, 58, 62, 65],
        [36, 55, 60, 64, 67],
        [38, 57, 62, 66, 69],
      ]
    : [
        [38, 50, 57, 62, 65],
        [34, 53, 58, 62, 65],
        [26, 50, 53, 57, 62],
      ]
  const melody = won
    ? [
        [0, 65, 0.65],
        [0.65, 69, 0.35],
        [1, 70, 0.8],
        [2, 72, 0.65],
        [2.65, 76, 0.35],
        [3, 79, 0.8],
        [4, 78, 3],
      ]
    : [
        [0, 74, 1.5],
        [1.5, 72, 0.5],
        [2, 70, 1.5],
        [3.5, 69, 0.5],
        [4, 65, 1],
        [5, 62, 2],
      ]
  phrase(won ? 'horn' : 'flute', 0.14, 0.79, melody, 0.32, 0.09)
  phrase(
    'pluck',
    0.17,
    0.79,
    melody.map(([p, n, d]) => [p, n + 12, d + 0.32]),
    0.21,
    -0.38,
  )
  for (const [j, [bass, ...chord]] of chords.entries()) {
    const t = 0.14 + j * 1.58,
      d = j === 2 ? 3.28 : 1.48
    note('bass', t, bass, d, 0.34)
    for (const [k, n] of chord.entries()) {
      note('string', t, n, d, 0.21, 0.42 * k - 0.63)
      if (won || j === 2) bell(t + k * 0.07, hz(n + 12), 0.19, 2.72)
    }
    if (won || !j) drum(t, 0.78, j === 0 ? 45 : 62)
    if (won) wash(t, 1.72, 1600, 11100, 0.25, 0.03, 6)
  }
  space(0.135, 0.728)
  exportSound(name, true)
}

if (names.includes('--verify')) {
  // 通过浏览器解码项目实际文件并采样总线波形。路由仅在本次测试页面内生效。
  const { stripTypeScriptTypes } = await import('node:module')
  const { readFileSync } = await import('node:fs')
  const { launch } = await import('./browser.mjs')
  const browser = await launch()
  try {
    const page = await browser.newPage()
    page.on('pageerror', (e) => console.error(e))
    await page.route('http://test.local/**', (route) => {
      const url = new URL(route.request().url())
      if (url.pathname === '/')
        return route.fulfill({ contentType: 'text/html', body: '<button>unlock</button>' })
      if (!/^\/sounds\/\w+\.(mp3|wav)$/.test(url.pathname)) return route.abort()
      return route.fulfill({ path: 'public' + url.pathname })
    })
    await page.goto('http://test.local/')
    await page.addScriptTag({
      content: stripTypeScriptTypes(readFileSync('src/audio.ts', 'utf8')).replace(
        'export class AudioBus',
        'window.AudioBus=class AudioBus',
      ),
    })
    await page.evaluate(() => {
      window.bus = new window.AudioBus()
      document.querySelector('button').onclick = () => bus.unlock()
    })
    await page.click('button')
    await page.waitForFunction(() => bus.status().musicPlaying && bus.status().decoded.length === 3, null, {
      timeout: 10000,
    })
    const report = await page.evaluate(async () => {
      const delay = (ms) => new Promise((r) => setTimeout(r, ms))
      const meter = bus.ctx.createAnalyser()
      bus.output.connect(meter)
      async function measure() {
        const samples = new Float32Array(meter.fftSize)
        let peak = 0
        for (let i = 0; i < 6; i++) {
          await delay(30)
          meter.getFloatTimeDomainData(samples)
          for (const x of samples) peak = Math.max(peak, Math.abs(x))
        }
        return Number(peak.toFixed(5))
      }
      const tracks = {},
        effects = {}
      const waitTrack = async () => {
        for (let i = 0; i < 150 && !bus.main; i++) await delay(20)
        if (!bus.main) throw Error('未就绪 ' + bus.requested)
      }
      for (const track of ['lobby', 'battle', 'win', 'lose', 'battle']) {
        if (track !== 'lobby') bus.scene(track)
        await waitTrack()
        tracks[track] = { seconds: bus.main.buffer.duration, loop: bus.main.loop, peak: await measure() }
        if (tracks[track].peak < 0.001) throw Error(track)
      }
      for (let i = 0; i < 150 && bus.status().decoded.length !== 32; i++) await delay(20)
      if (bus.status().decoded.length !== 32) throw Error('未完成战斗音频预载')
      bus.set(0.8, 0.8, true)
      await delay(200)
      const muted = await measure()
      if (muted > 0.0001) throw Error('静音失败')
      bus.set(0, 0.8, false)
      await delay(500)
      for (const key of bus.status().decoded.filter((k) => !(k in tracks))) {
        bus.play(key)
        effects[key] = await measure()
        if (effects[key] < 0.001 || !bus.status().played[key]) throw Error(key)
        for (const s of bus.layers) s.stop()
        await delay(90)
      }
      bus.play('sword', 0.11)
      bus.play('sword', 1)
      await delay(30)
      if (bus.status().played.sword !== 3) throw Error('近场音效被小兵抢占')
      bus.scene('lobby')
      bus.scene('win')
      bus.scene('battle')
      await waitTrack()
      if (
        bus.status().activeEffects ||
        bus.status().played.lobby !== 1 ||
        bus.status().played.win !== 1 ||
        bus.status().played.battle !== 3
      )
        throw Error('快速重开时音频状态异常')
      return {
        tracks,
        muted,
        effects,
        state: bus.status().state,
        decoded: bus.status().decoded.length,
        failed: bus.status().failed,
      }
    })
    console.log(JSON.stringify({ chrome: browser.version(), ...report }, null, 2))
  } finally {
    await browser.close()
  }
}
