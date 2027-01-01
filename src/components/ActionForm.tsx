'use client'

import { useActionState, useEffect, useRef, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import type { State } from '@/app/actions'

interface Props { action: (state: State, form: FormData) => Promise<State>; fields?: Record<string, string | number>; className?: string; children: ReactNode }

/** A form that works before JavaScript loads and shows the server's answer next to the button. */
export function ActionForm({ action, fields = {}, className, children }: Props) {
  const [state, run] = useActionState(action, undefined)
  const form = useRef<HTMLFormElement>(null)
  const typed = useRef<FormData>(null)
  // React clears a form after its action. When the server found a mistake, put back what was typed.
  useEffect(() => {
    if (!state?.error || !typed.current) return
    for (const [name, value] of typed.current) {
      const field = form.current?.elements.namedItem(name)
      if ((field instanceof HTMLInputElement || field instanceof HTMLSelectElement) && typeof value === 'string') field.value = value
    }
  }, [state])
  return (
    <form ref={form} action={run} onSubmit={(e) => { typed.current = new FormData(e.currentTarget) }} className={className}>
      {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {children}
      <p className={state?.error ? 'answer error' : 'answer'} role={state?.error ? 'alert' : 'status'}>{state?.error ?? state?.done}</p>
    </form>
  )
}

export function Submit({ children, className = 'button', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus()
  return <button type="submit" className={className} aria-disabled={pending} onClick={(e) => { if (pending) e.preventDefault() }} {...rest}>{children}</button>
}
