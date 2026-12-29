'use client'
import { apiFetch } from '@/services/http'
import { Translated } from '@/components/LanguageProvider'

import Image from 'next/image'
import { useRef, useState } from 'react'
import { profilePhotoLimit, profilePhotoTypes, profilePhotoUrl } from '@/lib/profilePhoto'
import styles from './barbr.module.css'

export function AccountAvatar({ name, src, onPhoto }: { name: string; src: string | null; onPhoto?: (exists: boolean) => void }) {
  const [loaded, setLoaded] = useState(false)
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
  return <span className={styles.profileAvatar} aria-hidden="true">
    {initials}
    {src && <Image alt="" src={src} width={36} height={36} unoptimized data-loaded={loaded}
      onLoad={() => { setLoaded(true); onPhoto?.(true) }}
      onError={() => { setLoaded(false); onPhoto?.(false) }} />}
  </span>
}

export default function ProfilePhoto({ name, onChange }: { name: string; onChange?: (src: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [src, setSource] = useState<string | null>(profilePhotoUrl)
  const [hasPhoto, setHasPhoto] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function save(file?: File) {
    if (busy) return
    setError('')
    setNotice('')
    if (file && (!profilePhotoTypes.includes(file.type) || file.size > profilePhotoLimit)) {
      setError('Kies een JPG-, PNG- of WebP-bestand van maximaal 2 MB.')
      return
    }
    setBusy(true)
    try {
      const response = await apiFetch(profilePhotoUrl, { method: file ? 'PUT' : 'DELETE', body: file })
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        throw new Error(result?.error || 'Je profielfoto kon niet worden bijgewerkt.')
      }
      const newSource = file ? `${profilePhotoUrl}?v=${Date.now()}` : null
      setSource(newSource)
      onChange?.(newSource)
      setHasPhoto(Boolean(file))
      setNotice(file ? 'Profielfoto opgeslagen.' : 'Profielfoto verwijderd.')
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Je profielfoto kon niet worden bijgewerkt.')
    } finally {
      setBusy(false)
    }
  }

  return <div className={styles.profilePhoto}>
    <div className={styles.accountSettingRow}>
      <div className={styles.profilePhotoLabel}>
        <AccountAvatar key={src} name={name} src={src} onPhoto={setHasPhoto} />
        <div><strong><Translated value={"Profielfoto"} /></strong><small><Translated value={"JPG, PNG of WebP, maximaal 2 MB"} /></small></div>
      </div>
      <div className={styles.profilePhotoActions}>
        <input ref={input} type="file" accept={profilePhotoTypes.join(',')} hidden aria-label="Kies een profielfoto" disabled={busy}
          onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void save(file)
          }} />
        <button className={styles.accountBillingAction} type="button" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? 'Even geduld…' : hasPhoto ? 'Foto vervangen' : 'Foto uploaden'}
        </button>
        {hasPhoto && <button className={styles.accountLink} type="button" disabled={busy} onClick={() => void save()}>
          <Translated value={"Foto verwijderen"} />
        </button>}
      </div>
    </div>
    {error && <p className={styles.accountFormMessage} role="alert">{error}</p>}
    {notice && <p className={styles.accountFormMessage} role="status">{notice}</p>}
  </div>
}
