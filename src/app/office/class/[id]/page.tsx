import Link from 'next/link'
import { notFound } from 'next/navigation'
import { addWalkIn, cancelClass, markAttendance, removeStudent, setPlaces } from '@/app/actions'
import { ActionForm, Submit } from '@/components/ActionForm'
import { Shelf } from '@/components/Shelf'
import { requireStaff } from '@/lib/auth'
import { classById, roster } from '@/lib/queries'
import { clock, longDay } from '@/lib/time'

export default async function ClassList({ params }: { params: Promise<{ id: string }> }) {
  const { studio } = await requireStaff()
  const { id } = await params
  const c = /^\d{1,9}$/.test(id) ? await classById(studio.id, +id, null) : undefined
  if (!c) notFound()
  const people = await roster(c.id)
  const booked = people.filter((p) => p.status === 'booked')
  const waiting = people.filter((p) => p.status === 'waiting')
  const started = c.startsAt <= new Date()
  const canMark = c.startsAt.getTime() - Date.now() < 3_600_000
  const open = !c.cancelledAt

  return (
    <>
      <p><Link href={`/office?day=${c.day}`}>Back to {longDay(c.day)}</Link></p>
      <h1>{c.name}</h1>
      <p className="lede">{longDay(c.day)} at {clock(c.startsAt, studio.timeZone)}, {c.teacher}. <strong>{open ? `${c.booked} of ${c.capacity} places taken` : 'Cancelled'}</strong></p>
      <Shelf id={c.id} capacity={c.capacity} booked={c.booked} glaze={c.glaze} />
      <div className="list-and-tools">
        <section aria-labelledby="booked">
          <h2 id="booked">On the list</h2>
          {!booked.length && <p className="empty">{open ? 'No one is booked yet.' : 'The class was cancelled and everyone was told.'}</p>}
          <ul className="people">
            {booked.map((p) => (
              <li key={p.id}>
                <div><strong>{p.name}</strong><span>{p.email ?? 'No account'}</span></div>
                {canMark ? (
                  <ActionForm action={markAttendance} fields={{ bookingId: p.id }} className="marks">
                    {(['came', 'missed'] as const).map((a) => <Submit key={a} name="attendance" value={p.attendance === a ? '' : a} className="mark" aria-pressed={p.attendance === a}>{a === 'came' ? 'Came' : 'Missed'}<span className="sr">, {p.name}</span></Submit>)}
                  </ActionForm>
                ) : <ActionForm action={removeStudent} fields={{ classId: c.id, userId: p.userId }}><Submit className="link">Take off<span className="sr"> {p.name}</span></Submit></ActionForm>}
              </li>
            ))}
          </ul>
          {waiting.length > 0 && <><h2>Waiting</h2><ol className="people">{waiting.map((p, n) => <li key={p.id}><div><strong>{n + 1}. {p.name}</strong></div><ActionForm action={removeStudent} fields={{ classId: c.id, userId: p.userId }}><Submit className="link">Take off<span className="sr"> {p.name}</span></Submit></ActionForm></li>)}</ol></>}
          {!canMark && open && <p className="hint">You can mark who came from one hour before the class.</p>}
        </section>
        {open && (
          <section className="tools" aria-label="Change this class">
            <ActionForm action={addWalkIn} fields={{ classId: c.id }} className="stacked"><label>Add someone by name<input name="name" required maxLength={80} autoComplete="off" /></label><Submit>Add to list</Submit></ActionForm>
            {!started && <ActionForm action={setPlaces} fields={{ classId: c.id }} className="stacked"><label>Places in this class<input name="capacity" type="number" min={1} max={20} required defaultValue={c.capacity} key={c.capacity} /></label><Submit>Save places</Submit></ActionForm>}
            {!started && <details><summary>Cancel this class</summary><p>{people.length ? `${people.length} people lose their place and get a message.` : 'No one is booked, so no one gets a message.'} You cannot undo this.</p><ActionForm action={cancelClass} fields={{ classId: c.id }}><Submit className="button danger">Yes, cancel the class</Submit></ActionForm></details>}
          </section>
        )}
      </div>
    </>
  )
}
