export function employeePhotoUrl(id: string, version: string | null | undefined, team = false) {
  if (!version) return undefined
  return `/api/employees/${id}/photo?v=${version}${team ? '&team=1' : ''}`
}
