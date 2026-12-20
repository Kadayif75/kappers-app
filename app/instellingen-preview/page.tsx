import { redirect } from 'next/navigation'
import { settingsSection } from '../admin/instellingen/sections'

export default async function SettingsPreview({ searchParams }: { searchParams: Promise<{tab?: string}> }) {
  redirect(`/admin/instellingen?tab=${settingsSection((await searchParams).tab)}`)
}
