// The question bank: server only. Nothing in src/routes or src/components may import this.
import { spellings } from '../../lib/spellings.ts'
import { norm } from '../../lib/norm'
import type { Question } from './types'
import { day1 } from './day1'
import { day2 } from './day2'
import { day2a } from './day2a.ts'
import { day3 } from './day3'
import { day4 } from './day4'
import { day5 } from './day5'
import { day6 } from './day6'
import { day7 } from './day7'
import { day8 } from './day8'
import { day9 } from './day9'
import { day10 } from './day10'
import { day11 } from './day11'
import { day12 } from './day12'
import { day13 } from './day13'
import { day14 } from './day14'

const DAYS: Question[][] = [day1, day2, day3, day4, day5, day6, day7, day8, day9, day10, day11, day12, day13, day14]
export const BANK_DAYS = DAYS.length

/** Days whose questions were replaced while people were playing: the set the day opened with (edition 1). */
const OPENED_WITH: Record<number, Question[]> = { 2: day2a }
/** The edition a game begun now gets. */
export const editionOf = (day: number) => (OPENED_WITH[day] ? 2 : 1)

/** The seven questions of a day. After the last written day the bank starts again from the first. */
export const questionsOf = (day: number, edition = editionOf(day)) =>
  (edition < editionOf(day) && OPENED_WITH[day]) || DAYS[(((day - 1) % DAYS.length) + DAYS.length) % DAYS.length]

/** Every question asked on a day, those of a replaced set last. */
export function allQuestionsOf(day: number) {
  const now = questionsOf(day)
  return [...now, ...questionsOf(day, 1).filter((q) => !now.some((x) => x.id === q.id))]
}

/** Share of players expected to give an answer of each tier before anyone has played. */
const PRIOR = [0, 0.22, 0.1, 0.06, 0.03, 0.01, 0.003]
/** Prior of an answer that is not on the list and was accepted later. */
export const NEW_PRIOR = 0.003
/** How many imagined players the prior is worth: real counts take over as players arrive. */
const PRIOR_WEIGHT = 200

type Index = { byNorm: Map<string, string>; prior: Map<string, number> }
const cache = new Map<string, Index>()
function indexOf(q: Question): Index {
  let ix = cache.get(q.id)
  if (!ix) {
    ix = { byNorm: new Map(), prior: new Map() }
    for (const [display, tier, ...alt] of q.answers) {
      ix.prior.set(display, PRIOR[tier])
      for (const s of [display, ...alt]) ix.byNorm.set(norm(s), display)
    }
    cache.set(q.id, ix)
  }
  return ix
}

/** The listed answer a typed text counts as, if any. */
export function findAnswer(q: Question, text: string) {
  const { byNorm } = indexOf(q)
  return spellings(q, text).map((s) => byNorm.get(s)).find((a) => a !== undefined) ?? null
}

/** Share of players who gave an answer: the prior blended with the real count. */
export function shareOf(q: Question, display: string, n: number, total: number) {
  const prior = indexOf(q).prior.get(display) ?? NEW_PRIOR
  return (prior * PRIOR_WEIGHT + n) / (PRIOR_WEIGHT + total)
}
