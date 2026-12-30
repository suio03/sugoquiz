// Judges answers the bank did not know, in the live database, with no deploy:
//   pnpm judge d1q6 比翼連理 ok            a new right answer, shown as typed
//   pnpm judge d1q3 暗記食パン ok アンキパン   another spelling of a listed answer
//   pnpm judge d1q4 坂本龍馬 no             wrong, and not listed for review again
//   pnpm judge list.tsv                    many at once: one "qid<TAB>answer<TAB>ok|no[<TAB>shown as]" per line
// Each judged answer leaves the review list (misses), and an open appeal for it is marked accepted or rejected. Add --local for the local database.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { norm } from '../src/lib/norm.ts'
import { spellings } from '../src/lib/spellings.ts'
import type { Question } from '../src/server/bank/types.ts'

const args = process.argv.slice(2).filter((a) => a !== '--local')
const where = process.argv.includes('--local') ? '--local' : '--remote'
const rows: string[][] =
  args.length === 1
    ? readFileSync(args[0], 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('\t').map((c) => c.trim()))
    : [args]

const days = new Map<string, Question[]>()
async function questionOf(qid: string) {
  const d = /^d(\d+)q\d+$/.exec(qid)?.[1]
  if (!d) return null
  if (!days.has(d)) days.set(d, (await import(`../src/server/bank/day${d}.ts`))[`day${d}`])
  const found = days.get(d)!.find((q) => q.id === qid)
  if (found || d !== '2') return found ?? null
  // Day 2 was replaced while it was being played; its first set is kept apart.
  return (await import('../src/server/bank/day2a.ts')).day2a.find((q) => q.id === qid) ?? null
}
/** The listed answer a text is a spelling of. */
function listed(q: Question, text: string) {
  for (const key of spellings(q, text))
    for (const [name, , ...more] of q.answers) if ([name, ...more].some((s) => norm(String(s)) === key)) return String(name)
  return null
}

const sq = (s: string) => `'${s.replace(/'/g, "''")}'`
const sql: string[] = []
let bad = 0
for (const [qid, raw, verdict, shown] of rows) {
  const q = qid ? await questionOf(qid) : null
  const key = raw ? norm(raw) : ''
  if (!q || !key || (verdict !== 'ok' && verdict !== 'no')) {
    console.log(`✗ cannot read: ${[qid, raw, verdict, shown].join(' ')}`)
    bad++
    continue
  }
  const gone = `DELETE FROM misses WHERE qid = ${sq(qid)} AND norm = ${sq(key)};`
  // A player's 「これも正解では？」 for this answer is settled with it.
  const settle = (v: string) => `UPDATE appeals SET status = '${v === 'ok' ? 'accepted' : 'rejected'}' WHERE qid = ${sq(qid)} AND norm = ${sq(key)} AND status = 'open';`
  const inBank = listed(q, raw)
  if (inBank) {
    console.log(`– ${qid} ${raw}: already in the bank as ${inBank}`)
    sql.push(gone, settle('ok'))
    continue
  }
  if (q.closed && verdict === 'no') {
    // The game already refuses it; only the appeal is left to settle.
    console.log(`× ${qid} ${raw}`)
    sql.push(gone, settle('no'))
    continue
  }
  if (q.closed) {
    console.log(`✗ ${qid} ${raw}: this question only takes answers from the bank`)
    bad++
    continue
  }
  const display = verdict === 'ok' ? (listed(q, shown || raw) ?? (shown || raw)) : null
  sql.push(
    `INSERT INTO judged (qid, norm, verdict, display, raw, model, created_at) VALUES (${sq(qid)}, ${sq(key)}, ${sq(verdict)}, ${display ? sq(display) : 'NULL'}, ${sq(raw)}, 'hand', ${Date.now()}) ON CONFLICT(qid, norm) DO UPDATE SET verdict = excluded.verdict, display = excluded.display, model = 'hand';`,
    gone,
    settle(verdict),
  )
  console.log(`${verdict === 'ok' ? '○' : '×'} ${qid} ${raw}${display && display !== raw ? ` → ${display}` : ''}`)
}
if (bad) {
  console.log(`${bad} line(s) could not be used; nothing was written.`)
  process.exit(1)
}
if (sql.length) {
  const file = join(mkdtempSync(join(tmpdir(), 'judge-')), 'judge.sql')
  writeFileSync(file, sql.join('\n'))
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'sugoquiz', where, '--yes', '--file', file], { stdio: ['ignore', 'ignore', 'inherit'] })
  console.log(`written to the ${where === '--remote' ? 'live' : 'local'} database`)
}
