import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { ShaderMaterial, SRGBColorSpace, TextureLoader, type Mesh, type Texture } from 'three'
import { CLOUD_SPIN_SPEED, EARTH_RADIUS, SUN_DIRECTION } from './constants'
import { intro, revealUniforms } from './intro'
import { quality, texturePath } from './quality'
import { useReducedMotion } from './useReducedMotion'

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;

  void main() {
    vUv = uv;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform sampler2D uCloudMap;
  uniform vec3 uSunDirection;
  uniform float uReveal;

  varying vec2 vUv;
  varying vec3 vNormalW;

  void main() {
    float density = texture2D(uCloudMap, vUv).r;
    float sunDot = dot(normalize(vNormalW), uSunDirection);
    float light = 0.02 + smoothstep(-0.15, 0.5, sunDot);
    gl_FragColor = vec4(vec3(light), smoothstep(0.04, 0.6, density) * 0.92 * uReveal);
    #include <colorspace_fragment>
  }
`

/**
 * Dünya'nın biraz üstünde, ayrı hızda dönen bulut katmanı.
 *
 * Bulut dokusu (public/textures/earth-clouds-*.jpg) isteğe bağlıdır: dosya
 * yoksa katman hiç çizilmez; yerine sahte bir doku konmaz.
 */
export function Clouds() {
  const meshRef = useRef<Mesh>(null)
  const reducedMotion = useReducedMotion()
  const [cloudMap, setCloudMap] = useState<Texture | null>(null)

  useEffect(() => {
    let cancelled = false
    let loaded: Texture | null = null
    new TextureLoader().load(
      texturePath('earth-clouds'),
      (texture) => {
        if (cancelled) return texture.dispose()
        texture.colorSpace = SRGBColorSpace
        texture.anisotropy = quality.anisotropy
        loaded = texture
        setCloudMap(texture)
      },
      undefined,
      () => {
        // Doku yok: katman çizilmez.
      },
    )
    return () => {
      cancelled = true
      loaded?.dispose()
    }
  }, [])

  const material = useMemo(
    () =>
      cloudMap &&
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          uCloudMap: { value: cloudMap },
          uSunDirection: { value: SUN_DIRECTION },
          uReveal: revealUniforms.earth,
        },
      }),
    [cloudMap],
  )

  useFrame((_, delta) => {
    meshRef.current?.scale.setScalar(0.94 + 0.06 * intro.earth)
    if (reducedMotion || !meshRef.current) return
    meshRef.current.rotation.y += CLOUD_SPIN_SPEED * Math.min(delta, 0.1)
  })

  if (!material) return null

  return (
    <mesh ref={meshRef} material={material} rotation-y={-1.9}>
      <sphereGeometry
        args={[EARTH_RADIUS * 1.008, quality.sphereSegments, quality.sphereSegments / 2]}
      />
    </mesh>
  )
}
