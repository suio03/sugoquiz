import { Link } from '@tanstack/react-router'
import { BASHO_DAYS, LAST, LEG, RANKS, STATIONS, boutName, nextRank, stationName, type Basho, type Bout, type Me } from '../lib/progress'

const MARK: Record<string, string> = { w: '○', l: '●', r: 'や' }
const record = (b: Basho) => `${b.wins}勝${b.losses}敗${b.rests ? `${b.rests}休` : ''}`

/** What this 場所 still holds for the player, in one line. */
function outlook(b: Basho) {
  const need = b.target - b.wins
  const up = RANKS[nextRank(b.rank, Math.max(b.wins, b.target), BASHO_DAYS)]
  const top = b.rank === RANKS.length - 1
  if (need <= 0) return top ? '勝ち越し決定。横綱の座を守りました' : `勝ち越し決定。来場所は${up}に昇進します`
  if (need <= b.left) return top ? `勝ち越しまであと${need}勝（残り${b.left}日）` : `あと${need}勝で勝ち越し、${up}に昇進（残り${b.left}日）`
  return b.rank === 0 || top ? '今場所の勝ち越しには届きません。来場所でもう一度' : `今場所は負け越し。来場所は${RANKS[b.rank - 1]}から巻き返そう`
}

/** The 15 days of the 場所: ○ 白星, ● 黒星, や a day not played. */
function Bouts({ b }: { b: Basho }) {
  return (
    <ol className="bouts" aria-label={`${record(b)}`}>
      {b.bouts.map((x: Bout, i) => (
        <li key={i} className={`bout${x ? ` bout-${x}` : ''}${i === b.day ? ' bout-today' : ''}`}>
          <i>{x ? MARK[x] : ''}</i>
          <span>{i === 0 ? '初' : i === BASHO_DAYS - 1 ? '楽' : i + 1}</span>
        </li>
      ))}
    </ol>
  )
}

/** The rank and this 場所's record. `fresh`: shown right after today's game, when today's bout can still turn. */
export function BashoCard({ me, fresh }: { me: Me; fresh?: boolean }) {
  const b = me.basho
  const today = b.bouts[b.day]
  return (
    <section className="card card-basho">
      <p className="eyebrow"><span>第{b.no}場所・{boutName(b.day)}</span><span>15日で1場所</span></p>
      <h2 className="basho-rank"><b>{RANKS[b.rank]}</b><span>{record(b)}</span></h2>
      <Bouts b={b} />
      {fresh && today && (
        <p className="basho-today">
          <span>きょうの取組は、いまのところ<b>{today === 'w' ? '白星 ○' : '黒星 ●'}</b></span>
          <span className="fine">きょうの参加者の真ん中以上なら白星。みんなの結果で動き、あした0時に確定します</span>
        </p>
      )}
      <p className="basho-outlook">{outlook(b)}</p>
    </section>
  )
}

/** The long road: every day's squares are added to it. */
export function JourneyCard({ me, link }: { me: Me; link?: boolean }) {
  const j = me.journey
  const from = Math.max(0, Math.min(j.at - 1, LAST - 4))
  return (
    <section className="card card-journey">
      <p className="eyebrow"><span>東海道五十三次の旅</span><span>通算{j.squares}マス{j.lap > 0 ? `・${j.lap}回踏破` : ''}</span></p>
      <h2>{j.at === 0 ? (j.squares === 0 ? '日本橋から出発' : '日本橋を出発') : `${stationName(j.at)}に到着`}<span className="journey-no">{j.at}/{LAST - 1}宿</span></h2>
      <div className="seals">
        {Array.from({ length: 5 }, (_, k) => from + k).map((i) => (
          <div key={i} className={i <= j.at && j.squares > 0 ? 'goshuin goshuin-on' : 'goshuin'}>
            <span className="goshuin-name">{STATIONS[i]}</span>
            <span className="goshuin-at">{i === 0 ? 'ふりだし' : i === LAST ? '上がり' : `${i}番`}</span>
          </div>
        ))}
      </div>
      <div className="journey-bar" role="img" aria-label={`次の宿場まであと${j.toNext}マス`}><i style={{ width: `${((LEG - j.toNext) / LEG) * 100}%` }} /></div>
      <p className="journey-next">
        {me.gained > 0 && <b>きょう+{me.gained}マス。</b>}
        次の{stationName(j.at + 1)}まで<b>あと{j.toNext}マス</b>
      </p>
      <p className="fine">毎日のマスが、日本橋から京・三条大橋までの道に積み重なります。{LEG}マスで宿場をひとつ進みます。</p>
      {link && <Link className="link" to="/tabi">旅と番付の記録を見る</Link>}
    </section>
  )
}

/** On the start card, for a player who has been here before: where they stand before today's game. */
export function MeLine({ me }: { me: Me }) {
  if (!me.days.length) return null
  const b = me.basho
  return (
    <Link className="me-line" to="/tabi">
      <span><b>{RANKS[b.rank]}</b>{record(b)}</span>
      <span><b>{stationName(me.journey.at)}</b>五十三次</span>
      {me.streak > 1 && <span><b>{me.streak}日</b>連続</span>}
      {me.yesterday === 'w' && <em>きのうの取組は白星で確定 ○</em>}
      {me.yesterday === 'l' && <em>きのうは黒星 ●　きょう取り返そう</em>}
      {me.yesterday === 'r' && <em>きのうは休み。きょうの取組で白星を</em>}
    </Link>
  )
}
