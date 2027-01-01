import { useEffect, useRef, useState } from 'react'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { SITE, challengeText, oneIn, type Challenge, type ChallengeRes } from '../lib/game'
import { api, track } from '../lib/client'
import { getChallenge } from '../lib/challenge-fn'
import { challengeUrl } from '../components/ChallengeCard'
import Share from '../components/Share'

export const Route = createFileRoute('/c/$id')({
  loader: async ({ params }) => {
    const c = await getChallenge({ data: params.id })
    if (!c) throw notFound()
    return c
  },
  // The question itself is the title: it is what the chat shows under the link.
  head: ({ loaderData: c, params }) => {
    if (!c) return { meta: [{ name: 'robots', content: 'noindex' }] }
    const title = `「${c.text}」もっとレアな答え、出せる？`
    const desc = '友だちから1問だけの挑戦状。登録なしで、すぐ答えられます。'
    return {
      meta: [
        { title: `${title}｜すごクイズ` },
        { name: 'description', content: desc },
        { name: 'robots', content: 'noindex' },
        { property: 'og:title', content: title },
        { property: 'og:description', content: desc },
        { property: 'og:url', content: `${SITE}/c/${params.id}` },
      ],
    }
  },
  component: Page,
})

const HEAD: Record<ChallengeRes['res'], string> = { win: 'あなたの勝ち！', lose: '相手の勝ち', same: 'まさかの同じ答え！', draw: '引き分け！' }

function Page() {
  const c = Route.useLoaderData()
  const { id } = Route.useParams()
  const [state, setState] = useState<Challenge | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [miss, setMiss] = useState<{ text: string; why: 'wrong' | 'unknown' | 'net'; sent: boolean } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const composing = useRef({ on: false, endedAt: 0 })

  useEffect(() => {
    setState(null)
    setMiss(null)
    setText('')
    api<Challenge>(`/api/challenge?id=${id}`)
      .then((s) => {
        setState(s)
        if (!s.owner && !s.result) track('Challenge Open', { via: new URLSearchParams(location.search).get('ref') ?? 'none' })
      })
      // The question can still be answered: the server looks again when the answer arrives.
      .catch(() => setState({ owner: false, result: null, replies: 0, beaten: 0 }))
  }, [id])

  const send = async (pass: boolean) => {
    const typed = text.trim()
    if (busy || !state || (!pass && !typed)) return
    setBusy(true)
    try {
      const r = await api<{ ok: true; result: ChallengeRes } | { ok: false; why: 'wrong' | 'unknown' }>('/api/challenge/answer', { id, text: typed, pass })
      if (r.ok) {
        setState({ ...state, result: r.result })
        track('Challenge Answer', { res: pass ? 'pass' : r.result.res })
        window.scrollTo(0, 0)
      } else {
        setMiss({ text: typed, why: r.why, sent: false })
        setText('')
        input.current?.focus()
      }
    } catch {
      setMiss({ text: typed, why: 'net', sent: false })
    }
    setBusy(false)
  }
  /** Plays the rest of today against the sender: the two join one group, which is where their answers are compared. */
  const versus = async (left: number) => {
    if (busy) return
    setBusy(true)
    setNote('')
    try {
      let name = ''
      let piece = ''
      try { name = localStorage.getItem('sq_name') ?? ''; piece = localStorage.getItem('sq_piece') ?? '' } catch {}
      const g = await api<{ id: string }>('/api/challenge/vs', { id, name, piece })
      track('Group Join', { via: 'challenge' })
      track('Challenge Play', { left, vs: 'join' })
      location.href = left > 0 ? '/?from=c' : `/kumi/${g.id}`
    } catch (e) {
      setNote(e instanceof Error ? e.message : '送信できませんでした')
      setBusy(false)
    }
  }
  const appeal = () => {
    if (!miss || miss.sent) return
    setMiss({ ...miss, sent: true })
    void api('/api/appeal', { day: c.day, edition: c.edition, q: c.q, text: miss.text }).catch(() => {})
    track('Appeal', { at: 'challenge' })
  }

  const r = state?.result
  if (state?.owner) {
    return (
      <main className="game chal">
        <section className="card card-kumi card-chal center">
          <p className="eyebrow">あなたの挑戦状</p>
          <h1 className="question">{c.text}</h1>
          <p className="chal-count">{state.replies > 0 ? `${state.replies}人が挑戦して、${state.beaten}人があなたをこえました` : 'まだだれも挑戦していません'}</p>
          <Share text={challengeText(c.text, c.share)} url={challengeUrl(id)} event="Challenge Sent" from="own_page" lineLabel="LINEで挑戦状を送る" copyLabel="コピー" />
          <Link className="link" to="/">今日のお題へ</Link>
        </section>
      </main>
    )
  }
  if (r) {
    return (
      <main className="game chal">
        <section className="card card-chal center">
          <p className="eyebrow">{c.text}</p>
          <h1 className="chal-head">{r.ans ? HEAD[r.res] : '相手の答えは…'}</h1>
          <div className={r.ans ? 'chal-vs' : 'chal-vs chal-one'}>
            {r.ans && r.share !== null && (
              <div className={r.res === 'win' ? 'chal-side chal-won' : 'chal-side'}>
                <span className="slip-label">あなた</span>
                <b>{r.ans}</b>
                <span className="fine">{oneIn(r.share)}</span>
              </div>
            )}
            <div className={r.res === 'lose' ? 'chal-side chal-won' : 'chal-side'}>
              <span className="slip-label">相手</span>
              <b>{r.theirs}</b>
              <span className="fine">{oneIn(r.theirShare)}</span>
            </div>
          </div>
          {r.ans && <p className="fine">答えた人が少ないほど、レアな答えです</p>}
          {r.next && r.share !== null && (
            <Share text={challengeText(c.text, r.share)} url={challengeUrl(r.next)} event="Challenge Sent" from="challenge" lineLabel="自分も挑戦状を送る" copyLabel="コピー" />
          )}
          {r.vs?.group ? (
            // Already in a group with the sender: nothing to agree to.
            <a className="btn btn-main" href={r.left > 0 ? '/?from=c' : `/kumi/${r.vs.group}`} onClick={() => track('Challenge Play', { left: r.left, vs: 'in' })}>
              {r.left === 0 ? '相手との順位を見る' : r.left < 7 ? `残りの${r.left}問で勝負する` : '今日の7問で勝負する'}
            </a>
          ) : r.vs ? (
            <>
              <p className="chal-count">{r.vs.done ? <>相手は今日の7問で <b>{r.vs.total}マス</b>。こえられる？</> : '相手も今日の7問に挑戦中。どちらが先へ進める？'}</p>
              <button type="button" className="btn btn-main" onClick={() => void versus(r.left)} disabled={busy}>
                {r.left === 0 ? '相手と順位をくらべる' : r.left < 7 ? `残りの${r.left}問で勝負する` : '今日の7問で勝負する'}
              </button>
              <p className="fine">勝負すると、相手と同じ組に入ります。7問を終えると、おたがいの今日の答えが見られます。</p>
              {note && <p className="send-note" role="status">{note}</p>}
              <a className="link" href={r.left > 0 ? '/?from=c' : '/'} onClick={() => track('Challenge Play', { left: r.left, vs: 'solo' })}>
                {r.left === 0 ? '今日の結果を見る' : '組に入らず、ひとりで遊ぶ'}
              </a>
            </>
          ) : (
            <>
              <a className="btn btn-main" href={r.left > 0 ? '/?from=c' : '/'} onClick={() => track('Challenge Play', { left: r.left })}>
                {r.left === 0 ? '今日の結果を見る' : r.left < 7 ? `残りの${r.left}問も遊ぶ` : '今日の7問を遊ぶ'}
              </a>
              {r.left > 0 && <p className="fine">レアな答えほどコマが進む、毎日7問のすごろくクイズです</p>}
            </>
          )}
        </section>
      </main>
    )
  }
  return (
    <main className="game chal">
      <section className="card card-ask card-chal">
        <p className="eyebrow"><span>友だちからの挑戦状</span><span>1問だけ</span></p>
        <h1 className="question">{c.text}</h1>
        {c.note && <p className="note">{c.note}</p>}
        <p className="chal-count">{c.share < 0.15 ? <>相手の答えは <b>{oneIn(c.share)}</b>。もっとレアな答えを出せたら勝ち！</> : 'ほかの人が答えない、レアな答えを出せたら勝ち！'}</p>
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
          />
          <button className="btn btn-main" disabled={busy || !state || !text.trim()}>{busy ? '判定中' : '答える'}</button>
        </form>
        <div className="under">
          {miss ? (
            <p className="miss" role="status">
              {miss.why === 'net' ? '送信できませんでした。もう一度お試しください' : <>「{miss.text}」は{miss.why === 'wrong' ? '正解に入っていません' : 'まだ答えの一覧にありません。確認して追加します'}。{miss.sent ? <span className="sent">受け付けました。確認して正しければ正解に加えます</span> : <button type="button" className="link" onClick={appeal}>これも正解では？</button>}</>}
            </p>
          ) : (
            <p className="fine">時間制限なし。まちがえても答え直せます</p>
          )}
          <button type="button" className="link pass" onClick={() => void send(true)} disabled={busy || !state}>降参して答えを見る</button>
        </div>
      </section>
    </main>
  )
}
