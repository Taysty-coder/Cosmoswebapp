import { lazy, Suspense, useLayoutEffect } from 'react'
import { useAnalysisData } from './analysis/useAnalysisData'
import { eventDates } from './astronomy/dates'
import type { AstronomyEvent } from './astronomy/types'
import { useAstronomyFeed } from './astronomy/useAstronomyFeed'
import './astronomy/astronomy.css'
import { useUrlSync } from './hooks/useUrlSync'
import { playIntro } from './scene/intro'
import { SceneCanvas } from './scene/SceneCanvas'
import { useReducedMotion } from './scene/useReducedMotion'
import { HoloChat } from './ui/HoloChat'
import { Navbar } from './ui/Navbar'
import { ViewPlaceholder } from './ui/ViewPlaceholder'
import { HomeMissionControl } from './ui/home/HomeMissionControl'
import { SiteRail } from './ui/site/SiteRail'
import { SiteSheet } from './ui/site/SiteSheet'
import { CountryView } from './ui/country/CountryView'
import { FindingsPanel } from './findings/FindingsPanel'
import { AboutPanel } from './about/AboutPanel'
import { useCosmicStore } from './store/useCosmicStore'
import { useSceneLayout } from './ui/layout'

const CalendarPage = lazy(() => import('./astronomy/CalendarPage'))

export default function App() {
  useUrlSync()
  useSceneLayout()
  const reducedMotion = useReducedMotion()
  const activeView = useCosmicStore((s) => s.activeView)
  const setActiveView = useCosmicStore((s) => s.setActiveView)
  const isHome = activeView === 'home'
  const isAstronomy = activeView === 'astronomy'
  const isDiscoveries = activeView === 'discoveries'
  const isAbout = activeView === 'about'
  const { retrySites, retryAnalysis } = useAnalysisData()
  const astronomy = useAstronomyFeed(isHome || isAstronomy)
  const exploreAstronomy = (event?: AstronomyEvent) => {
    setActiveView('astronomy')
    if (event) {
      window.history.replaceState({
        ...window.history.state, astronomyEvent: { id: event.id, day: eventDates(event)?.[0] },
      }, '')
    }
  }

  // Açılış: uzay → Dünya → astronot → arayüz.
  useLayoutEffect(() => playIntro(reducedMotion), [reducedMotion])

  return (
    <div className="relative h-full overflow-hidden bg-space-black text-ice">
      {/* Kalıcı Canvas: sayfalar bunun üstünde değişir, Canvas yeniden kurulmaz. */}
      <SceneCanvas paused={isAstronomy} />

      <Navbar />

      <main>
        {isHome && <HomeMissionControl astronomy={astronomy} onExploreAstronomy={exploreAstronomy} />}
        {isAstronomy && <Suspense fallback={<div className="sky-page sky-ui"><p className="sky-shell" role="status">Gök olayları yükleniyor…</p></div>}>
          <CalendarPage state={astronomy} />
        </Suspense>}
        {isDiscoveries && <FindingsPanel />}
        {isAbout && <AboutPanel />}
        <ViewPlaceholder />
        {/* Atlas özeti ve bölgesel analiz aynı alan seçimini kullanır. */}
        <SiteRail onRetrySites={retrySites} onRetryAnalysis={retryAnalysis} />
        <SiteSheet />
        {/* Ülkeler: CO₂ (/co2) ve Projeksiyon (/future) aynı şeridi ve alt sayfayı kullanır. */}
        <CountryView />
        {/* AURA her sayfada erişilebilir; ayrı bir sohbet sayfası yoktur. */}
        <HoloChat />
      </main>

      <p
        data-intro-ui
        className="pointer-events-none absolute bottom-4 left-5 z-10 hidden font-mono text-[10px] tracking-wider text-metal/70 uppercase lg:block"
      >
        Görseller: NASA Blue Marble · Black Marble 2016 — Sabit bulut haritası; dönüş hızlandırılmıştır, ölçekli değildir.
      </p>
    </div>
  )
}
