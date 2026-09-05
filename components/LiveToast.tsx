'use client'
import { useState, useEffect } from 'react'

export interface ToastMessage {
  id: string
  title: string
  description?: string
  icon?: string
}

let toastListeners: Array<(toast: ToastMessage) => void> = []

export function showLiveToast(title: string, description?: string, icon: string = '⚡') {
  const toast: ToastMessage = {
    id: Math.random().toString(36).substring(2, 9),
    title,
    description,
    icon
  }
  toastListeners.forEach(listener => listener(toast))
}

// Luxe 2-tonige Apple/Slack-style notification chime
function playPingSound() {
  try {
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioContext) return

    const ctx = new AudioContext()
    const now = ctx.currentTime

    // Eerste harmonische noot (A5 = 880Hz) - Zacht en warm
    const osc1 = ctx.createOscillator()
    const gain1 = ctx.createGain()
    osc1.type = 'sine'
    osc1.frequency.setValueAtTime(880, now)
    gain1.gain.setValueAtTime(0, now)
    gain1.gain.linearRampToValueAtTime(0.12, now + 0.02)
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35)
    osc1.connect(gain1)
    gain1.connect(ctx.destination)

    // Tweede harmonische noot (C#6 = 1108.73Hz) - Vrolijke sprong kort daarna (+70ms)
    const osc2 = ctx.createOscillator()
    const gain2 = ctx.createGain()
    osc2.type = 'sine'
    osc2.frequency.setValueAtTime(1108.73, now + 0.07)
    gain2.gain.setValueAtTime(0, now + 0.07)
    gain2.gain.linearRampToValueAtTime(0.18, now + 0.09)
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.5)
    osc2.connect(gain2)
    gain2.connect(ctx.destination)

    osc1.start(now)
    osc1.stop(now + 0.35)

    osc2.start(now + 0.07)
    osc2.stop(now + 0.5)
  } catch (e) {
    // Negeer als audio nog niet is toegestaan door browser wisselwerking
  }
}

export default function LiveToast() {
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  useEffect(() => {
    const handleNewToast = (newToast: ToastMessage) => {
      // Speel ping geluid af
      playPingSound()

      setToasts(prev => [newToast, ...prev].slice(0, 3)) // Max 3 tegelijk

      // Verdwijn na 4 seconden
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== newToast.id))
      }, 4000)
    }

    toastListeners.push(handleNewToast)
    return () => {
      toastListeners = toastListeners.filter(l => l !== handleNewToast)
    }
  }, [])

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
