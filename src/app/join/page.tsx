import type { Metadata } from 'next'
import { Account } from '@/components/Account'

export const metadata: Metadata = { title: 'Make an account' }

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  return <Account mode="join" next={typeof next === 'string' ? next : undefined} />
}
