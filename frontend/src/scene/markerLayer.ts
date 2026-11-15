import type { ActiveView } from '../store/types'

/** Alan işaretleri yalnızca alan görünümlerinde, ülke işaretleri yalnızca ülke görünümlerinde. */
export function markerLayerFor(view: ActiveView): 'sites' | 'countries' | null {
  if (view === 'explore' || view === 'data') return 'sites'
  if (view === 'emissions' || view === 'future') return 'countries'
  return null
}
