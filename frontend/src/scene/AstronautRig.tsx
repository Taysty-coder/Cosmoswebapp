import { useEffect, useRef, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Euler, MathUtils, Quaternion, Vector3, type Group, type PerspectiveCamera } from 'three'
import { astronautAnchor, astronautDock, rootRem } from '../ui/layout'
import { astronautClip, onPresenceChange, presence } from './astraPresence'
import { CAMERA } from './constants'
import { intro } from './intro'
import { useReducedMotion } from './useReducedMotion'
import { viewCenter } from './viewOffset'

/** Astronotun kameraya uzaklığı (sahne birimi). */
const DEPTH = 3
/** Astronot gövdesinin boyu (sahne birimi; bkz. Astronaut.tsx `HEIGHT`). */
const BODY_HEIGHT = 1

/** Ana ekran duruşu: Dünya'ya doğru hafif dönük, serbest süzülüyormuş gibi eğik. */
const HERO_POSE = new Quaternion().setFromEuler(new Euler(0.06, -0.38, 0.07))
/** Panel köşesindeki duruş: kullanıcıya daha dönük, sohbete doğru hafif eğik. */
const DOCK_POSE = new Quaternion().setFromEuler(new Euler(0.06, -0.05, 0))

/** Geçiş düz çizgi değil hafif yaydır: orta noktada ekran yüksekliğinin bu oranı kadar yukarı sapar. */
const ARC = 0.05
/** Süzülme genliği (piksel): ana ekranda ve panel köşesinde. */
const FLOAT_PX = { hero: 7, dock: 2.5 }
/** İmleci izleme sınırı (radyan; yaklaşık 8° sağ–sol, 5° yukarı–aşağı) ve sönüm katsayısı. */
const LOOK = { yaw: 0.14, pitch: 0.09, damping: 3.5 }
/** Yanıt beklerken sohbete doğru eğilme ve yanıt bitince tek baş eğme (radyan). */
const THINK_LEAN = 0.07
const NOD = 0.1

const look = new Quaternion()
const lookEuler = new Euler()
const clipNormal = new Vector3()

interface AstronautRigProps {
  /** Gövdeyle birlikte taşınan ama dönmeyen öğeler (ışıklar). */
  lights?: ReactNode
  children: ReactNode
}

/**
 * Astronotu kameraya bağlı tutar: kamera Dünya'nın çevresinde dönse de astronot ekranda
 * sabit kalır. Yeri ekran pikselinden kamera uzayına çevrilir.
 *
 * İki hedef arasında `presence.dock` ile ara değer alır (aynı model, aynı sahne örneği):
 * - 0: küçük sohbet kartının üstündeki büyük astronot (ui/layout.ts `astronautAnchor`).
 * - 1: açık panelin sağ üst kenarından yükselen küçük astronot (`astronautDock`). Hedef her
 *   karede panelin o anki ölçüsünden hesaplanır; panel CSS geçişiyle hareket ederken
 *   astronot onunla birlikte gider.
 * Süzülme, imleç izleme ve yanıt tepkileri ana geçişin üstüne ayrı katmanlar olarak eklenir.
 *
 * Küçük astronotun panel kenarının altında kalan kısmı `astronautClip` düzlemiyle kesilir;
 * bunun için Canvas'ta `localClippingEnabled` açıktır (SceneCanvas.tsx).
 */
export function AstronautRig({ lights, children }: AstronautRigProps) {
  const rig = useRef<Group>(null)
  const body = useRef<Group>(null)
  const pivot = useRef<Group>(null)
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)
  const reducedMotion = useReducedMotion()
  const pointer = useRef({ x: 0, y: 0, active: false })
  const lookAngles = useRef({ yaw: 0, pitch: 0 })

  // İsteğe bağlı çizimde (azaltılmış hareket) durum değişince kare iste.
  useEffect(() => onPresenceChange(invalidate), [invalidate])

  useEffect(() => {
    if (reducedMotion) return
    const move = (event: PointerEvent) => {
      // Dokunmatik ekranda imleç yoktur; parmak hareketi izlenmez.
      if (event.pointerType === 'touch') return
      pointer.current.x = event.clientX
      pointer.current.y = event.clientY
      pointer.current.active = true
    }
    const leave = () => {
      pointer.current.active = false
    }
    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [reducedMotion])

  useFrame(({ clock }, delta) => {
    if (!rig.current || !body.current || !pivot.current) return

    // Kameraya bağla.
    camera.updateMatrixWorld()
    rig.current.position.copy(camera.position)
    rig.current.quaternion.copy(camera.quaternion)

    // Ekran pikselini kamera uzayına çevir. Görüntü Dünya'yı yerleştirmek için kaydırılıp
    // küçültülebildiğinden (bkz. viewOffset.ts) aynı dönüşüm buraya uygulanır; astronot
    // ekranda aynı yerde ve aynı boyda kalır.
    const halfHeight = DEPTH * Math.tan((CAMERA.fov * Math.PI) / 360)
    const halfWidth = halfHeight * (size.width / size.height)
    const view = viewCenter(size)
    const cameraX = (px: number) => 2 * view.scale * (px / size.width - view.x) * halfWidth
    const cameraY = (py: number) => 2 * view.scale * (view.y - py / size.height) * halfHeight
    const unitsPerPx = (2 * halfHeight * view.scale) / size.height

    // İki hedef: büyük (ana ekran) ve küçük (panel köşesi).
    const rem = rootRem()
    const hero = astronautAnchor(size.width, size.height, rem)
    const heroY = hero.bottom - hero.heightPx / 2
    const panel = presence.panel
    const dock = panel ? presence.dock : 0
    let x = hero.x
    let y = heroY
    let heightPx = hero.heightPx
    let clipY = size.height * 4
    if (dock > 0 && panel) {
      const target = astronautDock(panel.getBoundingClientRect(), size.height, rem)
      x = MathUtils.lerp(hero.x, target.x, dock)
      y = MathUtils.lerp(heroY, target.y, dock) - Math.sin(Math.PI * dock) * ARC * size.height
      // Boy oranla (üstel) küçülür: küçülme hızı göze sabit görünür.
      heightPx = hero.heightPx * Math.pow(target.heightPx / hero.heightPx, dock)
      // Kesim, yolun son yarısında ayak ucundan panel kenarına yükselir.
      clipY = MathUtils.lerp(y + heightPx / 2 + 24, target.clipY, MathUtils.smoothstep(dock, 0.45, 0.95))
    }

    // Süzülme katmanı: geçişin ortasında kısılır ki ana hareketi bozmasın.
    const t = reducedMotion ? 0 : clock.elapsedTime
    const idle = reducedMotion ? 0 : 1 - 0.7 * Math.sin(Math.PI * dock)
    const floatPx = MathUtils.lerp(FLOAT_PX.hero, FLOAT_PX.dock, dock) * idle
    x += Math.sin(t * 0.31 + 1.3) * floatPx * 0.45
    y += Math.sin(t * 0.55) * floatPx

    // Açılış kayması (sağdan girer).
    const enter = 1 - intro.astronaut
    const bodyScale = (heightPx * unitsPerPx) / BODY_HEIGHT
    body.current.scale.setScalar(bodyScale)
    const bodyX = cameraX(x)
    const bodyY = cameraY(y)
    body.current.position.set(bodyX + enter * halfWidth * 0.9 * view.scale, bodyY, -DEPTH)
    body.current.visible = intro.astronaut > 0.001

    // Bakış: imleç (ya da yazarken mesaj kutusu) yönünde sınırlı ve sönümlü dönüş.
    let yaw = 0
    let pitch = 0
    if (!reducedMotion) {
      const input = document.activeElement?.id === 'astra-input' ? document.activeElement.getBoundingClientRect() : null
      const focusX = input ? input.left + input.width / 2 : pointer.current.active ? pointer.current.x : null
      const focusY = input ? input.top : pointer.current.active ? pointer.current.y : null
      if (focusX !== null && focusY !== null) {
        yaw = MathUtils.clamp((focusX - x) / (size.width * 0.4), -1, 1) * LOOK.yaw
        pitch = MathUtils.clamp((focusY - y) / (size.height * 0.4), -1, 1) * LOOK.pitch
      }
      lookAngles.current.yaw = MathUtils.damp(lookAngles.current.yaw, yaw, LOOK.damping, delta)
      lookAngles.current.pitch = MathUtils.damp(lookAngles.current.pitch, pitch, LOOK.damping, delta)
    } else {
      lookAngles.current.yaw = 0
      lookAngles.current.pitch = 0
    }

    // Duruş: iki temel duruş arasında geçiş + bakış + yanıt tepkileri + hafif salınım.
    // Panel köşesi görüş alanının kenarındadır; perspektif gövdeyi yana yatık gösterir.
    // Küçük astronot bu yüzden kameraya doğru çevrilir (`dock` ile ağırlıklı).
    lookEuler.set(
      dock * Math.atan2(bodyY, DEPTH) + lookAngles.current.pitch + presence.think * THINK_LEAN +
        Math.sin(Math.PI * presence.nod) * NOD + Math.sin(t * 0.41) * 0.02 * idle,
      -dock * Math.atan2(bodyX, DEPTH) + lookAngles.current.yaw + Math.sin(t * 0.23) * 0.045 * idle,
      Math.sin(t * 0.37) * MathUtils.lerp(0.03, 0.012, dock) * idle,
    )
    pivot.current.quaternion.copy(HERO_POSE).slerp(DOCK_POSE, dock).premultiply(look.setFromEuler(lookEuler))

    // Kesim düzlemi: ekranda yatay bir çizgi, kameranın gözünden geçen bir düzlemdir.
    clipNormal.set(0, DEPTH, cameraY(clipY)).normalize().applyQuaternion(camera.quaternion)
    astronautClip.setFromNormalAndCoplanarPoint(clipNormal, camera.position)
  })

  return (
    <group ref={rig}>
      <group ref={body}>
        {lights}
        <group ref={pivot}>{children}</group>
      </group>
    </group>
  )
}
