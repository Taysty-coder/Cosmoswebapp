import type { ActiveView } from '../store/types'

/** Sayfaların arayüzde görünen adları. */
export const VIEW_LABELS: Record<ActiveView, string> = {
  home: 'Ana sayfa',
  explore: 'Dünya’yı keşfet',
  data: 'Alan verileri',
  emissions: 'Ülke CO₂',
  discoveries: 'Bulgular',
  about: 'Görev hakkında',
}
