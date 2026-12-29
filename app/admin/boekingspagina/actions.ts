'use server'

import { revalidatePath } from 'next/cache'
import { embedOrigin } from '@/lib/embedPolicy'
import { management } from '@/lib/supabase/management'
import { createClient } from '@/lib/supabase/server'
import { widgetColor, widgetMode, widgetRadius } from '@/lib/widgetAppearance'

export async function saveEmbedOrigins(salonId: string, form: FormData) {
  const { ownedSalonIds } = await management()
  if (!ownedSalonIds.includes(salonId)) return 'Alleen de saloneigenaar kan websites toestaan.'

  const list = form.get('origins')
  if (typeof list !== 'string' || list.length > 3000) return 'Vul maximaal tien website-adressen in.'
  const values = list.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  if (values.length > 10) return 'Vul maximaal tien website-adressen in.'
  const origins: string[] = []
  for (const value of values) {
    const origin = embedOrigin(value, process.env.NODE_ENV === 'development')
    if (!origin) return 'Gebruik een HTTPS-websiteadres zonder pad, bijvoorbeeld https://www.jesalon.nl.'
    origins.push(origin)
  }

  const db = await createClient()
  const { error } = await db.from('salon_embed_policies').upsert({ salon_id: salonId, origins: [...new Set(origins)] })
  if (error) return 'De toegestane websites konden niet worden opgeslagen. Probeer het opnieuw.'
  revalidatePath('/admin/boekingspagina')
  return null
}

export async function saveWidgetAppearance(salonId: string, form: FormData) {
  const { ownedSalonIds } = await management()
  if (!ownedSalonIds.includes(salonId)) return 'Alleen de saloneigenaar kan het widgetthema wijzigen.'

  const mode = widgetMode(form.get('mode'))
  const background = form.get('background')
  const accent = form.get('accent')
  const radiusField = form.get('radius')
  const radius = typeof radiusField === 'string' && /^\d{1,2}$/.test(radiusField) ? Number(radiusField) : null
  if (!mode || (background !== '' && !widgetColor(background)) || (accent !== '' && !widgetColor(accent)) || !widgetRadius(radius)) {
    return 'Controleer de kleuren en hoekafronding van de widget.'
  }

  const db = await createClient()
  const { error } = await db.from('salon_widget_appearance').upsert({
    salon_id: salonId, mode, background: widgetColor(background), accent: widgetColor(accent),
    transparent: form.get('transparent') === 'on', radius,
  })
  if (error) return 'Het widgetthema kon niet worden opgeslagen. Probeer het opnieuw.'
  revalidatePath('/admin/boekingspagina')
  return null
}
