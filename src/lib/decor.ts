import islands from './japan.json'
import { project } from './roads'

/** One ornament standing on the map: picture name, place, height, and whether it floats on the sea or in the sky. */
export type Item = { src: string; x: number; y: number; h: number; on: 'land' | 'sea' | 'sky' }

const rings = (islands as number[][]).map((r) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i < r.length; i += 2) {
    x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i])
    y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1])
  }
  return { r, x0, y0, x1, y1 }
})

/** True where the map has land. */
export function onLand(x: number, y: number) {
  for (const { r, x0, y0, x1, y1 } of rings) {
    if (x < x0 || x > x1 || y < y0 || y > y1) continue
    let inside = false
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside
    }
    if (inside) return true
  }
  return false
}

/** The same numbers every time for the same word, so a road always looks the same. */
function dice(seed: string) {
  let a = 2166136261
  for (const ch of seed) a = Math.imul(a ^ ch.charCodeAt(0), 16777619)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Things that stand where they really are: [picture, latitude, longitude]. */
const MARKS: [string, number, number][] = [
  ['shiro', 34.84, 134.69], ['shiro', 36.24, 137.97], ['shiro', 34.69, 135.53], ['shiro', 32.81, 130.71], ['shiro', 35.18, 136.9],
  ['shiro', 40.61, 140.46], ['shiro', 37.49, 139.93], ['shiro', 35.25, 139.15], ['shiro', 33.845, 132.766], ['shiro', 35.27, 136.26],
  ['gojunoto', 34.98, 135.75], ['gojunoto', 34.68, 135.83], ['gojunoto', 36.76, 139.6], ['gojunoto', 34.22, 133.77], ['gojunoto', 38.37, 140.37],
  ['shika', 34.6, 135.95], ['shika', 34.3, 132.32], ['shika', 43.9, 144.75], ['shika', 36.8, 139.42],
  ['higuma', 43.6, 142.9], ['higuma', 43.75, 144.3], ['higuma', 42.75, 142.6],
  ['kitsune', 43.3, 143.75], ['kitsune', 38.04, 140.53], ['kitsune', 42.7, 141.35], ['kitsune', 36.5, 139.45],
  ['ushi', 42.75, 143.45], ['ushi', 37.02, 139.99], ['ushi', 43.25, 144.9], ['ushi', 39.75, 141.4], ['ushi', 43.0, 141.9],
  ['kokeshi', 38.74, 140.72], ['kokeshi', 38.13, 140.59], ['kokeshi', 40.5, 141.0], ['kokeshi', 37.75, 140.2],
  ['onsen', 36.62, 138.6], ['onsen', 35.23, 139.02], ['onsen', 33.28, 131.49], ['onsen', 33.7, 132.6], ['onsen', 42.5, 141.14],
  ['onsen', 35.72, 138.72], ['onsen', 36.9, 139.8], ['onsen', 43.4, 144.1], ['onsen', 39.3, 140.9],
  ['yukiyama', 36.3, 137.62], ['yukiyama', 35.67, 138.2], ['yukiyama', 36.0, 138.4], ['yukiyama', 43.66, 142.85], ['yukiyama', 39.1, 140.05],
  ['yukiyama', 33.77, 133.11], ['yukiyama', 36.8, 139.3], ['yukiyama', 42.83, 140.81], ['yukiyama', 37.6, 140.07], ['yukiyama', 40.66, 140.88],
  ['kasa', 33.95, 134.2], ['kasa', 33.15, 133.0], ['kasa', 33.65, 133.75], ['kasa', 33.6, 132.85],
  ['minka', 36.26, 136.9], ['minka', 35.45, 138.6], ['minka', 37.3, 139.6], ['minka', 39.33, 141.53],
  ['hashi', 34.17, 132.18], ['hashi', 35.61, 138.98],
]

/** What fills the rest of the land: [picture, how often, height]. */
const LAND: [string, number, number][] = [
  ['matsu', 5, 1], ['sugi', 4, 1.05], ['yama', 3, 1.25], ['sakura', 2, 0.95], ['momiji', 2, 0.95], ['take', 2, 0.95],
  ['minka', 1.5, 0.9], ['machiya', 1.5, 0.95], ['chaya', 1, 0.9], ['jizo', 1, 0.7],
]
const NORTH: [string, number, number][] = [
  ['sugi', 7, 1.05], ['yama', 3, 1.25], ['yukiyama', 2, 1.3], ['ushi', 1.5, 0.8], ['kitsune', 1, 0.75], ['minka', 1, 0.9], ['shika', 1, 0.8],
]
const SEA: [string, number, number][] = [['nami', 5, 0.8], ['fune', 3, 1.05]]
const TALL: Record<string, number> = { shiro: 1.5, gojunoto: 1.55, yukiyama: 1.4, onsen: 0.95, shika: 0.85, higuma: 0.9, kitsune: 0.8, ushi: 0.85, kokeshi: 0.9, kasa: 0.85, minka: 0.95, hashi: 0.95 }

const pick = (list: [string, number, number][], r: number) => {
  let t = r * list.reduce((s, l) => s + l[1], 0)
  for (const l of list) if ((t -= l[1]) <= 0) return l
  return list[0]
}

/**
 * The ornaments around one road: real landmarks first, then trees, houses and hills on the free land, and boats and
 * waves on the sea. `unit` is the height of a tree; nothing stands on the road or on a place in `taken`.
 */
export function roadDecor(key: string, road: { x: number; y: number }[], box: { x0: number; y0: number; x1: number; y1: number }, unit: number, taken: [number, number][]): Item[] {
  const rnd = dice(key)
  const out: Item[] = []
  const used: [number, number, number][] = taken.map(([x, y]) => [x, y, unit * 1.6])
  const free = (x: number, y: number, gap: number) =>
    used.every(([ux, uy, ug]) => Math.hypot(ux - x, (uy - y) * 1.5) > Math.max(gap, ug)) && road.every((p) => Math.hypot(p.x - x, (p.y - y) * 1.3) > unit * 1.15)
  const inBox = (x: number, y: number) => x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1
  const put = (src: string, x: number, y: number, h: number, on: Item['on'], gap: number) => {
    out.push({ src, x, y, h, on })
    used.push([x, y, gap])
  }
  for (const [src, lat, lon] of MARKS) {
    const [x, y] = project(lat, lon)
    if (inBox(x, y) && onLand(x, y) && free(x, y, unit * 1.5)) put(src, x, y, unit * (TALL[src] ?? 1), 'land', unit * 1.7)
  }
  const fill = key === 'hokkaido' ? NORTH : LAND
  let land = 0
  let sea = 0
  for (let i = 0; i < 1400 && land < 90; i++) {
    const x = box.x0 + rnd() * (box.x1 - box.x0)
    const y = box.y0 + rnd() * (box.y1 - box.y0)
    const kind = rnd()
    const grow = 0.85 + rnd() * 0.3
    if (onLand(x, y)) {
      // Keep off the shore, so nothing hangs over the edge of the slab.
      if (!onLand(x, y - unit * 0.35) || !onLand(x - unit * 0.4, y) || !onLand(x + unit * 0.4, y)) continue
      const [src, , h] = pick(fill, kind)
      if (!free(x, y, unit * 1.25)) continue
      put(src, x, y, unit * h * grow, 'land', unit * 1.35)
      land++
    } else if (sea < 14) {
      const [src, , h] = pick(SEA, kind)
      const far = [0.9, -0.9].every((d) => !onLand(x + unit * d, y) && !onLand(x, y + unit * d))
      if (!far || !free(x, y, unit * 3.2)) continue
      put(src, x, y, unit * h * grow, 'sea', unit * 3.2)
      sea++
    }
  }
  return out
}

/** The few big ornaments seen on the whole of Japan before the game starts. */
export function japanDecor(road: { x: number; y: number }[]): Item[] {
  const list: [string, number, number, Item['on']?][] = [
    ['higuma', 43.75, 143.2], ['ushi', 42.85, 143.5], ['kitsune', 44.35, 142.3], ['sugi', 43.1, 141.7], ['yukiyama', 42.75, 140.75],
    ['shiro', 40.55, 140.5], ['sakura', 39.6, 140.6], ['kokeshi', 38.6, 140.85], ['onsen', 37.75, 140.1],
    ['gojunoto', 36.75, 139.55], ['yukiyama', 36.45, 137.7], ['fuji', 35.36, 138.73], ['shiro', 35.1, 136.95], ['matsu', 37.15, 136.85],
    ['gojunoto', 35.0, 135.75], ['shika', 34.3, 135.9], ['shiro', 34.9, 134.6], ['momiji', 35.05, 133.3], ['torii', 34.4, 132.4],
    ['kasa', 33.7, 133.6], ['onsen', 33.3, 131.45], ['shiro', 32.75, 130.75], ['take', 31.9, 130.9],
    ['fune', 36.6, 134.6, 'sea'], ['nami', 33.3, 137.4, 'sea'], ['fune', 38.2, 143.2, 'sea'], ['nami', 40.9, 138.3, 'sea'], ['nami', 31.6, 133.2, 'sea'], ['fune', 41.4, 143.2, 'sea'],
  ]
  const out: Item[] = []
  for (const [src, lat, lon, on] of list) {
    const [x, y] = project(lat, lon)
    if (road.some((p) => Math.hypot(p.x - x, p.y - y) < 0.55)) continue
    out.push({ src, x, y, h: src === 'shiro' || src === 'gojunoto' ? 1.15 : on ? 0.8 : 0.95, on: on ?? 'land' })
  }
  return out
}
