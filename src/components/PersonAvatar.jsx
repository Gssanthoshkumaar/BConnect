import { Bell } from 'lucide-react'

// Soft backgrounds with dark text, so the initial passes contrast on every one.
const PALETTE = [
  'bg-red-100 text-red-900',
  'bg-amber-100 text-amber-900',
  'bg-emerald-100 text-emerald-900',
  'bg-sky-100 text-sky-900',
  'bg-violet-100 text-violet-900',
  'bg-teal-100 text-teal-900',
  'bg-orange-100 text-orange-900',
]

// The same person always gets the same colour, whatever their name.
function colourFor(id) {
  let hash = 0
  for (const char of String(id || '')) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return PALETTE[hash % PALETTE.length]
}

/** Round avatar with the person's initial. Decorative: the name is always shown beside it. */
export default function PersonAvatar({ id, name, isSystem = false }) {
  const box = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-bold'
  if (isSystem) {
    return (
      <span aria-hidden="true" className={`${box} bg-slate-900 text-white`}>
        <Bell size={18} />
      </span>
    )
  }
  // Array.from keeps a Tamil letter whole instead of splitting a surrogate pair.
  const initial = Array.from(String(name || '').trim())[0]?.toUpperCase() || '?'
  return <span aria-hidden="true" className={`${box} ${colourFor(id)}`}>{initial}</span>
}
