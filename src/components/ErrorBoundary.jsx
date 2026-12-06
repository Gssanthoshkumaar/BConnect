import { Component } from 'react'
import { LanguageContext } from '../lib/i18n.js'

// React can only catch render errors in a class component, so this is the
// one class in the app. Without it a crash in any page leaves a blank screen.
// `resetKey` (the current path) clears the error when the user navigates away.
// `fallback`, when given, is shown instead of the full-page message: a crash
// in a side widget (the assistant) should hide that widget, not the page.
export default class ErrorBoundary extends Component {
  static contextType = LanguageContext

  constructor(props) {
    super(props)
    this.state = { failed: false, resetKey: props.resetKey }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  static getDerivedStateFromProps(props, state) {
    return props.resetKey !== state.resetKey ? { failed: false, resetKey: props.resetKey } : null
  }

  componentDidCatch(error, info) {
    console.error('Page crashed:', error, info?.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    if ('fallback' in this.props) return this.props.fallback ?? null
    const { t } = this.context
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 px-4 text-slate-900">
        <div role="alert" className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold">{t('Something went wrong on this page')}</h1>
          <p className="mt-2 text-sm text-slate-700">
            {t('Your details are safe. Try again, or go back to the home page. In a medical emergency, call 112 or 108 now.')}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => this.setState({ failed: false })}
              className="min-h-11 rounded-xl bg-red-600 px-5 text-sm font-semibold text-white hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2"
            >
              {t('Try again')}
            </button>
            <a
              href="/"
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              {t('Go to home page')}
            </a>
          </div>
        </div>
      </main>
    )
  }
}
