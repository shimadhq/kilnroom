import '@fontsource-variable/hanken-grotesk'
import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { ActionForm, Submit } from '@/components/ActionForm'
import { PotLight } from '@/components/Shelf'
import { current } from '@/lib/auth'
import { logout, openDemo } from './actions'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Kilnroom pottery classes', template: '%s | Kilnroom' },
  description: 'Book a pottery class and see how many places are left. A demo booking system with a waiting list and a studio office.',
}
export const viewport: Viewport = { themeColor: '#e9edee' }

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { user, studio } = await current()
  const staff = user?.role === 'staff'
  return (
    <html lang="en">
      <body>
        <PotLight />
        <a className="skip" href="#main">Skip to content</a>
        {studio.isDemo && user && (
          <div className="demo-bar">
            <p>Your private demo, kept for 24 hours. You are <strong>{staff ? 'the studio' : 'a student'}</strong>.</p>
            <ActionForm action={openDemo} fields={{ side: staff ? 'student' : 'staff' }}><Submit className="link">{staff ? 'Switch to a student' : 'Switch to the studio'}</Submit></ActionForm>
          </div>
        )}
        <header className="top">
          <Link href="/" className="brand">Kilnroom</Link>
          <nav aria-label="Main">
            <Link href="/#week">Classes</Link>
            {!studio.isDemo && !user && <Link href="/#demo">Try the demo</Link>}
            {user && !staff && <Link href="/my">My classes</Link>}
            {staff && <Link href="/office">Office</Link>}
            {user ? <form action={logout}><button className="link">{studio.isDemo ? 'Leave demo' : 'Log out'}</button></form> : <Link href="/login">Log in</Link>}
          </nav>
        </header>
        <main id="main">{children}</main>
        <footer className="foot">
          <p>Kilnroom is an invented studio. The people and prices are examples, and no one takes payment.</p>
          <p>A self-initiated project by <a href="https://github.com/shimadhq">shima dev</a></p>
        </footer>
      </body>
    </html>
  )
}
