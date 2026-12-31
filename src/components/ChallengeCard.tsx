import { useEffect } from 'react'
import { challengeText, oneIn, type MyChallenge } from '../lib/game'
import { track } from '../lib/client'
import Share from './Share'

export const challengeUrl = (id: string) => `${location.origin}/c/${id}`

/**
 * On the result page: one of the player's rarer answers, sent to a friend as a single question. The link is made before the
 * card shows, so a tap on LINE leaves at once.
 */
export function ChallengeCard({ c }: { c: MyChallenge | undefined }) {
  const id = c?.id
  useEffect(() => {
    if (id) track('Challenge Shown', { at: 'result' })
  }, [id])
  if (!c) return <section className="card card-kumi card-chal center" aria-busy="true"><p className="fine">挑戦状を用意しています…</p></section>
  return (
    <section className="card card-kumi card-chal center">
      <p className="eyebrow">1問だけ挑戦状</p>
      <p className="chal-q">{c.text}</p>
      <h2>「<em>{c.ans}</em>」と答えたのは<br />{oneIn(c.share)}</h2>
      {c.replies > 0 ? (
        <p className="chal-count">{c.replies}人が挑戦して、{c.beaten}人があなたをこえました</p>
      ) : (
        <p className="fine">友だちは、もっとレアな答えを出せる？<br />あなたの答えは、友だちが答えるまでひみつです</p>
      )}
      <Share text={challengeText(c.text, c.share)} url={challengeUrl(c.id)} event="Challenge Sent" from="result" lineLabel="LINEで挑戦状を送る" copyLabel="コピー" />
    </section>
  )
}
