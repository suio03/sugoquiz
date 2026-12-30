# Writing one day of the question bank

すごクイズ (sugoquiz.com) is a daily Japanese quiz for players in Japan. Each day has 7 questions of the form
「〇〇を1つ」. Every question has many right answers; a player types one, and rarer answers score more.
You write the answer list for one day. Players are ordinary Japanese adults typing on a phone.

## The file

Write `src/server/bank/day<N>.ts` in this repo. Read
`src/server/bank/types.ts` first: it defines the format. The file looks like this:

```ts
import type { Question } from './types'

export const day1: Question[] = [
  {
    id: 'd1q1',
    subject: '暮らし',
    text: '大掃除でそうじする場所・ものを1つ',
    note: '家の中でも外でもOK',
    rule: '…',
    closed: false,
    answers: [
      ['窓', 1, 'まど', '窓ガラス', 'まどがらす'],
      ['換気扇', 1, 'かんきせん', 'レンジフード'],
    ],
  },
]
```

Use the `id`, `subject`, `text` and `closed` given to you exactly. You may improve `note` (one short line, no
trailing 。). Write `rule` in Japanese, 1–3 sentences: what counts, what does not, and the borderline cases,
for a model that will judge answers that are not on your list.

## The answers

- As many as truly exist and a player might type, up to about 150. For a `closed: true` question list
  **every** right answer, with none missing and none invented: nothing off the list will be accepted.
- Only answers that are certainly right. If you are not sure something is right, leave it out. A wrong
  answer on the list is worse than a missing one. Do not pad the list.
- Display form: the way it is normally written in Japanese (kanji where usual).
- Other spellings: always give the hiragana reading when the display form has kanji, plus the other ways
  people really type it: short forms, nicknames, old and new names, with and without a suffix
  (富士山 / 富士), kanji variants (斎藤 / 斉藤), a person's surname alone or given name alone only when that
  is unambiguous for this question (信長 for 織田信長; not 徳川 alone).
  Matching already ignores katakana vs hiragana, full vs half width, upper vs lower case, spaces, ・ and
  other punctuation. Do not list variants that differ only in those.
- A spelling must lead to one answer only inside a question. Two answers must not share a spelling.
- Do not list the same thing twice as two answers; make it one answer with other spellings.
- Tier (1–6) is your guess at how many players would give this answer: 1 = one player in 5 or more,
  2 = about one in 10, 3 = about one in 15, 4 = about one in 30, 5 = about one in 100, 6 = rarer.
  Think about what comes to mind first for a Japanese adult. Usually 1–3 answers are tier 1, a handful
  tier 2, and most of a long list is tier 5 or 6. The shares of all answers add up to about 1.

## When you finish

Run `node --experimental-strip-types scripts/check-bank.ts <N>` from the repo if the script exists; fix
what it reports. Change no file other than your `day<N>.ts`. Reply with: the number of answers per
question, and any answer or rule you were unsure about.
