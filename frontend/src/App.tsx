import { useLayoutEffect } from 'react'
import { useAnalysisData } from './analysis/useAnalysisData'
import { useUrlSync } from './hooks/useUrlSync'
import { playIntro } from './scene/intro'
import { SceneCanvas } from './scene/SceneCanvas'
import { useReducedMotion } from './scene/useReducedMotion'
import { HoloChat } from './ui/HoloChat'
import { Navbar } from './ui/Navbar'
import { ViewPlaceholder } from './ui/ViewPlaceholder'
import { EmissionsPanel } from './emissions/EmissionsPanel'
import { FutureLabPanel } from './future/FutureLabPanel'
import { HomeMissionControl } from './ui/home/HomeMissionControl'
import { SiteRail } from './ui/site/SiteRail'
import { SiteSheet } from './ui/site/SiteSheet'
import { FindingsPanel } from './findings/FindingsPanel'
import { AboutPanel } from './about/AboutPanel'
import { useCosmicStore } from './store/useCosmicStore'
import { useSceneLayout } from './ui/layout'

export default function App() {
  useUrlSync()
  useSceneLayout()
  const reducedMotion = useReducedMotion()
  const activeView = useCosmicStore((s) => s.activeView)
  const emissionsOpen = activeView === 'emissions'
  const isHome = activeView === 'home'
  const isDiscoveries = activeView === 'discoveries'
  const isAbout = activeView === 'about'
  const { retrySites, retryAnalysis } = useAnalysisData()

  // Açılış: uzay → Dünya → astronot → arayüz.
  useLayoutEffect(() => playIntro(reducedMotion), [reducedMotion])

  return (
    <div className="relative h-full overflow-hidden bg-space-black text-ice">
      {/* Kalıcı Canvas: sayfalar bunun üstünde değişir, Canvas yeniden kurulmaz. */}
      <SceneCanvas />

      <Navbar />

      <main>
        {isHome && <HomeMissionControl />}
        {isDiscoveries && <FindingsPanel />}
        {isAbout && <AboutPanel />}
        <ViewPlaceholder />
        {/* Keşfet ve Alan verileri aynı sol şeridi ve alt sayfayı kullanır. */}
        <SiteRail onRetrySites={retrySites} onRetryAnalysis={retryAnalysis} />
        <SiteSheet />
        {emissionsOpen && <EmissionsPanel />}
        {activeView === 'future' && <FutureLabPanel />}
        {/* ASTRA her sayfada erişilebilir; ayrı bir sohbet sayfası yoktur. */}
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
