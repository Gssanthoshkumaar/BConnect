// The loading animation (owner's loading.html, 2026-12-06): five bars that
// rise and change colour in turn. It has no background of its own: it floats,
// centred, over whatever is on screen (the page shell while a page loads) and
// never blocks clicks. The bars are hidden from screen readers; the label is
// announced instead.
export default function Preloader({ label }) {
  return (
    <div role="status" className="pointer-events-none fixed inset-0 z-[70]">
      <div className="bc-preloader" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  )
}
