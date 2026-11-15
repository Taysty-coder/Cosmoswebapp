import { useRef, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { Group, PerspectiveCamera } from 'three'
import { astronautAnchor } from '../ui/layout'
import { CAMERA } from './constants'
import { intro } from './intro'
import { useReducedMotion } from './useReducedMotion'
import { viewCenter } from './viewOffset'

/** Astronotun kameraya uzaklığı (sahne birimi). */
const DEPTH = 3
/** Astronot gövdesinin boyu (sahne birimi; bkz. Astronaut.tsx `HEIGHT`). */
const BODY_HEIGHT = 1

interface AstronautRigProps {
  children: ReactNode
}

/**
 * Astronotu kameraya bağlı tutar: kamera Dünya'nın çevresinde dönse de astronot
 * ekranda sabit kalır. Geniş ekranda sağ altta, küçük ASTRA panelinin üstünde
 * durur (konum ui/layout.ts `astronautAnchor`). Panele bağlanması A5'te yapılacak.
 */
export function AstronautRig({ children }: AstronautRigProps) {
  const rig = useRef<Group>(null)
  const body = useRef<Group>(null)
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const size = useThree((state) => state.size)
  const reducedMotion = useReducedMotion()

  useFrame(({ clock }) => {
    if (!rig.current || !body.current) return

    // Kameraya bağla.
    camera.updateMatrixWorld()
    rig.current.position.copy(camera.position)
    rig.current.quaternion.copy(camera.quaternion)

    // Ekran oranını kamera uzayına çevir. Görüntü Dünya'yı yerleştirmek için
    // kaydırılıp küçültülebildiğinden (bkz. viewOffset.ts) aynı dönüşüm buraya uygulanır;
    // astronot ekranda aynı yerde ve aynı boyda kalır.
    const halfHeight = DEPTH * Math.tan((CAMERA.fov * Math.PI) / 360)
    const halfWidth = halfHeight * (size.width / size.height)
    const view = viewCenter(size)
    const anchor = astronautAnchor(size.width, size.height)
    const restX = 2 * view.scale * (anchor.x - view.x) * halfWidth
    // Geniş ekranda boy piksel olarak sabittir; görüntü küçültmesi de geri alınır.
    const pxPerUnit = size.height / (2 * halfHeight)
    const bodyScale = view.scale * (anchor.heightPx === null ? 1 : anchor.heightPx / (BODY_HEIGHT * pxPerUnit))
    const lift = anchor.from === 'bottom' ? (BODY_HEIGHT / 2) * bodyScale : 0
    const restY = 2 * view.scale * (view.y - anchor.y) * halfHeight + lift

    // Açılış kayması ve hafif süzülme.
    const t = reducedMotion ? 0 : clock.elapsedTime
    const enter = 1 - intro.astronaut
    body.current.scale.setScalar(bodyScale)
    body.current.position.set(restX + enter * halfWidth * 0.9 * view.scale, restY + Math.sin(t * 0.55) * 0.022 * view.scale, -DEPTH)
    body.current.rotation.z = Math.sin(t * 0.37) * 0.018
    body.current.visible = intro.astronaut > 0.001
  })

  return (
    <group ref={rig}>
      <group ref={body}>{children}</group>
    </group>
  )
}
