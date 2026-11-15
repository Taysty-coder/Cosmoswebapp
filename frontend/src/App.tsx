import { useLayoutEffect } from 'react'
import { useAnalysisData } from './analysis/useAnalysisData'
import { playIntro } from './scene/intro'
import { SceneCanvas } from './scene/SceneCanvas'
import { useReducedMotion } from './scene/useReducedMotion'
import { AnalysisPanel } from './ui/analysis/AnalysisPanel'
import { HoloChat } from './ui/HoloChat'
import { Navbar } from './ui/Navbar'
import { ViewPlaceholder } from './ui/ViewPlaceholder'
import { EmissionsPanel } from './emissions/EmissionsPanel'
import { useCosmicStore } from './store/useCosmicStore'

export default function App() {
  const reducedMotion = useReducedMotion()
  const emissionsOpen = useCosmicStore(s => s.activeView === 'emissions')
  const { retrySites, retryAnalysis } = useAnalysisData()

  // Açılış: uzay → Dünya → astronot → arayüz.
  useLayoutEffect(() => playIntro(reducedMotion), [reducedMotion])

  return (
    <div className="relative h-full overflow-hidden bg-space-black text-ice">
      {/* Kalıcı Canvas: sayfalar bunun üstünde değişir, Canvas yeniden kurulmaz. */}
      <SceneCanvas />

      <Navbar />

      <main>
        <ViewPlaceholder />
        <AnalysisPanel onRetrySites={retrySites} onRetryAnalysis={retryAnalysis} />
        {emissionsOpen && <EmissionsPanel />}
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
