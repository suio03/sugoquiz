import { Link, createFileRoute } from '@tanstack/react-router'
import { ROUTES, SITE } from '../lib/game'
import { Game } from '../components/Game'

export const Route = createFileRoute('/')({
  head: () => ({ links: [{ rel: 'canonical', href: SITE + '/' }] }),
  component: Home,
})

function Home() {
  return (
    <main>
      <Game />
      <section className="page about">
        <h2>すごクイズとは</h2>
        <p>
          すごクイズは、正解がたくさんあるお題に1つだけ答える、毎日7問のクイズです。たとえば「カレーの具を1つ」。じゃがいもでも、りんごでも正解。ただし、ほかの人があまり答えない正解ほど、すごろくのコマが大きく進みます。
        </p>
        <h2>遊び方</h2>
        <ol className="steps">
          <li>お題は毎日0時に入れ替わり、全員が同じ7問に挑戦します</li>
          <li>1問40秒。まちがえても減点はなく、時間内なら何度でも答え直せます</li>
          <li>答えた人が少ない正解ほど出目が大きく、1問で最大6マス進みます</li>
          <li>7問で最大42マス。「上がり」をめざして、結果をシェアしましょう</li>
        </ol>
        <h2>曜日ごとに旅する道</h2>
        <ul className="roads">
          {[1, 2, 3, 4, 5, 6, 0].map((w) => (
            <li key={w}>
              <i>{'日月火水木金土'[w]}</i>
              <b>{ROUTES[w].name}</b>
              <span>{ROUTES[w].stops.join(' → ')}</span>
            </li>
          ))}
        </ul>
        <p className="more">
          <Link className="btn" to="/kako">これまでのお題と答え</Link>
          <Link className="btn" to="/toukou">お題を投稿する</Link>
        </p>
      </section>
    </main>
  )
}
