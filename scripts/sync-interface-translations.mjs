import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import ts from 'typescript'

const api = 'https://translation.googleapis.com/language/translate/v2'
const publicDirectory = join('public', 'barbr-translations')
const cacheDirectory = join('.next', 'cache', 'barbr-translations')
const flags = new Set(process.argv.slice(2))
const key = process.env.GOOGLE_TRANSLATION_API_KEY?.trim()
const sourceLanguage = 'nl'
const localePattern = /^[a-z]{2,3}(?:-[a-zd]{2,8}){0,3}$/i
const visibleProps = new Set(['aria-label', 'description', 'hint', 'label', 'note', 'placeholder', 'submitLabel', 'text', 'title'])

async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  return (await Promise.all(entries.map(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return files(path)
    return /\.(?:ts|tsx)$/.test(path) ? [path] : []
  }))).flat()
}

function literal(node) {
  if (!node) return null
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text
  if (ts.isJsxExpression(node)) return literal(node.expression)
  return null
}

function objectExpression(node) {
  while (node && (ts.isAsExpression(node) || ts.isSatisfiesExpression(node))) node = node.expression
  return node && ts.isObjectLiteralExpression(node) ? node : null
}

async function sourceMessages() {
  const messages = new Set()
  function add(value) {
    const text = value?.trim()
    if (text && /\p{L}{2}/u.test(text) && !/^(?:https?:|\/|#)/.test(text)) messages.add(text)
  }
  const sources = [...await files('app'), ...await files('components'), ...await files('lib')]
  function collectObject(object) {
    for (const property of object.properties) {
      if (!ts.isPropertyAssignment(property)) continue
      add(literal(property.initializer))
      const child = objectExpression(property.initializer)
      if (child) collectObject(child)
    }
  }
  await Promise.all(sources.map(async file => {
    const source = ts.createSourceFile(file, await readFile(file, 'utf8'), ts.ScriptTarget.Latest, true)
    function visit(node) {
      if (ts.isJsxAttribute(node)) {
        const name = node.name.getText(source)
        const tag = node.parent.parent.tagName.getText(source)
        if (visibleProps.has(name) || (name === 'value' && tag === 'Translated')) add(literal(node.initializer))
      }
      if (ts.isCallExpression(node) && node.expression.getText(source) === 'translate') add(literal(node.arguments[0]))
      if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'nl' &&
          /(?:bookingCopy|authCopy)\.ts$/.test(file) && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
        collectObject(node.initializer)
      }
      if (ts.isVariableDeclaration(node)) {
        const name = node.name.getText(source)
        const object = objectExpression(node.initializer)
        if (object && name === 'sections' && /instellingen[\\/]sections\.ts$/.test(file)) collectObject(object)
        if (object && ['menuLanguage', 'accountLanguage', 'words'].includes(name)) {
          const dutch = object.properties.find(property => ts.isPropertyAssignment(property) && property.name.getText(source) === 'nl')
          const copy = dutch && objectExpression(dutch.initializer)
          if (copy) collectObject(copy)
        }
      }
      if (ts.isPropertyAssignment(node) && visibleProps.has(node.name.getText(source))) add(literal(node.initializer))
      ts.forEachChild(node, visit)
    }
    visit(source)
  }))
  return [...messages].sort()
}

async function google(path, request = {}) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetch(api + path, {
      ...request, headers: { 'X-Goog-Api-Key': key, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(30_000),
    })
    if (response.ok) return response.json()
    if (attempt === 3 || (response.status !== 429 && response.status < 500)) {
      throw new Error(`Cloud Translation returned HTTP ${response.status}.`)
    }
    await new Promise(resolve => setTimeout(resolve, 750 * 2 ** attempt))
  }
}

async function writeAtomic(file, value) {
  const temporary = file + '.tmp'
  await writeFile(temporary, JSON.stringify(value))
  await rename(temporary, file)
}

function decode(text) {
  return text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (original, entity) => {
    const names = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
    if (Object.hasOwn(names, entity)) return names[entity]
    const point = entity[1]?.toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1))
    return point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : original
  })
}

async function sync(messages) {
  const result = await google('/languages?model=nmt')
  const supported = result.data.languages.flatMap(({ language }) => {
    const code = language.toLowerCase()
    return localePattern.test(code) && code !== sourceLanguage ? [{ code, language }] : []
  })
  const targets = [...new Map(supported.map(item => [item.code, item])).values()]
  if (!targets.length) throw new Error('Cloud Translation returned no usable target languages.')
  await mkdir(cacheDirectory, { recursive: true })
  await mkdir(publicDirectory, { recursive: true })
  const manifest = {}
  let pending = 0
  const totalCharacters = messages.reduce((total, message) => total + Array.from(message).length, 0)
  if (flags.has('--preview')) {
    console.log(`${messages.length} interface strings for ${targets.length} target languages, up to ${totalCharacters * targets.length} characters before caching.`)
    return
  }
  console.log(`Syncing ${messages.length} interface strings for ${targets.length} target languages.`)
  async function worker() {
    for (let index = pending++; index < targets.length; index = pending++) {
      const { code, language } = targets[index]
      const cache = join(cacheDirectory, code + '.json')
      const previous = existsSync(cache) ? JSON.parse(await readFile(cache, 'utf8')) : {}
      const current = Object.fromEntries(messages.filter(message => Object.hasOwn(previous, message)).map(message => [message, previous[message]]))
      const missing = messages.filter(message => !Object.hasOwn(current, message))
      for (let offset = 0; offset < missing.length; offset += 40) {
        const q = missing.slice(offset, offset + 40)
        const data = await google('', { method: 'POST', body: JSON.stringify({ q, source: sourceLanguage, target: language, format: 'text', model: 'nmt' }) })
        const translations = data.data.translations
        if (translations.length !== q.length || translations.some(item => typeof item.translatedText !== 'string' || !item.translatedText.trim())) {
          throw new Error(`Cloud Translation returned an incomplete batch for ${code}.`)
        }
        q.forEach((source, i) => { current[source] = decode(translations[i].translatedText) })
        await writeAtomic(cache, current)
      }
      const ordered = Object.fromEntries(messages.map(message => [message, current[message]]))
      const hash = createHash('sha256').update(JSON.stringify(ordered)).digest('hex').slice(0, 12)
      const file = `${code}-${hash}.json`
      await writeAtomic(join(publicDirectory, file), ordered)
      let name = code
      try { name = new Intl.DisplayNames([language], { type: 'language' }).of(language) ?? code } catch {}
      manifest[code] = { name, file }
    }
  }
  await Promise.all(Array.from({ length: Math.min(5, targets.length) }, worker))
  await writeAtomic(join(publicDirectory, 'manifest.json'), Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b))))
  console.log(`Published ${targets.length} build-time interface catalogs.`)
}

if (flags.has('--list')) {
  for (const [index, message] of (await sourceMessages()).entries()) console.log(`${index + 1}. ${message}`)
} else if (flags.has('--count')) {
  const messages = await sourceMessages()
  console.log(`${messages.length} fixed interface messages, ${messages.reduce((total, message) => total + Array.from(message).length, 0)} source characters.`)
} else if (key) {
  await sync(await sourceMessages())
} else if (!flags.has('--if-configured')) {
  console.error('Set GOOGLE_TRANSLATION_API_KEY before updating the interface catalogs.')
  process.exitCode = 1
}
