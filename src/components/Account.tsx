import Link from 'next/link'
import { join, login } from '@/app/actions'
import { safeNext } from '@/lib/auth'
import { ActionForm, Submit } from './ActionForm'
import { DemoButtons } from './Demo'

export function Account({ mode, next }: { mode: 'login' | 'join'; next?: string }) {
  const isNew = mode === 'join'
  const query = next && safeNext(next, '') ? `?next=${encodeURIComponent(next)}` : ''
  return (
    <div className="account">
      <div>
        <h1>{isNew ? 'Make an account' : 'Log in'}</h1>
        {query && <p>You need an account to book a place. We bring you back to the class after this.</p>}
        <ActionForm action={isNew ? join : login} fields={query ? { next: next! } : {}} className="stacked">
          {isNew && <label>Name<input name="name" autoComplete="name" required maxLength={80} /></label>}
          <label>Email<input name="email" type="email" autoComplete="email" required /></label>
          <label>Password{isNew && <small>At least 8 characters</small>}<input name="password" type="password" autoComplete={isNew ? 'new-password' : 'current-password'} required minLength={isNew ? 8 : undefined} /></label>
          <Submit>{isNew ? 'Make account' : 'Log in'}</Submit>
        </ActionForm>
        <p>{isNew ? <>Already have one? <Link href={`/login${query}`}>Log in</Link></> : <>New here? <Link href={`/join${query}`}>Make an account</Link></>}</p>
      </div>
      <aside><h2>Only looking around?</h2><p>Open a private demo studio. No email needed.</p><DemoButtons /></aside>
    </div>
  )
}
