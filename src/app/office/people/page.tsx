import { requireStaff } from '@/lib/auth'
import { people } from '@/lib/queries'

export default async function People({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { studio } = await requireStaff()
  const { q } = await searchParams
  const search = typeof q === 'string' ? q.trim().slice(0, 80) : ''
  const list = await people(studio.id, search)
  return (
    <>
      <h1>{list.length === 1 ? '1 student' : `${list.length} students`}{search && ` called “${search}”`}</h1>
      <form className="search" role="search"><label>Find by name<input name="q" type="search" defaultValue={search} /></label><button className="button">Find</button></form>
      {!list.length ? <p className="empty">No one matches. Check the spelling or clear the search.</p> : (
        <table>
          <thead><tr><th scope="col">Name</th><th scope="col">Booked</th><th scope="col">Came</th><th scope="col">Missed</th></tr></thead>
          <tbody>{list.map((p) => <tr key={p.id}><th scope="row">{p.name}<span>{p.email}</span></th><td>{p.coming}</td><td>{p.came}</td><td>{p.missed}</td></tr>)}</tbody>
        </table>
      )}
    </>
  )
}
