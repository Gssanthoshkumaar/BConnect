// `decorative` hides the image from screen readers when the brand name is
// already written next to it.
export default function BrandLogo({ size = 44, showText = true, decorative = false, className = '', textClassName = '' }) {
  const resolvedSize = typeof size === 'number' ? `${size}px` : size

  return (
    <div className={`inline-flex items-center gap-3 ${className}`.trim()}>
      <img
        src="/b-connect-logo-96.webp"
        srcSet="/b-connect-logo-48.webp 48w, /b-connect-logo-96.webp 96w, /b-connect-logo-192.webp 192w"
        // A CSS size (e.g. a variable) is not a valid `sizes` value; 48px picks the right file.
        sizes={typeof size === 'number' ? resolvedSize : '48px'}
        alt={showText || decorative ? '' : 'B Connect'}
        width={typeof size === 'number' ? size : undefined}
        height={typeof size === 'number' ? size : undefined}
        decoding="async"
        style={{ width: resolvedSize, height: resolvedSize }}
        className="shrink-0 rounded-2xl object-cover shadow-sm"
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
