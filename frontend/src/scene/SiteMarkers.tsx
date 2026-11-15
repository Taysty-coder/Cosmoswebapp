import { useMemo, useRef, useState } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { DoubleSide, Quaternion, Vector3, type Group } from 'three'
import { siteLocalVector } from '../analysis/geo'
import { boxCenter } from '../future/types'
import { useCosmicStore } from '../store/useCosmicStore'
import { EARTH_RADIUS, SCENE_COLORS } from './constants'
import { intro } from './intro'
import { markerLayerFor } from './markerLayer'

/** İşaretler bulut katmanının (1,008) hemen üstünde durur. */
const MARKER_RADIUS = EARTH_RADIUS * 1.012
const FORWARD = new Vector3(0, 0, 1)

type Role = 'primary' | 'compare' | null

interface MarkerProps {
  id: string
  latitude: number
  longitude: number
  label: string
  role: Role
  badge?: string | null
  /** Etiket her zaman görünür (ülke işaretleri); değilse yalnızca seçili ya da üzerindeyken. */
  alwaysLabel?: boolean
  onSelect: (id: string) => void
}

function GlobeMarker({ id, latitude, longitude, label, role, badge = null, alwaysLabel = false, onSelect }: MarkerProps) {
  const group = useRef<Group>(null)
  const scratch = useRef(new Vector3())
  const [hovered, setHovered] = useState(false)
  // Dünya'nın arka yüzündeki işaret görünmez; tıklanamaz ve etiketi çizilmez.
  const [facing, setFacing] = useState(true)
  const normalWorld = useRef(new Vector3())

  const { position, quaternion } = useMemo(() => {
    const normal = new Vector3(...siteLocalVector(latitude, longitude))
    return {
      position: normal.clone().multiplyScalar(MARKER_RADIUS),
      quaternion: new Quaternion().setFromUnitVectors(FORWARD, normal),
    }
  }, [latitude, longitude])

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
    onSelect(id)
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
      {facing && (alwaysLabel || role || hovered) && (
        <Html center position={[0, 0.03, 0]} zIndexRange={[8, 0]} style={{ pointerEvents: 'none' }}>
          <span className={`site-label${alwaysLabel && !role ? ' site-label-muted' : ''}`}>
            {badge && <b>{badge}</b>}
            {label}
          </span>
        </Html>
      )}
    </group>
  )
}

/**
 * Çalışma alanlarının ve ülke örnek kutularının Dünya üzerindeki seçilebilir işaretleri.
 * Dünya mesh'inin çocuğudur, onunla birlikte döner. İşaret bir noktadır; kaynak hücresi
 * ya da ülke sınırı çizilmez.
 */
export function SiteMarkers() {
  const layer = useCosmicStore((state) => markerLayerFor(state.activeView))
  const sites = useCosmicStore((state) => state.sites)
  const selectedSiteId = useCosmicStore((state) => state.selectedSiteId)
  const compareSiteId = useCosmicStore((state) => state.compareSiteId)
  const selectSite = useCosmicStore((state) => state.selectSite)
  const countries = useCosmicStore((state) => state.countryCatalog)
  const selectedCountries = useCosmicStore((state) => state.emissionsSelection.countries)
  const toggleCountry = useCosmicStore((state) => state.toggleCountry)

  if (layer === 'countries') {
    return (
      <>
        {countries.map((country) => {
          // Konum: backend'deki örnek kutunun merkezi (/api/future/countries).
          const center = boxCenter(country.box)
          const selected = selectedCountries.includes(country.iso)
          return (
            <GlobeMarker
              key={country.iso} id={country.iso} latitude={center.latitude} longitude={center.longitude}
              label={country.name} role={selected ? 'primary' : null} alwaysLabel
              onSelect={(iso) => toggleCountry(iso as typeof country.iso)}
            />
          )
        })}
      </>
    )
  }
  if (layer !== 'sites') return null
  return (
    <>
      {sites.map((site) => {
        const role: Role = site.id === selectedSiteId ? 'primary' : site.id === compareSiteId ? 'compare' : null
        return (
          <GlobeMarker
            key={site.id} id={site.id} latitude={site.latitude} longitude={site.longitude} label={site.name}
            role={role} badge={role === 'primary' ? 'A' : role === 'compare' ? 'B' : null} onSelect={selectSite}
          />
        )
      })}
    </>
  )
}
