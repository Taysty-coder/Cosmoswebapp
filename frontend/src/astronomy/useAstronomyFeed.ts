import { useCallback, useEffect, useRef, useState } from 'react'
import { astronomyFeedSchema, type AstronomyFeed } from './types'

const REFRESH_MS = 5 * 60_000

export function useAstronomyFeed(enabled: boolean) {
  const [feed, setFeed] = useState<AstronomyFeed | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const pending = useRef<AbortController | null>(null)
  const lastRequest = useRef(0)

  const refresh = useCallback(async () => {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    lastRequest.current = Date.now()
    setLoading(true)
    try {
      const response = await fetch('/api/astronomy/events', {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
        cache: 'no-store',
      })
      if (!response.ok) throw new Error('Astronomy feed unavailable')
      const data = astronomyFeedSchema.parse(await response.json())
      if (controller.signal.aborted) return
      setFeed(data)
      setFailed(false)
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    const refreshIfDue = () => {
      if (Date.now() - lastRequest.current >= REFRESH_MS) void refresh()
    }
    const start = window.setTimeout(refreshIfDue, 0)
    const timer = window.setInterval(refreshIfDue, REFRESH_MS)
    document.addEventListener('visibilitychange', refreshIfDue)
    return () => {
      window.clearTimeout(start)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshIfDue)
    }
  }, [enabled, refresh])

  useEffect(() => () => {
    if (pending.current) lastRequest.current = 0
    pending.current?.abort()
    pending.current = null
  }, [])

  return { feed, loading, failed, refresh }
}

export type AstronomyFeedState = ReturnType<typeof useAstronomyFeed>
