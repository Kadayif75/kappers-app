export const widgetModes = ['website', 'system', 'light', 'dark'] as const
type WidgetMode = (typeof widgetModes)[number]

export type WidgetAppearance = {
  mode: WidgetMode
  background: string | null
  accent: string | null
  transparent: boolean
  radius: number
}

export const defaultWidgetAppearance: WidgetAppearance = {
  mode: 'website', background: null, accent: null, transparent: false, radius: 10,
}

export const widgetAppearanceColumns = 'mode,background,accent,transparent,radius'

export function widgetColor(value: unknown): string | null {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value.toLowerCase() : null
}

export function widgetMode(value: unknown): WidgetMode | null {
  return widgetModes.find(mode => mode === value) ?? null
}

export function widgetRadius(value: unknown): value is number {
  return Number.isInteger(value) && typeof value === 'number' && value >= 0 && value <= 24
}

type HostAppearance = {
  background: string | null
  text: string | null
  accent: string | null
  radius: number | null
  font: 'serif' | 'sans-serif'
}

export function readHostAppearance(value: unknown): HostAppearance | null {
  if (!value || typeof value !== 'object' || !('type' in value) || value.type !== 'barbr:widget:appearance') return null
  const { background, text, accent, radius, font } = value as Record<string, unknown>
  const safe = {
    background: widgetColor(background), text: widgetColor(text), accent: widgetColor(accent),
    radius: widgetRadius(radius) ? radius : null,
    font: font === 'serif' ? 'serif' as const : 'sans-serif' as const,
  }
  return safe.background || safe.text || safe.accent || safe.radius !== null ? safe : null
}

function luminance(color: string) {
  const channels = [1, 3, 5].map(index => {
    const channel = Number.parseInt(color.slice(index, index + 2), 16) / 255
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4
  })
  return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2]
}

function contrast(first: string, second: string) {
  const a = luminance(first)
  const b = luminance(second)
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05)
}

const contrastingInk = (color: string) => contrast('#ffffff', color) >= contrast('#000000', color) ? '#ffffff' : '#000000'

export function widgetStyle(appearance: WidgetAppearance, host: HostAppearance | null = null) {
  const site = appearance.mode === 'website' ? host : null
  const background = site?.background ?? appearance.background
  const accent = site?.accent ?? appearance.accent
  const text = background ? (site?.text && contrast(background, site.text) >= 4.5 ? site.text : contrastingInk(background)) : null
  const colorScheme = background ? (luminance(background) > .179 ? 'light' : 'dark')
    : appearance.mode === 'light' || appearance.mode === 'dark' ? appearance.mode : 'light dark'

  return {
    colorScheme,
    '--widget-bg': background ?? undefined,
    '--widget-ink': text ?? undefined,
    '--widget-radius': `${site?.radius ?? appearance.radius}px`,
    '--widget-font': site?.font,
    '--widget-accent': accent ?? undefined,
    '--widget-accent-ink': accent ? contrastingInk(accent) : undefined,
    '--widget-focus': accent && background && contrast(accent, background) < 3 ? text ?? undefined : undefined,
  }
}
