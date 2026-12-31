// Everything under /api/. The pages never see a question's answers except through these replies.
import { QUESTIONS, SUBJECTS, PREFS, dayOf, diceOf, type AnswerRes, type Result, type ResultQ, type Slot, type Today } from '../lib/game'
import { norm } from '../lib/norm'
import { editionOf, findAnswer, questionsOf, shareOf } from './bank'
import type { Question } from './bank/types'
import { judge } from './judge'
import { handleChallenge } from './challenge'
import { handleGroup, mineOf } from './groups'
import { me } from './me'
import { report } from './report'

export type E = Env & { OPENAI_API_KEY?: string; IP_SALT?: string }

export const json = (data: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(data), { ...init, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...init.headers } })
export const fail = (status: number, error: string) => json({ error }, { status })

async function sha(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
}
export const ipHash = (request: Request, env: E) => sha((request.headers.get('cf-connecting-ip') ?? 'local') + (env.IP_SALT ?? ''))

/** The player's id: a random cookie. Returns the id and, for a new player, the header that sets it. */
export function player(request: Request): { pid: string; setCookie?: string } {
  const m = /(?:^|;\s*)sq_pid=([a-f0-9-]{36})/.exec(request.headers.get('cookie') ?? '')
  if (m) return { pid: m[1] }
  const pid = crypto.randomUUID()
  return { pid, setCookie: `sq_pid=${pid}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax` }
}

/** Counts one more use of `key`; false when that goes over `max`. */
export async function allow(db: D1Database, key: string, max: number) {
  const r = await db.prepare('INSERT INTO counters (key, n) VALUES (?, 1) ON CONFLICT(key) DO UPDATE SET n = n + 1 RETURNING n').bind(key).first<{ n: number }>()
  return (r?.n ?? 1) <= max
}

export type Play = { answers: Slot[]; total: number; done: boolean; edition: number }
export async function playOf(db: D1Database, day: number, pid: string): Promise<Play | null> {
  const r = await db.prepare('SELECT answers, total, done, edition FROM plays WHERE day = ? AND pid = ?').bind(day, pid).first<{ answers: string; total: number; done: number; edition: number }>()
  return r ? { answers: JSON.parse(r.answers), total: r.total, done: !!r.done, edition: r.edition } : null
}
/** The edition a page not yet in a game was showing. A page opened before editions existed sends none: the first. */
const shownEdition = (day: number, v: unknown) => (v === editionOf(day) ? editionOf(day) : 1)
export const empty = (): Slot[] => Array.from({ length: QUESTIONS }, () => null)

/** How many players gave each answer to a question; '' is everyone who finished it. */
export async function tallyOf(db: D1Database, qid: string) {
  const { results } = await db.prepare('SELECT ans, n FROM tally WHERE qid = ?').bind(qid).all<{ ans: string; n: number }>()
  const m = new Map(results.map((r) => [r.ans, r.n]))
  return { counts: m, total: m.get('') ?? 0 }
}

async function today(request: Request, env: E) {
  const { pid, setCookie } = player(request)
  const day = dayOf(Date.now())
  const play = setCookie ? null : await playOf(env.DB, day, pid)
  const players = await env.DB.prepare('SELECT COUNT(*) AS c FROM plays WHERE day = ?').bind(day).first<{ c: number }>()
  const mine = setCookie ? { groups: [], rivals: [], piece: null } : await mineOf(env.DB, day, pid)
  const edition = play?.edition ?? editionOf(day)
  const body: Today = {
    ...mine,
    day,
    edition,
    questions: questionsOf(day, edition).map((q) => ({ subject: q.subject, text: q.text, note: q.note })),
    answers: play?.answers ?? empty(),
    total: play?.total ?? 0,
    done: play?.done ?? false,
    players: players?.c ?? 0,
  }
  return json(body, setCookie ? { headers: { 'set-cookie': setCookie } } : {})
}

/** What a typed text counts as: a listed answer, an answer judged before, or one the model judges now. */
export async function resolve(request: Request, env: E, q: Question, text: string): Promise<{ display: string } | { why: 'wrong' | 'unknown' }> {
  const listed = findAnswer(q, text)
  if (listed) return { display: listed }
  if (q.closed) return { why: 'wrong' }
  const key = norm(text)
  if (!key) return { why: 'wrong' }
  const seen = await env.DB.prepare('SELECT verdict, display FROM judged WHERE qid = ? AND norm = ?').bind(q.id, key).first<{ verdict: string; display: string | null }>()
  if (seen) return seen.verdict === 'ok' && seen.display ? { display: seen.display } : { why: 'wrong' }

  const hour = Math.floor(Date.now() / 3600000)
  const cap = Number(env.JUDGE_DAILY_CAP) || 3000
  const ip = await ipHash(request, env)
  // Kept for the daily review by hand: no model, the model could not be asked, or it was not sure.
  const keep = async (): Promise<{ why: 'unknown' }> => {
    if (await allow(env.DB, `miss:${ip}:${hour}`, 60)) {
      const now = Date.now()
      await env.DB.prepare('INSERT INTO misses (qid, norm, raw, first_at, last_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(qid, norm) DO UPDATE SET n = n + 1, last_at = excluded.last_at')
        .bind(q.id, key, text, now, now)
        .run()
    }
    return { why: 'unknown' }
  }
  if (!env.OPENAI_API_KEY) return keep()
  if (!(await allow(env.DB, `judge:${ip}:${hour}`, 20))) return keep()
  if (!(await allow(env.DB, `judge-day:${Math.floor(hour / 24)}`, cap))) return keep()
  const v = await judge(env.OPENAI_API_KEY, env.JUDGE_MODEL, q, text)
  if (!v || v.verdict === 'unsure') return keep()
  // An accepted answer may be a listed one in another spelling, or a new one.
  const display = v.display ? (findAnswer(q, v.display) ?? v.display) : null
  await env.DB.prepare('INSERT OR IGNORE INTO judged (qid, norm, verdict, display, raw, model, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(q.id, key, v.verdict, display, text, env.JUDGE_MODEL, Date.now())
    .run()
  return v.verdict === 'ok' && display ? { display } : { why: 'wrong' }
}

async function answer(request: Request, env: E) {
  const { pid, setCookie } = player(request)
  const b = (await request.json().catch(() => null)) as { day?: number; edition?: number; q?: number; text?: string; pass?: boolean } | null
  const now = dayOf(Date.now())
  const no = (r: AnswerRes) => json(r)
  // A game started before midnight in Japan may be finished after it.
  if (!b || typeof b.day !== 'number' || (b.day !== now && b.day !== now - 1)) return no({ ok: false, why: 'day' })
  const day = b.day
  const play = (setCookie ? null : await playOf(env.DB, day, pid)) ?? { answers: empty(), total: 0, done: false, edition: shownEdition(day, b.edition) }
  const qi = play.answers.findIndex((a) => a === null)
  if (qi < 0 || b.q !== qi) return no({ ok: false, why: 'order' })
  const q = questionsOf(day, play.edition)[qi]
  const text = (b.text ?? '').trim().slice(0, 40)

  let slot: NonNullable<Slot>
  let share = 0
  const { counts, total } = await tallyOf(env.DB, q.id)
  if (b.pass) {
    slot = { a: null, d: 0, raw: '' }
  } else {
    if (!text) return no({ ok: false, why: 'wrong' })
    const r = await resolve(request, env, q, text)
    if ('why' in r) return no({ ok: false, why: r.why })
    // The share is taken among the players before this one.
    share = shareOf(q, r.display, counts.get(r.display) ?? 0, total)
    slot = { a: r.display, d: diceOf(share), raw: text }
  }

  // An answer brought in from a challenge does not count as having started the game.
  const first = play.answers.every((a) => !a || a.c)
  play.answers[qi] = slot
  play.total += slot.d
  play.done = play.answers.every((a) => a !== null)
  const up = 'INSERT INTO tally (qid, ans, n) VALUES (?, ?, 1) ON CONFLICT(qid, ans) DO UPDATE SET n = n + 1'
  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO plays (day, pid, total, done, answers, created_at, edition) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(day, pid) DO UPDATE SET total = excluded.total, done = excluded.done, answers = excluded.answers',
    ).bind(day, pid, play.total, play.done ? 1 : 0, JSON.stringify(play.answers), Date.now(), play.edition),
    env.DB.prepare(up).bind(q.id, ''),
    ...(slot.a ? [env.DB.prepare(up).bind(q.id, slot.a)] : []),
  ])
  if (first) report(request, pid, 'Server Start', { day })
  if (play.done) report(request, pid, 'Server Finish', { day, total: play.total })
  const res: AnswerRes = { ok: true, display: slot.a ?? '', dice: slot.d, share, total: play.total, done: play.done, answers: play.answers }
  return json(res, setCookie ? { headers: { 'set-cookie': setCookie } } : {})
}

async function result(request: Request, env: E, url: URL) {
  const { pid } = player(request)
  const day = Number(url.searchParams.get('day'))
  const play = Number.isInteger(day) ? await playOf(env.DB, day, pid) : null
  // The answers of a day are only shown to a player who has finished it.
  if (!play?.done) return fail(403, 'not finished')
  const qs = questionsOf(day, play.edition)
  const votes = await env.DB.prepare(`SELECT qid, v FROM votes WHERE pid = ? AND qid IN (${qs.map(() => '?').join(',')})`).bind(pid, ...qs.map((q) => q.id)).all<{ qid: string; v: number }>()
  const voted = new Map(votes.results.map((r) => [r.qid, r.v]))
  const questions: ResultQ[] = []
  for (const [i, q] of qs.entries()) {
    const { counts, total } = await tallyOf(env.DB, q.id)
    const names = new Set([...q.answers.map((a) => a[0]), ...counts.keys()])
    names.delete('')
    const all = [...names].map((a) => ({ a, n: counts.get(a) ?? 0, share: shareOf(q, a, counts.get(a) ?? 0, total) })).sort((x, y) => y.share - x.share)
    const given = all.filter((x) => x.n > 0)
    const mine = play.answers[i]
    questions.push({
      subject: q.subject,
      text: q.text,
      mine,
      share: mine?.a ? shareOf(q, mine.a, counts.get(mine.a) ?? 0, total) : null,
      count: total,
      top: all.slice(0, 5).map(({ a, share }) => ({ a, share })),
      rare: given.length ? { a: given[given.length - 1].a, share: given[given.length - 1].share } : null,
      vote: voted.get(q.id) ?? 0,
    })
  }
  const rank = await env.DB.prepare('SELECT COUNT(*) AS c, COALESCE(SUM(total < ?), 0) AS lower FROM plays WHERE day = ? AND done = 1').bind(play.total, day).first<{ c: number; lower: number }>()
  const players = rank?.c ?? 1
  const body: Result = { day, total: play.total, players, ahead: players > 1 ? (rank?.lower ?? 0) / (players - 1) : 0, questions }
  return json(body)
}

/** The question a vote or an appeal is about, from the day and the place in it. */
async function pick(db: D1Database, pid: string, b: { day?: unknown; edition?: unknown; q?: unknown } | null) {
  if (!b || typeof b.day !== 'number' || typeof b.q !== 'number') return null
  const now = dayOf(Date.now())
  if (b.day < 1 || b.day > now) return null
  const play = await playOf(db, b.day, pid)
  return questionsOf(b.day, play?.edition ?? shownEdition(b.day, b.edition))[b.q] ?? null
}

async function vote(request: Request, env: E) {
  const { pid } = player(request)
  const b = (await request.json().catch(() => null)) as { day?: number; q?: number; v?: number } | null
  const q = await pick(env.DB, pid, b)
  if (!q || (b!.v !== 1 && b!.v !== -1)) return fail(400, 'bad request')
  await env.DB.prepare('INSERT INTO votes (qid, pid, v, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(qid, pid) DO UPDATE SET v = excluded.v').bind(q.id, pid, b!.v, Date.now()).run()
  return json({ ok: true })
}

async function appeal(request: Request, env: E) {
  const { pid } = player(request)
  const b = (await request.json().catch(() => null)) as { day?: number; q?: number; text?: string } | null
  const q = await pick(env.DB, pid, b)
  const text = (b?.text ?? '').trim().slice(0, 40)
  if (!q || !norm(text)) return fail(400, 'bad request')
  if (!(await allow(env.DB, `appeal:${await ipHash(request, env)}:${Math.floor(Date.now() / 3600000)}`, 30))) return fail(429, 'too many')
  await env.DB.prepare('INSERT OR IGNORE INTO appeals (qid, norm, raw, pid, created_at) VALUES (?, ?, ?, ?, ?)').bind(q.id, norm(text), text, pid, Date.now()).run()
  return json({ ok: true })
}

async function suggest(request: Request, env: E) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const s = (k: string, max: number) => (typeof b?.[k] === 'string' ? (b[k] as string).trim().slice(0, max) : '')
  const question = s('question', 120)
  if (question.length < 4) return fail(400, 'お題を入力してください')
  const ip = await ipHash(request, env)
  if (!(await allow(env.DB, `suggest:${ip}:${Math.floor(Date.now() / 3600000)}`, 5))) return fail(429, '投稿が多すぎます。しばらくしてからお試しください')
  const subject = s('subject', 10)
  const pref = s('pref', 10)
  await env.DB.prepare('INSERT INTO suggestions (subject, question, answers, name, pref, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind((SUBJECTS as readonly string[]).includes(subject) ? subject : null, question, s('answers', 300) || null, s('name', 20) || null, PREFS.includes(pref) ? pref : null, ip, Date.now())
    .run()
  return json({ ok: true })
}

export async function handleApi(request: Request, env: E, url: URL): Promise<Response> {
  const route = `${request.method} ${url.pathname}`
  if (route === 'GET /api/today') return today(request, env)
  if (route === 'GET /api/result') return result(request, env, url)
  if (route === 'GET /api/me') return me(request, env)
  if (route === 'GET /api/group') return handleGroup(request, env, url)
  if (route === 'GET /api/challenge' || route === 'GET /api/challenge/mine') return handleChallenge(request, env, url)
  if (request.method === 'POST') {
    // Posts come only from the site's own pages.
    const origin = request.headers.get('origin')
    if (origin && new URL(origin).host !== url.host) return fail(403, 'forbidden')
    if (url.pathname === '/api/answer') return answer(request, env)
    if (url.pathname === '/api/vote') return vote(request, env)
    if (url.pathname === '/api/appeal') return appeal(request, env)
    if (url.pathname === '/api/suggest') return suggest(request, env)
    if (url.pathname.startsWith('/api/challenge/')) return handleChallenge(request, env, url)
    if (url.pathname.startsWith('/api/group/')) return handleGroup(request, env, url)
  }
  return fail(404, 'not found')
}
