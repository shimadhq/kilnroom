'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const PAGES = [['/office', 'Days'], ['/office/timetable', 'Weekly timetable'], ['/office/people', 'Students']]

export function OfficeNav() {
  const path = usePathname()
  const active = path.startsWith('/office/class') ? '/office' : path
  return <nav className="side" aria-label="Office">{PAGES.map(([href, name]) => <Link key={href} href={href} aria-current={active === href ? 'page' : undefined}>{name}</Link>)}</nav>
}
