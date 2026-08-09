export default function BrandLogo({ size = 44, showText = true, className = '', textClassName = '' }) {
  const resolvedSize = typeof size === 'number' ? `${size}px` : size

  return (
    <div className={`inline-flex items-center gap-3 ${className}`.trim()}>
      <img
        src="/b-connect-logo.png"
        alt="B Connect Logo"
        style={{ width: resolvedSize, height: resolvedSize }}
        className="shrink-0 rounded-2xl object-cover shadow-sm transition hover:scale-105"
      />
      {showText ? (
        <div className="leading-none">
          <p className={`text-sm font-black uppercase tracking-[0.3em] text-slate-900 ${textClassName}`.trim()}>
            <span className="text-red-600">B</span> CONNECT
          </p>
          <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.26em] text-slate-500">
            CONNECT • DONATE • SAVE LIVES
          </p>
        </div>
      ) : null}
    </div>
  )
}

