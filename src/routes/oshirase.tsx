import { Link, createFileRoute } from '@tanstack/react-router'
import { SITE } from '../lib/game'

export const Route = createFileRoute('/oshirase')({
  head: () => ({
    meta: [{ title: 'お知らせ｜すごクイズ' }, { name: 'description', content: 'すごクイズの更新のお知らせ。あたらしくなったことを、あたらしい順にまとめています。' }],
    links: [{ rel: 'canonical', href: SITE + '/oshirase' }],
  }),
  component: Page,
})

/**
 * What has changed for players, newest first. Dates are days in Japan. Only what is live, in a player's words: what
 * they can now do, not how it was built. Add an entry at the top when a change a player can notice ships.
 */
const NEWS: { date: string; title: string; body: string }[] = [
  {
    date: '2026年12月31日',
    title: '挑戦状から、そのまま7問で勝負できます',
    body: '挑戦状に答えたあと「勝負する」を押すと、送ってくれた相手と同じ組に入り、その日の7問のマスをくらべられます。おたがいの答えが見えるのは、7問を終えてから。組に入らずひとりで遊ぶこともできます。',
  },
  {
    date: '2026年12月31日',
    title: '「東海道五十三次の旅」と番付がはじまりました',
    body: '毎日のマスが、日本橋から京・三条大橋までの長い旅に積み重なります。その日の参加者の真ん中以上まで進めば白星。15日で1場所、勝ち越すと序ノ口から横綱へ番付が上がります。これまでに遊んだ日の分も入っています。',
  },
  {
    date: '2026年12月31日',
    title: '「1問だけ挑戦状」を送れます',
    body: '7問を終えると、レアだった答えのお題を1問だけ友だちに送れます。友だちは名前も登録もなしで、その1問にすぐ答えられます。どちらの答えがレアか、くらべてみてください。',
  },
  {
    date: '2026年12月30日',
    title: 'あしたの道が見えるように',
    body: '7問を終えると、あしたの道と、次のお題までの時間が結果のカードに出ます。元日からの「正月三が日すごろく大会」のお知らせもここに出ます。',
  },
  {
    date: '2026年12月30日',
    title: 'シェアに番付がのります',
    body: 'その日の番付が小結より上なら、シェアする結果に「いまのところ今日の横綱」のような1行がつきます。リンクも短くなりました。',
  },
  {
    date: '2026年12月30日',
    title: 'ワンタップで対戦にさそえます',
    body: '結果の画面の「LINEで対戦にさそう」を押すだけで、組ができてさそいを送れます。順位表にのせる名前は、送ったあとで決められます。',
  },
  {
    date: '2026年12月30日',
    title: '一覧にない答えも、その場で判定',
    body: '用意した正解の一覧にない答えは、その場で確かめて、正しければすぐにコマが進みます。まちがった判定だと思ったら「これも正解では？」を押してください。',
  },
  {
    date: '2026年12月30日',
    title: 'みなさんの報告から正解を追加',
    body: '「これも正解では？」で届いた答えを確かめて、正しいものをみんなの正解に加えました。これからも毎日確かめます。',
  },
  {
    date: '2026年12月30日',
    title: 'すごクイズ、はじまりました',
    body: '答えがたくさんあるお題が毎日7問。めずらしい正解ほどコマが進むすごろくクイズです。曜日ごとに7つの道があり、家族や友だちと組をつくって同じ7問で勝負できます。',
  },
]

function Page() {
  return (
    <main className="page">
      <h1>お知らせ</h1>
      <p>すごクイズは2026年12月30日にはじまりました。それからあたらしくなったことを、あたらしい順にまとめています。</p>
      <ol className="news">
        {NEWS.map((n) => (
          <li key={n.title}>
            <time>{n.date}</time>
            <h2>{n.title}</h2>
            <p>{n.body}</p>
          </li>
        ))}
      </ol>
      <p><Link to="/">今日のお題へ</Link></p>
    </main>
  )
}
