/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
// Every literal t('…') in the app must have a Tamil entry, and every entry
// must still be used, so the dictionary never drifts from the screens.
// Run with `npm run check:i18n`.
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'src')

async function sourceFiles(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'test' || entry.name === 'i18n') continue
      out.push(...(await sourceFiles(full)))
    } else if (/\.(jsx?|mjs)$/.test(entry.name) && !/\.test\.jsx?$/.test(entry.name)) {
      out.push(full)
    }
  }
  return out
}

// t('text'), t("text") and t('text', { vars }); the first argument only.
const CALL = /\bt\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")/g
const unescape = (text) => text.replace(/\\(['"\\])/g, '$1')

const used = new Map()
for (const file of await sourceFiles(src)) {
  const text = await readFile(file, 'utf8')
  for (const match of text.matchAll(CALL)) {
    const key = unescape(match[1] ?? match[2])
    if (!used.has(key)) used.set(key, path.relative(root, file))
  }
}

const { default: tamil, INDIRECT = [] } = await import(pathToFileURL(path.join(src, 'data/i18n/ta/index.js')).href)
const missing = [...used].filter(([key]) => !(key in tamil))
const unused = Object.keys(tamil).filter((key) => !used.has(key))
const empty = Object.entries(tamil).filter(([, value]) => typeof value !== 'string' || !value.trim())

// Entries for text that reaches t() through a variable (status labels,
// messages from src/lib) are listed in each dictionary file's INDIRECT.
const reallyUnused = unused.filter((key) => !INDIRECT.includes(key))
const indirectMissing = INDIRECT.filter((key) => !(key in tamil))

console.log(`${used.size} translated strings in the app, ${Object.keys(tamil).length} Tamil entries`)
if (missing.length) console.log(`\nMissing Tamil for ${missing.length}:\n${missing.map(([key, file]) => `  ${file}: ${JSON.stringify(key)}`).join('\n')}`)
if (empty.length) console.log(`\nEmpty Tamil entries:\n${empty.map(([key]) => `  ${JSON.stringify(key)}`).join('\n')}`)
if (reallyUnused.length) console.log(`\nTamil entries no screen uses (remove, or list in that file's INDIRECT):\n${reallyUnused.map((key) => `  ${JSON.stringify(key)}`).join('\n')}`)
if (indirectMissing.length) console.log(`\nListed in INDIRECT but not translated:\n${indirectMissing.map((key) => `  ${JSON.stringify(key)}`).join('\n')}`)
if (missing.length || empty.length || reallyUnused.length || indirectMissing.length) process.exit(1)
console.log('TRANSLATIONS OK')
