import { useEffect, useRef, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3, type Group, type PerspectiveCamera } from 'three'
import { CAMERA, EARTH_SCREEN_X } from './constants'
import { sceneView } from './earthRig'
import { intro } from './intro'
import { useReducedMotion } from './useReducedMotion'

/** Astronotun ekrandaki yatay merkezi (genişliğin oranı) ve kameraya uzaklığı. */
const SCREEN_X = 0.845
const SCREEN_Y = 0.56
const DEPTH = 3

const root = () => document.documentElement

interface AstronautRigProps {
  /** Panelin bağlanacağı elin, gövde uzayındaki konumu. */
  hand: [number, number, number]
  children: ReactNode
}

/**
 * Astronotu kameraya bağlı tutar: kamera Dünya'nın çevresinde dönse de
 * astronot ekranın sağında sabit kalır, böylece ASTRA paneli hep erişilebilir.
 *
 * Elin ekrandaki dinlenme konumunu `--hand-x` / `--hand-y` CSS değişkenlerine
 * yazar; hologram panel (gerçek HTML) ve ışık bağlantısı bu değişkenlerle
 * konumlanır. Süzülme hareketi bu ölçüme katılmaz ki panel yazarken oynamasın.
 */
export function AstronautRig({ hand, children }: AstronautRigProps) {
  const rig = useRef<Group>(null)
  const body = useRef<Group>(null)
  const lastHand = useRef({ x: -1, y: -1 })
  const scratch = useRef(new Vector3())
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const size = useThree((state) => state.size)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    return () => {
      root().style.removeProperty('--hand-x')
      root().style.removeProperty('--hand-y')
      delete root().dataset.hand
    }
  }, [])

  useFrame(({ clock }) => {
    if (!rig.current || !body.current) return

    // Kameraya bağla.
    camera.updateMatrixWorld()
    rig.current.position.copy(camera.position)
    rig.current.quaternion.copy(camera.quaternion)

    // Ekran oranını kamera uzayına çevir. Görüntü Dünya'yı sola almak için
    // kaydırıldığından (bkz. SceneControls) aynı kayma buraya eklenir.
    const halfHeight = DEPTH * Math.tan((CAMERA.fov * Math.PI) / 360)
    const halfWidth = halfHeight * (size.width / size.height)
    const shift = 0.5 - EARTH_SCREEN_X
    const restX = ((SCREEN_X + shift) * 2 - 1) * halfWidth
    // Analiz paneli açıkken görüntü yukarı kayar; astronot yerinde kalsın diye aynı kayma geri alınır.
    const restY = (1 - (SCREEN_Y + sceneView.lift) * 2) * halfHeight

    // 1) Dinlenme duruşunda elin ekran konumunu ölç.
    body.current.position.set(restX, restY, -DEPTH)
    body.current.rotation.z = 0
    rig.current.updateMatrixWorld(true)
    const point = scratch.current.set(...hand)
    body.current.localToWorld(point).project(camera)
    const x = Math.round(((point.x + 1) / 2) * size.width)
    const y = Math.round(((1 - point.y) / 2) * size.height)
    if (x !== lastHand.current.x || y !== lastHand.current.y) {
      lastHand.current = { x, y }
      root().style.setProperty('--hand-x', `${x}px`)
      root().style.setProperty('--hand-y', `${y}px`)
      root().dataset.hand = 'on'
    }

    // 2) Açılış kayması ve hafif süzülme.
    const t = reducedMotion ? 0 : clock.elapsedTime
    const enter = 1 - intro.astronaut
    body.current.position.x = restX + enter * halfWidth * 0.9
    body.current.position.y = restY + Math.sin(t * 0.55) * 0.022
    body.current.rotation.z = Math.sin(t * 0.37) * 0.018
    body.current.visible = intro.astronaut > 0.001
  })

  return (
    <group ref={rig}>
      <group ref={body}>{children}</group>
    </group>
  )
}
