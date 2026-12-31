import { Link, createFileRoute } from '@tanstack/react-router'
import { DICE_NAME, SITE } from '../lib/game'
import { Dice } from '../components/Dice'

export const Route = createFileRoute('/asobikata')({
  head: () => ({
    meta: [{ title: '遊び方｜すごクイズ' }, { name: 'description', content: 'すごクイズの遊び方。出目の決まり方、時間、答えの判定、プライバシーについて。' }],
    links: [{ rel: 'canonical', href: SITE + '/asobikata' }],
  }),
  component: Page,
})

const SHARE = ['', '5人に1人以上', '約10人に1人', '約15人に1人', '約30人に1人', '約100人に1人', '200人に1人もいない']

function Page() {
  return (
    <main className="page">
      <h1>遊び方</h1>
      <p>お題は1日7問。どのお題にも正解がたくさんあり、その中から1つだけ答えます。ほかの人があまり答えない正解ほど、コマが大きく進みます。</p>
      <h2>出目の決まり方</h2>
      <table className="tiers">
        <tbody>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <tr key={n}>
              <td><Dice n={n} size={26} /></td>
              <td>{n}マス</td>
              <td>{DICE_NAME[n]}</td>
              <td>{SHARE[n]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>出目は、その日みんなが実際に答えた割合で決まります。参加者が少ないうちは、あらかじめ見積もった割合も合わせて使います。</p>
      <h2>きまり</h2>
      <ul>
        <li>1問40秒。まちがえても減点はなく、時間内なら何度でも答え直せます</li>
        <li>時間切れとパスは「一回休み」で、そのお題は進めません</li>
        <li>ひらがな・カタカナ・漢字、どれで答えてもかまいません</li>
        <li>お題は日本時間の0時に入れ替わります</li>
      </ul>
      <h2>旅と番付</h2>
      <p>
        毎日のマスは「東海道五十三次の旅」に積み重なり、その日の成績は番付の星取りになります。15日で1場所、勝ち越すと番付が上がります。くわしくは<Link to="/tabi">旅と番付の記録</Link>へ。
      </p>
      <h2>答えの判定について</h2>
      <p>
        用意した正解の一覧にない答えは、AIがその場で判定します。まちがった判定もあります。正解のはずなのに通らなかったときは「これも正解では？」を押してください。確認して正しければ、みんなの正解に加えます。
      </p>
      <h2>プライバシー</h2>
      <p>
        遊んだ記録を続きから再開するために、ランダムなIDをCookieに保存します。名前やメールアドレスは集めていません。お題の投稿で入力したお名前と都道府県は、採用時の表示にだけ使います。
      </p>
      <p><Link to="/">今日のお題へ</Link></p>
    </main>
  )
}
