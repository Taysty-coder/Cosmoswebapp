import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import { ShaderMaterial, SRGBColorSpace, type Mesh } from 'three'
import { EARTH_RADIUS, EARTH_SPIN_SPEED, SCENE_COLORS, SUN_DIRECTION } from './constants'
import { earthRig } from './earthRig'
import { intro, revealUniforms } from './intro'
import { quality, texturePath } from './quality'
import { SiteMarkers } from './SiteMarkers'
import { useReducedMotion } from './useReducedMotion'

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPositionW;

  void main() {
    vUv = uv;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vPositionW = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`

const fragmentShader = /* glsl */ `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform vec3 uSunDirection;
  uniform vec3 uHazeColor;
  uniform float uReveal;

  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPositionW;

  void main() {
    vec3 normal = normalize(vNormalW);
    vec3 viewDir = normalize(cameraPosition - vPositionW);
    float sunDot = dot(normal, uSunDirection);

    vec3 dayTex = texture2D(uDayMap, vUv).rgb;
    vec3 nightTex = texture2D(uNightMap, vUv).rgb;

    // Gündüz: tek yönlü güneş + çok hafif ortam ışığı.
    float daylight = smoothstep(-0.12, 0.28, sunDot);
    vec3 dayColor = dayTex * (0.03 + 1.2 * max(sunDot, 0.0));

    // Okyanus yansıması: mavi baskın pikseller okyanus kabul edilir.
    float ocean = smoothstep(0.03, 0.14, dayTex.b - max(dayTex.r, dayTex.g));
    float specular = pow(max(dot(reflect(-uSunDirection, normal), viewDir), 0.0), 48.0);
    dayColor += vec3(1.0, 0.96, 0.88) * specular * ocean * 0.45;

    // Gece: şehir ışıkları yalnızca karanlık tarafta.
    vec3 cityLights = pow(nightTex, vec3(1.4)) * vec3(1.0, 0.86, 0.62) * 1.9;
    vec3 color = mix(cityLights, dayColor, daylight);

    // Gün batımı şeridinde hafif sıcak ton.
    float twilight = smoothstep(-0.12, 0.1, sunDot) * (1.0 - smoothstep(0.1, 0.4, sunDot));
    color += vec3(0.5, 0.22, 0.08) * twilight * 0.12 * (dayTex.r + dayTex.g + dayTex.b);

    // Kenarlarda atmosfer pusu (gündüz tarafında).
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.0);
    color += uHazeColor * fresnel * (0.08 + 0.55 * daylight);

    gl_FragColor = vec4(color * uReveal, 1.0);
    #include <colorspace_fragment>
  }
`

/**
 * Gündüz dokusu ile gece şehir ışıklarını güneş yönüne göre karıştıran Dünya.
 * Dokular: NASA Blue Marble (gündüz) ve Black Marble 2016 (gece).
 */
export function Earth() {
  const meshRef = useRef<Mesh>(null)
  const reducedMotion = useReducedMotion()

  const [dayMap, nightMap] = useTexture([texturePath('earth-day'), texturePath('earth-night')])

  const material = useMemo(() => {
    for (const map of [dayMap, nightMap]) {
      map.colorSpace = SRGBColorSpace
      map.anisotropy = quality.anisotropy
      map.needsUpdate = true
    }
    return new ShaderMaterial({
      vertexShader,
      fragmentShader,
      toneMapped: false,
      uniforms: {
        uDayMap: { value: dayMap },
        uNightMap: { value: nightMap },
        uSunDirection: { value: SUN_DIRECTION },
        uHazeColor: { value: SCENE_COLORS.electric },
        uReveal: revealUniforms.earth,
      },
    })
  }, [dayMap, nightMap])

  // Kamera geçişi Dünya'nın dönüşünü buradan okur ve yazar.
  useEffect(() => {
    earthRig.mesh = meshRef.current
    return () => {
      earthRig.mesh = null
    }
  }, [])

  useFrame((_, delta) => {
    // Açılış: karanlıktan belirir ve hafifçe büyür.
    meshRef.current?.scale.setScalar(0.94 + 0.06 * intro.earth)
    if (reducedMotion || earthRig.spinPaused || !meshRef.current) return
    meshRef.current.rotation.y += EARTH_SPIN_SPEED * Math.min(delta, 0.1)
  })

  return (
    <mesh ref={meshRef} material={material} rotation-y={-1.9}>
      <sphereGeometry args={[EARTH_RADIUS, quality.sphereSegments, quality.sphereSegments / 2]} />
      <SiteMarkers />
    </mesh>
  )
}
