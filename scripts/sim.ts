import { mkdirSync, writeFileSync } from 'node:fs'
import { World } from '../src/sim'
import { pilot } from '../tests/pilot'
const games = []
for (const mode of ['idle', 'pilot'])
  for (const role of [0, 1, 2, 3, 4, 5] as const) {
    const w = new World(role)
    const targets = new Map(w.units.map((u) => [u.id, u.kind]))
    const basic = ['sword', 'bolt', 'bow', 'sword', 'sword', 'bolt'][role]
    const playerAttacks: Record<string, number> = {}
    const timeline = []
    const counts: Record<string, number> = {}
    const playerEvents: Record<string, number> = {}
    const states = new Set<string>()
    let maxPopulation = 0
    for (let turn = 0; turn < 9000 && w.winner === null; turn++) {
      if (mode === 'pilot') for (const action of pilot(w)) w.action(action)
      w.step(0.1)
      maxPopulation = Math.max(maxPopulation, w.units.length)
      for (const h of w.heroes) if (h !== w.player) states.add(h.state)
      for (const e of w.events) {
        if (e.id === w.player.id) playerEvents[e.type] = (playerEvents[e.type] || 0) + 1
        counts[e.type] = (counts[e.type] || 0) + 1
        if (e.type === basic && e.id === w.player.id) {
          const kind = targets.get(e.value) ?? 'minion'
          playerAttacks[kind] = (playerAttacks[kind] || 0) + 1
        }
        if (e.type === 'collapse' || e.type === 'crystal')
          timeline.push({ at: +w.time.toFixed(2), name: e.text, position: e.x })
      }
      w.events.length = 0
    }
    const players = w.heroes.map((h) => ({
      player: h === w.player,
      name: h.name,
      team: h.team,
      level: h.level,
      kills: h.kills,
      deaths: h.deaths,
      assists: h.assists,
      earned: h.earned,
      gold: h.gold,
      upgrades: h.items.filter((i) => i >= 6).length,
      items: h.items,
      damage: Math.round(h.damage),
    }))
    const summary = {
      mode,
      role: w.player.name,
      seconds: +w.time.toFixed(2),
      winner: w.winner,
      score: w.score,
    }
    console.log(
      summary,
      timeline.map((t) => [t.at, t.position]),
      playerAttacks,
    )
    games.push({
      ...summary,
      players,
      states: [...states],
      maxPopulation,
      counts,
      playerEvents,
      timeline,
      playerAttacks,
    })
  }
mkdirSync('artifacts/phase4', { recursive: true })
writeFileSync('artifacts/phase4/sim.json', JSON.stringify(games, null, 2) + '\n')
if (games.some((g) => g.winner === null)) process.exitCode = 1
