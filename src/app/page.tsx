import Link from 'next/link'
import { BookButton, placesLeft } from '@/components/BookButton'
import { DemoButtons } from '@/components/Demo'
import { Dots, Pot, Shelf } from '@/components/Shelf'
import { getDb } from '@/db'
import { current } from '@/lib/auth'
import { classesBetween, courseList, nextOpenClass } from '@/lib/queries'
import { DAYS_AHEAD, keepScheduleFilled } from '@/lib/schedule'
import { addDays, clock, dayIn, endClock, euro, hoursAndMinutes, isDay, longDay, shortDay, WEEKDAYS, weekdayOf } from '@/lib/time'

const glaze = (color: string) => ({ '--glaze': color }) as React.CSSProperties

export default async function Home({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { user, studio } = await current()
  await keepScheduleFilled(getDb(), studio)
  const today = dayIn(new Date(), studio.timeZone)
  const last = addDays(today, DAYS_AHEAD - 7)
  const asked = (await searchParams).from
  // The calendar moves in steps of seven days from today, so its first column is never in the past.
  let from = today
  if (isDay(asked)) while (from < last && addDays(from, 7) <= asked) from = addDays(from, 7)
  const me = user?.role === 'student' ? user.id : null
  const [hero, list, courses] = await Promise.all([nextOpenClass(studio.id, me), classesBetween(studio.id, from, addDays(from, 6), me), courseList(studio.id)])
  const tz = studio.timeZone

  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <h1>Spend an evening with your hands in clay</h1>
          <p className="lede">Small pottery classes for beginners and regulars. Pick a day, take a place, and leave the glazing and firing to us.</p>
          <a className="button" href="#week">See the calendar</a>
        </div>
        {hero && (
          <div className="hero-wall">
            <Shelf id={hero.id} capacity={hero.capacity} booked={hero.booked} glaze={hero.glaze} mine={hero.mine === 'booked'} />
            <div className="next">
              <div><p>Next open class</p><h2><Link href={`/class/${hero.id}`}>{hero.name}</Link></h2><p>{longDay(hero.day)} at {clock(hero.startsAt, tz)}, {placesLeft(hero).toLowerCase()}</p></div>
              {user?.role !== 'staff' && <BookButton card={hero} />}
            </div>
          </div>
        )}
      </section>

      <section className="week" id="week" aria-labelledby="week-title">
        <div className="head">
          <h2 id="week-title">{from === today ? 'The next seven days' : `${shortDay(from)} to ${shortDay(addDays(from, 6))}`}</h2>
          <nav className="pager" aria-label="Calendar">
            {from > today ? <Link href={`/?from=${addDays(from, -7)}#week`}>Earlier</Link> : <span>Earlier</span>}
            {from < last ? <Link href={`/?from=${addDays(from, 7)}#week`}>Later</Link> : <span>Later</span>}
          </nav>
        </div>
        <ol className="calendar">
          {Array.from({ length: 7 }, (_, n) => addDays(from, n)).map((day) => {
            const classes = list.filter((c) => c.day === day)
            return (
              <li key={day} data-empty={!classes.length} data-today={day === today}>
                <h3><span>{day === today ? 'Today' : WEEKDAYS[weekdayOf(day)]}</span><strong>{+day.slice(8)}</strong></h3>
                {!classes.length && <p className="none">No class</p>}
                {classes.map((c) => (
                  <article key={c.id} className="event" style={glaze(c.glaze)} data-off={!!c.cancelledAt || c.startsAt <= new Date()}>
                    <p className="time">{clock(c.startsAt, tz)} to {endClock(c.startsAt, c.minutes, tz)}</p>
                    <h4><Link href={`/class/${c.id}`}>{c.name}</Link></h4>
                    <p>{c.teacher}, {euro(c.priceCents)}</p>
                    <div className="left"><Dots id={c.id} capacity={c.capacity} booked={c.booked} glaze={c.glaze} mine={c.mine === 'booked'} /><p>{placesLeft(c)}</p></div>
                    {user?.role === 'staff' ? <Link className="button quiet" href={`/office/class/${c.id}`}>Open list</Link> : <BookButton card={c} />}
                  </article>
                ))}
              </li>
            )
          })}
        </ol>
      </section>

      <section className="courses" aria-labelledby="courses-title">
        <h2 id="courses-title">What you can learn</h2>
        <ul>
          {courses.map((c, n) => (
            <li key={c.id} style={glaze(c.glaze)}><div className="niche"><Pot shape={[1, 0, 2, 3][n % 4]} glaze={c.glaze} /></div><h3>{c.name}</h3><p>{c.summary}</p><p className="meta">{hoursAndMinutes(c.minutes)}, {euro(c.priceCents)}</p></li>
          ))}
        </ul>
      </section>

      {!studio.isDemo && (
        <section className="demo" id="demo" aria-labelledby="demo-title">
          <h2 id="demo-title">Look at it from both sides</h2>
          <p>Open a private copy of the studio with made-up students. Book, cancel, take attendance or call off a class. No sign-up.</p>
          <DemoButtons />
        </section>
      )}
    </>
  )
}
