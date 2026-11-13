import type { ActiveView } from '../store/types'

/** Sayfaların arayüzde görünen adları. */
export const VIEW_LABELS: Record<ActiveView, string> = {
  home: 'Home',
  explore: 'Explore Universe',
  data: 'Space Data',
  discoveries: 'Discoveries',
  about: 'About Mission',
}
