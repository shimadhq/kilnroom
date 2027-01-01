import type { Metadata } from 'next'
import Link from 'next/link'
import { cancelBooking } from '@/app/actions'
import { ActionForm, Submit } from '@/components/ActionForm'
import { Pot } from '@/components/Shelf'
import { requireUser } from '@/lib/auth'
import { myClasses, myNotices } from '@/lib/queries'
import { clock, longDay } from '@/lib/time'

export const metadata: Metadata = { title: 'My classes' }

export default async function MyClasses() {
  const { user, studio } = await requireUser('/my')
  const [list, notices] = await Promise.all([myClasses(studio.id, user.id), myNotices(user.id)])
  const now = new Date()
  const coming = list.filter((c) => c.startsAt > now)
  const past = list.filter((c) => c.startsAt <= now && c.mine === 'booked').reverse()
  const next = coming.find((c) => c.mine === 'booked')
  return (
    <div className="my">
      <h1>{next ? `See you ${longDay(next.day)}, ${user.name.split(' ')[0]}` : `Nothing booked yet, ${user.name.split(' ')[0]}`}</h1>
      {notices.length > 0 && <section className="notices" aria-label="Messages from the studio"><ul>{notices.map((n) => <li key={n.id}>{n.text}</li>)}</ul></section>}
      <section>
        <h2>Coming up</h2>
        {!coming.length && <p className="empty">Your booked classes will be listed here. <Link href="/#week">Choose a class</Link></p>}
        <ul className="mine">
          {coming.map((c) => (
            <li key={c.id} style={{ '--glaze': c.mine === 'booked' ? c.glaze : '#fff' } as React.CSSProperties}>
              <Pot shape={c.id % 5} glaze={c.mine === 'booked' ? c.glaze : undefined} />
              <div><h3><Link href={`/class/${c.id}`}>{c.name}</Link></h3><p>{longDay(c.day)} at {clock(c.startsAt, studio.timeZone)}, with {c.teacher}</p>{c.mine === 'waiting' && <p className="state">Waiting list, number {c.position}. You move up by yourself when someone cancels.</p>}</div>
              <ActionForm action={cancelBooking} fields={{ classId: c.id }}><Submit className="button quiet">{c.mine === 'booked' ? 'Cancel' : 'Leave list'}<span className="sr"> {c.name}, {longDay(c.day)}</span></Submit></ActionForm>
            </li>
          ))}
        </ul>
      </section>
      {past.length > 0 && (
        <section><h2>Your shelf so far</h2><ul className="made">{past.map((c) => <li key={c.id} data-missed={c.attendance === 'missed'}><Pot shape={c.id % 5} glaze={c.attendance === 'missed' ? undefined : c.glaze} /><span>{c.name}<br />{longDay(c.day)}{c.attendance === 'missed' && ', missed'}</span></li>)}</ul></section>
      )}
    </div>
  )
}
