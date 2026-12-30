// Past days with every answer, for the /kako pages. Server only.
import { env } from 'cloudflare:workers'
import { dayOf } from '../lib/game'
import { allQuestionsOf, shareOf } from './bank'

export type ArchiveDay = {
  day: number
  questions: { subject: string; text: string; count: number; answers: { a: string; share: number; n: number }[] }[]
}

/** The newest day whose answers are public: yesterday in Japan. */
export const lastPublic = () => dayOf(Date.now()) - 1

export function list() {
  const out: { day: number; texts: string[] }[] = []
  for (let d = lastPublic(); d >= 1; d--) out.push({ day: d, texts: allQuestionsOf(d).map((q) => q.text) })
  return out
}

export async function day(n: number): Promise<ArchiveDay | null> {
  if (!Number.isInteger(n) || n < 1 || n > lastPublic()) return null
  const qs = allQuestionsOf(n)
  const { results } = await env.DB.prepare(`SELECT qid, ans, n FROM tally WHERE qid IN (${qs.map(() => '?').join(',')})`)
    .bind(...qs.map((q) => q.id))
    .all<{ qid: string; ans: string; n: number }>()
  return {
    day: n,
    questions: qs.map((q) => {
      const counts = new Map(results.filter((r) => r.qid === q.id).map((r) => [r.ans, r.n]))
      const total = counts.get('') ?? 0
      const names = new Set([...q.answers.map((a) => a[0]), ...counts.keys()])
      names.delete('')
      const answers = [...names].map((a) => ({ a, n: counts.get(a) ?? 0, share: shareOf(q, a, counts.get(a) ?? 0, total) })).sort((x, y) => y.share - x.share)
      return { subject: q.subject, text: q.text, count: total, answers }
    }),
  }
}
