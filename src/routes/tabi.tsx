import { useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { SITE } from '../lib/game'
import { api, track } from '../lib/client'
import { LAST, LEG, RANKS, STATIONS, type Me } from '../lib/progress'
import { BashoCard, JourneyCard } from '../components/Progress'

export const Route = createFileRoute('/tabi')({
  head: () => ({
    meta: [{ title: '旅と番付の記録｜すごクイズ' }, { name: 'description', content: '毎日のマスが積み重なる「東海道五十三次の旅」と、15日で1場所の番付。あなたのすごクイズの記録です。' }],
    links: [{ rel: 'canonical', href: SITE + '/tabi' }],
  }),
  component: Page,
})

function Page() {
  const [me, setMe] = useState<Me | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    api<Me>('/api/me')
      .then((m) => {
        setMe(m)
        track('Tabi Open', { days: m.days.length })
      })
      .catch(() => setFailed(true))
  }, [])
  const j = me?.journey

  return (
    <main className="page tabi">
      <h1>旅と番付の記録</h1>
      <p>毎日の7問で進んだマスは、その日かぎりではありません。東海道五十三次の長い旅に積み重なり、その日の成績は番付の星取りになります。</p>
      {failed && <div className="card"><p>読み込めませんでした。ページを開き直してください。</p></div>}
      {me && me.days.length === 0 && (
        <div className="card">
          <p>まだ記録がありません。今日の7問を終えると、ここに旅と番付がはじまります。</p>
          <Link className="btn btn-main" to="/">今日のお題へ</Link>
        </div>
      )}
      {me && me.days.length > 0 && (
        <>
          <BashoCard me={me} />
          <JourneyCard me={me} />
        </>
      )}

      <h2>番付のきまり</h2>
      <ul>
        <li>15日で1場所。7問を終えた日が、その日の取組になります</li>
        <li>その日の参加者の真ん中以上まで進めば白星（○）、届かなければ黒星（●）。星は翌日の0時に確定します</li>
        <li>遊ばなかった日は休み（や）。15日で8勝すれば勝ち越しで、次の場所で番付がひとつ上がります。12勝以上なら2つ上がります</li>
        <li>場所の途中からはじめた人は、はじめた日から数えて半分より多く勝てば勝ち越しです</li>
        <li>勝ち越せなかった場所の次は、番付がひとつ下がります。横綱と序ノ口は下がりません</li>
      </ul>
      <ol className="ladder">
        {RANKS.map((r, i) => (
          <li key={r} className={me && me.days.length > 0 && me.basho.rank === i ? 'ladder-me' : undefined}>{r}</li>
        ))}
      </ol>

      <h2>東海道五十三次</h2>
      <p>{LEG}マスで宿場をひとつ進みます。日本橋から三条大橋まで{LAST * LEG}マスの旅です。</p>
      <ol className="stations">
        {STATIONS.map((s, i) => (
          <li key={s} className={j && j.squares > 0 && i <= j.at ? 'station station-on' : j && j.squares > 0 && i === j.at + 1 ? 'station station-next' : 'station'}>
            <i>{i === 0 ? '発' : i === LAST ? '着' : i}</i>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <p><Link to="/">今日のお題へ</Link></p>
    </main>
  )
}
