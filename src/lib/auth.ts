import 'server-only'
import { and, eq, gt } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { cache } from 'react'
import { getDb } from '@/db'
import { logins, studios, users } from '@/db/schema'
import { hashToken, newToken } from './password'

const COOKIE = 'kilnroom'

/** Who is asking and which studio they see: their own when logged in, otherwise the real one. */
export const current = cache(async () => {
  // Cookies come first: reading them marks the page as per-visitor, so the build never asks for a database.
  const token = (await cookies()).get(COOKIE)?.value
  const db = getDb()
  if (token) {
    const [row] = await db.select({ user: users, studio: studios }).from(logins)
      .innerJoin(users, eq(users.id, logins.userId)).innerJoin(studios, eq(studios.id, users.studioId))
      .where(and(eq(logins.tokenHash, hashToken(token)), gt(logins.expiresAt, new Date())))
    if (row) return row
  }
  const [studio] = await db.select().from(studios).where(eq(studios.isDemo, false))
  if (!studio) throw new Error('There is no studio yet. Run `npm run db:setup`.')
  return { user: null, studio }
})

export async function requireUser(next: string) {
  const { user, studio } = await current()
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`)
  return { user, studio }
}
/** Everyone else gets a plain "not found", so the office does not announce itself. */
export async function requireStaff() {
  const { user, studio } = await current()
  if (user?.role !== 'staff') notFound()
  return { user, studio }
}

export async function startLogin(userId: number, hours: number) {
  const token = newToken()
  const expiresAt = new Date(Date.now() + hours * 3_600_000)
  await endLogin()
  await getDb().insert(logins).values({ tokenHash: hashToken(token), userId, expiresAt })
  ;(await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', expires: expiresAt })
}
export async function endLogin() {
  const jar = await cookies()
  const token = jar.get(COOKIE)?.value
  if (token) await getDb().delete(logins).where(eq(logins.tokenHash, hashToken(token)))
  jar.delete(COOKIE)
}

/** Only paths on this site, so a link cannot send people elsewhere after login. */
export const safeNext = (s: unknown, fallback = '/my') => (typeof s === 'string' && /^\/(?![/\\])[\w\-/?=&]*$/.test(s) ? s : fallback)
