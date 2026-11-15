import { Suspense } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import { Astronaut } from './Astronaut'
import { AstronautPlaceholder } from './AstronautPlaceholder'
import { Atmosphere } from './Atmosphere'
import { Clouds } from './Clouds'
import { CAMERA, EARTH_AXIAL_TILT, SCENE_COLORS, SPLIT_LAYOUT_MIN_WIDTH } from './constants'
import { Earth } from './Earth'
import { ModelBoundary } from './ModelBoundary'
import { quality } from './quality'
import { SceneControls } from './SceneControls'
import { SiteFlight } from './SiteFlight'
import { Starfield } from './Starfield'
import { useReducedMotion } from './useReducedMotion'

/**
 * Astronot yalnızca 768 piksel ve üstünde vardır. Dar ekranda hiç bağlanmaz,
 * dolayısıyla modeli de indirilmez; sohbet paneli orada astronotsuz çalışır.
 */
function AstronautLayer() {
  const isWide = useThree((state) => state.size.width >= SPLIT_LAYOUT_MIN_WIDTH)
  if (!isWide) return null

  return (
    <ModelBoundary fallback={<AstronautPlaceholder />}>
      <Suspense fallback={null}>
        <Astronaut />
        {/* Vizördeki yansıma için ağdan dosya indirmeyen, sahneye özel ortam. */}
        <Environment resolution={64} frames={1}>
          <color attach="background" args={['#020409']} />
          <Lightformer form="circle" color={SCENE_COLORS.electric} intensity={1.1} position={[-6, 0, 2]} scale={5} target={[0, 0, 0]} />
          <Lightformer form="circle" color="#fff4e0" intensity={9} position={[-5, 4, 4]} scale={1.2} target={[0, 0, 0]} />
          <Lightformer form="rect" color={SCENE_COLORS.cyan} intensity={0.6} position={[2, -1, 4]} scale={[1.5, 1, 1]} target={[0, 0, 0]} />
        </Environment>
      </Suspense>
    </ModelBoundary>
  )
}

/**
 * Uygulamanın tek ve kalıcı 3D Canvas'ı. Layout düzeyinde durur; sayfa
 * değişince yeniden yüklenmez, yalnızca kamera ve içerik değişir.
 */
export function SceneCanvas({ paused = false }: { paused?: boolean }) {
  const reducedMotion = useReducedMotion()

  return (
    <div className="fixed inset-0 z-0" data-quality={quality.level} aria-hidden={paused || undefined} inert={paused}>
      <Canvas
        dpr={[1, quality.maxDpr]}
        frameloop={paused ? 'never' : reducedMotion ? 'demand' : 'always'}
        camera={{ position: [0, 0.35, CAMERA.distance], fov: CAMERA.fov, near: 0.1, far: CAMERA.far }}
        // localClippingEnabled: küçük astronot panel kenarında malzeme düzeyinde kesilir (AstronautRig.tsx).
        gl={{ antialias: true, powerPreference: 'high-performance', localClippingEnabled: true }}
        aria-label="Seçilebilir çalışma alanlarıyla etkileşimli 3B Dünya. Döndürmek için sürükleyin, yakınlaştırmak için kaydırın. Alanlar analiz panelinde de listelenir."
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
        <AstronautLayer />
        <SceneControls />
        <SiteFlight />
      </Canvas>
    </div>
  )
}
