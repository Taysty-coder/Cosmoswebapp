import { useCosmicStore } from '../store/useCosmicStore'
import { VIEW_LABELS } from './viewLabels'

/**
 * Home dışındaki sayfalar henüz yapılmadı (Faz 3 ve 4). Menüden seçilince
 * sahte içerik yerine bunu açıkça söyleyen küçük bir not gösterilir.
 */
export function ViewPlaceholder() {
  const activeView = useCosmicStore((state) => state.activeView)
  if (activeView === 'home') return null

  return (
    <aside
      className="holo-panel pointer-events-none fixed top-20 left-5 z-10 max-w-xs px-4 py-3"
      role="status"
    >
      <p className="font-mono text-[10px] tracking-[0.25em] text-metal uppercase">Not built yet</p>
      <p className="mt-1.5 text-sm text-ice">{VIEW_LABELS[activeView]}</p>
      <p className="mt-1 text-xs leading-relaxed text-metal">
        This section arrives in a later phase. Nothing here is live yet.
      </p>
    </aside>
  )
}
