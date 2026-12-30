const PIPS: Record<number, [number, number][]> = {
  1: [[12, 12]],
  2: [[7, 7], [17, 17]],
  3: [[7, 7], [12, 12], [17, 17]],
  4: [[7, 7], [17, 7], [7, 17], [17, 17]],
  5: [[7, 7], [17, 7], [12, 12], [7, 17], [17, 17]],
  6: [[7, 6], [17, 6], [7, 12], [17, 12], [7, 18], [17, 18]],
}

/** A die face. 0 is a rest (一回休み), null a question not reached yet. The one is red, as on Japanese dice. */
export function Dice({ n, size = 28 }: { n: number | null; size?: number }) {
  const label = n === null ? 'まだ' : n === 0 ? '一回休み' : `${n}の目`
  return (
    <svg className={`dice${n === null ? ' dice-empty' : n === 0 ? ' dice-rest' : ''}`} width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={label}>
      <rect x="1.5" y="1.5" width="21" height="21" rx="5" />
      {n === 0 && <path d="M8 12h8" className="dice-bar" />}
      {n ? PIPS[n].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={n === 1 ? 3.4 : 2.1} className={n === 1 ? 'pip pip-one' : 'pip'} />) : null}
    </svg>
  )
}
