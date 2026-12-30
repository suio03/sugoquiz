import { Link, createFileRoute } from '@tanstack/react-router'
import { SITE, dateLabel, dayLabel, routeOf } from '../lib/game'
import { getArchiveList } from '../lib/archive-fn'

export const Route = createFileRoute('/kako/')({
  loader: () => getArchiveList(),
  head: () => ({
    meta: [{ title: 'これまでのお題と答え｜すごクイズ' }, { name: 'description', content: 'すごクイズでこれまでに出たお題と、すべての正解・みんなが答えた割合の一覧。' }],
    links: [{ rel: 'canonical', href: SITE + '/kako' }],
  }),
  component: Page,
})

function Page() {
  const days = Route.useLoaderData()
  return (
    <main className="page">
      <h1>これまでのお題と答え</h1>
      <p>終わった日のお題と、すべての正解を公開しています。今日のお題の答えは明日ここに並びます。</p>
      {days.length === 0 && <div className="card"><p>まだ公開されたお題はありません。<Link to="/">今日のお題</Link>に挑戦してみてください。</p></div>}
      <ul className="days">
        {days.map((d) => (
          <li key={d.day}>
            <Link to="/kako/$n" params={{ n: String(d.day) }}>
              <b>{dayLabel(d.day)}　{dateLabel(d.day)}・{routeOf(d.day).name}</b>
              <span>{d.texts.join(' / ')}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
