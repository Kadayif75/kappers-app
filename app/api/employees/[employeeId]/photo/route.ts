import { decodeEmployeePortrait } from '@/lib/employeePortrait'
import { isId } from '@/lib/inputValidation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

const cacheHeaders = { 'Cache-Control': 'private, no-store' }

export async function GET(request: Request, { params }: RouteContext<'/api/employees/[employeeId]/photo'>) {
  const { employeeId } = await params
  if (!isId(employeeId)) return new Response(null, { status: 404, headers: cacheHeaders })

  const team = new URL(request.url).searchParams.get('team') === '1'
  // The team query uses the visitor's session and the employees table's row-level policies.
  const result = team
    ? await (await createClient()).from('employees').select('photo').eq('id', employeeId).maybeSingle()
    : await createAdminClient().from('employees').select('photo,salons!inner(platform_archived_at)')
      .eq('id', employeeId).eq('is_active', true).eq('shown_on_page', true)
      .is('salons.platform_archived_at', null).maybeSingle()
  const portrait = decodeEmployeePortrait(result.data?.photo)
  if (!portrait) return new Response(null, { status: 404, headers: cacheHeaders })

  return new Response(new Uint8Array(portrait.data), {
    headers: { ...cacheHeaders, 'Content-Type': portrait.contentType, 'X-Content-Type-Options': 'nosniff' },
  })
}
