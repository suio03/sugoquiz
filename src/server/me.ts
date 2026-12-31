// GET /api/me: what the player carries from day to day (the long road, the rank, the days played).
import { dayOf } from '../lib/game'
import { progressOf } from '../lib/progress'
import { json, player, type E } from './api'

/** The squares of the finisher in the middle of a day, best first: half of the finishers (and ties with them) are at or over it. */
const CUT =
  'SELECT ?1 AS day, total AS cut FROM plays WHERE day = ?1 AND done = 1 ORDER BY total DESC LIMIT 1 OFFSET (SELECT (COUNT(*) - 1) / 2 FROM plays WHERE day = ?1 AND done = 1)'

/**
 * The cut of each of `days`. A day is still open until the day after it ends (a game begun before midnight may be
 * finished after it), so today's and yesterday's are worked out each time; older ones are kept in `cuts` once known.
 */
async function cutsOf(db: D1Database, days: number[], now: number) {
  const cuts = new Map<number, number>()
  if (!days.length) return cuts
  const closed = days.filter((d) => d <= now - 2)
  if (closed.length) {
    const { results } = await db.prepare('SELECT day, cut FROM cuts WHERE day >= ? AND day <= ?').bind(closed[0], closed[closed.length - 1]).all<{ day: number; cut: number }>()
    for (const r of results) cuts.set(r.day, r.cut)
  }
  const missing = days.filter((d) => !cuts.has(d))
  if (!missing.length) return cuts
  const found = await db.batch<{ day: number; cut: number }>(missing.map((d) => db.prepare(CUT).bind(d)))
  const keep: D1PreparedStatement[] = []
  for (const f of found) {
    const r = f.results[0]
    if (!r) continue
    cuts.set(r.day, r.cut)
    if (r.day <= now - 2) keep.push(db.prepare('INSERT OR IGNORE INTO cuts (day, cut) VALUES (?, ?)').bind(r.day, r.cut))
  }
  if (keep.length) await db.batch(keep)
  return cuts
}

export async function me(request: Request, env: E) {
  const { pid, setCookie } = player(request)
  const now = dayOf(Date.now())
  // A visitor without the cookie has played nothing; no cookie is given for looking.
  if (setCookie) return json(progressOf([], new Map(), now))
  const { results } = await env.DB.prepare('SELECT day, total, done FROM plays WHERE pid = ? ORDER BY day').bind(pid).all<{ day: number; total: number; done: number }>()
  const rows = results.map((r) => ({ day: r.day, total: r.total, done: !!r.done }))
  const cuts = await cutsOf(env.DB, rows.filter((r) => r.done).map((r) => r.day), now)
  return json(progressOf(rows, cuts, now))
}
