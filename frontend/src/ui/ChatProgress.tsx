import { useEffect, useState } from 'react'

/** Elapsed time is local; do not pretend to know which model is currently running. */
export function ChatProgress() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const start = Date.now()
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return (
    <div className="mx-3 mb-2 shrink-0 rounded-lg border border-cyan/20 bg-cyan/5 px-3 py-2 text-xs text-metal">
      <p role="status">{seconds < 10 ? 'ASTRA yanıtı bekleniyor…' : seconds < 20
        ? 'Model yanıtı ve analiz araçları bekleniyor…'
        : 'Yanıt gecikti. İlk model yanıt vermezse sistem yedek modeli dener; lütfen bekleyin.'}</p>
      <span className="mt-1 block text-[10px]" aria-hidden="true">Geçen süre: {seconds} sn</span>
    </div>
  )
}
