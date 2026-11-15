import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import gsap from 'gsap'
import { Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { angleBetween, meanDirection, rotationToAzimuth, siteLocalVector, type Vec3 } from '../analysis/geo'
import { useCosmicStore } from '../store/useCosmicStore'
import { EARTH_AXIAL_TILT, SITE_FOCUS, SPLIT_LAYOUT_MIN_WIDTH } from './constants'
import { earthRig, sceneView } from './earthRig'
import { useReducedMotion } from './useReducedMotion'
import { applyViewOffset, overviewDistance } from './viewOffset'

const Y_AXIS = new Vector3(0, 1, 0)
const Z_AXIS = new Vector3(0, 0, 1)
const IDENTITY = new Quaternion()

interface ControlsLike {
  enabled: boolean
  update: () => void
}

/**
 * Seçili çalışma alanına sinematik kamera geçişi (GSAP).
 *
 * Dünya, alanı gündüz tarafındaki sabit bir yöne getirecek şekilde döner; kamera
 * aynı anda alanın üstüne iner. Geçiş sürerken yeni seçim gelirse eski geçiş
 * durdurulur ve kamera bulunduğu yerden yeni hedefe yönelir. Kullanıcı sahneyi
 * tutarsa geçiş bırakılır. Azaltılmış harekette kamera doğrudan konumlanır.
 */
export function SiteFlight() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const controls = useThree((state) => state.controls) as ControlsLike | null
  const gl = useThree((state) => state.gl)
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)
  const reducedMotion = useReducedMotion()

  const sites = useCosmicStore((state) => state.sites)
  const selectedSiteId = useCosmicStore((state) => state.selectedSiteId)
  const compareSiteId = useCosmicStore((state) => state.compareSiteId)
  const panelOpen = useCosmicStore((state) => state.analysisPanelOpen)
  // Alt sayfa açılıp kapanınca odak uzaklığı (sceneView.focusDistance) değişir.
  const sheetOpen = useCosmicStore((state) => state.siteSheet !== null)

  const tween = useRef<gsap.core.Tween | null>(null)
  const latest = useRef({ size, controls })
  latest.current = { size, controls }
  const wide = size.width >= SPLIT_LAYOUT_MIN_WIDTH

  // Kullanıcı sahneyi tutarsa ya da tekerleği çevirirse denetim ona geçer.
  useEffect(() => {
    const cancel = () => {
      if (!tween.current?.isActive()) return
      tween.current.kill()
      if (latest.current.controls) latest.current.controls.enabled = true
    }
    const element = gl.domElement
    element.addEventListener('pointerdown', cancel)
    element.addEventListener('wheel', cancel, { passive: true })
    return () => {
      element.removeEventListener('pointerdown', cancel)
      element.removeEventListener('wheel', cancel)
    }
  }, [gl])

  useEffect(() => {
    const mesh = earthRig.mesh
    if (!mesh) return
    const locals: Vec3[] = [selectedSiteId, compareSiteId]
      .map((id) => sites.find((site) => site.id === id))
      .filter((site) => site !== undefined)
      .map((site) => siteLocalVector(site.latitude, site.longitude))
    const focused = locals.length > 0
    const currentSize = latest.current.size

    const start = {
      direction: camera.position.clone().normalize(),
      distance: camera.position.length(),
      rotation: mesh.rotation.y,
      lift: sceneView.lift,
    }
    const openLift = !wide ? SITE_FOCUS.mobileLift : focused ? SITE_FOCUS.lift : SITE_FOCUS.overviewLift
    const end = { ...start, lift: panelOpen ? openLift : 0 }
    if (focused) {
      const local = meanDirection(locals)
      end.rotation = rotationToAzimuth(local, SITE_FOCUS.azimuth, start.rotation)
      end.direction = new Vector3(...local).applyAxisAngle(Y_AXIS, end.rotation).applyAxisAngle(Z_AXIS, -EARTH_AXIAL_TILT)
      // İki alan birlikte görünsün diye aralarındaki açı kadar uzaklaşılır.
      const spread = locals.length === 2 ? angleBetween(locals[0], locals[1]) : 0
      // Geniş ekranda disk paneller arasındaki boşluğa sığacak kadar uzakta kalınır.
      end.distance = Math.max(SITE_FOCUS.distance + spread * SITE_FOCUS.spreadFactor, sceneView.focusDistance)
    } else if (earthRig.spinPaused) {
      end.distance = overviewDistance(currentSize) // odaktan çıkış: genel görünüme dön
    }
    earthRig.spinPaused = focused

    const turn = new Quaternion().setFromUnitVectors(start.direction, end.direction)
    const partial = new Quaternion()
    const apply = (progress: number) => {
      const direction = start.direction.clone().applyQuaternion(partial.copy(IDENTITY).slerp(turn, progress))
      camera.position.copy(direction.multiplyScalar(gsap.utils.interpolate(start.distance, end.distance, progress)))
      camera.lookAt(0, 0, 0)
      mesh.rotation.y = gsap.utils.interpolate(start.rotation, end.rotation, progress)
      sceneView.lift = gsap.utils.interpolate(start.lift, end.lift, progress)
      applyViewOffset(camera, latest.current.size)
      invalidate()
    }
    const release = () => {
      if (latest.current.controls) {
        latest.current.controls.enabled = true
        latest.current.controls.update()
      }
    }

    const interrupted = tween.current?.isActive() ?? false
    tween.current?.kill()
    const unchanged = start.distance === end.distance && start.lift === end.lift
      && start.rotation === end.rotation && start.direction.equals(end.direction)
    if (unchanged) {
      release() // kesilen geçiş denetimleri kapalı bırakmasın
      return
    }
    if (reducedMotion) {
      apply(1)
      release()
      return
    }
    if (latest.current.controls) latest.current.controls.enabled = false
    const progress = { value: 0 }
    tween.current = gsap.to(progress, {
      value: 1,
      duration: focused ? SITE_FOCUS.duration : SITE_FOCUS.duration * 0.75,
      // Yarıda kesilen geçiş duraksamadan yeni hedefe akar; durgun kamera yumuşak kalkar.
      ease: interrupted ? 'power2.out' : 'power3.inOut',
      onUpdate: () => apply(progress.value),
      onComplete: release,
    })
    // Boyut değişimi geçişi yeniden başlatmaz; yalnızca seçim ve panel durumu başlatır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSiteId, compareSiteId, panelOpen, sheetOpen, sites, wide, reducedMotion, camera, invalidate])

  useEffect(() => () => {
    tween.current?.kill()
  }, [])

  return null
}
