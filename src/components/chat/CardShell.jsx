import { useId } from 'react'
import { X } from 'lucide-react'

// The light frame every card in B Connect Assist shares: a title, a close
// button and the content, with one border and no shadow.
export default function CardShell({ as: Tag = 'div', title, closeLabel, onClose, children, ...rest }) {
  const id = useId()
  return (
    <Tag
      role={Tag === 'div' ? 'group' : undefined}
      aria-labelledby={`${id}-title`}
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5"
      {...rest}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 id={`${id}-title`} className="text-sm font-semibold text-slate-900">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="-my-2 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      {children}
    </Tag>
  )
}
