// 挑戦状: one question sent to a friend, who tries to give a rarer answer than the sender. No name, no group, one answer.
import { QUESTIONS, dayOf, diceOf, oneIn, type Challenge, type ChallengeRes, type MyChallenge, type Slot } from '../lib/game'
import { editionOf, questionsOf, shareOf } from './bank'
import { empty, fail, json, playOf, player, resolve, tallyOf, type E, type Play } from './api'
import { gather, sharedGroup } from './groups'
import { report } from './report'

type Row = { id: string; pid: string; day: number; edition: number; qi: number; ans: string }

function newId() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789'
  return [...crypto.getRandomValues(new Uint8Array(10))].map((b) => abc[b % abc.length]).join('')
}
async function rowOf(db: D1Database, id: unknown) {
  if (typeof id !== 'string' || !/^[a-z0-9]{10}$/.test(id)) return null
  return db.prepare('SELECT id, pid, day, edition, qi, ans FROM challenges WHERE id = ?').bind(id).first<Row>()
}
/** A player's challenge for one question, made the first time it is asked for. */
async function ensure(db: D1Database, pid: string, c: Omit<Row, 'id' | 'pid'>) {
  await db.prepare('INSERT OR IGNORE INTO challenges (id, pid, day, edition, qi, ans, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(newId(), pid, c.day, c.edition, c.qi, c.ans, Date.now()).run()
  return (await db.prepare('SELECT id FROM challenges WHERE pid = ? AND day = ? AND edition = ? AND qi = ?').bind(pid, c.day, c.edition, c.qi).first<{ id: string }>())!.id
}
const repliesOf = async (db: D1Database, id: string) =>
  (await db.prepare("SELECT COUNT(*) AS replies, COALESCE(SUM(res = 'win'), 0) AS beaten FROM challenge_replies WHERE cid = ?").bind(id).first<{ replies: number; beaten: number }>()) ?? { replies: 0, beaten: 0 }

/** The question a link asks, for the page's title and link preview. Holds nothing of the sender's answer but its rarity. */
export async function preview(db: D1Database, id: string) {
  const c = await rowOf(db, id)
  if (!c) return null
  const q = questionsOf(c.day, c.edition)[c.qi]
  const { counts, total } = await tallyOf(db, q.id)
  return { day: c.day, edition: c.edition, q: c.qi, subject: q.subject, text: q.text, note: q.note, share: shareOf(q, c.ans, counts.get(c.ans) ?? 0, total) }
}

/** Shares of about 1 in 10 to 1 in 30: rare enough to boast of, and a friend can still beat it. */
const FAIR = { min: 1 / 30, max: 1 / 10 }
const fair = (share: number) => share >= FAIR.min && share <= FAIR.max

/** The rarest fair answer of a finished game (the rarest of all when none is fair), as a challenge ready to send: the link must exist before the button is tapped. */
async function mine(request: Request, env: E, url: URL) {
  const { pid } = player(request)
  const day = Number(url.searchParams.get('day'))
  const play = Number.isInteger(day) ? await playOf(env.DB, day, pid) : null
  if (!play?.done) return fail(403, 'not finished')
  let best: { qi: number; ans: string; share: number } | null = null
  for (const [qi, q] of questionsOf(day, play.edition).entries()) {
    const ans = play.answers[qi]?.a
    if (!ans) continue
    const { counts, total } = await tallyOf(env.DB, q.id)
    const share = shareOf(q, ans, counts.get(ans) ?? 0, total)
    if (!best || (fair(share) === fair(best.share) ? share < best.share : fair(share))) best = { qi, ans, share }
  }
  if (!best) return json(null)
  // A challenge that friends have answered stays the one shown, even when another answer would be picked by now.
  const kept = await env.DB.prepare('SELECT id, qi, ans FROM challenges WHERE pid = ? AND day = ? AND edition = ? AND id IN (SELECT cid FROM challenge_replies) ORDER BY created_at DESC LIMIT 1').bind(pid, day, play.edition).first<{ id: string; qi: number; ans: string }>()
  if (kept) best = { qi: kept.qi, ans: kept.ans, share: (await preview(env.DB, kept.id))!.share }
  const id = kept?.id ?? (await ensure(env.DB, pid, { day, edition: play.edition, qi: best.qi, ans: best.ans }))
  const body: MyChallenge = { id, text: questionsOf(day, play.edition)[best.qi].text, ans: best.ans, share: best.share, ...(await repliesOf(env.DB, id)) }
  return json(body)
}

/** Compares a friend's answer with the sender's, keeps it, and makes the friend's own link to pass on. */
async function settle(request: Request, db: D1Database, c: Row, pid: string, ans: string | null, play: Play | null): Promise<ChallengeRes> {
  const q = questionsOf(c.day, c.edition)[c.qi]
  const { counts, total } = await tallyOf(db, q.id)
  const of = (a: string) => shareOf(q, a, counts.get(a) ?? 0, total)
  const share = ans ? of(ans) : null
  const theirShare = of(c.ans)
  // Equal in the words both are shown with is a draw: a winner between two answers of "1 in 10" would look like a mistake.
  const res = share === null ? 'lose' : ans === c.ans ? 'same' : oneIn(share) === oneIn(theirShare) ? 'draw' : share < theirShare ? 'win' : share > theirShare ? 'lose' : 'draw'
  const r = await db.prepare('INSERT OR IGNORE INTO challenge_replies (cid, pid, ans, res, created_at) VALUES (?, ?, ?, ?, ?)').bind(c.id, pid, ans, res, Date.now()).run()
  if (r.meta.changes) {
    const before = await db.prepare('SELECT 1 AS x FROM plays WHERE pid = ? AND (day != ? OR done = 1) LIMIT 1').bind(pid, c.day).first()
    report(request, pid, 'Server Challenge Answer', { res: ans ? res : 'pass', fresh: before ? 0 : 1 })
  }
  const today = dayOf(Date.now())
  // Today's question: the friend can play the rest of today against the sender. Only the sender's squares are told here;
  // the answers come after the friend has asked to play against them and finished.
  let vs: ChallengeRes['vs'] = null
  if (c.day === today) {
    const theirs = await playOf(db, c.day, c.pid)
    vs = { total: theirs?.total ?? 0, done: !!theirs?.done, group: await sharedGroup(db, c.pid, pid) }
  }
  return {
    ans,
    share,
    theirs: c.ans,
    theirShare,
    res,
    next: ans ? await ensure(db, pid, { day: c.day, edition: c.edition, qi: c.qi, ans }) : null,
    left: c.day === today && play ? play.answers.filter((a) => a === null).length : QUESTIONS,
    vs,
  }
}

async function view(request: Request, env: E, url: URL) {
  const { pid } = player(request)
  const c = await rowOf(env.DB, url.searchParams.get('id'))
  if (!c) return fail(404, 'この挑戦状は見つかりませんでした')
  const owner = c.pid === pid
  const said = owner ? null : await env.DB.prepare('SELECT ans FROM challenge_replies WHERE cid = ? AND pid = ?').bind(c.id, pid).first<{ ans: string | null }>()
  let result: ChallengeRes | null = null
  if (!owner) {
    const play = await playOf(env.DB, c.day, pid)
    // Someone who has met this question in their own game has already answered it.
    const met = play?.edition === c.edition ? play.answers[c.qi]?.a : null
    if (said || met) result = await settle(request, env.DB, c, pid, said ? said.ans : met!, play)
  }
  const body: Challenge = { owner, result, ...(owner ? await repliesOf(env.DB, c.id) : { replies: 0, beaten: 0 }) }
  return json(body)
}

async function answer(request: Request, env: E) {
  const { pid, setCookie } = player(request)
  const b = (await request.json().catch(() => null)) as { id?: unknown; text?: unknown; pass?: unknown } | null
  const c = await rowOf(env.DB, b?.id)
  if (!c || c.pid === pid) return fail(404, 'この挑戦状は見つかりませんでした')
  const init = setCookie ? { headers: { 'set-cookie': setCookie } } : {}
  let play = setCookie ? null : await playOf(env.DB, c.day, pid)
  const said = await env.DB.prepare('SELECT ans FROM challenge_replies WHERE cid = ? AND pid = ?').bind(c.id, pid).first<{ ans: string | null }>()
  if (said) return json({ ok: true, result: await settle(request, env.DB, c, pid, said.ans, play) }, init)
  if (b?.pass) return json({ ok: true, result: await settle(request, env.DB, c, pid, null, play) }, init)
  const text = (typeof b?.text === 'string' ? b.text : '').trim().slice(0, 40)
  if (!text) return json({ ok: false, why: 'wrong' }, init)
  const q = questionsOf(c.day, c.edition)[c.qi]
  const r = await resolve(request, env, q, text)
  if ('why' in r) return json({ ok: false, why: r.why }, init)

  // Today's question: the answer is also the friend's first step in today's game, which then has one question less.
  let finished = false
  const inGame = c.day === dayOf(Date.now()) && c.edition === (play?.edition ?? editionOf(c.day)) && !play?.answers[c.qi]
  if (inGame) {
    const { counts, total } = await tallyOf(env.DB, q.id)
    const slot: NonNullable<Slot> = { a: r.display, d: diceOf(shareOf(q, r.display, counts.get(r.display) ?? 0, total)), raw: text, c: 1 }
    play ??= { answers: empty(), total: 0, done: false, edition: c.edition }
    play.answers[c.qi] = slot
    play.total += slot.d
    play.done = finished = play.answers.every((a) => a !== null)
    const up = 'INSERT INTO tally (qid, ans, n) VALUES (?, ?, 1) ON CONFLICT(qid, ans) DO UPDATE SET n = n + 1'
    await env.DB.batch([
      env.DB.prepare(
        'INSERT INTO plays (day, pid, total, done, answers, created_at, edition) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(day, pid) DO UPDATE SET total = excluded.total, done = excluded.done, answers = excluded.answers',
      ).bind(c.day, pid, play.total, play.done ? 1 : 0, JSON.stringify(play.answers), Date.now(), play.edition),
      env.DB.prepare(up).bind(q.id, ''),
      env.DB.prepare(up).bind(q.id, r.display),
    ])
    if (finished) report(request, pid, 'Server Finish', { day: c.day, total: play.total })
  }
  return json({ ok: true, result: await settle(request, env.DB, c, pid, r.display, play) }, init)
}

/** A friend who has answered asks to play against the sender: the two are put in one group. */
async function versus(request: Request, env: E) {
  const { pid, setCookie } = player(request)
  const b = (await request.json().catch(() => null)) as { id?: unknown; name?: unknown; piece?: unknown } | null
  const c = await rowOf(env.DB, b?.id)
  if (!c || c.pid === pid) return fail(404, 'この挑戦状は見つかりませんでした')
  // Only someone who has seen the result: they answered the challenge, or met its question in their own game.
  let said = setCookie ? null : await env.DB.prepare('SELECT 1 AS x FROM challenge_replies WHERE cid = ? AND pid = ?').bind(c.id, pid).first()
  if (!said && !setCookie) {
    const play = await playOf(env.DB, c.day, pid)
    said = play?.edition === c.edition && play.answers[c.qi] ? { x: 1 } : null
  }
  if (!said) return fail(403, '先に挑戦状に答えてください')
  const g = await gather(request, env, c.pid, pid, b)
  return 'error' in g ? fail(400, g.error) : json(g)
}

export async function handleChallenge(request: Request, env: E, url: URL): Promise<Response> {
  if (request.method === 'GET') return url.pathname === '/api/challenge/mine' ? mine(request, env, url) : view(request, env, url)
  if (url.pathname === '/api/challenge/answer') return answer(request, env)
  if (url.pathname === '/api/challenge/vs') return versus(request, env)
  return fail(404, 'not found')
}
