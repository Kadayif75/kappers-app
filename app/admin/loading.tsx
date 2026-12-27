import { Translated } from '@/components/LanguageProvider'
import LoadingStatus from '@/components/LoadingStatus'

export default function Loading() {
  return <LoadingStatus className="page-loading"><Translated value={"Pagina laden…"} /></LoadingStatus>
}
