import { useCallback, useEffect, useMemo, useState } from 'react'
import { LANGUAGE_KEY, LanguageContext, loadDictionary, makeTranslator, readLanguage } from '../lib/i18n.js'
import { safeStorage } from '../lib/utils.js'

// Holds the chosen language for the whole app, remembers it on this device and
// keeps <html lang> in step so screen readers and fonts switch too.
export default function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(readLanguage)
  const [dictionaries, setDictionaries] = useState({})

  useEffect(() => {
    document.documentElement.lang = language
    if (language === 'en' || dictionaries[language]) return undefined
    let active = true
    loadDictionary(language)
      .then((dictionary) => { if (active) setDictionaries((current) => ({ ...current, [language]: dictionary })) })
      .catch((error) => console.warn('Translations could not be loaded:', error))
    return () => { active = false }
  }, [language, dictionaries])

  const setLanguage = useCallback((code) => {
    setLanguageState(code)
    safeStorage.set(LANGUAGE_KEY, code)
  }, [])

  const value = useMemo(() => ({
    language,
    setLanguage,
    t: makeTranslator(language === 'en' ? null : dictionaries[language]),
  }), [language, setLanguage, dictionaries])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

const ENGLISH = { language: 'en', setLanguage: () => {}, t: makeTranslator(null) }

// Log-in, sign-up, password and two-step pages are always in English (the
// owner's choice), whatever language the rest of the site uses.
export function EnglishOnly({ children }) {
  return <LanguageContext.Provider value={ENGLISH}>{children}</LanguageContext.Provider>
}
