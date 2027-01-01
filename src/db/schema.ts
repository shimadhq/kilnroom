import { sql } from 'drizzle-orm'
import { boolean, date, index, integer, pgEnum, pgTable, serial, smallint, text, timestamp, unique, uniqueIndex } from 'drizzle-orm/pg-core'

const moment = (name: string) => timestamp(name, { withTimezone: true })

export const role = pgEnum('role', ['student', 'staff'])
export const bookingStatus = pgEnum('booking_status', ['booked', 'waiting', 'cancelled'])
export const attendance = pgEnum('attendance', ['came', 'missed'])

/** Every row below belongs to one studio. The real studio is one row; each demo visitor gets a private one. */
export const studios = pgTable('studios', {
  id: serial('id').primaryKey(),
  isDemo: boolean('is_demo').notNull().default(false),
  timeZone: text('time_zone').notNull(),
  /** Weekly classes have been written into the calendar up to this day. */
  scheduledUntil: date('scheduled_until'),
  createdAt: moment('created_at').notNull().defaultNow(),
}, (t) => [uniqueIndex('one_real_studio').on(t.isDemo).where(sql`not ${t.isDemo}`)])

const studioId = () => integer('studio_id').notNull().references(() => studios.id, { onDelete: 'cascade' })

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  studioId: studioId(),
  name: text('name').notNull(),
  /** Empty for people the staff added at the door. */
  email: text('email'),
  passwordHash: text('password_hash'),
  role: role('role').notNull().default('student'),
  createdAt: moment('created_at').notNull().defaultNow(),
}, (t) => [unique('one_account_per_email').on(t.studioId, t.email)])

export const logins = pgTable('logins', {
  /** SHA-256 of the cookie, so a leaked table cannot be used to log in. */
  tokenHash: text('token_hash').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: moment('expires_at').notNull(),
}, (t) => [index('logins_user').on(t.userId)])

export const loginFailures = pgTable('login_failures', {
  id: serial('id').primaryKey(),
  email: text('email').notNull(),
  at: moment('at').notNull().defaultNow(),
}, (t) => [index('login_failures_email').on(t.email, t.at)])

export const courses = pgTable('courses', {
  id: serial('id').primaryKey(),
  studioId: studioId(),
  name: text('name').notNull(),
  summary: text('summary').notNull(),
  details: text('details').notNull(),
  minutes: smallint('minutes').notNull(),
  priceCents: integer('price_cents').notNull(),
  glaze: text('glaze').notNull(),
}, (t) => [index('courses_studio').on(t.studioId)])

/** A class that repeats every week. Weekday 0 is Monday. */
export const slots = pgTable('slots', {
  id: serial('id').primaryKey(),
  studioId: studioId(),
  courseId: integer('course_id').notNull().references(() => courses.id),
  weekday: smallint('weekday').notNull(),
  time: text('time').notNull(),
  teacher: text('teacher').notNull(),
  capacity: smallint('capacity').notNull(),
  active: boolean('active').notNull().default(true),
}, (t) => [index('slots_studio').on(t.studioId)])

/** One class on one day. */
export const classes = pgTable('classes', {
  id: serial('id').primaryKey(),
  studioId: studioId(),
  courseId: integer('course_id').notNull().references(() => courses.id),
  slotId: integer('slot_id').references(() => slots.id),
  day: date('day').notNull(),
  startsAt: moment('starts_at').notNull(),
  teacher: text('teacher').notNull(),
  capacity: smallint('capacity').notNull(),
  cancelledAt: moment('cancelled_at'),
}, (t) => [unique('one_class_per_slot_and_day').on(t.slotId, t.day), index('classes_studio_day').on(t.studioId, t.day)])

export const bookings = pgTable('bookings', {
  /** Given out while the class row is locked, so it is also the order of the waiting list. */
  id: serial('id').primaryKey(),
  classId: integer('class_id').notNull().references(() => classes.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  status: bookingStatus('status').notNull(),
  attendance: attendance('attendance'),
  createdAt: moment('created_at').notNull().defaultNow(),
}, (t) => [
  uniqueIndex('one_live_booking_per_person').on(t.classId, t.userId).where(sql`${t.status} <> 'cancelled'`),
  index('bookings_user').on(t.userId),
])

export const notices = pgTable('notices', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  text: text('text').notNull(),
  createdAt: moment('created_at').notNull().defaultNow(),
}, (t) => [index('notices_user').on(t.userId)])

export type Studio = typeof studios.$inferSelect
export type User = typeof users.$inferSelect
export type Course = typeof courses.$inferSelect
export type Slot = typeof slots.$inferSelect
export type Class = typeof classes.$inferSelect
