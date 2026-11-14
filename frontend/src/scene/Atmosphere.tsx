import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, BackSide, ShaderMaterial, type Mesh } from 'three'
import { EARTH_RADIUS, SCENE_COLORS, SUN_DIRECTION } from './constants'
import { intro, revealUniforms } from './intro'

/** Parlama kabuğunun Dünya yarıçapına oranı (görsel amaçlı, gerçek ölçek değil). */
const SHELL_SCALE = 1.13

const vertexShader = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vPositionW;

  void main() {
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vPositionW = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`

const fragmentShader = /* glsl */ `
  uniform vec3 uSunDirection;
  uniform vec3 uColor;
  uniform vec3 uRimColor;
  uniform float uReveal;

  varying vec3 vNormalW;
  varying vec3 vPositionW;

  void main() {
    vec3 normal = normalize(vNormalW);
    vec3 viewRay = normalize(vPositionW - cameraPosition);

    // Arka yüzde: dış kenarda 0, Dünya'nın kenarına doğru artar.
    float rim = max(dot(normal, viewRay), 0.0);
    // RIM_MAX: Dünya'nın kenarına teğet geçen ışında rim değeri.
    float t = clamp(rim / RIM_MAX, 0.0, 1.0);
    float glow = pow(t, 6.0) * 0.55 + pow(t, 2.0) * 0.04;

    // Güneşe bakan yay daha parlak, gece tarafı çok soluk.
    float sunSide = smoothstep(-0.55, 0.45, dot(normal, uSunDirection));
    vec3 color = mix(uRimColor, uColor, sunSide);

    gl_FragColor = vec4(color * glow * (0.04 + 0.96 * sunSide) * uReveal, 1.0);
    #include <colorspace_fragment>
  }
`

/** Dünya'nın çevresindeki fresnel atmosfer parlaması. */
export function Atmosphere() {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        defines: { RIM_MAX: Math.sqrt(1 - 1 / (SHELL_SCALE * SHELL_SCALE)).toFixed(5) },
        side: BackSide,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          uSunDirection: { value: SUN_DIRECTION },
          uColor: { value: SCENE_COLORS.electric },
          uRimColor: { value: SCENE_COLORS.cosmicPurple },
          uReveal: revealUniforms.earth,
        },
      }),
    [],
  )

  const meshRef = useRef<Mesh>(null)
  useFrame(() => {
    meshRef.current?.scale.setScalar(0.94 + 0.06 * intro.earth)
  })

  return (
    <mesh ref={meshRef} material={material}>
      <sphereGeometry args={[EARTH_RADIUS * SHELL_SCALE, 64, 32]} />
    </mesh>
  )
}
