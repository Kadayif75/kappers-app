import styles from './barbr.module.css'

export default function Loading() {
  return (
    <div className={styles.pageLoading} role="status">
      <span className={styles.pageLoadingBar} aria-hidden="true" />
      Pagina laden…
    </div>
  )
}
