import type { Metadata } from 'next'
import { OfficeNav } from '@/components/OfficeNav'
import { requireStaff } from '@/lib/auth'

export const metadata: Metadata = { title: 'Office', robots: { index: false } }

export default async function OfficeLayout({ children }: { children: React.ReactNode }) {
  await requireStaff()
  return <div className="office"><OfficeNav /><div className="desk-area">{children}</div></div>
}
