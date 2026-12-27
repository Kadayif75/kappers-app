import './globals.css'
import Script from 'next/script'
import VercelTelemetry from './VercelTelemetry'
import { LanguageProvider } from '@/components/LanguageProvider'
import { serverLanguage } from '@/lib/serverLanguage'
import { textDirection } from '@/lib/language'

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const initialLanguage = await serverLanguage()
  return (
    <html lang={initialLanguage.language} dir={textDirection(initialLanguage.language)} suppressHydrationWarning>
      <body className="antialiased font-sans" suppressHydrationWarning>
        <Script id="barbr-theme" strategy="beforeInteractive">{`
          try {
            const theme = localStorage.getItem('barbr-theme');
            if (theme === 'dark' || theme === 'light' || theme === 'system') {
              document.documentElement.dataset.theme = theme;
            }
          } catch {}
        `}</Script>
        <LanguageProvider initial={initialLanguage} root>{children}</LanguageProvider>
        <VercelTelemetry />
      </body>
    </html>
  )
}
