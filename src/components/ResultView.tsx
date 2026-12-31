import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { GOAL, PIECES, SITE, STOP_AT, TAIKAI, dateLabel, dayLabel, groupResultText, inviteText, omikuji, oneIn, routeOf, shareText, standing, stopIndex, untilNext, type GroupView, type MyChallenge, type MyGroup, type Result, type Today } from '../lib/game'
import { api, finishedDays, inAppBrowser, markFinished, streakAt, track } from '../lib/client'
import { ChallengeCard } from './ChallengeCard'
import { Dice } from './Dice'
import { BashoCard, JourneyCard } from './Progress'
import type { Me } from '../lib/progress'
import Share, { Kinds, ShareIcon, copyText, lineHref, tagged, useSheet } from './Share'

const pct = (share: number) => (share >= 0.1 ? `${Math.round(share * 100)}%` : share >= 0.01 ? `${Number((share * 100).toFixed(1))}%` : '1%未満')

function Countdown() {
  const [ms, setMs] = useState<number | null>(null)
  useEffect(() => {
    const tick = () => setMs(untilNext(Date.now()))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])
  if (ms === null) return null
  const s = Math.floor(ms / 1000)
  const two = (n: number) => String(n).padStart(2, '0')
  return <b className="countdown">{two(Math.floor(s / 3600))}:{two(Math.floor(s / 60) % 60)}:{two(s % 60)}</b>
}

/**
 * What waits tomorrow, under the share cards: the next road, the time left, and the three-day tournament while it
 * is ahead or on. A player who has just finished has no other reason to come back.
 */
function Tomorrow({ day }: { day: number }) {
  const next = day + 1
  const road = routeOf(next)
  const taikai =
    next < TAIKAI.from ? '元日から「正月三が日すごろく大会」。3日間のマスを組で合計します'
    : next === TAIKAI.from ? 'あしたから「正月三が日すごろく大会」。3日間のマスを組で合計します'
    : next <= TAIKAI.to ? `「正月三が日すごろく大会」${next - TAIKAI.from + 1}日目。3日間のマスを組で合計します`
    : ''
  return (
    <div className="tomorrow">
      <p className="tomorrow-road">
        <span className="slip-label">あした・{dateLabel(next)}</span>
        <b>{road.name}</b>
        <span className="fine">{road.about}</span>
      </p>
      <p className="fine">次のお題まで <Countdown /></p>
      {taikai && (
        <p className="tomorrow-taikai">
          <img src="/stickers/kagamimochi.webp" alt="" width="30" height="30" />
          <span>{taikai}</span>
        </p>
      )}
    </div>
  )
}

const linkOf = (id: string) => `${location.origin}/kumi/${id}`

/**
 * Right after the seventh question, for a player whose group has no one else yet (or who has no group): the moment the
 * score is fresh is the moment to ask. One button and nothing to fill in: the group is made on the way to LINE, and the
 * nickname can be given after the invitation has gone.
 */
const HOST = '主催者'

function InviteCard({ today, first }: { today: Today; first: MyGroup | null }) {
  const [group, setGroup] = useState<{ id: string; name: string } | null>(first)
  const [name, setName] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  // False while the player is in the group under the stand-in nickname.
  const [named, setNamed] = useState(true)
  const sheet = useSheet()
  const text = inviteText(today.total)
  useEffect(() => {
    try { setName(localStorage.getItem('sq_name') ?? '') } catch {}
    track('Invite Shown', { at: 'result', group: first ? 'solo' : 'none' })
  }, [first])

  /** The group to invite to, made now if there is none. */
  const ensure = async () => {
    if (group) return group
    const nick = name.trim()
    let piece = today.piece ?? PIECES[0]
    try {
      if (nick) localStorage.setItem('sq_name', nick)
      piece = localStorage.getItem('sq_piece') ?? piece
    } catch {}
    const g = await api<{ id: string; name: string }>('/api/group/create', nick ? { name: nick, piece } : { name: HOST, group: 'みんなの組', piece })
    track('Group Create', { from: 'result', named: nick ? 1 : 0 })
    setNamed(!!nick)
    setGroup(g)
    return g
  }
  const line = async () => {
    if (busy) return
    setBusy(true)
    setNote('')
    // Opened before the group is made: browsers only let a tap open a window, not what comes after waiting. Inside an
    // app's own browser an empty window goes nowhere (LINE recorded no invitation at all): there this tab goes to LINE.
    const w = group || inAppBrowser() ? null : window.open('', '_blank')
    try {
      const g = await ensure()
      const href = lineHref(text, tagged(linkOf(g.id), 'line'))
      // Counted before leaving: the page may go to LINE in this same tab.
      track('Group Invite', { via: 'line', from: 'result' })
      if (w) w.location.href = href
      else if (group) { const o = window.open(href, '_blank'); if (o) o.opener = null; else location.href = href }
      else location.href = href
      setSent(true)
    } catch (e) {
      w?.close()
      setNote(e instanceof Error ? e.message : '送信できませんでした')
    }
    setBusy(false)
  }
  const rename = async () => {
    const nick = name.trim()
    if (!group || !nick || busy) return
    setBusy(true)
    try {
      let piece = today.piece ?? PIECES[0]
      try { localStorage.setItem('sq_name', nick); piece = localStorage.getItem('sq_piece') ?? piece } catch {}
      await api('/api/group/join', { id: group.id, name: nick, piece })
      track('Group Name', { from: 'result' })
      setNamed(true)
      setNote('名前を登録しました')
    } catch (e) {
      setNote(e instanceof Error ? e.message : '登録できませんでした')
    }
    setBusy(false)
  }
  const copy = async (via: 'copy' | 'instagram' = 'copy') => {
    if (busy) return
    setBusy(true)
    try {
      const had = !!group
      const g = await ensure()
      const ok = await copyText(tagged(linkOf(g.id), via))
      // A browser may refuse to copy after the wait for the new group: the second tap copies at once.
      setNote(ok ? (via === 'instagram' ? 'リンクをコピーしました。InstagramのDMか、ストーリーのリンクスタンプに貼ってね。' : 'リンクをコピーしました。グループに貼りつけよう！') : had ? 'コピーできませんでした' : '組ができました。もう一度押すとコピーできます')
      if (ok) { track('Group Invite', { via, from: 'result' }); setSent(true) }
    } catch (e) {
      setNote(e instanceof Error ? e.message : '送信できませんでした')
    }
    setBusy(false)
  }

  return (
    <section className="card card-kumi center">
      {sent && group ? (
        <>
          <h2>さそいを送りました</h2>
          <p className="fine">仲間が遊ぶと「{group.name}」に順位が並びます。待たずに、あしたも遊べます。</p>
          {!named && (
            <div className="invite-rename">
              <input className="invite-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={10} placeholder="順位表にのせる名前" aria-label="順位表にのせる名前" autoComplete="nickname" />
              <button type="button" className="mini" onClick={rename} disabled={busy || !name.trim()}>登録</button>
            </div>
          )}
          <p className="label">ほかのグループにも送る</p>
          <Kinds text={text} url={linkOf(group.id)} event="Group Invite" from="result_more" />
        </>
      ) : (
        <>
          <h2>{today.total > 0 ? <>家族や友だちは、<br />{today.total}マスをこえられる？</> : <>家族や友だちと、<br />同じ7問で勝負しよう</>}</h2>
          <button type="button" className="btn btn-line" onClick={line} disabled={busy}>
            <span className="btn-ic">{ShareIcon.line}</span>LINEで対戦にさそう
          </button>
        </>
      )}
      <div className="send-minis">
        <button type="button" className="mini" onClick={() => copy()}><span className="mini-ic m-copy">{ShareIcon.copy}</span>リンクをコピー</button>
        <button type="button" className="mini" onClick={() => copy('instagram')}><span className="mini-ic m-ig">{ShareIcon.instagram}</span>Instagram</button>
        {sheet && group && (
          <button type="button" className="mini" onClick={async () => { try { await navigator.share({ text, url: tagged(linkOf(group.id), 'share') }); track('Group Invite', { via: 'sheet', from: 'result' }); setSent(true) } catch {} }}>
            <span className="mini-ic m-more">{ShareIcon.more}</span>その他
          </button>
        )}
      </div>
      {note && <p className="send-note" role="status">{note}</p>}
      {group ? (
        <Link className="link" to="/kumi/$id" params={{ id: group.id }}>「{group.name}」のページを見る</Link>
      ) : (
        <p className="fine">同じ7問で勝負。{today.total > 0 ? `あなたの${today.total}マスが最初の記録になります。` : '登録はいりません。'}</p>
      )}
    </section>
  )
}

/** A member of a group with others in it: where they stand, and the button that tells the group chat. */
function RankCard({ today, g, more }: { today: Today; g: GroupView; more: MyGroup[] }) {
  const s = standing(g.members)
  return (
    <section className="card card-kumi center">
      <p className="eyebrow">{g.name}</p>
      <h2>いま {s.rank}位（{s.count}人中）<br />{s.waiting > 0 ? `まだ ${s.waiting}人が遊んでいません` : '全員そろいました'}</h2>
      <Share text={groupResultText(today.total, s.rank, s.waiting)} url={linkOf(g.id)} event="Group Result" from="result" lineLabel="グループLINEに結果を送る" copyLabel="リンクをコピー" copyLinkOnly />
      <Link className="link" to="/kumi/$id" params={{ id: g.id }}>順位とみんなの答えを見る</Link>
      {more.map((x) => (
        <Link key={x.id} className="link" to="/kumi/$id" params={{ id: x.id }}>「{x.name}」の順位</Link>
      ))}
    </section>
  )
}

/** The page a player sees after the seventh question. */
export function ResultView({ today }: { today: Today }) {
  const [res, setRes] = useState<Result | null>(null)
  const [days, setDays] = useState<number[]>([])
  // The long road and the rank, with today's game in them. The days it lists replace the browser's own once it arrives.
  const [me, setMe] = useState<Me | null>(null)
  // The first group with someone else in it, as it stands now (the player's own score is in it).
  const [group, setGroup] = useState<GroupView | null>(null)
  // undefined while loading; null when every question was passed and there is nothing to send.
  const [challenge, setChallenge] = useState<MyChallenge | null>()
  const shared = today.groups.find((x) => x.count > 1)
  const route = routeOf(today.day)
  const dice = today.answers.map((a) => a?.d ?? 0)
  const stop = stopIndex(today.total)
  const luck = omikuji(today.total)
  const text = shareText(today.day, today.total, dice, res ?? undefined)

  useEffect(() => {
    setDays(markFinished(today.day))
    api<Result>(`/api/result?day=${today.day}`).then(setRes).catch(() => {})
    api<Me>('/api/me').then((m) => { setMe(m); if (m.days.length) setDays(m.days) }).catch(() => {})
    api<MyChallenge | null>(`/api/challenge/mine?day=${today.day}`).then(setChallenge).catch(() => setChallenge(null))
    if (shared) api<GroupView>(`/api/group?id=${shared.id}`).then(setGroup).catch(() => {})
  }, [today.day, shared?.id])

  const vote = (q: number, v: number) => {
    if (!res) return
    setRes({ ...res, questions: res.questions.map((x, i) => (i === q ? { ...x, vote: v } : x)) })
    void api('/api/vote', { day: today.day, q, v }).catch(() => {})
  }
  const streak = streakAt(days.length ? days : finishedDays(), today.day)
  const week = Array.from({ length: 7 }, (_, i) => today.day - 6 + i)

  const invite = <InviteCard today={today} first={today.groups[0] ?? null} />

  return (
    <div className="game result">
      <section className="card card-result">
        <p className="eyebrow">{route.name}・{dayLabel(today.day)}</p>
        <h1 className="total">
          <b>{today.total}</b>マス
        </h1>
        <p className="reached">{today.total >= GOAL ? `${route.stops[4]}で上がり！` : `${route.stops[stop]}まで進みました`}</p>
        <div className="result-dice">
          {dice.map((d, i) => (
            <Dice key={i} n={d} size={34} />
          ))}
        </div>
      </section>

      {/* Asking comes before everything else, right after the score. One question is a smaller thing to ask of a friend than a group. */}
      {challenge !== null && <ChallengeCard c={challenge} />}
      {shared ? (
        group ? <RankCard today={today} g={group} more={today.groups.filter((x) => x.id !== group.id)} /> : (
          <section className="card card-kumi center">
            <p className="eyebrow">{shared.name}</p>
            <Link className="btn btn-main" to="/kumi/$id" params={{ id: shared.id }}>順位とみんなの答えを見る</Link>
          </section>
        )
      ) : (
        challenge === null && invite
      )}
      <div className="only-result">
        結果だけシェアする
        <Share text={text} url={SITE} event="Share" from="result" copyLabel="コピー" x noIg hashtag />
      </div>

      {/* What today added to: the reasons to come back tomorrow. */}
      {me && me.days.length > 0 && (
        <>
          <BashoCard me={me} fresh={me.days.includes(today.day)} />
          <JourneyCard me={me} link />
        </>
      )}

      <section className="card card-result card-tomorrow">
        <Tomorrow day={today.day} />
      </section>

      <section className="card card-result card-slips">
        <div className="slips">
          <div className="slip">
            <img className="slip-stk" src="/stickers/omikuji.webp" alt="" width="46" height="46" />
            <span className="slip-label">おみくじ</span>
            <b>{luck.name}</b>
            <span className="fine">{luck.line}</span>
          </div>
          {res && res.players >= 20 && (
            <div className="slip">
              <span className="slip-label">本日の順位</span>
              <b>上位{Math.max(1, 100 - Math.round(res.ahead * 100))}%</b>
              <span className="fine">{res.players}人中、{Math.round(res.ahead * 100)}%の人より先へ</span>
            </div>
          )}
        </div>
      </section>

      {!shared && challenge && invite}

      <section className="card">
        <h2>御朱印帳</h2>
        <div className="seals">
          {route.stops.map((name, i) => (
            <div key={name + i} className={i <= stop ? 'goshuin goshuin-on' : 'goshuin'}>
              <span className="goshuin-name">{name}</span>
              <span className="goshuin-at">{i === 0 ? 'ふりだし' : i === 4 ? '上がり' : `${STOP_AT[i]}マス`}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>スタンプカード</h2>
        <div className="stamps">
          {week.map((d) => (
            <div key={d} className={days.includes(d) ? 'stamp stamp-on' : 'stamp'}>
              <span>{d < 1 ? '' : dayLabel(d)}</span>
              <i>{days.includes(d) ? '済' : ''}</i>
            </div>
          ))}
        </div>
        <p className="fine">{streak >= 7 ? `${streak}日連続。皆勤賞です` : streak > 1 ? `${streak}日連続で参加中` : '明日も来るとスタンプが並びます'}</p>
      </section>

      <section className="card">
        <h2>みんなの答え</h2>
        {!res && <p className="fine">集計しています…</p>}
        {res?.questions.map((q, i) => (
          <div key={i} className="review">
            <p className="eyebrow">第{i + 1}問・{q.subject}</p>
            <h3>{q.text}</h3>
            <p className="mine">
              <Dice n={q.mine?.d ?? 0} size={22} />
              {q.mine?.a ? (
                <span>
                  <b>{q.mine.a}</b>
                  {q.share !== null && <span className="fine">　{oneIn(q.share)}</span>}
                </span>
              ) : (
                <span className="fine">一回休み</span>
              )}
            </p>
            <ol className="tops">
              {q.top.map((t) => (
                <li key={t.a}>
                  <span>{t.a}</span>
                  <span className="bar"><i style={{ width: `${Math.min(100, t.share * 250)}%` }} /></span>
                  <span className="fine">{pct(t.share)}</span>
                </li>
              ))}
            </ol>
            <div className="review-foot">
              {q.rare && <span className="fine">今日いちばんレアな答え：<b>{q.rare.a}</b></span>}
              <span className="votes">
                <button type="button" className={q.vote === 1 ? 'vote vote-on' : 'vote'} onClick={() => vote(i, 1)} aria-label="いいお題" aria-pressed={q.vote === 1}>👍</button>
                <button type="button" className={q.vote === -1 ? 'vote vote-on' : 'vote'} onClick={() => vote(i, -1)} aria-label="いまいち" aria-pressed={q.vote === -1}>👎</button>
              </span>
            </div>
          </div>
        ))}
        <p className="fine">すべての答えは、明日 <Link to="/kako">これまでのお題</Link> で公開します。</p>
      </section>

      <section className="card card-invite">
        <h2>あなたのお題を出しませんか</h2>
        <p>「答えがたくさんあるお題」を募集しています。採用されたら「〇〇さん（大阪府）のお題」として出題します。</p>
        <Link className="btn" to="/toukou">お題を投稿する</Link>
      </section>
    </div>
  )
}
