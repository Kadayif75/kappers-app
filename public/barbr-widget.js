(() => {
  const script = document.currentScript
  if (!script) return
  const origin = new URL(script.src).origin
  const ready = 'barbr:widget:ready'
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const pixel = canvas.getContext('2d', { willReadFrequently: true })

  function color(value) {
    if (!pixel || !value || !CSS.supports('color', value)) return null
    pixel.clearRect(0, 0, 1, 1)
    pixel.fillStyle = '#00000000'
    pixel.fillStyle = value
    pixel.fillRect(0, 0, 1, 1)
    const [red, green, blue, alpha] = pixel.getImageData(0, 0, 1, 1).data
    if (alpha !== 255) return null
    return '#' + [red, green, blue].map(channel => channel.toString(16).padStart(2, '0')).join('')
  }

  function appearance(frame) {
    const container = frame.parentElement
    const style = getComputedStyle(container)
    let background = null
    for (let element = container; element && !background; element = element.parentElement) {
      background = color(getComputedStyle(element).backgroundColor)
    }
    const button = container.querySelector('[data-barbr-accent], .btn-primary, .wp-element-button')
      ?? document.querySelector('[data-barbr-accent], .btn-primary, .wp-element-button')
    const buttonStyle = button ? getComputedStyle(button) : null
    const accent = color(style.getPropertyValue('--barbr-widget-accent').trim())
      ?? color(buttonStyle?.backgroundColor)
      ?? color(style.getPropertyValue('--color-primary').trim())
      ?? color(style.getPropertyValue('--accent').trim())
      ?? color(style.accentColor)
    const corners = Number.parseFloat(buttonStyle?.borderTopLeftRadius ?? style.borderTopLeftRadius)
    return {
      type: 'barbr:widget:appearance', background, text: color(style.color), accent,
      radius: corners > 0 ? Math.min(24, Math.round(corners)) : null,
      font: /(?:^|,\s*)serif\s*$/i.test(style.fontFamily) ? 'serif' : 'sans-serif',
    }
  }

  function start() {
    const frames = Array.from(document.querySelectorAll('iframe[data-barbr-widget]')).filter(frame => {
      if (frame.dataset.barbrWidget === 'ready') return false
      if (!frame.src) return false
      const url = new URL(frame.src)
      return url.origin === origin && /^\/embed\/id\/[^/]+$/.test(url.pathname)
    })
    if (!frames.length) return
    const send = frame => frame.contentWindow?.postMessage(appearance(frame), origin)
    const sync = () => frames.forEach(send)
    window.addEventListener('message', event => {
      if (event.origin !== origin || event.data?.type !== ready) return
      const frame = frames.find(candidate => candidate.contentWindow === event.source)
      if (frame) send(frame)
    })
    const observer = new MutationObserver(sync)
    for (const frame of frames) {
      frame.dataset.barbrWidget = 'ready'
      frame.addEventListener('load', () => send(frame))
      for (let element = frame.parentElement; element; element = element.parentElement) {
        observer.observe(element, { attributes: true })
      }
    }
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', sync)
    sync()
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true })
  else start()
})()
