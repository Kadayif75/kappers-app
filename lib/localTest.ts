import 'server-only'

export function isLocalTest() {
  return process.env.NODE_ENV === 'development' && process.env.BARBR_LOCAL_TEST === '1' &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === 'http://127.0.0.1:54321'
}
