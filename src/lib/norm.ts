/**
 * The form answers are compared in: full width → half width, lower case, katakana → hiragana,
 * and spaces, punctuation and the 「です」 people add at the end removed.
 */
export function norm(s: string): string {
  let t = s.normalize('NFKC').toLowerCase()
  t = t.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
  t = t.replace(/[\s\u3000・･、。，．,.!！?？「」『』（）()［］\[\]【】〜~\-‐－—―=＝'’"”“:：;；\/／]/g, '')
  if (t.length > 3) t = t.replace(/(です|だよ|かな)$/, '')
  return t
}
