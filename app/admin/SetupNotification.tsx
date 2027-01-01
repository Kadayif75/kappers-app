'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type NotificationArea = { element: HTMLDivElement | null; close: () => void }

export const SetupNotificationArea = createContext<NotificationArea | null>(null)

export default function SetupNotification({ children }: { children: ReactNode }) {
  const area = useContext(SetupNotificationArea)
  if (!area?.element) return null

  return createPortal(
    <div onClick={event => {
      if (event.target instanceof Element && event.target.closest('a')) area.close()
    }}>{children}</div>,
    area.element,
  )
}
