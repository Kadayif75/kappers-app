import { useSyncExternalStore } from 'react'

export type Theme = 'dark' | 'light' | 'system'
const key = 'barbr-theme'

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  try { localStorage.setItem(key, theme) } catch { /* The current page still uses the selected theme. */ }
  window.dispatchEvent(new Event('barbr-theme-change'))
}

function subscribe(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key !== key) return
    const theme = event.newValue
    document.documentElement.dataset.theme = theme === 'light' || theme === 'system' ? theme : 'dark'
    onChange()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener('barbr-theme-change', onChange)
  const system = window.matchMedia('(prefers-color-scheme: light)')
  system.addEventListener('change', onChange)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('barbr-theme-change', onChange)
    system.removeEventListener('change', onChange)
  }
}

export function useTheme() {
  return useSyncExternalStore(subscribe, () => {
    const theme = document.documentElement.dataset.theme
    return theme === 'light' || theme === 'dark' || theme === 'system' ? theme : null
  }, () => null)
}

export function useLightTheme() {
  return useSyncExternalStore(subscribe, () => {
    const theme = document.documentElement.dataset.theme
    return theme === 'light' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: light)').matches)
  }, () => false)
}
