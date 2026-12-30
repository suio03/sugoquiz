// Builds src/lib/japan.json: the outline of Japan's larger islands from Natural Earth (public domain), simplified.
import { readFileSync, writeFileSync } from 'node:fs'
import { feature } from 'topojson-client'
const topo = JSON.parse(readFileSync('node_modules/world-atlas/countries-10m.json', 'utf8'))
const jp = feature(topo, topo.objects.countries).features.find((f) => f.id === '392')
const polys = jp.geometry.type === 'MultiPolygon' ? jp.geometry.coordinates : [jp.geometry.coordinates]
const area = (r) => Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0) / 2)
function simplify(pts, tol) {
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1
  const stack = [[0, pts.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop(); let far = -1, max = tol
    const [ax, ay] = pts[a], [bx, by] = pts[b]; const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len; if (d > max) { max = d; far = i } }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]) }
  }
  return pts.filter((_, i) => keep[i])
}
const out = []
for (const poly of polys) {
  const ring = poly[0]
  const lat = ring.reduce((s, p) => s + p[1], 0) / ring.length
  if (lat < 30.3 || area(ring) < 0.004) continue
  const s = simplify(ring.slice(0, -1), 0.006)
  if (s.length >= 4) out.push(s.flatMap(([lon, la]) => [Math.round(((lon - 137) * 0.7986) * 1000) / 1000, Math.round((la - 37) * 1000) / 1000]))
}
out.sort((a, b) => b.length - a.length)
writeFileSync('src/lib/japan.json', JSON.stringify(out))
console.log('islands', out.length, 'points', out.reduce((s, r) => s + r.length / 2, 0), 'bytes', JSON.stringify(out).length)

// Every road point should lie on land.
const src = readFileSync('src/lib/roads.ts', 'utf8')
const inside = (x, y, r) => { let c = false; for (let i = 0, j = r.length / 2 - 1; i < r.length / 2; j = i++) { const xi = r[2 * i], yi = r[2 * i + 1], xj = r[2 * j], yj = r[2 * j + 1]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c } return c }
for (const m of src.matchAll(/(\w+): \{\s+pts: (\[\[.*?\]\]),/g)) {
  for (const [la, lo] of JSON.parse(m[2])) { const x = (lo - 137) * 0.7986, y = la - 37; if (!out.some((r) => inside(x, y, r))) console.log('IN SEA', m[1], la, lo) }
}
