import { useEffect, useRef } from 'react'
import { dawnStrokes } from '../lib/dawnArt.js'

// Work per animation frame, well under the 50 ms that counts as a long task.
const FRAME_BUDGET_MS = 8

// Decorative canvas that paints B Connect's pointillist "Dawn" artwork to fill
// its box. `scale` lowers the resolution for blurred backgrounds, where detail
// is never seen and fewer dots keep low-end phones fast.
export default function DawnArt({ className = '', scale = 1, density = 170 }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    // No ResizeObserver (old browsers, test environments): keep the CSS
    // background colour instead of painting.
    if (!canvas || typeof ResizeObserver === 'undefined') return undefined
    let frame = 0
    let painted = ''
    let strokes = null
    // Paint a slice of rows, then yield to the browser until the next frame.
    const work = () => {
      const start = performance.now()
      while (strokes && performance.now() - start < FRAME_BUDGET_MS) {
        if (strokes.next().done) strokes = null
      }
      if (strokes) frame = requestAnimationFrame(work)
    }
    const paint = () => {
      const rect = canvas.getBoundingClientRect()
      const ratio = Math.min(window.devicePixelRatio || 1, 2) * scale
      const width = Math.max(1, Math.round(rect.width * ratio))
      const height = Math.max(1, Math.round(rect.height * ratio))
      if (`${width}x${height}` === painted) {
        // Same size: keep going if a resize callback interrupted the painting.
        if (strokes) work()
        return
      }
      painted = `${width}x${height}`
      canvas.width = width
      canvas.height = height
      strokes = dawnStrokes(canvas.getContext('2d'), width, height, { density })
      work()
    }
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(paint)
    })
    observer.observe(canvas)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [scale, density])

  return <canvas ref={canvasRef} aria-hidden="true" className={`block bg-[#A9C59A] ${className}`} />
}
