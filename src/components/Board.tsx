import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { GOAL, STOP_AT, type Route } from '../lib/game'
import type { Other, Pad } from './MapBoard'

const MapBoard = lazy(() => import('./MapBoard'))

const COLS = 7
const ROWS = 6
const W = 50
const H = 36
const GOAL_H = 44
const TOP = GOAL_H + 6

/** Centre of a square. Squares 0–41 wind up from the bottom left; the last one (上がり) lies across the top. */
function at(n: number) {
  if (n >= GOAL) return { x: (COLS * W) / 2, y: GOAL_H / 2 }
  const row = Math.floor(n / COLS)
  const col = n % COLS
  const x = (row % 2 === 0 ? col : COLS - 1 - col) * W + W / 2
  return { x, y: TOP + (ROWS - 1 - row) * H + H / 2 }
}

/** The day's map, filling its parent: the road on a model of Japan, or the paper grid where WebGL is missing. */
export function Board({ route, pos, zoom, pad, piece, others }: { route: Route; pos: number; zoom: boolean; pad: Pad; piece?: string; others?: Other[] }) {
  const [mode, setMode] = useState<'wait' | 'map' | 'grid'>('wait')
  useEffect(() => setMode('map'), [])
  const fail = useCallback(() => setMode('grid'), [])
  if (mode === 'grid') return <div className="map-flat"><GridBoard route={route} pos={pos} /></div>
  if (mode === 'wait') return null
  return (
    <Suspense fallback={null}>
      <MapBoard route={route} pos={pos} zoom={zoom} pad={pad} piece={piece} others={others} onFail={fail} />
    </Suspense>
  )
}

/** The paper sugoroku grid, with the piece on square `pos`. */
function GridBoard({ route, pos }: { route: Route; pos: number }) {
  const p = at(Math.min(pos, GOAL))
  const width = COLS * W
  const height = TOP + ROWS * H
  const last = at(GOAL - 1)
  return (
    <div className="board-box">
    <div className="board-plate"><span>{route.name} すごろく</span></div>
    <svg className="board" viewBox={`-2 -2 ${width + 4} ${height + 4}`} role="img" aria-label={`${route.name}のすごろく。いま${pos}マス目`}>
      {/* The turns between rows. */}
      {Array.from({ length: ROWS - 1 }, (_, r) => {
        const a = at(r * COLS + COLS - 1)
        return <rect key={r} className="turn" x={a.x - 5} y={a.y - H / 2 - 3} width="10" height="6" />
      })}
      <rect className="turn" x={last.x - 5} y={last.y - H / 2 - 8} width="10" height="10" />

      <g className={pos >= GOAL ? 'cell cell-goal cell-on' : 'cell cell-goal'}>
        <rect className="cell-edge" x="1" y="4" width={width - 2} height={GOAL_H - 4} rx="9" />
        <rect className="cell-face" x="1" y="1" width={width - 2} height={GOAL_H - 4} rx="9" />
        <image href="/stickers/torii.webp" x={width - 46} y="-6" width="38" height="38" />
        <text x={width / 2 - 34} y={GOAL_H / 2 + 5} className="goal-word">上がり</text>
        <text x={width / 2 + 40} y={GOAL_H / 2 + 3} className="stop-name">{route.stops[4]}</text>
      </g>

      {Array.from({ length: GOAL }, (_, n) => {
        const c = at(n)
        const stop = STOP_AT.indexOf(n as (typeof STOP_AT)[number])
        const cls = `cell${stop >= 0 ? ' cell-stop' : ''}${n <= pos ? ' cell-on' : ''}`
        const name = stop >= 0 ? route.stops[stop] : ''
        return (
          <g key={n} className={cls}>
            <rect className="cell-edge" x={c.x - W / 2 + 2} y={c.y - H / 2 + 4} width={W - 4} height={H - 5} rx="6" />
            <rect className="cell-face" x={c.x - W / 2 + 2} y={c.y - H / 2 + 1.5} width={W - 4} height={H - 5} rx="6" />
            {stop >= 0 ? (
              <>
                <text x={c.x} y={c.y - 4} className="stop-tag">{n === 0 ? 'ふりだし' : `${n}`}</text>
                <text x={c.x} y={c.y + 8} className="stop-name" textLength={name.length > 3 ? W - 9 : undefined} lengthAdjust="spacingAndGlyphs">{name}</text>
              </>
            ) : (
              <text x={c.x} y={c.y + 3} className="cell-no">{n}</text>
            )}
          </g>
        )
      })}

      {/* The piece: a daruma. */}
      <g className="piece" style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
        <g className="piece-hop" key={pos}>
          <ellipse cx="0" cy="12" rx="10" ry="3" className="piece-shadow" />
          <image href="/stickers/daruma.webp" x="-16" y="-21" width="32" height="32" />
        </g>
      </g>
    </svg>
    </div>
  )
}
