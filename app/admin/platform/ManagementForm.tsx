'use client'
import { Translated } from '@/components/LanguageProvider'

import { useActionState, useState, type ReactNode } from 'react'
import type { PlatformActionResult } from './activity'
import styles from './platform.module.css'

export default function ManagementForm({ action, children, label, secondary, operation, destructive = false }: {
  action: (previous: PlatformActionResult, form: FormData) => Promise<PlatformActionResult>
  children?: ReactNode
  label: string
  secondary?: { text: string; operation: string }
  operation?: string
  destructive?: boolean
}) {
  const [result, submit, pending] = useActionState(action, {})
  const [copyStatus, setCopyStatus] = useState('')

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setCopyStatus('Betaallink gekopieerd.')
    } catch {
      setCopyStatus('Kopiëren is niet gelukt. Selecteer de link om hem te kopiëren.')
    }
  }

  return <form className={styles.managementForm} action={submit}>
    <fieldset disabled={pending}>
      {children}
      <div className={styles.manageActions}>
        <button type="submit" className={destructive ? `button ${styles.dangerButton}` : 'button button-primary'}
          name={operation ? 'operation' : undefined} value={operation}>
          {pending ? 'Bezig…' : label}
        </button>
        {secondary && <button type="submit" className="button" name="operation" value={secondary.operation}>{secondary.text}</button>}
      </div>
    </fieldset>
    {result.error && <p role="alert">{result.error}</p>}
    {result.message && <p role="status">{result.message}</p>}
    {result.url && <div className={styles.checkoutLink}>
      <label><Translated value={"Stripe-betaallink"} /><input readOnly value={result.url} onFocus={event => event.currentTarget.select()} /></label>
      <button type="button" className="button" onClick={() => void copyLink(result.url!)}><Translated value={"Kopieer betaallink"} /></button>
      {copyStatus && <p role="status">{copyStatus}</p>}
    </div>}
  </form>
}
