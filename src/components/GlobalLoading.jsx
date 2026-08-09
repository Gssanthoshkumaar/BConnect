import { useEffect, useState } from 'react'

export default function GlobalLoading({ message = 'Please wait...', isVisible = false }) {
  const [shouldRender, setShouldRender] = useState(isVisible)
  const [dots, setDots] = useState('')

  // Handle smooth unmounting
  useEffect(() => {
    if (isVisible) {
      setShouldRender(true)
    } else {
      const timer = setTimeout(() => setShouldRender(false), 300) // matches fade-out duration
      return () => clearTimeout(timer)
    }
  }, [isVisible])

  // Animated dots for the message
  useEffect(() => {
    if (!isVisible) return
    const interval = setInterval(() => {
      setDots((prev) => (prev.length >= 3 ? '' : prev + '.'))
    }, 500)
    return () => clearInterval(interval)
  }, [isVisible])

  if (!shouldRender) return null

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-white transition-opacity duration-300 ${
        isVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div className="flex w-full max-w-[500px] flex-col items-center justify-center px-6">
        <video
          src="/b-connect-intro.mp4"
          autoPlay
          muted
          playsInline
          loop
          className="w-full max-w-[280px] sm:max-w-[340px] rounded-[1.5rem] object-contain"
        />
        <div className="mt-8 text-center text-sm font-medium text-slate-500">
          <span className="inline-block w-[140px] text-left">
            {message.replace(/\.+$/, '')}{dots}
          </span>
        </div>
      </div>
    </div>
  )
}
