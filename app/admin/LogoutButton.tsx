'use client'

import { createClient } from '@/lib/supabase/client' 

export default function LogoutButton() {
  const supabase = createClient()

  const handleLogout = async () => {
    // 1. Meld de gebruiker af bij Supabase
    await supabase.auth.signOut()

    // 2. Forceer een harde redirect naar de loginpagina om caches te wissen
    window.location.href = '/login'
  }

  return (
    <button
      onClick={handleLogout}
      className="group flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-red-500 transition-all"
    >
      <span>Logout</span>
      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4 group-hover:translate-x-0.5 transition-transform">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15" />
      </svg>
    </button>
  )
}