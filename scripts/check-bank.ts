// Checks the question bank: node --experimental-strip-types scripts/check-bank.ts [day number]
import { norm } from '../src/lib/norm.ts'
import type { Question } from '../src/server/bank/types.ts'

const SUBJECTS = ['暮らし', '地理', 'エンタメ', '歴史', 'スポーツ', 'ことば', '雑学']
const only = process.argv[2] ? [Number(process.argv[2])] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]
let bad = 0
const err = (m: string) => {
  bad++
  console.log('  ✗ ' + m)
}

for (const d of only) {
  let day: Question[]
  try {
    day = (await import(`../src/server/bank/day${d}.ts`))[`day${d}`]
  } catch (e) {
    console.log(`day${d}: cannot load (${(e as Error).message})`)
    bad++
    continue
  }
  console.log(`day${d}`)
  if (day.length !== 7) err(`has ${day.length} questions, not 7`)
  day.forEach((q, i) => {
    // q8 on: a question that replaced one while its day was being played.
    if (q.id !== `d${d}q${i + 1}` && q.id !== `d${d}q${i + 8}`) err(`${q.id}: id should be d${d}q${i + 1}`)
    if (q.subject !== SUBJECTS[i]) err(`${q.id}: subject should be ${SUBJECTS[i]}`)
    if (/[。.]$/.test(q.text) || /[。.]$/.test(q.note)) err(`${q.id}: text or note ends with a period`)
    if (!q.rule) err(`${q.id}: no rule`)
    const seen = new Map<string, string>()
    const tiers = [0, 0, 0, 0, 0, 0, 0]
    for (const a of q.answers) {
      const [display, tier, ...alt] = a
      if (!(tier >= 1 && tier <= 6)) err(`${q.id}: ${display} has tier ${tier}`)
      tiers[tier]++
      for (const s of new Set([display, ...alt].map(norm))) {
        if (!s) err(`${q.id}: ${display} has an empty spelling`)
        const other = seen.get(s)
        if (other && other !== display) err(`${q.id}: 「${s}」 is a spelling of both ${other} and ${display}`)
        if (other === display && s === norm(display) && alt.map(norm).includes(s)) continue
        seen.set(s, display)
      }
      if (/[一-龠]/.test(display) && !alt.some((s) => /^[ぁ-ゖー]+$/.test(norm(s)))) {
        // On a complete list a reading shared by two answers belongs to the better-known one; the other has none.
        if (q.closed) console.log(`  note ${q.id}: ${display} has no hiragana reading`)
        else err(`${q.id}: ${display} has no hiragana reading`)
      }
    }
    const displays = q.answers.map((a) => a[0])
    if (new Set(displays).size !== displays.length) err(`${q.id}: an answer is listed twice`)
    console.log(`  ${q.id} ${q.answers.length} answers, tiers 1-6: ${tiers.slice(1).join(' ')}  ${q.text}`)
  })
}
process.exit(bad ? 1 : 0)
