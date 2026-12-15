import { mkdirSync, writeFileSync } from 'node:fs'
import { World, type Difficulty, type Role } from '../src/sim'
import { pilot } from '../tests/pilot'

// 只读战场状态，玩家每 100ms 通过同一个测试控制器发出动作，模拟仍按 60Hz 推进。
// 样本是固定策略对局，用来检查节奏和 AI 行为，不代表真人胜率。
function match(difficulty: Difficulty, role: Role, mode: 'pilot' | 'idle') {
  const world = new World(role, false, difficulty)
  const enemies = world.heroes.filter((h) => h.team === 1)
  const states: Record<string, number> = {}
  const structures: number[] = []
  let focusSamples = 0
  for (let turn = 0; turn < 9000 && world.winner === null; turn++) {
    if (mode === 'pilot') for (const action of pilot(world)) world.action(action)
    world.step(0.1)
    for (const enemy of enemies) states[enemy.state] = (states[enemy.state] ?? 0) + 1
    // 每个采样点最多计一次：至少两个存活敌人选中同一名可见蓝方英雄。
    const focused = world.heroes.some(
      (h) =>
        h.team === 0 &&
        h.alive &&
        !h.hidden &&
        enemies.filter((e) => e.alive && e.target === h.id).length >= 2,
    )
    if (focused) focusSamples++
    for (const e of world.events) if (e.type === 'collapse' || e.type === 'crystal') structures.push(e.x)
    world.events.length = 0
  }
  const { score, winner, time } = world
  const destroyed = structures.filter((x) => (winner === 0 ? x > 50 : x < 50))
  const sequential = destroyed.join(',') === (winner === 0 ? '64,78,92' : '36,22,8')
  const inTarget = time >= 300 && time <= 600
  if (winner === null || !sequential || (mode === 'pilot' && difficulty === 1 && !inTarget))
    process.exitCode = 1
  return {
    difficulty,
    role: world.player.name,
    mode,
    seconds: +time.toFixed(2),
    score,
    winner,
    inTarget,
    destroyed,
    sequential,
    focusSamples,
    enemyStateSamples: states,
    enemyItems: enemies.map((u) => u.items),
  }
}

const matches = []
for (const level of [0, 1, 2, 3] as const) {
  for (const mode of ['pilot', 'idle'] as const) {
    for (const role of [0, 1, 2, 3, 4, 5] as const) {
      const game = match(level, role, mode)
      matches.push(game)
      console.log(level, mode, game.role, game.seconds, game.score, game.winner)
    }
  }
}
mkdirSync('artifacts/phase4', { recursive: true })
writeFileSync('artifacts/phase4/difficulty.json', JSON.stringify(matches, null, 2) + '\n')
