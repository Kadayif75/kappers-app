'use client'

import { LogOut } from 'lucide-react'
import { signOutAccount } from '@/services/accountAuth'
import styles from './barbr.module.css'
import { useLanguage } from '@/components/LanguageProvider'
import { accountLanguage } from './menuLanguage'

export default function LogoutButton() {
  const { language } = useLanguage()

  const handleLogout = async () => {
    await signOutAccount()

    // A hard redirect clears the cached account and salon state.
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
