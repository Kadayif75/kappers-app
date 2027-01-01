'use client'

import { ArrowUpRight, CalendarPlus, Download, Share2, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { BookingReceipt } from '@/services/bookingService'
import { Translated, useLanguage } from './LanguageProvider'
import ui from './booking.module.css'

const filename = 'barbr-afspraak.ics'
const mime = 'text/calendar'

function providerLinks(title: string, address: string | undefined, timing?: BookingReceipt['calendarTiming']) {
  if (!timing) return []
  const { start, end } = timing
  const compact = (value: string) => value.replace(/[-:]|\.\d{3}/g, '')
  const google = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: compact(start) + '/' + compact(end) })
  const outlook = new URLSearchParams({ path: '/calendar/action/compose', rru: 'addevent', subject: title, startdt: start, enddt: end })
  if (address) {
    google.set('location', address)
    outlook.set('location', address)
  }
  return [
    { name: 'Google Agenda', href: 'https://calendar.google.com/calendar/render?' + google },
    { name: 'Outlook', href: 'https://outlook.live.com/calendar/0/deeplink/compose?' + outlook },
    { name: 'Outlook voor werk of school', href: 'https://outlook.office.com/calendar/0/deeplink/compose?' + outlook },
  ]
}

export default function BookingCalendarOptions({ title, address, path, timing, embedded }: {
  title: string
  address?: string
  path: string
  timing?: BookingReceipt['calendarTiming']
  embedded: boolean
}) {
  const { translate } = useLanguage()
  const heading = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [opened, setOpened] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [shareFailed, setShareFailed] = useState(false)

  useEffect(() => {
    if (!opened || typeof navigator.share !== 'function' ||
      !navigator.canShare?.({ files: [new File(['BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n'], filename, { type: mime })] })) return

    const controller = new AbortController()
    async function prepareShare() {
      try {
        const response = await fetch(path, { cache: 'no-store', signal: controller.signal })
        if (!response.ok || !response.headers.get('content-type')?.startsWith(mime)) return
        const calendar = new File([await response.blob()], filename, { type: mime })
        if (!controller.signal.aborted && navigator.canShare({ files: [calendar] })) setFile(calendar)
      } catch {
        // The download and provider links remain available.
      }
    }
    void prepareShare()
    return () => controller.abort()
  }, [opened, path])

  async function shareFile() {
    if (!file) return
    setShareFailed(false)
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setShareFailed(true)
    }
  }

  return <>
    <button type="button" aria-haspopup="dialog" className={`${ui.primary} ${ui.calendarButton}`} onClick={() => {
      dialog.current?.showModal()
      setOpened(true)
    }}>
      <CalendarPlus size={17} aria-hidden="true" /><Translated value="Zet in je agenda" />
    </button>
    <dialog ref={dialog} className={ui.calendarDialog} aria-labelledby={heading} onClose={() => {
      setOpened(false)
      setShareFailed(false)
    }}>
      <header className={ui.calendarDialogHeader}>
        <h2 id={heading}><Translated value="Kies je agenda" /></h2>
        <form method="dialog">
          <button type="submit" className={ui.calendarDialogClose} aria-label={translate('Sluiten')}><X size={18} aria-hidden="true" /></button>
        </form>
      </header>
      <div className={ui.calendarLinks}>
        {providerLinks(title, address, timing).map(({ name, href }) =>
          <a key={name} href={href} target="_blank" rel="noopener noreferrer">
            <Translated value={name} /><ArrowUpRight size={16} aria-hidden="true" />
          </a>
        )}
        <a href={path} target={embedded ? '_blank' : undefined} rel={embedded ? 'noopener noreferrer' : undefined}>
          <Translated value="Apple Agenda of een andere app (.ics)" /><Download size={16} aria-hidden="true" />
        </a>
        {file && <button type="button" onClick={() => void shareFile()}>
          <Translated value="Open het deelmenu van je toestel" /><Share2 size={16} aria-hidden="true" />
        </button>}
      </div>
      {shareFailed && <p className={ui.calendarShareError} role="status">
        <Translated value="Delen lukt niet. Kies een agenda of download het agendabestand." />
      </p>}
    </dialog>
  </>
}
