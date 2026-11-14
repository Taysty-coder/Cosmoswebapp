import { Html } from '@react-three/drei'
import { AstronautRig } from './AstronautRig'
import { SCENE_COLORS } from './constants'

/**
 * public/models/astronaut.glb yüklenemediğinde gösterilir. Bilerek tel kafes
 * ve etiketlidir: gerçek modelin yerini tuttuğu açıkça belli olmalı.
 */
export function AstronautPlaceholder() {
  return (
    <AstronautRig hand={[-0.42, 0.05, 0.2]}>
      <mesh>
        <capsuleGeometry args={[0.24, 0.6, 4, 12]} />
        <meshBasicMaterial color={SCENE_COLORS.electric} wireframe transparent opacity={0.35} />
      </mesh>
      <Html center position={[0, -0.72, 0]} style={{ pointerEvents: 'none' }}>
        <p className="rounded border border-metal/40 bg-space-black/70 px-2 py-1 font-mono text-[10px] tracking-wider whitespace-nowrap text-metal uppercase">
          Placeholder — astronaut model missing
        </p>
      </Html>
    </AstronautRig>
  )
}
