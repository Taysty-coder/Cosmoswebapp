import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import {
  Box3, Object3D, Vector3,
  type DirectionalLight, type Mesh, type MeshStandardMaterial, type PointLight,
} from 'three'
import { AstronautRig } from './AstronautRig'
import { astronautClip, presence } from './astraPresence'
import { BONE_SIDE, RELAXED_POSE, poseQuaternion, rigAstronaut, type AstronautBones } from './astronautSkeleton'
import { SCENE_COLORS } from './constants'
import { useReducedMotion } from './useReducedMotion'

/**
 * NASA 3D Resources "Astronaut" modeli (bkz. public/models/SOURCES.md).
 * Dosya iskeletsiz, T duruşunda tek parça bir ağdır ve değiştirilmeden yüklenir. Rahat
 * duruş için iskelet ve skin ağırlıkları yükleme anında kurulur (astronautSkeleton.ts).
 */
export const ASTRONAUT_MODEL_URL = '/models/astronaut.glb'
/** Model Draco ile sıkıştırılmış; çözücü public/draco altından yüklenir. */
const DRACO_PATH = '/draco/'

/** Astronotun sahne birimi olarak boyu. */
const HEIGHT = 1.0

const VISOR_MATERIAL = /_2$/

/** Güneş ışığı ve Dünya'dan yansıyan dolgu: şiddetler. */
const KEY_INTENSITY = 2.6
const FILL_INTENSITY = 0.3
/** Arkadan gelen ince cyan kenar ışığı: gövdeyi koyu zeminden ayırır. */
const RIM_INTENSITY = 1.4

/**
 * Boşta salınım: duruşun üstüne eklenen küçük açılar (derece) ve hızları (rad/sn).
 * Her kemiğin hızı ve fazı farklıdır ki hareket mekanik görünmesin.
 */
const SWAY: Record<keyof typeof RELAXED_POSE, { swing: number; drop: number; bend: number; speed: number; phase: number }> = {
  upperArmR: { swing: 2.2, drop: 1.6, bend: 0, speed: 0.47, phase: 0 },
  forearmR: { swing: 0, drop: 0, bend: 4, speed: 0.39, phase: 1.1 },
  upperArmL: { swing: 2.6, drop: 1.4, bend: 0, speed: 0.41, phase: 2.3 },
  forearmL: { swing: 0, drop: 0, bend: 3.4, speed: 0.33, phase: 0.6 },
  thighR: { swing: 2, drop: 0.6, bend: 0, speed: 0.29, phase: 1.7 },
  shinR: { swing: 3, drop: 0, bend: 0, speed: 0.35, phase: 0.2 },
  thighL: { swing: 1.8, drop: 0.5, bend: 0, speed: 0.31, phase: 3.1 },
  shinL: { swing: 2.6, drop: 0, bend: 0, speed: 0.27, phase: 2.6 },
}
const POSED = Object.keys(RELAXED_POSE) as (keyof typeof RELAXED_POSE)[]

interface PreparedModel {
  scale: number
  offset: Vector3
  bones: AstronautBones
  visor: MeshStandardMaterial | null
}

/**
 * useGLTF sahneyi önbellekte tutar; iskelet ve malzeme ayarı sahne başına bir kez yapılır.
 * Sonuç sahnenin kendi `userData` alanında durur ki modül yeniden yüklense de (HMR) aynı
 * ağa ikinci kez iskelet kurulmasın.
 */
function prepare(scene: Object3D): PreparedModel {
  const cached = scene.userData.astra as PreparedModel | undefined
  if (cached) return cached

  // Ölçek ve merkez bağlama (T) duruşundan alınır; boy rahat duruşta da aynıdır.
  scene.updateMatrixWorld(true)
  const box = new Box3().setFromObject(scene)
  const center = box.getCenter(new Vector3())
  const size = box.getSize(new Vector3())

  let bodyMesh: Mesh | null = null
  let visor: MeshStandardMaterial | null = null
  scene.traverse((object) => {
    const mesh = object as Mesh
    if (!mesh.isMesh) return
    const material = mesh.material as MeshStandardMaterial
    if (VISOR_MATERIAL.test(material.name)) {
      // Vizör: ortamı (Dünya'nın ışığını) yansıtan koyu, parlak yüzey. Yanıt beklerken
      // hafifçe ışır (emissive); şiddeti Astronaut her karede yazar.
      material.map = null
      material.color.set('#b9c8e6')
      material.metalness = 1
      material.roughness = 0.07
      material.envMapIntensity = 1.4
      material.emissive.copy(SCENE_COLORS.cyan)
      material.emissiveIntensity = 0
      visor = material
    } else {
      material.envMapIntensity = 0.2
      bodyMesh = mesh
    }
    material.clippingPlanes = [astronautClip]
    material.needsUpdate = true
  })
  if (!bodyMesh) throw new Error('Astronaut model has no body mesh')

  const { bones } = rigAstronaut(bodyMesh)
  const result = { scale: HEIGHT / size.y, offset: center.multiplyScalar(-1), bones, visor }
  scene.userData.astra = result
  return result
}

/** Vizörün ışıma şiddetini yazar (malzeme, önbellekteki sahneye aittir). */
function setVisorGlow(model: PreparedModel, intensity: number): void {
  if (model.visor) model.visor.emissiveIntensity = intensity
}

export function Astronaut() {
  const { scene } = useGLTF(ASTRONAUT_MODEL_URL, DRACO_PATH)
  const model = useMemo(() => prepare(scene), [scene])
  const { scale, offset, bones } = model
  const reducedMotion = useReducedMotion()
  const key = useRef<DirectionalLight>(null)
  const fill = useRef<DirectionalLight>(null)
  const rim = useRef<DirectionalLight>(null)
  const glow = useRef<PointLight>(null)
  const lightTarget = useMemo(() => new Object3D(), [])

  // Yönlü ışıkların hedefi gövdeyle birlikte taşınır; ışık yönü astronot nerede olursa olsun aynı kalır.
  useEffect(() => {
    if (key.current) key.current.target = lightTarget
    if (fill.current) fill.current.target = lightTarget
    if (rim.current) rim.current.target = lightTarget
  }, [lightTarget])

  useFrame(({ clock }) => {
    const t = reducedMotion ? 0 : clock.elapsedTime
    const { dock, full, think, respond } = presence

    // Kemikler: rahat duruş + boşta küçük salınım. Panel köşesinde salınım kısılır.
    const amount = reducedMotion ? 0 : 1 - 0.5 * dock
    for (const name of POSED) {
      const base = RELAXED_POSE[name]
      const sway = SWAY[name]
      const wave = Math.sin(t * sway.speed + sway.phase) * amount
      poseQuaternion(
        { swing: base.swing + sway.swing * wave, drop: base.drop + sway.drop * wave, bend: base.bend + sway.bend * wave },
        BONE_SIDE[name], bones[name].quaternion,
      )
    }

    // Vizör ışığı: beklerken yavaş ve yumuşak atım (2,6 sn), yanıt akarken sabit ve sakin.
    const pulse = reducedMotion ? 0.75 : 0.6 + 0.4 * Math.sin((t * Math.PI * 2) / 2.6)
    const light = think * pulse + respond * 0.55
    setVisorGlow(model, 0.03 + 0.5 * light)

    // Karartma perdesi sohbet açıkken sahneyi kısar; astronot okunaklı kalsın diye ışık artar.
    const boost = 1 + dock * (0.35 + 0.9 * full)
    if (key.current) key.current.intensity = KEY_INTENSITY * boost
    if (fill.current) fill.current.intensity = FILL_INTENSITY * boost
    if (rim.current) rim.current.intensity = RIM_INTENSITY * boost
    // Panelin cyan ışığı göğse vurur; yanıt beklerken vizörle birlikte atar.
    if (glow.current) glow.current.intensity = 0.1 + 0.3 * dock + 0.35 * light
  })

  return (
    <AstronautRig
      lights={
        <group>
          <primitive object={lightTarget} />
          {/* Güneş (sol üst) ve Dünya'dan yansıyan mavi dolgu. */}
          <directionalLight ref={key} position={[-1.4, 2.2, 3]} intensity={KEY_INTENSITY} color="#fff6e8" />
          <directionalLight ref={fill} position={[-2, -1.5, 1]} intensity={FILL_INTENSITY} color={SCENE_COLORS.electric} />
          <directionalLight ref={rim} position={[2.2, 0.8, -2.6]} intensity={RIM_INTENSITY} color={SCENE_COLORS.cyan} />
          {/* Hologram panelin göğse ve kaska vurduğu cyan ışık. */}
          <pointLight ref={glow} position={[-0.15, -0.05, 0.6]} intensity={0.1} distance={1.6} color={SCENE_COLORS.cyan} />
        </group>
      }
    >
      <group scale={scale}>
        <primitive object={scene} position={offset} dispose={null} />
      </group>
    </AstronautRig>
  )
}
