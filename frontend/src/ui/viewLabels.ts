import type { ActiveView } from '../store/types'

/** Sayfaların arayüzde görünen adları. */
export const VIEW_LABELS: Record<ActiveView, string> = {
  home: 'Ana sayfa',
  explore: 'Dünya’yı keşfet',
  data: 'Alan verileri',
  emissions: 'Ülkeler',
  future: 'Ülkeler · Projeksiyon',
  discoveries: 'Bulgular',
  astra: 'ASTRA asistan',
  about: 'Görev hakkında',
}
