import styles from './platform.module.css'

export default function PlatformPending({ label = 'Platformgegevens laden…', id }: { label?: string; id?: string }) {
  return <div id={id} className={`panel ${styles.pending}`} role="status">
    <span className={styles.pendingIndicator} aria-hidden="true" />
    {label}
  </div>
}
