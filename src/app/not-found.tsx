import Link from 'next/link'

export default function NotFound() {
  return <div className="lost"><h1>This shelf is empty</h1><p>The page does not exist, or you need to log in to see it.</p><Link className="button" href="/">See the classes</Link></div>
}
