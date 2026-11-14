import { useMemo, useRef, useState } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { DoubleSide, Quaternion, Vector3, type Group } from 'three'
import { siteLocalVector } from '../analysis/geo'
import type { Site } from '../analysis/types'
import { useCosmicStore } from '../store/useCosmicStore'
import { EARTH_RADIUS, SCENE_COLORS } from './constants'
import { intro } from './intro'

/** İşaretler bulut katmanının (1,008) hemen üstünde durur. */
const MARKER_RADIUS = EARTH_RADIUS * 1.012
const FORWARD = new Vector3(0, 0, 1)

type Role = 'primary' | 'compare' | null

function SiteMarker({ site, role, onSelect }: { site: Site; role: Role; onSelect: (id: string) => void }) {
  const group = useRef<Group>(null)
  const scratch = useRef(new Vector3())
  const [hovered, setHovered] = useState(false)
  // Dünya'nın arka yüzündeki işaret görünmez; tıklanamaz ve etiketi çizilmez.
  const [facing, setFacing] = useState(true)
  const normalWorld = useRef(new Vector3())

  const { position, quaternion } = useMemo(() => {
    const normal = new Vector3(...siteLocalVector(site.latitude, site.longitude))
    return {
      position: normal.clone().multiplyScalar(MARKER_RADIUS),
      quaternion: new Quaternion().setFromUnitVectors(FORWARD, normal),
    }
  }, [site.latitude, site.longitude])

  useFrame(({ camera }) => {
    if (!group.current) return
    // Ekrandaki boyut yaklaşık sabit kalsın: işaret kameraya uzaklığıyla ölçeklenir.
    const distance = group.current.getWorldPosition(scratch.current).distanceTo(camera.position)
    group.current.scale.setScalar(distance)
    group.current.visible = intro.earth > 0.9
    const toCamera = normalWorld.current.copy(camera.position).sub(scratch.current)
    const outward = scratch.current.clone().normalize()
    const nowFacing = outward.dot(toCamera) > 0
    if (nowFacing !== facing) setFacing(nowFacing)
  })

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (!facing) return // Dünya olay işleyicisi taşımadığı için arka yüzdeki işaret de ışına takılır
    event.stopPropagation()
    if (event.delta > 5) return // sürükleme bir seçim değildir
    onSelect(site.id)
  }
  const handleOver = (event: ThreeEvent<PointerEvent>) => {
    if (!facing) return
    event.stopPropagation()
    setHovered(true)
    document.body.style.cursor = 'pointer'
  }
  const handleOut = () => {
    setHovered(false)
    document.body.style.cursor = ''
  }

  const color = role ? SCENE_COLORS.ice : SCENE_COLORS.cyan
  const badge = role === 'primary' ? 'A' : role === 'compare' ? 'B' : null

  return (
    <group ref={group} position={position} quaternion={quaternion}>
      {/* Görünmez, işaretten büyük tıklama alanı. */}
      <mesh onClick={handleClick} onPointerOver={handleOver} onPointerOut={handleOut}>
        <circleGeometry args={[0.017, 20]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} side={DoubleSide} />
      </mesh>
      <mesh>
        <circleGeometry args={[0.0046, 20]} />
        <meshBasicMaterial color={color} toneMapped={false} side={DoubleSide} />
      </mesh>
      {/* Seçim yalnızca renkle değil biçimle de ayrışır: A çift halka, B kare çerçeve. */}
      <mesh rotation-z={role === 'compare' ? Math.PI / 4 : 0}>
        <ringGeometry args={role === 'compare' ? [0.0098, 0.0122, 4] : [0.0072, 0.0086, 32]} />
        <meshBasicMaterial color={color} toneMapped={false} side={DoubleSide}
          transparent opacity={role || hovered ? 1 : 0.75} />
      </mesh>
      {role === 'primary' && (
        <mesh>
          <ringGeometry args={[0.0108, 0.0118, 40]} />
          <meshBasicMaterial color={color} toneMapped={false} side={DoubleSide} />
        </mesh>
      )}
      {facing && (role || hovered) && (
        <Html center position={[0, 0.03, 0]} zIndexRange={[8, 0]} style={{ pointerEvents: 'none' }}>
          <span className="site-label">
            {badge && <b>{badge}</b>}
            {site.name}
          </span>
        </Html>
      )}
    </group>
  )
}

/**
 * Çalışma alanlarının Dünya üzerindeki seçilebilir işaretleri. Dünya mesh'inin
 * çocuğudur, onunla birlikte döner. İşaret bir noktadır; kaynak hücresi çizilmez.
 */
export function SiteMarkers() {
  const sites = useCosmicStore((state) => state.sites)
  const selectedSiteId = useCosmicStore((state) => state.selectedSiteId)
  const compareSiteId = useCosmicStore((state) => state.compareSiteId)
  const selectSite = useCosmicStore((state) => state.selectSite)

  return (
    <>
      {sites.map((site) => (
        <SiteMarker
          key={site.id}
          site={site}
          role={site.id === selectedSiteId ? 'primary' : site.id === compareSiteId ? 'compare' : null}
          onSelect={selectSite}
        />
      ))}
    </>
  )
}
