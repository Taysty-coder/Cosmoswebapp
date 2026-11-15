import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import {
  BONE_NAMES, BONE_SIDE, RELAXED_POSE, buildSkinAttributes, poseQuaternion, rigAstronaut, vertexWeights,
} from './astronautSkeleton'

const total = (weights: Partial<Record<string, number>>) => Object.values(weights).reduce<number>((sum, value) => sum + (value ?? 0), 0)

// Modelin ölçülen geometrisinden örnek noktalar (x: sağ–sol, y: derinlik, z: yukarı).
const HAND = [33, -4, 15] as const
const UPPER_ARM = [18, -3.5, 17] as const
const CHEST = [0, -8, 10] as const
const BACKPACK = [12, 10, 17] as const
const FOOT = [8, -8, -35] as const
const THIGH = [7, -3, -18] as const

describe('vertexWeights', () => {
  it('ağırlıkların toplamı her yerde 1 olur', () => {
    for (let x = -34; x <= 34; x += 4) {
      for (let y = -13; y <= 13; y += 6.5) {
        for (let z = -37; z <= 37; z += 3.7) expect(total(vertexWeights(x, y, z))).toBeCloseTo(1, 6)
      }
    }
  })

  it('el ön kola, üst kol üst kol kemiğine, gövde köke bağlıdır', () => {
    expect(vertexWeights(...HAND)).toEqual({ forearmR: 1 })
    expect(vertexWeights(...UPPER_ARM)).toEqual({ upperArmR: 1 })
    expect(vertexWeights(...CHEST)).toEqual({ root: 1 })
  })

  it('sırt çantası omuz hizasında olsa da koldan etkilenmez', () => {
    expect(vertexWeights(...BACKPACK)).toEqual({ root: 1 })
  })

  it('bacak kalçanın altında başlar; ayak baldıra bağlıdır', () => {
    expect(vertexWeights(...FOOT)).toEqual({ shinR: 1 })
    expect(vertexWeights(...THIGH)).toEqual({ thighR: 1 })
    expect(vertexWeights(-FOOT[0], FOOT[1], FOOT[2])).toEqual({ shinL: 1 })
  })

  it('omuzda gövde ile kol arasında yumuşak geçiş vardır', () => {
    const blend = vertexWeights(13, -3, 17)
    expect(blend.root).toBeGreaterThan(0.1)
    expect(blend.upperArmR).toBeGreaterThan(0.1)
  })

  it('iki taraf ayna görüntüsüdür', () => {
    const right = vertexWeights(22, -3, 17)
    const left = vertexWeights(-22, -3, 17)
    expect(left.upperArmL).toBeCloseTo(right.upperArmR ?? 0, 10)
    expect(left.forearmL).toBeCloseTo(right.forearmR ?? 0, 10)
  })
})

describe('buildSkinAttributes', () => {
  it('köşe başına dört kemik yazar ve ağırlıkları 1e tamamlar', () => {
    const { indices, weights } = buildSkinAttributes([...HAND, 13, -3, 17, 0, -3, -11])
    expect(indices).toHaveLength(12)
    for (let vertex = 0; vertex < 3; vertex++) {
      const sum = weights[4 * vertex] + weights[4 * vertex + 1] + weights[4 * vertex + 2] + weights[4 * vertex + 3]
      expect(sum).toBeCloseTo(1, 6)
    }
    expect(BONE_NAMES[indices[0]]).toBe('forearmR')
    expect(weights[0]).toBe(1)
  })
})

describe('rigAstronaut', () => {
  function rigged() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute([...HAND, -HAND[0], HAND[1], HAND[2], ...CHEST, ...FOOT], 3))
    const parent = new Group()
    const mesh = new Mesh(geometry, new MeshBasicMaterial())
    parent.add(mesh)
    return { parent, mesh, ...rigAstronaut(mesh) }
  }

  it('ağı aynı geometriyle SkinnedMesh olarak yerine koyar', () => {
    const { parent, mesh, skinned, bones } = rigged()
    expect(parent.children).toEqual([skinned])
    expect(skinned.geometry).toBe(mesh.geometry)
    expect(skinned.skeleton.bones).toHaveLength(BONE_NAMES.length)
    expect(Object.keys(bones).sort()).toEqual([...BONE_NAMES].sort())
  })

  it('bağlama duruşunda köşeler yerinden oynamaz', () => {
    const { skinned } = rigged()
    skinned.updateMatrixWorld(true)
    const point = skinned.getVertexPosition(0, new Vector3())
    expect(point.toArray().map((value) => +value.toFixed(4))).toEqual([...HAND])
  })

  it('rahat duruşta eller T duruşuna göre aşağı, gövdeye ve öne gelir; gövde yerinde kalır', () => {
    const { skinned, bones } = rigged()
    for (const name of Object.keys(RELAXED_POSE) as (keyof typeof RELAXED_POSE)[]) {
      poseQuaternion(RELAXED_POSE[name], BONE_SIDE[name], bones[name].quaternion)
    }
    skinned.updateMatrixWorld(true)
    const right = skinned.getVertexPosition(0, new Vector3())
    const left = skinned.getVertexPosition(1, new Vector3())
    for (const hand of [right, left]) {
      expect(hand.z).toBeLessThan(HAND[2] - 4)
      expect(Math.abs(hand.x)).toBeLessThan(HAND[0] - 8)
      expect(hand.y).toBeLessThan(HAND[1])
    }
    // İki el gövdenin karşı taraflarında kalır.
    expect(right.x).toBeGreaterThan(0)
    expect(left.x).toBeLessThan(0)
    const chest = skinned.getVertexPosition(2, new Vector3())
    expect(chest.toArray().map((value) => +value.toFixed(4))).toEqual([...CHEST])
  })
})
