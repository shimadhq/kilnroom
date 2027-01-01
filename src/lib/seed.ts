import { and, eq, lt } from 'drizzle-orm'
import type { Db } from '@/db/connect'
import { bookings, classes, courses, slots, studios, users, type Studio } from '@/db/schema'
import { DAYS_AHEAD, writeClasses } from './schedule'
import { addDays, dayIn } from './time'

/** Everything here is invented: the studio, the teachers and the students. */
const COURSES = [
  { name: 'First time at the wheel', summary: 'Throw your first two bowls with a teacher beside you.', details: 'You learn to centre the clay, open it and pull up the walls. Choose your best two pieces and we glaze and fire them for you. They are ready to collect three weeks later.', minutes: 120, priceCents: 4500, glaze: '#cf9a8c' },
  { name: 'Wheel practice', summary: 'Open wheel time for people who can centre on their own.', details: 'Bring your own plan. A teacher walks around and helps when you ask. Clay and tools are included and firing is charged by the shelf.', minutes: 150, priceCents: 2800, glaze: '#6f93b5' },
  { name: 'Hand-built mugs', summary: 'Make two mugs from slabs, handles and all.', details: 'No wheel today. You roll slabs, cut a template, join the seams and pull a handle that feels right in your hand. Good for beginners and for children from ten with an adult.', minutes: 120, priceCents: 3900, glaze: '#8db5a5' },
  { name: 'Glaze lab', summary: 'Mix, layer and test glazes on tiles and your own pots.', details: 'We mix three glazes from raw materials, look at what each one does in the kiln, and dip test tiles to take home. Bring up to three bisque-fired pots.', minutes: 180, priceCents: 5200, glaze: '#cbb583' },
]
// course, weekday (Monday is 0), time, teacher, places, how full it usually is
const WEEK: [number, number, string, string, number, number][] = [
  [1, 0, '18:00', 'Ines Moreau', 8, 0.6], [0, 1, '18:30', 'Tomas Lind', 8, 1], [2, 2, '10:00', 'Priya Anand', 10, 0.5],
  [1, 2, '18:00', 'Ines Moreau', 8, 0.75], [0, 3, '18:30', 'Tomas Lind', 8, 0.85], [3, 4, '17:00', 'Priya Anand', 6, 1],
  [0, 5, '10:00', 'Ines Moreau', 8, 1], [2, 5, '14:00', 'Priya Anand', 10, 0.8], [1, 6, '11:00', 'Tomas Lind', 8, 0.4],
]
const PEOPLE = ['Aino Berg', 'Mateo Cruz', 'Lotte Visser', 'Sam Okafor', 'Hana Sato', 'Jonas Weber', 'Clara Rossi', 'Noor Haddad', 'Emil Novak', 'Freya Olsen', 'Luca Marin', 'Zadie Clarke', 'Pavel Horak', 'Mina Park', 'Oscar Dahl', 'Ruth Adeyemi', 'Theo Laurent', 'Greta Holm', 'Ivan Petrov', 'Salma Idris', 'Beatriz Lopes', 'Kai Jensen', 'Nora Quinn', 'Felix Braun']

/** Small repeatable random generator, so every demo starts the same. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface NewStudio { isDemo: boolean; now?: Date }

/** Creates a studio with four courses, a weekly timetable, two past weeks and some bookings. */
export function createStudio(db: Db, { isDemo, now = new Date() }: NewStudio): Promise<{ studio: Studio; staffId: number; studentId: number }> {
  return db.transaction(async (tx) => {
    const timeZone = 'Europe/Amsterdam'
    const today = dayIn(now, timeZone)
    const until = addDays(today, DAYS_AHEAD)
    const [studio] = await tx.insert(studios).values({ isDemo, timeZone, scheduledUntil: until }).returning()
    const studioId = studio.id
    const made = await tx.insert(courses).values(COURSES.map((c) => ({ ...c, studioId }))).returning({ id: courses.id })
    const week = await tx.insert(slots).values(WEEK.map(([c, weekday, time, teacher, capacity]) => ({ studioId, courseId: made[c].id, weekday, time, teacher, capacity }))).returning()
    const [staff, student, ...people] = await tx.insert(users).values([
      { studioId, name: 'Robin at the desk', role: 'staff' as const }, { studioId, name: 'Alex Demo' }, ...PEOPLE.map((name) => ({ studioId, name })),
    ]).returning({ id: users.id })

    await writeClasses(tx, week, timeZone, addDays(today, -14), until)
    const calendar = await tx.select().from(classes).where(eq(classes.studioId, studioId)).orderBy(classes.startsAt)
    const rand = random(7)
    const rows: (typeof bookings.$inferInsert)[] = []
    let upcoming = 0
    for (const c of calendar) {
      const past = c.startsAt <= now
      const daysAway = (c.startsAt.getTime() - now.getTime()) / 86_400_000
      const usual = WEEK[week.findIndex((s) => s.id === c.slotId)][5]
      const fill = past ? Math.max(0.6, usual) : usual * Math.max(0.15, 1 - daysAway / 24)
      const wanted = daysAway < 9 && usual === 1 ? c.capacity + (past ? 0 : 1 + Math.floor(rand() * 2)) : Math.round(c.capacity * Math.min(1, fill))
      const guests = people.map((p) => ({ p, r: rand() })).sort((a, b) => a.r - b.r).slice(0, wanted).map((x) => x.p.id)
      if (isDemo && past && usual > 0.7 && rows.filter((r) => r.userId === student.id).length < 3) guests[0] = student.id
      if (isDemo && !past && daysAway > 1) {
        // The demo student starts with one place, one spot on a waiting list and one more class later on.
        if (upcoming === 0 && wanted <= c.capacity) { guests[0] = student.id; upcoming++ }
        else if (upcoming === 1 && wanted > c.capacity) { guests.push(student.id); upcoming++ }
        else if (upcoming === 2 && daysAway > 8 && wanted < c.capacity) { guests.push(student.id); upcoming++ }
      }
      guests.forEach((userId, n) => rows.push({ classId: c.id, userId, status: n < c.capacity ? 'booked' : 'waiting', attendance: past && n < c.capacity ? (rand() < 0.9 ? 'came' : 'missed') : null }))
    }
    await tx.insert(bookings).values(rows)
    return { studio, staffId: staff.id, studentId: student.id }
  })
}

const DEMO_HOURS = 24

/** Old demo studios are removed whenever a new one is made. */
export async function createDemo(db: Db, now = new Date()) {
  await db.delete(studios).where(and(eq(studios.isDemo, true), lt(studios.createdAt, new Date(now.getTime() - DEMO_HOURS * 3_600_000))))
  if ((await db.$count(studios, eq(studios.isDemo, true))) >= 300) return null
  return createStudio(db, { isDemo: true, now })
}
