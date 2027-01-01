'use server'

import { and, eq, gt, ne } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getDb } from '@/db'
import { courses, loginFailures, studios, users } from '@/db/schema'
import { current, endLogin, requireStaff, requireUser, safeNext, startLogin } from '@/lib/auth'
import * as desk from '@/lib/bookings'
import { checkPassword, hashPassword } from '@/lib/password'
import { addSlot, stopSlot } from '@/lib/schedule'
import { createDemo } from '@/lib/seed'
import { isTime } from '@/lib/time'

export type State = { error?: string; done?: string } | undefined

const SAY: Record<desk.Problem, string> = {
  not_found: 'That class or booking no longer exists.', class_cancelled: 'The studio cancelled this class.', started: 'This class has already started.',
  already_booked: 'You are already on the list for this class.', not_booked: 'You are not on the list for this class.',
  too_late: `You can cancel online until ${desk.CANCEL_HOURS} hours before the class. Please call the studio.`,
  full: 'This class is full. Add a place first.', below_booked: 'More people than that are already booked.',
}
const id = z.coerce.number().int().positive().max(2 ** 31 - 1)
const text = (min: number, max: number, message: string) => z.string().trim().min(min, message).max(max, message)
const wrong = (e: z.ZodError): State => ({ error: e.issues[0].message })
const BAD: State = { error: 'Something in the form was not right. Reload the page and try again.' }

function finish(result: desk.Result, done?: string): State {
  revalidatePath('/', 'layout')
  return result.ok ? { done } : { error: SAY[result.problem] }
}

// Students

export async function bookClass(_: State, form: FormData): Promise<State> {
  const classId = id.safeParse(form.get('classId'))
  if (!classId.success) return BAD
  const { user, studio } = await requireUser(`/class/${classId.data}`)
  return finish(await desk.book(getDb(), { studioId: studio.id, classId: classId.data, userId: user.id }))
}
export async function cancelBooking(_: State, form: FormData): Promise<State> {
  const classId = id.safeParse(form.get('classId'))
  if (!classId.success) return BAD
  const { user, studio } = await requireUser('/my')
  return finish(await desk.cancel(getDb(), { studioId: studio.id, classId: classId.data, userId: user.id }))
}

// Accounts

const email = z.string().trim().toLowerCase().max(200).pipe(z.email('Enter a full email address, like name@example.com.'))

async function realStudioId() {
  const [studio] = await getDb().select({ id: studios.id }).from(studios).where(eq(studios.isDemo, false))
  return studio.id
}

export async function join(_: State, form: FormData): Promise<State> {
  const input = z.object({
    name: text(2, 80, 'Enter your name.'), email,
    password: z.string().min(8, 'Use at least 8 characters for the password.').max(200),
  }).safeParse(Object.fromEntries(form))
  if (!input.success) return wrong(input.error)
  const [made] = await getDb().insert(users).values({ studioId: await realStudioId(), name: input.data.name, email: input.data.email, passwordHash: await hashPassword(input.data.password) })
    .onConflictDoNothing().returning({ id: users.id })
  if (!made) return { error: 'There is already an account with this email. Log in instead.' }
  await startLogin(made.id, 24 * 30)
  redirect(safeNext(form.get('next')))
}

export async function login(_: State, form: FormData): Promise<State> {
  const input = z.object({ email, password: z.string().min(1, 'Enter your password.').max(200) }).safeParse(Object.fromEntries(form))
  if (!input.success) return wrong(input.error)
  const db = getDb()
  const recent = and(eq(loginFailures.email, input.data.email), gt(loginFailures.at, new Date(Date.now() - 15 * 60_000)))
  if ((await db.$count(loginFailures, recent)) >= 8) return { error: 'Too many tries. Wait 15 minutes and try again.' }
  const [user] = await db.select().from(users).where(and(eq(users.studioId, await realStudioId()), eq(users.email, input.data.email)))
  if (!(await checkPassword(input.data.password, user?.passwordHash))) {
    await db.insert(loginFailures).values({ email: input.data.email })
    return { error: 'The email or password is not right.' }
  }
  await db.delete(loginFailures).where(eq(loginFailures.email, input.data.email))
  await startLogin(user.id, 24 * 30)
  redirect(safeNext(form.get('next'), user.role === 'staff' ? '/office' : '/my'))
}

export async function logout() {
  await endLogin()
  redirect('/')
}

/** Opens a private copy of the studio, or switches sides inside the one you already have. */
export async function openDemo(_: State, form: FormData): Promise<State> {
  const staff = form.get('side') === 'staff'
  const { user, studio } = await current()
  if (user && studio.isDemo) {
    const [other] = await getDb().select({ id: users.id }).from(users).where(and(eq(users.studioId, studio.id), staff ? eq(users.role, 'staff') : eq(users.name, 'Alex Demo'), ne(users.id, user.id)))
    if (other) await startLogin(other.id, 24)
  } else {
    const demo = await createDemo(getDb())
    if (!demo) return { error: 'Many people are trying the demo right now. Please come back a little later.' }
    await startLogin(staff ? demo.staffId : demo.studentId, 24)
  }
  redirect(staff ? '/office' : '/my')
}

// Office

export async function markAttendance(_: State, form: FormData): Promise<State> {
  const { studio } = await requireStaff()
  const input = z.object({ bookingId: id, attendance: z.enum(['came', 'missed', '']) }).safeParse(Object.fromEntries(form))
  if (!input.success) return BAD
  return finish(await desk.markAttendance(getDb(), { studioId: studio.id, bookingId: input.data.bookingId, attendance: input.data.attendance || null }))
}
export async function removeStudent(_: State, form: FormData): Promise<State> {
  const { studio } = await requireStaff()
  const input = z.object({ classId: id, userId: id }).safeParse(Object.fromEntries(form))
  if (!input.success) return BAD
  return finish(await desk.cancel(getDb(), { studioId: studio.id, ...input.data, byStaff: true }))
}
export async function addWalkIn(_: State, form: FormData): Promise<State> {
  const { studio } = await requireStaff()
  const input = z.object({ classId: id, name: text(2, 80, 'Enter a name.') }).safeParse(Object.fromEntries(form))
  if (!input.success) return wrong(input.error)
  return finish(await desk.addWalkIn(getDb(), { studioId: studio.id, ...input.data }), `${input.data.name} is on the list.`)
}
const places = z.coerce.number('Enter a number of places from 1 to 20.').int().min(1, 'A class needs at least 1 place.').max(20, 'The studio has room for 20.')
export async function setPlaces(_: State, form: FormData): Promise<State> {
  const { studio } = await requireStaff()
  const input = z.object({ classId: id, capacity: places }).safeParse(Object.fromEntries(form))
  if (!input.success) return wrong(input.error)
  return finish(await desk.setCapacity(getDb(), { studioId: studio.id, ...input.data }), 'Places saved.')
}
export async function cancelClass(_: State, form: FormData): Promise<State> {
  const { studio } = await requireStaff()
  const classId = id.safeParse(form.get('classId'))
  if (!classId.success) return BAD
  return finish(await desk.cancelClass(getDb(), { studioId: studio.id, classId: classId.data }))
}
export async function addWeekly(_: State, form: FormData): Promise<State> {
  const { studio } = await requireStaff()
  const input = z.object({
    courseId: id, weekday: z.coerce.number().int().min(0).max(6), time: z.string().refine(isTime, 'Enter a start time.'),
    teacher: text(2, 80, 'Enter the teacher’s name.'), capacity: places,
  }).safeParse(Object.fromEntries(form))
  if (!input.success) return wrong(input.error)
  const [course] = await getDb().select({ id: courses.id }).from(courses).where(and(eq(courses.id, input.data.courseId), eq(courses.studioId, studio.id)))
  if (!course) return BAD
  await addSlot(getDb(), studio, input.data)
  return finish({ ok: true }, 'Added to the next four weeks.')
}
export async function stopWeekly(_: State, form: FormData): Promise<State> {
  const { studio } = await requireStaff()
  const slotId = id.safeParse(form.get('slotId'))
  if (!slotId.success) return BAD
  return finish((await stopSlot(getDb(), studio.id, slotId.data)) ? { ok: true } : { ok: false, problem: 'not_found' })
}
