import 'server-only'
import { connect, type Db } from './connect'

const store = globalThis as unknown as { kilnroomDb?: Db }

/** One small pool per server instance. It opens on first use, so building the site needs no database. */
export function getDb(): Db {
  if (!store.kilnroomDb) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.')
    store.kilnroomDb = connect(url).db
  }
  return store.kilnroomDb
}
