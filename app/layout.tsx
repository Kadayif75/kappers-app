import './globals.css' // CHECK DIT PAD!

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body className="antialiased font-sans">
        {children}
      </body>
    </html>
  )
}