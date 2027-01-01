import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm'
import type { Db, Tx } from '@/db/connect'
import { bookings, classes, courses, notices, studios, users, type Class } from '@/db/schema'
import { clock, longDay } from './time'

/** Students can cancel online until this long before the class. */
export const CANCEL_HOURS = 12

export type Problem = 'not_found' | 'class_cancelled' | 'started' | 'already_booked' | 'not_booked' | 'too_late' | 'full' | 'below_booked'
export type Result<T = object> = ({ ok: true } & T) | { ok: false; problem: Problem }
const no = (problem: Problem) => ({ ok: false, problem }) as const

interface Target { studioId: number; classId: number; now?: Date }

/**
 * Locks the class row. Everything that changes who has a place goes through here first,
 * so two people can never take the last place at the same moment.
 */
async function lock(tx: Tx, { studioId, classId }: Target): Promise<Class | undefined> {
  const [row] = await tx.select().from(classes).where(and(eq(classes.id, classId), eq(classes.studioId, studioId))).for('update')
  return row
}
const countBooked = (tx: Tx, classId: number) => tx.$count(bookings, and(eq(bookings.classId, classId), eq(bookings.status, 'booked')))

async function describe(tx: Tx, row: Class): Promise<string> {
  const [x] = await tx.select({ name: courses.name, timeZone: studios.timeZone }).from(courses).innerJoin(studios, eq(studios.id, courses.studioId)).where(eq(courses.id, row.courseId))
  return `${x.name} on ${longDay(row.day)} at ${clock(row.startsAt, x.timeZone)}`
}

export function book(db: Db, t: Target & { userId: number }): Promise<Result<{ status: 'booked' | 'waiting' }>> {
  return db.transaction(async (tx) => {
    const row = await lock(tx, t)
    if (!row) return no('not_found')
    if (row.cancelledAt) return no('class_cancelled')
    if (row.startsAt <= (t.now ?? new Date())) return no('started')
    const [person] = await tx.select({ id: users.id }).from(users).where(and(eq(users.id, t.userId), eq(users.studioId, t.studioId)))
    if (!person) return no('not_found')
    if (await tx.$count(bookings, and(eq(bookings.classId, row.id), eq(bookings.userId, t.userId), ne(bookings.status, 'cancelled')))) return no('already_booked')
    const status = (await countBooked(tx, row.id)) < row.capacity ? 'booked' : 'waiting'
    await tx.insert(bookings).values({ classId: row.id, userId: t.userId, status })
    return { ok: true, status }
  })
}

export function cancel(db: Db, t: Target & { userId: number; byStaff?: boolean }): Promise<Result> {
  return db.transaction(async (tx) => {
    const row = await lock(tx, t)
    if (!row) return no('not_found')
    const [mine] = await tx.select().from(bookings).where(and(eq(bookings.classId, row.id), eq(bookings.userId, t.userId), ne(bookings.status, 'cancelled')))
    if (!mine) return no('not_booked')
    const hoursLeft = (row.startsAt.getTime() - (t.now ?? new Date()).getTime()) / 3_600_000
    if (hoursLeft <= 0) return no('started')
    if (!t.byStaff && mine.status === 'booked' && hoursLeft < CANCEL_HOURS) return no('too_late')
    await tx.update(bookings).set({ status: 'cancelled' }).where(eq(bookings.id, mine.id))
    if (t.byStaff) await tx.insert(notices).values({ userId: t.userId, text: `The studio took you off ${await describe(tx, row)}.` })
    await fillFromWaitingList(tx, row)
    return { ok: true }
  })
}

/** Gives free places to the people who have waited longest and tells them. Needs the class row locked. */
async function fillFromWaitingList(tx: Tx, row: Class) {
  const free = row.capacity - (await countBooked(tx, row.id))
  if (free <= 0) return
  const next = await tx.select({ id: bookings.id, userId: bookings.userId }).from(bookings)
    .where(and(eq(bookings.classId, row.id), eq(bookings.status, 'waiting'))).orderBy(asc(bookings.id)).limit(free)
  if (!next.length) return
  await tx.update(bookings).set({ status: 'booked' }).where(inArray(bookings.id, next.map((b) => b.id)))
  const text = `A place opened up. You are now booked for ${await describe(tx, row)}.`
  await tx.insert(notices).values(next.map((b) => ({ userId: b.userId, text })))
}

export function setCapacity(db: Db, t: Target & { capacity: number }): Promise<Result> {
  return db.transaction(async (tx) => {
    const row = await lock(tx, t)
    if (!row) return no('not_found')
    if (row.cancelledAt) return no('class_cancelled')
    if (row.startsAt <= (t.now ?? new Date())) return no('started')
    if (t.capacity < (await countBooked(tx, row.id))) return no('below_booked')
    await tx.update(classes).set({ capacity: t.capacity }).where(eq(classes.id, row.id))
    await fillFromWaitingList(tx, { ...row, capacity: t.capacity })
    return { ok: true }
  })
}

export function cancelClass(db: Db, t: Target): Promise<Result> {
  return db.transaction(async (tx) => {
    const row = await lock(tx, t)
    if (!row) return no('not_found')
    if (row.cancelledAt) return no('class_cancelled')
    if (row.startsAt <= (t.now ?? new Date())) return no('started')
    await tx.update(classes).set({ cancelledAt: t.now ?? new Date() }).where(eq(classes.id, row.id))
    const people = await tx.update(bookings).set({ status: 'cancelled' }).where(and(eq(bookings.classId, row.id), ne(bookings.status, 'cancelled'))).returning({ userId: bookings.userId })
    if (people.length) {
      const text = `The studio cancelled ${await describe(tx, row)}. You do not need to do anything.`
      await tx.insert(notices).values(people.map((p) => ({ userId: p.userId, text })))
    }
    return { ok: true }
  })
}

/** Adds someone at the door, up to the end of the day. They get a name on the list but no account. */
export function addWalkIn(db: Db, t: Target & { name: string }): Promise<Result> {
  return db.transaction(async (tx) => {
    const row = await lock(tx, t)
    if (!row) return no('not_found')
    if (row.cancelledAt) return no('class_cancelled')
    if ((await countBooked(tx, row.id)) >= row.capacity) return no('full')
    const [person] = await tx.insert(users).values({ studioId: t.studioId, name: t.name }).returning({ id: users.id })
    await tx.insert(bookings).values({ classId: row.id, userId: person.id, status: 'booked' })
    return { ok: true }
  })
}

export async function markAttendance(db: Db, t: { studioId: number; bookingId: number; attendance: 'came' | 'missed' | null }): Promise<Result> {
  const inStudio = db.select({ id: classes.id }).from(classes).where(and(eq(classes.studioId, t.studioId), sql`${classes.startsAt} <= now() + interval '1 hour'`))
  const done = await db.update(bookings).set({ attendance: t.attendance })
    .where(and(eq(bookings.id, t.bookingId), eq(bookings.status, 'booked'), inArray(bookings.classId, inStudio))).returning({ id: bookings.id })
  return done.length ? { ok: true } : no('not_found')
}
