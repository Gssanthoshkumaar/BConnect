import { useId, useState } from 'react'
import { useT } from '../../lib/i18n.js'
import CardShell from './CardShell.jsx'
import { errorClass, fieldClass, labelClass, primaryButton } from './styles.js'

// A rough guide only; the blood bank's own health check decides.
export default function EligibilityCard({ onSubmit, onClose }) {
  const t = useT()
  const id = useId()
  const [form, setForm] = useState({ age: '', weightKg: '', sex: '', daysSinceLastDonation: 'never', hasHealthRisk: false })
  // `text` is an English key, translated when shown.
  const [error, setError] = useState({ field: '', text: '' })
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const errorId = `${id}-error`
  const invalid = (field) => (error.field === field ? { 'aria-invalid': true, 'aria-describedby': errorId } : {})

  const submit = (e) => {
    e.preventDefault()
    const age = Number(form.age)
    const weight = Number(form.weightKg)
    if (!form.age || !Number.isFinite(age) || age < 1 || age > 120) {
      setError({ field: 'age', text: 'Please enter a valid age (1–120).' })
      document.getElementById(`${id}-age`)?.focus()
      return
    }
    if (!form.weightKg || !Number.isFinite(weight) || weight < 10 || weight > 300) {
      setError({ field: 'weight', text: 'Please enter a valid weight in kg.' })
      document.getElementById(`${id}-weight`)?.focus()
      return
    }
    setError({ field: '', text: '' })
    onSubmit(form)
  }

  return (
    <CardShell as="form" onSubmit={submit} noValidate title={t('Quick eligibility check')} closeLabel={t('Close eligibility check')} onClose={onClose}>
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label htmlFor={`${id}-age`} className={labelClass}>{t('Age')}</label>
          <input
            id={`${id}-age`}
            type="number"
            inputMode="numeric"
            min="1"
            max="120"
            placeholder={t('Age (years)')}
            value={form.age}
            onChange={set('age')}
            {...invalid('age')}
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor={`${id}-weight`} className={labelClass}>{t('Weight')}</label>
          <input
            id={`${id}-weight`}
            type="number"
            inputMode="decimal"
            min="10"
            max="300"
            placeholder={t('Weight (kg)')}
            value={form.weightKg}
            onChange={set('weightKg')}
            {...invalid('weight')}
            className={fieldClass}
          />
        </div>
      </div>
      <div>
        <label htmlFor={`${id}-sex`} className={labelClass}>{t('Sex (sets the gap between donations)')}</label>
        <select id={`${id}-sex`} value={form.sex} onChange={set('sex')} className={fieldClass}>
          <option value="">{t('Prefer not to say')}</option>
          <option value="male">{t('Man')}</option>
          <option value="female">{t('Woman')}</option>
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-last`} className={labelClass}>{t('Last donation')}</label>
        <select id={`${id}-last`} value={form.daysSinceLastDonation} onChange={set('daysSinceLastDonation')} className={fieldClass}>
          <option value="never">{t('Never donated before')}</option>
          <option value="60">{t('Less than 3 months ago')}</option>
          <option value="105">{t('3 to 4 months ago')}</option>
          <option value="150">{t('More than 4 months ago')}</option>
        </select>
      </div>
      <label className="flex min-h-11 items-center gap-2.5 text-sm text-slate-700">
        <input type="checkbox" checked={form.hasHealthRisk} onChange={set('hasHealthRisk')} className="h-5 w-5 shrink-0 accent-red-600" />
        <span>{t('Recent fever, infection, surgery or pregnancy, or a tattoo or piercing in the last 6 months')}</span>
      </label>
      {error.text && <p id={errorId} role="alert" className={errorClass}>{t(error.text)}</p>}
      <button type="submit" className={primaryButton}>{t('See my result')}</button>
    </CardShell>
  )
}
