import { useEffect, useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { SITE, type MyGroup, type Today } from '../lib/game'
import { api, track } from '../lib/client'
import { JoinForm } from '../components/JoinForm'

export const Route = createFileRoute('/kumi/')({
  head: () => ({
    meta: [
      { title: '組で対戦｜正月三が日すごろく大会｜すごクイズ' },
      { name: 'description', content: '家族や友だちと「組」をつくって、毎日7問のすごろくクイズで対戦。1月1日〜3日の合計マスで番付が決まる、正月三が日すごろく大会を開催します。' },
    ],
    links: [{ rel: 'canonical', href: SITE + '/kumi' }],
  }),
  component: Page,
})

function Page() {
  const [groups, setGroups] = useState<MyGroup[] | null>(null)
  const go = useNavigate()
  useEffect(() => {
    api<Today>('/api/today').then((t) => setGroups(t.groups)).catch(() => setGroups([]))
  }, [])

  return (
    <main className="page kumi">
      <p className="eyebrow">正月三が日すごろく大会</p>
      <h1>家族や友だちと、組で対戦</h1>
      <p>組をつくって招待リンクを送るだけ。みんな同じお題に答えて、同じ道にコマを並べます。1月1日〜3日は、3日間の合計マスで組の番付（横綱・大関…）が決まります。</p>
      <ol className="steps">
        <li><b>組をつくる</b>名前とコマを決めます。登録はいりません</li>
        <li><b>リンクを送る</b>LINEなどで家族や友だちに</li>
        <li><b>それぞれ答える</b>好きな時間に7問。全員そろうのを待たずに遊べます。終わると、みんなの答えが見られます</li>
      </ol>

      {groups && groups.length > 0 && (
        <>
          <h2>あなたの組</h2>
          <ul className="days">
            {groups.map((g) => (
              <li key={g.id}>
                <Link to="/kumi/$id" params={{ id: g.id }}>
                  {g.name}
                  <span>{g.count}人</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>{groups?.length ? '新しい組をつくる' : '組をつくる'}</h2>
      <JoinForm
        withGroup
        button="組をつくる"
        onSend={async (v) => {
          const r = await api<{ id: string }>('/api/group/create', v)
          track('Group Create', { from: 'kumi' })
          // The group page opens with the one-thing-to-do send step.
          try { sessionStorage.setItem('sq_new_group', r.id) } catch {}
          await go({ to: '/kumi/$id', params: { id: r.id } })
        }}
      />
    </main>
  )
}
