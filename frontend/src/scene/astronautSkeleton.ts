import {
  Bone, Float32BufferAttribute, Quaternion, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3,
  type Mesh,
} from 'three'

/**
 * NASA "Astronaut" modeli iskeletsiz tek parça bir ağdır ve T duruşundadır. Dosyayı
 * değiştirmeden rahat bir duruş verebilmek için yükleme anında burada gerçek bir iskelet
 * ve skin ağırlıkları kurulur (three.js SkinnedMesh; ağ köşeleri elle bükülmez).
 *
 * Ağırlıklar bir sanatçının boyadığı ağırlıklar değildir: modelin ölçülen geometrisinden
 * hesaplanır. T duruşunda kollar x ekseni boyunca düz uzandığı için eklem bölgeleri tek
 * boyutlu yumuşak geçişlerle ayrılabilir. Parmak, bilek, bel ve boyun eklemi yoktur.
 *
 * Model uzayı (ağın kendi koordinatları; birim modelin kendi birimi, boy ≈ 74):
 *   x: sağ–sol, y: derinlik (−y ön, +y sırt çantası), z: yukarı.
 * Ölçüler ağın köşe dağılımından çıkarıldı: kol z 12–22 ve |x| 13–34,5 aralığında,
 * gövde yarı genişliği ≈ 13, bacak ayrımı z ≈ −11, ayak tabanı z ≈ −37.
 */
export const JOINTS = {
  shoulder: { x: 12.8, y: -3.3, z: 17.3 },
  elbow: { x: 23, y: -3.6, z: 17 },
  hip: { x: 6.8, y: -3, z: -10.5 },
  knee: { x: 7.6, y: -3.5, z: -23.5 },
} as const

/** Kemik sırası; skinIndex değerleri bu dizinin indisleridir. */
export const BONE_NAMES = [
  'root',
  'upperArmR', 'forearmR', 'upperArmL', 'forearmL',
  'thighR', 'shinR', 'thighL', 'shinL',
] as const
export type BoneName = (typeof BONE_NAMES)[number]

const BONE_INDEX = Object.fromEntries(BONE_NAMES.map((name, index) => [name, index])) as Record<BoneName, number>

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * Bir köşenin kemik ağırlıkları (toplamı 1). Saf fonksiyon; `+x` taraf "R", `−x` taraf "L"
 * diye adlandırılır (modelin kendi sağı/solu değil, yalnızca eksen işareti).
 */
export function vertexWeights(x: number, y: number, z: number): Partial<Record<BoneName, number>> {
  const ax = Math.abs(x)
  const side = x >= 0 ? 'R' : 'L'

  // Kol: omuz çevresinde yumuşak geçiş. Gövdenin omuz hizasındaki köşeleri de kısmen
  // etkilenir; sırt çantası (+y) ve kol hizası dışındaki gövde etkilenmez.
  const beyondShoulder = smoothstep(JOINTS.shoulder.x - 2.2, JOINTS.shoulder.x + 2.6, ax)
  const armBand = smoothstep(10.5, 13, z) * (1 - smoothstep(23, 25, z)) * (1 - smoothstep(1.5, 4.5, y))
  const clearlyArm = smoothstep(14.5, 16, ax)
  const arm = beyondShoulder * (armBand + (1 - armBand) * clearlyArm)
  const fore = arm * smoothstep(JOINTS.elbow.x - 2.5, JOINTS.elbow.x + 2.5, ax)

  // Bacak: kalçanın altında başlar; iki bacak arasındaki orta bölge iki tarafa paylaştırılır.
  const leg = (1 - arm) * (1 - smoothstep(-15, -8.5, z))
  const shin = 1 - smoothstep(JOINTS.knee.z - 3, JOINTS.knee.z + 3, z)
  const right = smoothstep(-1.5, 1.5, x)

  const weights: Partial<Record<BoneName, number>> = {}
  const add = (name: BoneName, value: number) => {
    if (value > 1e-4) weights[name] = (weights[name] ?? 0) + value
  }
  add(`upperArm${side}`, arm - fore)
  add(`forearm${side}`, fore)
  add('thighR', leg * right * (1 - shin))
  add('shinR', leg * right * shin)
  add('thighL', leg * (1 - right) * (1 - shin))
  add('shinL', leg * (1 - right) * shin)
  add('root', 1 - arm - leg)
  return weights
}

/** Köşe konumlarından `skinIndex` ve `skinWeight` dizilerini üretir (köşe başına en çok 4 kemik). */
export function buildSkinAttributes(positions: ArrayLike<number>): { indices: Uint16Array; weights: Float32Array } {
  const count = positions.length / 3
  const indices = new Uint16Array(count * 4)
  const weights = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const entries = Object.entries(vertexWeights(positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
    const total = entries.reduce((sum, [, value]) => sum + value, 0) || 1
    entries.forEach(([name, value], slot) => {
      indices[4 * i + slot] = BONE_INDEX[name as BoneName]
      weights[4 * i + slot] = value / total
    })
    if (entries.length === 0) weights[4 * i] = 1
  }
  return { indices, weights }
}

export type AstronautBones = Record<BoneName, Bone>

/**
 * İskeletsiz ağı aynı geometri ve malzemeyle bir SkinnedMesh'e çevirir ve sahnede yerine
 * koyar. Kemikler bağlama anında model eksenleriyle hizalıdır; dönüşleri model eksenlerine
 * göre okunur.
 */
export function rigAstronaut(mesh: Mesh): { skinned: SkinnedMesh; bones: AstronautBones } {
  const geometry = mesh.geometry
  const { indices, weights } = buildSkinAttributes(geometry.attributes.position.array)
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4))
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))

  const bone = (name: BoneName, x: number, y: number, z: number, parent?: Bone) => {
    const created = new Bone()
    created.name = name
    created.position.set(x, y, z)
    parent?.add(created)
    return created
  }
  const { shoulder, elbow, hip, knee } = JOINTS
  const root = bone('root', 0, 0, 0)
  const arm = (sign: 1 | -1, upper: BoneName, lower: BoneName) => {
    const upperBone = bone(upper, sign * shoulder.x, shoulder.y, shoulder.z, root)
    const lowerBone = bone(lower, sign * (elbow.x - shoulder.x), elbow.y - shoulder.y, elbow.z - shoulder.z, upperBone)
    return [upperBone, lowerBone]
  }
  const leg = (sign: 1 | -1, upper: BoneName, lower: BoneName) => {
    const upperBone = bone(upper, sign * hip.x, hip.y, hip.z, root)
    const lowerBone = bone(lower, sign * (knee.x - hip.x), knee.y - hip.y, knee.z - hip.z, upperBone)
    return [upperBone, lowerBone]
  }
  const list = [root, ...arm(1, 'upperArmR', 'forearmR'), ...arm(-1, 'upperArmL', 'forearmL'), ...leg(1, 'thighR', 'shinR'), ...leg(-1, 'thighL', 'shinL')]

  const skinned = new SkinnedMesh(geometry, mesh.material)
  skinned.name = mesh.name
  skinned.position.copy(mesh.position)
  skinned.quaternion.copy(mesh.quaternion)
  skinned.scale.copy(mesh.scale)
  // Sınır kutusu bağlama duruşuna aittir; astronot zaten her zaman ekrandadır.
  skinned.frustumCulled = false
  const parent = mesh.parent
  parent?.remove(mesh)
  parent?.add(skinned)
  skinned.add(root)
  skinned.updateMatrixWorld(true)
  skinned.bind(new Skeleton(list))

  const bones = Object.fromEntries(list.map((item) => [item.name, item])) as AstronautBones
  return { skinned, bones }
}

/** Derece cinsinden duruş: her kemik için model eksenleri çevresinde dönüş. */
interface BonePose {
  /** x ekseni (sağ–sol) çevresinde: kol ve bacak için öne (−) / arkaya (+) salınım. */
  swing: number
  /** y ekseni (derinlik) çevresinde: kolu aşağı indirir (+); bacağı yana açar (−). */
  drop: number
  /** z ekseni (yukarı) çevresinde: dirsek bükümü. */
  bend: number
}

/**
 * "Rahat sıfır yerçekimi" duruşu. Kollar T duruşundan gövdeye doğru iner ve hafif öne
 * gelir, dirsekler bükülür; bacaklar kalçadan ve dizden hafifçe kırılır. İki taraf bilerek
 * tam simetrik değildir.
 */
export const RELAXED_POSE: Record<Exclude<BoneName, 'root'>, BonePose> = {
  upperArmR: { swing: -20, drop: 54, bend: 0 },
  forearmR: { swing: 0, drop: 0, bend: 46 },
  upperArmL: { swing: -26, drop: 49, bend: 0 },
  forearmL: { swing: 0, drop: 0, bend: 56 },
  thighR: { swing: -15, drop: -4, bend: 0 },
  shinR: { swing: 24, drop: 0, bend: 0 },
  thighL: { swing: -6, drop: -5, bend: 0 },
  shinL: { swing: 13, drop: 0, bend: 0 },
}

const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)
const qx = new Quaternion()
const qy = new Quaternion()
const qz = new Quaternion()
const RAD = Math.PI / 180

/**
 * Bir kemiğin duruş dönüşünü yazar. `side`: +x taraf 1, −x taraf −1; aşağı inme ve dirsek
 * bükümü taraflar arasında ayna görüntüsüdür, öne salınım değildir.
 */
export function poseQuaternion(pose: BonePose, side: 1 | -1, target: Quaternion): Quaternion {
  qx.setFromAxisAngle(X, pose.swing * RAD)
  qy.setFromAxisAngle(Y, side * pose.drop * RAD)
  qz.setFromAxisAngle(Z, -side * pose.bend * RAD)
  return target.copy(qx).multiply(qy).multiply(qz)
}

export const BONE_SIDE: Record<Exclude<BoneName, 'root'>, 1 | -1> = {
  upperArmR: 1, forearmR: 1, thighR: 1, shinR: 1,
  upperArmL: -1, forearmL: -1, thighL: -1, shinL: -1,
}
