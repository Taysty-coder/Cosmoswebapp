import { useEffect, useRef } from 'react'
import { useCosmicStore } from '../store/useCosmicStore'
import type { ActiveView } from '../store/types'

export const VIEW_TO_PATH: Record<ActiveView, string> = {
  home: '/',
  explore: '/explore',
  data: '/regions',
  emissions: '/co2',
  discoveries: '/findings',
  astra: '/astra',
  about: '/about',
  future: '/future',
}

export const PATH_TO_VIEW: Record<string, ActiveView> = {
  '/': 'home',
  '/explore': 'explore',
  '/regions': 'data',
  '/data': 'data',
  '/co2': 'emissions',
  '/emissions': 'emissions',
  '/findings': 'discoveries',
  '/discoveries': 'discoveries',
  '/astra': 'astra',
  '/about': 'about',
  '/future': 'future',
}

export function getViewFromPath(pathname: string): ActiveView {
  const normalized = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
  return PATH_TO_VIEW[normalized] ?? 'home'
}

export function useUrlSync() {
  const activeView = useCosmicStore((state) => state.activeView)
  const setActiveView = useCosmicStore((state) => state.setActiveView)
  const initialSyncRef = useRef(false)

  // Sayfa ilk yüklendiğinde URL'e göre görünümü ayarla
  useEffect(() => {
    if (initialSyncRef.current) return
    initialSyncRef.current = true
    const viewFromUrl = getViewFromPath(window.location.pathname)
    if (viewFromUrl !== activeView) {
      setActiveView(viewFromUrl)
    }
  }, [activeView, setActiveView])

  // Tarayıcı İleri/Geri butonlarını dinle
  useEffect(() => {
    const handlePopState = () => {
      const view = getViewFromPath(window.location.pathname)
      setActiveView(view)
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [setActiveView])

  // Görünüm değiştikçe URL'i senkronize et
  useEffect(() => {
    const targetPath = VIEW_TO_PATH[activeView]
    const currentPath = window.location.pathname
    const normalizedCurrent =
      currentPath.length > 1 && currentPath.endsWith('/') ? currentPath.slice(0, -1) : currentPath

    if (normalizedCurrent !== targetPath) {
      window.history.pushState({ view: activeView }, '', targetPath)
    }
  }, [activeView])
}
