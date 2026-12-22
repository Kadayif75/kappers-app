import './globals.css'
import Script from 'next/script'
import VercelTelemetry from './VercelTelemetry'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl" suppressHydrationWarning>
      <body className="antialiased font-sans" suppressHydrationWarning>
        <Script id="barbr-theme" strategy="beforeInteractive">{`
          try {
            const theme = localStorage.getItem('barbr-theme');
            if (theme === 'dark' || theme === 'light' || theme === 'system') {
              document.documentElement.dataset.theme = theme;
            }
          } catch {}
        `}</Script>
        {children}
        <VercelTelemetry />
      </body>
    </html>
  )
}
