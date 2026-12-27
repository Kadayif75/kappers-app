import { readLanguagePreference } from './language'

export function readAccountPreferences(metadata: { [key: string]: unknown } | undefined) {
  const theme = metadata?.barbr_theme
  return {
    language: readLanguagePreference(metadata?.barbr_language),
    startPage: metadata?.barbr_start_page === 'agenda' ? 'agenda' : 'dashboard',
    notifications: metadata?.barbr_dashboard_notifications !== false,
    theme: theme === 'light' || theme === 'system' ? theme : 'dark',
    hasSavedTheme: theme === 'dark' || theme === 'light' || theme === 'system',
  } as const
}

export type AccountPreferences = ReturnType<typeof readAccountPreferences>
