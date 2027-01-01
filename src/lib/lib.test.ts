import { and, asc, eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { connect } from '@/db/connect'
import { bookings, classes, courses, notices, slots, studios, users, type Studio } from '@/db/schema'
import { setup } from '@/db/setup'
import { addWalkIn, book, cancel, cancelClass, markAttendance, setCapacity } from './bookings'
import { checkPassword, hashPassword } from './password'
import { addSlot, keepScheduleFilled, stopSlot } from './schedule'
import { createDemo, createStudio } from './seed'
import { atStudio, dayIn, isDay, startOfWeek } from './time'

const url = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/kilnroom_test'
if (!new URL(url).pathname.endsWith('_test')) throw new Error('Tests delete data, so the database name must end in _test')
const { db, pool } = connect(url, 20)

const soon = (hours: number) => new Date(Date.now() + hours * 3_600_000)
let studio: Studio
let people: number[]

async function makeClass(capacity: number, startsAt = soon(72)) {
  const [course] = await db.select().from(courses).where(eq(courses.studioId, studio.id)).limit(1)
  const [row] = await db.insert(classes).values({ studioId: studio.id, courseId: course.id, day: dayIn(startsAt, studio.timeZone), startsAt, teacher: 'Test', capacity }).returning()
  return { studioId: studio.id, classId: row.id }
}
const list = (classId: number, status: 'booked' | 'waiting') => db.select().from(bookings).where(and(eq(bookings.classId, classId), eq(bookings.status, status))).orderBy(asc(bookings.id))

beforeAll(async () => { await setup(db); await setup(db) })
beforeEach(async () => {
  await db.delete(studios).where(eq(studios.isDemo, true))
  studio = (await createStudio(db, { isDemo: true })).studio
  people = (await db.insert(users).values(Array.from({ length: 30 }, (_, n) => ({ studioId: studio.id, name: `Person ${n}` }))).returning()).map((u) => u.id)
})
afterAll(() => pool.end())

describe('booking', () => {
  it('never oversells when 30 people press the button at once', async () => {
    const t = await makeClass(8)
    const results = await Promise.all(people.map((userId) => book(db, { ...t, userId })))
    expect(results.every((r) => r.ok)).toBe(true)
    expect(await list(t.classId, 'booked')).toHaveLength(8)
    expect(await list(t.classId, 'waiting')).toHaveLength(22)
  })
  it('books one person once, even on a double click', async () => {
    const t = await makeClass(8)
    const results = await Promise.all([1, 2, 3, 4].map(() => book(db, { ...t, userId: people[0] })))
    expect(results.filter((r) => r.ok)).toHaveLength(1)
  })
  it('gives a freed place to whoever waited longest and tells them', async () => {
    const t = await makeClass(2)
    for (const userId of people.slice(0, 5)) await book(db, { ...t, userId })
    await cancel(db, { ...t, userId: people[0] })
    expect((await list(t.classId, 'booked')).map((b) => b.userId)).toEqual([people[1], people[2]])
    expect(await db.select().from(notices).where(eq(notices.userId, people[2]))).toHaveLength(1)
  })
  it('stays full and fair while people cancel and book at the same time', async () => {
    const t = await makeClass(5)
    for (const userId of people.slice(0, 12)) await book(db, { ...t, userId })
    await Promise.all([...people.slice(0, 4).map((userId) => cancel(db, { ...t, userId })), ...people.slice(12, 20).map((userId) => book(db, { ...t, userId }))])
    expect((await list(t.classId, 'booked')).map((b) => b.userId)).toEqual(people.slice(4, 9))
  })
  it('refuses late cancellations by students but not by staff', async () => {
    const t = await makeClass(3, soon(5))
    await book(db, { ...t, userId: people[0] })
    expect(await cancel(db, { ...t, userId: people[0] })).toEqual({ ok: false, problem: 'too_late' })
    expect(await cancel(db, { ...t, userId: people[0], byStaff: true })).toEqual({ ok: true })
  })
  it('refuses classes that have started or were cancelled', async () => {
    expect(await book(db, { ...(await makeClass(3, soon(-1))), userId: people[0] })).toEqual({ ok: false, problem: 'started' })
    const t = await makeClass(3)
    await book(db, { ...t, userId: people[0] })
    await cancelClass(db, t)
    expect(await list(t.classId, 'booked')).toHaveLength(0)
    expect(await db.select().from(notices).where(eq(notices.userId, people[0]))).toHaveLength(1)
    expect(await book(db, { ...t, userId: people[1] })).toEqual({ ok: false, problem: 'class_cancelled' })
  })
  it('lets the waiting list in when places are added and keeps booked people', async () => {
    const t = await makeClass(2)
    for (const userId of people.slice(0, 4)) await book(db, { ...t, userId })
    expect(await setCapacity(db, { ...t, capacity: 1 })).toEqual({ ok: false, problem: 'below_booked' })
    await setCapacity(db, { ...t, capacity: 3 })
    expect(await list(t.classId, 'booked')).toHaveLength(3)
  })
  it('adds people at the door only while there is room', async () => {
    const t = await makeClass(1)
    expect((await addWalkIn(db, { ...t, name: 'Kim' })).ok).toBe(true)
    expect(await addWalkIn(db, { ...t, name: 'Lee' })).toEqual({ ok: false, problem: 'full' })
  })
})

describe('separate studios', () => {
  it('keeps staff and students of one studio out of another', async () => {
    const other = await createStudio(db, { isDemo: true })
    const t = await makeClass(3, soon(0.5))
    await book(db, { ...t, userId: people[0] })
    const [b] = await list(t.classId, 'booked')
    const foreign = { ...t, studioId: other.studio.id }
    expect(await book(db, { ...foreign, userId: other.studentId })).toEqual({ ok: false, problem: 'not_found' })
    expect(await book(db, { ...t, userId: other.studentId })).toEqual({ ok: false, problem: 'not_found' })
    expect(await cancelClass(db, foreign)).toEqual({ ok: false, problem: 'not_found' })
    expect(await markAttendance(db, { studioId: other.studio.id, bookingId: b.id, attendance: 'came' })).toEqual({ ok: false, problem: 'not_found' })
    expect(await markAttendance(db, { studioId: studio.id, bookingId: b.id, attendance: 'came' })).toEqual({ ok: true })
  })
  it('removes demos after a day but keeps the real studio', async () => {
    await createDemo(db, soon(25))
    expect(await db.$count(studios, eq(studios.id, studio.id))).toBe(0)
    expect(await db.$count(studios, eq(studios.isDemo, false))).toBe(1)
  })
})

describe('weekly schedule', () => {
  it('fills the calendar once, however often it runs', async () => {
    const before = await db.$count(classes, eq(classes.studioId, studio.id))
    const later = soon(24 * 7)
    await Promise.all([1, 2, 3].map(() => keepScheduleFilled(db, studio, later)))
    expect(await db.$count(classes, eq(classes.studioId, studio.id))).toBe(before + 9)
  })
  it('stops a weekly class but keeps the days people have booked', async () => {
    const [course] = await db.select().from(courses).where(eq(courses.studioId, studio.id)).limit(1)
    await addSlot(db, studio, { courseId: course.id, weekday: 2, time: '07:15', teacher: 'Test', capacity: 4 })
    const [slot] = await db.select().from(slots).where(and(eq(slots.studioId, studio.id), eq(slots.time, '07:15')))
    const made = await db.select().from(classes).where(eq(classes.slotId, slot.id)).orderBy(classes.day)
    expect(made.length).toBeGreaterThanOrEqual(4)
    await book(db, { studioId: studio.id, classId: made[1].id, userId: people[0] })
    await stopSlot(db, studio.id, slot.id)
    expect((await db.select().from(classes).where(eq(classes.slotId, slot.id))).map((c) => c.id)).toEqual([made[1].id])
  })
})

describe('lists', () => {
  it('counts places, waiting position and visits for the right person', async () => {
    process.env.DATABASE_URL = url
    const { classById, people: students } = await import('./queries')
    const t = await makeClass(2, soon(0.5))
    for (const userId of people.slice(0, 4)) await book(db, { ...t, userId })
    const [first] = await list(t.classId, 'booked')
    await markAttendance(db, { studioId: studio.id, bookingId: first.id, attendance: 'came' })
    expect(await classById(studio.id, t.classId, people[3])).toMatchObject({ booked: 2, waiting: 2, mine: 'waiting', position: 2 })
    expect(await classById(studio.id, t.classId, null)).toMatchObject({ mine: null })
    expect((await students(studio.id, 'person 0')).map((p) => [p.name, p.coming, p.came])).toEqual([['Person 0', 1, 1]])
    expect((await students(studio.id, 'person 3')).map((p) => [p.coming, p.came])).toEqual([[0, 0]])
    expect(await students(studio.id, '%')).toEqual([])
  })
})

describe('time and passwords', () => {
  it('keeps the clock time when summer time starts and ends', () => {
    expect(atStudio('2027-03-27', '18:30', 'Europe/Amsterdam').toISOString()).toBe('2027-03-27T17:30:00.000Z')
    expect(atStudio('2027-03-28', '18:30', 'Europe/Amsterdam').toISOString()).toBe('2027-03-28T16:30:00.000Z')
    expect(atStudio('2027-10-31', '18:30', 'Europe/Amsterdam').toISOString()).toBe('2027-10-31T17:30:00.000Z')
  })
  it('knows weeks and rejects bad days', () => {
    expect(startOfWeek('2027-01-03')).toBe('2026-12-28')
    expect(isDay('2027-02-30')).toBe(false)
  })
  it('checks passwords', async () => {
    const hash = await hashPassword('clay and water')
    expect(await checkPassword('clay and water', hash)).toBe(true)
    expect(await checkPassword('clay and fire', hash)).toBe(false)
    expect(await checkPassword('anything', null)).toBe(false)
  })
})
