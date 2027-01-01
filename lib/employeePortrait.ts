import 'server-only'

export function decodeEmployeePortrait(photo: unknown) {
  if (typeof photo !== 'string' || photo.length > 700000) return null
  const image = /^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(photo)
  if (!image) return null
  const data = Buffer.from(image[2], 'base64')
  const valid = image[1] === 'jpeg'
    ? data[0] === 255 && data[1] === 216 && data[2] === 255
    : data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP'
  return valid ? { data, contentType: `image/${image[1]}` } : null
}
