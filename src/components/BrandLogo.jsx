// `decorative` hides the image from screen readers when the brand name is
// already written next to it.
export default function BrandLogo({ size = 44, showText = true, decorative = false, className = '', textClassName = '' }) {
  const resolvedSize = typeof size === 'number' ? `${size}px` : size

  return (
    <div className={`inline-flex items-center gap-3 ${className}`.trim()}>
      <img
        src="/bc-mark-96.webp"
        srcSet="/bc-mark-48.webp 48w, /bc-mark-96.webp 96w, /bc-mark-192.webp 192w"
        // A CSS size (e.g. a variable) is not a valid `sizes` value; 48px picks the right file.
        sizes={typeof size === 'number' ? resolvedSize : '48px'}
        alt={showText || decorative ? '' : 'B Connect'}
        width={typeof size === 'number' ? size : undefined}
        height={typeof size === 'number' ? size : undefined}
        decoding="async"
        style={{ width: resolvedSize, height: resolvedSize }}
        // The BC mark (2026-12-06) has a transparent background: no tile or shadow.
        className="shrink-0 object-contain"
      />
      {showText ? (
        <div className="leading-none">
          <p className={`text-sm font-black uppercase tracking-wider text-slate-900 ${textClassName}`.trim()}>
            <span className="text-red-600">B</span> CONNECT
          </p>
          <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
            CONNECT • DONATE • SAVE LIVES
          </p>
        </div>
      ) : null}
    </div>
  )
}
