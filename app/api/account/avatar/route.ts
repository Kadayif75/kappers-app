import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { profilePhotoLimit, profilePhotoTypes } from '@/lib/profilePhoto'
import { limitPublicRequest } from '@/lib/publicRequestLimit'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }

function problem(error: string, status: number) {
  return Response.json({ error }, { status, headers })
}

async function avatar() {
  const { data: { user }, error } = await (await createClient()).auth.getUser()
  if (error || !user) return null
  // The bucket has no client access policies. Only the authenticated account's
  // fixed path is used, regardless of the request body or query string.
  return { files: createAdminClient().storage.from('profile-avatars'), key: `${user.id}/avatar.webp` }
}

function fromApp(request: Request) {
  const origin = request.headers.get('origin')
  const base = process.env.NEXT_PUBLIC_BASE_URL || ''
  return origin === new URL(request.url).origin || (URL.canParse(base) && origin === new URL(base).origin)
}

export async function GET() {
  const account = await avatar()
  if (!account) return problem('Log opnieuw in.', 401)
  // The object path stays fixed when a user replaces or removes their photo.
  const { data, error } = await account.files.download(account.key, { cacheNonce: randomUUID() }, { cache: 'no-store' })
  if (error || !data) return new Response(null, { status: 404, headers })
  return new Response(data, { headers: { ...headers, 'Content-Type': 'image/webp' } })
}

export async function PUT(request: Request) {
  if (!fromApp(request)) return problem('Ongeldige aanvraag.', 403)
  const account = await avatar()
  if (!account) return problem('Log opnieuw in.', 401)
  const type = request.headers.get('content-type') || ''
  if (!profilePhotoTypes.includes(type)) return problem('Gebruik een JPG-, PNG- of WebP-bestand.', 415)
  if (Number(request.headers.get('content-length')) > profilePhotoLimit) return problem('De foto is groter dan 2 MB.', 413)
  const limited = await limitPublicRequest(request, 'account-avatar', 24, 600)
  if (limited) return limited

  const input = await request.arrayBuffer().catch(() => null)
  if (!input?.byteLength) return problem('Selecteer een foto.', 400)
  if (input.byteLength > profilePhotoLimit) return problem('De foto is groter dan 2 MB.', 413)
  const bytes = Buffer.from(input)
  const matchingHeader = type === 'image/jpeg' ? bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
    : type === 'image/png' ? bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
      : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
  if (!matchingHeader) return problem('Gebruik een geldige JPG, PNG of WebP.', 415)

  let photo: Buffer
  try {
    const image = sharp(bytes, { limitInputPixels: 25_000_000 })
    const { format, pages } = await image.metadata()
    if (`image/${format}` !== type || (pages ?? 1) > 1) return problem('Gebruik een geldige, stilstaande JPG, PNG of WebP.', 415)
    photo = await image.autoOrient().resize(384, 384, { fit: 'cover', withoutEnlargement: true }).webp({ quality: 84 }).toBuffer()
  } catch {
    return problem('Deze afbeelding kan niet worden geopend of is te groot.', 400)
  }

  const { error } = await account.files.upload(account.key, photo, { contentType: 'image/webp', upsert: true, cacheControl: '0' })
  if (error) return problem('De profielfoto kon niet worden opgeslagen.', 503)
  return new Response(null, { status: 204, headers })
}

export async function DELETE(request: Request) {
  if (!fromApp(request)) return problem('Ongeldige aanvraag.', 403)
  const account = await avatar()
  if (!account) return problem('Log opnieuw in.', 401)
  const { error } = await account.files.remove([account.key])
  if (error) return problem('De profielfoto kon niet worden verwijderd.', 503)
  return new Response(null, { status: 204, headers })
}
