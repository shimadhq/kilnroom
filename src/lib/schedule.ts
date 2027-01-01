import { and, eq, gt, gte, isNull, notExists, sql } from 'drizzle-orm'
import type { Db, Tx } from '@/db/connect'
import { bookings, classes, slots, studios, type Slot, type Studio } from '@/db/schema'
import { addDays, atStudio, dayIn, weekdayOf } from './time'

/** Weekly classes are bookable this many days ahead. */
export const DAYS_AHEAD = 28

function daysFor(slot: Slot, from: string, to: string): string[] {
  const days: string[] = []
  for (let day = addDays(from, (slot.weekday - weekdayOf(from) + 7) % 7); day <= to; day = addDays(day, 7)) days.push(day)
  return days
}

/** Writes the weekly slots into the calendar. Running it twice changes nothing. */
export async function writeClasses(tx: Db | Tx, list: Slot[], timeZone: string, from: string, to: string, notBefore?: Date) {
  const rows = list.filter((s) => s.active).flatMap((s) => daysFor(s, from, to).map((day) => ({
    studioId: s.studioId, courseId: s.courseId, slotId: s.id, day, startsAt: atStudio(day, s.time, timeZone), teacher: s.teacher, capacity: s.capacity,
  }))).filter((r) => !notBefore || r.startsAt > notBefore)
  if (rows.length) await tx.insert(classes).values(rows).onConflictDoNothing()
}

/** Keeps the calendar filled ahead. Called when someone opens the schedule, so no timer is needed. */
export async function keepScheduleFilled(db: Db, studio: Studio, now = new Date()) {
  const today = dayIn(now, studio.timeZone)
  const until = addDays(today, DAYS_AHEAD)
  if (studio.scheduledUntil && studio.scheduledUntil >= until) return
  await db.transaction(async (tx) => {
    await tx.select({ id: studios.id }).from(studios).where(eq(studios.id, studio.id)).for('update')
    await writeClasses(tx, await tx.select().from(slots).where(eq(slots.studioId, studio.id)), studio.timeZone, today, until, now)
    await tx.update(studios).set({ scheduledUntil: until }).where(eq(studios.id, studio.id))
  })
}

export async function addSlot(db: Db, studio: Studio, slot: Omit<typeof slots.$inferInsert, 'studioId'>, now = new Date()) {
  const today = dayIn(now, studio.timeZone)
  await db.transaction(async (tx) => {
    const [made] = await tx.insert(slots).values({ ...slot, studioId: studio.id }).returning()
    await writeClasses(tx, [made], studio.timeZone, today, addDays(today, DAYS_AHEAD), now)
  })
}

/** Stops a weekly class. Coming classes that nobody has booked disappear; booked ones still run. */
export async function stopSlot(db: Db, studioId: number, slotId: number, now = new Date()): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [slot] = await tx.update(slots).set({ active: false }).where(and(eq(slots.id, slotId), eq(slots.studioId, studioId))).returning()
    if (!slot) return false
    await tx.select({ id: classes.id }).from(classes).where(and(eq(classes.slotId, slotId), gt(classes.startsAt, now))).for('update')
    const booked = tx.select({ one: sql`1` }).from(bookings).where(and(eq(bookings.classId, classes.id), sql`${bookings.status} <> 'cancelled'`))
    await tx.delete(classes).where(and(eq(classes.slotId, slotId), gte(classes.startsAt, now), isNull(classes.cancelledAt), notExists(booked)))
    return true
  })
}
