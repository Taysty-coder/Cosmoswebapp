import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { Box3, Euler, Vector3, type Mesh, type MeshStandardMaterial } from 'three'
import { AstronautRig } from './AstronautRig'
import { SCENE_COLORS } from './constants'

/**
 * NASA 3D Resources "Astronaut" modeli (bkz. public/models/SOURCES.md).
 * Tek parça bir ağdır, iskeleti yoktur: duruşu değiştirilemez, yalnızca döndürülür.
 */
export const ASTRONAUT_MODEL_URL = '/models/astronaut.glb'
/** Model Draco ile sıkıştırılmış; çözücü public/draco altından yüklenir. */
const DRACO_PATH = '/draco/'

/** Astronotun sahne birimi olarak boyu. */
const HEIGHT = 1.0
/** Dinlenme duruşu: Dünya'ya doğru hafif dönük, serbest süzülüyormuş gibi eğik. */
const POSE = new Euler(0.06, -0.45, 0.07)

const VISOR_MATERIAL = /_2$/

export function Astronaut() {
  const { scene } = useGLTF(ASTRONAUT_MODEL_URL, DRACO_PATH)

  const { scale, offset, hand } = useMemo(() => {
    scene.updateMatrixWorld(true)
    const box = new Box3().setFromObject(scene)
    const center = box.getCenter(new Vector3())
    const size = box.getSize(new Vector3())
    const scale = HEIGHT / size.y

    // Panelin bağlanacağı el: Dünya tarafına (−x) en çok uzanan uç.
    const handPoint = new Vector3()
    let count = 0
    const vertex = new Vector3()
    const threshold = box.min.x + size.x * 0.035
    scene.traverse((object) => {
      const mesh = object as Mesh
      if (!mesh.isMesh) return

      const material = mesh.material as MeshStandardMaterial
      if (VISOR_MATERIAL.test(material.name)) {
        // Vizör: ortamı (Dünya'nın ışığını) yansıtan koyu, parlak yüzey.
        material.map = null
        material.color.set('#b9c8e6')
        material.metalness = 1
        material.roughness = 0.07
        material.envMapIntensity = 1.4
        material.needsUpdate = true
      } else {
        material.envMapIntensity = 0.2
      }

      const positions = mesh.geometry.attributes.position
      for (let i = 0; i < positions.count; i++) {
        vertex.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld)
        if (vertex.x <= threshold) {
          handPoint.add(vertex)
          count++
        }
      }
    })
    handPoint.divideScalar(Math.max(count, 1))

    // Model uzayından gövde uzayına: ortala, ölçekle, döndür.
    const hand = handPoint
      .sub(center)
      .multiplyScalar(scale)
      .applyEuler(POSE)

    return { scale, offset: center.clone().multiplyScalar(-1), hand: hand.toArray() }
  }, [scene])

  return (
    <AstronautRig hand={hand}>
      {/* Güneş (sol üst) ve Dünya'dan yansıyan mavi dolgu. */}
      <directionalLight position={[-3, 2.5, 2.5]} intensity={1.3} color="#fff6e8" />
      <directionalLight position={[-2, -1.5, 1]} intensity={0.16} color={SCENE_COLORS.electric} />
      {/* Hologram panelin ele ve göğse vurduğu küçük cyan ışıklar. */}
      <pointLight position={[hand[0], hand[1] + 0.12, hand[2] + 0.25]} intensity={0.35} distance={1.2} color={SCENE_COLORS.cyan} />
      <pointLight position={[0.35, 0.3, 0.6]} intensity={0.18} distance={1.4} color={SCENE_COLORS.cyan} />

      <group rotation={POSE} scale={scale}>
        <primitive object={scene} position={offset} />
      </group>
    </AstronautRig>
  )
}
