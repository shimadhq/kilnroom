import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCallback) as (password: string, salt: Buffer, length: number) => Promise<Buffer>

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  return `${salt.toString('base64url')}.${(await scrypt(password.normalize('NFKC'), salt, 32)).toString('base64url')}`
}
/** Does the same work when there is no account, so response time does not reveal which emails exist. */
export async function checkPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [salt, hash] = (stored ?? `${'A'.repeat(22)}.${'A'.repeat(43)}`).split('.')
  const made = await scrypt(password.normalize('NFKC'), Buffer.from(salt, 'base64url'), 32)
  return timingSafeEqual(made, Buffer.from(hash, 'base64url')) && !!stored
}
export const newToken = () => randomBytes(32).toString('base64url')
export const hashToken = (token: string) => createHash('sha256').update(token).digest('base64url')
