/** Turned pots: a side profile and the size of the opening on top. */
const POTS = [
  { path: 'M38 14C40 34 14 46 14 76C14 98 28 112 50 112C72 112 86 98 86 76C86 46 60 34 62 14Z', rim: [14, 12, 3.4] },
  { path: 'M8 62C10 92 32 102 37 112H63C68 102 90 92 92 62Z', rim: [62, 42, 8.5] },
  { path: 'M22 44C22 80 25 112 36 112H64C75 112 78 80 78 44Z', rim: [44, 28, 6.4] },
  { path: 'M43 8C44 40 24 48 22 72C20 97 31 112 50 112C69 112 80 97 78 72C76 48 56 40 57 8Z', rim: [8, 7, 2.3] },
  { path: 'M28 36C12 46 10 62 12 78C14 100 28 112 50 112C72 112 86 100 88 78C90 62 88 46 72 36Z', rim: [36, 22, 5.4] },
] as const

/** Shared light and shadow for every pot. Drawn once in the layout. */
export function PotLight() {
  return (
    <svg width="0" height="0" className="sr" aria-hidden="true">
      <defs>
        <linearGradient id="pot-light" x1="0" x2="1">
          <stop offset="0" stopColor="#1b2430" stopOpacity=".2" /><stop offset=".26" stopColor="#fff" stopOpacity=".5" /><stop offset=".46" stopColor="#fff" stopOpacity=".06" /><stop offset="1" stopColor="#1b2430" stopOpacity=".42" />
        </linearGradient>
        <linearGradient id="pot-inside" x1="0" x2="1"><stop offset="0" stopColor="#1b2430" stopOpacity=".62" /><stop offset="1" stopColor="#1b2430" stopOpacity=".28" /></linearGradient>
        <radialGradient id="pot-shadow"><stop offset="0" stopColor="#1b2430" stopOpacity=".38" /><stop offset="1" stopColor="#1b2430" stopOpacity="0" /></radialGradient>
      </defs>
    </svg>
  )
}

/** A glazed pot is a taken place. A pale, unglazed one is free. */
export function Pot({ shape, glaze }: { shape: number; glaze?: string }) {
  const { path, rim: [y, rx, ry] } = POTS[shape % POTS.length]
  return (
    <svg className={glaze ? 'pot' : 'pot free'} viewBox="0 0 100 120" aria-hidden="true">
      <ellipse cx="54" cy="112" rx="42" ry="6" fill="url(#pot-shadow)" />
      <path d={path} fill={glaze ?? '#fff'} /><path d={path} fill="url(#pot-light)" />
      <ellipse cx="50" cy={y} rx={rx} ry={ry} fill={glaze ?? '#fff'} /><ellipse cx="50" cy={y} rx={rx - 1.6} ry={Math.max(1, ry - 1)} fill="url(#pot-inside)" />
    </svg>
  )
}

interface ShelfProps { id: number; capacity: number; booked: number; glaze: string; mine?: boolean }
const label = ({ booked, capacity, mine }: ShelfProps) => `${booked} of ${capacity} places taken${mine ? ', one of them yours' : ''}`

/** One class as a gallery wall with a pot for every place. */
export function Shelf(props: ShelfProps) {
  const { id, booked, glaze, mine } = props
  const total = Math.max(props.capacity, booked)
  const perRow = total <= 5 ? total : Math.ceil(total / Math.ceil(total / 5))
  const pots = Array.from({ length: total }, (_, n) => n)
  return (
    <div className="wall" role="img" aria-label={label(props)}>
      {Array.from({ length: Math.ceil(total / perRow) }, (_, r) => (
        <div className="ledge" key={r}>
          {pots.slice(r * perRow, (r + 1) * perRow).map((n) => {
            const yours = mine && n === booked - 1
            return <span key={n} className={yours ? 'yours' : undefined}><Pot shape={(id * 3 + n * 2 + r) % 5} glaze={n < booked ? (yours ? '#39424f' : glaze) : undefined} /></span>
          })}
          {Array.from({ length: perRow - pots.slice(r * perRow, (r + 1) * perRow).length }, (_, n) => <span key={`gap${n}`} />)}
        </div>
      ))}
    </div>
  )
}

/** The same count as small dots, for lists and the calendar. */
export function Dots(props: ShelfProps) {
  return <span className="dots" role="img" aria-label={label(props)}>{Array.from({ length: Math.max(props.capacity, props.booked) }, (_, n) => <i key={n} data-on={n < props.booked} data-mine={props.mine && n === props.booked - 1} />)}</span>
}
