import Link from 'next/link'
import { placesLeft } from '@/components/BookButton'
import { Dots } from '@/components/Shelf'
import { getDb } from '@/db'
import { requireStaff } from '@/lib/auth'
import { classesBetween, nextClassDay } from '@/lib/queries'
import { keepScheduleFilled } from '@/lib/schedule'
import { addDays, clock, dayIn, isDay, longDay, startOfWeek, WEEKDAYS, weekdayOf } from '@/lib/time'

export default async function Days({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { studio } = await requireStaff()
  await keepScheduleFilled(getDb(), studio)
  const today = dayIn(new Date(), studio.timeZone)
  const asked = (await searchParams).day
  const day = isDay(asked) ? asked : (await nextClassDay(studio.id, today)) ?? today
  const monday = startOfWeek(day)
  const week = await classesBetween(studio.id, monday, addDays(monday, 6), null)
  const running = week.filter((c) => !c.cancelledAt)
  const sum = (key: 'booked' | 'capacity' | 'waiting') => running.reduce((n, c) => n + c[key], 0)
  const list = week.filter((c) => c.day === day)
  return (
    <>
      <h1>{sum('booked')} of {sum('capacity')} places taken {monday === startOfWeek(today) ? 'this week' : 'that week'}</h1>
      <p className="lede">{running.length} classes{sum('waiting') > 0 && `, ${sum('waiting')} on waiting lists`}</p>
      <div className="meter" aria-hidden="true"><i style={{ width: `${sum('capacity') ? (sum('booked') / sum('capacity')) * 100 : 0}%` }} /></div>
      <nav className="days" aria-label="Days">
        <Link href={`/office?day=${addDays(day, -7)}`}>Week before</Link>
        {WEEKDAYS.map((name, n) => {
          const d = addDays(monday, n)
          const count = week.filter((c) => c.day === d).length
          return <Link key={d} href={`/office?day=${d}`} aria-current={d === day ? 'date' : undefined} data-today={d === today}><strong>{name.slice(0, 3)} {+d.slice(8)}</strong><span>{count === 0 ? 'none' : count === 1 ? '1 class' : `${count} classes`}</span></Link>
        })}
        <Link href={`/office?day=${addDays(day, 7)}`}>Week after</Link>
      </nav>
      <h2>{day === today ? 'Today' : longDay(day)}</h2>
      {!list.length && <p className="empty">No classes on {WEEKDAYS[weekdayOf(day)]}. <Link href="/office/timetable">Add a weekly class</Link></p>}
      <ul className="desk">
        {list.map((c) => (
          <li key={c.id} data-off={!!c.cancelledAt} style={{ '--glaze': c.glaze } as React.CSSProperties}>
            <Link href={`/office/class/${c.id}`}>
              <span className="time">{clock(c.startsAt, studio.timeZone)}</span><span><strong>{c.name}</strong>{c.teacher}</span>
              <Dots id={c.id} capacity={c.capacity} booked={c.booked} glaze={c.glaze} /><span>{c.cancelledAt ? 'Cancelled' : placesLeft(c)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
