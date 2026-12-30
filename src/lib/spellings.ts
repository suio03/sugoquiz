import { norm } from './norm.ts'

/** The forms a typed text is looked up in: as typed, then without an ending the question allows (安倍総理 → 安倍). */
export function spellings(q: { endings?: string[] }, text: string): string[] {
  const key = norm(text)
  const ending = q.endings?.map(norm).sort((a, b) => b.length - a.length).find((e) => key.length > e.length && key.endsWith(e))
  return ending ? [key, key.slice(0, -ending.length)] : [key]
}
