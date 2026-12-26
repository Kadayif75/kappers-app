export default function LoadingStatus({ children, className }: { children: string; className?: string }) {
  return (
    <p role="status" className={className ? `loading-status ${className}` : 'loading-status'}>
      <span className="loading-spinner" aria-hidden="true" />
      {children}
    </p>
  )
}
