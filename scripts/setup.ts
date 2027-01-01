import { connect } from '../src/db/connect'
import { setup } from '../src/db/setup'

try { process.loadEnvFile('.env') } catch { /* on a server the variables are already set */ }
const { DATABASE_URL, STAFF_EMAIL, STAFF_PASSWORD } = process.env
if (!DATABASE_URL) throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.')
const { db, pool } = connect(DATABASE_URL, 1)
await setup(db, STAFF_EMAIL && STAFF_PASSWORD ? { email: STAFF_EMAIL, password: STAFF_PASSWORD } : undefined)
await pool.end()
console.log('The database is ready.')
