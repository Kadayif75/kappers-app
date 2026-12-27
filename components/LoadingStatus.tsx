import type { ReactNode } from 'react'

export default function LoadingStatus({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p role="status" className={className ? `loading-status ${className}` : 'loading-status'}>
      <span className="loading-spinner" aria-hidden="true" />
      {children}
    </p>
  )
}
