import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { cancelBooking } from '@/app/actions'
import { ActionForm, Submit } from '@/components/ActionForm'
import { BookButton, placesLeft } from '@/components/BookButton'
import { Shelf } from '@/components/Shelf'
import { current } from '@/lib/auth'
import { CANCEL_HOURS } from '@/lib/bookings'
import { classById } from '@/lib/queries'
import { clock, endClock, euro, longDay } from '@/lib/time'

type Props = { params: Promise<{ id: string }> }
const load = cache(async (id: string) => {
  const { user, studio } = await current()
  const card = /^\d{1,9}$/.test(id) ? await classById(studio.id, +id, user?.id ?? null) : undefined
  if (!card) notFound()
  return { card, user, studio }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { card } = await load((await params).id)
  return { title: `${card.name}, ${longDay(card.day)}` }
}

export default async function ClassPage({ params }: Props) {
  const { card: c, user, studio } = await load((await params).id)
  const time = `${clock(c.startsAt, studio.timeZone)} to ${endClock(c.startsAt, c.minutes, studio.timeZone)}`
  return (
    <article className="single">
      <div className="single-top">
        <p><Link href={`/?from=${c.day}#week`}>Back to the calendar</Link></p>
        <h1>{c.name}</h1>
        <p className="lede">{longDay(c.day)}, {time}. <strong>{c.cancelledAt ? 'Cancelled by the studio.' : `${placesLeft(c)}.`}</strong></p>
        <Shelf id={c.id} capacity={c.capacity} booked={c.booked} glaze={c.glaze} mine={c.mine === 'booked'} />
      </div>
      <div className="single-body">
        <div><p className="big">{c.summary}</p><p>{c.details}</p></div>
        <div>
          <dl><div><dt>Teacher</dt><dd>{c.teacher}</dd></div><div><dt>Price, paid at the studio</dt><dd>{euro(c.priceCents)}</dd></div><div><dt>Changed your mind?</dt><dd>Cancel online until {CANCEL_HOURS} hours before</dd></div></dl>
          {user?.role === 'staff' ? <Link className="button" href={`/office/class/${c.id}`}>Open list</Link> : <BookButton card={c} linkWhenMine={false} />}
          {c.mine && user?.role === 'student' && c.startsAt > new Date() && <ActionForm action={cancelBooking} fields={{ classId: c.id }}><Submit className="button quiet">{c.mine === 'booked' ? 'Cancel my place' : 'Leave the waiting list'}</Submit></ActionForm>}
        </div>
      </div>
    </article>
  )
}
