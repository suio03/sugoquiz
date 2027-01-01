// 組 (groups): people who share an invite link, play the same daily questions and compare.
import { report } from './report'
import { MAX_MEMBERS, PIECES, QUESTIONS, TAIKAI, dayOf, type GroupQ, type GroupView, type Member, type MyGroup, type Rival, type Slot } from '../lib/game'
import { questionsOf } from './bank'
import { allow, fail, ipHash, json, player, type E } from './api'

const MAX_GROUPS = 8 // groups one player can be in

/** A typed name with control characters and outer spaces removed, at most `max` characters. */
const clean = (v: unknown, max: number) => (typeof v === 'string' ? [...v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, '').trim()].slice(0, max).join('') : '')
const pieceOf = (v: unknown) => ((PIECES as readonly string[]).includes(v as string) ? (v as string) : PIECES[0])
const marks = (n: number) => Array.from({ length: n }, () => '?').join(',')

function newId() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789'
  return [...crypto.getRandomValues(new Uint8Array(10))].map((b) => abc[b % abc.length]).join('')
}

/** The player's groups, piece, and the other members of those groups as pieces on today's road. */
export async function mineOf(db: D1Database, day: number, pid: string): Promise<{ groups: MyGroup[]; rivals: Rival[]; piece: string | null }> {
  const { results: groups } = await db
    .prepare('SELECT g.id, g.name, m.piece, (SELECT COUNT(*) FROM members x WHERE x.gid = g.id) AS count FROM members m JOIN groups g ON g.id = m.gid WHERE m.pid = ? ORDER BY m.joined_at')
    .bind(pid)
    .all<{ id: string; name: string; piece: string; count: number }>()
  if (!groups.length) return { groups: [], rivals: [], piece: null }
  const { results: others } = await db
    .prepare(`SELECT m.pid, m.name, m.piece, COALESCE(p.total, 0) AS total FROM members m LEFT JOIN plays p ON p.pid = m.pid AND p.day = ? WHERE m.gid IN (${marks(groups.length)}) AND m.pid != ? GROUP BY m.pid ORDER BY m.joined_at LIMIT 12`)
    .bind(day, ...groups.map((g) => g.id), pid)
    .all<{ pid: string; name: string; piece: string; total: number }>()
  return { groups: groups.map(({ id, name, count }) => ({ id, name, count })), rivals: others.map(({ name, piece, total }) => ({ name, piece, total })), piece: groups[0].piece }
}

/** The group two players are both in, if any. */
export const sharedGroup = async (db: D1Database, a: string, b: string) =>
  (await db.prepare('SELECT x.gid FROM members x JOIN members y ON y.gid = x.gid WHERE x.pid = ? AND y.pid = ? ORDER BY x.joined_at LIMIT 1').bind(a, b).first<{ gid: string }>())?.gid ?? null

const HOST = '出題者'
const GUEST = '挑戦者'

/**
 * Puts `guest`, who answered a 挑戦状 of `host` and asked to play against them, in a group with `host`. The friends who
 * answer one player's challenges gather in one group: a group of the host's own with nobody else in it yet, or one made
 * here. A group the host shares with other people is never used: those people did not ask for a stranger.
 */
export async function gather(request: Request, env: E, host: string, guest: string, b: { name?: unknown; piece?: unknown } | null): Promise<{ id: string } | { error: string }> {
  const db = env.DB
  const both = await sharedGroup(db, host, guest)
  if (both) return { id: both }
  if (!(await allow(db, `join:${await ipHash(request, env)}:${Math.floor(Date.now() / 3600000)}`, 30))) return { error: 'しばらくしてからお試しください' }
  const mine = await db.prepare('SELECT COUNT(*) AS c FROM members WHERE pid = ?').bind(guest).first<{ c: number }>()
  if ((mine?.c ?? 0) >= MAX_GROUPS) return { error: `入れる組は${MAX_GROUPS}つまでです` }
  const now = Date.now()
  const size = '(SELECT COUNT(*) FROM members x WHERE x.gid = g.id)'
  let gid = (
    await db
      .prepare(`SELECT g.id FROM groups g JOIN members m ON m.gid = g.id AND m.pid = g.owner WHERE g.owner = ?1 AND ((g.via = 'challenge' AND ${size} < ?2) OR ${size} = 1) ORDER BY COALESCE(g.via = 'challenge', 0) DESC, g.created_at LIMIT 1`)
      .bind(host, MAX_MEMBERS)
      .first<{ id: string }>()
  )?.id
  if (!gid) {
    // The host is in it under the name and piece of their latest group, or a stand-in.
    const was = await db.prepare('SELECT name, piece FROM members WHERE pid = ? ORDER BY joined_at DESC LIMIT 1').bind(host).first<{ name: string; piece: string }>()
    gid = newId()
    await db.batch([
      db.prepare("INSERT INTO groups (id, name, owner, created_at, via) VALUES (?, 'みんなの組', ?, ?, 'challenge')").bind(gid, host, now),
      db.prepare('INSERT INTO members (gid, pid, name, piece, joined_at) VALUES (?, ?, ?, ?, ?)').bind(gid, host, was?.name ?? HOST, was?.piece ?? PIECES[0], now - 1), // listed before the friend
    ])
  }
  const { results: there } = await db.prepare('SELECT name FROM members WHERE gid = ?').bind(gid).all<{ name: string }>()
  // Stand-in names are numbered from the second on, so two friends without names can be told apart.
  const stand = there.filter((m) => m.name.startsWith(GUEST)).length
  const name = clean(b?.name, 10) || (stand ? `${GUEST}${stand + 1}` : GUEST)
  const piece = (PIECES as readonly string[]).includes(b?.piece as string) ? (b!.piece as string) : PIECES[there.length % PIECES.length]
  await db.prepare('INSERT OR IGNORE INTO members (gid, pid, name, piece, joined_at) VALUES (?, ?, ?, ?, ?)').bind(gid, guest, name, piece, now).run()
  report(request, guest, 'Server Group Join', { via: 'challenge' })
  return { id: gid }
}

async function view(request: Request, env: E, url: URL) {
  const { pid } = player(request)
  const id = url.searchParams.get('id') ?? ''
  const g = /^[a-z0-9]{10}$/.test(id) ? await env.DB.prepare('SELECT id, name, owner FROM groups WHERE id = ?').bind(id).first<{ id: string; name: string; owner: string }>() : null
  if (!g) return fail(404, 'この組は見つかりませんでした')
  // `back=1`: the day before, to look at only (its questions are over).
  const now = dayOf(Date.now())
  const back = url.searchParams.get('back') === '1' && now > 1
  const day = back ? now - 1 : now
  const { results: rows } = await env.DB.prepare('SELECT pid, name, piece FROM members WHERE gid = ? ORDER BY joined_at').bind(id).all<{ pid: string; name: string; piece: string }>()
  const pids = rows.map((r) => r.pid)
  const { results: plays } = pids.length
    ? await env.DB.prepare(`SELECT day, pid, total, done, answers, edition FROM plays WHERE pid IN (${marks(pids.length)}) AND (day = ? OR day BETWEEN ? AND ?)`)
        .bind(...pids, day, TAIKAI.from, TAIKAI.to)
        .all<{ day: number; pid: string; total: number; done: number; answers: string; edition: number }>()
    : { results: [] }
  const of = (p: string, d: number) => plays.find((x) => x.pid === p && x.day === d)
  const slots = new Map(rows.map((r) => [r.pid, of(r.pid, day) ? (JSON.parse(of(r.pid, day)!.answers) as Slot[]) : null]))
  const members: Member[] = rows.map((r) => {
    const t = of(r.pid, day)
    const days = Array.from({ length: TAIKAI.to - TAIKAI.from + 1 }, (_, i) => of(r.pid, TAIKAI.from + i)?.total ?? null)
    return {
      name: r.name,
      piece: r.piece,
      me: r.pid === pid,
      total: t?.total ?? 0,
      done: !!t?.done,
      dice: Array.from({ length: QUESTIONS }, (_, i) => slots.get(r.pid)?.[i]?.d ?? null),
      days,
      sum: days.reduce<number>((s, n) => s + (n ?? 0), 0),
    }
  })
  const joined = pids.includes(pid)
  // The answers of the day are only shown to a member who has finished it.
  let answers: GroupQ[] | null = null
  if (!back && joined && of(pid, day)?.done) {
    answers = questionsOf(day, of(pid, day)!.edition).map((q, i) => {
      const given = rows.flatMap((r) => {
        const s = slots.get(r.pid)?.[i]
        // A member who began with the day's other set was asked something else here.
        return s && questionsOf(day, of(r.pid, day)!.edition)[i].id === q.id ? [{ name: r.name, piece: r.piece, a: s.a, d: s.d, twin: false }] : []
      })
      for (const x of given) x.twin = !!x.a && given.filter((y) => y.a === x.a).length > 1
      return { subject: q.subject, text: q.text, given }
    })
  }
  const body: GroupView = { id, name: g.name, day, owner: g.owner === pid, joined, full: rows.length >= MAX_MEMBERS, members, answers }
  return json(body)
}

async function create(request: Request, env: E) {
  const { pid, setCookie } = player(request)
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const name = clean(b?.name, 10)
  // No group name: an invitation sent straight from the result page. The owner can rename it later.
  const group = clean(b?.group, 16) || (name ? `${name}の組` : '')
  if (!group || !name) return fail(400, 'ニックネームを入力してください')
  if (!(await allow(env.DB, `group:${await ipHash(request, env)}:${Math.floor(Date.now() / 3600000)}`, 10))) return fail(429, 'しばらくしてからお試しください')
  const mine = await env.DB.prepare('SELECT COUNT(*) AS c FROM members WHERE pid = ?').bind(pid).first<{ c: number }>()
  if ((mine?.c ?? 0) >= MAX_GROUPS) return fail(400, `入れる組は${MAX_GROUPS}つまでです`)
  const id = newId()
  const now = Date.now()
  await env.DB.batch([
    env.DB.prepare('INSERT INTO groups (id, name, owner, created_at) VALUES (?, ?, ?, ?)').bind(id, group, pid, now),
    env.DB.prepare('INSERT INTO members (gid, pid, name, piece, joined_at) VALUES (?, ?, ?, ?, ?)').bind(id, pid, name, pieceOf(b?.piece), now),
  ])
  report(request, pid, 'Server Group Create')
  return json({ id, name: group }, setCookie ? { headers: { 'set-cookie': setCookie } } : {})
}

async function join(request: Request, env: E) {
  const { pid, setCookie } = player(request)
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const id = typeof b?.id === 'string' && /^[a-z0-9]{10}$/.test(b.id) ? b.id : ''
  const name = clean(b?.name, 10)
  if (!id || !name) return fail(400, 'ニックネームを入力してください')
  if (!(await allow(env.DB, `join:${await ipHash(request, env)}:${Math.floor(Date.now() / 3600000)}`, 30))) return fail(429, 'しばらくしてからお試しください')
  const g = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM members WHERE gid = ?1) AS c, (SELECT COUNT(*) FROM members WHERE gid = ?1 AND pid = ?2) AS me, (SELECT COUNT(*) FROM members WHERE pid = ?2) AS mine FROM groups WHERE id = ?1')
    .bind(id, pid)
    .first<{ c: number; me: number; mine: number }>()
  if (!g) return fail(404, 'この組は見つかりませんでした')
  if (!g.me && g.c >= MAX_MEMBERS) return fail(400, `この組は満員です（${MAX_MEMBERS}人まで）`)
  if (!g.me && g.mine >= MAX_GROUPS) return fail(400, `入れる組は${MAX_GROUPS}つまでです`)
  // Joining again changes the nickname and the piece.
  await env.DB.prepare('INSERT INTO members (gid, pid, name, piece, joined_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(gid, pid) DO UPDATE SET name = excluded.name, piece = excluded.piece')
    .bind(id, pid, name, pieceOf(b?.piece), Date.now())
    .run()
  if (!g.me) report(request, pid, 'Server Group Join')
  return json({ ok: true }, setCookie ? { headers: { 'set-cookie': setCookie } } : {})
}

async function leave(request: Request, env: E) {
  const { pid } = player(request)
  const b = (await request.json().catch(() => null)) as { id?: unknown } | null
  if (typeof b?.id !== 'string') return fail(400, 'bad request')
  await env.DB.prepare('DELETE FROM members WHERE gid = ? AND pid = ?').bind(b.id, pid).run()
  return json({ ok: true })
}

async function rename(request: Request, env: E) {
  const { pid } = player(request)
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const name = clean(b?.name, 16)
  if (typeof b?.id !== 'string' || !name) return fail(400, '組の名前を入力してください')
  const r = await env.DB.prepare('UPDATE groups SET name = ? WHERE id = ? AND owner = ?').bind(name, b.id, pid).run()
  if (!r.meta.changes) return fail(403, '組をつくった人だけが名前を変えられます')
  return json({ ok: true, name })
}

export async function handleGroup(request: Request, env: E, url: URL): Promise<Response> {
  if (request.method === 'GET') return view(request, env, url)
  if (url.pathname === '/api/group/create') return create(request, env)
  if (url.pathname === '/api/group/join') return join(request, env)
  if (url.pathname === '/api/group/leave') return leave(request, env)
  if (url.pathname === '/api/group/rename') return rename(request, env)
  return fail(404, 'not found')
}
