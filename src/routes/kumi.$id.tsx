import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { GOAL, TAIKAI, dateLabel, dayLabel, groupResultText, inviteText, rankName, routeOf, standing, type GroupView } from '../lib/game'
import { api, track } from '../lib/client'
import { Board } from '../components/Board'
import { Dice } from '../components/Dice'
import { JoinForm } from '../components/JoinForm'
import Share, { Kinds, ShareIcon, lineHref, openOut, tagged } from '../components/Share'

export const Route = createFileRoute('/kumi/$id')({
  head: () => ({
    meta: [
      { title: 'すごろく対戦に招待されています｜すごクイズ' },
      { name: 'description', content: '毎日7問のすごろくクイズで対戦しよう。正月三が日は3日間の合計マスで番付が決まります。' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: Page,
})

const NARROW = { top: 170, bottom: 70, left: 0 }
const WIDE = { top: 70, bottom: 80, left: 440 }
const Piece = ({ p, size = 34 }: { p: string; size?: number }) => <img className="who-pic" src={`/stickers/${p}.webp`} alt="" width={size} height={size} />

/**
 * Right after a group is made from the group page: one screen, one thing to do. Nobody has to wait for the others, so
 * the way out is "play first".
 */
function SendStep({ name, text, url, played, onClose }: { name: string; text: string; url: string; played: boolean; onClose: () => void }) {
  useEffect(() => { track('Send Step Shown') }, [])
  return (
    <div className="step-back" role="dialog" aria-modal="true" aria-label="組ができました">
      <div className="step">
        <div className="step-badge" aria-hidden="true">組</div>
        <h1>「<em>{name}</em>」が<br />できました</h1>
        <p>リンクを送ったら、先に遊んでOK。<br />仲間はあとから追いかけます。</p>
        <Share text={text} url={url} event="Group Invite" from="send_step" lineLabel="グループLINEに送る" copyLabel="リンクをコピー" copyLinkOnly />
        {!played && <Link className="btn" to="/" onClick={() => { track('Send Step Closed'); onClose() }}>先に遊ぶ</Link>}
        <button type="button" className="link" onClick={onClose}>組のページを見る</button>
      </div>
    </div>
  )
}

function Page() {
  const { id } = Route.useParams()
  const go = useNavigate()
  const [step, setStep] = useState(false)
  const [tab, setTab] = useState<'today' | 'back'>('today')
  const [back, setBack] = useState<GroupView | null>(null)
  const [naming, setNaming] = useState<string | null>(null)
  useEffect(() => {
    try {
      if (sessionStorage.getItem('sq_new_group') === id) {
        sessionStorage.removeItem('sq_new_group')
        setStep(true)
      }
    } catch {}
  }, [id])
  useEffect(() => {
    if (tab === 'back' && !back) api<GroupView>(`/api/group?id=${id}&back=1`).then(setBack).catch(() => {})
  }, [tab, back, id])
  const [g, setG] = useState<GroupView | null>(null)
  const [error, setError] = useState('')
  const [pad, setPad] = useState(NARROW)
  useEffect(() => {
    const fit = () => setPad(window.innerWidth >= 900 ? WIDE : NARROW)
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  const load = useCallback(() => api<GroupView>(`/api/group?id=${id}`).then(setG).catch((e) => setError(e instanceof Error ? e.message : '読み込めませんでした')), [id])
  useEffect(() => {
    void load()
  }, [load])
  // An invited visitor opened the link: the first step of invite → join → finish.
  const fresh = g ? !g.joined : null
  useEffect(() => {
    if (fresh) track('Invite Open', { via: new URLSearchParams(location.search).get('ref') ?? new URLSearchParams(location.search).get('utm_source') ?? 'none' })
  }, [fresh, id])

  if (error) {
    return (
      <main className="page">
        <h1>{error}</h1>
        <p><Link to="/kumi">組をつくる</Link>　<Link to="/">今日のお題へ</Link></p>
      </main>
    )
  }
  if (!g) return <div className="play play-wait" aria-busy="true"><p>読み込んでいます…</p></div>

  const route = routeOf(g.day)
  const me = g.members.find((m) => m.me)
  const lead = me ?? g.members[0]
  const shown = tab === 'back' ? back : g
  const today = [...(shown?.members ?? [])].sort((a, b) => b.total - a.total)
  const table = [...g.members].sort((a, b) => b.sum - a.sum)
  const phase = g.day < TAIKAI.from ? 'before' : g.day > TAIKAI.to ? 'after' : 'on'
  const link = `${location.origin}/kumi/${g.id}`
  const solo = g.joined && g.members.length === 1
  const invite = inviteText(me?.done ? me.total : null)
  const s = standing(g.members)
  // After finishing, with others in the group: the big button tells the group chat the result. Before that it invites.
  const tell = !!me?.done && !solo
  const barText = tell ? groupResultText(me!.total, s.rank, s.waiting) : invite
  const inviteCard = g.joined && (
    <section className={solo ? 'card card-solo' : 'card'}>
      <h2>{solo ? 'まだ、あなた一人です' : '仲間を招待する'}</h2>
      <p className="fine">{solo ? 'リンクを送ったら、先に遊んでOK。仲間はあとから追いかけます。グループLINEに貼ると、いちばん集まります。' : 'このリンクを送ると、同じ組に入れます。'}</p>
      <Share text={invite} url={link} event="Group Invite" from="group" lineLabel="グループLINEに送る" copyLabel="リンクをコピー" copyLinkOnly />
      <p className="label">ほかのグループにも送る</p>
      <Kinds text={invite} url={link} event="Group Invite" from="group_more" />
      {g.owner && (naming === null ? (
        <button type="button" className="link" onClick={() => setNaming(g.name)}>組の名前を変える</button>
      ) : (
        <form
          className="rename"
          onSubmit={async (e) => {
            e.preventDefault()
            try {
              await api('/api/group/rename', { id: g.id, name: naming })
              setNaming(null)
              await load()
            } catch (err) {
              setError(err instanceof Error ? err.message : '変更できませんでした')
            }
          }}
        >
          <input className="invite-name" value={naming} onChange={(e) => setNaming(e.target.value)} maxLength={16} required aria-label="組の名前" />
          <button className="mini">保存</button>
        </form>
      ))}
    </section>
  )

  return (
    <>
      <div className="play play-done play-group">
        <Board route={route} pos={lead?.total ?? 0} zoom pad={pad} piece={lead?.piece} others={g.members.filter((m) => m !== lead).map((m) => ({ name: m.name, piece: m.piece, pos: m.total }))} />
        <div className="hud">
          <div className="title">
            <p className="title-day">{phase === 'after' ? '組' : '正月三が日すごろく大会'}・{g.members.length}人</p>
            <h1 className="title-group">{g.name}</h1>
            <p className="title-about">今日の道：{route.name}（{dayLabel(g.day)}・{dateLabel(g.day)}）</p>
          </div>
        </div>
      </div>
      {step && <SendStep name={g.name} text={invite} url={link} played={!!me?.done} onClose={() => setStep(false)} />}
      <div className={g.joined ? 'stage stage-done has-bar' : 'stage stage-done'}>
        <div className="game result">
          {!g.joined && (
            <section className="card card-kumi">
              <p className="eyebrow">{g.name}</p>
              <h2>{g.members[0] ? `${g.members[0].name}さんから対戦のおさそい` : `「${g.name}」に招待されています`}</h2>
              <p>同じ7問で勝負です。みんなの答えは、遊んだあとに見られます。{g.members.length > 1 && `${g.members.map((m) => m.name).join('、')}さんが参加しています。`}</p>
              {g.full ? (
                <p className="error">この組は満員です。</p>
              ) : (
                <JoinForm
                  withGroup={false}
                  button="きょうの7問に挑戦する"
                  onSend={async (v) => {
                    await api('/api/group/join', { id: g.id, name: v.name, piece: v.piece })
                    track('Group Join')
                    // Straight to the questions; a visitor who already played today stays to see the ranks.
                    const v2 = await api<GroupView>(`/api/group?id=${id}`)
                    if (v2.members.find((m) => m.me)?.done) setG(v2)
                    else await go({ to: '/' })
                  }}
                />
              )}
            </section>
          )}

          {solo && inviteCard}

          {g.joined && me && !me.done && (
            <section className="card card-go">
              <h2>{me.dice.some((d) => d !== null) ? '今日のお題のつづきへ' : '今日のお題に挑戦'}</h2>
              <p>7問に答えると、組のみんなの答えが見られます。</p>
              <Link className="btn btn-main" to="/">{me.dice.some((d) => d !== null) ? 'つづきから' : 'はじめる'}</Link>
            </section>
          )}

          {!solo && inviteCard}

          <section className="card">
            <div className="tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'today'} className={tab === 'today' ? 'tab tab-on' : 'tab'} onClick={() => setTab('today')}>きょうの順位</button>
              {g.day > 1 && <button type="button" role="tab" aria-selected={tab === 'back'} className={tab === 'back' ? 'tab tab-on' : 'tab'} onClick={() => setTab('back')}>きのう</button>}
            </div>
            {tab === 'back' && !back && <p className="fine">読み込んでいます…</p>}
            <ol className="ranks">
              {today.map((m, i) => (
                <li key={i} className={`rank${m.me ? ' rank-me' : ''}${tab === 'back' && m.dice.every((d) => d === null) ? ' rank-off' : ''}`}>
                  <span className="rank-no">{(tab === 'back' ? m.dice.every((d) => d === null) : !m.done && m.total === 0) ? '–' : 1 + today.filter((x) => x.total > m.total).length}</span>
                  <Piece p={m.piece} />
                  <span className="rank-name">
                    <b>{m.name}</b>
                    <span className="rank-dice">{m.dice.map((d, k) => <Dice key={k} n={d} size={17} />)}</span>
                  </span>
                  <span className="rank-total">{m.dice.every((d) => d === null) ? <span className="fine">{tab === 'back' ? 'お休み' : 'まだ'}</span> : <><b>{m.total}</b><span className="fine">/{GOAL}マス</span></>}</span>
                </li>
              ))}
            </ol>
            {tab === 'back' && back && <p className="fine">きのうのお題は終わりました。答えは <Link to="/kako/$n" params={{ n: String(back.day) }}>{dayLabel(back.day)}のお題と答え</Link> で見られます。</p>}
            {tab === 'today' && solo && <p className="fine">仲間が入ると、ここに並びます。</p>}
          </section>

          <section className="card">
            <h2>正月三が日 番付</h2>
            {phase === 'before' && <p className="fine">1月1日に開幕。3日間の合計マスで番付が決まります。今日のお題は練習です。</p>}
            {phase === 'after' && <p className="fine">大会は終わりました。最終の番付です。</p>}
            <table className="taikai">
              <thead>
                <tr>
                  <th />
                  <th />
                  {TAIKAI.label.map((d) => <th key={d}>{d}</th>)}
                  <th>合計</th>
                </tr>
              </thead>
              <tbody>
                {table.map((m, i) => (
                  <tr key={i} className={m.me ? 'rank-me' : ''}>
                    <td className="taikai-rank">{phase === 'before' ? '' : rankName(i)}</td>
                    <td className="taikai-who"><Piece p={m.piece} size={26} />{m.name}</td>
                    {m.days.map((d, k) => <td key={k}>{d ?? '–'}</td>)}
                    <td><b>{m.sum}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="card">
            <h2>みんなの答え</h2>
            {!g.answers && <p className="fine">{g.joined ? '今日の7問に答え終わると、組のみんなの答えが見られます。' : '組に入って今日の7問に答えると見られます。'}</p>}
            {g.answers?.map((q, i) => (
              <div key={i} className="review">
                <p className="eyebrow">第{i + 1}問・{q.subject}</p>
                <h3>{q.text}</h3>
                <ul className="given">
                  {q.given.map((x, k) => (
                    <li key={k}>
                      <Piece p={x.piece} size={26} />
                      <span className="given-name">{x.name}</span>
                      <b>{x.a ?? '一回休み'}</b>
                      {x.twin && <span className="twin">かぶり</span>}
                      <Dice n={x.d} size={20} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          {g.joined && (
            <p className="fine leave">
              <button
                className="link"
                onClick={async () => {
                  if (!window.confirm(`「${g.name}」から抜けますか？`)) return
                  await api('/api/group/leave', { id: g.id })
                  location.href = '/kumi'
                }}
              >
                この組から抜ける
              </button>
            </p>
          )}
        </div>
      </div>
      {g.joined && !step && (
        <div className="send-bar">
          <button type="button" className="btn btn-line" onClick={() => { track(tell ? 'Group Result' : 'Group Invite', { via: 'line', from: 'bar' }); openOut(lineHref(barText, tagged(link, 'line'))) }}>
            <span className="btn-ic">{ShareIcon.line}</span>{tell ? 'LINEに結果を送る' : 'グループLINEに送る'}
          </button>
        </div>
      )}
    </>
  )
}
