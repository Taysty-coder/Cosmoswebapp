import { useCosmicStore } from '../store/useCosmicStore'
import { VIEW_LABELS } from './viewLabels'

/**
 * Henüz tam paneli bağlanmamış görünümlerde açıkça durum bildiren not.
 */
export function ViewPlaceholder() {
  const activeView = useCosmicStore((state) => state.activeView)
  if (
    activeView === 'home' ||
    activeView === 'explore' ||
    activeView === 'astronomy' ||
    activeView === 'data' ||
    activeView === 'emissions' ||
    activeView === 'future' ||
    activeView === 'discoveries' ||
    activeView === 'astra' ||
    activeView === 'about'
  ) {
    return null
  }

  return (
    <aside
      className="holo-panel pointer-events-none fixed top-20 left-5 z-10 max-w-xs px-4 py-3"
      role="status"
    >
      <p className="font-mono text-[10px] tracking-[0.25em] text-metal uppercase">Hazırlanıyor</p>
      <p className="mt-1.5 text-sm text-ice">{VIEW_LABELS[activeView]}</p>
      <p className="mt-1 text-xs leading-relaxed text-metal">
        Bu bölüm için panel geliştirilmektedir. Gerçek verileri Alan verileri menüsünden inceleyebilirsiniz.
      </p>
    </aside>
  )
}
