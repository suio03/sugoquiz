// What a player keeps from one day to the next: the long road and the rank. All of it is worked out from the days
// the player has played, so nothing is stored for it and nothing is lost when the browser changes.

/** 東海道五十三次: 日本橋, the 53 stations, 三条大橋. */
export const STATIONS = [
  '日本橋', '品川', '川崎', '神奈川', '保土ヶ谷', '戸塚', '藤沢', '平塚', '大磯', '小田原', '箱根', '三島', '沼津', '原', '吉原', '蒲原', '由比', '興津', '江尻',
  '府中', '鞠子', '岡部', '藤枝', '島田', '金谷', '日坂', '掛川', '袋井', '見付', '浜松', '舞坂', '新居', '白須賀', '二川', '吉田', '御油', '赤坂', '藤川', '岡崎',
  '池鯉鮒', '鳴海', '宮', '桑名', '四日市', '石薬師', '庄野', '亀山', '関', '坂下', '土山', '水口', '石部', '草津', '大津', '三条大橋',
] as const
/** Squares from one station to the next. A day gives 42 at most, about 20 for most players: the road takes about a month. */
export const LEG = 12
export const LAST = STATIONS.length - 1
export const TRIP = LAST * LEG

/** at: index of the last station reached on this lap. toNext: squares left to the next one. lap: times the whole road was walked. */
export type Journey = { squares: number; lap: number; at: number; toNext: number }
export function journeyOf(squares: number): Journey {
  const s = squares % TRIP
  const at = Math.floor(s / LEG)
  return { squares, lap: Math.floor(squares / TRIP), at, toNext: LEG - (s % LEG) }
}
/** A station as it is called in a sentence: the two ends are not 宿. */
export const stationName = (i: number) => (i === 0 || i === LAST ? STATIONS[i] : `${STATIONS[i]}宿`)

/** 場所: 15 days, the first from day 1. */
export const BASHO_DAYS = 15
export const RANKS = ['序ノ口', '序二段', '三段目', '幕下', '十両', '前頭', '小結', '関脇', '大関', '横綱'] as const
const TOP = RANKS.length - 1
export const bashoOf = (day: number) => Math.floor((day - 1) / BASHO_DAYS) + 1
export const bashoStart = (no: number) => (no - 1) * BASHO_DAYS + 1
export const boutName = (i: number) => (i === 0 ? '初日' : i === 7 ? '中日' : i === BASHO_DAYS - 1 ? '千秋楽' : `${i + 1}日目`)

/** One day of a 場所. w: 白星, l: 黒星, r: a day not played (休み), null: not come yet, or before the player's first day. */
export type Bout = 'w' | 'l' | 'r' | null
export type Basho = {
  no: number
  /** Today's place in the 場所, 0–14. */
  day: number
  /** Index in RANKS. was: the rank in the 場所 before, when this is not the player's first. */
  rank: number
  was: number | null
  bouts: Bout[]
  wins: number
  losses: number
  rests: number
  /** Wins that make 勝ち越し in this 場所: more than half of the days the player could play. */
  target: number
  /** Days of this 場所 still to be played, today included while today is not finished. */
  left: number
}
export type Me = {
  /** Finished days, oldest first. */
  days: number[]
  streak: number
  /** Squares won today. */
  gained: number
  journey: Journey
  basho: Basho
  /** Yesterday's bout, now final. */
  yesterday: Bout
}

export type PlayRow = { day: number; total: number; done: boolean }

/** The rank after a 場所 with `wins` out of `avail` days. 横綱 is never taken away. */
export function nextRank(rank: number, wins: number, avail: number) {
  if (wins * 2 > avail) return Math.min(TOP, rank + (wins >= 12 ? 2 : 1))
  return rank === TOP ? TOP : Math.max(0, rank - 1)
}

/**
 * Everything a player carries, from the rows of `plays` and each finished day's cut: the squares of the player in the
 * middle of that day's finishers. A day at or over the cut is a 白星. `now` is today's day number.
 */
export function progressOf(rows: PlayRow[], cuts: Map<number, number>, now: number): Me {
  const done = new Map(rows.filter((r) => r.done).map((r) => [r.day, r.total]))
  const days = [...done.keys()].sort((a, b) => a - b)
  let streak = 0
  // A streak is not broken by a today that has not been played yet.
  for (let d = done.has(now) ? now : now - 1; done.has(d); d--) streak++
  const boutOf = (d: number, first: number): Bout => {
    if (d < first || d > now) return null
    const total = done.get(d)
    if (total === undefined) return d < now ? 'r' : null
    return total >= (cuts.get(d) ?? 0) ? 'w' : 'l'
  }

  const first = days[0] ?? now
  const current = bashoOf(now)
  let rank = 0
  let was: number | null = null
  for (let no = bashoOf(first); no < current; no++) {
    const start = bashoStart(no)
    let wins = 0
    for (let d = start; d < start + BASHO_DAYS; d++) if (boutOf(d, first) === 'w') wins++
    was = rank
    rank = nextRank(rank, wins, start + BASHO_DAYS - Math.max(start, first))
  }
  const start = bashoStart(current)
  const bouts = Array.from({ length: BASHO_DAYS }, (_, i) => boutOf(start + i, first))
  const count = (b: Bout) => bouts.filter((x) => x === b).length
  const avail = start + BASHO_DAYS - Math.max(start, first)
  return {
    days,
    streak,
    gained: rows.find((r) => r.day === now)?.total ?? 0,
    journey: journeyOf(rows.reduce((s, r) => s + r.total, 0)),
    basho: {
      no: current,
      day: now - start,
      rank,
      was,
      bouts,
      wins: count('w'),
      losses: count('l'),
      rests: count('r'),
      target: Math.floor(avail / 2) + 1,
      left: start + BASHO_DAYS - 1 - now + (done.has(now) ? 0 : 1),
    },
    yesterday: days.length ? boutOf(now - 1, first) : null,
  }
}
