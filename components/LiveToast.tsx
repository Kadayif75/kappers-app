'use client'
import { useState, useEffect } from 'react'
import { playNotificationSound } from '@/lib/notificationSound'
import { loadSoundPreference } from '@/services/workspace'

export interface ToastMessage {
  id: string
  title: string
  description?: string
  icon?: string
}

let toastListeners: Array<(toast: ToastMessage) => void> = []

export function subscribeToLiveToasts(listener: (toast: ToastMessage) => void) {
  toastListeners.push(listener)
  return () => {
    toastListeners = toastListeners.filter(current => current !== listener)
  }
}

export function showLiveToast(title: string, description?: string, icon: string = '⚡') {
  const toast: ToastMessage = {
    id: Math.random().toString(36).substring(2, 9),
    title,
    description,
    icon
  }
  toastListeners.forEach(listener => listener(toast))
}

export default function LiveToast({ salonId }: { salonId?: string }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>()
    let active = true
    const handleNewToast = (newToast: ToastMessage) => {
      if (salonId && (newToast.title === 'Nieuwe afspraak' || newToast.title === 'Nieuwe afspraak!')) {
        void loadSoundPreference(salonId).then(preference => {
          if (active && preference.destination === 'dashboard') return playNotificationSound(preference.sound)
        }).catch(() => undefined)
      } else {
        void playNotificationSound().catch(() => undefined)
      }

      setToasts(prev => [newToast, ...prev].slice(0, 3)) // Max 3 tegelijk

      // Verdwijn na 4 seconden
      const timer = setTimeout(() => {
        timers.delete(timer)
        setToasts(prev => prev.filter(t => t.id !== newToast.id))
      }, 4000)
      timers.add(timer)
    }

    const unsubscribe = subscribeToLiveToasts(handleNewToast)
    return () => {
      active = false
      unsubscribe()
      timers.forEach(timer => clearTimeout(timer))
    }
  }, [salonId])

  if (toasts.length === 0) return null

  return (
    <div className="fixed top-6 right-6 z-[9999] flex flex-col gap-2 pointer-events-none max-w-sm w-full">
      {toasts.map(t => (
        <div
          key={t.id}
          className="bg-black/90 backdrop-blur-md text-white px-4 py-3.5 rounded-2xl shadow-2xl border border-white/10 flex items-center gap-3.5 animate-in slide-in-from-top-3 fade-in duration-300 pointer-events-auto"
        >
          <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-sm shrink-0">
            {t.icon}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black italic uppercase tracking-wider text-white truncate">
                {t.title}
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
            </div>
            {t.description && (
              <p className="text-[11px] text-slate-300 truncate font-medium mt-0.5">
                {t.description}
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
