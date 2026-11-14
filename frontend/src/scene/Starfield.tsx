import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  ShaderMaterial,
  type Points,
} from 'three'
import { SCENE_COLORS } from './constants'
import { revealUniforms } from './intro'
import { quality } from './quality'
import { useReducedMotion } from './useReducedMotion'

/** Tekrarlanabilir sözde rastgele sayı üreteci (her yüklemede aynı gökyüzü). */
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface PointCloudOptions {
  count: number
  minRadius: number
  maxRadius: number
  minSize: number
  maxSize: number
  seed: number
}

function createPointCloud(options: PointCloudOptions) {
  const { count, minRadius, maxRadius, minSize, maxSize, seed } = options
  const random = mulberry32(seed)
  const positions = new Float32Array(count * 3)
  const sizes = new Float32Array(count)
  const tints = new Float32Array(count)

  for (let i = 0; i < count; i++) {
    // Küre kabuğunda düzgün dağılım.
    const u = random() * 2 - 1
    const phi = random() * Math.PI * 2
    const r = minRadius + (maxRadius - minRadius) * Math.cbrt(random())
    const s = Math.sqrt(1 - u * u)
    positions[i * 3] = r * s * Math.cos(phi)
    positions[i * 3 + 1] = r * u
    positions[i * 3 + 2] = r * s * Math.sin(phi)
    // Çoğu nokta küçük ve soluk, azı parlak.
    sizes[i] = minSize + (maxSize - minSize) * Math.pow(random(), 4)
    tints[i] = random()
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('aSize', new BufferAttribute(sizes, 1))
  geometry.setAttribute('aTint', new BufferAttribute(tints, 1))
  return geometry
}

const pointVertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aTint;
  uniform float uPixelRatio;
  varying float vTint;
  varying float vSize;

  void main() {
    vTint = aTint;
    vSize = aSize;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio;
  }
`

const pointFragmentShader = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  uniform float uReveal;
  varying float vTint;
  varying float vSize;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    float alpha = smoothstep(0.5, 0.05, d);
    vec3 color = mix(uColorA, uColorB, vTint);
    gl_FragColor = vec4(color * alpha * uOpacity * uReveal * (0.35 + 0.65 * min(vSize / 2.5, 1.0)), 1.0);
    #include <colorspace_fragment>
  }
`

function usePointMaterial(opacity: number) {
  const pixelRatio = useThree((state) => state.viewport.dpr)
  return useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: pointVertexShader,
        fragmentShader: pointFragmentShader,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          uPixelRatio: { value: pixelRatio },
          uColorA: { value: SCENE_COLORS.ice },
          uColorB: { value: SCENE_COLORS.electric.clone().lerp(SCENE_COLORS.ice, 0.55) },
          uOpacity: { value: opacity },
          uReveal: revealUniforms.stars,
        },
      }),
    [pixelRatio, opacity],
  )
}

function Stars() {
  const geometry = useMemo(
    () =>
      createPointCloud({
        count: quality.starCount,
        minRadius: 90,
        maxRadius: 160,
        minSize: 0.9,
        maxSize: 3.2,
        seed: 20261114,
      }),
    [],
  )
  const material = usePointMaterial(0.95)
  return <points geometry={geometry} material={material} frustumCulled={false} />
}

/** Dünya'nın çevresinde çok yavaş süzülen seyrek toz. */
function Dust() {
  const ref = useRef<Points>(null)
  const reducedMotion = useReducedMotion()
  const geometry = useMemo(
    () =>
      createPointCloud({
        count: quality.dustCount,
        minRadius: 2.5,
        maxRadius: 14,
        minSize: 1,
        maxSize: 2.4,
        seed: 7,
      }),
    [],
  )
  const material = usePointMaterial(0.22)

  useFrame((_, delta) => {
    if (reducedMotion || !ref.current) return
    ref.current.rotation.y += 0.004 * Math.min(delta, 0.1)
    ref.current.rotation.x += 0.0015 * Math.min(delta, 0.1)
  })

  return <points ref={ref} geometry={geometry} material={material} frustumCulled={false} />
}

const nebulaVertexShader = /* glsl */ `
  varying vec3 vDirection;

  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const nebulaFragmentShader = /* glsl */ `
  uniform vec3 uPurple;
  uniform vec3 uBlue;
  uniform float uReveal;
  varying vec3 vDirection;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x),
          mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
          mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }

  float fbm(vec3 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < OCTAVES; i++) {
      value += amplitude * noise(p);
      p = p * 2.03 + 11.7;
      amplitude *= 0.5;
    }
    return value;
  }

  void main() {
    vec3 dir = normalize(vDirection);
    float clouds = fbm(dir * 2.2 + 3.0);
    float detail = fbm(dir * 5.5 - 1.5);

    // Yalnızca gökyüzünün birkaç bölgesinde, çok düşük yoğunlukta.
    float mask = smoothstep(0.52, 0.78, clouds) * (0.55 + 0.45 * detail);
    vec3 color = mix(uPurple, uBlue, smoothstep(0.3, 0.7, detail));

    gl_FragColor = vec4(color * mask * 0.05 * uReveal, 1.0);
    #include <colorspace_fragment>
  }
`

/** Arka planda çok hafif mor nebula. Arayüzü bastırmayacak kadar soluk. */
function Nebula() {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: nebulaVertexShader,
        fragmentShader: nebulaFragmentShader,
        defines: { OCTAVES: quality.nebulaOctaves },
        side: BackSide,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          uPurple: { value: SCENE_COLORS.cosmicPurple },
          uBlue: { value: SCENE_COLORS.electric },
          uReveal: revealUniforms.stars,
        },
      }),
    [],
  )

  return (
    <mesh material={material} frustumCulled={false} renderOrder={-2}>
      <sphereGeometry args={[200, 32, 16]} />
    </mesh>
  )
}

/** Yıldız alanı, kozmik toz ve nebula. */
export function Starfield() {
  return (
    <group>
      {quality.nebulaOctaves > 0 && <Nebula />}
      <Stars />
      <Dust />
    </group>
  )
}
