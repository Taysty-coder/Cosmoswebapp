import { Canvas } from '@react-three/fiber'

/**
 * Uygulamanın tek ve kalıcı 3D Canvas'ı. Layout düzeyinde durur; sayfa
 * değişince yeniden yüklenmez, yalnızca kamera ve içerik değişir.
 *
 * Faz 0: sahne bilerek boş. Dünya, yıldızlar ve astronot Faz 1'de eklenecek.
 */
export function SceneCanvas() {
  return (
    <div className="fixed inset-0 z-0" aria-hidden="true">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0, 6], fov: 45 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#030712']} />
      </Canvas>
    </div>
  )
}
