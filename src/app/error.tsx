'use client'

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="lost"><h1>Something cracked</h1><p>The page could not load. Your bookings are safe.</p><button className="button" onClick={reset}>Try again</button></div>
}
