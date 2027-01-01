import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { DICE_NAME, GOAL, QUESTIONS, SECONDS, STOP_AT, dateLabel, dayLabel, oneIn, routeOf, stopIndex, type AnswerRes, type Today } from '../lib/game'
import { api, markFinished, track } from '../lib/client'
import { Board } from './Board'
import type { Pad } from './MapBoard'
import { Dice } from './Dice'
import { ResultView } from './ResultView'
import { MeLine } from './Progress'
import type { Me } from '../lib/progress'

type Shown = { q: number; display: string; dice: number; share: number; from: number }
type Phase = 'load' | 'intro' | 'ask' | 'shown' | 'done' | 'error'

export function Game() {
  const [today, setToday] = useState<Today | null>(null)
  const [phase, setPhase] = useState<Phase>('load')
  const [pos, setPos] = useState(0)
  const [shown, setShown] = useState<Shown | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [left, setLeft] = useState(SECONDS)
  const [miss, setMiss] = useState<{ text: string; why: 'wrong' | 'unknown'; sent: boolean } | null>(null)
  const [voted, setVoted] = useState(0)
  // The long road and the rank of a player who has been here before, for the start card.
  const [me, setMe] = useState<Me | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const composing = useRef({ on: false, endedAt: 0 })
  const play = useRef<HTMLDivElement>(null)
  const hud = useRef<HTMLDivElement>(null)
  const dock = useRef<HTMLDivElement>(null)
  const [pad, setPad] = useState<Pad>({ top: 130, bottom: 240, left: 0 })

  // The map keeps the road clear of the panels over it.
  useEffect(() => {
    const measure = () => {
      // Wide screens: the panels are a column on the left and the map has the rest.
      const wide = window.innerWidth >= 900 && dock.current
      const next = wide
        ? { top: 64, bottom: 24, left: (hud.current ?? dock.current!).getBoundingClientRect().right }
        : { top: hud.current ? hud.current.offsetTop + hud.current.offsetHeight + 8 : 110, bottom: dock.current ? dock.current.offsetHeight + 28 : 28, left: 0 }
      setPad((p) => (p.top === next.top && p.bottom === next.bottom && p.left === next.left ? p : next))
    }
    window.addEventListener('resize', measure)
    const ro = new ResizeObserver(measure)
    if (hud.current) ro.observe(hud.current)
    if (dock.current) ro.observe(dock.current)
    measure()
    return () => { ro.disconnect(); window.removeEventListener('resize', measure) }
  }, [phase])

  // The stage is as tall as what is left above the on-screen keyboard.
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const fitTo = () => {
      if (Math.abs(vv.scale - 1) > 0.01) return
      play.current?.style.setProperty('--vh', `${Math.round(vv.height)}px`)
      if (document.activeElement === input.current) window.scrollTo(0, 0)
    }
    vv.addEventListener('resize', fitTo)
    return () => vv.removeEventListener('resize', fitTo)
  }, [])

  useEffect(() => {
    api<Today>('/api/today')
      .then((t) => {
        setToday(t)
        setPos(t.total)
        // A visitor sent from the New Year card site has already tried a question there: no second tap to begin.
        const fresh = !t.done && t.answers.every((a) => !a || a.c)
        // Nor does one who answered a friend's challenge and tapped on to the rest of the questions.
        const sent = /[?&](utm_source=akeomepost|from=c)(&|$)/.test(location.search)
        if (!fresh || !sent) return setPhase(t.done ? 'done' : 'intro')
        const begin = () => {
          setLeft(SECONDS)
          setPhase('ask')
          track('Start', { auto: 1 })
          setTimeout(() => input.current?.focus(), 30)
        }
        // The clock does not run in a tab nobody is looking at.
        if (document.visibilityState === 'visible') return begin()
        setPhase('intro')
        document.addEventListener('visibilitychange', function seen() {
          if (document.visibilityState !== 'visible') return
          document.removeEventListener('visibilitychange', seen)
          begin()
        })
      })
      .catch(() => setPhase('error'))
    api<Me>('/api/me').then(setMe).catch(() => {})
  }, [])

  const qi = today ? today.answers.findIndex((a) => a === null) : -1
  const others = useMemo(() => today?.rivals.map((r) => ({ name: r.name, piece: r.piece, pos: r.total })), [today?.rivals])

  const send = useCallback(
    async (pass: boolean) => {
      if (!today || busy || qi < 0) return
      const typed = text.trim()
      if (!pass && !typed) return
      setBusy(true)
      try {
        const r = await api<AnswerRes>('/api/answer', { day: today.day, edition: today.edition, q: qi, text: typed, pass })
        if (r.ok) {
          setShown({ q: qi, display: r.display, dice: r.dice, share: r.share, from: today.total })
          setToday({ ...today, answers: r.answers, total: r.total, done: r.done })
          setText('')
          setMiss(null)
          setVoted(0)
          setPhase('shown')
          track('Answer', { q: qi + 1, dice: r.dice })
          if (r.done) {
            markFinished(today.day)
            track('Finish', { total: r.total })
          }
        } else if (r.why === 'day' || r.why === 'order') {
          location.reload()
        } else {
          setMiss({ text: typed, why: r.why, sent: false })
          setText('')
          input.current?.focus()
        }
      } catch {
        setMiss({ text: typed, why: 'unknown', sent: false })
      } finally {
        setBusy(false)
      }
    },
    [today, busy, qi, text],
  )

  // The clock stops while an answer is being checked.
  useEffect(() => {
    if (phase !== 'ask' || busy) return
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 0.1)), 100)
    return () => clearInterval(id)
  }, [phase, busy])
  useEffect(() => {
    if (phase === 'ask' && left <= 0 && !busy) void send(true)
  }, [phase, left, busy, send])

  // The piece hops one square at a time.
  useEffect(() => {
    if (!today || pos === today.total) return
    const id = setTimeout(() => setPos((p) => p + Math.sign(today.total - p)), 190)
    return () => clearTimeout(id)
  }, [today, pos])

  if (phase === 'load') return <div className="play play-wait" aria-busy="true"><p>お題を準備しています…</p></div>
  if (phase === 'error' || !today) return <div className="play play-wait"><p>読み込めませんでした。ページを開き直してください。</p></div>

  const route = routeOf(today.day)

  const start = () => {
    setLeft(SECONDS)
    setMiss(null)
    setPhase('ask')
    if (today.answers.every((a) => !a || a.c)) track('Start')
    setTimeout(() => input.current?.focus(), 30)
  }
  const appeal = () => {
    if (!miss || miss.sent) return
    setMiss({ ...miss, sent: true })
    void api('/api/appeal', { day: today.day, edition: today.edition, q: qi, text: miss.text }).catch(() => {})
    track('Appeal')
  }
  const vote = (v: number) => {
    setVoted(v)
    void api('/api/vote', { day: today.day, q: shown?.q, v }).catch(() => {})
  }

  const q = qi >= 0 ? today.questions[qi] : null
  const passedStop = shown ? STOP_AT.findIndex((s) => s > shown.from && s <= today.total) : -1

  const status = (
    <div className="status">
      <div className="status-road">
        <span className="road-name">{route.name}</span>
        <span className="road-day">{dayLabel(today.day)}・{dateLabel(today.day)}</span>
      </div>
      <div className="status-dice" aria-label="これまでの出目">
        {today.answers.map((a, i) => (
          <Dice key={i} n={a ? a.d : null} size={22} />
        ))}
      </div>
      <div className="status-total">
        <b>{today.total}</b>
        <span>/{GOAL}マス</span>
      </div>
    </div>
  )

  return (
    <>
    <div className={`play play-${phase}`} ref={play}>
      <Board route={route} pos={pos} zoom={phase !== 'intro'} pad={pad} piece={today.piece ?? undefined} others={others} />
      <div className="hud" ref={hud}>
        {phase === 'intro' ? (
          <div className="title">
            <p className="title-day">本日の道・{dayLabel(today.day)}・{dateLabel(today.day)}</p>
            <p className="title-road">{route.name}</p>
            <p className="title-about">{route.about}</p>
          </div>
        ) : status}
      </div>
      {phase !== 'done' && (
      <div className="dock" ref={dock}>
      {phase === 'intro' && (
        <section className="card card-intro">
          <h1>{qi > 0 ? `${qi + 1}問目のつづきから` : <>答えが<em>たくさん</em>あるクイズで、すごろくを進めよう</>}</h1>
          <p className="lede">1日7問・1問{SECONDS}秒。ほかの人が答えない正解ほど、大きく進めます</p>
          {me && <MeLine me={me} />}
          <button className="btn btn-main" onClick={start}>{qi > 0 ? 'つづきから' : 'はじめる'}</button>
          <div className="intro-foot">
            <details className="how">
              <summary>遊び方</summary>
              <ul className="rules">
                <li>お題は1日7問。正解はたくさんあります</li>
                <li>ほかの人が答えない正解ほど、大きく進めます（1〜6マス）</li>
                <li>1問{SECONDS}秒。まちがえても減点なし、何度でも答え直せます</li>
              </ul>
            </details>
            {today.groups.length > 0 ? (
              <Link className="kumi-link" to="/kumi/$id" params={{ id: today.groups[0].id }}>「{today.groups[0].name}」の順位</Link>
            ) : (
              <Link className="kumi-link" to="/kumi">家族や友だちと対戦する</Link>
            )}
          </div>
        </section>
      )}

      {phase === 'ask' && q && (
        <section className="card card-ask">
          <div className="timer" role="timer" aria-label={`残り${Math.ceil(left)}秒`}>
            <div className={left <= 10 ? 'timer-bar timer-low' : 'timer-bar'} style={{ width: `${(left / SECONDS) * 100}%` }} />
          </div>
          <p className="eyebrow">
            <span>第{qi + 1}問・{q.subject}</span>
            <span className="secs">{Math.ceil(left)}秒</span>
          </p>
          <h2 className="question">{q.text}</h2>
          {q.note && <p className="note">{q.note}</p>}
          <form
            className="answer"
            onSubmit={(e) => {
              e.preventDefault()
              // The Enter that confirms a kana-to-kanji conversion is not an answer.
              if (composing.current.on || Date.now() - composing.current.endedAt < 60) return
              void send(false)
            }}
          >
            <input
              ref={input}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onCompositionStart={() => (composing.current.on = true)}
              onCompositionEnd={() => (composing.current = { on: false, endedAt: Date.now() })}
              placeholder="答えを入力"
              maxLength={40}
              autoComplete="off"
              autoCorrect="off"
              enterKeyHint="send"
              aria-label="答え"
              disabled={busy}
            />
            <button className="btn btn-main" disabled={busy || !text.trim()}>{busy ? '判定中' : '答える'}</button>
          </form>
          <div className="under">
            {miss ? (
              <p className="miss" role="status">
                「{miss.text}」は{miss.why === 'wrong' ? '正解に入っていません' : 'まだ答えの一覧にありません。確認して追加します'}。
                {miss.sent ? (
                  <span className="sent">受け付けました。確認して正しければ正解に加えます</span>
                ) : (
                  <button type="button" className="link" onClick={appeal}>これも正解では？</button>
                )}
              </p>
            ) : (
              <p className="fine">まちがえても減点なし。別の答えをどうぞ</p>
            )}
            <button type="button" className="link pass" onClick={() => void send(true)} disabled={busy}>パス（一回休み）</button>
          </div>
        </section>
      )}

      {phase === 'shown' && shown && (
        <section className={`card card-shown tier-${shown.dice}`}>
          <p className="eyebrow">第{shown.q + 1}問・{today.questions[shown.q].subject}</p>
          {shown.dice > 0 ? (
            <div className="roll">
              <Dice n={shown.dice} size={64} />
              <div>
                <p className="roll-answer">{shown.display}</p>
                <p className="roll-move"><b>{shown.dice}マス</b>進む・{DICE_NAME[shown.dice]}</p>
                <p className="fine">{oneIn(shown.share)}が答える正解</p>
              </div>
            </div>
          ) : (
            <div className="roll">
              <Dice n={0} size={64} />
              <div>
                <p className="roll-answer">一回休み</p>
                <p className="fine">このお題は進めませんでした</p>
              </div>
            </div>
          )}
          {passedStop > 0 && (
            <p className="stamp-line"><span className="seal">印</span>{route.stops[stopIndex(today.total)]}に到着。御朱印をいただきました</p>
          )}
          <div className="shown-foot">
            <div className="votes" role="group" aria-label="このお題の評価">
              <span className="fine">このお題は？</span>
              <button type="button" className={voted === 1 ? 'vote vote-on' : 'vote'} onClick={() => vote(1)} aria-label="いいお題" aria-pressed={voted === 1}>👍</button>
              <button type="button" className={voted === -1 ? 'vote vote-on' : 'vote'} onClick={() => vote(-1)} aria-label="いまいち" aria-pressed={voted === -1}>👎</button>
            </div>
            {today.done ? (
              <button className="btn btn-main" onClick={() => setPhase('done')} disabled={pos !== today.total}>結果を見る</button>
            ) : (
              <button className="btn btn-main" onClick={start} disabled={pos !== today.total}>次のお題へ（{qi + 1}/{QUESTIONS}）</button>
            )}
          </div>
        </section>
      )}

      </div>
      )}
    </div>
    {phase === 'done' && <div className="stage stage-done"><ResultView today={today} /></div>}
    </>
  )
}
