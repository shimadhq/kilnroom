import 'server-only'
import { and, asc, desc, eq, gt, gte, ilike, isNull, lte, ne, sql } from 'drizzle-orm'
import { getDb } from '@/db'
import { bookings, classes, courses, notices, slots, users } from '@/db/schema'

const taken = (status: 'booked' | 'waiting') => sql<number>`(select count(*)::int from ${bookings} b where b.class_id = ${classes.id} and b.status = ${status})`
const card = (userId: number | null) => ({
  id: classes.id, day: classes.day, startsAt: classes.startsAt, teacher: classes.teacher, capacity: classes.capacity, cancelledAt: classes.cancelledAt,
  courseId: courses.id, name: courses.name, summary: courses.summary, details: courses.details, minutes: courses.minutes, priceCents: courses.priceCents, glaze: courses.glaze,
  booked: taken('booked'), waiting: taken('waiting'),
  mine: sql<'booked' | 'waiting' | null>`(select b.status from ${bookings} b where b.class_id = ${classes.id} and b.user_id = ${userId}::int and b.status <> 'cancelled')`,
  /** Place in the waiting list, starting at 1. */
  position: sql<number>`(select count(*)::int from ${bookings} b where b.class_id = ${classes.id} and b.status = 'waiting' and b.id <= (select m.id from ${bookings} m where m.class_id = ${classes.id} and m.user_id = ${userId}::int and m.status = 'waiting'))`,
})
const cards = (userId: number | null) => getDb().select(card(userId)).from(classes).innerJoin(courses, eq(courses.id, classes.courseId))
export type Card = Awaited<ReturnType<typeof classesBetween>>[number]

export const classesBetween = (studioId: number, from: string, to: string, userId: number | null) =>
  cards(userId).where(and(eq(classes.studioId, studioId), gte(classes.day, from), lte(classes.day, to))).orderBy(asc(classes.startsAt), asc(classes.id))

export async function classById(studioId: number, id: number, userId: number | null): Promise<Card | undefined> {
  return (await cards(userId).where(and(eq(classes.studioId, studioId), eq(classes.id, id))))[0]
}
/** The next class with a free place, for the front page. */
export async function nextOpenClass(studioId: number, userId: number | null): Promise<Card | undefined> {
  const list = await cards(userId).where(and(eq(classes.studioId, studioId), gt(classes.startsAt, new Date()), isNull(classes.cancelledAt))).orderBy(asc(classes.startsAt)).limit(12)
  return list.find((c) => c.booked < c.capacity) ?? list[0]
}
export const nextClassDay = async (studioId: number, from: string) =>
  (await getDb().select({ day: classes.day }).from(classes).where(and(eq(classes.studioId, studioId), gte(classes.day, from))).orderBy(asc(classes.day)).limit(1))[0]?.day

export const courseList = (studioId: number) => getDb().select().from(courses).where(eq(courses.studioId, studioId)).orderBy(asc(courses.id))

export const myClasses = (studioId: number, userId: number) =>
  getDb().select({ ...card(userId), attendance: bookings.attendance }).from(bookings).innerJoin(classes, eq(classes.id, bookings.classId)).innerJoin(courses, eq(courses.id, classes.courseId))
    .where(and(eq(bookings.userId, userId), eq(classes.studioId, studioId), ne(bookings.status, 'cancelled'))).orderBy(asc(classes.startsAt))
export const myNotices = (userId: number) => getDb().select().from(notices).where(eq(notices.userId, userId)).orderBy(desc(notices.id)).limit(5)

export const roster = (classId: number) =>
  getDb().select({ id: bookings.id, userId: users.id, name: users.name, email: users.email, status: bookings.status, attendance: bookings.attendance }).from(bookings)
    .innerJoin(users, eq(users.id, bookings.userId)).where(and(eq(bookings.classId, classId), ne(bookings.status, 'cancelled'))).orderBy(asc(bookings.id))

export const timetable = (studioId: number) =>
  getDb().select({ id: slots.id, weekday: slots.weekday, time: slots.time, teacher: slots.teacher, capacity: slots.capacity, name: courses.name, glaze: courses.glaze, minutes: courses.minutes }).from(slots)
    .innerJoin(courses, eq(courses.id, slots.courseId)).where(and(eq(slots.studioId, studioId), eq(slots.active, true))).orderBy(asc(slots.weekday), asc(slots.time))

/** Written out in full: in a query on one table Drizzle shortens the column to "id", which means something else inside the subqueries. */
const person = sql.raw('"users"."id"')
const visits = (what: 'came' | 'missed') => sql<number>`(select count(*)::int from ${bookings} b where b.user_id = ${person} and b.attendance = ${what})`
export const people = (studioId: number, search: string) =>
  getDb().select({
    id: users.id, name: users.name, email: users.email, came: visits('came'), missed: visits('missed'),
    coming: sql<number>`(select count(*)::int from ${bookings} b join ${classes} c on c.id = b.class_id where b.user_id = ${person} and b.status = 'booked' and c.starts_at > now())`,
  }).from(users).where(and(eq(users.studioId, studioId), eq(users.role, 'student'), search ? ilike(users.name, `%${search.replace(/[\\%_]/g, '\\$&')}%`) : undefined)).orderBy(asc(users.name)).limit(200)
