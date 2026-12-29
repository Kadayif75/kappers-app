import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultWidgetAppearance, readHostAppearance, widgetStyle } from '../lib/widgetAppearance.ts'

test('widget accepts a bounded palette and rejects arbitrary CSS from the parent', () => {
  assert.equal(readHostAppearance({ type: 'other', background: '#ffffff' }), null)
  assert.equal(readHostAppearance({ type: 'barbr:widget:appearance', accent: 'url(https://example.com/pixel)', radius: 300 }), null)
  const host = readHostAppearance({ type: 'barbr:widget:appearance', background: '#FAFAFA', text: '#ffffff', accent: '#222222', radius: 18 })
  const style = widgetStyle(defaultWidgetAppearance, host)
  assert.equal(style['--widget-bg'], '#fafafa')
  assert.equal(style['--widget-ink'], '#000000')
  assert.equal(style['--widget-accent-ink'], '#ffffff')
  assert.equal(style['--widget-radius'], '18px')
})

test('manual theme overrides the host and the saved palette fills missing website colours', () => {
  const host = readHostAppearance({ type: 'barbr:widget:appearance', accent: '#183566' })
  const appearance = { ...defaultWidgetAppearance, mode: 'light', background: '#eeeeee', accent: '#990011' }
  assert.equal(widgetStyle(appearance, host)['--widget-accent'], '#990011')
  const style = widgetStyle({ ...appearance, mode: 'website' }, host)
  assert.equal(style['--widget-accent'], '#183566')
  assert.equal(style['--widget-bg'], '#eeeeee')
})
