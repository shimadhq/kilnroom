import Link from 'next/link'
import { bookClass } from '@/app/actions'
import type { Card } from '@/lib/queries'
import { ActionForm, Submit } from './ActionForm'

export const placesLeft = (c: Card) => (c.booked >= c.capacity ? (c.waiting ? `Full, ${c.waiting} waiting` : 'Full') : c.capacity - c.booked === 1 ? '1 place left' : `${c.capacity - c.booked} places left`)

export function BookButton({ card: c, linkWhenMine = true }: { card: Card; linkWhenMine?: boolean }) {
  if (c.cancelledAt) return <p className="state">Cancelled</p>
  if (c.mine) {
    const text = c.mine === 'booked' ? 'You are booked' : `You are number ${c.position} on the waiting list`
    return <p className="state yes">{linkWhenMine ? <Link href="/my">{text}</Link> : text}</p>
  }
  if (c.startsAt <= new Date()) return <p className="state">Started</p>
  const full = c.booked >= c.capacity
  return (
    <ActionForm action={bookClass} fields={{ classId: c.id }}>
      <Submit className={full ? 'button quiet' : 'button'}>{full ? 'Join waiting list' : 'Book a place'}<span className="sr"> in {c.name}</span></Submit>
    </ActionForm>
  )
}
