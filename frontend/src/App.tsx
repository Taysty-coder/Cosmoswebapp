import { SceneCanvas } from './scene/SceneCanvas'

export default function App() {
  return (
    <div className="relative h-full overflow-hidden bg-space-black text-ice">
      {/* Kalıcı Canvas: sayfalar bunun üstünde değişir, Canvas yeniden kurulmaz. */}
      <SceneCanvas />

      <main className="pointer-events-none relative z-10 flex h-full flex-col items-center justify-center px-6 text-center">
        <p className="font-mono text-xs tracking-[0.4em] text-cyan uppercase">ASTRA AI</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-[0.2em] text-ice sm:text-6xl">
          COSMIC COMMAND
        </h1>
        <p className="mt-4 text-sm text-metal sm:text-base">
          Explore the Universe. Ask the Unknown.
        </p>
      </main>
    </div>
  )
}
