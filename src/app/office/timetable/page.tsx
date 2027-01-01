import { addWeekly, stopWeekly } from '@/app/actions'
import { ActionForm, Submit } from '@/components/ActionForm'
import { Pot } from '@/components/Shelf'
import { requireStaff } from '@/lib/auth'
import { courseList, timetable } from '@/lib/queries'
import { hoursAndMinutes, WEEKDAYS } from '@/lib/time'

export default async function Timetable() {
  const { studio } = await requireStaff()
  const [slots, courses] = await Promise.all([timetable(studio.id), courseList(studio.id)])
  return (
    <>
      <h1>{slots.length} classes repeat every week</h1>
      <p className="lede">Students can book them four weeks ahead. The calendar fills itself.</p>
      <div className="list-and-tools">
        <ul className="people">
          {slots.map((s) => (
            <li key={s.id}>
              <Pot shape={s.id % 5} glaze={s.glaze} />
              <div><strong>{WEEKDAYS[s.weekday]} {s.time}, {s.name}</strong><span>{s.teacher}, {hoursAndMinutes(s.minutes)}, {s.capacity} places</span></div>
              <details><summary>Stop</summary><p>Days without bookings disappear. Booked days still run.</p><ActionForm action={stopWeekly} fields={{ slotId: s.id }}><Submit className="button danger">Stop this class</Submit></ActionForm></details>
            </li>
          ))}
        </ul>
        <section className="tools">
          <h2>Add a weekly class</h2>
          <ActionForm action={addWeekly} className="stacked">
            <label>Course<select name="courseId">{courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label>Day<select name="weekday">{WEEKDAYS.map((d, n) => <option key={d} value={n}>{d}</option>)}</select></label>
            <label>Starts at<input name="time" type="time" required defaultValue="18:30" /></label>
            <label>Teacher<input name="teacher" required maxLength={80} /></label>
            <label>Places<input name="capacity" type="number" min={1} max={20} defaultValue={8} required /></label>
            <Submit>Add weekly class</Submit>
          </ActionForm>
        </section>
      </div>
    </>
  )
}
