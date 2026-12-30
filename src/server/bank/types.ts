export type Subject = '暮らし' | '地理' | 'エンタメ' | '歴史' | 'スポーツ' | 'ことば' | '雑学'

/**
 * One accepted answer: [display form, tier, ...other spellings].
 * Tier is the guess of how common the answer is before real players have answered:
 * 1 = about 1 player in 5 or more gives it, 2 = 1 in 10, 3 = 1 in 15, 4 = 1 in 30, 5 = 1 in 100, 6 = rarer.
 * Other spellings: the hiragana reading and any other way people type it. Matching already ignores
 * katakana/hiragana, full/half width, case, spaces and punctuation, so those variants are not listed.
 */
export type Answer = [display: string, tier: 1 | 2 | 3 | 4 | 5 | 6, ...alt: string[]]

export type Question = {
  /** d<day>q<number>, e.g. d1q3 */
  id: string
  subject: Subject
  /** What the player sees, ending in 「を1つ」. No trailing 。 */
  text: string
  /** One grey line under the question that says what counts. */
  note: string
  /** For the model that judges answers not on the list: what counts and what does not. */
  rule: string
  /** True when `answers` holds every right answer, so nothing off the list can be right. */
  closed: boolean
  /** Endings people add to an answer (総理, けん). A text that is not on the list is looked up again without them. */
  endings?: string[]
  answers: Answer[]
}
