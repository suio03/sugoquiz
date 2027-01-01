// Rules shared by the pages and the Worker. Nothing here knows the answers.

export const SITE = 'https://sugoquiz.com'
export const QUESTIONS = 7
export const SECONDS = 40
/** The last square (上がり): 7 questions × a 6. */
export const GOAL = 42
/** Squares where a stop stands. */
export const STOP_AT = [0, 7, 16, 27, 42] as const

/** Day #001 in Japan. */
const FIRST_DAY = Date.UTC(2026, 11, 30) / 86400000
const JST = 9 * 3600 * 1000

/** The game's day number for a moment in time: it changes at 0:00 in Japan. */
export const dayOf = (ms: number) => Math.floor((ms + JST) / 86400000) - FIRST_DAY + 1
/** Milliseconds until the next set of questions. */
export const untilNext = (ms: number) => 86400000 - ((ms + JST) % 86400000)
/** The calendar date in Japan of a day number. */
export function dateOf(day: number) {
  const d = new Date((FIRST_DAY + day - 1) * 86400000)
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: d.getUTCDay() }
}
export const dateLabel = (day: number) => {
  const t = dateOf(day)
  return `${t.m}月${t.d}日（${'日月火水木金土'[t.w]}）`
}
export const dayLabel = (day: number) => '#' + String(day).padStart(3, '0')

export type Route = { key: string; name: string; kana: string; about: string; stops: [string, string, string, string, string] }

/** One road for each day of the week, Sunday first. The five stops stand on squares STOP_AT. */
export const ROUTES: Route[] = [
  { key: 'hokkaido', name: '北海道', kana: 'ほっかいどう', about: '函館から知床まで、北の大地をゆく', stops: ['函館', '札幌', '富良野', '釧路', '知床'] },
  { key: 'tokaido', name: '東海道', kana: 'とうかいどう', about: '江戸・日本橋から京・三条大橋へ', stops: ['日本橋', '箱根', '浜松', '桑名', '三条大橋'] },
  { key: 'nakasendo', name: '中山道', kana: 'なかせんどう', about: '山あいを抜けて京へ向かう道', stops: ['日本橋', '軽井沢', '下諏訪', '馬籠', '三条大橋'] },
  { key: 'koshu', name: '甲州街道', kana: 'こうしゅうかいどう', about: '江戸から甲府を通って下諏訪へ', stops: ['日本橋', '八王子', '大月', '甲府', '下諏訪'] },
  { key: 'nikko', name: '日光街道', kana: 'にっこうかいどう', about: '江戸から日光東照宮へ', stops: ['日本橋', '越谷', '古河', '宇都宮', '日光'] },
  { key: 'oshu', name: '奥州街道', kana: 'おうしゅうかいどう', about: '江戸からみちのくの果てへ', stops: ['日本橋', '白河', '仙台', '盛岡', '三厩'] },
  { key: 'henro', name: '四国遍路', kana: 'しこくへんろ', about: '一番札所から八十八番札所へ', stops: ['霊山寺', '最御崎寺', '金剛福寺', '石手寺', '大窪寺'] },
]
export const routeOf = (day: number) => ROUTES[dateOf(day).w]

/** The last stop a piece on `square` has reached: its index in the route's stops. */
export const stopIndex = (square: number) => {
  let i = 0
  STOP_AT.forEach((at, k) => {
    if (square >= at) i = k
  })
  return i
}

/** How many squares an answer moves: the share of players who gave it, as a die face. Rarer is higher. */
export function diceOf(share: number): 1 | 2 | 3 | 4 | 5 | 6 {
  if (share >= 0.15) return 1
  if (share >= 0.08) return 2
  if (share >= 0.045) return 3
  if (share >= 0.02) return 4
  if (share >= 0.0075) return 5
  return 6
}
/** What each die face is called on the result card. */
export const DICE_NAME = ['', 'みんなの答え', 'よくある答え', 'ちょっと通', 'なかなか通', 'かなりレア', '大当たり'] as const
/** "about 1 in N players" for a share. */
export function oneIn(share: number) {
  const n = 1 / Math.max(share, 0.0005)
  if (n < 1.5) return 'ほとんどの人'
  if (n < 10) return `約${Math.round(n)}人に1人`
  if (n < 100) return `約${Math.round(n / 5) * 5}人に1人`
  if (n < 1000) return `約${Math.round(n / 50) * 50}人に1人`
  return '1000人に1人もいない'
}

/** The fortune slip drawn on the result page, by total squares. */
export function omikuji(total: number) {
  if (total >= 34) return { name: '大吉', line: '見事な通っぷり。今日はいい日になりそう。' }
  if (total >= 27) return { name: '中吉', line: 'なかなかの目利き。あと一歩で上がり。' }
  if (total >= 20) return { name: '小吉', line: 'ほどよく王道、ほどよく通。' }
  if (total >= 12) return { name: '吉', line: 'みんなと同じ答えも、また良し。' }
  return { name: '末吉', line: '明日はもう少し、ひねってみよう。' }
}

/** The rank on the day's 番付, by the share of players a player went further than (0–1). */
export function banzuke(ahead: number) {
  if (ahead >= 0.99) return '横綱'
  if (ahead >= 0.95) return '大関'
  if (ahead >= 0.85) return '関脇'
  if (ahead >= 0.7) return '小結'
  return '前頭'
}

const FACES = ['⬛', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅']
/** The text a player copies to share a result. */
export function shareText(day: number, total: number, dice: number[], rank?: { ahead: number; players: number }) {
  const r = routeOf(day)
  const stop = r.stops[stopIndex(total)]
  const where = total >= GOAL ? `${stop}で上がり！` : `${stop}まで`
  // A rank worth showing off, once enough people have played for it to mean something.
  const title = rank && rank.players >= 10 ? banzuke(rank.ahead) : '前頭'
  const brag = title === '前頭' ? '' : `\n🏆 いまのところ今日の${title}`
  return `🎲 すごクイズ ${dayLabel(day)} ${r.name}\n${total}マス・${where}\n${dice.map((d) => FACES[d] ?? '⬛').join('')}${brag}`
}

export const SUBJECTS = ['暮らし', '地理', 'エンタメ', '歴史', 'スポーツ', 'ことば', '雑学'] as const

export const PREFS = '北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県 海外'.split(' ')

// What the API sends.
/** c: 1 when the answer came from a friend's challenge, not from the game itself. */
export type Slot = { a: string | null; d: number; raw: string; c?: 1 } | null
export type TodayQ = { subject: string; text: string; note: string }
/** edition: which set of the day's questions this is; the server needs it back with the first answer. */
export type Today = { day: number; edition: number; questions: TodayQ[]; answers: Slot[]; total: number; done: boolean; players: number; groups: MyGroup[]; rivals: Rival[]; piece: string | null }

/** The pieces a group member can pick; each is a picture in /stickers. */
export const PIECES = ['daruma', 'manekineko', 'yukiusagi', 'hitsuji', 'dog', 'cat', 'kame', 'shishimai'] as const
export const PIECE_NAME: Record<string, string> = { daruma: 'だるま', manekineko: '招き猫', yukiusagi: '雪うさぎ', hitsuji: 'ひつじ', dog: 'いぬ', cat: 'ねこ', kame: 'かめ', shishimai: '獅子舞' }
/** 正月三が日すごろく大会: the days of 1–3 January, whose squares are added up inside each group. */
export const TAIKAI = { from: 3, to: 5, label: ['元日', '2日', '3日'] } as const
export const MAX_MEMBERS = 30
/** The rank names of a group's three-day table, best first. */
export const rankName = (i: number) => ['横綱', '大関', '関脇', '小結'][i] ?? '前頭'

export type MyGroup = { id: string; name: string; count: number }
/** Another member of one of the player's groups, as a piece on today's road. */
export type Rival = { name: string; piece: string; total: number }
export type Member = { name: string; piece: string; me: boolean; total: number; done: boolean; dice: (number | null)[]; days: (number | null)[]; sum: number }
export type GroupQ = { subject: string; text: string; given: { name: string; piece: string; a: string | null; d: number; twin: boolean }[] }
/** A group as one visitor sees it. answers: null until that visitor is a member who has finished today's questions. */
export type GroupView = { id: string; name: string; day: number; owner: boolean; joined: boolean; full: boolean; members: Member[]; answers: GroupQ[] | null }
export type AnswerRes =
  | { ok: true; display: string; dice: number; share: number; total: number; done: boolean; answers: Slot[] }
  | { ok: false; why: 'wrong' | 'unknown' | 'day' | 'order'; hint?: string }
export type ResultQ = {
  subject: string; text: string; mine: Slot; share: number | null; count: number
  top: { a: string; share: number }[]; rare: { a: string; share: number } | null; vote: number
}
export type Result = { day: number; total: number; players: number; ahead: number; questions: ResultQ[] }

/** Where a member stands today: rank among the group (ties share it), and how many have not finished yet. */
export function standing(members: Member[]) {
  const me = members.find((m) => m.me)
  return { rank: me ? 1 + members.filter((m) => m.total > me.total).length : 0, count: members.length, waiting: members.filter((m) => !m.done).length }
}
/** 挑戦状: one question sent to a friend. The page has the question; the sender's answer comes only after the friend's own. */
export type ChallengeQ = { day: number; edition: number; q: number; subject: string; text: string; note: string; share: number }
export type MyChallenge = { id: string; text: string; ans: string; share: number; replies: number; beaten: number }
export type ChallengeRes = {
  ans: string | null; share: number | null; theirs: string; theirShare: number
  /** From the friend's side. draw: two different answers, equally rare. */
  res: 'win' | 'lose' | 'same' | 'draw'
  /** The friend's own link for the same question; null after giving up. */
  next: string | null
  /** Questions of today's game the friend has not answered yet. */
  left: number
  /** For today's question: how far the sender has gone today, and the group the two are both in (null until the friend asks to play against them). */
  vs: { total: number; done: boolean; group: string | null } | null
}
export type Challenge = { owner: boolean; result: ChallengeRes | null; replies: number; beaten: number }
/** How rare the sender's answer is, in the sender's words. A common answer is not something to boast of. */
const boast = (share: number) =>
  share >= 0.15 ? '私とちがう答え、出せる？' : share < 0.001 ? '私の答えは1000人に1人もいなかったよ。もっとレアな答え、出せる？' : `私の答えは${oneIn(share)}だったよ。もっとレアな答え、出せる？`
export const challengeText = (question: string, share: number) => `📜 1問だけ挑戦状！\n「${question}」\n${boast(share)}`

/** The words of an invitation to play against the sender. */
export const inviteText = (total: number | null) =>
  total ? `🎲 すごクイズで${total}マス進んだよ。同じ7問で勝負しよう！こえられる？` : '🎲 すごクイズで勝負しよう！毎日7問、答えがたくさんあるすごろくクイズだよ'
/** The words a member sends back to the group chat after finishing. */
export const groupResultText = (total: number, rank: number, waiting: number) =>
  `🎲 きょうのすごクイズ、${total}マスで${rank}位でした。${waiting > 0 ? 'まだの人は挑戦してね！' : 'あしたも勝負しよう！'}`
