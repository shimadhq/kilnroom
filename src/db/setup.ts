import { and, eq } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { hashPassword } from '@/lib/password'
import { createStudio } from '@/lib/seed'
import type { Db } from './connect'
import { studios, users } from './schema'

/** Brings the database up to date and creates the real studio once. Safe to run on every deploy. */
export async function setup(db: Db, staff?: { email: string; password: string }) {
  await migrate(db, { migrationsFolder: 'drizzle' })
  let [studio] = await db.select().from(studios).where(eq(studios.isDemo, false))
  if (!studio) studio = (await createStudio(db, { isDemo: false })).studio
  if (staff) {
    if (staff.password.length < 10) throw new Error('STAFF_PASSWORD needs at least 10 characters')
    const email = staff.email.trim().toLowerCase()
    const [known] = await db.select().from(users).where(and(eq(users.studioId, studio.id), eq(users.email, email)))
    if (!known) await db.insert(users).values({ studioId: studio.id, name: 'Studio', email, role: 'staff', passwordHash: await hashPassword(staff.password) })
  }
}
