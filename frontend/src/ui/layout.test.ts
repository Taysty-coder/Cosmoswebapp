import { describe, expect, it } from 'vitest'
import { astraPerch, astronautAnchor, astronautDock, computeSceneLayout, DOCK_VISIBLE_FRACTION, distanceForDiscRadius, earthDiscRadius, leftPanelFor, type LayoutInput } from './layout'

const base: LayoutInput = { width: 1366, height: 768, activeView: 'home', analysisPanelOpen: false, chatMode: 'collapsed', rem: 16 }

/** Dünya diskinin yatay sınırları (piksel), küçültme dahil. */
function discEdges(input: LayoutInput) {
  const layout = computeSceneLayout(input)
  const radius = earthDiscRadius(input.height) / layout.scale
  const center = layout.centerX * input.width
  return { layout, from: center - radius, to: center + radius }
}

describe('leftPanelFor', () => {
  it('görünüme göre sol paneli seçer', () => {
    expect(leftPanelFor('home', false)).toBe('strip')
    expect(leftPanelFor('explore', false)).toBe('strip')
    expect(leftPanelFor('data', true)).toBe('strip')
    expect(leftPanelFor('data', false)).toBe('none')
    expect(leftPanelFor('discoveries', false)).toBe('page')
    expect(leftPanelFor('about', false)).toBe('page')
    expect(leftPanelFor('emissions', false)).toBe('strip')
    expect(leftPanelFor('future', false)).toBe('strip')
    expect(leftPanelFor('astra', false)).toBe('none')
  })
})

describe('computeSceneLayout', () => {
  it('merkezi sol ve sağ panel arasındaki boşluğun ortasına koyar', () => {
    const layout = computeSceneLayout(base)
    // sol: 1rem + 24rem + 1rem; sağ: 1,5rem + 22rem + 2rem
    expect(layout.left).toBe(416)
    expect(layout.right).toBe(408)
    expect(layout.centerX).toBeCloseTo((416 + (1366 - 416 - 408) / 2) / 1366, 10)
    expect(layout.scale).toBe(1)
  })

  it('sohbet açılınca sağ kaplama genişler, Dünya sola kayar', () => {
    const collapsed = computeSceneLayout({ ...base, width: 1920, height: 1080 })
    const expanded = computeSceneLayout({ ...base, width: 1920, height: 1080, chatMode: 'expanded' })
    // 26vw = 499px, üst sınır 26rem = 416px
    expect(expanded.right).toBe(16 + 416 + 32)
    expect(expanded.centerX).toBeLessThan(collapsed.centerX)
  })

  it('tam ekran sohbette ve dar ekranda paneller hesaba katılmaz', () => {
    expect(computeSceneLayout({ ...base, chatMode: 'fullscreen' })).toEqual({ left: 0, right: 0, centerX: 0.5, centerY: 0.5, scale: 1, focusDistance: 0 })
    expect(computeSceneLayout({ ...base, width: 900 }).centerX).toBe(0.29)
    expect(computeSceneLayout({ ...base, width: 390, height: 844 }).centerX).toBe(0.5)
  })

  it('veri sayfası genişliği min(46rem, 52vw) olur', () => {
    expect(computeSceneLayout({ ...base, activeView: 'about' }).left).toBeCloseTo(16 + 0.52 * 1366 + 16, 10)
    expect(computeSceneLayout({ ...base, activeView: 'about', width: 1920, height: 1080 }).left).toBe(16 + 736 + 16)
  })

  it.each([
    [1366, 768],
    [1920, 1080],
  ])('%ix%i: hiçbir görünümde disk panellere binmez', (width, height) => {
    const views = ['home', 'explore', 'data', 'emissions', 'future', 'discoveries', 'about'] as const
    for (const activeView of views) {
      for (const chatMode of ['collapsed', 'expanded'] as const) {
        const input = { ...base, width, height, activeView, analysisPanelOpen: activeView === 'data', chatMode }
        const { layout, from, to } = discEdges(input)
        expect(from).toBeGreaterThanOrEqual(layout.left - 1e-6)
        expect(to).toBeLessThanOrEqual(width - layout.right + 1e-6)
      }
    }
  })

  it('odak uzaklığında disk paneller arasına sığar', () => {
    for (const [width, height] of [[1366, 768], [1920, 1080]]) {
      const layout = computeSceneLayout({ ...base, width, height, activeView: 'data', analysisPanelOpen: true })
      const free = width - layout.left - layout.right
      expect(layout.focusDistance).toBeLessThan(4.2)
      expect(distanceForDiscRadius(earthDiscRadius(height), height)).toBeCloseTo(4.2, 6)
      // Bu uzaklıktaki disk boşluktan geniş değildir.
      const radius = (height / 2) * Math.tan(Math.asin(1 / layout.focusDistance)) / Math.tan((45 * Math.PI) / 360)
      expect(2 * radius).toBeLessThanOrEqual(free)
    }
  })

  it('boşluk yetmezse görüntüyü küçültür', () => {
    const layout = computeSceneLayout({ ...base, activeView: 'discoveries' })
    expect(layout.scale).toBeGreaterThan(1)
  })
})

describe('astronautAnchor', () => {
  it('geniş ekranda küçük sohbetin ortasında, kartın üstünde boşluk bırakarak durur', () => {
    const anchor = astronautAnchor(1366, 768, 16)
    const cardTop = 768 - 24 - 200
    expect(anchor.x).toBe(1366 - 24 - 176)
    // Boşluk: yüksekliğin %8,5'i (3–6rem arası).
    expect(anchor.bottom).toBeCloseTo(cardTop - 0.085 * 768, 10)
    expect(anchor.heightPx).toBe(19 * 16)
  })

  it('kısa ekranda üst menüye taşmamak için küçülür', () => {
    const anchor = astronautAnchor(1366, 600, 16)
    expect(anchor.heightPx).toBeLessThan(19 * 16)
    expect(anchor.bottom - anchor.heightPx).toBeGreaterThanOrEqual((3.5 + 2.5) * 16)
  })

  it('768–1023 pikselde sağda durur ve kartın üstünde kalır', () => {
    const anchor = astronautAnchor(900, 700, 16)
    expect(anchor.x).toBeCloseTo(0.845 * 900, 10)
    expect(anchor.bottom).toBeLessThan(700 - (1 + 12.5) * 16)
    expect(anchor.heightPx).toBeLessThanOrEqual(0.4 * 700)
  })
})

describe('astronautDock', () => {
  it.each([[768, 16], [900, 16], [1080, 16], [1440, 16]])('%i piksel yükseklikte kask üst menünün altında, kesim panel kenarında', (height, rem) => {
    const perch = astraPerch(height, rem)
    // Panelin üstü: üst menü (3,5rem) + 0,75rem + ayrılan yükseklik (tokens.css ile aynı).
    const top = (3.5 + 0.75) * rem + perch
    const dock = astronautDock({ top, right: 1000 }, height, rem)
    const helmetTop = dock.y - dock.heightPx / 2
    expect(helmetTop).toBeGreaterThan(3.5 * rem)
    expect(dock.clipY).toBe(top + 1)
    // Görünen kısım gövdenin %40'ı: kask ve göğüs.
    expect((top - helmetTop) / dock.heightPx).toBeCloseTo(DOCK_VISIBLE_FRACTION, 10)
    expect(dock.x).toBe(1000 - 6.5 * rem)
  })

  it('ayrılan yükseklik 4,5–6,5rem arasında kalır', () => {
    expect(astraPerch(500, 16)).toBe(72)
    expect(astraPerch(800, 16)).toBeCloseTo(92, 10)
    expect(astraPerch(2000, 16)).toBe(104)
  })
})
