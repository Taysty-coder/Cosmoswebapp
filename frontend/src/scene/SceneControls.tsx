import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { PerspectiveCamera } from 'three'
import { CAMERA, EARTH_RADIUS, EARTH_SCREEN_X, SPLIT_LAYOUT_MIN_WIDTH } from './constants'
import { useReducedMotion } from './useReducedMotion'

/**
 * Görüntüyü yatayda kaydırarak Dünya'yı ekranın solunda tutar. Canvas tam ekran
 * kalır; kamera hedefi (ve döndürme merkezi) Dünya'nın merkezidir.
 */
function ViewOffset() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    const { width, height } = size
    if (width >= SPLIT_LAYOUT_MIN_WIDTH) {
      camera.setViewOffset(width, height, (0.5 - EARTH_SCREEN_X) * width, 0, width, height)
    } else {
      camera.clearViewOffset()
    }
    invalidate()
    return () => camera.clearViewOffset()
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
