import './globals.css'
import VercelTelemetry from './VercelTelemetry'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl" suppressHydrationWarning>
      <body className="antialiased font-sans" suppressHydrationWarning>
        {children}
        <VercelTelemetry />
      </body>
    </html>
  )
}
