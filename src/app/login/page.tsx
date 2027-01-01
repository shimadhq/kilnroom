import type { Metadata } from 'next'
import { Account } from '@/components/Account'

export const metadata: Metadata = { title: 'Log in' }

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  return <Account mode="login" next={typeof next === 'string' ? next : undefined} />
}
