'use client'

import { LogOut } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import styles from './barbr.module.css'
import { useLanguage } from '@/components/LanguageProvider'
import { accountLanguage } from './menuLanguage'

export default function LogoutButton() {
  const { language } = useLanguage()
  const supabase = createClient()

  const handleLogout = async () => {
    // 1. Meld de gebruiker af bij Supabase
    await supabase.auth.signOut()

    // 2. Forceer een harde redirect naar de loginpagina om caches te wissen
    window.location.href = '/login'
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      className={`${styles.accountItem} ${styles.signOut}`}
    >
      <LogOut size={16} aria-hidden="true" /> {accountLanguage[language].logout}
    </button>
  )
}
