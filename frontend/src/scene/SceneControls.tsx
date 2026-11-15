import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { PerspectiveCamera } from 'three'
import { CAMERA, EARTH_RADIUS, SPLIT_LAYOUT_MIN_WIDTH } from './constants'
import { earthRig, onSceneViewChange } from './earthRig'
import { useReducedMotion } from './useReducedMotion'
import { applyViewOffset, overviewDistance } from './viewOffset'

/**
 * Canvas tam ekran kalır; kamera hedefi (ve döndürme merkezi) Dünya'nın merkezidir.
 */
function ViewOffset() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    applyViewOffset(camera, size)
    // Bir alana odaklanılmışken uzaklığı kamera geçişi yönetir.
    if (size.width < SPLIT_LAYOUT_MIN_WIDTH && !earthRig.spinPaused) {
      camera.position.setLength(overviewDistance(size))
    }
    invalidate()
    // Yerleşim (ui/layout.ts) Dünya merkezini değiştirince görüntüyü yeniden kaydır.
    const stop = onSceneViewChange(() => {
      applyViewOffset(camera, size)
      invalidate()
    })
    return () => {
      stop()
      camera.clearViewOffset()
    }
  }, [camera, size, invalidate])

  return null
}

/** Fareyle döndürme ve yumuşak, sınırlı zoom. */
export function SceneControls() {
  const reducedMotion = useReducedMotion()

  return (
    <>
      <ViewOffset />
      <OrbitControls
        makeDefault
        target={[0, 0, 0]}
        enablePan={false}
        enableDamping={!reducedMotion}
        dampingFactor={0.06}
        rotateSpeed={0.45}
        zoomSpeed={0.5}
        minDistance={Math.max(CAMERA.minDistance, EARTH_RADIUS * 1.6)}
        maxDistance={CAMERA.maxDistance}
        minPolarAngle={Math.PI * 0.18}
        maxPolarAngle={Math.PI * 0.82}
      />
    </>
  )
}
