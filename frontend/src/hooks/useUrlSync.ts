import { useLayoutEffect } from 'react'
import { useCosmicStore } from '../store/useCosmicStore'
import type { ActiveView } from '../store/types'

export const VIEW_TO_PATH: Record<ActiveView, string> = {
  home: '/',
  explore: '/explore',
  astronomy: '/gok-olaylari',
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
  '/gok-olaylari': 'astronomy',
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
  useLayoutEffect(() => {
    const readLocation = () => {
      const state = useCosmicStore.getState()
      const view = getViewFromPath(window.location.pathname)
      if (state.activeView !== view) state.setActiveView(view)
    }
    readLocation()
    const unsubscribe = useCosmicStore.subscribe(({ activeView }, previous) => {
      if (activeView !== previous.activeView && getViewFromPath(window.location.pathname) !== activeView) {
        window.history.pushState({ view: activeView }, '', VIEW_TO_PATH[activeView])
      }
    })
    window.addEventListener('popstate', readLocation)
    return () => {
      unsubscribe()
      window.removeEventListener('popstate', readLocation)
    }
  }, [])
}
