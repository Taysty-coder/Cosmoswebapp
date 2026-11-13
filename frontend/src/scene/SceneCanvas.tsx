import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { Atmosphere } from './Atmosphere'
import { Clouds } from './Clouds'
import { CAMERA, EARTH_AXIAL_TILT } from './constants'
import { Earth } from './Earth'
import { quality } from './quality'
import { SceneControls } from './SceneControls'
import { Starfield } from './Starfield'
import { useReducedMotion } from './useReducedMotion'

/**
 * Uygulamanın tek ve kalıcı 3D Canvas'ı. Layout düzeyinde durur; sayfa
 * değişince yeniden yüklenmez, yalnızca kamera ve içerik değişir.
 *
 * Faz 1A: Dünya, bulut, atmosfer ve yıldız alanı. Astronot 1C'de eklenecek.
 */
export function SceneCanvas() {
  const reducedMotion = useReducedMotion()

  return (
    <div className="fixed inset-0 z-0" data-quality={quality.level}>
      <Canvas
        dpr={[1, quality.maxDpr]}
        frameloop={reducedMotion ? 'demand' : 'always'}
        camera={{ position: [0, 0.35, CAMERA.distance], fov: CAMERA.fov, near: 0.1, far: CAMERA.far }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        aria-label="Interactive 3D view of Earth. Drag to rotate, scroll to zoom."
        role="img"
      >
        <color attach="background" args={['#030712']} />
        <Starfield />
        {/* Atmosfer, dokular yüklenmeden tek başına görünmesin diye Dünya ile birlikte bekler. */}
        <Suspense fallback={null}>
          <group rotation-z={-EARTH_AXIAL_TILT}>
            <Earth />
            <Clouds />
          </group>
          <Atmosphere />
        </Suspense>
        <SceneControls />
      </Canvas>
    </div>
  )
}
