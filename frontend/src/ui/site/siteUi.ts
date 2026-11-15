import { useCosmicStore } from '../../store/useCosmicStore'

/** Alan şeridinin ortak düğme sınıfları ve küçük yardımcıları. */
export const chip =
  'rounded-md border px-2.5 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50'
export const chipOff = 'border-ice/15 text-ice/85 hover:border-electric/50 hover:text-ice'
export const chipOn = 'border-cyan/70 bg-cyan/10 text-ice'

/** Koordinatın Türkçe gösterimi (yalnızca biçim). */
export function formatCoord(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'K' : 'G'}, ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'D' : 'B'}`
}

/** Sol şerit `explore` ve açık `data` görünümlerinde görünür. */
export function useSiteRailVisible(): boolean {
  return useCosmicStore((state) => state.activeView === 'explore' || (state.activeView === 'data' && state.analysisPanelOpen))
}
