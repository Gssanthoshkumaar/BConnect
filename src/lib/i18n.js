import { createContext, useContext } from 'react'
import { safeStorage } from './utils.js'

// A small translation layer with no dependency. The English text is the key:
// t("Find blood") returns the Tamil text when Tamil is chosen and a
// translation exists, otherwise the English text. Placeholders are written
// {name} in the text and filled from the second argument.

export const LANGUAGE_KEY = 'bconnect-language'
export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'தமிழ்' },
]

export const readLanguage = () => (safeStorage.get(LANGUAGE_KEY) === 'ta' ? 'ta' : 'en')

export function fillIn(text, vars) {
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (match, key) => (key in vars ? String(vars[key]) : match))
}

export function makeTranslator(dictionary) {
  return (text, vars) => {
    if (typeof text !== 'string') return text
    return fillIn((dictionary && dictionary[text]) || text, vars)
  }
}

/** Dictionaries are separate files, downloaded only when that language is chosen. */
export function loadDictionary(code) {
  if (code === 'ta') return import('../data/i18n/ta/index.js').then((module) => module.default)
  return Promise.resolve(null)
}

// Without a provider (tests, error screens) everything is English.
export const LanguageContext = createContext({ language: 'en', setLanguage: () => {}, t: makeTranslator(null) })

export const useLanguage = () => useContext(LanguageContext)
export const useT = () => useContext(LanguageContext).t
