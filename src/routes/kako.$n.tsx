import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { SITE, dateLabel, dayLabel, diceOf, routeOf } from '../lib/game'
import { getArchiveDay } from '../lib/archive-fn'
import { Dice } from '../components/Dice'

export const Route = createFileRoute('/kako/$n')({
  loader: async ({ params }) => {
    const day = /^\d{1,5}$/.test(params.n) ? await getArchiveDay({ data: Number(params.n) }) : null
    if (!day) throw notFound()
    return day
  },
  head: ({ loaderData }) =>
    loaderData
      ? {
          meta: [
            { title: `${dayLabel(loaderData.day)} ${dateLabel(loaderData.day)}のお題と答え｜すごクイズ` },
            { name: 'description', content: `${loaderData.questions.map((q) => q.text).join('、')}。すごクイズ${dayLabel(loaderData.day)}のすべての正解と、みんなが答えた割合。` },
          ],
          links: [{ rel: 'canonical', href: `${SITE}/kako/${loaderData.day}` }],
        }
      : {},
  component: Page,
})

function Page() {
  const d = Route.useLoaderData()
  return (
    <main className="page">
      <p className="eyebrow"><Link to="/kako">これまでのお題</Link></p>
      <h1>{dayLabel(d.day)}　{dateLabel(d.day)}のお題と答え</h1>
      <p>この日の道は{routeOf(d.day).name}。出目は、答えた人が少ないほど大きくなります。</p>
      {d.questions.map((q, i) => (
        <section key={i} className="card archive">
          <p className="eyebrow">第{i + 1}問・{q.subject}</p>
          <h2>{q.text}</h2>
          <p className="fine">正解は{q.answers.length}個{q.count > 0 ? `・${q.count}人が回答` : ''}</p>
          <ul className="all">
            {q.answers.map((a) => (
              <li key={a.a}>
                <Dice n={diceOf(a.share)} size={16} />
                {a.a}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p><Link className="btn btn-main" to="/">今日のお題に挑戦する</Link></p>
    </main>
  )
}
