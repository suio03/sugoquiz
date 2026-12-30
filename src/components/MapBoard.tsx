import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { GOAL, STOP_AT, type Route } from '../lib/game'
import { ROADS, project } from '../lib/roads'
import { japanDecor, roadDecor, type Item } from '../lib/decor'
import islands from '../lib/japan.json'

const SUB = 10 // ribbon pieces per square
const C = { sea: '#1b2a4e', land: '#f4ecd9', side: '#c9b68d', shade: '#0d1630', road: '#c4ae7e', done: '#dd5530', stone: '#fffdf8', gold: '#ebb84a', goldDeep: '#a87b1f' }

/** A seigaiha wave tile for the sea. */
function seaTexture() {
  const c = document.createElement('canvas')
  c.width = 96
  c.height = 48
  const g = c.getContext('2d')!
  g.fillStyle = C.sea
  g.fillRect(0, 0, 96, 48)
  g.strokeStyle = 'rgba(255,255,255,0.055)'
  g.lineWidth = 2
  const wave = (x: number, y: number) => {
    for (const r of [22, 15, 8]) {
      g.beginPath()
      g.arc(x, y, r, Math.PI, 0)
      g.stroke()
    }
  }
  for (const x of [0, 48, 96]) wave(x, 48)
  for (const x of [24, 72]) wave(x, 24)
  for (const x of [0, 48, 96]) wave(x, 0)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** The road as 42 × SUB + 1 points, with stop k on square STOP_AT[k]. */
function roadPoints(key: string) {
  const road = ROADS[key]
  const curve = new THREE.CatmullRomCurve3(road.pts.map(([la, lo]) => new THREE.Vector3(...project(la, lo), 0)), false, 'centripetal')
  const N = 1600
  const fine = Array.from({ length: N + 1 }, (_, i) => curve.getPoint(i / N))
  const len = [0]
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + fine[i].distanceTo(fine[i - 1]))
  const lenAt = (t: number) => len[Math.round(t * N)]
  const stopLen = road.at.map((i) => lenAt(i / (road.pts.length - 1)))
  const out: THREE.Vector3[] = []
  let j = 0
  for (let n = 0; n <= GOAL * SUB; n++) {
    const sq = n / SUB
    let k = 0
    while (k < 3 && sq >= STOP_AT[k + 1]) k++
    const want = stopLen[k] + ((sq - STOP_AT[k]) / (STOP_AT[k + 1] - STOP_AT[k])) * (stopLen[k + 1] - stopLen[k])
    while (j < N - 1 && len[j + 1] < want) j++
    const f = (want - len[j]) / (len[j + 1] - len[j] || 1)
    out.push(fine[j].clone().lerp(fine[j + 1], Math.min(1, Math.max(0, f))))
  }
  return out
}

/** A flat ribbon along points, lying at height z. */
function ribbon(pts: THREE.Vector3[], half: number, z: number) {
  const pos: number[] = []
  const idx: number[] = []
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const t = new THREE.Vector2(b.x - a.x, b.y - a.y).normalize()
    pos.push(p.x - t.y * half, p.y + t.x * half, z, p.x + t.y * half, p.y - t.x * half, z)
    if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  return g
}

const NONE: Other[] = []
export type Pad = { top: number; bottom: number; left: number }

/**
 * The day's road laid on a model of Japan, with the piece on square `pos`. The camera looks at all of Japan until
 * `zoom`, then comes down to the road; `pad` is the part of the picture that panels cover. Calls onFail if WebGL is not there.
 */
/** Someone else's piece on the road. */
export type Other = { name: string; piece: string; pos: number }

export default function MapBoard({ route, pos, zoom, pad, piece: mine = 'daruma', others = NONE, onFail }: { route: Route; pos: number; zoom: boolean; pad: Pad; piece?: string; others?: Other[]; onFail: () => void }) {
  const sig = mine + others.map((o) => `|${o.name}:${o.piece}:${o.pos}`).join('')
  const cast = useRef(others)
  cast.current = others
  const box = useRef<HTMLDivElement>(null)
  const want = useRef(pos)
  want.current = pos
  const view = useRef({ zoom, pad })
  view.current = { zoom, pad }

  useEffect(() => {
    const el = box.current!
    const canvas = el.querySelector('canvas')!
    const inset = el.querySelector<SVGElement>('.map-inset')!
    const pin = el.querySelector<HTMLElement>('.map-pin')!
    const tags = Array.from(el.querySelectorAll<HTMLElement>('.map-tag'))
    const whos = Array.from(el.querySelectorAll<HTMLElement>('.map-who'))
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    } catch {
      onFail()
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setClearColor(C.sea)
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const scene = new THREE.Scene()
    const basic = (color: string, more: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, ...more })

    const pts = roadPoints(route.key)
    const bounds = new THREE.Box3().setFromPoints(pts)
    const size = bounds.getSize(new THREE.Vector3())
    const span = Math.max(size.x, size.y)
    const thick = span * 0.022
    const top = thick + span * 0.0015

    // Sea.
    const tex = seaTexture()
    tex.repeat.set(400 / (span * 0.16), 400 / (span * 0.08))
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy()
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ map: tex }))
    scene.add(sea)

    // Land: paper slabs with a darker edge, and a soft shade on the sea.
    const shapes = (islands as number[][]).map((r) => {
      const s = new THREE.Shape()
      for (let i = 0; i < r.length; i += 2) (i ? s.lineTo(r[i], r[i + 1]) : s.moveTo(r[i], r[i + 1]))
      return s
    })
    const shade = new THREE.Mesh(new THREE.ShapeGeometry(shapes), basic(C.shade, { transparent: true, opacity: 0.38 }))
    shade.position.set(thick * 0.5, -thick * 0.9, span * 0.0005)
    scene.add(shade)
    const land = new THREE.Mesh(new THREE.ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false }), [basic(C.land), basic(C.side)])
    land.scale.z = thick
    scene.add(land)

    // Road: a pale groove, and a vermilion cord over the part already walked.
    const w = span * 0.0085
    scene.add(new THREE.Mesh(ribbon(pts, w * 1.9, top), basic(C.road)))
    const cordEdge = new THREE.Mesh(ribbon(pts, w * 1.9, top + span * 0.0004), basic('#8a2b12'))
    const cord = new THREE.Mesh(ribbon(pts, w * 1.25, top + span * 0.0008), basic(C.done))
    scene.add(cordEdge, cord)
    // Seen from far away the whole road is one red line.
    const line = new THREE.Mesh(ribbon(pts, 0.032, top + span * 0.001), basic(C.done, { transparent: true, depthTest: false }))
    line.renderOrder = 3
    scene.add(line)

    // Squares as beads, stops as coins.
    const beadGeo = new THREE.CylinderGeometry(w * 1.5, w * 1.5, span * 0.004, 20).rotateX(Math.PI / 2)
    const coinGeo = new THREE.CylinderGeometry(w * 3.6, w * 3.6, span * 0.008, 32).rotateX(Math.PI / 2)
    const rimGeo = new THREE.CylinderGeometry(w * 4.6, w * 4.6, span * 0.005, 32).rotateX(Math.PI / 2)
    const mats = { stone: basic(C.stone), gold: basic(C.gold), rim: basic('#fffdf8'), rimOn: basic(C.done), wait: basic('#e9dcc0') }
    const beads: { mesh: THREE.Mesh; rim?: THREE.Mesh; n: number }[] = []
    for (let n = 0; n <= GOAL; n++) {
      const p = pts[n * SUB]
      const stop = (STOP_AT as readonly number[]).includes(n)
      const mesh = new THREE.Mesh(stop ? coinGeo : beadGeo, mats.stone)
      mesh.position.set(p.x, p.y, top + span * (stop ? 0.006 : 0.003))
      scene.add(mesh)
      let rim: THREE.Mesh | undefined
      if (stop) {
        rim = new THREE.Mesh(rimGeo, mats.rim)
        rim.position.set(p.x, p.y, top + span * 0.003)
        scene.add(rim)
      }
      beads.push({ mesh, rim, n })
    }

    // Stickers standing on the map.
    const loader = new THREE.TextureLoader()
    const stuck: THREE.Sprite[] = []
    const sticker = (src: string, h: number) => {
      const t = loader.load(src, () => (dirty = true))
      t.colorSpace = THREE.SRGBColorSpace
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }))
      s.center.set(0.5, 0.08)
      s.scale.set(h, h, 1)
      s.renderOrder = 5
      scene.add(s)
      stuck.push(s)
      return s
    }
    const goal = pts[pts.length - 1]
    const torii = sticker('/stickers/torii.webp', span * 0.13)
    torii.position.set(goal.x, goal.y + w * 6, top)
    const [fx, fy] = project(35.36, 138.73)
    if (bounds.clone().expandByScalar(span * 0.25).containsPoint(new THREE.Vector3(fx, fy, 0))) {
      const fuji = sticker('/stickers/fuji.webp', span * 0.11)
      fuji.position.set(fx, fy, top)
      fuji.renderOrder = 4
    }
    // Ornaments: trees, houses and landmarks around the road, and a few big ones on the whole of Japan.
    const pics = new Map<string, THREE.Texture>()
    const ornament = (it: Item, into: THREE.Sprite[]) => {
      const src = it.src === 'fuji' || it.src === 'torii' ? `/stickers/${it.src}.webp` : `/map/${it.src}.webp`
      let t = pics.get(src)
      if (!t) {
        t = loader.load(src, () => (dirty = true))
        t.colorSpace = THREE.SRGBColorSpace
        pics.set(src, t)
      }
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }))
      s.center.set(0.5, 0.06)
      s.scale.set(it.h, it.h, 1)
      s.position.set(it.x, it.y, it.on === 'sea' ? span * 0.001 : top)
      s.renderOrder = 4
      scene.add(s)
      into.push(s)
    }
    const unit = span * 0.078
    const wide = { x0: bounds.min.x - span * 1.5, x1: bounds.max.x + span * 1.1, y0: bounds.min.y - span * 0.8, y1: bounds.max.y + span * 1.1 }
    const taken: [number, number][] = [[goal.x, goal.y + w * 6], [fx, fy], [pts[0].x, pts[0].y]]
    for (const it of roadDecor(route.key, pts.filter((_, i) => i % 5 === 0), wide, unit, taken)) ornament(it, stuck)
    const distant: THREE.Sprite[] = []
    for (const it of japanDecor(pts.filter((_, i) => i % 20 === 0))) ornament(it, distant)

    const blob = new THREE.Mesh(new THREE.CircleGeometry(w * 3.2, 24), basic('#1a0d05', { transparent: true, opacity: 0.3, depthTest: false }))
    blob.renderOrder = 6
    scene.add(blob)
    // The other members of the player's groups stand a little off the road, so pieces on one square do not hide each other.
    const rivals = cast.current.map((o, i) => {
      const s = sticker(`/stickers/${o.piece}.webp`, span * 0.105)
      const at = pts[Math.min(GOAL, Math.max(0, o.pos)) * SUB]
      s.position.set(at.x + ((i % 3) - 1) * w * 2.6, at.y + w * (2.4 + Math.floor(i / 3) * 2.2), top)
      s.renderOrder = 6
      return s
    })
    const piece = sticker(`/stickers/${mine}.webp`, span * 0.15)
    piece.renderOrder = 7

    // Camera: over all of Japan, then down to the road.
    const cam = new THREE.PerspectiveCamera(26, 1, 0.05, 200)
    cam.up.set(0, 0, 1)
    const tilt = (47 * Math.PI) / 180
    const place = (target: THREE.Vector3, dist: number) => {
      cam.position.set(target.x, target.y - dist * Math.cos(tilt), dist * Math.sin(tilt))
      cam.lookAt(target)
      cam.updateMatrixWorld()
    }
    type View = { c: THREE.Vector3; d: number; s: number; x: number }
    let W = 1
    let H = 1
    /** The view that holds box b inside the part of the picture no panel covers. */
    const fit = (b: THREE.Box3, fill: number): View => {
      const { top: pt, bottom: pb, left: pl } = view.current.pad
      const px = fill * Math.max(0.3, (W - pl) / W)
      const py = fill * Math.max(0.3, (H - pt - pb) / H)
      const c = b.getCenter(new THREE.Vector3()).setZ(0)
      const corners = [b.min.x, b.max.x].flatMap((x) => [b.min.y, b.max.y].map((y) => new THREE.Vector3(x, y, 0)))
      cam.clearViewOffset()
      let lo = 0.2, hi = 160
      for (let i = 0; i < 26; i++) {
        const mid = (lo + hi) / 2
        place(c, mid)
        const ok = corners.every((p) => { const q = p.clone().project(cam); return Math.abs(q.x) < px && Math.abs(q.y) < py })
        if (ok) hi = mid
        else lo = mid
      }
      return { c, d: hi, s: (pb - pt) / 2, x: -pl / 2 }
    }
    const whole = new THREE.Box3(new THREE.Vector3(-5.2, -6.3, 0), new THREE.Vector3(6.6, 8.4, 0))
    let near: View = { c: new THREE.Vector3(), d: 1, s: 0, x: 0 }
    let far: View = { ...near }
    let cur: View | null = null
    let seen = view.current
    const refit = () => {
      seen = view.current
      near = fit(bounds, 0.6)
      far = fit(whole, 0.94)
      if (!cur) cur = { ...far, c: far.c.clone() }
      dirty = true
    }
    const resize = () => {
      const r = el.getBoundingClientRect()
      W = Math.max(1, r.width)
      H = Math.max(1, r.height)
      renderer.setSize(W, H, false)
      cam.aspect = W / H
      refit()
    }

    let dirty = true
    let at = want.current // where the piece is drawn, in squares
    let shown = -1
    const start = performance.now()
    let last = start
    let raf = 0
    const paint = (sq: number) => {
      const n = Math.floor(sq)
      if (n === shown) return
      shown = n
      cord.geometry.setDrawRange(0, n * SUB * 6)
      cordEdge.geometry.setDrawRange(0, n * SUB * 6)
      for (const b of beads) {
        b.mesh.material = b.n <= n ? mats.gold : b.rim ? mats.stone : mats.wait
        if (b.rim) b.rim.material = b.n <= n ? mats.rimOn : mats.rim
      }
      tags.forEach((t, k) => t.classList.toggle('map-tag-on', STOP_AT[k] <= n))
    }
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const goalSq = Math.min(GOAL, want.current)
      if (at !== goalSq) {
        const step = dt / 0.19
        at = Math.abs(goalSq - at) <= step || calm ? goalSq : at + Math.sign(goalSq - at) * step
        dirty = true
      }
      if (seen.zoom !== view.current.zoom || seen.pad !== view.current.pad) refit()
      if (!cur) return
      const to = seen.zoom ? near : far
      const off = Math.abs(Math.log(to.d / cur.d)) + cur.c.distanceTo(to.c) / to.d + Math.abs(to.s - cur.s) / H + Math.abs(to.x - cur.x) / W
      if (off > 0.0015 && !calm) {
        const a = 1 - Math.exp(-dt * 3)
        cur.c.lerp(to.c, a)
        cur.d *= Math.pow(to.d / cur.d, a)
        cur.s += (to.s - cur.s) * a
        cur.x += (to.x - cur.x) * a
        dirty = true
      } else if (off > 0) {
        cur = { c: to.c.clone(), d: to.d, s: to.s, x: to.x }
        dirty = true
      }
      if (!dirty) return
      dirty = false
      const k = Math.min(1, Math.max(0, 1 - Math.log(cur.d / near.d) / Math.log(far.d / near.d)))
      place(cur.c, cur.d)
      cam.setViewOffset(W, H, cur.x, cur.s, W, H)
      const close = Math.min(1, Math.max(0, (k - 0.45) * 2.5))
      for (const st of stuck) st.material.opacity = close
      for (const st of distant) { st.material.opacity = 1 - close; st.visible = close < 1 }
      ;(blob.material as THREE.MeshBasicMaterial).opacity = 0.3 * close
      ;(line.material as THREE.MeshBasicMaterial).opacity = Math.min(1, Math.max(0, (0.85 - k) * 2.5))
      line.visible = k < 0.85
      const i = Math.min(pts.length - 2, Math.floor(at * SUB))
      const p = pts[i].clone().lerp(pts[i + 1], at * SUB - i)
      const hop = Math.sin(Math.PI * (at % 1)) * span * 0.035
      piece.position.set(p.x, p.y, top + span * 0.008 + hop)
      blob.position.set(p.x, p.y, top + span * 0.0095)
      blob.scale.setScalar(1 - hop / (span * 0.07))
      paint(at)
      renderer.render(scene, cam)
      const placed: [number, number, number][] = []
      ;[4, 0, 1, 2, 3].forEach((n) => {
        const t = tags[n]
        const q = pts[STOP_AT[n] * SUB].clone().setZ(top).project(cam)
        const x = ((q.x + 1) / 2) * W
        const y = ((1 - q.y) / 2) * H
        const half = (route.stops[n].length * 12 + 20) / 2
        const hit = (cy: number) => placed.some(([px, py, ph]) => Math.abs(px - x) < ph + half && Math.abs(py - cy) < 21)
        const up = hit(y + 19) && !hit(y - 21)
        t.classList.toggle('map-tag-up', up)
        placed.push([x, up ? y - 21 : y + 19, half])
        t.style.transform = `translate(${x}px, ${y}px)`
        t.style.opacity = String(Math.max(0, (k - 0.75) * 4))
      })
      rivals.forEach((s, i) => {
        const q = s.position.clone().project(cam)
        // Every other name sits above its piece, so neighbours on one square stay readable.
        const head = i % 2 ? s.position.clone().addScaledVector(cam.up, s.scale.y).project(cam) : q
        whos[i].style.transform = `translate(${((q.x + 1) / 2) * W}px, ${((1 - head.y) / 2) * H - (i % 2 ? 24 : 0)}px)`
        whos[i].style.opacity = String(Math.max(0, (k - 0.75) * 4))
      })
      const mid = pts[pts.length >> 1].clone().setZ(top).project(cam)
      pin.style.transform = `translate(${((mid.x + 1) / 2) * W}px, ${((1 - mid.y) / 2) * H}px)`
      pin.style.opacity = String(Math.min(1, Math.max(0, (0.6 - k) * 4)))
      inset.style.opacity = String(Math.max(0, (k - 0.75) * 4))
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose()
      })
      tex.dispose()
      renderer.dispose()
    }
  }, [route.key, sig, onFail])

  return (
    <div className="map" ref={box} role="img" aria-label={`${route.name}の地図。いま${pos}マス目`}>
      <canvas />
      <span className="map-pin"><b>{route.name}</b></span>
      <svg className="map-inset" viewBox="-6 -9 13.4 15.4" aria-hidden="true">
        {(islands as number[][]).slice(0, 12).map((r, i) => (
          <polygon key={i} points={r.map((v, j) => (j % 2 ? -v : v)).join(' ')} />
        ))}
        <polyline points={ROADS[route.key].pts.map(([la, lo]) => { const [x, y] = project(la, lo); return `${x},${-y}` }).join(' ')} />
      </svg>
      {others.map((o, i) => (
        <span key={i} className="map-who"><b>{[...o.name].slice(0, 6).join('')}</b></span>
      ))}
      {route.stops.map((name, k) => (
        <span key={name + k} className="map-tag">
          <b>{name}</b>
        </span>
      ))}
    </div>
  )
}
