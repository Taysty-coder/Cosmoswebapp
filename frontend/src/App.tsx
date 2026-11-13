import { SceneCanvas } from './scene/SceneCanvas'

export default function App() {
  return (
    <div className="relative h-full overflow-hidden bg-space-black text-ice">
      {/* Kalıcı Canvas: sayfalar bunun üstünde değişir, Canvas yeniden kurulmaz. */}
      <SceneCanvas />

      {/* Sağ sütun (~%42): 1B/1C'de hologram panel ve astronot buraya gelecek. */}
      <main className="pointer-events-none relative z-10 flex h-full flex-col items-center justify-end px-6 pb-24 text-center md:ml-[58%] md:items-start md:justify-center md:pb-0 md:pr-10 md:text-left">
        <p className="font-mono text-xs tracking-[0.4em] text-cyan uppercase">ASTRA AI</p>
        <h1 className="mt-4 text-3xl font-semibold tracking-[0.2em] text-ice lg:text-5xl">
          COSMIC COMMAND
        </h1>
        <p className="mt-4 text-sm text-metal lg:text-base">
          Explore the Universe. Ask the Unknown.
        </p>
      </main>

      <p className="pointer-events-none absolute bottom-4 left-5 z-10 font-mono text-[10px] tracking-wider text-metal/70 uppercase">
        Imagery: NASA Blue Marble · Black Marble 2016 — Static cloud map, rotation accelerated, not to scale
      </p>
    </div>
  )
}
