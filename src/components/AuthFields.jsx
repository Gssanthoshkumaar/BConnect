import { Fragment } from 'react'
import { ChevronDown } from 'lucide-react'
import { useT } from '../lib/i18n.js'

const box = 'w-full rounded-xl bg-field px-4 pb-1.5 pt-5 text-[15px] text-slate-950 outline-none transition focus:bg-field-focus focus:ring-2 focus:ring-red-600/70 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red-600 h-14 short:h-12 short:pb-1 short:pt-[1.1rem]'
// Labels never run past the field: long ones are cut with an ellipsis.
const smallLabel = 'pointer-events-none absolute left-4 top-2 max-w-[calc(100%-2.5rem)] truncate text-xs text-slate-600 short:top-1.5'

// A soft, filled field whose label sits inside it like a placeholder and moves
// up once the field is focused or filled, so it stays visible while typing.
// (Date inputs always show their format, so their label stays up.)
export function Field({ id, name, label, type = 'text', value, onChange, autoComplete, maxLength, max, inputMode, invalid, describedBy, children }) {
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        maxLength={maxLength}
        max={max}
        inputMode={inputMode}
        placeholder=" "
        required
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={`peer ${box} placeholder:text-transparent`}
      />
      <label
        htmlFor={id}
        className={`${smallLabel} transition-all peer-placeholder-shown:top-[1.1rem] peer-placeholder-shown:text-[15px] peer-focus:top-2 peer-focus:text-xs short:peer-placeholder-shown:top-[0.8rem] short:peer-focus:top-1.5`}
      >
        {label}
      </label>
      {children}
    </div>
  )
}

// The same filled style for a drop-down; its label always sits at the top.
export function SelectField({ id, name, label, value, onChange, options, placeholder, disabled, invalid }) {
  const t = useT()
  return (
    <div className="relative">
      <select
        id={id}
        name={name}
        value={value}
        onChange={onChange}
        disabled={disabled}
        required
        aria-invalid={invalid || undefined}
        className={`${box} appearance-none pr-10 disabled:cursor-not-allowed disabled:opacity-60`}
      >
        <option value="">{placeholder ?? t('Select…')}</option>
        {/* Place names have no Tamil entry and stay as they are; "Other" is translated. */}
        {options.map((option) => <option key={option} value={option}>{t(option)}</option>)}
      </select>
      <label htmlFor={id} className={smallLabel}>{label}</label>
      <ChevronDown size={18} aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-600" />
    </div>
  )
}

// A translated sentence with links inside it. The text holds placeholders such
// as {terms}; each is replaced by the matching element, so Tamil can put the
// links wherever its word order needs them.
export function LinkedText({ text, links }) {
  return (
    <>
      {text.split(/(\{\w+\})/).map((part, index) => {
        const key = part.match(/^\{(\w+)\}$/)?.[1]
        return key && links[key] ? <Fragment key={index}>{links[key]}</Fragment> : part
      })}
    </>
  )
}
