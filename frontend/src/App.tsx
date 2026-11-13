import { SceneCanvas } from './scene/SceneCanvas'
import { HoloChat } from './ui/HoloChat'
import { Navbar } from './ui/Navbar'
import { ViewPlaceholder } from './ui/ViewPlaceholder'

export default function App() {
  return (
    <div className="relative h-full overflow-hidden bg-space-black text-ice">
      {/* Kalıcı Canvas: sayfalar bunun üstünde değişir, Canvas yeniden kurulmaz. */}
      <SceneCanvas />

      <Navbar />

      <main>
        <ViewPlaceholder />
        {/* ASTRA her sayfada erişilebilir; ayrı bir sohbet sayfası yoktur. */}
        <HoloChat />
      </main>

      <p className="pointer-events-none absolute bottom-4 left-5 z-10 hidden font-mono text-[10px] tracking-wider text-metal/70 uppercase md:block">
        Imagery: NASA Blue Marble · Black Marble 2016 — Static cloud map, rotation accelerated, not
        to scale
      </p>
    </div>
  )
}
